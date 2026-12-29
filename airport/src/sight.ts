// What the tower has heard, and what follows from it: where each plane is, how fast it really flies, when it will be where.
// Only reports come in here. What we know and what we only expect are kept apart.
import { FINAL, HOLDS, HOLD_RADIUS, OTHER_END, SPEED, STRIP, TAKE_OFF, along, distance, soundAlike, windOn } from '../world/airport.ts';
import type { Hold, Point, Runway, Size, Strip, Wind } from '../world/airport.ts';
import type { Command, Report, Trouble } from '../world/types.ts';

export type Phase = 'hold' | 'way' | 'final' | 'over' | 'down' | 'apron' | 'taxi' | 'line' | 'entering' | 'rolling' | 'gone';
/** The earliest and the latest second of something. */
export interface Window { lo: number; hi: number }

export interface Plane {
  id: string; size: Size; arrival: boolean; asked: number; hold: Hold; phase: Phase;
  /** On the way to, on the final of, down on, in the line of. */ runway: Runway | null;
  spot: (Point & { at: number; speed: number }) | null;
  /** Its own speed, as a factor of the table. */ pace: number;
  /** Not to be sent before this second: it is still climbing after a go-around. */ freeAt: number;
  emergency: { what: Trouble[]; since: number } | null;
  fuel: { at: number; minutes: number }[]; lowSince: number | null;
  slot: [number, number] | null; lostSlot: boolean; readyAt: number;
  /** Said, and not yet answered. */ out: { command: Command; at: number } | null;
  /** Calls in a row without an answer. */ misses: number;
  /** The word that the pilot has read back and will follow at `at`. */ acting: { command: Command; at: number } | null;
  /** We said "land", and it was read back. */ cleared: Runway | null;
  /** Nobody answers. `since`: the last second in which the radio was certainly alive. `noticed`: when we stopped believing in it. */ silent: { since: number; noticed: number } | null;
  lastWord: number; toldAt: number;
  /** Landed or started, as heard. */ moment: number | null;
  /** Read back, but never said to this plane: what has to be taken back, and since when. */ wrong: { command: Command; at: number } | null;
  /** The second in which it was on the final, as reported. */ finalAt: number;
  /** Engine trouble was reported. Now it needs the long runway. */ engineAt: number | null;
  /** When the taxi to the line will be over, at the latest. */ lineAt: number;
  /** The dot before the last one. */ was: (Point & { at: number }) | null;
  /** Dots in a row that do not fly where we have sent it. */ astray: number;
  /** The first dot at the speed of the final. */ slowAt: number;
  /** Seen on its circle since it came to the hold. */ circled: boolean;
  /** The second in which it left the hold. */ leftAt: number;
  /** After "take-off": when it will roll. */ rolls: Window | null;
  /** A person told it something that did not come from the list. The person counts: from here on nothing is said to it without a yes. */ byHand: boolean;
}

/** What only a living radio can bring. A plane without one still has its dot, and we see it land. */
const BY_RADIO: ReadonlySet<Report['kind']> = new Set(['readback', 'unable', 'not-ready', 'ready', 'emergency', 'went-around', 'fuel', 'in-hold', 'on-final'] as const);

export class Sight {
  readonly planes = new Map<string, Plane>();
  readonly shut: Record<Strip, { at: number; heard: number; until: number; reason: string } | null> = { long: null, short: null };
  /** Planes that report something and never called us. We must have missed that, or we have only just been started. */ readonly strangers = new Map<string, number>();
  /** Broken down on a runway. */ readonly stuck = new Map<string, { strip: Strip; crossing: boolean; at: number }>();
  wind: Wind & { at: number } = { from: 0, knots: 0, at: -1 };
  private readonly runwayAt: Record<Strip, number> = { long: -1, short: -1 };
  /** What we would have to know before we may propose anything. Not knowing the wind is not the same as no wind. */
  missing(): string[] { return [...(this.wind.at < 0 ? ['the wind'] : []), ...(['long', 'short'] as const).filter(s => this.runwayAt[s] < 0).map(s => `if the ${s} runway is open`), ...this.strangers.keys()]; }
  private readonly heard = new Set<number>();
  /** Every word of the last ten seconds. A plane remembers only the last thing that it was told, and with three names alike that is not enough. */ told: { command: Command; at: number }[] = [];

