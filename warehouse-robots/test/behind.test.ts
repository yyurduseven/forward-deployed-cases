// Shelves behind shelves. The sealed exam had two halls with them, and we had never thought of it: "nobody can bring this shelf" is not the end.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readMap, runDay } from '../floor/floor.ts';
import type { Cell, Day, DayRecord, FloorMap } from '../floor/types.ts';
import { judge } from '../src/judge.ts';
import make, { Steering } from '../src/steering.ts';
import { Ways } from '../src/ways.ts';
import { dice, mapOf } from './made.ts';

const hall = (name: string, ...rows: string[]): FloorMap => readMap(name, rows.join('\n'));
const day = (map: FloorMap, robots: Day['robots'], orders: Day['orders'], more: Partial<Day> = {}): Day => ({ id: 'behind', title: '', map: map.name, steps: 600, seed: 5, radio: { lost: 0, late: [0, 0] }, robots, orders, blockages: [], breakdowns: [], ...more });
const watch = (map: FloorMap, d: Day, look: (now: number, s: Steering) => void): DayRecord => runDay(map, d, start => { const s = new Steering(start); return (now, reports) => { const out = s.step(now, reports); look(now, s); return out; }; });
const carried = (r: DayRecord): string[] => r.events.flatMap(e => (e.kind === 'lifted' ? [e.shelf] : []));

// S1 to S4, S5 to S8, S9 to S12: S6 and S7 have other shelves on all sides
const three = hall('three', '##########', '#C......C#', '#..SSSS..#', '#..SSSS..#', '#..SSSS..#', '#......ss#', '#........#', '####P#####');
test('the shelf in the middle: one in front of it is carried aside, and then it comes', () => {
  const r = runDay(three, day(three, [{ id: 'R1', x: 1, y: 6, facing: 'N', battery: 500 }], [{ id: 'O1', shelf: 'S6', table: 'P1', at: 1, due: 300 }]), make), v = judge(r); assert.deepEqual([v.broken, v.inTime, v.said, v.shelvesOut], [[], 1, 0, 0]); assert.deepEqual([carried(r).length, carried(r)[1]], [2, 'S6'], `${carried(r)}: one, and not more`);
});
test('the way out goes past as few shelves as possible, and not through a wall', () => {
  const w = new Ways(three), at = (x: number, y: number): number => y * three.width + x, full = new Set([2, 3, 4].flatMap(y => [3, 4, 5, 6].map(x => at(x, y)))), dig = (x: number, y: number): string | null => { const d = w.dig(at(x, y), [at(4, 7)], c => full.has(c)); return d && d.places.map(c => `${c % three.width},${Math.floor(c / three.width)}`).join(' '); };
  assert.equal(dig(3, 3), '', 'this one stands on the aisle'); assert.equal(dig(4, 3)!.split(' ').length, 1); full.delete(at(4, 2)); assert.equal(dig(4, 3), '4,2', 'where one is missing already'); full.add(at(4, 2)); full.delete(at(3, 3)); assert.equal(dig(4, 3), '3,3', 'and there, too, although it is the last side to be looked at');
  const walls = hall('walls', '#######', '#P....#', '#######', '#SSS..#', '#######'), v = new Ways(walls); assert.equal(v.dig(3 * 7 + 1, [1 * 7 + 1], () => true), null, 'the other half of a hall');
});
test('a hall without rows behind rows does not know any of this', () => { for (const name of ['potting-shed', 'seed-room', 'long-hall', 'two-doors', 'main-floor']) { const map = mapOf(name), y = map.rows.findIndex(r => r.includes('.')); let kept = 0; watch(map, day(map, [{ id: 'R1', x: map.rows[y]!.indexOf('.'), y, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 500 }]), (_, s) => { kept += s.work.kept.size; }); assert.equal(kept, 0, name); } });

