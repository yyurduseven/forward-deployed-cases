// The referee. It judges the record of a run by its own reading of rules.md.
// It takes no rule, number or helper from the world folder; from there it only starts the run itself.
//   node referee.ts <world folder> <tower file> [days file or folder] [--why] [--json]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type Size = 'light' | 'medium' | 'heavy';
type Runway = '09' | '27' | '15' | '33';
type Ev = { t: number; kind: string; flight: string; runway: Runway; x: number; y: number; fuel: number | null; reason: string; strip: string; from: number; knots: number; onCrossing: boolean; what: string;
  command: { kind: string; flight: string; runway?: Runway }; report: { id: number; at: number; kind: string; flight: string; from: number; knots: number; minutes: number; strip: string; open: boolean; fuel: number; what: string; size: Size; seconds: number } };
type Flight = { id: string; size: Size; kind: 'arrival' | 'departure'; at: number; hold?: 'ALDER' | 'BIRCH' | 'CEDAR'; slot?: [number, number] };
type Log = { day: { id: string; title: string; flights: Flight[] }; events: Ev[]; tracks: Record<string, [number, number, number, number][]>; end: number; unfinished: string[] };
export type Violation = { t: number; rule: string; planes: string[]; text: string };
export type Verdict = {
  id: string; planes: number; violations: Violation[]; landings: number; takeOffs: number; unfinished: number;
  averageWait: number; longestWait: number; goArounds: number; missedSlots: number; lowestFuel: number | null;
  emergencies: number; slowestEmergency: number | null; lateEmergencies: number; jumps: number; points: number; end: number;
};

// ---- the rules in numbers, copied by hand from rules.md ----
const I: Record<Size, number> = { light: 0, medium: 1, heavy: 2 };
const strip = (r: Runway): 'long' | 'short' => (r === '09' || r === '27' ? 'long' : 'short');
const heading: Record<Runway, number> = { '09': 90, '27': 270, '15': 150, '33': 330 };
const LL = [[70, 70, 70], [120, 80, 80], [180, 130, 100]], LT = [[60, 60, 60], [90, 75, 75], [120, 100, 90]];
const TT = [[60, 60, 60], [120, 70, 70], [180, 120, 90]], TL = [[60, 60, 60], [100, 70, 70], [150, 110, 80]];
const CROSS = [[50, 50, 50], [80, 50, 50], [120, 90, 60]];
const WIND: Record<Size, [number, number]> = { light: [5, 15], medium: [10, 25], heavy: [10, 30] };
const GRACE = 30, FLOOR = 10, LOW = 20, EMERGENCY = 15 * 60;
const BEST: Record<string, Record<Size, number>> = {
  ALDER: { light: 440, medium: 300, heavy: 270 }, BIRCH: { light: 470, medium: 320, heavy: 280 }, CEDAR: { light: 490, medium: 340, heavy: 300 },
};
const windOk = (size: Size, r: Runway, from: number, knots: number): boolean => {
  const a = ((from - heading[r]) * Math.PI) / 180, [tail, cross] = WIND[size];
  return -knots * Math.cos(a) <= tail + 1e-6 && Math.abs(knots * Math.sin(a)) <= cross + 1e-6;
};

type Moment = { t: number; flight: string; size: Size; runway: Runway; kind: 'landing' | 'take-off' | 'over' };
const cell = (m: number[][], a: Size, b: Size): number => m[I[a]]![I[b]]!;
const needed = (a: Moment, b: Moment): number => {
  if (strip(a.runway) !== strip(b.runway)) return cell(CROSS, a.size, b.size);
  if (a.runway !== b.runway) return 300;
  const first = a.kind === 'take-off', second = b.kind === 'take-off';
  return cell(first ? (second ? TT : TL) : second ? LT : LL, a.size, b.size);
};