  hear(r: Report, now: number): void {
    if (this.heard.has(r.id)) return;
    this.heard.add(r.id);
    if (r.kind === 'wind') { if (r.at >= this.wind.at) this.wind = { from: r.from, knots: r.knots, at: r.at }; return; }
    if (r.kind === 'runway') {
      if (r.at < this.runwayAt[r.strip]) return;
      this.runwayAt[r.strip] = r.at; this.shut[r.strip] = r.open ? null : { at: r.at, heard: now, until: r.at + r.seconds, reason: r.reason };
      return;
    }
    if (r.kind === 'arrival' || r.kind === 'departure') {
      const arrival = r.kind === 'arrival';
      this.planes.set(r.flight, {
        id: r.flight, size: r.size, arrival, asked: r.at, hold: arrival ? r.hold : 'ALDER', phase: arrival ? 'hold' : 'apron', runway: null, spot: null, pace: 1, freeAt: 0, emergency: null,
        fuel: arrival ? [{ at: r.at, minutes: r.fuel }] : [], lowSince: null, slot: !arrival && r.slot ? r.slot : null, lostSlot: false, readyAt: 0, out: null, misses: 0, acting: null, cleared: null,
        silent: null, lastWord: r.at, toldAt: -1000, moment: null, wrong: null, finalAt: Infinity, engineAt: null, lineAt: 0, was: null, astray: 0, slowAt: Infinity, circled: false, leftAt: 0, rolls: null, byHand: false,
      });
      return;
    }
    const p = this.planes.get(r.flight); if (!p) { if (!['vacated', 'airborne', 'lost', 'landed'].includes(r.kind)) this.strangers.set(r.flight, now); else this.strangers.delete(r.flight); return; }
    if (p.silent && r.at > p.silent.noticed && BY_RADIO.has(r.kind)) this.alive(p, r.kind);
    switch (r.kind) {
      case 'position': {
        if (p.spot && r.at <= p.spot.at) break;
        const t = SPEED[p.size]; p.was = p.spot; p.spot = { x: r.x, y: r.y, at: r.at, speed: r.speed };
        p.pace = r.speed > (t.way + t.final) / 2 ? r.speed / t.way : r.speed / t.final;
        // The dot tells more than the radio. It has slowed down: it is on the final, whether it says so or not.
        if (p.phase === 'way' && r.at >= p.leftAt && r.speed <= (t.way + t.final) / 2) { p.slowAt = Math.min(p.slowAt, r.at); if (p.silent) p.phase = 'final'; }
        // And it flies somewhere, whatever it has read back.
        if (p.phase === 'way' && p.runway && p.was && p.was.at >= p.leftAt && p.slowAt === Infinity) p.astray = this.off(p, p.runway) > 0.35 ? p.astray + 1 : 0;
        if (p.phase === 'hold' && r.at >= p.freeAt && Math.abs(distance(r, HOLDS[p.hold]) - HOLD_RADIUS) < 40) p.circled = true;
        break;
      }
      case 'fuel': p.fuel.push({ at: r.at, minutes: r.minutes }); p.fuel.sort((a, b) => a.at - b.at); this.word(p, r.at); break;
      case 'emergency': if (r.what === 'engine') { p.engineAt = r.at; if (p.acting && 'runway' in p.acting.command && STRIP[p.acting.command.runway] === 'short') p.acting = null; } // he drops the approach that he has just read back
        p.emergency = { what: [...(p.emergency?.what ?? []), r.what], since: p.emergency?.since ?? now }; this.word(p, r.at); break;
      case 'readback': this.readback(p, r.command, r.runway, now); break;
      case 'unable': this.word(p, r.at); if (r.command === 'go-around' && p.phase === 'way') { p.phase = 'hold'; p.runway = null; p.circled = false; } // he had never left. Only for one that we believe on his way: a plane that has landed says "unable" too
        p.out = null; p.misses = 0; p.acting = null; p.rolls = null; if (r.command === 'take-off') { p.phase = r.reason === 'wind' ? 'entering' : 'line'; } break;
      case 'not-ready': this.word(p, r.at); p.out = null; p.misses = 0; p.readyAt = Math.max(p.readyAt, r.at + r.seconds); p.rolls = null; p.acting = null; break;
      case 'ready': p.readyAt = Math.min(p.readyAt, r.at); break;
      case 'went-around': this.word(p, r.at); this.around(p, r.runway, r.reason === 'told', now); break;
      case 'lost': p.phase = 'gone'; p.out = null; p.acting = null; break;
      case 'in-hold': if (p.phase === 'hold' || p.phase === 'over') { p.phase = 'hold'; p.byHand = false; this.word(p, r.at); } break;
      case 'on-final': if (p.phase === 'way' || p.phase === 'final') { p.phase = 'final'; p.runway = r.runway; p.finalAt = r.at; } this.word(p, r.at); break;
      // Reports overtake each other: "landed" and "stopped" can be heard after "vacated". Gone stays gone.
      case 'landed': if (p.phase !== 'gone') p.phase = 'down'; p.runway = r.runway; p.moment = r.at; break;
      case 'stopped': if (p.phase !== 'gone') this.stuck.set(p.id, { strip: STRIP[r.runway], crossing: r.onCrossing, at: r.at }); break;
      case 'vacated': this.stuck.delete(p.id); if (p.arrival) p.phase = 'gone'; else { p.phase = 'line'; p.rolls = null; } break;
      case 'at-line': if (p.phase === 'taxi' || p.phase === 'line') { p.phase = 'line'; p.runway = r.runway; } break;
      case 'new-slot': p.slot = [r.from, Infinity]; p.lostSlot = true; break;
      case 'rolling': if (p.phase !== 'gone') p.phase = 'rolling'; p.runway = r.runway; p.moment = r.at; break;
      case 'airborne': p.phase = 'gone'; if (p.moment === null) p.moment = r.at - TAKE_OFF[p.size].seconds; break;
    }
  }

