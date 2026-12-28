// The desk. It listens, keeps the board, and has one line for every plane: what is next, when, and why.
// It says nothing by itself. `person.ts` decides who has to say yes to what.
import { RUNWAYS, SPEED, STRIP, taxiSeconds, windAllows, windOn } from '../world/airport.ts';
import type { Runway, Size, Strip } from '../world/airport.ts';
import type { Command, Report } from '../world/types.ts';
import { firstRoom, short } from './board.ts';
import type { Slot } from './board.ts';
import { Sight } from './sight.ts';
import type { Plane, Window } from './sight.ts';

export interface Line {
  flight: string; word: Command['kind'] | 'wait'; runway: Runway | null;
  /** The second in which it can be said. */ at: number;
  /** True if everything fits right now. A minute later it may not. */ ready: boolean;
  why: string;
  /** A landing, a take-off, stopping one, an order to a plane in an emergency: a person says it. */ needsYes: boolean;
  /** Red: this cannot wait. */ urgent: boolean;
}
const NOT_HEARD = 10;
const SIZES: readonly Size[] = ['light', 'medium', 'heavy'];

export class Desk {
  readonly sight = new Sight();
  /** The direction in use on each strip. */ readonly active: Record<Strip, Runway> = { long: '27', short: '33' };
  /** Uses that are over, for the last five minutes. */ past: Slot[] = [];
  private started = false;
  private readonly noted = new Set<string>();

  hear(r: Report, now: number): void { this.sight.hear(r, now); }

  /** Everything that is on its way to a runway. */
  busy(now: number): Slot[] {
    const out: Slot[] = [];
    for (const p of this.sight.planes.values()) { const w = this.window(p, now); if (w) out.push(w); }
    return out;
  }
  private window(p: Plane, now: number): Slot | null {
    const slot = (runway: Runway, w: Window): Slot => ({ id: p.id, kind: p.arrival ? 'landing' : 'take-off', size: p.size, runway, lo: w.lo, hi: w.hi }), s = this.sight;
    if (!p.arrival) return p.runway && p.rolls && p.moment === null ? slot(p.runway, { lo: Math.max(p.rolls.lo, Math.min(now, p.rolls.hi)), hi: p.rolls.hi }) : null;
    if (p.phase === 'way' || p.phase === 'final' || p.phase === 'over') {
      if (!p.runway) return null;
      const turn = p.acting?.command ?? p.out?.command;
      return turn?.kind === 'approach' && turn.runway !== p.runway ? slot(turn.runway, s.ifTurned(p, turn.runway, now)) : slot(p.runway, s.arrivesAt(p, p.runway, now));
    }
    if (p.phase === 'hold' && p.acting?.command.kind === 'approach') return slot(p.acting.command.runway, s.ifLeaving(p, p.acting.command.runway, p.acting.at, p.acting.at));
    if (p.phase === 'hold' && p.out?.command.kind === 'approach') return slot(p.out.command.runway, s.ifLeaving(p, p.out.command.runway, Math.max(now, p.out.at + 9), p.out.at + 14));
    return null;
  }

  // ---- once a second ----

