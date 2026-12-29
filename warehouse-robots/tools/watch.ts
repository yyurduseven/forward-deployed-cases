// Stops a day at a step and shows the floor, with the sentence of each robot:   node tools/watch.ts day-2 300 [more steps], or made-43-1 for number 43 with trouble 1
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Floor, readMap } from '../floor/floor.ts';
import type { Command, Day } from '../floor/types.ts';
import { Steering } from '../src/steering.ts';
import { made } from '../test/made.ts';

const floorDir = join(import.meta.dirname, '..', 'floor'), [name = 'day-1', ...steps] = process.argv.slice(2), [, seed, trouble] = /^made-(\d+)-(\d)$/.exec(name) ?? [], day = seed ? made(Number(seed), { trouble: Number(trouble) }) : (JSON.parse(readFileSync(name.endsWith('.json') ? name : join(floorDir, 'days', `${name}.json`), 'utf8')) as Day);
const map = readMap(day.map, readFileSync(join(floorDir, 'maps', `${day.map}.txt`), 'utf8')), floor = new Floor(map, day), s = new Steering(floor.start), stops = new Set(steps.map(Number)); let commands: readonly Command[] = [];
while (!floor.over) {
  const reports = floor.step(commands); commands = s.step(floor.now, reports); if (!stops.has(floor.now)) continue;
  const rows = map.rows.map(r => [...r].map(l => (l === 'S' ? 's' : l))), w = map.width, set = (c: number, l: string): void => { rows[Math.floor(c / w)]![c % w] = l; };
  for (const c of s.sight.standing.keys()) set(c, 'S'); for (const c of s.sight.closed.keys()) set(c, 'x'); s.sight.turtles.forEach((t, i) => { if (t.state !== 'gone') set(t.cell, String.fromCharCode((t.shelf ? 65 : 97) + i)); });
  console.log(`\nstep ${floor.now}\n${rows.map((r, y) => `${String(y).padStart(2)} ${r.join('')}`).join('\n')}`);
  s.sight.turtles.forEach((t, i) => console.log(`${String.fromCharCode(97 + i)} ${t.id.padEnd(4)} ${String(t.battery).padStart(3)}  list ${t.list.length}  ${(t.shelf ?? '').padEnd(5)}${s.says.get(t.id)}`));
  console.log(`open ${[...s.sight.orders.values()].map(o => `${o.id}:${o.shelf}>${o.table}<${o.due}~${s.work.expected.get(o.id) ?? '-'}`).join(' ')}`);
}
