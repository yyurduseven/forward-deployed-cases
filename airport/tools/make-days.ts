// Makes test days. The same number always gives the same day: makeDay(17) is one day, for ever.
//
// The number picks one of the THEMES below (what the day is about). The dice add up to three extra troubles from EXTRAS.
// Nothing here knows how a tower works. It only knows the rules and the world.
//
// HOW IT IS SURE THAT A DAY CAN BE WON
// A tower that knew everything beforehand must be able to keep A1 to A8. The only rule that a waiting tower can break is
// A7 (fuel), so the question is always the same: is there a moment for every arrival before its fuel is under 10 minutes?
// It is not guessed, it is shown, with a full plan for each day (`plan` below):
//  1. Planes whose radio dies are flown first, second by second and just like the world does it: 300 seconds in the hold,
//     longer if the long runway is closed, then to the long runway against the wind; around if the wind is over the limit,
//     120 seconds in the hold, and again. Nobody helps them. They must be down with 11 minutes in the tanks.
//  2. Everybody else gets a moment, those whose fuel ends first at the head: the real way from the hold (5 to 14 minutes with
//     the final), at least 30 seconds from the call until the plane leaves the hold, a runway that is open and in the wind
//     limits all the way down the final (also if the news of the wind comes 30 seconds late), every gap of A2 and A3 against
//     EVERY other moment with seconds to spare, nobody on the runway, nobody standing on the crossing. A closed runway or a
//     broken-down plane is waited for, and the waiting burns fuel.
//  3. A plane that is meant to be short of fuel gets its fuel from the plan: 10 minutes + what the plan burns + 1.5 minutes
//     or more to spare. It is planned only to runways against the wind, so nobody has to guess an odd one.
//     Any other plane that would come too close to 10 minutes gets more fuel.
//  4. With the fuel fixed, the plan is made once more, now with the end of the fuel as a hard limit (11 minutes left). If one
//     plane finds no moment, the day is thrown away and the dice are rolled again.
// The plan is for the absolute rules. It is not a good one: a clever tower makes people wait less.
// The plans were also flown: a throwaway tower that knew the day and its dice followed the plan in world.ts on 4000 days (1 to 400 and
// three stretches of 1200 from 40000, 70000 and 98000 on). Everybody came down or got away, no absolute rule was broken, and
// nobody had less than 11.6 minutes of fuel.
//
// HOW A CLOSING ENDS EARLIER OR LATER THAN THE REPORT SAYS
// The world always reports the true `seconds` of a closing, so it takes two entries for the same runway.
//  - Earlier: a second entry inside the first one ends sooner, and the runway opens then. "Closed" is said a second time, with the
//    new number, and when the first entry ends, "open" is said once more.
//  - Later: the runway opens as promised and closes again after 0 to 40 seconds. After 0 seconds "open" and "closed" are heard
//    together, in this order, and it was never open.
// What is true is in the record (`closed`, `opened`), not in the list of the day. `closedTimes` reads the list like the world does.
import {
  FINAL, HEADING, HOLDS, HOLD_RADIUS, LANDING, LAST_LOOK, LATE_AT_MOST, RUNWAYS, SPEED, SPREAD, STRIP, TAKE_OFF,
  along, distance, gap, taxiSeconds, windAllows, windOn,
} from '../world/airport.ts';
import type { Hold, Point, Runway, Size, Strip, Use, Wind } from '../world/airport.ts';
import type { Day, Flight } from '../world/types.ts';
import { chance } from '../world/world.ts';

// ---- the plan that shows that a day can be won ----

export type Moment = { flight: string; use: Use; at: number; silent: boolean };
/** A moment with the time it takes the runway (`from`, `to`) and the time somebody stands on the crossing. */
type Block = Moment & { from: number; to: number; stands: [number, number] | null };

const LEFT = 11;                  // minutes of fuel at the moment, at least. The rule says 10
const SPARE_GAP = 12;             // seconds on top of every gap
const SPARE_SILENT = 25;          // more of them around a plane that nobody can stop

/** When the runway is closed, as the world sees it: entries in the order of the list, opening and closing in the same second included. */
export const closedTimes = (day: Pick<Day, 'closures'>, strip: Strip): [number, number][] => {
  const mine = day.closures.filter(c => c.strip === strip), times = [...new Set(mine.flatMap(c => [c.at, c.at + c.seconds]))].sort((a, b) => a - b);
  const out: [number, number][] = [];
  let since: number | null = null;
  for (const t of times) {
    let closed = since !== null;
    for (const c of mine) if (c.at === t) closed = true; else if (c.at + c.seconds === t) closed = false;
    if (closed && since === null) since = t;
    if (!closed && since !== null) { out.push([since, t]); since = null; }
  }
  return out;
};
const windAt = (day: Pick<Day, 'wind'>, t: number): Wind => day.wind.findLast(w => w.at <= t) ?? { from: 360, knots: 0 };
const windStays = (day: Day, size: Size, runway: Runway, from: number, to: number): boolean =>
  windAllows(size, runway, windAt(day, from)) && day.wind.every(w => w.at <= from || w.at > to || windAllows(size, runway, w));
const paceOf = (day: Day, f: Flight): number => 1 + SPREAD * (2 * chance(day.seed, f.id, 'pace') - 1);
const rollOf = (day: Day, f: Flight): number => LANDING[f.size].seconds - 4 + Math.floor(chance(day.seed, f.id, 'roll') * 9);

/** Seconds from leaving a point until the threshold. */
const flying = (from: Point, runway: Runway, size: Size, pace: number): number =>
  distance(from, along(runway, -FINAL)) / (SPEED[size].way * pace) + FINAL / (SPEED[size].final * pace);
/** Where a plane is in the circle that it began at `since` with this angle. */
const inCircle = (f: Flight, pace: number, angle: number, seconds: number): Point => {
  const c = HOLDS[f.hold ?? 'ALDER'], a = angle + (SPEED[f.size].way * pace * seconds) / HOLD_RADIUS;
  return { x: c.x + HOLD_RADIUS * Math.cos(a), y: c.y + HOLD_RADIUS * Math.sin(a) };
};
const landing = (day: Day, f: Flight, runway: Runway, at: number, silent: boolean): Block => {
  const crossing = f.stops?.where === 'crossing', rolls = crossing ? 35 : rollOf(day, f), to = at + rolls + (f.stops?.seconds ?? 0) + 2;
  return { flight: f.id, use: { kind: 'landing', size: f.size, runway }, at, silent, from: at - LAST_LOOK - 2, to, stands: crossing ? [at + 35, to] : null };
};