  private word(p: Plane, at: number): void { p.lastWord = Math.max(p.lastWord, at); }

  /** Somebody else, with nearly the same name, was told this a moment ago. */
  private meantFor(p: Plane, word: Command['kind'], now: number): boolean {
    return this.told.some(t => now - t.at < 10 && t.command.kind === word && soundAlike(p.id, t.command.flight));
  }

  /** Name first, then the word, then the runway. Whatever does not fit is noted in `wrong`, and taken back in this second.
   *  Unless nobody with such a name was told anything like it: then a person has said it himself, and it is as good as ours. */
  private readback(p: Plane, word: Command['kind'], runway: Runway | undefined, now: number): void {
    this.word(p, now);
    const ours = p.out?.command, byHand = ours?.kind !== word && !this.meantFor(p, word, now), heard = { kind: word, flight: p.id, ...(runway ? { runway } : {}) } as Command;
    const said = byHand ? heard : ours, right = said !== undefined && said.kind === word && ('runway' in said ? said.runway === runway : true);
    if (byHand) p.byHand = true;
    if (!right && (word === 'cancel' || word === 'go-around')) return; // done already, there is nothing to take back
    if (!right) { p.wrong = { command: heard, at: now }; return; }
    p.out = null; p.misses = 0; p.wrong = null;
    if (word === 'land') p.cleared = runway!;
    else if (word === 'approach' || word === 'line' || word === 'take-off') { p.acting = { command: said, at: now + 6 }; if (word === 'take-off') p.rolls = { lo: now + 26, hi: now + 41 }; }
    else { p.acting = null; p.cleared = null; if (word === 'cancel' && p.phase !== 'entering') p.rolls = null; }
  }

  private around(p: Plane, runway: Runway, told: boolean, now: number): void {
    p.cleared = null; p.acting = null; p.circled = false;
    const eta = this.arrivesAt(p, runway, now), near = p.phase === 'final' && (eta.lo - now) * SPEED[p.size].final * p.pace <= 2000 + SPEED[p.size].final * 2;
    if (!told || near) { p.phase = 'over'; p.runway = runway; p.freeAt = eta.hi + 61; }
    else { p.phase = 'hold'; p.runway = null; }
  }

