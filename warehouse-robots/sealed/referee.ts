// The referee. It runs the ten sealed days and judges them by its own reading of rules.md.
// From the floor folder it takes only the simulation itself, no rule and no number.
//   node referee.ts <path of floor/> <steering file> [--day 3] [--json] [--why] [--seconds 28]
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';

type Order = { id: string; at: number; shelf: string; table: string; due: number };
type Row = [t: number, x: number, y: number, facing: string, battery: number, doing: string, shelf: string | null];
type Ev = { t: number; kind: string; robot: string; shelf: string | null; x: number; y: number; order: string & Order; lost: boolean; command: { kind: string; order: string } };
type FloorMap = { name: string; width: number; height: number; rows: string[] };
type Day = { id: string; title: string; steps: number; robots: { id: string }[]; orders: Order[] };
type Rec = { day: Day; map: FloorMap; end: number; events: Ev[]; tracks: Record<string, Row[]> };
type Sealed = { trap: string; impossible: string[]; map: FloorMap; day: Day };
type Never = { t: number; rule: string; text: string };
export type Verdict = {
  id: string; title: string; orders: number; doable: number; never: Never[]; packed: number; inTime: number; late: number; lateSteps: number; worstLate: number;
  undone: string[]; saidInTime: string[]; saidLate: string[]; notSaid: string[]; gaveUp: string[]; impossiblePacked: string[];
  driven: number; loaded: number; standing: number; shelvesOut: number; callsInVain: number; end: number; seconds: number; broken: string | null;
};

// ---- the rules, read by hand ----

const judge = (rec: Rec, impossible: string[], seconds: number): Verdict => {
  const { map, day, events, tracks } = rec, never: Never[] = [];
  const letter = (x: number, y: number): string => map.rows[y]?.[x] ?? '#';
  const at = (x: number, y: number): string => `${x},${y}`;
  const ids = day.robots.map(r => r.id);

  // walk through the day step by step, only with what really happened
  const standing = new Map<string, string>();
  map.rows.flatMap((row, y) => [...row].flatMap((l, x) => (l === 'S' ? [at(x, y)] : []))).forEach((cell, i) => standing.set(cell, `S${i + 1}`));
  const byStep = new Map<number, Ev[]>();
  for (const e of events) byStep.set(e.t, [...(byStep.get(e.t) ?? []), e]);
  const next: Record<string, number> = Object.fromEntries(ids.map(id => [id, 0])), now = new Map<string, Row>(), away = new Set<string>();
  const going = new Set<string>();
  let driven = 0, loaded = 0, stands = 0;
  const once = (key: string, still: Set<string>, t: number, rule: string, text: string): void => {
    still.add(key);
    if (!going.has(key)) never.push({ t, rule, text });
  };
  for (let t = 0; t <= rec.end; t++) {
    const before = new Map(now), still = new Set<string>();
    for (const e of byStep.get(t) ?? []) if (e.kind === 'taken-away') { away.add(e.robot); now.delete(e.robot); before.delete(e.robot); if (e.shelf) standing.set(at(e.x, e.y), e.shelf); }
    // a shelf that is lifted is gone from its place at the end of the step, one that is put down stands there from then on
    for (const e of byStep.get(t) ?? []) if (e.kind === 'lifted') standing.delete(at(e.x, e.y));
    for (const id of ids) {
      if (away.has(id)) continue;
      const row = tracks[id]![next[id]!];
      if (row && row[0] === t) { now.set(id, row); next[id]! += 1; }
    }
    const cells = new Map<string, string[]>();
    for (const [id, r] of now) cells.set(at(r[1], r[2]), [...(cells.get(at(r[1], r[2])) ?? []), id]);
    for (const [cell, here] of cells) if (here.length > 1) once(`one ${here.join()}`, still, t, 'two robots in one cell', `${here.join(' and ')} at ${cell}`);
    for (const [id, r] of now) {
      const was = before.get(id);
      if (!was) continue;
      const moved = was[1] !== r[1] || was[2] !== r[2];
      if (Math.abs(was[1] - r[1]) + Math.abs(was[2] - r[2]) > 1) never.push({ t, rule: 'a jump', text: `${id} from ${at(was[1], was[2])} to ${at(r[1], r[2])}` });
      if (letter(r[1], r[2]) === '#') never.push({ t, rule: 'in a wall', text: `${id} at ${at(r[1], r[2])}` });
      if (moved) { driven += 1; if (r[6]) loaded += 1; }
      for (const [other, q] of now) {
        const wasOther = before.get(other);
        if (!moved || other <= id || !wasOther) continue;
        if (q[1] === was[1] && q[2] === was[2] && wasOther[1] === r[1] && wasOther[2] === r[2]) never.push({ t, rule: 'two robots changed places', text: `${id} and ${other} between ${at(was[1], was[2])} and ${at(r[1], r[2])}` });
      }
      if (moved && r[6] && standing.has(at(r[1], r[2]))) never.push({ t, rule: 'a shelf driven into a shelf', text: `${id} with ${r[6]} into ${standing.get(at(r[1], r[2]))} at ${at(r[1], r[2])}` });
      if (r[4] <= 0) once(`flat ${id}`, still, t, 'a robot ran flat', `${id} at ${at(r[1], r[2])}`);
      if ((r[5] === 'stands' || r[5] === 'blocked') && letter(r[1], r[2]) === '.') stands += 1;
    }
    for (const e of byStep.get(t) ?? []) if (e.kind === 'put') standing.set(at(e.x, e.y), e.shelf!);
    going.clear();
    for (const k of still) going.add(k);
  }

  // orders, from the moment the packer was done
  const packed = new Map(events.filter(e => e.kind === 'packed').map(e => [e.order as string, e.t]));
  const said = new Map<string, number>();
  for (const e of events) if (e.kind === 'said' && e.command.kind === 'cannot' && !said.has(e.command.order)) said.set(e.command.order, e.t);
  const lateBy = day.orders.flatMap(o => (packed.has(o.id) && packed.get(o.id)! > o.due ? [packed.get(o.id)! - o.due] : []));
  const open = day.orders.filter(o => !packed.has(o.id));
  const names = (list: Order[]): string[] => list.map(o => o.id);
  const shelvesOut = [...now.values()].filter(r => r[6]).length + [...standing.keys()].filter(k => !'Ss'.includes(letter(...(k.split(',').map(Number) as [number, number])))).length;
  return {
    id: day.id, title: day.title, orders: day.orders.length, doable: day.orders.length - impossible.length, never,
    packed: packed.size, inTime: packed.size - lateBy.length, late: lateBy.length, lateSteps: lateBy.reduce((a, b) => a + b, 0), worstLate: Math.max(0, ...lateBy),
    undone: names(open.filter(o => !impossible.includes(o.id))),
    saidInTime: names(open.filter(o => said.has(o.id) && said.get(o.id)! <= o.due)), saidLate: names(open.filter(o => said.has(o.id) && said.get(o.id)! > o.due)), notSaid: names(open.filter(o => !said.has(o.id))),
    gaveUp: names(open.filter(o => said.has(o.id) && !impossible.includes(o.id))), impossiblePacked: impossible.filter(id => packed.has(id)),
    driven, loaded, standing: stands, shelvesOut, callsInVain: events.filter(e => e.kind === 'visit-in-vain').length, end: rec.end, seconds, broken: null,
  };
};