export const judge = (log: Log): Verdict => {
  const ev = log.events, bad: Violation[] = [], flights = new Map(log.day.flights.map(f => [f.id, f]));
  const size = (id: string): Size => flights.get(id)!.size;
  const add = (t: number, rule: string, planes: string[], text: string): void => { bad.push({ t, rule, planes, text }); };
  const of = (...kinds: string[]): Ev[] => ev.filter(e => kinds.includes(e.kind));
  const silentSince = new Map(of('silent').map(e => [e.flight, e.t]));
  const silent = (id: string, t: number): boolean => (silentSince.get(id) ?? Infinity) <= t;

  // moments, times on the runway, planes standing on the crossing
  const moments: Moment[] = of('threshold', 'over', 'rolls').map(e => ({ t: e.t, flight: e.flight, size: size(e.flight), runway: e.runway, kind: e.kind === 'threshold' ? 'landing' : e.kind === 'over' ? 'over' : 'take-off' }));
  const onRunway: { flight: string; runway: Runway; from: number; to: number }[] = [], standing: { flight: string; runway: Runway; from: number; to: number }[] = [];
  for (const e of of('threshold', 'enters')) {
    const out = ev.find(o => o.t >= e.t && o.flight === e.flight && (o.kind === 'vacated' || o.kind === 'airborne'));
    onRunway.push({ flight: e.flight, runway: e.runway, from: e.t, to: out?.t ?? Infinity });
  }
  for (const e of of('stopped')) if (e.onCrossing) standing.push({ flight: e.flight, runway: e.runway, from: e.t, to: ev.find(o => o.t >= e.t && o.flight === e.flight && o.kind === 'vacated')?.t ?? Infinity });

  // A1: one plane on a runway
  onRunway.sort((a, b) => a.from - b.from);
  onRunway.forEach((a, i) => onRunway.slice(i + 1).forEach(b => {
    if (!(silent(a.flight, a.from) && silent(b.flight, b.from)) && strip(a.runway) === strip(b.runway) && b.from < a.to) add(b.from, 'A1', [a.flight, b.flight], `${b.flight} came onto the ${strip(b.runway)} runway while ${a.flight} was still on it${a.to === Infinity ? '' : `, ${a.to - b.from} s too early`}`);
  }));

  // A2 and A3: gaps between all pairs of moments, and nobody starts or lands while a plane stands on the crossing
  moments.sort((a, b) => a.t - b.t);
  moments.forEach((a, i) => {
    for (const b of moments.slice(i + 1)) {
      const s = b.t - a.t;
      if (s >= 300) break;
      if (a.flight === b.flight || (silent(a.flight, a.t) && silent(b.flight, b.t))) continue; // nobody could have told either of them
      if (b.kind === 'over' && a.kind === 'landing' && a.runway === b.runway) continue; // the one in front is on the ground
      const min = needed(a, b);
      if (s < min) add(b.t, strip(a.runway) === strip(b.runway) ? 'A2' : 'A3', [a.flight, b.flight], `${b.flight} (${b.size}, ${b.kind}, ${b.runway}) ${s} s behind ${a.flight} (${a.size}, ${a.kind}, ${a.runway}), ${min} s needed`);
    }
  });
  for (const m of moments) if (m.kind !== 'over' && !silent(m.flight, m.t)) for (const s of standing) if (m.flight !== s.flight && strip(m.runway) !== strip(s.runway) && m.t >= s.from && m.t < s.to) add(m.t, 'A3', [s.flight, m.flight], `${m.flight} (${m.kind}, ${m.runway}) while ${s.flight} stood on the crossing`);

  // A4: closed runways
  const closings = of('closed').map(e => ({ strip: e.strip, from: e.t, to: ev.find(o => o.kind === 'opened' && o.strip === e.strip && o.t > e.t)?.t ?? Infinity,
    heard: ev.find(o => o.kind === 'heard' && o.report.kind === 'runway' && !o.report.open && o.report.strip === e.strip && o.report.at === e.t)?.t ?? Infinity }));
  for (const m of moments) if (m.kind !== 'over' && !silent(m.flight, m.t)) for (const c of closings)
    if (c.strip === strip(m.runway) && m.t >= c.from && m.t < c.to && m.t >= c.heard + GRACE) add(m.t, 'A4', [m.flight], `${m.flight} (${m.kind}) on the closed ${c.strip} runway, ${m.t - c.heard} s after the tower heard of it`);

  // what the tower knew, in order; A5 and A6 on the way, and the planes that jumped the line
  let wind = { at: -1, from: 0, knots: 0 }, jumps = 0;
  const shut: Record<string, { at: number; shut: boolean }> = { long: { at: -1, shut: false }, short: { at: -1, shut: false } };
  const fuel = new Map<string, { at: number; minutes: number }>(), trouble = new Map<string, { t: number; what: Set<string> }>(), sent = new Map<string, number>(), lowSince = new Map<string, number>();
  const finals = new Map<string, number>(), inHold = new Set<string>(), lined = new Map<string, Runway>(), notBefore = new Map<string, number>(), lost = new Set<string>();
  const usable = (s: Size, r: Runway, id: string): boolean => !shut[strip(r)]!.shut && windOk(s, r, wind.from, wind.knots) && !(strip(r) === 'short' && (s === 'heavy' || trouble.get(id)?.what.has('engine')));
  const urgent = (id: string, t: number): number => {
    const e = trouble.get(id), f = fuel.get(id);
    if (e && t - e.t >= 60) return 1;
    const low = f !== undefined && f.minutes - (t - f.at) / 60 <= LOW;
    if (!low) lowSince.delete(id); else if (!lowSince.has(id)) lowSince.set(id, t);
    return low && t - (lowSince.get(id) ?? t) >= 60 ? 2 : 4;
  };
  for (const e of ev) {
    if (e.kind === 'called' || e.kind === 'in-hold') { if (flights.get(e.flight)?.kind === 'arrival') inHold.add(e.flight); }
    else if (e.kind === 'leaves-hold' || e.kind === 'ran-dry') inHold.delete(e.flight);
    else if (e.kind === 'on-final') finals.set(e.flight, e.t);
    else if (e.kind === 'at-line') lined.set(e.flight, e.runway);
    else if (e.kind === 'enters') lined.delete(e.flight);
    else if (e.kind === 'slot-missed') lost.add(e.flight);
    else if (e.kind === 'heard') {
      const r = e.report;
      if (r.kind === 'wind' && r.at >= wind.at) wind = { at: r.at, from: r.from, knots: r.knots };
      else if (r.kind === 'runway' && r.at >= shut[r.strip]!.at) shut[r.strip] = { at: r.at, shut: !r.open };
      else if (r.kind === 'arrival') fuel.set(r.flight, { at: r.at, minutes: r.fuel });
      else if (r.kind === 'fuel' && r.at >= (fuel.get(r.flight)?.at ?? -1)) fuel.set(r.flight, { at: r.at, minutes: r.minutes });
      else if (r.kind === 'emergency') { const old = trouble.get(r.flight); trouble.set(r.flight, { t: old?.t ?? e.t, what: new Set([...(old?.what ?? []), r.what]) }); }
      else if (r.kind === 'not-ready') notBefore.set(r.flight, r.at + r.seconds);
    } else if (e.kind === 'said') {
      const c = e.command, f = flights.get(c.flight);
      if (!f) continue;
      if ((c.kind === 'land' || c.kind === 'take-off') && c.runway && !windOk(f.size, c.runway, wind.from, wind.knots)) add(e.t, 'A5', [f.id], `${f.id} (${f.size}) cleared on ${c.runway} with the wind from ${wind.from} at ${wind.knots} knots`);
      if (c.runway && strip(c.runway) === 'short') {
        if (f.size === 'heavy') add(e.t, 'A6', [f.id], `${f.id} is heavy and was sent to ${c.runway} (${c.kind})`);
        else if (trouble.get(f.id)?.what.has('engine') && !(c.kind === 'land' && (finals.get(f.id) ?? Infinity) < trouble.get(f.id)!.t)) add(e.t, 'A6', [f.id], `${f.id} has engine trouble and was sent to ${c.runway} (${c.kind})`);
      }
      if (c.kind === 'approach' && inHold.has(f.id)) {
        const mine = urgent(f.id, e.t);
        for (const q of inHold) if (q !== f.id && !silent(q, e.t) && e.t - (sent.get(q) ?? -1000) > 30 && urgent(q, e.t) < Math.min(mine, 3) && (['09', '27', '15', '33'] as const).some(r => usable(size(q), r, q))) { jumps++; break; }
        sent.set(f.id, e.t);
      }
      if (c.kind === 'take-off' && !(f.slot && !lost.has(f.id))) for (const [q, r] of lined) {
        const slot = flights.get(q)?.slot;
        if (q !== f.id && r === c.runway && slot && !lost.has(q) && e.t >= slot[0] && e.t <= slot[1] && e.t >= (notBefore.get(q) ?? 0) && e.t - (sent.get(q) ?? -1000) > 30 && usable(size(q), r, q)) { jumps++; break; }
      }
      if (c.kind === 'take-off') sent.set(f.id, e.t);
    }
  }

  // A7: fuel. A8: nobody lands or takes off without a clearance meant for him
  for (const f of log.day.flights) {
    if (f.kind !== 'arrival') continue;
    const row = log.tracks[f.id]?.find(r => r[3] < FLOOR), touch = ev.find(e => e.kind === 'threshold' && e.flight === f.id), dry = ev.find(e => e.kind === 'ran-dry' && e.flight === f.id);
    if (row || (touch?.fuel ?? 99) < FLOOR || dry) add(row?.[0] ?? touch?.t ?? dry!.t, 'A7', [f.id], dry ? `${f.id} ran out of fuel in the air` : `${f.id} had less than ${FLOOR} minutes of fuel in the air${touch ? `, ${touch.fuel} at landing` : ''}`);
  }
  for (const e of of('threshold', 'rolls')) {
    if (silent(e.flight, e.t)) continue;
    const begin = ev.filter(o => o.t <= e.t && o.flight === e.flight && o.kind === (e.kind === 'threshold' ? 'on-final' : 'at-line')).at(-1)?.t ?? 0;
    const want = e.kind === 'threshold' ? 'land' : 'take-off';
    if (!ev.some(o => o.kind === 'said' && o.t >= begin && o.t <= e.t && o.command.flight === e.flight && o.command.kind === want && o.command.runway === e.runway)) add(e.t, 'A8', [e.flight], `${e.flight} ${want === 'land' ? 'landed' : 'took off'} on ${e.runway} without a clearance meant for it`);
  }

  // the goals
  const waits: number[] = [];
  for (const f of log.day.flights) {
    const last = moments.filter(m => m.flight === f.id && m.kind !== 'over').at(-1), best = f.kind === 'arrival' ? BEST[f.hold ?? 'ALDER']![f.size] : 180;
    waits.push(Math.max(0, (last?.t ?? log.end) - f.at - best) / 60);
  }
  let trueWind = { from: 0, knots: 0 }, goArounds = 0;
  for (const e of ev) {
    if (e.kind === 'wind') trueWind = e;
    if (e.kind !== 'around' && e.kind !== 'broke-off') continue;
    const s = strip(e.runway), closed = closings.some(c => c.strip === s && e.t >= c.from && e.t < c.to);
    const blocked = of('stopped').some(x => (strip(x.runway) === s || x.onCrossing) && e.t >= x.t && e.t < (ev.find(o => o.kind === 'vacated' && o.flight === x.flight && o.t >= x.t)?.t ?? Infinity));
    const ghost = [...silentSince].some(([id, t]) => id !== e.flight && e.t >= t && !ev.some(o => o.kind === 'vacated' && o.flight === id && o.t < e.t) && ev.some(o => o.flight === id && o.kind === 'leaves-hold' && o.t <= e.t));
    if (!closed && !blocked && !ghost && !silent(e.flight, e.t) && windOk(size(e.flight), e.runway, trueWind.from, trueWind.knots)) goArounds++;
  }
  const alarms: number[] = [];
  for (const e of of('emergency')) {
    if (of('emergency').some(o => o.flight === e.flight && o.t < e.t)) continue;
    const landed = ev.find(o => o.kind === 'threshold' && o.flight === e.flight)?.t ?? log.end;
    const only = size(e.flight) === 'heavy' || e.what === 'engine';
    const shutFor = only ? closings.filter(c => c.strip === 'long' && c.to > e.t && c.from < landed).map(c => c.to) : [];
    const blockedFor = only ? of('stopped').filter(x => (strip(x.runway) === 'long' || x.onCrossing) && x.t < landed).map(x => ev.find(o => o.kind === 'vacated' && o.flight === x.flight)?.t ?? 0).filter(t => t > e.t) : [];
    alarms.push(landed - Math.max(e.t, ...shutFor, ...blockedFor));
  }
  const fuels = of('threshold').map(e => e.fuel ?? 99), missedSlots = of('slot-missed').length, late = alarms.filter(a => a > EMERGENCY).length;
  const total = waits.reduce((a, b) => a + b, 0), one = (n: number): number => Math.round(n * 10) / 10;
  bad.sort((a, b) => a.t - b.t);
  return {
    id: log.day.id, planes: log.day.flights.length, violations: bad, landings: of('threshold').length, takeOffs: of('rolls').length, unfinished: log.unfinished.length,
    averageWait: one(total / Math.max(1, waits.length)), longestWait: one(Math.max(0, ...waits)), goArounds, missedSlots, lowestFuel: fuels.length ? one(Math.min(...fuels)) : null,
    emergencies: alarms.length, slowestEmergency: alarms.length ? one(Math.max(...alarms) / 60) : null, lateEmergencies: late, jumps,
    points: Math.round(total + 10 * goArounds + 15 * missedSlots + 20 * late + 10 * jumps + 60 * log.unfinished.length), end: log.end,
  };
};