  /** What the pilots do by themselves in the meantime. */
  tick(now: number): void {
    for (const p of this.planes.values()) {
      if (p.acting && now >= p.acting.at) {
        const c = p.acting.command; p.acting = null;
        if (c.kind === 'approach') { p.phase = 'way'; p.runway = c.runway; p.cleared = null; p.circled = false; p.leftAt = now; p.finalAt = Infinity; p.astray = 0; p.slowAt = Infinity; }
        if (c.kind === 'line') { p.phase = 'taxi'; p.runway = c.runway; }
        if (c.kind === 'take-off') p.phase = 'entering';
      }
      if (p.phase === 'over' && now >= p.freeAt) { p.phase = 'hold'; p.runway = null; p.circled = false; }
      if (p.lowSince === null && p.arrival && p.phase !== 'gone' && p.phase !== 'down' && this.fuelNow(p, now) <= 20) p.lowSince = now;
      // A living radio reports its fuel every five minutes, and no report is later than 30 seconds.
      if (p.arrival && !p.silent && ['hold', 'way', 'final', 'over'].includes(p.phase)) {
        const n = Math.floor((now - p.asked - 32) / 300), due = p.asked + 300 * n;
        if (n >= 1 && !p.fuel.some(f => f.at >= due)) this.fallSilent(p, now);
        // On the final for more than thirty seconds, and it has not said so.
        if (p.phase === 'way' && now > p.slowAt + 32) { this.fallSilent(p, now); p.phase = 'final'; }
        // It read back "approach", and its dot does something else: the radio died in between.
        if (p.phase === 'way' && p.astray >= 2) this.stray(p, now);
      }
    }
  }
  private stray(p: Plane, now: number): void {
    this.fallSilent(p, now); p.astray = 0;
    if (p.spot && Math.abs(distance(p.spot, HOLDS[p.hold]) - HOLD_RADIUS) < 60) { p.phase = 'hold'; p.runway = null; p.circled = true; } else p.runway = this.heading(p);
  }
  fallSilent(p: Plane, now: number): void { p.silent ??= { since: p.lastWord, noticed: now }; p.out = null; p.acting = null; }
  /** It has said something after we had given up on it. We were wrong, and nothing is worse than a plane that nobody talks to any more. */
  private alive(p: Plane, kind: Report['kind']): void {
    p.silent = null; p.misses = 0; p.astray = 0; p.slowAt = Infinity;
    const circling = p.spot !== null && Math.abs(distance(p.spot, HOLDS[p.hold]) - HOLD_RADIUS) < 60;
    if (kind === 'in-hold' || (circling && p.phase === 'way')) { p.phase = 'hold'; p.runway = null; p.circled = false; }
  }

  // ---- fuel ----

  /** Minutes burned in a minute, as the reports say, and never less than one. */
  burn(p: Plane): number {
    const a = p.fuel[0], b = p.fuel.at(-1);
    return !a || !b || a === b ? 1 : Math.max(1, (a.minutes - b.minutes) / ((b.at - a.at) / 60));
  }
  fuelNow(p: Plane, now: number): number { const f = p.fuel.at(-1); return f ? f.minutes - ((now - f.at) / 60) * this.burn(p) : Infinity; }
  /** The last second at which it still has `minutes` left. The reports are rounded down, so there is a little more. */
  fuelUntil(p: Plane, minutes: number): number { const f = p.fuel.at(-1); return f ? f.at + ((f.minutes - minutes) / this.burn(p)) * 60 : Infinity; }

  // ---- when will it be where ----

  /** Where a plane that waits will be at second `t`: on its circle, or on its way back to it. */
  private waitingAt(p: Plane, t: number): Point {
    const c = HOLDS[p.hold], s = p.spot; if (!s) return c;
    const v = SPEED[p.size].way * p.pace, d = distance(s, c), out = d - HOLD_RADIUS, go = v * Math.max(0, t - Math.max(s.at, p.freeAt));
    if (out > 60 && go < out) return { x: s.x + ((c.x - s.x) * go) / d, y: s.y + ((c.y - s.y) * go) / d };
    const angle = Math.atan2(s.y - c.y, s.x - c.x) + (out > 60 ? go - out : go) / HOLD_RADIUS;
    return { x: c.x + HOLD_RADIUS * Math.cos(angle), y: c.y + HOLD_RADIUS * Math.sin(angle) };
  }
  private flight(p: Plane, from: Point, runway: Runway): number { return distance(from, along(runway, -FINAL)) / (SPEED[p.size].way * p.pace) + FINAL / (SPEED[p.size].final * p.pace); }