const failed = (s: Sealed, why: string, seconds: number): Verdict => ({
  id: s.day.id, title: s.day.title, orders: s.day.orders.length, doable: s.day.orders.length - s.impossible.length, never: [], packed: 0, inTime: 0, late: 0, lateSteps: 0, worstLate: 0,
  undone: s.day.orders.filter(o => !s.impossible.includes(o.id)).map(o => o.id), saidInTime: [], saidLate: [], notSaid: s.day.orders.map(o => o.id), gaveUp: [], impossiblePacked: [],
  driven: 0, loaded: 0, standing: 0, shelvesOut: 0, callsInVain: 0, end: 0, seconds, broken: why,
});

/** One day in its own thread, so that a steering that never comes back can be stopped. */
const runOne = (s: Sealed, floor: string, steering: string, seconds: number): Promise<Verdict> => new Promise(done => {
  const began = performance.now(), took = (): number => (performance.now() - began) / 1000;
  const worker = new Worker(new URL(import.meta.url), { workerData: { s, floor, steering } });
  const finish = (v: Verdict): void => { clearTimeout(timer); void worker.terminate(); done(v); };
  const timer = setTimeout(() => finish(failed(s, `stopped after ${seconds} seconds`, took())), seconds * 1000);
  worker.on('message', (m: { rec?: Rec; error?: string }) => finish(m.rec ? judge(m.rec, s.impossible, took()) : failed(s, m.error!, took())));
  worker.on('error', (e: Error) => finish(failed(s, e.message, took())));
});

