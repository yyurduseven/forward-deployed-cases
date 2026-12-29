// Made-up days, from a number. Everything that the rules allow happens in them, and more often than on any real day.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Floor, letterAt, readMap, runDay, shelvesOf, tablesOf } from '../floor/floor.ts';
import type { Blockage, Breakdown, Cell, Day, DayRecord, FloorMap, MakeSteering, RobotStart } from '../floor/types.ts';

const dir = join(import.meta.dirname, '..', 'floor');
export const MAPS = ['potting-shed', 'seed-room', 'long-hall', 'two-doors', 'main-floor'] as const;
const loaded = new Map<string, FloorMap>();
export const mapOf = (name: string): FloorMap => loaded.get(name) ?? loaded.set(name, readMap(name, readFileSync(join(dir, 'maps', `${name}.txt`), 'utf8'))).get(name)!;
export const dayOf = (name: string): Day => JSON.parse(readFileSync(join(dir, 'days', `${name}.json`), 'utf8')) as Day;

export function dice(seed: number): { (): number; int: (a: number, b: number) => number; pick: <T>(of: readonly T[]) => T; yes: (percent: number) => boolean } {
  let a = (seed * 2654435761) >>> 0; const next = (): number => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return Object.assign(next, { int: (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1)), pick: <T>(of: readonly T[]): T => of[Math.floor(next() * of.length)]!, yes: (percent: number) => next() * 100 < percent });
}
const MOST: Record<string, [robots: number, trip: number]> = { 'potting-shed': [2, 40], 'seed-room': [4, 60], 'long-hall': [6, 100], 'two-doors': [8, 110], 'main-floor': [12, 130] };

export type Wild = { /** How much trouble, from 0 to 3. */ trouble?: number; robots?: number; map?: string; busy?: number };
export function made(seed: number, { trouble = 1, robots, map: which, busy }: Wild = {}): Day {
  const d = dice(seed), name = which ?? MAPS[seed % MAPS.length]!, map = mapOf(name), [most, trip] = MOST[name]!, n = robots ?? d.int(Math.max(1, Math.ceil(most / 2)), most), steps = d.int(5, 12) * 100, w = map.width;
  const cells = (letters: string): Cell[] => Array.from({ length: w * map.height }, (_, i): Cell => [i % w, Math.floor(i / w)]).filter(([x, y]) => letters.includes(letterAt(map, x, y))), chargers = cells('C'), aisles = cells('.'), under = cells('Ss'), taken = new Set<string>();
  const place = (): Cell => { for (;;) { const c = d.yes(60) && chargers.some(c => !taken.has(c.join())) ? d.pick(chargers) : d.yes(50) ? d.pick(aisles) : d.pick(under); if (!taken.has(c.join())) { taken.add(c.join()); return c; } } };
  const list: RobotStart[] = Array.from({ length: n }, (_, i) => { const [x, y] = place(); return { id: `R${i + 1}`, x, y, facing: d.pick(['N', 'E', 'S', 'W'] as const), battery: d.yes(70) ? d.int(300, 500) : d.int(60, 300) }; });
  const shelves = shelvesOf(map), tables = tablesOf(map), hot = Array.from({ length: Math.max(1, Math.round(shelves.length / 14)) }, () => d.pick(shelves)), load = busy ?? d.pick([0.4, 0.7, 1, 1.4]);
  const orders = Array.from({ length: Math.max(2, Math.round((load * n * steps) / trip)) }, (_, i) => { const at = d.yes(15) ? 1 : d.int(1, Math.round(steps * 0.8)); return { id: `O${i + 1}`, shelf: (d.yes(35) ? d.pick(hot) : d.pick(shelves)).id, table: d.pick(tables).id, at, due: at + Math.round(trip * (0.8 + 2.6 * d())) }; });
  const blockages: Blockage[] = Array.from({ length: trouble === 0 ? 0 : d.int(0, 3 * trouble) }, (): Blockage => {
    const what = d.yes(55) ? 'box' as const : 'closed' as const, [x, y] = d.pick(aisles), along = d.yes(70), size = what === 'box' ? d.int(1, 2) : d.int(2, 8), area = Array.from({ length: size }, (_, k): Cell => (along ? [x + k, y] : [x, y + k])).filter(([a, b]) => letterAt(map, a, b) !== '#');
    return { what, why: what === 'box' ? d.pick(['a box', 'a ladder', 'two crates', 'a stool']) : d.pick(['sweeping', 'wet floor', 'a spilled bag']), cells: area, begins: { step: d.int(20, steps - 100), ...(d.yes(25) ? { entered: d.pick(aisles), ...(d.yes(50) ? { carrying: true } : {}) } : {}) }, ...(d.yes(75) || what === 'closed' ? { lasts: d.int(60, 300) } : {}), ...(d.yes(60) ? { told: d.int(3, 90) } : {}), ...(d.yes(50) ? { toldFree: true } : {}) };
  });
  const breakdowns: Breakdown[] = Array.from({ length: trouble === 0 ? 0 : d.int(0, trouble + (n > 6 ? 1 : 0)) }, (): Breakdown => (d.yes(40) ? { begins: { step: d.int(20, steps - 100), entered: d.pick(aisles), ...(d.yes(60) ? { carrying: true } : {}) }, help: d.yes(60) ? 'restart' : 'take-away' } : { robot: d.pick(list).id, begins: { step: d.int(20, steps - 100) }, help: d.yes(60) ? 'restart' : 'take-away' }));
  return { id: `made-${seed}`, title: `number ${seed}`, map: name, steps, seed, radio: { lost: d.pick([0, 3, 5, 10, 20]), late: d.pick([[0, 0], [20, 10], [40, 25]] as const) }, robots: list, orders: orders.sort((a, b) => a.at - b.at), blockages, breakdowns };
}
export const run = (day: Day, make: MakeSteering): DayRecord => runDay(mapOf(day.map), day, make);
export { Floor };