  /** When it is over the threshold if it leaves the hold at one of these seconds. */
  ifLeaving(p: Plane, runway: Runway, from: number, to: number): Window {
    let lo = Infinity, hi = -Infinity;
    for (let t = from; t <= to; t++) { const at = t + this.flight(p, this.waitingAt(p, t), runway); lo = Math.min(lo, at); hi = Math.max(hi, at); }
    return { lo: Math.floor(lo) - 1, hi: Math.ceil(hi) + 1 };
  }
  /** If we say "approach" at `now`. */
  ifSent(p: Plane, runway: Runway, now: number): Window { return this.ifLeaving(p, runway, now + 9, now + 14); }

  /** When a plane on its way, or on the final, is over the threshold of `runway`. */
  arrivesAt(p: Plane, runway: Runway, now: number): Window {
    const s = p.spot, t = SPEED[p.size]; if (!s) return { lo: now, hi: now + 600 };
    if (p.phase === 'way' && s.at < p.leftAt) return this.ifLeaving(p, runway, p.leftAt, p.leftAt);
    const slow = s.speed < (t.way + t.final) / 2;
    const at = s.at + (slow ? distance(s, along(runway, 0)) / s.speed : this.flight(p, s, runway));
    return { lo: Math.floor(at) - 1, hi: Math.ceil(at) + 2 };
  }
  /** On the way to one runway, and we say another one now. */
  ifTurned(p: Plane, runway: Runway, now: number): Window {
    const s = p.spot, goal = p.runway ? along(p.runway, -FINAL) : null; if (!s || !goal) return { lo: now, hi: now + 600 };
    const at = (t: number): number => { const d = distance(s, goal), go = Math.min(d, s.speed * (t - s.at)); return t + this.flight(p, { x: s.x + ((goal.x - s.x) * go) / d, y: s.y + ((goal.y - s.y) * go) / d }, runway); };
    return { lo: Math.floor(Math.min(at(now + 9), at(now + 14))) - 1, hi: Math.ceil(Math.max(at(now + 9), at(now + 14))) + 2 };
  }
  /** Still before the final for so many seconds. */
  beforeFinal(p: Plane, now: number): number { return p.phase === 'way' && p.spot && p.runway ? (p.spot.speed < (SPEED[p.size].way + SPEED[p.size].final) / 2 ? 0 : distance(p.spot, along(p.runway, -FINAL)) / p.spot.speed - (now - p.spot.at)) : 0; }
  /** Meters to the threshold, on the final. */
  metersOut(p: Plane, now: number): number { return p.spot && p.runway ? distance(p.spot, along(p.runway, 0)) - p.spot.speed * (now - p.spot.at) : Infinity; }

  // ---- a plane with a dead radio ----

  /** The long runway, against the wind. */
  silentRunway(): Runway { return windOn('09', this.wind).tail < windOn('27', this.wind).tail ? '09' : '27'; }
  /** A silent plane in its hold leaves it 300 seconds after its radio died. When that was, we know only roughly. */
  willCome(p: Plane, now: number): { runway: Runway } & Window {
    const runway = this.silentRunway(), v = SPEED[p.size], fly = this.flight(p, HOLDS[p.hold], runway), circle = HOLD_RADIUS / (v.way * p.pace), { since, noticed } = p.silent!;
    return { runway, lo: Math.floor(Math.max(now, since + 300) + fly - circle), hi: Math.ceil(Math.max(now, noticed + 300) + fly + circle) };
  }
  /** True when a plane that should circle has left its circle. */
  hasLeft(p: Plane): boolean { return p.phase === 'hold' && p.circled && p.spot !== null && Math.abs(distance(p.spot, HOLDS[p.hold]) - HOLD_RADIUS) > 90; }
  /** Still in the air behind the threshold: it has gone around. Planes on the ground send no dots. */
  hasPassed(p: Plane): boolean { return p.phase === 'final' && p.spot !== null && p.runway !== null && distance(p.spot, along(p.runway, -FINAL)) > FINAL + 150; }
  /** Which end of the long runway its dots point to. */
  heading(p: Plane): Runway {
    return !p.spot || !p.was ? this.silentRunway() : this.off(p, '09') < this.off(p, '27') ? '09' : '27';
  }
  /** The angle between where it flies and the beginning of that final. */
  private off(p: Plane, runway: Runway): number {
    const s = p.spot, w = p.was; if (!s || !w) return 0;
    const g = along(runway, -FINAL), a = Math.atan2(g.y - w.y, g.x - w.x) - Math.atan2(s.y - w.y, s.x - w.x);
    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  }

  other(runway: Runway): Runway { return OTHER_END[runway]; }
}