/** The planes that nobody can talk to, if they are left alone from the first call on. Null if one of them never comes down. */
const silentOnes = (day: Day): Block[] | null => {
  const closed = closedTimes(day, 'long'), out: Block[] = [];
  /** The first second from `t` on in which the long runway is open. */
  const open = (t: number): number => closed.reduce((at, [a, b]) => at >= a && at < b ? b : at, t);
  type Try = { f: Flight; pace: number; runway: Runway; at: number; tries: number };
  const leave = (f: Flight, pace: number, angle: number, since: number, earliest: number, tries: number): Try => {
    const at = open(earliest), wind = windAt(day, at), runway: Runway = windOn('09', wind).tail < windOn('27', wind).tail ? '09' : '27';
    return { f, pace, runway, tries, at: Math.ceil(at + flying(inCircle(f, pace, angle, at - since), runway, f.size, pace)) };
  };
  const next = day.flights.filter(f => f.silentAfter !== undefined).map(f => leave(f, paceOf(day, f), 2 * Math.PI * chance(day.seed, f.id, 'angle'), f.at, f.at + (f.silentAfter ?? 0) + 300, 1));
  while (next.length) {
    next.sort((a, b) => a.at - b.at);
    const { f, pace, runway, at, tries } = next.shift()!, look = at - LAST_LOOK;
    if (tries > 4) return null;
    if (out.some(o => o.to > o.at && (Math.abs(o.at - look) < 6 || Math.abs(o.to - look) < 6)) || day.wind.some(w => Math.abs(w.at - look) < 4)) return null; // a matter of a second: no plan can be sure of it
    if (windAllows(f.size, runway, windAt(day, look)) && !out.some(o => o.at < look && o.to > look)) { out.push(landing(day, f, runway, at, true)); continue; }
    out.push({ flight: f.id, use: { kind: 'landing', size: f.size, runway }, at, silent: true, from: at, to: at, stands: null }); // over the runway, around
    const c = HOLDS[f.hold ?? 'ALDER'], end = along(runway, 60 * SPEED[f.size].final), d = distance(end, c);
    const back = Math.ceil(at + 60 + (d - HOLD_RADIUS) / (SPEED[f.size].way * pace));
    next.push(leave(f, pace, Math.atan2(end.y - c.y, end.x - c.x), back, back + 120, tries + 1));
  }
  return out;
};

const fits = (a: Block, b: Block): boolean => {
  if (a.at > b.at || (a.at === b.at && a.flight > b.flight)) return fits(b, a);
  const spare = a.silent || b.silent ? SPARE_SILENT : SPARE_GAP, same = STRIP[a.use.runway] === STRIP[b.use.runway];
  if (b.at - a.at < gap(a.use, b.use) + spare) return false;
  if (same) return a.to + spare / 2 < b.from;
  return !(a.stands && b.from <= a.stands[1] + spare / 2) && !(b.stands && a.to > b.stands[0]);
};

const burnt = (f: Flight, at: number): number => ((at - f.at) * (f.burn ?? 1)) / 60;

/** A moment for every plane that keeps A1 to A7. `spare` names the planes whose fuel is still to be found. Null if there is no such plan. */
const makePlan = (day: Day, spare: ReadonlyMap<string, number>, hard: boolean): Moment[] | null => {
  const blocks = silentOnes(day);
  if (!blocks) return null;
  const closed = { long: closedTimes(day, 'long'), short: closedTimes(day, 'short') };
  const isOpen = (strip: Strip, from: number, to: number): boolean => closed[strip].every(([a, b]) => to < a || from >= b);
  /** The first moment from `from` to `last`, on the best of the runways. */
  const place = (f: Flight, runways: readonly Runway[], first: (r: Runway) => number, last: number, against: boolean): boolean => {
    let best: Block | null = null;
    for (const runway of runways) for (let t = Math.ceil(first(runway)); t <= last && (!best || t < best.at); t += 4) {
      const arrival = f.kind === 'arrival', final = (arrival ? FINAL / SPEED[f.size].final + 10 : f.notReady ? f.notReady + 120 : 60) + LATE_AT_MOST; // the news of the wind can be late, and a crew is asked with "take-off"
      if (!isOpen(STRIP[runway], t - 45, t + 5) || !windStays(day, f.size, runway, t - final, t) || (against && windOn(runway, windAt(day, t - final)).tail > 0.01)) continue;
      const mine: Block = arrival ? landing(day, f, runway, t, false)
        : { flight: f.id, use: { kind: 'take-off', size: f.size, runway }, at: t, silent: false, from: t - 37, to: t + TAKE_OFF[f.size].seconds + 2, stands: null };
      if (blocks.every(b => fits(b, mine))) best = mine;
    }
    if (best) blocks.push(best);
    return best !== null;
  };
  const end = (f: Flight): number => f.at + (((f.fuel ?? 60) - LEFT) * 60) / (f.burn ?? 1);
  const arrivals = day.flights.filter(f => f.kind === 'arrival' && f.silentAfter === undefined)
    .map(f => ({ f, last: spare.has(f.id) ? f.at + 1200 : end(f) })).sort((a, b) => Number(spare.has(b.f.id)) - Number(spare.has(a.f.id)) || a.last - b.last);
  for (const { f, last } of arrivals) {
    const pace = paceOf(day, f), leaves = f.at + 30, spot = inCircle(f, pace, 2 * Math.PI * chance(day.seed, f.id, 'angle'), 30);
    const runways = RUNWAYS.filter(r => STRIP[r] === 'long' || (f.size !== 'heavy' && f.emergency?.what !== 'engine'));
    if (!place(f, runways, r => leaves + flying(spot, r, f.size, pace), hard ? last : f.at + 6000, !hard && spare.has(f.id))) return null;
  }
  for (const f of day.flights) if (f.kind === 'departure') {
    const runways = RUNWAYS.filter(r => STRIP[r] === 'long' || f.size !== 'heavy'), ready = (r: Runway): number => f.at + 40 + taxiSeconds('APRON', r) + 30 + 70 + (f.notReady ?? 0), never = f.at + 4 * 3600;
    const inSlot = f.slot && place(f, runways, r => Math.max(ready(r), (f.slot?.[0] ?? 0) + 16), f.slot[1], false);
    if (!inSlot && !place(f, runways, r => Math.max(ready(r), f.slot ? f.slot[1] + 1216 : 0), never, false)) return null;
  }
  return blocks.map(({ flight, use, at, silent }) => ({ flight, use, at, silent })).sort((a, b) => a.at - b.at);
};

/** Shows that the day can be won: a moment for every plane that keeps A1 to A7, with at least 11 minutes of fuel. Null if none was found. */
export const plan = (day: Day): Moment[] | null => {
  const moments = makePlan(day, new Map(), true);
  if (!moments) return null;
  for (const m of moments) { const f = day.flights.find(x => x.id === m.flight); if (f?.kind === 'arrival' && (f.fuel ?? 60) - burnt(f, m.at) < LEFT) return null; }
  return moments;
};

// ---- a day in the making ----

type Kind = Flight['kind'];
/** `spare`: the fuel comes from the plan, with this many minutes left over 10. `under`: and it must be less than this. `family`: who sounds alike. */
type Draft = Flight & { cast?: true; spare?: number; under?: number; family?: number };
type Range = readonly [number, number];
type Frame = { hours?: Range; rate?: Range; waves?: Range; tight?: number; arrivals?: number; banks?: true; mix?: readonly [number, number, number]; calm?: true };
type Wave = { at: number; wide: number; arrivals: number; hold: Hold };

const WORDS = ['Pebble', 'Button', 'Biscuit', 'Doorbell', 'Teapot', 'Mitten', 'Thimble'] as const;
const HOLD_NAMES = ['ALDER', 'BIRCH', 'CEDAR'] as const;
/** The hold from which the way to a runway is short. */
const NEAR: Readonly<Record<Runway, Hold>> = { '09': 'ALDER', '27': 'BIRCH', '15': 'ALDER', '33': 'CEDAR' };
const WHY = ['dead bird on the runway', 'pieces of a tire', 'snowplow', 'oil on the runway', 'a fox on the runway', 'a broken light', 'a suitcase on the runway', 'a hole in the surface', 'geese beside the runway', 'the friction is being measured'] as const;
const THIN: Frame = { rate: [14, 19] }, DENSE: Frame = { rate: [27, 33], waves: [2, 4] };

