// The world: planes, pilots, wind and runways, second by second. It decides what really happens and writes it down.
// The tower gets reports and gives commands. It is never handed anything else.
import {
  DECISION, ENTRY, FINAL, HOLD_RADIUS, HOLDS, LANDING, LAST_LOOK, LATE_AT_MOST, OTHER_END, READBACK, RUNWAYS, SPEED, SPREAD, STRIP,
  TAKE_OFF, TAXI_SPEED, THINK, TO_CROSSING, along, distance, onRoad, roadPoint, soundAlike, taxiSeconds, windAllows, windOn,
} from './airport.ts';
import type { Point, Runway, Strip, Wind } from './airport.ts';
import type { AroundReason, Command, Day, Flight, Log, LogEvent, Report, Tower } from './types.ts';

type Phase =
  | 'later'                                                                       // has not called yet
  | 'hold' | 'way' | 'final' | 'rollout' | 'standing' | 'climb' | 'back'          // arrivals
  | 'apron' | 'taxi' | 'line' | 'entry' | 'roll' | 'away' | 'leaving'             // departures
  | 'done';
type Leg = { from: Point; to: Point; start: number; end: number };
type Plane = {
  f: Flight; phase: Phase; x: number; y: number; since: number; leg: Leg | null; pace: number;
  runway: Runway | null; cleared: Runway | null; around: AroundReason | null; decided: boolean; looked: boolean; passed: boolean;
  angle: number; road: [number, number]; until: number; flown: number; declared: boolean;
  silent: boolean; silentSince: number; slot: [number, number] | null; missedSlot: boolean; readyAt: number | null; asked: boolean;
  // the radio
  calls: number; badCall: boolean; lastReadback: number;
  pending: { command: Command; readAt: number; actAt: number | null; done: boolean } | null;
};