  think(now: number): Line[] {
    const s = this.sight; s.tick(now);
    if (!this.started) { this.started = true; for (const strip of ['long', 'short'] as const) this.active[strip] = this.against(strip); }
    const lines: Line[] = [], line = (p: Plane, word: Line['word'], runway: Runway | null, why: string, more: Partial<Line> = {}): void => { lines.push({ flight: p.id, word, runway, at: now, ready: true, why, needsYes: false, urgent: false, ...more }); };
    const planes = [...s.planes.values()].filter(p => p.phase !== 'gone');
    this.follow(now);

    // What was read back wrongly is taken back in this second.
    for (const p of planes) if (p.wrong) {
      const w = p.wrong, mine = p.out?.command; p.wrong = null;
      if (mine && (mine.kind === 'approach' || mine.kind === 'line')) { p.out = null; line(p, mine.kind, mine.runway, 'wrong runway read back, say it again', { urgent: true }); }
      else if (w.kind === 'approach' || w.kind === 'line' || w.kind === 'take-off') line(p, 'cancel', null, `wrong plane: it read back "${w.kind}"`, { urgent: true, needsYes: w.kind === 'take-off' });
    }
    const spoken = new Set(lines.map(l => l.flight)), free = (p: Plane): boolean => !p.out && !p.acting && !p.silent && !spoken.has(p.id);

    let busy = this.busy(now);
    // Runways that are closed or blocked, and planes that come too close: somebody gives way, far out.
    for (const l of this.trouble(planes, busy, now, free)) { lines.push(l); spoken.add(l.flight); }
    busy = this.busy(now);

    for (const p of planes) if (p.arrival && p.phase === 'final' && p.runway && !p.silent && !spoken.has(p.id)) {
      const speed = SPEED[p.size].final * p.pace, left = (s.metersOut(p, now) - 2000) / speed, r = p.runway;
      if (p.cleared === r || p.out) continue;
      const no = this.unusable(r, p.size, now);
      line(p, 'land', r, no ?? 'the runway is his', { needsYes: true, ready: !no && left <= 60, at: Math.round(now + Math.max(0, left - 60)) });
      spoken.add(p.id);
    }
    lines.push(...this.plan(planes.filter(p => !spoken.has(p.id)), [...this.past, ...busy], now));
    return lines;
  }

  /** The person has said it. */
  say(l: Line, now: number): Command | null {
    const p = this.sight.planes.get(l.flight); if (!p || l.word === 'wait') return null;
    const c = (l.runway ? { kind: l.word, flight: l.flight, runway: l.runway } : { kind: l.word, flight: l.flight }) as Command;
    p.out = { command: c, at: now }; p.toldAt = now;
    if (c.kind === 'take-off') p.rolls = { lo: now + 29, hi: now + 49 };
    if (c.kind === 'line') { p.lineAt = now + 14 + taxiSeconds(p.runway ?? 'APRON', c.runway) + 30; }
    return c;
  }

  // ---- what happens by itself ----

  private follow(now: number): void {
    const s = this.sight;
    for (const p of s.planes.values()) {
      if (p.out && now - p.out.at >= NOT_HEARD) {
        const c = p.out.command; p.out = null; p.misses++;
        if (c.kind === 'take-off') p.rolls = null;
        if (p.misses >= 2 && p.arrival) s.fallSilent(p);
      }
      if (p.phase === 'hold' && !p.acting && s.hasLeft(p)) { s.fallSilent(p); p.phase = 'way'; p.runway = s.heading(p); p.leftAt = p.spot?.at ?? now; p.circled = false; }
      else if (p.silent && p.phase === 'way' && p.runway && STRIP[p.runway] === 'long' && s.beforeFinal(p, now) > 20 && now - p.leftAt < 60 && p.circled === false && p.acting === null) p.runway = p.cleared ?? s.heading(p) ?? p.runway;
      const key = `${p.id} ${p.moment}`;
      if (p.moment !== null && !this.noted.has(key) && p.runway) { this.noted.add(key); this.past.push({ id: p.id, kind: p.arrival ? 'landing' : 'take-off', size: p.size, runway: p.runway, lo: p.moment, hi: p.moment }); }
      if (p.arrival && p.runway && (p.phase === 'over' || (p.phase === 'final' && p.silent))) {
        const eta = s.arrivesAt(p, p.runway, now), k = `${p.id} over ${p.freeAt}`;
        if (p.phase === 'over' && now > eta.hi && !this.noted.has(k)) { this.noted.add(k); this.past.push({ id: p.id, kind: 'landing', size: p.size, runway: p.runway, ...eta }); }
        // A silent plane that never landed has gone around. It will try again.
        if (p.phase === 'final' && now > eta.hi + 33) { this.past.push({ id: p.id, kind: 'landing', size: p.size, runway: p.runway, ...eta }); p.phase = 'hold'; p.runway = null; p.circled = false; p.freeAt = eta.hi + 61; }
      }
    }
    this.past = this.past.filter(u => now - u.hi < 330);
    for (const strip of ['long', 'short'] as const) this.active[strip] = this.direction(strip, now);
  }