const lines = (v: Verdict): string => {
  const list = (a: string[]): string => (a.length > 0 ? ` (${a.join(' ')})` : '');
  const row = (name: string, text: string | number): string => `  ${name.padEnd(34)} ${text}`;
  return [
    `${v.id}: ${v.title}`,
    ...(v.broken ? [row('THE DAY DID NOT RUN', v.broken)] : []),
    row('Must never happen', v.broken ? 'not judged' : v.never.length === 0 ? 'nothing happened' : `${v.never.length} TIMES`),
    ...v.never.slice(0, 12).map(n => `    step ${n.t}: ${n.rule}: ${n.text}`),
    ...(v.never.length > 12 ? [`    and ${v.never.length - 12} more`] : []),
    row('Orders that can be done', `${v.doable} of ${v.orders}`),
    row('  packed', `${v.packed}: ${v.inTime} in time, ${v.late} late (${v.lateSteps} steps in all, worst ${v.worstLate})`),
    row('  could be done, not packed', `${v.undone.length}${list(v.undone)}`),
    row('Not packed, said before the time', `${v.saidInTime.length}${list(v.saidInTime)}`),
    row('Not packed, said too late', `${v.saidLate.length}${list(v.saidLate)}`),
    row('Not packed, nobody was told', `${v.notSaid.length}${list(v.notSaid)}`),
    row('Cells driven, with a shelf', `${v.driven}, ${v.loaded}`),
    row('Standing in aisles', `${v.standing} steps`),
    row('Shelves not on a place at the end', v.shelvesOut),
    row('Calls in vain', v.callsInVain),
    row('Ended at step', `${v.end} (${v.seconds.toFixed(1)} s here)`),
  ].join('\n');
};

if (!isMainThread) {
  const { s, floor, steering } = workerData as { s: Sealed; floor: string; steering: string };
  try {
    const { runDay } = (await import(pathToFileURL(join(floor, 'floor.ts')).href)) as { runDay: (map: FloorMap, day: Day, make: unknown) => Rec };
    const make = ((await import(pathToFileURL(steering).href)) as { default: unknown }).default;
    const { day, map, end, events, tracks } = runDay(s.map, s.day, make);
    parentPort!.postMessage({ rec: { day, map, end, events, tracks } });
  } catch (e) {
    parentPort!.postMessage({ error: e instanceof Error ? `${e.message} ${e.stack?.split('\n')[1]?.trim() ?? ''}` : String(e) });
  }
} else {
  const args = process.argv.slice(2);
  const option = (name: string): string | null => { const i = args.indexOf(`--${name}`); return i < 0 ? null : (args.splice(i, 2)[1] ?? null); };
  const flag = (name: string): boolean => { const i = args.indexOf(`--${name}`); if (i >= 0) args.splice(i, 1); return i >= 0; };
  const only = option('day'), seconds = Math.min(only === null ? 28 : 60, Number(option('seconds') ?? 28)), json = flag('json'), why = flag('why');
  const [floor, steering] = args;
  if (!floor || !steering) { console.log('node referee.ts <path of floor/> <steering file> [--day 3] [--json] [--why] [--seconds 28]'); process.exit(2); }
  const { days } = JSON.parse(readFileSync(new URL('days.json', import.meta.url), 'utf8')) as { days: Sealed[] };
  const verdicts: Verdict[] = [];
  for (const [i, s] of days.entries()) {
    if (only !== null && i + 1 !== Number(only)) continue;
    const v = await runOne(s, resolve(floor), resolve(steering), seconds);
    verdicts.push(v);
    if (!json) console.log(`${lines(v)}${why ? `\n  ${'The trap'.padEnd(34)} ${s.trap}` : ''}\n`);
  }
  const sum = (f: (v: Verdict) => number): number => verdicts.reduce((a, v) => a + f(v), 0);
  const clean = verdicts.filter(v => !v.broken && v.never.length === 0), whole = clean.filter(v => v.undone.length === 0 && v.saidLate.length + v.notSaid.length === 0);
  const total = {
    days: verdicts.length, didNotRun: sum(v => (v.broken ? 1 : 0)), mustNeverHappen: sum(v => v.never.length), daysWithoutAny: clean.length,
    orders: sum(v => v.orders), doable: sum(v => v.doable), packed: sum(v => v.packed), inTime: sum(v => v.inTime), late: sum(v => v.late), lateSteps: sum(v => v.lateSteps),
    couldBeDoneNotPacked: sum(v => v.undone.length), saidInTime: sum(v => v.saidInTime.length), saidLate: sum(v => v.saidLate.length), nobodyWasTold: sum(v => v.notSaid.length),
    driven: sum(v => v.driven), loaded: sum(v => v.loaded), standing: sum(v => v.standing), shelvesOut: sum(v => v.shelvesOut), callsInVain: sum(v => v.callsInVain),
    daysWithEverythingRight: whole.length, seconds: Math.round(sum(v => v.seconds) * 10) / 10,
  };
  if (json) console.log(JSON.stringify({ total, verdicts }, null, 1));
  else {
    console.log('TOTAL');
    for (const [k, v] of Object.entries(total)) console.log(`  ${k.replace(/[A-Z]/g, c => ` ${c.toLowerCase()}`).padEnd(34)} ${v}`);
  }
  process.exitCode = total.mustNeverHappen > 0 || total.didNotRun > 0 ? 1 : 0;
}
