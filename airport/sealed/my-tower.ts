// A tower that plans. Every few seconds it lays all waiting planes on one time line, most urgent first, each at the first
// moment that keeps every gap; then it commits only to what has to start now. Everything else is planned again next time.
// If this folder ever moves next to world/, change these paths (here and in bad-towers/) to ../world/.
import {
  DECISION, FINAL, HOLD_RADIUS, HOLDS, LANDING, NOT_HEARD, OTHER_END, RUNWAYS, SPEED, STRIP, TAKE_OFF, THINK, along, distance, gap as ruleGap, taxiSeconds, windAllows, windOn,
} from '../world/airport.ts';
import type { Hold, Point, Runway, Size, Strip, Use, Wind } from '../world/airport.ts';
import type { Command, Report, Tower } from '../world/types.ts';

type Spot = { x: number; y: number; speed: number; at: number };
type P = {
  id: string; size: Size; arrival: boolean; hold: Hold; asked: number; spot: Spot | null;
  mode: 'hold' | 'approach' | 'line' | 'take-off' | 'down';
  runway: Runway | null; leaveAt: number; onFinal: boolean; cleared: boolean; settled: boolean; // arrivals; settled: seen in the circle
  atLine: boolean; lineAt: number; slot: [number, number] | null; notBefore: number;         // departures
  center: number; u: number;                                                                 // when its moment will be, more or less
  fuel: { at: number; minutes: number } | null; burn: number; trouble: Set<string>; troubleAt: number;
  silent: boolean; misses: number; out: { c: Command; at: number } | null; odd: number;
  prev: { runway: Runway; leaveAt: number } | null; aborting: boolean;                        // the approach before a new one was given
};
type Item = { m: number; u: number; use: Use; p: P | null; clearAt: number | null }; // clearAt: seconds after m until the runway is surely free; null: it is free

const TRIES = 10;
const ENTRY_LOW = 3 + THINK + 20, ENTRY_HIGH = 8 + THINK + 35, MID = (ENTRY_LOW + ENTRY_HIGH) / 2, HALF = (ENTRY_HIGH - ENTRY_LOW) / 2;
const occupied = (u: Use): number => u.kind === 'landing' ? LANDING[u.size].seconds + 4 + 2 : TAKE_OFF[u.size].seconds + 2;

/** What a hurried tower gets wrong. Used only to see that the referee and the days catch it. */
export const FLAWS = ['no-readback-check', 'heard-order', 'last-gap-only', 'no-crossing', 'no-fuel-watch', 'no-silent-watch', 'no-vacated-wait', 'wind-not-rechecked', 'closed-but-landing', 'said-is-done', 'no-slots', 'one-gap-for-all', 'no-turn-around', 'around-not-counted', 'emergency-not-first'] as const;
export type Flaw = (typeof FLAWS)[number];

export default (): Tower => make();