  /** The end with more wind from the front. */
  private against(strip: Strip): Runway { return RUNWAYS.filter(r => STRIP[r] === strip).sort((a, b) => windOn(a, this.sight.wind).tail - windOn(b, this.sight.wind).tail)[0]!; }
  /** A runway is only turned around if the other end can take planes that this end cannot. */
  private direction(strip: Strip, _now: number): Runway {
    const cur = this.active[strip], other = this.sight.other(cur), can = (r: Runway): number => SIZES.filter(z => (strip === 'long' || z !== 'heavy') && windAllows(z, r, this.sight.wind)).length;
    if (can(other) > can(cur)) return other;
    if (strip === 'long' && [...this.sight.planes.values()].some(p => p.silent && p.phase === 'hold') && can(other) === can(cur)) return this.sight.silentRunway();
    return cur;
  }

  /** Why nobody of this size can use the runway now, or null. */
  private unusable(r: Runway, size: Size, _now: number): string | null {
    const s = this.sight, strip = STRIP[r], shut = s.shut[strip];
    if (shut) return `runway closed: ${shut.reason}`;
    for (const [id, b] of s.stuck) if (b.crossing || b.strip === strip) return `${id} stands on the ${b.crossing ? 'crossing' : 'runway'}`;
    return windAllows(size, r, s.wind) ? null : 'too much wind';
  }
  private options(p: Plane): Runway[] { return (['long', 'short'] as const).filter(strip => strip === 'long' || (p.size !== 'heavy' && !p.emergency?.what.includes('engine'))).map(strip => this.active[strip]); }