const sketch = (n: number, attempt: number, frame: Frame) => {
  let rolled = 0;
  const p = (): number => chance(n, 'made', attempt, ++rolled);
  const int = (a: number, b: number): number => a + Math.floor(p() * (b - a + 1));
  const real = (a: number, b: number): number => a + p() * (b - a);
  const yes = (often: number): boolean => p() < often;
  const pick = <T>(list: readonly T[]): T => list[Math.floor(p() * list.length)]!;
  const mixed = <T>(list: readonly T[]): T[] => list.map(x => ({ x, k: p() })).sort((a, b) => a.k - b.k).map(o => o.x);
  const bell = (mid: number, wide: number): number => mid + wide * 1.73 * (p() + p() + p() + p() - 2);

  // how many planes, in how much time, in which waves
  const rate = real(...(frame.rate ?? [20, 27])), hours = Math.min(real(...(frame.hours ?? [1.6, 3.45])), 94 / rate);
  const count = Math.min(95, Math.max(30, Math.round(rate * hours))), span = Math.round(Math.min(3.5, hours) * 3600);
  const waves: Wave[] = [], many = int(...(frame.waves ?? [2, 4]));
  for (let i = 0; i < many; i++) waves.push({
    at: Math.round((span * (i + 0.55 + real(-0.15, 0.15))) / many), wide: (frame.tight ?? real(4, 8)) * 60, hold: pick(HOLD_NAMES),
    arrivals: frame.banks ? (i % 2 ? 0.12 : 0.88) : (frame.arrivals ?? 0.52) + real(-0.15, 0.15),
  });
  const mix = frame.mix ?? pick([[0.25, 0.5, 0.25], [0.2, 0.6, 0.2], [0.35, 0.4, 0.25], [0.15, 0.5, 0.35]] as const);
  const someSize = (): Size => { const x = p(); return x < mix[0] ? 'light' : x < mix[0] + mix[1] ? 'medium' : 'heavy'; };
  const someFuel = (size: Size): number => size === 'light' ? int(52, 88) : size === 'medium' ? int(55, 95) : int(64, 104);

  const flights: Draft[] = [];
  const plane = (kind: Kind, at: number, hold: Hold): Draft => { const size = someSize(); return { id: '', size, kind, at, ...(kind === 'arrival' ? { hold, fuel: someFuel(size) } : {}) }; };
  const most = frame.calm ? 4 : 7; // calls in five minutes, before the troubles add to it
  for (let i = 0; i < count; i++) {
    let wave: Wave | null = null, at = 0;
    for (let tries = 0; tries < 30; tries++) {
      wave = yes(0.78 - tries / 50) ? pick(waves) : null; at = Math.round(Math.min(span, Math.max(40, wave ? bell(wave.at, wave.wide) : real(40, span))));
      if (flights.filter(f => Math.abs(f.at - at) < 150).length < most) break;
    }
    flights.push(plane(yes(wave?.arrivals ?? frame.arrivals ?? 0.5) ? 'arrival' : 'departure', i ? at : span, wave && yes(0.6) ? wave.hold : pick(HOLD_NAMES))); // the first one closes the day
  }

  // a steady wind with small changes, until somebody changes it
  const main = pick(['27', '27', '09', '15', '33'] as const), wind: Day['wind'] = [];
  const blow = (at: number, from: number, knots: number): void => { wind.push({ at: Math.round(at), from: ((Math.round(from) % 360) + 360) % 360 || 360, knots: Math.round(knots) }); wind.sort((a, b) => a.at - b.at); }; // 360, never 0: that is how it is said
  const steady = (toward: Runway = main, knots: Range = [4, 12], off = 40): void => {
    wind.length = 0;
    let from = HEADING[toward] + 10 * int(-off / 10, off / 10), k = int(...knots);
    blow(0, from, k);
    for (let i = int(0, 3), t = 0; i > 0; i--) { t += int(1500, 4000); if (t < span) { from += pick([-10, 10, 20, -20]); k = Math.min(knots[1], Math.max(knots[0], k + int(-2, 2))); blow(t, from, k); } }
  };
  steady();

  const closures: Day['closures'] = [], busy: Record<Strip, [number, number][]> = { long: [], short: [] };
  const d = {
    p, int, real, yes, pick, mixed, span, waves, flights, wind, blow, steady, closures, main, count,
    windFree: true, wishes: [] as ((seed: number) => boolean)[], families: 0,
    radio: { lost: pick([0.01, 0.02, 0.03, 0.03, 0.05, 0.08]), wrongRunway: 0.01, wrongPlane: 0.3 }, line: { late: 0.01, twice: 0.01 },
    slots: 0.18, crews: 0.12,
    /** In the middle of a wave, or between two of them. */
    rush: (): number => Math.round(pick(waves).at + real(-0.5, 0.7) * 300),
    lull: (): number => { const i = int(0, many); return i === 0 ? int(200, 500) : i === many ? span - int(100, 700) : Math.round(((waves[i - 1]?.at ?? 0) + (waves[i]?.at ?? span)) / 2) + int(-200, 200); },
    /** The direction of a runway that has the most wind from the front at this time. */
    into: (strip: Strip, at: number): Runway => RUNWAYS.filter(r => STRIP[r] === strip).sort((a, b) => windOn(a, windAt({ wind }, at)).tail - windOn(b, windAt({ wind }, at)).tail)[0]!,
    /** Takes the free plane of this kind that calls closest to `near`, and gives it a part to play. */
    take: (kind: Kind, near: number, part: Partial<Draft>): Draft => {
      const at = Math.min(span, Math.max(30, Math.round(near))), free = flights.filter(f => !f.cast), same = free.filter(f => f.kind === kind);
      if (!free.length) { const extra = plane(kind, at, pick(HOLD_NAMES)); flights.push(extra); free.push(extra); same.push(extra); }
      const f = (same.length ? same : free).reduce((a, b) => Math.abs(b.at - at) < Math.abs(a.at - at) ? b : a);
      if (f.kind !== kind) { f.kind = kind; if (kind === 'arrival') { f.hold = pick(HOLD_NAMES); f.fuel = someFuel(f.size); } else { delete f.hold; delete f.fuel; } }
      if (kind === 'arrival' && part.size && part.fuel === undefined) f.fuel = someFuel(part.size);
      return Object.assign(f, { at, cast: true }, part);
    },
    /** Closes a runway, unless it is closed around that time already. `says` is what they expect, if it opens before that. */
    close: (strip: Strip, at: number, seconds: number, says = 0, why: string = pick(WHY)): boolean => {
      const from = Math.max(0, Math.round(at)), all = Math.max(seconds, says);
      if (busy[strip].some(([a, b]) => from < b && from + all > a)) return false;
      busy[strip].push([from, from + all]);
      closures.push({ strip, at: from, seconds: all, reason: why });
      if (says > seconds) { const early = pick([2, 2, int(30, 90)]); closures.push({ strip, at: from + seconds - early, seconds: early, reason: why }); }
      return true;
    },
    /** It opens as promised, and closes again at once or a few seconds later. */
    closeLonger: (strip: Strip, at: number, parts: number): boolean => {
      const from = Math.max(0, Math.round(at)), why = pick(WHY), list: [number, number][] = [];
      let t = from;
      for (let i = 0; i < parts; i++) { const s = int(200, 560); list.push([t, s]); t += s + pick([0, int(4, 12), int(12, 40)]); }
      if (busy[strip].some(([a, b]) => from < b && t > a)) return false;
      busy[strip].push([from, t]);
      for (const [a, s] of list) closures.push({ strip, at: a, seconds: s, reason: why });
      return true;
    },
    /** The seed must make the report of this second late by so many seconds. */
    wishLate: (kind: 'wind' | 'runway', t: number, least: number): void => {
      d.line.late = Math.max(d.line.late, 0.12);
      d.wishes.push(seed => chance(seed, 'line', t, kind, '', 'late') < d.line.late && 5 + Math.floor(chance(seed, 'line', t, kind, '', 'how late') * (LATE_AT_MOST - 4)) >= least);
    },
    wishOnTime: (kind: 'wind' | 'runway', t: number): void => { d.wishes.push(seed => chance(seed, 'line', t, kind, '', 'late') >= d.line.late); },
    /** ... and this one must come again, so many seconds after the first time. */
    wishTwice: (kind: 'wind' | 'runway', t: number, least: number): void => {
      d.line.twice = Math.max(d.line.twice, 0.12);
      d.wishes.push(seed => chance(seed, 'line', t, kind, '', 'twice') < d.line.twice && 5 + Math.floor(chance(seed, 'line', t, kind, '', 'again') * (2 * LATE_AT_MOST - 4)) >= least);
    },
  };
  return d;
};
type D = ReturnType<typeof sketch>;