/** Halls with rows three to five deep, never the same twice, and only a few empty places. `two`: never more than two of them, somewhere. */
export function deep(seed: number, two = false): FloorMap {
  const d = dice(seed * 7 + 3), wide = d.int(3, 6), blocks = d.int(1, 3), depth = d.int(3, 5), w = 4 + blocks * wide + (blocks - 1) * 2 + 2, block = (x: number): boolean => { const k = x - 3; return k >= 0 && k % (wide + 2) < wide && Math.floor(k / (wide + 2)) < blocks; };
  const line = (f: (x: number) => string): string => Array.from({ length: w }, (_, x) => (x === 0 || x === w - 1 ? '#' : f(x))).join(''), rows = [line(() => '#'), line(x => (x === 1 || x === w - 2 ? 'C' : '.')), line(() => '.'), ...Array.from({ length: depth }, (_, y) => line(x => (block(x) ? (d.yes(12) || (y === 0 && x < 5) ? 's' : 'S') : '.'))), line(() => '.'), line(() => '.'), line(x => (x === 3 || x === w - 4 ? 'P' : '#'))];
  if (two) { const all = rows.join('\n').toUpperCase(), at = [...all].flatMap((l, i) => (l === 'S' ? [i] : [])), a = d.pick(at), b = d.pick(at.filter(i => i !== a)); return readMap(`two-${seed}`, [...all].map((l, i) => (i === a || i === b ? 's' : l)).join('')); }
  return hall(`deep-${seed}`, ...rows);
}
export function deepDay(seed: number, map: FloorMap): Day {
  const d = dice(seed), w = map.width, letters = map.rows.join(''), free = Array.from({ length: letters.length }, (_, i): Cell => [i % w, Math.floor(i / w)]).filter(([x, y]) => map.rows[y]![x] === '.'), n = d.int(1, Math.min(5, Math.floor(free.length / 14))), cells = free.map(c => [d(), c] as const).sort((a, b) => a[0] - b[0]), count = (l: string): number => letters.split(l).length - 1;
  return day(map, Array.from({ length: n }, (_, i) => ({ id: `R${i + 1}`, x: cells[i]![1][0], y: cells[i]![1][1], facing: 'N' as const, battery: d.int(250, 500) })), Array.from({ length: n * 7 }, (_, i) => { const at = d.int(1, 500); return { id: `O${i + 1}`, shelf: `S${d.int(1, count('S'))}`, table: `P${d.int(1, count('P'))}`, at, due: at + d.int(200, 420) }; }).sort((a, b) => a.at - b.at), { steps: 1000, seed, radio: { lost: d.pick([0, 5, 12]), late: d.pick([[0, 0], [20, 10]] as const) } });
}
test('sixty halls with rows three to five deep: nobody crashes, nearly everything is in time, and nobody is shut in', () => {
  let orders = 0, inTime = 0, stuck = 0; for (let s = 1; s <= 60; s++) { const map = deep(s), v = judge(runDay(map, deepDay(s, map), make)); assert.deepEqual([v.broken, v.never], [[], []], `hall ${s}`); orders += v.orders; inTime += v.inTime; if ((v.longest?.steps ?? 0) > 150) stuck++; } assert.ok(inTime / orders > 0.965, `${inTime} of ${orders}`); assert.ok(stuck <= 1, `${stuck} halls with somebody shut in`);
});
test('ten halls with only two empty places: one of them is always left for whoever has a shelf on the back, and nobody lifts what cannot get out', () => {
  let inTime = 0; for (const s of [14, 22, 25, 33, 82, 94, 115, 389, 498, 587]) { const map = deep(s, true); assert.equal(map.rows.join('').split('s').length - 1, 2); const v = judge(runDay(map, deepDay(s, map), make)); assert.deepEqual([v.broken, v.never], [[], []]); assert.ok((v.longest?.steps ?? 0) < 100, `hall ${s}: ${v.longest?.robot} stands for ${v.longest?.steps} steps`); inTime += v.inTime; } assert.ok(inTime >= 222, `${inTime} in time`);
});
test('fourteen halls of 1,500 in which somebody was shut in with a shelf on the back: by its own last shelf, by somebody else, or because all places near by were full', () => { for (const s of [58, 156, 880, 412, 733, 945, 84, 650, 839, 14, 42, 444, 664, 722]) { const map = deep(s), v = judge(runDay(map, deepDay(s, map), make)); assert.deepEqual([v.broken, v.never], [[], []]); assert.ok((v.longest?.steps ?? 0) < 100, `hall ${s}: ${v.longest?.robot} stands for ${v.longest?.steps} steps`); } });
test('nobody sets out for the one behind before the one in front is on somebody\'s back', () => {
  let early = 0, lifted = 0; const r = watch(three, day(three, [{ id: 'R1', x: 1, y: 6, facing: 'N', battery: 500 }, { id: 'R2', x: 8, y: 6, facing: 'N', battery: 500 }], [{ id: 'O1', shelf: 'S6', table: 'P1', at: 1, due: 300 }]), (_, s) => { if (s.sight.turtles.some(t => t.shelf !== null)) lifted = 1; if (!lifted && [...s.work.trips.values()].some(t => t.shelf === 'S6')) early++; }); assert.equal(early, 0); assert.equal(judge(r).inTime, 1);
});
test('nobody lifts a shelf that cannot get out, and no place in front of a wanted one is filled', () => {
  for (const s of [3, 8, 14, 21, 33]) { const map = deep(s); let lifts = 0; const r = watch(map, deepDay(s, map), (now, st) => { for (const t of st.work.trips.values()) if (t.place !== null) assert.ok(!st.work.kept.has(t.place) || st.sight.turtles.some(x => x.list.some(i => i.what === 'put')), `hall ${s}, step ${now}: ${t.shelf} is on its way to a place that has to stay free`); }); for (const e of r.events) if (e.kind === 'lifted') lifts++; assert.ok(lifts > 5); }
});

test('one robot waits for a shelf in a closed room, and its table is not taken because of that: the other orders for it are in time', () => {
  // S1 to S4 stand in the room on the left
  const two = hall('two', '############', '#SS..#....C#', '#SS..#.SS..#', '#....#.SS.C#', '##.###.....#', '#..........#', '#..........P', '############'), d = day(two, [{ id: 'R1', x: 1, y: 6, facing: 'N', battery: 500 }, { id: 'R2', x: 9, y: 5, facing: 'N', battery: 500 }], [{ id: 'O1', shelf: 'S2', table: 'P1', at: 1, due: 560 }, { id: 'O2', shelf: 'S5', table: 'P1', at: 60, due: 180 }, { id: 'O3', shelf: 'S7', table: 'P1', at: 120, due: 240 }], { blockages: [{ what: 'closed', why: 'sweeping', cells: [[2, 4]], begins: { step: 3 }, lasts: 90, told: 0 }] });
  let away = 0; const r = watch(two, d, (now, s) => { if (now === 30) away = [...s.work.trips.values()].filter(t => t.shelf === 'S2').length; }), v = judge(r); assert.equal(away, 0, 'nobody stands before the closed door for the rest of the day'); assert.deepEqual([v.broken, v.inTime, v.saidForNothing], [[], 3, 0]);
});
