// The desk. It listens, keeps the board, and has one line for every plane: what is next, when, and why.
// It says nothing by itself. `person.ts` decides who has to say yes to what.
import { RUNWAYS, SPEED, STRIP, taxiSeconds, windAllows, windOn } from '../world/airport.ts';
import type { Runway, Size, Strip } from '../world/airport.ts';
import type { Command, Report } from '../world/types.ts';
import { firstRoom, fits, short } from './board.ts';
import type { Slot } from './board.ts';
import { Order, SEATS, seat, slotOf } from './plan.ts';
import type { Waiting, Wish } from './plan.ts';
import { Sight } from './sight.ts';
import type { Plane, Window } from './sight.ts';

export interface Line {
  /** Empty only if the line is about the list itself. */ flight: string; /** `wait`: it has no turn yet. `watch`: nothing to say to it now, but it is there. */ word: Command['kind'] | 'wait' | 'watch'; runway: Runway | null;
  /** The second in which it can be said. */ at: number;
  /** True if everything fits right now. A minute later it may not. */ ready: boolean;
  why: string;
  /** A landing, a take-off, a go-around on the final, an order to a plane in an emergency: a person says it.
   *  "Stop" to a plane that still stands goes out at once. We measured what waiting for that yes costs, and the customer changed her mind. */ needsYes: boolean;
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
  private readonly order = new Order();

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
      const w = p.wrong.command, mine = p.out?.command;
      // After six seconds the pilot does what he has read back, and after 14 he may be on the runway. Up to the roll, a cancel still helps.
      // A landing clearance is taken back only as long as he is far out. In the last two kilometers nobody talks to him.
      if (now - p.wrong.at > (w.kind === 'take-off' ? 24 : 5) || (w.kind === 'land' && (p.phase !== 'final' || s.metersOut(p, now) < 2000 + 10 * SPEED[p.size].final))) { p.wrong = null; continue; }
      const again = mine && (mine.kind === 'approach' || mine.kind === 'line') && mine.kind === w.kind ? mine : null;
      // The same word again, but only if it would still be right. A plane in an emergency gets no order without a yes, so there we only take it back.
      if (again && !p.emergency && !this.unusable(again.runway, p.size, now, p)) { p.out = null; line(p, again.kind, again.runway, 'wrong runway read back, say it again', { urgent: true }); }
      else line(p, 'cancel', null, `wrong plane: it read back "${w.kind}"`, { urgent: true });
    }
    const spoken = new Set(lines.map(l => l.flight)), free = (p: Plane): boolean => !p.out && !p.acting && !p.silent && !spoken.has(p.id);

    let busy = this.busy(now);
    // Runways that are closed or blocked, and planes that come too close: somebody gives way, far out.
    for (const l of this.trouble(planes, busy, now, free)) { lines.push(l); spoken.add(l.flight); }
    busy = this.busy(now);

    for (const p of planes) if (p.arrival && p.phase === 'final' && p.runway && !p.silent && !spoken.has(p.id)) {
      const speed = SPEED[p.size].final * p.pace, left = (s.metersOut(p, now) - 2000) / speed, r = p.runway;
      if (p.cleared === r || p.out) continue;
      const no = this.unusable(r, p.size, now, p);
      line(p, 'land', r, no ?? 'the runway is his', { needsYes: true, ready: !no && left <= 60, at: Math.round(now + Math.max(0, left - 60)) });
      spoken.add(p.id);
    }
    lines.push(...this.plan(planes.filter(p => !spoken.has(p.id)), [...this.past, ...busy], now, free));
    for (const l of lines) {
      const p = s.planes.get(l.flight)!; if (l.word !== 'cancel' && p.byHand) l.needsYes = true;
      // "The fuel I want out loud, as a number, because that's the one who won't make a fuss."
      if (p.arrival && p.lowSince !== null && p.phase !== 'down') l.why = `${Math.max(0, Math.floor(s.fuelNow(p, now)))} minutes of fuel, ${l.why}`;
    }
    // "The list shows every plane, always", also those that need nothing at the moment.
    const shown = new Set(lines.map(l => l.flight));
    for (const p of planes) if (!shown.has(p.id)) { const [why, at] = this.whereabouts(p, now); line(p, 'watch', p.runway, why, { ready: false, at }); }
    // Somebody is up there whom we do not know, or we have only just been started. Then nothing is proposed: a calm list with a hole in it is the worst of all.
    const missing = s.missing(); if (missing.length === 0) return lines;
    for (const l of lines) l.ready = false;
    return [{ flight: '', word: 'watch', runway: null, at: now, ready: false, why: `This list does not know ${missing.slice(0, 3).join(', ')}${missing.length > 3 ? ` and ${missing.length - 3} more` : ''}. It proposes nothing until it does.`, needsYes: false, urgent: true }, ...lines];
  }

  /** In a few words, and the second in which it will be on the ground. */
  private whereabouts(p: Plane, now: number): [string, number] {
    const s = this.sight, r = p.runway ?? '';
    if (p.phase === 'hold') { if (!p.silent) return [p.out ? 'we wait for its answer' : 'it is about to leave its hold', now]; const g = s.willCome(p, now); return [`no radio, it will come to ${g.runway}`, g.lo]; }
    if (p.phase === 'way' || p.phase === 'final') return [`${p.silent ? 'no radio, ' : ''}${p.phase === 'way' ? 'on its way' : 'on the final'} to ${r}${p.cleared ? ', cleared' : ''}`, p.runway ? s.arrivesAt(p, p.runway, now).lo : now];
    if (p.phase === 'over') return ['going around, back to its hold', now];
    if (p.phase === 'down') return [`on runway ${r}`, now];
    if (p.phase === 'entering' || p.phase === 'rolling') return [`taking off from ${r}`, now];
    return [p.out ? 'we wait for its answer' : `taxiing to the line of ${p.acting && 'runway' in p.acting.command ? p.acting.command.runway : r}`, now];
  }

  /** The person has said it. */
  say(l: Line, now: number): Command | null {
    const p = this.sight.planes.get(l.flight); if (!p || l.word === 'wait' || l.word === 'watch') return null;
    const c = (l.runway ? { kind: l.word, flight: l.flight, runway: l.runway } : { kind: l.word, flight: l.flight }) as Command;
    this.sight.told = [...this.sight.told.filter(t => now - t.at < 10), { command: c, at: now }];
    p.out = { command: c, at: now }; p.toldAt = now; p.wrong = null;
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
        if (p.misses >= 2 && p.arrival) s.fallSilent(p, now);
      }
      if (p.phase === 'hold' && !p.acting && s.hasLeft(p)) { s.fallSilent(p, now); p.phase = 'way'; p.runway = s.heading(p); p.leftAt = p.spot?.at ?? now; p.circled = false; }
      else if (p.silent && p.phase === 'way' && p.runway && STRIP[p.runway] === 'long' && s.beforeFinal(p, now) > 20 && now - p.leftAt < 60 && p.circled === false && p.acting === null) p.runway = p.cleared ?? s.heading(p) ?? p.runway;
      const key = `${p.id} ${p.moment}`;
      if (p.moment !== null && !this.noted.has(key) && p.runway) { this.noted.add(key); this.past.push({ id: p.id, kind: p.arrival ? 'landing' : 'take-off', size: p.size, runway: p.runway, lo: p.moment, hi: p.moment }); }
      if (p.arrival && p.runway && (p.phase === 'over' || (p.phase === 'final' && p.silent))) {
        const eta = s.arrivesAt(p, p.runway, now), k = `${p.id} over ${p.freeAt}`;
        if (p.phase === 'over' && now > eta.hi && !this.noted.has(k)) { this.noted.add(k); this.past.push({ id: p.id, kind: 'landing', size: p.size, runway: p.runway, ...eta }); }
        // A silent plane that has gone around says nothing. It flies back, circles for two minutes and tries again.
        if (p.phase === 'final' && s.hasPassed(p)) { const over = p.spot!.at; this.past.push({ id: p.id, kind: 'landing', size: p.size, runway: p.runway, lo: over - 12, hi: over }); p.phase = 'hold'; p.runway = null; p.circled = false; p.freeAt = over + 61; }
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
  private unusable(r: Runway, size: Size, _now: number, p?: Plane): string | null {
    const s = this.sight, strip = STRIP[r], shut = s.shut[strip];
    if (p && p.engineAt !== null && strip === 'short' && !(p.finalAt <= p.engineAt)) return 'engine trouble: it needs the long runway';
    if (shut) return `runway closed: ${shut.reason}`;
    for (const [id, b] of s.stuck) if (b.crossing || b.strip === strip) return `${id} stands on the ${b.crossing ? 'crossing' : 'runway'}`;
    // A crew that came onto the runway and will not go needs half a minute to get off it again.
    for (const q of s.planes.values()) if (!q.arrival && q.phase === 'entering' && !q.rolls && q.runway && STRIP[q.runway] === strip) return `${q.id} is still leaving the runway`;
    return windAllows(size, r, s.wind) ? null : 'too much wind';
  }
  private options(p: Plane): Runway[] { return (['long', 'short'] as const).filter(strip => strip === 'long' || (p.size !== 'heavy' && p.engineAt === null)).map(strip => this.active[strip]); }

  /** Two uses too close, or a runway that is gone: who gives way, and how. */
  private trouble(planes: Plane[], busy: Slot[], now: number, free: (p: Plane) => boolean): Line[] {
    const s = this.sight, out: Line[] = [], moved = new Set<string>(), all = [...this.past, ...busy];
    const far = (p: Plane): boolean => p.phase === 'way' || (p.phase === 'final' && s.metersOut(p, now) > 2000 + SPEED[p.size].final * p.pace * 4);
    /** Another runway, if it is not too late and there is room. */
    const turn = (p: Plane, why: string): boolean => {
      if (!free(p) || moved.has(p.id) || p.phase !== 'way' || s.beforeFinal(p, now) <= 18) return false;
      for (const r of this.options(p)) if (r !== p.runway && !this.unusable(r, p.size, now, p)) {
        const w = s.ifTurned(p, r, now);
        if (firstRoom({ id: p.id, kind: 'landing', size: p.size, runway: r }, w.lo, w.hi - w.lo, all, 2).at !== w.lo) continue;
        out.push({ flight: p.id, word: 'approach', runway: r, at: now, ready: true, why: `${why}: ${r} is free at that time`, needsYes: !!p.emergency, urgent: true }); moved.add(p.id); return true;
      }
      return false;
    };
    const giveWay = (p: Plane, why: string): boolean => {
      if (!free(p) || moved.has(p.id)) return false;
      if (!p.arrival) { out.push({ flight: p.id, word: 'cancel', runway: null, at: now, ready: true, why, needsYes: false, urgent: true }); moved.add(p.id); return true; }
      if (turn(p, why)) return true;
      if (!far(p)) return false;
      out.push({ flight: p.id, word: 'go-around', runway: null, at: now, ready: true, why, needsYes: !!p.emergency || p.phase === 'final', urgent: true }); moved.add(p.id);
      return true;
    };
    for (const p of planes) if (p.arrival && p.runway && (p.phase === 'way' || p.phase === 'final') && !p.silent) {
      const why = this.unusable(p.runway, p.size, now, p); if (!why) continue;
      const eta = s.arrivesAt(p, p.runway, now), shut = s.shut[STRIP[p.runway]], stands = why.includes(' stands on '), leaving = why.includes(' still leaving ');
      // A broken-down plane may leave any second. We look for another runway, but nobody is sent back before he is near.
      if (stands && turn(p, why)) continue;
      // Except one: on the final, little fuel, and the other runway is open. Waiting to see costs him the minutes that he needs for it.
      if (stands && p.phase === 'final' && this.latest(p) - now < 900 && this.options(p).some(r => r !== p.runway && !this.unusable(r, p.size, now, p))) { giveWay(p, `${why}, and the other runway is open`); continue; }
      // A closed runway has a time at which it should open. Wind and engine trouble have none.
      const back = shut ? shut.until + 45 : stands || leaving ? -Infinity : Infinity;
      const near = p.phase === 'final' && s.metersOut(p, now) < 2000 + SPEED[p.size].final * p.pace * 16;
      if (shut && p.phase === 'final' && !far(p) && !p.out) { if (p.cleared && !moved.has(p.id)) { moved.add(p.id); out.push({ flight: p.id, word: 'go-around', runway: null, at: now, ready: true, why: 'runway closed, still coming', needsYes: true, urgent: true }); } continue; }
      if (p.phase === 'way' ? eta.lo < back : near || back === Infinity) giveWay(p, why);
    }
    // A plane without a radio circles, and will come from one side at a time that we know only roughly. Who still flies to the other side goes elsewhere now:
    // against each other it takes five minutes.
    for (const q of planes) if (q.silent && q.phase === 'hold' && q.spot) {
      const g = s.willCome(q, now);
      for (const p of planes) if (p.arrival && p.phase === 'way' && p.runway === s.other(g.runway)) { const eta = s.arrivesAt(p, p.runway, now); if (eta.hi + 300 > g.lo && eta.lo < g.hi + 300) turn(p, `${q.id} has no radio and will come to ${g.runway}`); }
    }
    // Take-offs that must not roll any more.
    for (const p of planes) if (!p.arrival && p.rolls && p.runway && p.moment === null && now < p.rolls.lo && this.unusable(p.runway, p.size, now) && !p.out) giveWay(p, this.unusable(p.runway, p.size, now)!);
    const live = busy.filter(u => u.hi > now);
    for (const a of live) for (const b of live) if (a.lo + a.hi < b.lo + b.hi || (a.lo + a.hi === b.lo + b.hi && a.id < b.id)) {
      const by = short(a, b); if (by <= 0 || moved.has(a.id) || moved.has(b.id)) continue;
      const pa = s.planes.get(a.id)!, pb = s.planes.get(b.id)!, why = `too close to ${a.id}, by ${by} seconds`;
      // The one farther out gives way. An emergency, a plane low on fuel or a silent one does not.
      const stays = (p: Plane): number => (p.silent ? 9 : p.byHand ? 7 : p.emergency ? 5 : p.arrival && (p.lowSince !== null || this.latest(p) - now < 1200) ? 3 : 0);
      const first = stays(pb) > stays(pa) ? [pa, pb] : [pb, pa];
      if (!giveWay(first[0]!, first[0] === pb ? why : `too close to ${b.id}, by ${by} seconds`)) giveWay(first[1]!, first[1] === pb ? why : `too close to ${b.id}, by ${by} seconds`);
    }
    return out;
  }

  // ---- the plan ----

  /** The last second at which it may be on the ground: eleven minutes in the tanks, and we do not trust the first report. */
  private latest(p: Plane): number { return this.sight.fuelUntil(p, 11) - (p.fuel.length < 2 ? 60 : 0); }

  private rank(p: Plane, now: number): number {
    if (p.arrival && p.emergency) return 0;
    if (p.arrival && p.lowSince !== null) return 1;
    if (p.arrival && this.latest(p) - now < 1500) return 2;
    if (p.slot && !p.lostSlot && p.slot[0] - now < 900) return 3;
    return 4;
  }

  /** What an arrival in its hold could do. */
  private landings(p: Plane, now: number): Wish[] {
    const s = this.sight, out: Wish[] = [], hurry = this.latest(p) - now < 1200; if (!p.spot) return out;
    // Who is in a hurry may also come from the other side, if the wind lets him. It costs the others five minutes, and him nothing.
    const ends = this.options(p), all = hurry ? [...ends, ...ends.map(r => s.other(r)).filter(r => windAllows(p.size, r, s.wind))] : ends;
    for (const runway of all) {
      const no = this.unusable(runway, p.size, now, p), shut = s.shut[STRIP[runway]];
      if (no && !windAllows(p.size, runway, s.wind)) continue;
      // Nobody knows how long a broken-down plane will stand. Who has little fuel flies towards it all the same.
      if (no && !shut && !hurry) continue;
      const w = s.ifSent(p, runway, now);
      out.push({ runway, from: Math.max(w.lo, p.freeAt + 60, shut ? shut.until + 60 : 0), width: w.hi - w.lo, now: w.lo, no, doubt: no && !shut ? 300 : 0 });
    }
    return out;
  }
  /** What a departure could do. Once it is in a line, it stays there as long as that runway is any good. */
  private takeOffs(p: Plane, now: number): { wishes: Wish[]; move: boolean } {
    const s = this.sight, goal = p.acting?.command.kind === 'line' ? p.acting.command.runway : p.out?.command.kind === 'line' ? p.out.command.runway : p.runway;
    const lasting = (r: Runway): boolean => (s.shut[STRIP[r]]?.until ?? 0) - now > 240 || !windAllows(p.size, r, s.wind) || r !== this.active[STRIP[r]];
    const ready = Math.max(now, p.readyAt, p.slot ? p.slot[0] - 29 : 0);
    if (goal && (!lasting(goal) || p.out || p.acting)) return { move: false, wishes: [{ runway: goal, from: Math.max(ready, p.phase === 'line' ? 0 : p.lineAt - 10, s.shut[STRIP[goal]]?.until ?? 0) + 29, width: 20, now: now + 29, no: this.unusable(goal, p.size, now), doubt: 0 }] };
    return { move: true, wishes: this.options(p).filter(r => windAllows(p.size, r, s.wind)).map(r => ({ runway: r, from: Math.max(ready, now + 14 + taxiSeconds(p.runway ?? 'APRON', r) + 15, s.shut[STRIP[r]]?.until ?? 0) + 29, width: 20, now: now + 29, no: null, doubt: 0 })) };
  }

  private plan(planes: Plane[], taken: Slot[], now: number, free: (p: Plane) => boolean): Line[] {
    const s = this.sight, lines: Line[] = [], moves = new Set<string>();
    const waiting: Waiting[] = planes.filter(p => p.arrival ? p.phase === 'hold' && !p.silent && !p.acting : p.acting?.command.kind !== 'take-off' && ['apron', 'taxi', 'line'].includes(p.phase)).map(p => {
      if (p.arrival) return { plane: p, rank: this.rank(p, now), wishes: this.landings(p, now), by: this.latest(p) };
      const t = this.takeOffs(p, now); if (t.move) moves.add(p.id);
      return { plane: p, rank: this.rank(p, now), wishes: t.wishes, by: Infinity };
    });
    const order = this.order.arrange(waiting, taken, now), seats = this.order.seats(order, taken);
    // A landing of which we have not heard the end: nobody takes off behind that.
    const unseen = [...s.planes.values()].find(p => p.arrival && (p.phase === 'down' || (p.phase === 'final' && p.runway && s.arrivesAt(p, p.runway, now).hi < now)));
    let before: Plane | null = null; // of a higher group, and still circling
    for (const w of order) {
      const p = w.plane, at = seats.get(p.id), high = p.arrival && w.rank <= 1;
      if (!at) { const ahead = order.indexOf(w); lines.push({ flight: p.id, word: 'wait', runway: null, at: now, ready: false, why: p.arrival && !p.spot ? 'waiting for its first dot' : ahead >= SEATS ? `${ahead} planes are before it` : 'no runway that it can use', needsYes: false, urgent: false }); if (high && this.options(p).some(r => !this.unusable(r, p.size, now, p))) before ??= p; continue; }
      const why = at.wish.no ?? (at.after ? `behind ${at.after.id}, ${at.after.size}` : 'the way is free');
      if (p.arrival) {
        const go = at.at <= at.wish.now && !p.out && now >= p.freeAt && !(before && w.rank > 1 && at.at < w.by - 300);
        lines.push({ flight: p.id, word: 'approach', runway: at.wish.runway, at: now + Math.max(0, at.at - at.wish.now), ready: go, why, needsYes: !!p.emergency, urgent: false });
        if (high && !go) before ??= p;
        // Others fly to another runway for him as soon as he has no time left for a second try, and back to the hold only if he would not make it.
        const landed = at.at + at.wish.doubt; // on a blocked runway we count five minutes more
        if (w.rank <= 2 && (!go || at.wish.doubt > 0 || landed > this.latest(p) - 60) && landed > this.latest(p) - 720) { const way = this.makeWay(w, landed, taken, now, free, landed > this.latest(p) - 60); if (way.length) { lines.at(-1)!.ready = false; lines.push(...way); } }
        continue;
      }
      if (moves.has(p.id)) { if (at.wish.runway !== p.runway) lines.push({ flight: p.id, word: 'line', runway: at.wish.runway, at: now, ready: true, why: 'the shortest way to a hole', needsYes: false, urgent: false }); continue; }
      const runway = at.wish.runway, rival = order.find(o => o.plane !== p && !o.plane.arrival && o.plane.phase === 'line' && o.plane.runway === runway && o.rank === 3 && now >= o.plane.slot![0] && now - o.plane.toldAt > 30);
      const ready = p.phase === 'line' && p.runway === runway && !p.out && !p.acting && !at.wish.no && at.at <= now + 29 && now >= p.readyAt && !unseen && s.stuck.size === 0 && !(rival && w.rank === 4);
      lines.push({ flight: p.id, word: 'take-off', runway, at: at.at - 29, ready, why: unseen && at.at <= now + 29 ? `${unseen.id} has not left the runway yet` : why, needsYes: true, urgent: false });
    }
    return lines;
  }

  /** Somebody will not make it with his fuel in this order. Who is on the way and has time goes to another runway, or back. */
  private makeWay(w: Waiting, planned: number, taken: Slot[], now: number, free: (p: Plane) => boolean, back: boolean): Line[] {
    const s = this.sight, can = (u: Slot): boolean => { const q = s.planes.get(u.id); return u.kind === 'landing' && u.lo > now && !!q && q.phase === 'way' && free(q) && !q.emergency && this.latest(q) - now > 1500; };
    const better = seat(w, taken.filter(u => !can(u))); if (!better || better.at + better.wish.doubt > planned - 45) return [];
    const mine = slotOf(w.plane, better.wish, better.at), out: Line[] = [], board = [...taken, mine];
    for (const u of taken) if (can(u) && !fits(mine, u)) {
      const q = s.planes.get(u.id)!, why = `make way for ${w.plane.id}, ${Math.floor(s.fuelNow(w.plane, now))} minutes of fuel`;
      const other = s.beforeFinal(q, now) > 18 ? this.options(q).find(r => { if (r === q.runway || this.unusable(r, q.size, now, q)) return false; const t = s.ifTurned(q, r, now); return firstRoom({ id: q.id, kind: 'landing', size: q.size, runway: r }, t.lo, t.hi - t.lo, board, 2).at === t.lo; }) : undefined;
      if (!other && !back) return []; // all of them, or nobody
      out.push({ flight: q.id, word: other ? 'approach' : 'go-around', runway: other ?? null, at: now, ready: true, why, needsYes: false, urgent: true });
    }
    return out;
  }
}