const way = (hold: Hold, runway: Runway, size: Size): number => distance(HOLDS[hold], along(runway, -FINAL)) / SPEED[size].way;
const onFinal = (size: Size): number => FINAL / SPEED[size].final;
const SMALL = ['light', 'medium', 'medium'] as const, ANY = ['light', 'medium', 'medium', 'heavy'] as const, BIG = ['medium', 'heavy'] as const;

// ---- one trouble each. A trouble that finds no room says false ----

/** Something happens to a plane on the way to a runway, or on its final, if the tower calls it in at once. `part` gets the seconds since the first call. */
const underWay = (d: D, strip: Strip, near: number, where: 'way' | 'final', part: (after: number) => Partial<Draft>): Draft => {
  const runway = d.into(strip, near), hold = NEAR[runway], size = d.pick(strip === 'short' ? SMALL : ANY), t = 14 + way(hold, runway, size);
  return d.take('arrival', near, { size, hold, ...part(Math.round(where === 'way' ? 14 + (t - 14) * d.real(0.1, 0.9) : t + onFinal(size) * d.real(0.05, 0.92))) });
};
/** Several arrivals close behind each other. */
const queue = (d: D, from: number, many: number, every: Range, part: (i: number) => Partial<Draft>): Draft[] => {
  const out: Draft[] = [];
  for (let i = 0, t = from; i < many; i++, t += d.int(...every)) out.push(d.take('arrival', t, part(i)));
  return out;
};
const silentHold = (d: D): void => { d.take('arrival', d.rush(), { silentAfter: d.int(20, 260), size: d.pick(ANY) }); };
const silentShort = (d: D): void => { underWay(d, 'short', d.lull(), 'way', silentAfter => ({ silentAfter })); };
const silentLong = (d: D): void => { underWay(d, 'long', d.pick([d.lull(), d.rush()]), 'way', silentAfter => ({ silentAfter })); };
const silentFinal = (d: D): void => { underWay(d, d.pick(['long', 'short'] as const), d.pick([d.lull(), d.rush()]), 'final', silentAfter => ({ silentAfter })); };
const silentClosed = (d: D): boolean => {
  const t = d.rush(), s = d.int(600, 1100);
  if (!(d.yes(0.5) ? d.close('long', t, s) : d.closeLonger('long', t, 2))) return false;
  const after = d.int(30, 300);
  d.take('arrival', t + d.int(60, 400) - after, { silentAfter: after, size: d.pick(ANY) });
  return true;
};
const silentEmpty = (d: D): void => { d.take('arrival', d.pick([d.rush(), d.lull()]), { silentAfter: d.int(5, 150), size: d.pick(ANY), spare: d.real(1.5, 5) }); };
const silentTwo = (d: D): void => {
  const t = d.rush(), hold = d.pick(HOLD_NAMES), size = d.pick(ANY), a = d.int(20, 200), later = d.int(10, 200);
  d.take('arrival', t, { silentAfter: a + later, size, hold });
  d.take('arrival', t + later, { silentAfter: a + d.int(-15, 60), ...(d.yes(0.6) ? { size, hold } : { size: d.pick(ANY) }) });
};
const stopLine = (d: D, where: 'crossing' | 'exit', seconds: Range): void => {
  const t = d.rush() - 240, hold = d.pick(HOLD_NAMES), size = d.pick(ANY), low = d.int(1, 6);
  d.take('arrival', t, { hold, size, stops: { where, seconds: d.int(...seconds) } });
  queue(d, t + d.int(15, 60), d.int(4, 7), [25, 90], i => ({ hold: d.yes(0.75) ? hold : d.pick(HOLD_NAMES), size: d.yes(0.6) ? size : d.pick(ANY), ...(i === low ? { spare: d.real(5, 10) } : {}) }));
};
const stopCrossing = (d: D): void => stopLine(d, 'crossing', [150, 800]);
const stopExit = (d: D): void => stopLine(d, 'exit', [150, 900]);
const later = (d: D, strip: Strip): boolean => d.closeLonger(strip, d.rush() - 200, d.pick([2, 2, 3]));
const earlier = (d: D, strip: Strip): boolean => { const says = d.int(900, 2400); return d.close(strip, d.rush() - 200, d.int(180, Math.round(says / 2)), says); };
const both = (d: D): boolean => {
  const t = d.rush(), a = d.int(500, 1000), b = d.int(400, 900), shift = d.pick([d.int(-250, -20), 0, d.int(20, 300)]);
  return d.close('long', t, a, d.yes(0.3) ? a * 2 : 0) && d.close('short', t + shift, b);
};
/** Closings in the seconds in which a take-off is under way. */
const takeOffClosings = (d: D, many: number): void => {
  const t = d.rush();
  for (let i = 0; i < many; i++) {
    const strip = d.pick(['long', 'long', 'short'] as const), at = t + (i - many / 2) * d.int(420, 700), runway = d.into(strip, at);
    const f = d.take('departure', at, strip === 'short' ? { size: d.pick(SMALL) } : {});
    d.close(strip, f.at + taxiSeconds('APRON', runway) + d.int(15, 85), d.int(60, 300));
  }
};
/** Closed for some seconds only: the report of the closing can come after the report of the opening. */
const flap = (d: D, many: number): void => {
  const t = Math.max(400, d.rush()), strip = d.pick(['long', 'long', 'short'] as const);
  for (let i = 0, at = t - 300; i < many; i++) {
    const s = i === 1 ? d.int(10, 24) : d.int(12, 45);
    if (d.close(strip, at, s) && i === 1) { d.wishLate('runway', at, s + 4); d.wishOnTime('runway', at + s); }
    at += s + d.int(15, 240);
  }
};
const turnRound = (d: D, at: number, steps: number, knots: Range): void => {
  const from = HEADING[d.main] + 10 * d.int(-2, 2), k = d.int(...knots), way = d.pick([1, -1]);
  d.wind.length = 0; d.windFree = false;
  d.blow(0, from, k);
  for (let i = 1, t = at; i <= steps; i++) { d.blow(t, from + (way * 180 * i) / steps, i < steps ? k + d.int(-2, 2) : k); t += d.int(90, 260); }
};
const windTurn = (d: D): boolean => {
  if (!d.windFree) return false;
  turnRound(d, d.rush(), d.pick([1, 1, 2, 3]), [9, 15]);
  return true;
};
/** It leaves its hold 300 seconds after its last word. The wind turns after that, or shortly before. */
const silentTurn = (d: D): void => {
  const t = d.rush() + 500, u = d.pick([d.int(20, 280), d.int(320, 640), d.int(320, 640)]), after = d.int(15, 200);
  turnRound(d, t, 1, [11, 15]);
  d.take('arrival', t - u - after, { silentAfter: after, size: d.pick(BIG), fuel: d.int(75, 98) });
};
const sick = (d: D): void => { d.take('arrival', d.rush(), { size: d.pick(ANY), emergency: { what: 'sick', after: d.pick([1, d.int(10, 90), d.int(90, 500)]) } }); };
const engine = (d: D): void => { d.take('arrival', d.rush(), { size: d.pick(BIG), emergency: { what: 'engine', after: d.pick([1, d.int(10, 90), d.int(90, 400)]) } }); };
const engineShort = (d: D): void => {
  const t = d.lull(), where = d.pick(['way', 'way', 'final'] as const);
  underWay(d, 'short', t, where, after => ({ size: 'medium', emergency: { what: 'engine', after } }));
};
const lowFuel = (d: D): void => { d.take('arrival', d.rush(), { size: d.pick(BIG), spare: d.real(2, 4.5), under: 25 }); };
/** Some lose a little, some so much that a tank that looks full is empty in half an hour. */
const burner = (d: D): void => { const burn = d.pick([1.2, 1.3, 1.4, 1.5, 1.6, 1.8, 2, 2.5, 3]); d.take('arrival', d.rush() - 200, { size: d.pick(ANY), burn, spare: d.real(3, 9) * burn, ...(d.yes(0.5) ? { quiet: true } : {}) }); };
const quiet = (d: D): void => { d.take('arrival', d.rush(), { size: d.pick(ANY), quiet: true, spare: d.real(4, 14) }); };
const slotsTogether = (d: D): void => {
  const t = d.rush() + 600;
  for (let i = d.int(5, 9); i > 0; i--) { const from = t + d.int(0, 200); d.take('departure', t - d.int(300, 800), { slot: [from, Math.max(from + 300, t + d.int(500, 720))] }); }
};
const slotCrews = (d: D, many: number): void => {
  for (let i = 0; i < many; i++) {
    const f = d.take('departure', d.yes(0.5) ? d.rush() : d.lull(), {}), wait = d.int(120, 420), from = f.at + d.int(240, 480);
    f.notReady = wait; f.slot = [from, Math.max(from + d.int(240, 600), f.at + wait + d.int(400, 540))];
  }
};
/** Planes that sound alike, in the same place at the same time, so that one can take the command of the other. */
const twins = (d: D, kind: Kind, many: number): void => {
  const t = d.rush() - 150, family = ++d.families, size = d.pick(ANY), hold = d.pick(HOLD_NAMES);
  for (let i = 0, at = t; i < many; i++, at += d.int(12, 80)) d.take(kind, at, kind === 'arrival' ? { family, size: d.yes(0.8) ? size : d.pick(ANY), hold: d.yes(0.85) ? hold : d.pick(HOLD_NAMES) } : { family, size: d.yes(0.7) ? size : d.pick(ANY) });
  d.radio.wrongPlane = Math.max(d.radio.wrongPlane, d.real(0.6, 0.95));
  if (kind === 'arrival' && d.yes(0.4)) d.close(d.pick(['long', 'short'] as const), t + d.int(250, 600), d.int(120, 400)); // some of them will be sent around
};