  /** Two uses too close, or a runway that is gone: who gives way, and how. */
  private trouble(planes: Plane[], busy: Slot[], now: number, free: (p: Plane) => boolean): Line[] {
    const s = this.sight, out: Line[] = [], moved = new Set<string>(), all = [...this.past, ...busy];
    const far = (p: Plane): boolean => p.phase === 'way' || (p.phase === 'final' && s.metersOut(p, now) > 2000 + SPEED[p.size].final * p.pace * 4);
    const giveWay = (p: Plane, why: string, urgent = false): boolean => {
      if (!free(p) || moved.has(p.id)) return false;
      if (!p.arrival) { out.push({ flight: p.id, word: 'cancel', runway: null, at: now, ready: true, why, needsYes: true, urgent: true }); moved.add(p.id); return true; }
      if (p.phase === 'way' && s.beforeFinal(p, now) > 18) for (const r of this.options(p)) if (r !== p.runway && !this.unusable(r, p.size, now)) {
        const w = s.ifTurned(p, r, now), room = firstRoom({ id: p.id, kind: 'landing', size: p.size, runway: r }, w.lo, w.hi - w.lo, all, 2);
        if (room.at === w.lo) { out.push({ flight: p.id, word: 'approach', runway: r, at: now, ready: true, why: `${why}: ${r} is free at that time`, needsYes: !!p.emergency, urgent }); moved.add(p.id); return true; }
      }
      if (!far(p)) return false;
      out.push({ flight: p.id, word: 'go-around', runway: null, at: now, ready: true, why, needsYes: !!p.emergency || p.phase === 'final', urgent: true }); moved.add(p.id);
      return true;
    };
    for (const p of planes) if (p.arrival && p.runway && (p.phase === 'way' || p.phase === 'final') && !p.silent) {
      const why = this.unusable(p.runway, p.size, now); if (!why) continue;
      const eta = s.arrivesAt(p, p.runway, now), shut = s.shut[STRIP[p.runway]], back = shut ? shut.until + 45 : Infinity;
      const near = p.phase === 'final' && s.metersOut(p, now) < 2000 + SPEED[p.size].final * p.pace * 16;
      if (shut && p.phase === 'final' && !far(p) && !p.out) { if (p.cleared && !moved.has(p.id)) { moved.add(p.id); out.push({ flight: p.id, word: 'go-around', runway: null, at: now, ready: true, why: 'runway closed, still coming', needsYes: true, urgent: true }); } continue; }
      if (p.phase === 'way' ? eta.lo < back : near) giveWay(p, why);
    }
    // Take-offs that must not roll any more.
    for (const p of planes) if (!p.arrival && p.rolls && p.runway && p.moment === null && now < p.rolls.lo && this.unusable(p.runway, p.size, now) && !p.out) giveWay(p, this.unusable(p.runway, p.size, now)!);
    const live = busy.filter(u => u.hi > now);
    for (const a of live) for (const b of live) if (a.lo + a.hi < b.lo + b.hi || (a.lo + a.hi === b.lo + b.hi && a.id < b.id)) {
      const by = short(a, b); if (by <= 0 || moved.has(a.id) || moved.has(b.id)) continue;
      const pa = s.planes.get(a.id)!, pb = s.planes.get(b.id)!, why = `too close to ${a.id}, by ${by} seconds`;
      // The one farther out gives way. An emergency, a plane low on fuel or a silent one does not.
      const stays = (p: Plane): number => (p.silent ? 9 : p.emergency ? 5 : p.lowSince !== null ? 3 : 0);
      const first = stays(pb) > stays(pa) ? [pa, pb] : [pb, pa];
      if (!giveWay(first[0]!, first[0] === pb ? why : `too close to ${b.id}, by ${by} seconds`)) giveWay(first[1]!, first[1] === pb ? why : `too close to ${b.id}, by ${by} seconds`);
    }
    return out;
  }

  // ---- the plan ----

  private rank(p: Plane, now: number): number {
    if (p.arrival && p.emergency) return 0;
    if (p.arrival && p.lowSince !== null) return 1;
    if (p.arrival && this.sight.fuelUntil(p, 10) - now < 1500) return 2;
    if (p.slot && !p.lostSlot && p.slot[0] - now < 900) return 3;
    return 4;
  }

