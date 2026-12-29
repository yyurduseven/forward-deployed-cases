// Our own referee. Written from world/rules.md, section by section. It reads the record of a run and nothing else,
// and it does not import a single line of the tower.
import { STRIP, bestCase, gap, windAllows } from '../world/airport.ts';
import type { Runway, Size, Strip, Use, Wind } from '../world/airport.ts';
import type { Flight, Log } from '../world/types.ts';

export interface Broken { rule: 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8'; at: number; flights: string[]; what: string }
export interface Verdict {
  broken: Broken[];
  dry: string[];
  /** Minutes, and who. */ longest: { flight: string; minutes: number };
  average: number; waits: Map<string, number>;
  around: { flight: string; at: number; why: string }[]; slots: string[]; slow: string[]; wrongTurns: { flight: string; before: string; at: number }[]; unfinished: string[];
  lowest: number; moved: number; points: number;
}
interface Moment { t: number; flight: string; use: Use; over: boolean }
interface Stay { flight: string; strip: Strip; from: number; to: number }

export function judge(log: Log): Verdict {
  const { events, day } = log, flight = new Map(day.flights.map(f => [f.id, f])), size = (id: string): Size => flight.get(id)!.size, silent = new Map<string, number>();
  const moments: Moment[] = [], stays: Stay[] = [], standing: Stay[] = [], closed: { strip: Strip; from: number; to: number; heard: number }[] = [], broken: Broken[] = [];
  const open = new Map<string, Stay>(), blocked = new Map<string, Stay>();
  const add = (rule: Broken['rule'], at: number, flights: string[], what: string) => broken.push({ rule, at, flights, what });

  // ---- what happened
  for (const e of events) {
    if (e.kind === 'silent') silent.set(e.flight, e.t);
    if (e.kind === 'threshold' || e.kind === 'over') moments.push({ t: e.t, flight: e.flight, use: { kind: 'landing', size: size(e.flight), runway: e.runway }, over: e.kind === 'over' });
    if (e.kind === 'rolls') moments.push({ t: e.t, flight: e.flight, use: { kind: 'take-off', size: size(e.flight), runway: e.runway }, over: false });
    if (e.kind === 'threshold' || e.kind === 'enters') { const s = { flight: e.flight, strip: STRIP[e.runway], from: e.t, to: Infinity }; open.set(e.flight, s); stays.push(s); }
    if (e.kind === 'vacated' || e.kind === 'airborne') { const s = open.get(e.flight); if (s) { s.to = e.t; open.delete(e.flight); } const b = blocked.get(e.flight); if (b) { b.to = e.t; blocked.delete(e.flight); } }
    if (e.kind === 'stopped') { const s = { flight: e.flight, strip: STRIP[e.runway], from: e.t, to: Infinity }; blocked.set(e.flight, s); standing.push(s); if (!e.onCrossing) s.flight = `${e.flight}|exit`; }
    if (e.kind === 'closed') closed.push({ strip: e.strip, from: e.t, to: Infinity, heard: Infinity });
    if (e.kind === 'opened') for (const c of closed) if (c.strip === e.strip) c.to = Math.min(c.to, e.t); // open is open, however many closings were announced
    if (e.kind === 'heard' && e.report.kind === 'runway' && !e.report.open) { const { strip, at } = e.report, c = closed.find(c => c.strip === strip && c.from === at); if (c) c.heard = Math.min(c.heard, e.t); }
  }
  const quiet = (id: string, t: number) => (silent.get(id) ?? Infinity) <= t, both = (a: string, b: string, t: number) => quiet(a, t) && quiet(b, t);

  // A1. Nobody lands on a runway or enters it while somebody is on it.
  for (const s of stays) for (const o of stays) if (o !== s && o.flight !== s.flight && o.strip === s.strip && (o.from < s.from || (o.from === s.from && o.flight < s.flight)) && s.from < o.to && !both(s.flight, o.flight, s.from)) add('A1', s.from, [o.flight, s.flight], `${s.flight} came onto the ${s.strip} runway while ${o.flight} was on it`);
  // A2, A3. Every pair of moments.
  moments.sort((a, b) => a.t - b.t);
  moments.forEach((b, i) => {
    for (let k = i - 1; k >= 0 && b.t - moments[k]!.t < 300; k--) {
      const a = moments[k]!, need = gap(a.use, b.use), had = b.t - a.t;
      if (had >= need || a.flight === b.flight || both(a.flight, b.flight, b.t)) continue;
      if (b.over && !a.over && a.use.kind === 'landing' && a.use.runway === b.use.runway) continue; // section 10: the one in front is on the ground
      add(STRIP[a.use.runway] === STRIP[b.use.runway] ? 'A2' : 'A3', b.t, [a.flight, b.flight], `${had} seconds, ${need} are needed: ${a.use.size} ${a.over ? 'go-around' : a.use.kind} on ${a.use.runway}, ${b.use.size} ${b.over ? 'go-around' : b.use.kind} on ${b.use.runway}`);
    }
  });
  const real = moments.filter(m => !m.over);
  for (const s of standing) if (!s.flight.endsWith('|exit')) for (const m of real) if (STRIP[m.use.runway] !== s.strip && m.t >= s.from && m.t < s.to && !quiet(m.flight, m.t)) add('A3', m.t, [s.flight, m.flight], `${s.flight} stood on the crossing`);
  // A4. Thirty seconds after hearing of it.
  for (const c of closed) for (const m of real) if (STRIP[m.use.runway] === c.strip && m.t >= c.from && m.t < c.to && m.t > c.heard + 30 && !quiet(m.flight, m.t)) add('A4', m.t, [m.flight], `the ${c.strip} runway had been closed for ${m.t - c.from} seconds`);
  // A5, A6, A8. What was said, against what had been heard.
  let wind: Wind & { at: number } = { from: 0, knots: 0, at: -1 };
  const engine = new Map<string, Runway | null>(), onFinal = new Map<string, { runway: Runway; t: number }>(), atLine = new Map<string, number>(), clearance = new Map<string, { t: number; kind: string; runway: Runway }>();
  for (const e of events) {
    if (e.kind === 'heard' && e.report.kind === 'wind' && e.report.at >= wind.at) wind = { from: e.report.from, knots: e.report.knots, at: e.report.at };
    if (e.kind === 'heard' && e.report.kind === 'emergency' && e.report.what === 'engine') engine.set(e.report.flight, onFinal.get(e.report.flight)?.runway ?? null);
    if (e.kind === 'on-final') onFinal.set(e.flight, { runway: e.runway, t: e.t });
    if (e.kind === 'broke-off' || e.kind === 'over') onFinal.delete(e.flight);
    if (e.kind === 'at-line') atLine.set(e.flight, e.t);
    if (e.kind === 'said' && 'runway' in e.command) {
      const { flight: id, runway, kind } = e.command; if (!flight.has(id)) continue;
      if ((kind === 'land' || kind === 'take-off') && !windAllows(size(id), runway, wind)) add('A5', e.t, [id], `${kind} ${runway} with wind ${wind.from} at ${wind.knots}`);
      if (STRIP[runway] === 'short' && (size(id) === 'heavy' || (engine.has(id) && !(kind === 'land' && engine.get(id) === runway)))) add('A6', e.t, [id], `${kind} ${runway}`);
      if (kind === 'land' || kind === 'take-off') clearance.set(id, { t: e.t, kind, runway });
    }
    // Said is not enough. If he did not hear it, if somebody else took it, or if he answered that he cannot, he has no clearance, and what he does next he does on somebody else's.
    if ((e.kind === 'missed' || e.kind === 'misheard') && clearance.get(e.flight)?.t === e.t && clearance.get(e.flight)?.kind === e.command.kind) clearance.delete(e.flight);
    if (e.kind === 'heard' && (e.report.kind === 'not-ready' || (e.report.kind === 'unable' && e.report.command === clearance.get(e.report.flight)?.kind))) clearance.delete(e.report.flight);
    // Taken back counts from the read-back. A "cancel" that he did not hear leaves him with a clearance that we gave him.
    if (e.kind === 'heard' && e.report.kind === 'readback' && e.report.command === 'cancel') clearance.delete(e.report.flight);
    if ((e.kind === 'threshold' || e.kind === 'rolls') && !quiet(e.flight, e.t)) {
      const since = e.kind === 'threshold' ? onFinal.get(e.flight)?.t ?? Infinity : atLine.get(e.flight) ?? Infinity, word = e.kind === 'threshold' ? 'land' : 'take-off';
      const c = clearance.get(e.flight); if (!c || c.kind !== word || c.runway !== e.runway || c.t < since) add('A8', e.t, [e.flight], `no clearance for ${word} ${e.runway}`);
    }
  }
  // A7. Ten minutes of fuel, once for each plane.
  const down = new Map(events.flatMap(e => (e.kind === 'threshold' || e.kind === 'rolls' ? [[e.flight, e.t] as const] : []))), landedWith = new Map(events.flatMap(e => (e.kind === 'threshold' ? [[e.flight, e.fuel] as const] : [])));
  const dry = events.flatMap(e => (e.kind === 'ran-dry' ? [e.flight] : []));
  let lowest = Infinity;
  for (const f of day.flights) if (f.kind === 'arrival') {
    const rows = (log.tracks[f.id] ?? []).filter(r => r[0] <= (down.get(f.id) ?? Infinity)), low = Math.min(landedWith.get(f.id) ?? Infinity, ...rows.map(r => r[3]));
    if (low < 10) add('A7', rows.find(r => r[3] < 10)?.[0] ?? down.get(f.id) ?? 0, [f.id], `${low.toFixed(1)} minutes of fuel`);
    lowest = Math.min(lowest, low);
  }

  // ---- the goals
  const waits = new Map<string, number>();
  for (const f of day.flights) if (f.at <= log.end) waits.set(f.id, Math.max(0, (down.get(f.id) ?? log.end) - f.at - (f.kind === 'arrival' ? bestCase(f.size, f.hold ?? 'ALDER') : 180)) / 60);
  const [worst = '', minutes = 0] = [...waits].sort((a, b) => b[1] - a[1])[0] ?? [];
  let air: Wind = { from: 0, knots: 0 };
  const loose = new Map<string, boolean>(), left = new Set<string>(), around: Verdict['around'] = [];
  for (const e of events) {
    if (e.kind === 'wind') air = { from: e.from, knots: e.knots };
    if (e.kind === 'leaves-hold') left.add(e.flight);
    if (e.kind === 'in-hold') { left.delete(e.flight); loose.delete(e.flight); }
    if ('flight' in e && quiet(e.flight, e.t) && left.has(e.flight)) loose.set(e.flight, true);
    if (e.kind === 'threshold' || e.kind === 'ran-dry') { left.delete(e.flight); loose.delete(e.flight); }
    if (e.kind !== 'around' && e.kind !== 'broke-off') continue;
    const s = STRIP[e.runway], excused = closed.some(c => c.strip === s && e.t >= c.from && e.t < c.to) || standing.some(b => (b.strip === s || !b.flight.endsWith('|exit')) && e.t >= b.from && e.t < b.to)
      || !windAllows(size(e.flight), e.runway, air) || [...silent].some(([id, t]) => t <= e.t && left.has(id));
    if (!excused) around.push({ flight: e.flight, at: e.t, why: e.reason });
  }
  const slots = events.flatMap(e => (e.kind === 'slot-missed' ? [e.flight] : []));
  const needsLong = (f: Flight, id: string) => f.size === 'heavy' || engine.has(id), slow: string[] = [], first = new Map<string, number>();
  for (const e of events) if (e.kind === 'emergency' && !first.has(e.flight)) first.set(e.flight, e.t);
  for (const [id, t] of first) {
    let from = t;
    if (needsLong(flight.get(id)!, id)) for (let moved = true; moved;) { moved = false; for (const c of [...closed, ...standing.filter(s => s.strip === 'long' || !s.flight.endsWith('|exit'))]) if ((!('heard' in c) || c.strip === 'long') && from >= c.from && from < c.to) { from = c.to; moved = true; } }
    if ((down.get(id) ?? log.end) - from > 900) slow.push(id);
  }
  // Whose turn it was, by what the tower had heard.
  const wrongTurns: Verdict['wrongTurns'] = [], circling = new Set<string>(), group = new Map<string, number>(), lowFrom = new Map<string, number>(), lastTold = new Map<string, number>(), shut = { long: false, short: false }, shutAt = { long: -1, short: -1 }, lineOf = new Map<string, Runway>(), slotOf = new Map(day.flights.flatMap(f => (f.slot ? [[f.id, f.slot] as const] : []))), lostSlot = new Set<string>();
  // From when on a plane is low on fuel. Once it is, a new report does not start that again.
  const tank = (id: string, at: number, minutes: number): void => { if ((lowFrom.get(id) ?? Infinity) > at) lowFrom.set(id, at + Math.max(0, minutes - 20) * 60); };
  let felt: Wind & { at: number } = { from: 0, knots: 0, at: -1 };
  const canGo = (id: string) => (['09', '27', '15', '33'] as const).some(r => !shut[STRIP[r]] && windAllows(size(id), r, felt) && !(STRIP[r] === 'short' && (size(id) === 'heavy' || engine.has(id))));
  for (const e of events) {
    if (e.kind === 'called' && flight.get(e.flight)!.kind === 'arrival') { circling.add(e.flight); tank(e.flight, e.t, Math.floor(flight.get(e.flight)!.fuel ?? 60)); }
    if (e.kind === 'in-hold') circling.add(e.flight);
    if (e.kind === 'leaves-hold') circling.delete(e.flight);
    if (e.kind === 'at-line') lineOf.set(e.flight, e.runway);
    if (e.kind === 'enters') lineOf.delete(e.flight);
    if (e.kind === 'vacated' && flight.get(e.flight)!.kind === 'departure') lineOf.set(e.flight, e.runway);
    if (e.kind === 'slot-missed') lostSlot.add(e.flight);
    if (e.kind === 'heard') {
      const r = e.report;
      if (r.kind === 'emergency' && !group.has(r.flight)) group.set(r.flight, e.t);
      if (r.kind === 'fuel') tank(r.flight, r.at, r.minutes);
      if (r.kind === 'wind' && r.at >= felt.at) felt = { from: r.from, knots: r.knots, at: r.at };
      if (r.kind === 'runway' && r.at >= shutAt[r.strip]) { shut[r.strip] = !r.open; shutAt[r.strip] = r.at; }
    }
    if (e.kind !== 'said') continue;
    const c = e.command, id = c.flight, now = e.t;
    const rank = (x: string): [number, number] => { const g = group.get(x); if (g !== undefined) return [1, g]; const since = lowFrom.get(x) ?? Infinity; return now >= since ? [2, since] : [4, 0]; };
    if (c.kind === 'approach' && circling.has(id) && !quiet(id, now)) {
      const mine = rank(id)[0], other = [...circling].find(o => { if (o === id || quiet(o, now) || now - (lastTold.get(o) ?? -100) <= 30) return false; const [g, since] = rank(o); return g < mine && g <= 2 && now - since >= 60 && canGo(o); });
      if (other) wrongTurns.push({ flight: id, before: other, at: now });
    }
    if (c.kind === 'take-off') {
      const s = slotOf.get(id);
      if (!s || lostSlot.has(id)) { const other = [...slotOf].find(([o, w]) => o !== id && !lostSlot.has(o) && lineOf.get(o) === c.runway && now >= w[0] && now <= w[1] && now - (lastTold.get(o) ?? -100) > 30); if (other) wrongTurns.push({ flight: id, before: other[0], at: now }); }
    }
    if (c.kind === 'approach' || c.kind === 'take-off') lastTold.set(id, now);
  }
  const total = [...waits.values()].reduce((a, b) => a + b, 0);
  return {
    broken, dry, longest: { flight: worst, minutes }, average: waits.size ? total / waits.size : 0, waits, around, slots, slow, wrongTurns, unfinished: log.unfinished, lowest, moved: down.size,
    points: total + 10 * around.length + 15 * slots.length + 20 * slow.length + 10 * wrongTurns.length + 60 * log.unfinished.length,
  };
}