type Trouble = { say: string; often: number; put: (d: D) => boolean | void };
/** What can come on top of the theme of a day. The winds first: other troubles look at the wind. */
const EXTRAS: readonly (Trouble & { wind?: true })[] = [
  { say: 'a turning wind', often: 1.3, wind: true, put: windTurn },
  { say: 'a radio that dies before the wind turns', often: 0.9, wind: true, put: d => d.windFree && (silentTurn(d), true) },
  { say: 'a nervous wind', often: 0.8, wind: true, put: d => d.windFree && (threeWinds(d), true) },
  { say: 'a side wind', often: 0.6, wind: true, put: d => d.windFree && (lightOff(d), true) },
  { say: 'a dead radio in the hold', often: 1, put: silentHold },
  { say: 'a dead radio on the way in', often: 1.5, put: d => d.yes(0.5) ? silentShort(d) : silentLong(d) },
  { say: 'a dead radio on the final', often: 1, put: silentFinal },
  { say: 'a dead radio and little fuel', often: 0.5, put: silentEmpty },
  { say: 'a dead radio during a closing', often: 0.9, put: silentClosed },
  { say: 'two dead radios', often: 0.6, put: silentTwo },
  { say: 'a stop on the crossing', often: 1.2, put: stopCrossing },
  { say: 'a stop at the exit', often: 1.2, put: stopExit },
  { say: 'a closed long runway', often: 1.2, put: d => d.yes(0.5) ? later(d, 'long') : earlier(d, 'long') },
  { say: 'a closed short runway', often: 1, put: d => d.yes(0.5) ? later(d, 'short') : earlier(d, 'short') },
  { say: 'a closing that takes seconds', often: 0.5, put: d => flap(d, 2) },
  { say: 'a sick passenger', often: 1.2, put: sick },
  { say: 'engine trouble', often: 1.8, put: d => d.yes(0.4) ? engine(d) : engineShort(d) },
  { say: 'little fuel', often: 1.2, put: lowFuel },
  { say: 'a leaking tank', often: 1.2, put: burner },
  { say: 'a pilot who says nothing about his fuel', often: 1, put: quiet },
  { say: 'many slots', often: 1, put: slotsTogether },
  { say: 'crews that are late for their slots', often: 0.8, put: d => slotCrews(d, 3) },
  { say: 'three names that sound alike', often: 1.5, put: d => twins(d, d.pick(['arrival', 'departure'] as const), 3) },
  { say: 'a bad radio', often: 1, put: d => { d.radio.lost = Math.max(d.radio.lost, d.real(0.1, 0.25)); d.radio.wrongRunway = Math.max(d.radio.wrongRunway, d.real(0.02, 0.1)); } },
  { say: 'late reports', often: 1, put: d => { d.line.late = Math.max(d.line.late, d.real(0.15, 0.45)); d.line.twice = Math.max(d.line.twice, d.real(0.1, 0.45)); } },
];

// ---- what a day is about ----

type Theme = { title: string; frame?: Frame; put: (d: D) => boolean | void };
const calm = (d: D): void => { d.radio = { lost: d.pick([0, 0, 0.01]), wrongRunway: 0, wrongPlane: 0 }; d.line = { late: 0, twice: 0 }; d.crews = 0; d.slots = d.pick([0, 0.08]); };

