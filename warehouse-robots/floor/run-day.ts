// Runs one day and prints what happened.
//   node floor/run-day.ts <day> [steering file] [--record file] [--picture step] [--seconds limit]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { Worker } from 'node:worker_threads';
import { NUMBERS, readMap, runDay } from './floor.ts';
import type { Day, DayRecord, FloorEvent, MakeSteering, TrackRow } from './types.ts';

const here = import.meta.dirname;

const readDay = (name: string): Day => JSON.parse(readFileSync(existsSync(name) ? name : join(here, 'days', `${name}.json`), 'utf8')) as Day;

/** The floor at the end of one step. Robots are a to z, with a shelf on their back A to Z, * is a crash, x is blocked. */
const picture = (record: DayRecord, step: number): string => {
  const rows = record.map.rows.map(row => [...row].map(letter => (letter === 'S' ? 's' : letter)));
  const shelves = new Map<string, string>();
  for (const [y, row] of record.map.rows.entries()) for (const [x, letter] of [...row].entries()) if (letter === 'S') shelves.set(`${x},${y}`, 'S');
  const away = new Set<string>(), set = (x: number, y: number, letter: string): void => { rows[y]![x] = letter; };
  const blocked = new Set<string>();
  for (const e of record.events) {
    if (e.t > step) break;
    if (e.kind === 'lifted') shelves.delete(`${e.x},${e.y}`);
    if (e.kind === 'put') shelves.set(`${e.x},${e.y}`, 'S');
    if (e.kind === 'taken-away') {
      away.add(e.robot);
      if (e.shelf) shelves.set(`${e.x},${e.y}`, 'S');
    }
    if (e.kind === 'cell-blocked') blocked.add(`${e.x},${e.y}`);
    if (e.kind === 'cell-free') blocked.delete(`${e.x},${e.y}`);
  }
  const spot = (letter: string) => (cell: string): void => { const [x, y] = cell.split(',').map(Number); set(x!, y!, letter); };
  [...shelves.keys()].forEach(spot('S'));
  [...blocked].forEach(spot('x'));
  const seen = new Set<string>();
  record.day.robots.forEach((robot, i) => {
    if (away.has(robot.id)) return;
    const row = record.tracks[robot.id]!.findLast((r: TrackRow) => r[0] <= step)!, cell = `${row[1]},${row[2]}`;
    const letter = String.fromCharCode(97 + i);
    set(row[1], row[2], seen.has(cell) ? '*' : row[6] ? letter.toUpperCase() : letter);
    seen.add(cell);
  });
  const ruler = `   ${rows[0]!.map((_, x) => (x % 10 === 0 ? String(x / 10) : x % 5 === 0 ? '.' : ' ')).join('')}`;
  return [ruler, ...rows.map((row, y) => `${String(y).padStart(2)} ${row.join('')}`)].join('\n');
};

const summary = (record: DayRecord, seconds: number): string => {
  const of = <K extends FloorEvent['kind']>(kind: K) => record.events.filter((e): e is FloorEvent & { kind: K } => e.kind === kind);
  const packed = of('packed'), late = packed.filter(p => p.late > 0), said = of('said');
  const done = new Set(packed.map(p => p.order)), given = new Set(said.flatMap(s => (s.command.kind === 'cannot' ? [s.command.order] : [])));
  const open = record.day.orders.filter(o => !done.has(o.id));
  let empty = 0, loaded = 0, standing = 0;
  for (const rows of Object.values(record.tracks)) {
    rows.forEach((row, i) => {
      const [t, x, y, , , doing, shelf] = row, before = rows[i - 1];
      if (before && (before[1] !== x || before[2] !== y)) shelf ? (loaded += 1) : (empty += 1);
      const lasts = (rows[i + 1]?.[0] ?? record.end + 1) - t;
      if ((doing === 'stands' || doing === 'blocked') && record.map.rows[y]![x] === '.') standing += lasts;
    });
  }
  const crashes = of('crash'), flat = of('flat');
  const never = [
    ...crashes.map(c => `  step ${c.t}: crash (${c.how}) at ${c.x},${c.y}: ${c.robots.join(' and ')}`),
    ...flat.map(f => `  step ${f.t}: ${f.robot} ran flat at ${f.x},${f.y}`),
  ];
  const minutes = Math.round((record.end * NUMBERS.second) / 60);
  return [
    `${record.day.id}: ${record.day.title}. ${record.day.robots.length} robots on ${record.map.name}, ${record.day.orders.length} orders.`,
    `Ended at step ${record.end} of ${record.day.steps} (${minutes} minutes on the floor, ${seconds.toFixed(1)} seconds here).`,
    '',
    `Must never happen: ${never.length === 0 ? 'nothing happened' : never.length}`,
    ...never,
    '',
    `Orders packed      ${packed.length} of ${record.day.orders.length}, ${packed.length - late.length} in time, ${late.length} late (${late.reduce((sum, p) => sum + p.late, 0)} steps in all)`,
    `Orders not packed  ${open.length}${open.length > 0 ? `, ${open.filter(o => given.has(o.id)).length} of them said out loud: ${open.map(o => o.id).join(' ')}` : ''}`,
    `Cells driven       ${empty + loaded}, ${loaded} with a shelf`,
    `Standing in aisles ${standing} steps, all robots together`,
    `Broke down         ${of('broke').length}, restarted ${of('restarted').length}, taken away ${of('taken-away').length}`,
    `Calls              ${said.filter(s => s.command.kind === 'call').length}, in vain ${of('visit-in-vain').length}`,
    `Commands           ${said.filter(s => 'n' in s.command).length}, lost ${said.filter(s => s.lost).length}, refused ${of('refused').length}`,
  ].join('\n');
};

/** The value behind --name, taken out of the arguments. */
const option = (args: string[], name: string): string | null => {
  const at = args.indexOf(`--${name}`);
  return at < 0 ? null : (args.splice(at, 2)[1] ?? null);
};

const args = process.argv.slice(2);
const recordTo = option(args, 'record'), pictureAt = option(args, 'picture'), limit = Number(option(args, 'seconds') ?? 120);
const [name, steering = join(here, 'one-at-a-time.ts')] = args;
if (!name) {
  console.log('node floor/run-day.ts <day> [steering file] [--record file] [--picture step] [--seconds limit]');
  process.exit(2);
}
// a steering that never comes back is stopped from outside
new Worker(`setTimeout(() => {
  require('node:fs').writeSync(2, 'Stopped: longer than ${limit} seconds.\\n');
  process.kill(process.pid, 'SIGKILL');
}, ${limit * 1000})`, { eval: true }).unref();

const day = readDay(name);
const make = ((await import(pathToFileURL(resolve(steering)).href)) as { default: MakeSteering }).default;
const began = performance.now();
const record = runDay(readMap(day.map, readFileSync(join(here, 'maps', `${day.map}.txt`), 'utf8')), day, make);
console.log(summary(record, (performance.now() - began) / 1000));
if (pictureAt !== null) console.log(`\nStep ${pictureAt}:\n${picture(record, Number(pictureAt))}`);
if (recordTo !== null) writeFileSync(recordTo, JSON.stringify(record));