/** A number from 0 to 1 that depends only on the seed and the words, never on what was asked before. */
export const chance = (seed: number, ...words: (string | number)[]): number => {
  let h = 2166136261 ^ seed;
  for (const ch of words.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 16), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const between = ([low, high]: readonly [number, number], p: number): number => low + Math.floor(p * (high - low + 1));
const AIRBORNE_ARRIVAL: readonly Phase[] = ['hold', 'way', 'final', 'climb', 'back'];
const WORDS: readonly Command['kind'][] = ['approach', 'land', 'line', 'take-off', 'go-around', 'cancel'];
const RADIO: readonly Report['kind'][] = ['readback', 'unable', 'not-ready', 'ready', 'emergency', 'arrival', 'departure', 'went-around', 'lost'];
const PILOT: readonly Report['kind'][] = ['on-final', 'went-around', 'in-hold', 'fuel', 'emergency']; // never from a dead radio
const CUT_OFF = 4 * 3600; // after the last first call

export class World {
  readonly log: Log;
  now = 0;
  private readonly day: Day;
  private readonly tower: Tower;
  private readonly planes: Plane[];
  private readonly byId = new Map<string, Plane>();
  private readonly closed: Record<Strip, boolean> = { long: false, short: false };
  private wind: Wind = { from: 0, knots: 0 };
  private mail: { at: number; report: Report }[] = [];
  private lastId = 0;
  private readonly lastCall: number;

  constructor(day: Day, tower: Tower) {
    this.day = day; this.tower = tower;
    this.log = { day, events: [], tracks: {}, end: 0, unfinished: [] };
    this.lastCall = Math.max(0, ...day.flights.map(f => f.at));
    this.planes = day.flights.map(f => ({
      f, phase: 'later', x: 0, y: 0, since: 0, leg: null, pace: 1 + SPREAD * (2 * chance(day.seed, f.id, 'pace') - 1),
      runway: null, cleared: null, around: null, decided: false, looked: false, passed: false,
      angle: 0, road: [onRoad('APRON'), onRoad('APRON')], until: 0, flown: 0, declared: false,
      silent: false, silentSince: 0, slot: f.slot ?? null, missedSlot: false, readyAt: null, asked: false,
      calls: 0, badCall: false, lastReadback: -1000, pending: null,
    }));
    for (const p of this.planes) this.byId.set(p.f.id, p);
  }

  /** One second. False when the day is over. */
  step(): boolean {
    const t = this.now;
    this.weather(t);
    for (const p of this.planes) if (p.phase !== 'done') this.move(p, t);
    const due = this.mail.filter(m => m.at <= t);
    if (due.length) {
      this.mail = this.mail.filter(m => m.at > t);
      for (const { report } of due) {
        if (report.kind !== 'position') this.write({ t, kind: 'heard', report });
        this.tower.hear({ ...report });
      }
    }
    for (const command of this.tower.tick(t)) this.say(command, t);
    if (t % 5 === 0) for (const p of this.planes) if (p.phase !== 'later' && p.phase !== 'done') {
      const track = this.log.tracks[p.f.id] ??= [], last = track.at(-1), row: [number, number, number, number] = [t, Math.round(p.x), Math.round(p.y), this.fuel(p) === null ? -1 : Math.round((this.fuel(p) ?? 0) * 100) / 100];
      if (p.f.kind === 'departure' && last && last[1] === row[1] && last[2] === row[2] && track.at(-2)?.[1] === row[1] && track.at(-2)?.[2] === row[2]) last[0] = t; // a parked plane keeps two rows
      else track.push(row);
    }
    this.now++;
    const over = this.planes.every(p => p.phase === 'done') || t >= this.lastCall + CUT_OFF;
    if (over) { this.log.end = t; this.log.unfinished = this.planes.filter(p => p.phase !== 'done').map(p => p.f.id); }
    return !over;
  }

  // ---- weather and runways ----

  private weather(t: number): void {
    for (const w of this.day.wind) if (w.at === t || (t === 0 && w.at < 0)) {
      this.wind = { from: w.from, knots: w.knots };
      this.write({ t, kind: 'wind', from: w.from, knots: w.knots });
      this.report({ kind: 'wind', from: w.from, knots: w.knots }, t);
    }
    if (t === 0) for (const strip of ['long', 'short'] as const) this.report({ kind: 'runway', strip, open: true, reason: 'start of the day', seconds: 0 }, t);
    for (const c of this.day.closures) {
      if (c.at === t) {
        this.closed[c.strip] = true;
        this.write({ t, kind: 'closed', strip: c.strip, reason: c.reason });
        this.report({ kind: 'runway', strip: c.strip, open: false, reason: c.reason, seconds: c.seconds }, t);
      } else if (c.at + c.seconds === t) {
        this.closed[c.strip] = false;
        this.write({ t, kind: 'opened', strip: c.strip, reason: c.reason });
        this.report({ kind: 'runway', strip: c.strip, open: true, reason: c.reason, seconds: 0 }, t);
      }
    }
  }

  // ---- planes ----

  private move(p: Plane, t: number): void {
    if (p.phase === 'later') { if (t >= p.f.at) this.call(p, t); return; }
    this.troubles(p, t);
    if (p.pending) this.radio(p, t);
    if (p.leg) {
      const k = Math.min(1, Math.max(0, (t - p.leg.start) / (p.leg.end - p.leg.start)));
      p.x = p.leg.from.x + (p.leg.to.x - p.leg.from.x) * k; p.y = p.leg.from.y + (p.leg.to.y - p.leg.from.y) * k;
    }
    const there = p.leg !== null && t >= p.leg.end, age = t - p.since, size = p.f.size, runway = p.runway;
    if (p.phase === 'hold') {
      const c = HOLDS[p.f.hold ?? 'ALDER'], a = p.angle + (SPEED[size].way * p.pace * age) / HOLD_RADIUS;
      p.x = c.x + HOLD_RADIUS * Math.cos(a); p.y = c.y + HOLD_RADIUS * Math.sin(a);
      if (p.silent && t >= p.silentSince + 300 && age >= 120 && !this.closed.long) this.leave(p, this.bestLong(), t);
    } else if (p.phase === 'way' && there && runway) this.onFinal(p, runway, t);
    else if (p.phase === 'final' && runway) this.final(p, runway, t);
    else if (p.phase === 'rollout' && runway) this.rollout(p, runway, t);
    else if (p.phase === 'standing' && runway && t >= p.until) this.vacate(p, runway, t, 'done');
    else if (p.phase === 'climb' && there) this.goBack(p, t);
    else if (p.phase === 'back' && there) {
      const c = HOLDS[p.f.hold ?? 'ALDER'];
      p.angle = Math.atan2(p.y - c.y, p.x - c.x);
      this.enter(p, 'hold', t);
      this.mark(p, 'in-hold', t); this.report({ kind: 'in-hold', flight: p.f.id, hold: p.f.hold ?? 'ALDER' }, t);
    } else if (p.phase === 'taxi' && runway) {
      const [a, b] = p.road, s = Math.abs(b - a) <= TAXI_SPEED * age ? b : a + Math.sign(b - a) * TAXI_SPEED * age, at = roadPoint(s);
      p.x = at.x; p.y = at.y;
      if (t >= p.until) { this.enter(p, 'line', t); this.write({ t, kind: 'at-line', flight: p.f.id, runway, x: p.x, y: p.y }); this.report({ kind: 'at-line', flight: p.f.id, runway }, t); }
    } else if (p.phase === 'entry' && there && runway) {
      if (!windAllows(size, runway, this.wind)) { this.report({ kind: 'unable', flight: p.f.id, command: 'take-off', runway, reason: 'wind' }, t); this.leaveRunway(p, runway, t); }
      else {
        this.enter(p, 'roll', t); p.passed = false;
        this.write({ t, kind: 'rolls', flight: p.f.id, runway, x: p.x, y: p.y }); this.report({ kind: 'rolling', flight: p.f.id, runway }, t);
      }
    } else if (p.phase === 'leaving' && there && runway) this.vacate(p, runway, t, 'line');
    else if ((p.phase === 'roll' || p.phase === 'away') && runway) {
      const { seconds, push, climb } = TAKE_OFF[size], fast = climb / push;
      const s = age <= fast ? (push * age * age) / 2 : (push * fast * fast) / 2 + climb * (age - fast), at = along(runway, s);
      p.x = at.x; p.y = at.y; this.pass(p, runway, s, t);
      if (p.phase === 'roll' && age >= seconds) { p.phase = 'away'; this.write({ t, kind: 'airborne', flight: p.f.id, runway, x: p.x, y: p.y }); this.report({ kind: 'airborne', flight: p.f.id, runway }, t); }
      else if (age >= 150) this.enter(p, 'done', t);
    }
    if (AIRBORNE_ARRIVAL.includes(p.phase) && (t - p.f.at) % 10 === 0) this.report({ kind: 'position', flight: p.f.id, x: Math.round(p.x), y: Math.round(p.y), speed: Math.round(this.speed(p) * 10) / 10 }, t);
  }

  private call(p: Plane, t: number): void {
    const { id, size, kind, slot } = p.f;
    if (kind === 'arrival') {
      p.angle = 2 * Math.PI * chance(this.day.seed, id, 'angle');
      const hold = p.f.hold ?? 'ALDER', c = HOLDS[hold];
      p.x = c.x + HOLD_RADIUS * Math.cos(p.angle); p.y = c.y + HOLD_RADIUS * Math.sin(p.angle);
      this.enter(p, 'hold', t);
      this.report({ kind: 'arrival', flight: id, size, hold, fuel: Math.floor(p.f.fuel ?? 60) }, t);
    } else {
      const at = roadPoint(onRoad('APRON')); p.x = at.x; p.y = at.y;
      this.enter(p, 'apron', t);
      this.report({ kind: 'departure', flight: id, size, ...(slot ? { slot: [slot[0], slot[1]] } : {}) }, t);
    }
    this.mark(p, 'called', t);
  }

  /** Fuel, sick people, dead radios, slots, crews that are ready now. */
  private troubles(p: Plane, t: number): void {
    const { f } = p, age = t - f.at, id = f.id;
    if (AIRBORNE_ARRIVAL.includes(p.phase)) {
      p.flown++;
      const fuel = this.fuel(p) ?? 0;
      if (fuel <= 0) { this.mark(p, 'ran-dry', t); this.report({ kind: 'lost', flight: id }, t); this.enter(p, 'done', t); return; }
      if (age > 0 && age % 300 === 0 && !p.silent) this.report({ kind: 'fuel', flight: id, minutes: Math.floor(fuel + 1e-9) }, t);
      const e = f.emergency;
      if (!p.silent && ((e && age === e.after) || (fuel < 15 && !f.quiet && !p.declared))) {
        const what = e && age === e.after ? e.what : 'fuel';
        if (what === 'fuel') p.declared = true;
        this.write({ t, kind: 'emergency', flight: id, what, fuel: Math.round(fuel * 10) / 10 });
        this.report({ kind: 'emergency', flight: id, what }, t);
      }
      if (f.silentAfter === age) { p.silent = true; p.silentSince = t; p.pending = null; this.mark(p, 'silent', t); }
    }
    if (p.readyAt === t) { p.readyAt = null; this.report({ kind: 'ready', flight: id }, t); }
    if (p.slot && t > p.slot[1] && !p.missedSlot && !['roll', 'away'].includes(p.phase)) {
      p.missedSlot = true; p.slot = [p.slot[1] + 1200, Infinity];
      this.mark(p, 'slot-missed', t); this.report({ kind: 'new-slot', flight: id, from: p.slot[0] }, t);
    }
  }

  // ---- arrivals ----

  private leave(p: Plane, runway: Runway, t: number): void {
    if (p.phase === 'hold') this.mark(p, 'leaves-hold', t);
    p.runway = runway; p.cleared = null;
    this.enter(p, 'way', t); this.fly(p, along(runway, -FINAL), SPEED[p.f.size].way * p.pace, t);
  }
  private onFinal(p: Plane, runway: Runway, t: number): void {
    const late = t - (p.leg?.end ?? t);
    this.enter(p, 'final', t); this.fly(p, along(runway, 0), SPEED[p.f.size].final * p.pace, t - late);
    p.decided = false; p.looked = false; p.around = null; p.cleared = null;
    this.write({ t, kind: 'on-final', flight: p.f.id, runway, x: p.x, y: p.y }); this.report({ kind: 'on-final', flight: p.f.id, runway }, t);
  }
  private final(p: Plane, runway: Runway, t: number): void {
    const left = (p.leg?.end ?? t) - t, meters = left * SPEED[p.f.size].final * p.pace, id = p.f.id;
    const around = (reason: AroundReason): void => { p.around = reason; this.write({ t, kind: 'around', flight: id, runway, reason, x: p.x, y: p.y }); this.report({ kind: 'went-around', flight: id, runway, reason }, t); };
    if (!p.decided && meters <= DECISION) { p.decided = true; if (p.cleared !== runway && !p.silent && !p.around) around('no-clearance'); }
    if (!p.looked && left <= LAST_LOOK) {
      p.looked = true;
      if (!p.around && this.somebodyOn(STRIP[runway], p)) around('not-free');
      else if (!p.around && !windAllows(p.f.size, runway, this.wind)) around('wind');
    }
    if (left > 0) return;
    if (p.around) {
      this.write({ t, kind: 'over', flight: id, runway, reason: p.around, x: p.x, y: p.y });
      this.enter(p, 'climb', t); this.fly(p, along(runway, 60 * SPEED[p.f.size].final), SPEED[p.f.size].final, t);
    } else {
      this.enter(p, 'rollout', t); p.passed = false; p.leg = null;
      p.until = t + LANDING[p.f.size].seconds + between([-4, 4], chance(this.day.seed, id, 'roll'));
      this.write({ t, kind: 'threshold', flight: id, runway, x: p.x, y: p.y, fuel: Math.round((this.fuel(p) ?? 0) * 100) / 100 });
      this.report({ kind: 'landed', flight: id, runway }, t);
    }
  }
  private rollout(p: Plane, runway: Runway, t: number): void {
    const breaks = p.f.stops, onCrossing = breaks?.where === 'crossing', speed = SPEED[p.f.size].final;
    const far = onCrossing ? TO_CROSSING[runway] : LANDING[p.f.size].roll, long = onCrossing ? 35 : p.until - p.since;
    const s = far * (1 - (1 - Math.min(1, (t - p.since) / long)) ** Math.max(1.2, (speed * long) / far)), at = along(runway, s);
    p.x = at.x; p.y = at.y; if (!onCrossing) this.pass(p, runway, s, t);
    if (t < p.since + long) return;
    if (!breaks) { this.vacate(p, runway, t, 'done'); return; }
    this.enter(p, 'standing', t); p.until = t + breaks.seconds;
    this.write({ t, kind: 'stopped', flight: p.f.id, runway, onCrossing, x: p.x, y: p.y });
    this.report({ kind: 'stopped', flight: p.f.id, runway, onCrossing }, t);
  }
  private goBack(p: Plane, t: number): void {
    const c = HOLDS[p.f.hold ?? 'ALDER'], d = distance(p, c), k = d > 0 ? HOLD_RADIUS / d : 0;
    p.runway = null; p.cleared = null; p.around = null;
    this.enter(p, 'back', t); this.fly(p, { x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }, SPEED[p.f.size].way * p.pace, t);
  }
  /** Where a plane with a dead radio goes: the long runway, against the wind. */
  private bestLong(): Runway { return windOn('09', this.wind).tail < windOn('27', this.wind).tail ? '09' : '27'; }

  // ---- the radio ----

  /** Why the pilot cannot do this now, or null. */
  private cannot(p: Plane, c: Command, t: number): string | null {
    const arrival = p.f.kind === 'arrival', wrong = arrival ? 'we are an arrival' : 'we are a departure';
    switch (c.kind) {
      case 'cancel': return null;
      case 'go-around': return !arrival ? wrong : p.phase === 'way' || p.phase === 'final' ? null : 'we are not on an approach';
      case 'approach': return !arrival ? wrong : p.f.size === 'heavy' && STRIP[c.runway] === 'short' ? 'the runway is too short for us'
        : p.f.emergency?.what === 'engine' && t - p.f.at >= p.f.emergency.after && STRIP[c.runway] === 'short' ? 'we need the long runway'
        : ['hold', 'way', 'back'].includes(p.phase) ? null : p.phase === 'climb' ? 'we are still climbing' : 'we are on the final';
      case 'land': return !arrival ? wrong : p.phase !== 'final' || p.around ? 'we are not on the final' : p.runway !== c.runway ? `we are on the final of ${p.runway}` : null;
      case 'line': return arrival ? wrong : p.f.size === 'heavy' && STRIP[c.runway] === 'short' ? 'the runway is too short for us' : ['apron', 'taxi', 'line'].includes(p.phase) ? null : 'we are on the runway';
      case 'take-off': return arrival ? wrong : p.phase !== 'line' ? 'we are not at the line' : p.runway !== c.runway ? `we are at the line of ${p.runway}` : null;
    }
  }

  private say(told: Command, t: number): void {
    const c: Command = { ...told };
    if (!WORDS.includes(c.kind) || ('runway' in c && !RUNWAYS.includes(c.runway)) || (['approach', 'land', 'line', 'take-off'].includes(c.kind) && !('runway' in c))) throw new Error(`not a command: ${JSON.stringify(told)}`);
    this.write({ t, kind: 'said', command: c });
    const p = this.byId.get(c.flight), seed = this.day.seed;
    if (!p || p.phase === 'later' || p.phase === 'done' || p.phase === 'away') { this.write({ t, kind: 'missed', flight: c.flight, command: c }); return; }
    const n = ++p.calls, luck = (what: string): number => chance(seed, c.flight, n, what), sure = t - p.lastReadback < THINK || p.badCall;
    if (p.silent || (!sure && luck('lost') < this.day.radio.lost)) { p.badCall = true; this.write({ t, kind: 'missed', flight: c.flight, command: c }); return; }
    if (!sure && c.kind !== 'cancel') {
      const twin = this.planes.find(o => o.phase !== 'later' && o.phase !== 'done' && !o.silent && !o.pending && soundAlike(o.f.id, c.flight) && this.cannot(o, c, t) === null);
      if (twin && this.cannot(p, c, t) === null && luck('twin') < this.day.radio.wrongPlane) {
        p.badCall = true; this.write({ t, kind: 'misheard', flight: c.flight, by: twin.f.id, command: c, as: { ...c, flight: twin.f.id } });
        this.take(twin, { ...c, flight: twin.f.id }, t, luck('time')); return;
      }
      if ((c.kind === 'approach' || c.kind === 'line') && luck('runway') < this.day.radio.wrongRunway) {
        const others = RUNWAYS.filter(r => r !== c.runway && this.cannot(p, { ...c, runway: r }, t) === null);
        const heard = luck('which') < 0.5 && others.includes(OTHER_END[c.runway]) ? OTHER_END[c.runway] : others[Math.floor(luck('other') * others.length)];
        if (heard) { p.badCall = true; this.write({ t, kind: 'misheard', flight: c.flight, by: c.flight, command: c, as: { ...c, runway: heard } }); this.take(p, { ...c, runway: heard }, t, luck('time')); return; }
      }
    }
    p.badCall = false; this.take(p, c, t, luck('time'));
  }

  private take(p: Plane, c: Command, t: number, luck: number): void {
    const done = c.kind === 'cancel' || c.kind === 'go-around';
    if (c.kind === 'cancel') this.cancel(p, t);
    const why = this.cannot(p, c, t);
    if (c.kind === 'go-around' && why === null) this.breakOff(p, t);
    p.pending = { command: c, readAt: t + between(READBACK, luck), actAt: null, done: done && why === null };
  }

  private radio(p: Plane, t: number): void {
    const q = p.pending; if (!q) return;
    const c = q.command, runway = 'runway' in c ? { runway: c.runway } : {};
    if (t === q.readAt) {
      const why = q.done ? null : this.cannot(p, c, t), wait = c.kind === 'take-off' ? this.notReady(p, t) : null;
      p.lastReadback = t;
      if (why) this.report({ kind: 'unable', flight: p.f.id, command: c.kind, ...runway, reason: why }, t);
      else if (wait) this.report({ kind: 'not-ready', flight: p.f.id, ...wait }, t);
      else {
        this.report({ kind: 'readback', flight: p.f.id, command: c.kind, ...runway }, t);
        if (c.kind === 'land') p.cleared = c.runway;
        else if (!q.done) { q.actAt = t + THINK; return; }
      }
      p.pending = null;
    } else if (t === q.actAt) { p.pending = null; if (this.cannot(p, c, t) === null) this.act(p, c, t); }
  }

  private notReady(p: Plane, t: number): { seconds: number; reason: 'crew' | 'slot' } | null {
    if (p.f.notReady && !p.asked) { p.asked = true; p.readyAt = t + p.f.notReady; }
    if (p.readyAt !== null) return { seconds: p.readyAt - t, reason: 'crew' };
    return p.slot && t < p.slot[0] - THINK - ENTRY[0] ? { seconds: p.slot[0] - THINK - ENTRY[0] - t, reason: 'slot' } : null;
  }

  private act(p: Plane, c: Command, t: number): void {
    if (c.kind === 'approach') this.leave(p, c.runway, t);
    else if (c.kind === 'line') {
      if (p.phase === 'line' && p.runway === c.runway) { this.report({ kind: 'at-line', flight: p.f.id, runway: c.runway }, t); return; }
      const [a, b] = p.road, age = t - p.since, here = p.phase === 'taxi' ? (Math.abs(b - a) <= TAXI_SPEED * age ? b : a + Math.sign(b - a) * TAXI_SPEED * age) : p.runway ? onRoad(p.runway) : onRoad('APRON');
      p.road = [here, onRoad(c.runway)]; p.runway = c.runway;
      this.enter(p, 'taxi', t); p.until = t + Math.max(5, Math.round(Math.abs(p.road[1] - here) / TAXI_SPEED) + between([0, 30], chance(this.day.seed, p.f.id, p.calls, 'taxi')));
    } else if (c.kind === 'take-off' && p.runway) {
      this.enter(p, 'entry', t); this.write({ t, kind: 'enters', flight: p.f.id, runway: p.runway, x: p.x, y: p.y });
      p.leg = { from: { x: p.x, y: p.y }, to: along(p.runway, 0), start: t, end: t + between(ENTRY, chance(this.day.seed, p.f.id, p.calls, 'entry')) };
    }
  }

  private cancel(p: Plane, t: number): void {
    const acted = p.pending === null || p.pending.done;
    p.pending = null;
    if (p.phase === 'entry' && p.runway) this.leaveRunway(p, p.runway, t);
    else if (p.phase === 'final') p.cleared = null;
    else if (p.phase === 'way' && acted) this.breakOff(p, t);
  }

  private breakOff(p: Plane, t: number): void {
    const runway = p.runway, left = (p.leg?.end ?? t) - t, at = { x: p.x, y: p.y };
    if (!runway || p.around) return;
    if (p.phase === 'final' && left * SPEED[p.f.size].final * p.pace <= DECISION) {
      p.around = 'told'; this.write({ t, kind: 'around', flight: p.f.id, runway, reason: 'told', ...at });
    } else { this.write({ t, kind: 'broke-off', flight: p.f.id, runway, reason: 'told', ...at }); this.goBack(p, t); }
    this.report({ kind: 'went-around', flight: p.f.id, runway, reason: 'told' }, t);
  }

  // ---- small things ----

  private leaveRunway(p: Plane, runway: Runway, t: number): void {
    this.enter(p, 'leaving', t);
    p.leg = { from: { x: p.x, y: p.y }, to: roadPoint(onRoad(runway)), start: t, end: t + 25 };
  }
  private vacate(p: Plane, runway: Runway, t: number, next: 'done' | 'line'): void {
    this.write({ t, kind: 'vacated', flight: p.f.id, runway, x: p.x, y: p.y }); this.report({ kind: 'vacated', flight: p.f.id, runway }, t);
    if (next === 'done' && this.log.tracks[p.f.id]) this.log.tracks[p.f.id]?.push([t, Math.round(p.x), Math.round(p.y), Math.round((this.fuel(p) ?? 0) * 100) / 100]);
    this.enter(p, next, t);
  }
  private pass(p: Plane, runway: Runway, meters: number, t: number): void {
    if (!p.passed && meters >= TO_CROSSING[runway]) { p.passed = true; this.write({ t, kind: 'crossing', flight: p.f.id, runway, x: p.x, y: p.y }); }
  }
  private somebodyOn(strip: Strip, but: Plane): boolean {
    return this.planes.some(o => o !== but && o.runway !== null && (
      (STRIP[o.runway] === strip && ['rollout', 'standing', 'entry', 'roll', 'leaving'].includes(o.phase)) || (o.phase === 'standing' && o.f.stops?.where === 'crossing')));
  }
  private enter(p: Plane, phase: Phase, t: number): void { p.phase = phase; p.since = t; if (phase === 'hold' || phase === 'line') p.leg = null; }
  private fly(p: Plane, to: Point, speed: number, start: number): void { p.leg = { from: { x: p.x, y: p.y }, to, start, end: start + Math.max(1, distance(p, to) / speed) }; }
  private speed(p: Plane): number { return p.phase === 'final' || p.phase === 'climb' ? SPEED[p.f.size].final * p.pace : SPEED[p.f.size].way * p.pace; }
  private fuel(p: Plane): number | null { return p.f.kind === 'departure' ? null : (p.f.fuel ?? 60) - (p.flown * (p.f.burn ?? 1)) / 60; }

  private write(e: LogEvent): void {
    if ('x' in e) { e.x = Math.round(e.x); e.y = Math.round(e.y); }
    this.log.events.push(e);
  }
  private mark(p: Plane, kind: 'called' | 'silent' | 'ran-dry' | 'slot-missed' | 'leaves-hold' | 'in-hold', t: number): void {
    const fuel = this.fuel(p);
    this.write({ t, kind, flight: p.f.id, x: p.x, y: p.y, fuel: fuel === null ? null : Math.round(fuel * 10) / 10 });
  }

  /** Radio is heard in the same second. The data line takes a second, is sometimes late, and sometimes sends a report twice. */
  private report(what: Report extends infer R ? R extends Report ? Omit<R, 'id' | 'at'> : never : never, t: number): void {
    if ('flight' in what && PILOT.includes(what.kind) && this.byId.get(what.flight)?.silent) return;
    const report = { ...what, id: ++this.lastId, at: t } as Report, luck = (word: string): number => chance(this.day.seed, 'line', t, what.kind, 'flight' in what ? what.flight : '', word);
    if (RADIO.includes(what.kind)) { this.mail.push({ at: t, report }); return; }
    const late = luck('late') < this.day.line.late;
    this.mail.push({ at: t + (late ? between([5, LATE_AT_MOST], luck('how late')) : 1), report });
    if (luck('twice') < this.day.line.twice) this.mail.push({ at: t + between([5, 2 * LATE_AT_MOST], luck('again')), report });
  }
}

/** A whole day, as fast as it goes. */
export const run = (day: Day, tower: Tower): Log => {
  const world = new World(day, tower);
  while (world.step());
  return world.log;
};