const THEMES: readonly Theme[] = [
  { title: 'A calm day on which nothing happens', frame: { ...THIN, calm: true }, put: calm },
  { title: 'A radio dies in the hold in the middle of the rush', frame: DENSE, put: d => { silentHold(d); if (d.yes(0.4)) silentHold(d); } },
  { title: 'Runways close, and stay closed longer than they said', put: d => later(d, 'long') && (d.yes(0.5) ? later(d, 'short') : true) },
  { title: 'The wind turns round in the rush', frame: DENSE, put: windTurn },
  { title: 'A plane stops on the crossing in front of a dense line', put: d => { stopCrossing(d); if (d.yes(0.4)) stopCrossing(d); } },
  { title: 'Small planes in a dense line behind heavy ones', frame: { ...DENSE, mix: [0.45, 0.12, 0.43], tight: 6 }, put: d => alternate(d) },
  { title: 'A radio dies on the way to the short runway', put: d => {
    d.steady(d.pick(['15', '33'] as const), [8, 14], 20); d.windFree = false;
    silentShort(d); silentShort(d);
    if (d.yes(0.5)) { const f = underWay(d, 'short', d.rush(), 'way', silentAfter => ({ silentAfter })); d.close('long', f.at - d.int(150, 500), d.int(700, 1200)); }
  } },
  { title: 'Several planes come with less than 25 minutes', put: d => {
    const t = d.rush();
    d.take('arrival', t, { size: d.pick(BIG), spare: d.real(3, 5), under: 25 }); d.take('arrival', t + d.int(5, 90), { size: d.pick(BIG), spare: d.real(3, 5), under: 25 });
    for (let i = d.int(1, 3); i > 0; i--) lowFuel(d);
  } },
  { title: 'Slots open while the crews are not ready', frame: { arrivals: 0.42 }, put: d => slotCrews(d, d.int(5, 8)) },
  { title: 'Arrivals that sound alike take each other\'s commands', put: d => {
    twins(d, 'arrival', d.int(4, 6)); twins(d, 'arrival', 3); d.radio.wrongPlane = d.real(0.7, 1);
  } },
  { title: 'Both runways are closed at the same time', put: d => both(d) },
  { title: 'Somebody is sick', put: d => { for (let i = d.int(2, 3); i > 0; i--) sick(d); } },
  { title: 'The radio loses every fourth call', put: d => { d.radio = { lost: d.real(0.2, 0.25), wrongRunway: d.real(0.03, 0.12), wrongPlane: d.real(0.3, 0.7) }; twins(d, d.pick(['arrival', 'departure'] as const), 3); } },
  { title: 'A quiet day without any wind', frame: { ...THIN, calm: true }, put: d => { calm(d); d.wind.length = 0; d.blow(0, d.pick([270, 90, 360]), 0); for (let t = d.int(1500, 3000); t < d.span; t += d.int(1500, 4000)) d.blow(t, 10 * d.int(1, 36), d.int(0, 3)); } },
  { title: 'A radio dies on the final', put: d => { for (let i = d.int(2, 3); i > 0; i--) silentFinal(d); } },
  { title: 'The wind keeps light planes off one runway', frame: { mix: [0.45, 0.35, 0.2] }, put: d => lightOff(d) },
  { title: 'Closings while planes are taking off', frame: { arrivals: 0.42, waves: [2, 3] }, put: d => { takeOffClosings(d, 3); takeOffClosings(d, 3); } },
  { title: 'Tanks that empty faster than the clock', put: d => { for (let i = d.int(3, 5); i > 0; i--) burner(d); } },
  { title: 'Two radios die at the same time', put: silentTwo },
  { title: 'Three changes of wind in ten minutes', put: d => threeWinds(d) },
  { title: 'A plane stops at the exit in front of a dense line', put: d => { stopExit(d); if (d.yes(0.5)) stopExit(d); } },
  { title: 'Many slots in the same ten minutes', frame: { arrivals: 0.4 }, put: d => { slotsTogether(d); if (d.yes(0.6)) slotsTogether(d); } },
  { title: 'Engine trouble on the way to the short runway', put: d => {
    d.steady(d.pick(['15', '33'] as const), [7, 14], 20); d.windFree = false;
    engineShort(d); engineShort(d);
    if (d.yes(0.5)) { const f = d.flights.find(x => x.emergency)!; d.close('long', f.at - d.int(60, 500), d.int(500, 900)); }
  } },
  { title: 'Reports come late, twice and in the wrong order', put: d => {
    d.line = { late: d.real(0.3, 0.5), twice: d.real(0.3, 0.5) }; d.windFree = false;
    const t = d.rush(), s = d.int(120, 400), from = HEADING[d.main]; // two winds in a row and a short closing, reports out of order
    d.blow(t, from + 180, d.int(6, 12)); d.blow(t + d.int(10, 22), from + 20, d.int(6, 12)); d.wishLate('wind', t, 26); d.wishTwice('wind', t, 35);
    const at = Math.max(60, d.rush() + d.int(200, 900)); if (d.close(d.pick(['long', 'short'] as const), at, s)) d.wishLate('runway', at, 28);
  } },
  { title: 'A radio dies and the tank is nearly empty', put: d => { silentEmpty(d); if (d.yes(0.5)) silentEmpty(d); } },
  { title: 'A full day, and nothing breaks', frame: { rate: [24, 29], hours: [2.8, 3.4], calm: true }, put: d => { calm(d); d.radio.lost = 0.02; d.slots = 0.15; d.crews = 0.08; } },
  { title: 'The short runway closes when the light planes need it', frame: { mix: [0.4, 0.4, 0.2] }, put: d => { shortOnly(d); return d.yes(0.6) ? later(d, 'short') : earlier(d, 'short'); } },
  { title: 'A radio dies right before the wind turns', put: silentTurn },
  { title: 'Departures that sound alike stand in the same line', frame: { arrivals: 0.42 }, put: d => { twins(d, 'departure', d.int(4, 6)); twins(d, 'departure', d.int(3, 4)); d.radio.wrongPlane = d.real(0.7, 1); d.radio.lost = d.real(0.02, 0.1); } },
  { title: 'The long runway opens earlier than they said', put: d => earlier(d, 'long') && (d.yes(0.5) ? earlier(d, 'short') : true) },
  { title: 'Two emergencies at once', put: d => {
    const t = d.rush(), kind = d.int(0, 3);
    if (kind < 3) d.take('arrival', t, { size: d.pick(BIG), emergency: { what: 'engine', after: d.int(30, 240) } });
    if (kind !== 1) d.take('arrival', t + d.int(5, 60), { size: d.pick(ANY), emergency: { what: 'sick', after: d.int(20, 200) } });
    if (kind === 1 || kind === 3) d.take('arrival', t + d.int(5, 60), { size: d.pick(BIG), spare: d.real(3, 5), under: 25 });
    if (kind === 2) d.take('arrival', t + d.int(60, 160), { size: d.pick(BIG), emergency: { what: 'engine', after: d.int(20, 100) } });
  } },
  { title: 'Pilots who never say that their fuel is low', put: d => { for (let i = d.int(3, 5); i > 0; i--) quiet(d); } },
  { title: 'The wind stands exactly at a limit', frame: { mix: [0.35, 0.4, 0.25] }, put: d => limits(d) },
  { title: 'Slots while a runway is closed', frame: { arrivals: 0.42 }, put: d => {
    const t = d.rush() + 300, s = d.int(700, 1300), ok = d.yes(0.4) ? d.closeLonger('long', t, 2) : d.close('long', t, s);
    if (d.yes(0.4)) d.close('short', t + d.int(-100, 200), d.int(400, 700));
    for (let i = d.int(5, 8); i > 0; i--) { const from = t + d.int(-300, 700); d.take('departure', from - d.int(250, 500), { slot: [from, from + d.pick([300, 420, 600])] }); }
    return ok;
  } },
  { title: 'A radio dies on the way to the long runway', put: d => {
    d.steady(d.pick(['09', '27'] as const), [6, 13], 30); d.windFree = false; silentLong(d); silentLong(d);
    if (d.yes(0.5)) { const f = d.flights.find(x => x.silentAfter)!; d.close('long', f.at + (f.silentAfter ?? 0) + d.int(-40, 200), d.int(200, 600)); } // it cannot see that the runway is closed
  } },
  { title: 'Everybody comes at once, then everybody leaves', frame: { rate: [25, 31], banks: true, waves: [3, 4], tight: 5 }, put: () => {} },
  { title: 'The heavy ones wait for the long runway', frame: { mix: [0.2, 0.4, 0.4] }, put: d => {
    const t = d.rush(), ok = d.yes(0.5) ? d.close('long', t, d.int(800, 1500)) : d.closeLonger('long', t, 3);
    queue(d, t - 250, d.int(4, 7), [40, 160], i => ({ size: 'heavy', ...(i === 1 ? { spare: d.real(5, 9) } : {}) }));
    return ok;
  } },
  { title: 'A runway that closes for seconds, again and again', put: d => { flap(d, d.int(4, 6)); } },
  { title: 'A radio dies while the long runway is closed', put: silentClosed },
  { title: 'Only heavy planes can use the long runway', frame: { mix: [0.25, 0.45, 0.3] }, put: d => {
    const from = d.pick([360, 180]), t = d.int(300, Math.round(d.span / 3));
    d.windFree = false; d.wind.length = 0; d.blow(0, from + d.pick([-20, 20]), d.int(8, 14)); d.blow(t, from, d.int(26, 30)); d.blow(t + d.int(1500, 3600), from + d.pick([-10, 10]), d.int(10, 20));
  } },
  { title: 'Engine trouble', put: d => { for (let i = d.int(2, 3); i > 0; i--) engine(d); if (d.yes(0.5)) { const f = d.flights.find(x => x.emergency)!; d.close('long', f.at + d.int(-200, 200), d.int(300, 700)); } } },
  { title: 'A silent plane stops on the runway', put: d => {
    const t = d.rush() - 200, hold = d.pick(HOLD_NAMES), size = d.pick(ANY);
    d.take('arrival', t, { size, hold, silentAfter: d.int(20, 200), stops: { where: d.pick(['crossing', 'crossing', 'exit'] as const), seconds: d.int(180, 700) } });
    queue(d, t + d.int(150, 400), d.int(4, 6), [30, 100], () => ({ hold, size: d.yes(0.5) ? size : d.pick(ANY) }));
  } },
  { title: 'The day begins with a closed runway', put: d => { // at the start of the day the tower hears "open" and "closed" in the same second
    const strip = d.pick(['long', 'long', 'short'] as const), s = d.int(500, 1500);
    d.close(strip, 0, s, d.yes(0.4) ? s * 2 : 0); if (strip === 'long') queue(d, 60, 3, [30, 200], () => ({ size: 'heavy' })); if (d.yes(0.4)) d.close(strip === 'long' ? 'short' : 'long', d.int(100, s), d.int(200, 500));
  } },
  { title: 'For a while, the wind is too strong for the heavy planes', frame: { mix: [0.2, 0.45, 0.35] }, put: d => {
    const t = d.rush() - 300, from = d.pick([360, 180]);
    d.windFree = false; d.wind.length = 0; d.blow(0, from + d.pick([-20, 20]), d.int(9, 14)); d.blow(t, from, d.int(31, 36)); d.blow(t + d.int(500, 1100), from + d.pick([-20, 20]), d.int(12, 18));
  } },
  { title: 'For a while, light planes cannot land anywhere', frame: { mix: [0.4, 0.4, 0.2] }, put: d => {
    const t = d.rush() - 300, from = d.pick([30, 210]), k = d.int(18, 23);
    d.windFree = false; d.wind.length = 0; d.blow(0, from + d.pick([-30, 30, 40, -40]), d.int(6, 12)); d.blow(t, from, k); d.blow(t + d.int(500, 1100), from + d.pick([-20, 20]), d.int(8, 13));
  } },
  { title: 'Little fuel, and then both runways close', put: d => {
    const t = d.rush(), ok = d.close('long', t, d.int(400, 800)) && d.close('short', t + d.int(-60, 200), d.int(300, 600));
    for (let i = d.int(2, 4); i > 0; i--) d.take('arrival', t + d.int(-300, 200), { size: d.pick(ANY), spare: d.real(2, 6), ...(d.yes(0.4) ? { quiet: true } : {}) });
    return ok;
  } },
  { title: 'Nearly everybody has the same name', put: d => {
    for (let i = d.int(3, 5); i > 0; i--) twins(d, d.pick(['arrival', 'departure'] as const), d.int(3, 5));
    d.radio.wrongPlane = d.real(0.7, 1); d.radio.lost = d.real(0.03, 0.12); d.radio.wrongRunway = d.real(0.01, 0.06);
  } },
  { title: 'One plane has every trouble there is', put: d => {
    const after = d.int(30, 160);
    d.take('arrival', d.rush(), { size: d.pick(BIG), emergency: { what: d.pick(['sick', 'engine'] as const), after }, silentAfter: after + d.int(5, 200), burn: d.pick([1.2, 1.4, 1.6]), spare: d.real(3, 7), stops: { where: d.pick(['crossing', 'exit'] as const), seconds: d.int(200, 600) } });
  } },
  { title: 'Everything at once', frame: { ...DENSE, hours: [2.2, 3.3] }, put: d => { for (const x of d.mixed(EXTRAS).slice(0, 7).sort((a, b) => Number(b.wind ?? false) - Number(a.wind ?? false))) x.put(d); } },
  { title: 'An evening with a side wind and a silent plane', put: d => {
    d.steady(d.pick(['27', '09'] as const), [1, 3], 0); d.wind.length = 0; d.windFree = false;
    for (let t = 0; t < d.span; t += d.int(1200, 3600)) d.blow(t, d.pick([360, 180]), d.pick([0, d.int(4, 14)])); // the same wind from the front on 09 and 27: a silent plane takes 27
    silentHold(d); if (d.yes(0.5)) silentLong(d);
  } },
  { title: 'A sleepy afternoon', frame: { ...THIN, hours: [1.9, 3.4], calm: true }, put: calm },
  { title: 'The rush, the wind, the radio and a closed runway', frame: { ...DENSE, hours: [2, 3.2] }, put: d => { const t = d.rush(); turnRound(d, t, d.pick([1, 2]), [10, 15]); silentHold(d); return d.close(d.pick(['long', 'short'] as const), t + d.int(-500, 300), d.int(300, 800)); } },
];

