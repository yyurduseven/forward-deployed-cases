// Runs one day and prints what happened.   node world/run.ts <day> [tower file] [--record file.json]
// <day> is a name in days/ (day-1), or a JSON file. Without a tower file, first-come.ts runs it.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { bestCase } from './airport.ts';
import type { Day, LogEvent, MakeTower } from './types.ts';
import { run } from './world.ts';

const args = process.argv.slice(2), at = args.indexOf('--record'), recordTo = at >= 0 ? args.splice(at, 2)[1] : undefined, [name, towerFile] = args;
if (!name) { console.error('node world/run.ts <day> [tower file] [--record file.json]'); process.exit(2); }
const file = existsSync(name) ? name : join(import.meta.dirname, 'days', `${name}.json`);
if (!existsSync(file)) { console.error(`no such day: ${name}`); process.exit(2); }
const day = JSON.parse(readFileSync(file, 'utf8')) as Day;
const { default: make } = await import(pathToFileURL(resolve(towerFile ?? join(import.meta.dirname, 'first-come.ts'))).href) as { default: MakeTower };

const from = performance.now(), log = run(day, make()), took = performance.now() - from;
if (recordTo) writeFileSync(recordTo, JSON.stringify(log));

const count = (...kinds: LogEvent['kind'][]): number => log.events.filter(e => kinds.includes(e.kind)).length;
const clock = (t: number): string => { const [h = 0, m = 0] = day.startsAt.split(':').map(Number), s = h * 3600 + m * 60 + t; return [s / 3600 % 24, s / 60 % 60, s % 60].map(x => String(Math.floor(x)).padStart(2, '0')).join(':'); };
const waits = day.flights.map(f => {
  const done = log.events.filter(e => (e.kind === 'threshold' || e.kind === 'rolls') && e.flight === f.id).at(-1);
  return { id: f.id, minutes: Math.max(0, (done?.t ?? log.end) - f.at - bestCase(f.size, f.hold ?? null)) / 60 };
}).sort((a, b) => b.minutes - a.minutes);
const fuels = log.events.flatMap(e => e.kind === 'threshold' ? [{ id: e.flight, minutes: e.fuel }] : []).sort((a, b) => a.minutes - b.minutes);
const row = (what: string, value: string | number): void => console.log(`${what.padEnd(24)}${value}`);

console.log(`${day.title} (${day.id}), ${day.flights.length} planes, ${clock(0)} to ${clock(log.end)}`);
row('landings', count('threshold'));
row('take-offs', count('rolls'));
row('go-arounds', count('broke-off', 'around'));
row('average wait', `${(waits.reduce((a, w) => a + w.minutes, 0) / Math.max(1, waits.length)).toFixed(1)} min`);
row('longest wait', waits[0] ? `${waits[0].minutes.toFixed(1)} min (${waits[0].id})` : '-');
row('missed slots', `${count('slot-missed')} of ${day.flights.filter(f => f.slot).length}`);
row('lowest fuel at landing', fuels[0] ? `${fuels[0].minutes.toFixed(1)} min (${fuels[0].id})` : '-');
if (count('ran-dry')) row('ran out of fuel', count('ran-dry'));
if (log.unfinished.length) row('still open at the end', log.unfinished.join(', '));
row('computed in', `${Math.round(took)} ms`);
console.log('Whether a rule was broken is not checked here. The record has all it takes: see README.md.');