  private plan(planes: Plane[], taken: Slot[], now: number): Line[] {
    const s = this.sight, lines: Line[] = [], board = [...taken];
    const waiting = planes.filter(p => p.arrival ? p.phase === 'hold' && !p.silent && !p.acting : p.phase === 'apron' || p.phase === 'taxi' || p.phase === 'line');
    const order = waiting.sort((a, b) => this.rank(a, now) - this.rank(b, now) || (this.rank(a, now) === 3 ? a.slot![0] - b.slot![0] : a.asked - b.asked));
    // Somebody whose radio is gone, or a landing of which we have not heard the end: nobody takes off behind that.
    const unseen = [...s.planes.values()].find(p => p.arrival && (p.phase === 'down' || (p.phase === 'final' && p.runway && s.arrivesAt(p, p.runway, now).hi < now)));
    let blockedBy: Plane | null = null; // a plane of a higher group that still circles
    for (const p of order) {
      if (p.arrival) {
        let best: { r: Runway; at: number; lo: number; width: number; after: Slot | null; no: string | null } | null = null;
        for (const r of this.options(p)) {
          const no = this.unusable(r, p.size, now), shut = s.shut[STRIP[r]];
          if (no && !(shut && windAllows(p.size, r, s.wind) && s.stuck.size === 0)) continue;
          if (!p.spot) continue;
          const w = s.ifSent(p, r, now), from = Math.max(w.lo, p.freeAt + 200, shut ? shut.until + 60 : 0);
          const room = firstRoom({ id: p.id, kind: 'landing', size: p.size, runway: r }, from, w.hi - w.lo, board);
          if (!best || room.at < best.at - 5) best = { r, at: room.at, lo: w.lo, width: w.hi - w.lo, after: room.after, no };
        }
        if (!best) { lines.push({ flight: p.id, word: 'wait', runway: null, at: now, ready: false, why: p.spot ? 'no runway that it can use' : 'waiting for its first dot', needsYes: false, urgent: false }); if (this.rank(p, now) <= 1) blockedBy ??= p; continue; }
        const go = best.at <= best.lo && !p.out && now >= p.freeAt && !blockedBy;
        board.push({ id: p.id, kind: 'landing', size: p.size, runway: best.r, lo: best.at, hi: best.at + best.width });
        lines.push({ flight: p.id, word: 'approach', runway: best.r, at: now + Math.max(0, best.at - best.lo), ready: go, why: best.no ?? (best.after ? `behind ${best.after.id}, ${best.after.size}` : 'the way is free'), needsYes: !!p.emergency, urgent: false });
        if (this.rank(p, now) <= 1 && !go) blockedBy ??= p;
        continue;
      }
      // Departures: first a line, then a hole.
      const bad = !p.runway || (this.unusable(p.runway, p.size, now) !== null && (s.shut[STRIP[p.runway]]?.until ?? 0) - now > 240) || (p.runway !== this.active[STRIP[p.runway]]);
      if (bad && !p.out && !p.acting) {
        const choice = this.options(p).filter(r => windAllows(p.size, r, s.wind) && !(s.shut[STRIP[r]] && s.shut[STRIP[r]]!.until - now > 240)).map(r => {
          const from = now + 14 + taxiSeconds(p.runway ?? 'APRON', r) + 15 + 29;
          return { r, at: firstRoom({ id: p.id, kind: 'take-off', size: p.size, runway: r }, from, 20, board).at };
        }).sort((a, b) => a.at - b.at)[0];
        if (choice && choice.r !== p.runway) lines.push({ flight: p.id, word: 'line', runway: choice.r, at: now, ready: true, why: 'the shortest way to a hole', needsYes: false, urgent: false });
        else lines.push({ flight: p.id, word: 'wait', runway: null, at: now, ready: false, why: 'no runway that it can use', needsYes: false, urgent: false });
        continue;
      }
      const runway = p.runway ?? (p.acting?.command.kind === 'line' ? p.acting.command.runway : p.out?.command.kind === 'line' ? p.out.command.runway : null); if (!runway) continue;
      const no = this.unusable(runway, p.size, now), shut = s.shut[STRIP[runway]], earliest = Math.max(now, p.phase === 'line' ? 0 : p.lineAt - 10, p.readyAt, p.slot ? p.slot[0] - 29 : 0, shut ? shut.until : 0) + 29;
      const room = firstRoom({ id: p.id, kind: 'take-off', size: p.size, runway }, earliest, 20, board);
      board.push({ id: p.id, kind: 'take-off', size: p.size, runway, lo: room.at, hi: room.at + 20 });
      const rival = order.find(o => o !== p && !o.arrival && o.phase === 'line' && o.runway === runway && this.rank(o, now) === 3 && now >= o.slot![0] && now - o.toldAt > 30);
      const ready = p.phase === 'line' && !p.out && !no && room.at <= now + 29 && !unseen && s.stuck.size === 0 && !(rival && this.rank(p, now) === 4);
      lines.push({ flight: p.id, word: 'take-off', runway, at: room.at - 29, ready, why: no ?? (unseen && room.at <= now + 29 ? `${unseen.id} has not left the runway yet` : room.after ? `behind ${room.after.id}, ${room.after.size}` : 'the runway is free'), needsYes: true, urgent: false });
    }
    return lines;
  }
}