/** In every wave light and heavy take turns, close behind each other. */
function alternate(d: D): void {
  for (const w of d.waves) for (const kind of ['arrival', 'departure'] as const) {
    const t = w.at - 240, many = d.int(4, 7);
    for (let i = 0, at = t + d.int(0, 120); i < many; i++, at += d.int(20, 90)) d.take(kind, at, { size: i % 2 ? 'light' : 'heavy', ...(kind === 'arrival' && d.yes(0.7) ? { hold: w.hold } : {}) });
  }
}
/** Side wind over 15 on the long runway, or over 15 on the short one. The other one is good for everybody who may use it. */
function lightOff(d: D): void {
  d.windFree = false; d.wind.length = 0;
  const long = d.yes(0.6), t = d.pick([0, d.int(600, Math.round(d.span / 3))]), from = long ? d.pick([330, 340, 350, 150, 160, 170]) : d.pick([240, 60, 230, 50]);
  if (t > 0) d.blow(0, from + d.pick([-10, 10]), d.int(8, 13));
  for (let at = t, i = d.int(2, 3); i > 0; i--, at += d.int(900, 2700)) d.blow(at, from, d.int(long ? 18 : 17, long ? 23 : 22) + (i % 2));
  if (d.yes(0.5)) d.blow(d.int(Math.round(d.span * 0.7), d.span), from + d.pick([-20, 20]), d.int(7, 12));
}
function shortOnly(d: D): void {
  d.windFree = false; d.wind.length = 0;
  const from = d.pick([330, 340, 150, 160]);
  d.blow(0, from, d.int(19, 22)); d.blow(d.int(Math.round(d.span * 0.4), Math.round(d.span * 0.8)), from + d.pick([-10, 10]), d.int(9, 22));
}
/** Three changes in ten minutes, twice, and two of them so close that the first can be heard after the second. */
function threeWinds(d: D): void {
  d.windFree = false; d.wind.length = 0;
  const from = HEADING[d.main] + 10 * d.int(-2, 2), k = d.int(9, 14), t = d.rush() - 200;
  d.blow(0, from, k);
  const a = d.int(100, 260), b = d.pick([d.int(12, 24), d.int(100, 280)]);
  d.blow(t, from + 180, k); d.blow(t + a, from + d.pick([60, -60, 0]), k + d.int(0, 6)); d.blow(t + a + b, from + d.pick([180, 0, 150]), k - d.int(0, 3));
  if (b < 25) { d.wishLate('wind', t + a, Math.min(30, b + 3)); d.wishOnTime('wind', t + a + b); }
  const u = t + d.int(2400, 4000);
  if (u + 700 < d.span) { d.blow(u, from + d.pick([90, -90]), d.int(8, 14)); d.blow(u + d.int(90, 250), from + 180, k); d.blow(u + d.int(260, 590), from + d.pick([0, 30, -30]), k); }
}
/** Winds that are exactly at a limit of somebody, and one knot over it. */
function limits(d: D): void {
  d.windFree = false; d.wind.length = 0;
  const flip = d.yes(0.5) ? 180 : 0; // the same wind from the other side of the field
  // light: 15 from the side on the long runway / 16. Medium: 25 from the side on the long runway / 26. Heavy: 30 / 30. Light: 15 from the side on the short one / 16.
  // Medium: 25 from the side on the short one. Light on 27: 30 knots at 30 degrees, 15 from the side. From behind: 5 for light, 10 for the others, and one more
  const list: Range[] = [[360, 15], [360, 16], [360, 25], [360, 26], [360, 30], [240, 15], [240, 16], [240, 25], [240, 30], [90, 5], [90, 6], [90, 10], [90, 11], [330, 10], [330, 5], [330, 11]];
  const some = d.mixed(list).slice(0, d.int(5, 8));
  some.forEach(([from, knots], i) => d.blow(i === 0 ? 0 : (d.span * (i + d.real(-0.3, 0.3))) / some.length, from + flip, knots));
}