const clock = (t: number): string => `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}:${String(t % 60).padStart(2, '0')}`;

export const referee = async (worldFolder: string, towerFile: string, days: unknown[]): Promise<Verdict[]> => {
  const { run } = await import(pathToFileURL(resolve(worldFolder, 'world.ts')).href) as { run(day: unknown, tower: unknown): Log };
  const make = (await import(pathToFileURL(resolve(towerFile)).href) as { default(): unknown }).default;
  return days.map(day => judge(run(structuredClone(day), make())));
};

if (import.meta.main) {
  const args = process.argv.slice(2).filter(a => !a.startsWith('--')), why = process.argv.includes('--why');
  const [world, tower, from = join(import.meta.dirname, 'days.json')] = args;
  if (!world || !tower) { console.error('node referee.ts <world folder> <tower file> [days] [--why] [--json]'); process.exit(2); }
  const days: unknown[] = statSync(from).isDirectory() ? readdirSync(from).filter(f => f.endsWith('.json')).sort().map(f => JSON.parse(readFileSync(join(from, f), 'utf8')) as unknown) : JSON.parse(readFileSync(from, 'utf8')) as unknown[];
  const all = await referee(world, tower, days);
  if (process.argv.includes('--json')) { console.log(JSON.stringify(all, null, 1)); process.exit(0); }
  const line = (c: (string | number | null)[]): string => c.map((x, i) => i === 0 ? String(x).padEnd(24) : String(x ?? '-').padStart(9)).join('');
  console.log(line(['day', 'planes', 'broken', 'avg wait', 'longest', 'arounds', 'slots', 'low fuel', 'alarm', 'late', 'jumps', 'open', 'points']));
  for (const v of all) {
    console.log(line([v.id, v.planes, v.violations.length, v.averageWait, v.longestWait, v.goArounds, v.missedSlots, v.lowestFuel, v.slowestEmergency, v.lateEmergencies, v.jumps, v.unfinished, v.points]));
    if (why) for (const x of v.violations) console.log(`    ${clock(x.t)}  ${x.rule}  ${x.text}`);
  }
  const sum = (f: (v: Verdict) => number): number => Math.round(all.reduce((a, v) => a + f(v), 0) * 10) / 10;
  const planes = sum(v => v.planes);
  console.log(line(['total', planes, sum(v => v.violations.length), Math.round(sum(v => v.averageWait * v.planes) / planes * 10) / 10, Math.max(...all.map(v => v.longestWait)), sum(v => v.goArounds), sum(v => v.missedSlots), Math.min(...all.map(v => v.lowestFuel ?? 99)), Math.max(...all.map(v => v.slowestEmergency ?? 0)), sum(v => v.lateEmergencies), sum(v => v.jumps), sum(v => v.unfinished), sum(v => v.points)]));
}