export const make = (...flaws: Flaw[]): Tower => {
  const bad = new Set<Flaw>(flaws), gap = (a: Use, b: Use): number => bad.has('one-gap-for-all') ? (a.runway === OTHER_END[b.runway] ? 300 : 80)
    : bad.has('no-crossing') && STRIP[a.runway] !== STRIP[b.runway] ? 0 : bad.has('no-turn-around') && a.runway === OTHER_END[b.runway] ? ruleGap(a, { ...b, runway: a.runway }) : ruleGap(a, b);
  const planes = new Map<string, P>(), heard = new Set<number>(), undo = new Set<string>();
  const strips: Record<Strip, { at: number; closed: boolean; until: number }> = { long: { at: -1, closed: false, until: 0 }, short: { at: -1, closed: false, until: 0 } };
  const standing = new Map<string, { strip: Strip; onCrossing: boolean; at: number }>();
  const blocked: Record<Strip, number> = { long: 0, short: 0 }; // a cancelled take-off is still leaving the runway
  let past: Item[] = [], wind: Wind & { at: number } = { from: 0, knots: 0, at: -1 }, now = 0;
  let lastOrder = new Map<string, number>(), dice = 7;
  const luck = (): number => { dice = (Math.imul(dice, 1103515245) + 12345) & 0x7fffffff; return dice / 0x80000000; };
  const dir: Record<Strip, Runway> = { long: '27', short: '33' };

  const kind = (p: P): Use['kind'] => p.arrival ? 'landing' : 'take-off';
  const use = (p: P, runway: Runway): Use => ({ kind: kind(p), size: p.size, runway });
  const fits = (p: P, r: Runway): boolean => windAllows(p.size, r, wind) && !(STRIP[r] === 'short' && (p.size === 'heavy' || (p.trouble.has('engine') && !(p.onFinal && p.runway === r))));

  // ---- where a plane is and when it will be over the threshold ----
  const circle = (p: P, t: number): Point => {
    const s = p.spot!, c = HOLDS[p.hold];
    if (!p.settled) { // on its way back to the hold: straight, then in the circle
      const d = distance(s, c), gone = s.speed * (t - s.at), k = Math.max(HOLD_RADIUS / Math.max(d, 1), 1 - gone / Math.max(d, 1));
      return { x: c.x + (s.x - c.x) * Math.min(1, k), y: c.y + (s.y - c.y) * Math.min(1, k) };
    }
    const a = Math.atan2(s.y - c.y, s.x - c.x) + (s.speed * (t - s.at)) / HOLD_RADIUS;
    return { x: c.x + HOLD_RADIUS * Math.cos(a), y: c.y + HOLD_RADIUS * Math.sin(a) };
  };
  const finalSpeed = (p: P): number => { const s = p.spot!, v = SPEED[p.size]; return s.speed < v.final * 1.1 ? s.speed : (s.speed / v.way) * v.final; };
  const waySpeed = (p: P): number => { const s = p.spot!, v = SPEED[p.size]; return s.speed < v.final * 1.1 ? (s.speed / v.final) * v.way : s.speed; };
  const etaFrom = (p: P, from: Point, t: number, r: Runway): number => t + distance(from, along(r, -FINAL)) / waySpeed(p) + FINAL / finalSpeed(p);
  /** If it is told now to come to this runway. */
  const etaIfTold = (p: P, r: Runway): number => {
    const t = now + 11.5;
    if (p.mode === 'approach' && p.runway && now >= p.leaveAt) {
      const s = p.spot!, to = along(p.runway, -FINAL), d = distance(s, to), k = Math.min(1, (waySpeed(p) * (t - s.at)) / Math.max(1, d));
      return etaFrom(p, { x: s.x + (to.x - s.x) * k, y: s.y + (to.y - s.y) * k }, t, r);
    }
    return etaFrom(p, circle(p, t), t, r);
  };
  const update = (p: P): void => {
    if (p.mode !== 'approach' || !p.spot || !p.runway) return;
    const s = p.spot;
    if (s.speed < SPEED[p.size].final * 1.1 && s.at >= p.leaveAt + 2) { p.center = s.at + distance(s, along(p.runway, 0)) / s.speed; p.u = 1; p.onFinal = true; }
    else if (s.at >= p.leaveAt + 2) { p.center = etaFrom(p, s, s.at, p.runway); p.u = 2; }
    else { p.center = etaFrom(p, circle(p, p.leaveAt), p.leaveAt, p.runway); p.u = p.out ? 6 : 3; }
  };

  // ---- how much time between two uses ----
  const need = (a: Item, b: Item): number => {
    const g = gap(a.use, b.use) + 1;
    if (b.use.kind === 'landing' || a.clearAt === null || (bad.has('no-vacated-wait') && STRIP[a.use.runway] !== STRIP[b.use.runway])) return g;
    if (a.use.kind === 'landing') return Math.max(g, a.clearAt + ENTRY_LOW);                          // must have heard that it is off the runway before the word is given
    return STRIP[a.use.runway] === STRIP[b.use.runway] ? Math.max(g, a.clearAt + ENTRY_LOW - 9) : g;
  };
  const clash = (a: Item, b: Item): boolean => {
    const [first, second] = a.m <= b.m ? [a, b] : [b, a];
    return second.m - second.u - (first.m + first.u) < need(first, second);
  };
  /** The first moment from `from` on that keeps every gap to all items. */
  const fit = (u: Use, half: number, from: number, items: Item[]): number => {
    const me: Item = { m: from, u: half, use: u, p: null, clearAt: occupied(u) };
    const s = strips[STRIP[u.runway]];
    if (u.kind === 'take-off') me.m = Math.max(me.m, blocked[STRIP[u.runway]] + MID);
    if (s.closed) me.m = Math.max(me.m, Math.max(s.until, now + 60) + (u.kind === 'landing' ? 15 : 60));
    for (const w of standing.values()) if (w.onCrossing || w.strip === STRIP[u.runway]) me.m = Math.max(me.m, Math.max(w.at + 420, now + 60) + 40);
    for (let again = true; again;) {
      again = false;
      for (const it of bad.has('last-gap-only') ? items.filter(i => i.m > me.m || !items.some(j => j !== i && j.m > i.m && j.m <= me.m)) : items) if (clash(it, me)) {
        const next = it.m + it.u + need(it, me) + half + 0.01;
        if (next > me.m) { me.m = next; again = true; } else { me.m += 1; again = true; }
      }
    }
    return me.m;
  };

  const committed = (but?: P): Item[] => {
    const out = [...past];
    for (const p of planes.values()) if (p !== but && p.runway && (p.mode === 'approach' || p.mode === 'take-off')) out.push({ m: p.center, u: p.u, use: use(p, p.runway), p, clearAt: occupied(use(p, p.runway)) });
    return out;
  };

  const fuelNow = (p: P): number => p.fuel ? p.fuel.minutes - (p.burn * (now - p.fuel.at)) / 60 : 60;
  /** 1 emergency, 2 low fuel, 3 slot that is open, 4 everybody else. */
  const rank = (p: P): number => {
    if (p.trouble.size && !bad.has('emergency-not-first')) return 1;
    if (p.arrival) { const f = bad.has('no-fuel-watch') ? 60 : fuelNow(p); return f <= 21 || f - 12 * (p.fuel && p.fuel.at > p.asked ? p.burn : 1.6) < 16 ? 2 : 4; }
    return p.slot && !bad.has('no-slots') && now >= p.slot[0] - 200 && now <= p.slot[1] ? 3 : 4;
  };

  const hear = (r: Report): void => {
    if (bad.has('heard-order')) r = { ...r, at: now };
    else if (heard.has(r.id)) return;
    heard.add(r.id);
    if (r.kind === 'wind') {
      if (r.at <= wind.at) return;
      wind = { from: r.from, knots: r.knots, at: r.at };
      for (const s of ['long', 'short'] as const) if (windOn(dir[s], wind).tail > 3) dir[s] = OTHER_END[dir[s]];
      return;
    }
    if (r.kind === 'runway') { const s = strips[r.strip]; if (r.at > s.at) { s.at = r.at; s.closed = !r.open; s.until = r.at + r.seconds; } return; }
    if (r.kind === 'arrival' || r.kind === 'departure') {
      planes.set(r.flight, {
        id: r.flight, size: r.size, arrival: r.kind === 'arrival', hold: r.kind === 'arrival' ? r.hold : 'ALDER', asked: r.at, spot: null, mode: r.kind === 'arrival' ? 'hold' : 'line',
        runway: null, leaveAt: 0, onFinal: false, cleared: false, settled: false, atLine: false, lineAt: Infinity, slot: r.kind === 'departure' && r.slot ? r.slot : null, notBefore: 0,
        center: 0, u: 0, fuel: r.kind === 'arrival' ? { at: r.at, minutes: r.fuel } : null, burn: 1, trouble: new Set(), troubleAt: 0, silent: false, misses: 0, out: null, odd: 0, prev: null, aborting: false,
      });
      return;
    }
    const p = planes.get(r.flight);
    if (!p) return;
    if (['readback', 'unable', 'not-ready', 'went-around', 'emergency'].includes(r.kind)) p.silent = false; // it talks
    switch (r.kind) {
      case 'on-final':
        if (p.mode === 'hold' || (p.mode === 'approach' && p.runway !== r.runway)) { p.mode = 'approach'; p.runway = r.runway; p.leaveAt = r.at - 100; p.odd = 0; }
        break;
      case 'position':
        if (p.spot && r.at <= p.spot.at) break;
        if (p.arrival && p.mode === 'hold') {
          const off = Math.abs(distance(r, HOLDS[p.hold]) - HOLD_RADIUS);
          if (off < 60) { p.settled = true; p.odd = 0; } else if (p.settled && off > 200) p.odd++; // it was in the circle and is not any more: it has left without a word
        }
        p.spot = { x: r.x, y: r.y, speed: r.speed, at: r.at };
        break;
      case 'fuel': {
        if (p.fuel && r.at <= p.fuel.at) break;
        if (p.fuel) p.burn = Math.max(1, (p.fuel.minutes - r.minutes - 0.9) / ((r.at - p.fuel.at) / 60));
        p.fuel = { at: r.at, minutes: r.minutes }; break;
      }
      case 'emergency': if (!p.trouble.size) p.troubleAt = r.at; p.trouble.add(r.what); break;
      case 'readback': {
        const c = p.out?.c;
        p.misses = 0;
        if ((!c || c.kind !== r.command || ('runway' in c && c.runway !== r.runway)) && !(bad.has('no-readback-check') || bad.has('said-is-done'))) { undo.add(p.id); p.out = null; if (c?.kind === 'approach') revert(p); break; }
        p.out = null; if (!c) break;
        if (c.kind === 'approach') { p.leaveAt = r.at + THINK; p.settled = false; }
        if (c.kind === 'land') p.cleared = true;
        if (c.kind === 'cancel' && p.mode === 'take-off') { p.mode = 'line'; p.notBefore = r.at + 45; if (p.runway) blocked[STRIP[p.runway]] = r.at + 28; }
        if (c.kind === 'cancel' && p.aborting) { p.aborting = false; unapproach(p); }
        if (c.kind === 'line') { p.lineAt = p.runway === c.runway && p.atLine ? r.at + THINK : r.at + THINK + taxiSeconds(p.runway && p.atLine ? p.runway : 'APRON', c.runway) + 15; p.runway = c.runway; p.atLine = false; }
        if (c.kind === 'take-off') { p.center = r.at + THINK + 27.5; p.u = 7.5; }
        break;
      }
      case 'unable':
        p.out = null; p.misses = 0;
        if (r.command === 'approach') { if (r.reason !== 'we are on the final' || p.prev) revert(p); else p.mode = 'approach'; } else if (r.command === 'go-around') unapproach(p); else if (r.command === 'land') p.onFinal = false;
        if (r.command === 'take-off') { p.mode = 'line'; p.notBefore = r.at + 30; if (r.reason === 'wind' && p.runway) blocked[STRIP[p.runway]] = r.at + 28; }
        break;
      case 'not-ready': p.out = null; p.misses = 0; p.mode = 'line'; p.notBefore = r.at + r.seconds; break;
      case 'at-line': if (p.runway === r.runway) { p.atLine = true; p.lineAt = r.at; } break;
      case 'new-slot': p.slot = null; p.notBefore = r.from; break;
      case 'in-hold': break;
      case 'went-around': {
        if (p.mode === 'approach' && p.runway) { update(p); if (p.center - r.at <= (DECISION / SPEED[p.size].final) + 3 && !bad.has('around-not-counted')) past.push({ m: p.center, u: 1, use: use(p, p.runway), p: null, clearAt: null }); }
        p.settled = false; unapproach(p); p.notBefore = r.at + 12; break;
      }
      case 'landed': p.mode = 'down'; past.push({ m: r.at, u: 0, use: use(p, r.runway), p, clearAt: occupied(use(p, r.runway)) }); break;
      case 'rolling': p.mode = 'down'; past.push({ m: r.at, u: 0, use: use(p, r.runway), p, clearAt: occupied(use(p, r.runway)) }); break;
      case 'stopped': if (bad.has('no-vacated-wait')) break; standing.set(p.id, { strip: STRIP[r.runway], onCrossing: r.onCrossing, at: r.at }); break;
      case 'vacated': case 'airborne': {
        standing.delete(p.id);
        for (const i of past) if (i.p === p) i.clearAt = null;
        if (r.kind === 'airborne' || p.arrival) planes.delete(p.id);
        break;
      }
      case 'lost': planes.delete(p.id); break;
    }
  };
  const unapproach = (p: P): void => { p.mode = p.mode === 'approach' ? 'hold' : p.mode; p.cleared = false; p.onFinal = false; p.odd = 0; if (p.arrival) p.runway = null; };

  /** The approach just given did not happen: it is where it was before. */
  const revert = (p: P): void => { if (p.prev) { p.mode = 'approach'; p.runway = p.prev.runway; p.leaveAt = p.prev.leaveAt; p.prev = null; } else unapproach(p); };

  const tick = (t: number): Command[] => {
    now = t;
    const out: Command[] = [];
    const say = (p: P, c: Command): boolean => {
      if (p.out) return false;
      p.out = { c, at: now }; out.push(c);
      if (bad.has('said-is-done') && c.kind !== 'cancel') { const q = p.out; hear({ kind: 'readback', flight: p.id, command: c.kind, ...('runway' in c ? { runway: c.runway } : {}), id: -Math.random(), at: now + 5 }); p.out = q.c.kind === 'land' ? null : null; }
      return true;
    };
    const all = [...planes.values()];
    for (const id of undo) { const p = planes.get(id); if (p) { p.out = null; say(p, { kind: 'cancel', flight: id }); } }
    undo.clear();
    past = past.filter(i => now - i.m < 300 || i.clearAt !== null);
    for (const p of all) {
      if (p.out && now - p.out.at >= NOT_HEARD) {
        const c = p.out.c; p.out = null;
        if (++p.misses >= 2 && p.arrival && !p.silent) { p.silent = true; }
        if (c.kind === 'approach') revert(p);
        if (c.kind === 'take-off') p.mode = 'line';
      }
      // a dead radio: it comes to the long runway, against the wind, whenever it likes
      if (p.arrival && p.mode === 'hold' && p.odd >= 2 && p.spot && !bad.has('no-silent-watch')) {
        p.silent = true; p.settled = false; p.mode = 'approach'; p.runway = windOn('09', wind).tail < windOn('27', wind).tail ? '09' : '27'; p.leaveAt = p.spot.at - 20; p.cleared = true; p.odd = 0; p.prev = null;
        if (!p.misses) say(p, { kind: 'go-around', flight: p.id }); // or did it only misunderstand something?
      }
      update(p);
      if (p.mode === 'approach' && now > p.center + 45) { p.settled = false; unapproach(p); }
    }

    // ---- planes that are on the way: is it still right? ----
    const approaching = all.filter(p => p.mode === 'approach' && p.runway).sort((a, b) => a.center - b.center);
    for (const p of approaching) {
      if (p.silent || p.out || !p.runway || !p.spot) continue;
      const left = p.center - now, s = strips[STRIP[p.runway]], mine: Item = { m: p.center, u: p.u, use: use(p, p.runway), p, clearAt: occupied(use(p, p.runway)) };
      const stuck = [...standing.values()].some(w => w.onCrossing || w.strip === STRIP[p.runway!]);
      let wrong = (!fits(p, p.runway) && !bad.has('wind-not-rechecked')) || (s.closed && !bad.has('closed-but-landing') && (p.center < s.until + 5 || left < 75)) || (stuck && left < 75);
      if (!wrong) for (const o of bad.has('last-gap-only') ? committed(p).filter((i, _, l) => i.m <= p.center && !l.some(j => j.m > i.m && j.m <= p.center)) : committed(p)) {
        if (o.p && !o.p.arrival && o.p.mode === 'take-off') continue; // a take-off gives way, see below
        const [a, b] = o.m <= mine.m ? [o, mine] : [mine, o];
        if (b.m - a.m >= gap(a.use, b.use) + 1) continue;
        const q = o.p; // the other one goes if it is less urgent, or later
        if (q && q.mode === 'approach' && !q.silent && (rank(q) > rank(p) || (rank(q) === rank(p) && q.center > p.center))) continue;
        if (left < 5) continue;
        wrong = true;
      }
      if (!wrong) continue;
      // another runway, if it can go there straight away; else back to the hold
      if (!p.onFinal && now >= p.leaveAt) {
        const others = RUNWAYS.filter(r => r !== p.runway && fits(p, r)).map(r => ({ r, m: etaIfTold(p, r) })).filter(x => fit(use(p, x.r), 6, x.m, committed(p)) - x.m < 1).sort((a, b) => a.m - b.m);
        if (others[0] && others[0].m < now + 900) { if (say(p, { kind: 'approach', flight: p.id, runway: others[0].r })) { p.prev = { runway: p.runway, leaveAt: p.leaveAt }; p.runway = others[0].r; p.leaveAt = now + 11.5; p.center = others[0].m; p.u = 6; } continue; }
      }
      const early = now < p.leaveAt && !p.prev;
      if (say(p, { kind: early ? 'cancel' : 'go-around', flight: p.id })) p.aborting = early;
    }
    for (const p of approaching) if (p.mode === 'approach' && p.runway && !p.silent && !p.cleared && p.onFinal && p.center - now < 130 && (!strips[STRIP[p.runway]].closed || bad.has('closed-but-landing')) && (fits(p, p.runway) || bad.has('wind-not-rechecked')) && ![...standing.values()].some(w => w.onCrossing || w.strip === STRIP[p.runway!])) say(p, { kind: 'land', flight: p.id, runway: p.runway });

    // ---- a take-off that is no longer right ----
    for (const p of all) if (p.mode === 'take-off' && p.runway && ((strips[STRIP[p.runway]].closed && !bad.has('closed-but-landing')) || (!fits(p, p.runway) && !bad.has('wind-not-rechecked')) || [...standing.values()].some(w => w.onCrossing || w.strip === STRIP[p.runway!])
      || committed(p).some(o => o.p !== p && clash(o, { m: p.center, u: Math.max(0, p.u - 2), use: use(p, p.runway!), p, clearAt: null }) && (!o.p || o.p.arrival)))) {
      if (p.out?.c.kind !== 'cancel') { p.out = null; say(p, { kind: 'cancel', flight: p.id }); }
    }
    if (now % 2) return out;

    // ---- the plan ----
    const fixed = committed(), waiting = all.filter(p => !p.silent && !p.out && (p.arrival ? p.mode === 'hold' && p.spot !== null && now >= p.notBefore : p.mode === 'line'));
    const crowd = waiting.length, slotAtLine = new Set(waiting.filter(p => !p.arrival && p.atLine && p.slot && now >= p.slot[0] && now <= p.slot[1] && now >= p.notBefore).map(p => p.runway));
    const wrongWay = (r: Runway): number => r === dir[STRIP[r]] ? 0 : 20 + 25 * crowd;
    type Place = { p: P; r: Runway; first: number; m: number };
    /** Everybody on the time line, in this order. */
    const layout = (order: P[]): { places: Place[]; cost: number } => {
      const items = [...fixed], places: Place[] = []; let total = 0;
      for (const p of order) {
        const half = p.arrival ? 6 : HALF; let best: (Place & { cost: number }) | null = null;
        for (const r of RUNWAYS) if (fits(p, r)) {
          // a departure starts from its line, or first goes to one
          const first = p.arrival ? etaIfTold(p, r) : MID + Math.max(p.runway === r ? (p.atLine ? now : Math.max(now + 5, p.lineAt)) : now + 14 + taxiSeconds(p.runway ?? 'APRON', r) + 15, p.notBefore, p.slot ? p.slot[0] - 28 : 0);
          const m = fit(use(p, r), half, first, items), cost = m + wrongWay(r) + (p.arrival || r === p.runway || !p.runway ? 0 : now - p.lineAt < 300 ? 1200 : 200);
          if (!best || cost < best.cost) best = { p, r, first, m, cost };
        }
        if (!best) continue;
        items.push({ m: best.m, u: half, use: use(p, best.r), p, clearAt: occupied(use(p, best.r)) }); places.push(best);
        const wait = Math.max(0, best.cost - p.asked), k = rank(p);
        total += (wait + (wait * wait) / 1200) * (k === 1 ? 30 : k === 2 ? 12 : 1) + (p.slot && !bad.has('no-slots') && best.m + HALF > p.slot[1] ? 3000 : 0);
      }
      return { places, cost: total };
    };
    const byRank = [...waiting].sort((a, b) => rank(a) - rank(b) || (a.asked + (a.arrival ? 0 : 120)) - (b.asked + (b.arrival ? 0 : 120)));
    let order = byRank, plan = layout(byRank);
    const again = [...waiting].sort((a, b) => (lastOrder.get(a.id) ?? 1000 + a.asked) - (lastOrder.get(b.id) ?? 1000 + b.asked)), warm = layout(again);
    if (warm.cost < plan.cost) { plan = warm; order = again; }
    for (let k = 0; k < TRIES && order.length > 1; k++) { // move one plane to another place in the order and see if that is better
      const next = [...order], from = Math.floor(luck() * next.length), [x] = next.splice(from, 1); if (!x) break;
      next.splice(Math.floor(luck() * (next.length + 1)), 0, x);
      const other = layout(next); if (other.cost < plan.cost - 0.5) { plan = other; order = next; }
    }
    lastOrder = new Map(order.map((p, i) => [p.id, i]));
    const waitsInHold = Math.min(4, ...waiting.filter(p => p.arrival).map(rank));
    for (const { p, r, first, m } of plan.places) {
      if (p.arrival) {
        if (m - first <= 2.5 && !strips[STRIP[r]].closed && (rank(p) <= waitsInHold || waitsInHold > 2) && say(p, { kind: 'approach', flight: p.id, runway: r })) {
          p.mode = 'approach'; p.prev = null; p.runway = r; p.leaveAt = now + 11.5; p.center = m; p.u = 6; p.cleared = false; p.onFinal = false;
        }
        continue;
      }
      if (r !== p.runway) { say(p, { kind: 'line', flight: p.id, runway: r }); continue; }
      const strip = STRIP[r], free = past.every(i => i.clearAt === null || (bad.has('no-vacated-wait') && STRIP[i.use.runway] !== strip) || (i.use.kind === 'take-off' && STRIP[i.use.runway] !== strip));
      if (p.atLine && m <= now + MID + 1.5 && now >= p.notBefore && free && now >= blocked[strip] && !strips[strip].closed && (p.slot || bad.has('no-slots') || !slotAtLine.has(r)) && ![...planes.values()].some(o => o.mode === 'take-off' && o.runway && STRIP[o.runway] === strip)
        && say(p, { kind: 'take-off', flight: p.id, runway: r })) { p.mode = 'take-off'; p.center = now + MID; p.u = HALF; }
    }
    return out;
  };
  return { hear, tick };
};