// ---- the names, the fuel, the seed ----

/** Nobody is called like somebody else, but some sound alike. A family has the same word, and numbers with one other digit or the same digits in another order. */
const name = (d: D): void => {
  const used = new Set<string>(), families = new Map<number, string[]>();
  const fresh = (make: () => string): string => { for (let i = 0; i < 500; i++) { const id = make(); if (!used.has(id)) { used.add(id); return id; } } throw new Error('no names left'); };
  // besides the families: a few pairs that call in at about the same time
  const by = [...d.flights].sort((a, b) => a.at - b.at);
  for (let i = d.int(2, 5); i > 0; i--) {
    const a = d.pick(by), b = by.find(f => f !== a && f.kind === a.kind && f.at >= a.at && f.family === undefined);
    if (a.family === undefined && b) { a.family = b.family = ++d.families; }
  }
  for (const f of by) {
    if (f.family === undefined) { f.id = fresh(() => `${d.pick(WORDS)} ${d.int(100, 999)}`); continue; }
    let names = families.get(f.family);
    if (!names) {
      const word = d.pick(WORDS), [x = 1, y = 2, z = 3] = d.mixed([1, 2, 3, 4, 5, 6, 7, 8, 9]);
      names = d.yes(0.5) ? d.mixed([[x, y, z], [x, z, y], [y, x, z], [y, z, x], [z, x, y], [z, y, x]]).map(n => `${word} ${n.join('')}`)
        : (place => d.mixed([1, 2, 3, 4, 5, 6, 7, 8, 9]).map(n => `${word} ${[x, y, z].map((digit, i) => i === place ? n : digit).join('')}`))(d.int(0, 2));
      families.set(f.family, names);
    }
    const next = names.find(id => !used.has(id));
    f.id = next ?? fresh(() => `${d.pick(WORDS)} ${d.int(100, 999)}`); used.add(f.id);
  }
};

const attemptDay = (n: number, attempt: number): Day | null => {
  const theme = THEMES[(n - 1) % THEMES.length]!, d = sketch(n, attempt, theme.frame ?? {}), title = [theme.title];
  if (theme.put(d) === false) return null;
  if (!theme.frame?.calm && theme.title !== 'Everything at once') {
    const wanted = d.pick([0, 0, 1, 1, 1, 2, 2, 3]), extras = new Set<(typeof EXTRAS)[number]>(), all = EXTRAS.reduce((s, x) => s + x.often, 0);
    for (let i = 0; i < wanted; i++) { let at = d.p() * all; extras.add(EXTRAS.find(x => (at -= x.often) < 0) ?? EXTRAS[0]!); }
    const said = [...extras].sort((a, b) => Number(b.wind ?? false) - Number(a.wind ?? false)).filter(x => !theme.title.toLowerCase().startsWith(x.say) && x.put(d) !== false).map(x => x.say);
    if (said.length) title.push(said.length < 3 ? said.join(' and ') : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`);
  }
  // everyday things: some slots, some crews that are late
  for (const f of d.flights) if (f.kind === 'departure' && !f.cast) {
    // most slots open some minutes after the call and last ten minutes. Some are far away, some are short; and some crews are really late
    if (d.yes(d.slots)) { const from = f.at + 60 * (d.yes(0.12) ? d.int(15, 32) : d.int(5, 9)); f.slot = [from, from + (d.yes(0.12) ? d.int(240, 360) : 600)]; } else if (d.yes(d.crews)) f.notReady = d.yes(0.08) ? d.int(400, 700) : 30 * d.int(2, 6);
  }
  // two planes never call in the same second
  d.flights.sort((a, b) => a.at - b.at);
  d.flights.forEach((f, i) => { const before = d.flights[i - 1]; if (before && f.at <= before.at + 2) f.at = before.at + 3; });
  name(d);
  let seed = d.int(1, 900_000);
  for (let i = 0; !d.wishes.every(w => w(seed)); i++, seed++) if (i > 400_000) return null;

  const spare = new Map(d.flights.flatMap(f => f.spare === undefined ? [] : [[f.id, f.spare] as const])), under = new Map(d.flights.map(f => [f.id, f.under ?? 200]));
  const hour = d.int(5, 23), minute = d.pick(['00', '10', '15', '20', '30', '40', '45', '50']);
  const day: Day = {
    id: `made-${n}`, title: title.join('; also '), startsAt: `${String(hour).padStart(2, '0')}:${minute}`, seed, wind: d.wind,
    closures: d.closures.sort((a, b) => a.at - b.at), radio: { lost: round(d.radio.lost), wrongRunway: round(d.radio.wrongRunway), wrongPlane: round(d.radio.wrongPlane) }, line: { late: round(d.line.late), twice: round(d.line.twice) },
    flights: d.flights.map(({ cast: _cast, spare: _spare, under: _under, family: _family, ...f }) => f),
  };
  // the fuel of those who are meant to be short of it, and more for those who would be by accident
  const first = makePlan(day, spare, false);
  if (!first) return null;
  for (const f of day.flights) if (f.kind === 'arrival') {
    const last = first.findLast(m => m.flight === f.id)!, need = Math.ceil(10 * (10 + burnt(f, last.at) + (spare.get(f.id) ?? 6))) / 10;
    if (spare.has(f.id)) f.fuel = need; else f.fuel = Math.max(f.fuel ?? 60, Math.ceil(need));
    if (f.fuel > 110 || f.fuel >= (under.get(f.id) ?? 200)) return null;
  }
  return plan(day) ? day : null;
};
const round = (x: number): number => Math.round(x * 100) / 100;

/** Day number n, from 1 on. */
export const makeDay = (n: number): Day => {
  if (!Number.isInteger(n) || n < 1) throw new Error(`not a day: ${n}`);
  for (let attempt = 0; attempt < 400; attempt++) { const day = attemptDay(n, attempt); if (day) return day; }
  throw new Error(`no day that can be won was found for ${n}`);
};
