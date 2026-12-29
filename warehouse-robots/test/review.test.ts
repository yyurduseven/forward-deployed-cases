// What the reviewer found, one by one. Most of it was about standing still, and about saying things that are not so.
import assert from 'node:assert/strict';
import test from 'node:test';
import { readMap, runDay } from '../floor/floor.ts';
import type { Cell, Command, Day, DayRecord, FloorMap, Report } from '../floor/types.ts';
import { judge } from '../src/judge.ts';
import { Keeper } from '../src/keeper.ts';
import { Sight } from '../src/sight.ts';
import make, { Steering } from '../src/steering.ts';
import { Ways } from '../src/ways.ts';
import { dayOf, dice, made, mapOf, run } from './made.ts';

const room = (robots: Day['robots'], orders: Day['orders'], more: Partial<Day> = {}): Day => ({ id: 'review', title: '', map: 'seed-room', steps: 400, seed: 5, radio: { lost: 0, late: [0, 0] }, robots, orders, blockages: [], breakdowns: [], ...more });
/** One more order at the very end keeps the day open. */
const long = (day: Day): Day => ({ ...day, orders: [...day.orders, { id: 'END', shelf: 'S20', table: 'P2', at: day.steps - 1, due: day.steps }] });
const watch = (day: Day, look: (now: number, s: Steering, reports: readonly Report[]) => void, map: FloorMap = mapOf(day.map)): DayRecord => runDay(map, day, start => { const s = new Steering(start); return (now, reports) => { const out = s.step(now, reports); look(now, s, reports); return out; }; });
const at = (x: number, y: number): number => y * 16 + x;
const calls = (r: DayRecord): Command[] => r.events.flatMap(e => (e.kind === 'said' && e.command.kind === 'call' ? [e.command] : []));

// ---- 1. standing still

test('a lone shelf is a wall for the search, too, and not only for the table: also when the way around it is not longer', () => {
  const w = new Ways(mapOf('seed-room')); let ties = 0; for (let x = 3; x < 13; x++) for (const y of [8, 9]) {
    const lone = at(x, y); w.close([], [lone]); for (const [a, b] of [[at(1, 8), at(14, 9)], [at(14, 9), at(1, 8)], [at(1, 9), at(14, 8)], [at(2, 8), at(13, 8)]] as const) {
      const plan = w.plan([{ index: 0, cell: a, facing: 1, from: 0, legs: [{ goal: b, loaded: true, stay: 99 }], holds: [{ cell: a, a: 0, b: 0 }], stuck: false, urgent: 0 }], new Uint8Array(w.size))[0]!; assert.equal(plan.cells.includes(lone), false, `through the shelf in ${x},${y}`); assert.equal(plan.cells.at(-1), b); ties++;
    }
  } assert.equal(ties, 80);
});
test('one robot dies on each day, somewhere, with a shelf or without: nobody stands for more than two minutes and a half because of that', () => {
  for (let s = 1; s <= 60; s++) { const day = made(s, { trouble: 0 }), d = dice(s + 42), v = judge(run({ ...day, breakdowns: day.robots.filter(() => d.yes(50)).map(r => ({ robot: r.id, begins: { step: d.int(20, day.steps - 100) }, help: d.yes(50) ? 'restart' as const : 'take-away' as const })) }, make)); assert.deepEqual([v.broken, v.never], [[], []], `day ${s}`); if (day.map !== 'potting-shed') assert.ok((v.longest?.steps ?? 0) <= 75, `day ${s}: ${v.longest?.robot} stands for ${v.longest?.steps} steps from ${v.longest?.from}`); }
});
test('a dead one leaves its shelf in front of a table, and everybody who wants it is late already: it is cleared all the same, and at once', () => {
  const day = long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }, { id: 'R2', x: 13, y: 1, facing: 'W', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 15 }, ...['S30', 'S29', 'S28', 'S27', 'S26', 'S25'].map((shelf, i) => ({ id: `O${i + 2}`, shelf, table: 'P2', at: 60, due: 180 + 45 * i }))], { steps: 600, breakdowns: [{ robot: 'R1', begins: { step: 5, entered: [4, 9], carrying: true }, help: 'take-away' }] }));
  let alone = 0; const r = watch(day, (_, s) => { if ([...s.sight.standing.keys()].some(c => s.ways.kind[c] !== 2)) alone++; }), away = r.events.find(e => e.kind === 'taken-away') as { x: number; y: number; shelf: string | null }; assert.deepEqual([away.x, away.y, away.shelf], [4, 9, 'S1']); assert.ok(alone > 0 && alone < 60, `it stands there for ${alone} steps`);
});

const hall = (name: string, ...rows: string[]): FloorMap => readMap(name, rows.join('\n'));
const corner = hall('corner', '#P##########', 'P..........#', '#..SSSSSS..#', '#..SSSSSS..#', '#..........#', '#..SSSSSS..#', 'P..SSSSSS..C', '#..........P', '#..SSSSSS..#', '#..SSSSSS..#', '#..........#', '##C###CCC###');
const edge = hall('edge', '###########', '#.........#', 'C..SSSSS..#', '#..SSSSS..#', '#.........#', 'P..SSSSS..#', 'C..SSSSS..C', '#.........#', '#..SSSSS..#', '#..SSSSS..#', '#.........#', '#..SSSSS..C', '#.........#', '######C#C##');
/** A quiet day in a hall that nobody has seen. */
function quiet(map: FloorMap, seed: number, robots: number): Day {
  const d = dice(seed), w = map.width, free = Array.from({ length: w * map.height }, (_, i): Cell => [i % w, Math.floor(i / w)]).filter(([x, y]) => map.rows[y]![x] === '.'), shelves = map.rows.join('').split('S').length - 1, tables = map.rows.join('').split('P').length - 1, cells = free.map(c => [d(), c] as const).sort((a, b) => a[0] - b[0]);
  return { id: `quiet-${seed}`, title: '', map: map.name, steps: 800, seed, radio: { lost: 5, late: [20, 10] }, robots: Array.from({ length: robots }, (_, i) => ({ id: `R${i + 1}`, x: cells[i]![1][0], y: cells[i]![1][1], facing: 'N' as const, battery: d.int(200, 500) })), blockages: [], breakdowns: [],
    orders: Array.from({ length: robots * 9 }, (_, i) => { const at = d.int(1, 500); return { id: `O${i + 1}`, shelf: `S${d.int(1, shelves)}`, table: `P${d.int(1, tables)}`, at, due: at + d.int(120, 300) }; }).sort((a, b) => a.at - b.at) };
}
test('halls that we have never seen: a table on the edge next to a charger, and two tables with one cell in front of both', () => {
  for (const [map, robots, most] of [[edge, 3, 120], [corner, 5, 200], [corner, 7, 260]] as const) for (let s = 1; s <= 8; s++) { const v = judge(runDay(map, quiet(map, s, robots), make)); assert.deepEqual(v.broken, [], `${map.name} ${s}`); assert.ok((v.longest?.steps ?? 0) <= most, `${map.name}, ${robots} robots, day ${s}: ${v.longest?.robot} stands for ${v.longest?.steps} steps from ${v.longest?.from}`); }
});
test('at the edge of the map there is nothing, and not the other side; and what is a way out, and what is none', () => {
  const m = hall('sides', '#######', '#.....C', 'P.SSS.#', 'C.....#', '##P####'), w = new Ways(m), c = (x: number, y: number): number => y * m.width + x; assert.deepEqual(w.around(c(0, 2)), [c(1, 2), c(0, 3)], 'the charger on the right wall is no neighbor of the table on the left wall'); assert.deepEqual(w.around(c(6, 1)), [c(5, 1)]);
  const at = (d: Set<number>): string => [...d].sort((a, b) => a - b).map(i => `${i % m.width},${Math.floor(i / m.width)}`).join(' '); assert.equal(at(w.deadEnds()), '6,1 0,2 0,3 2,4', 'both tables, although there is a charger next to one of them, and both chargers'); assert.equal(at(w.deadEnds([c(2, 1)])), '1,1 3,1 6,1 0,2 0,3 2,4', 'a box makes two new ones');
  const two = new Ways(mapOf('two-doors')).deadEnds(); assert.ok(two.has(13 * 32 + 31) && !two.has(13 * 32 + 30), 'from the cell in front of the table everybody leaves over the chargers above and below');
});
test('a free robot that is on its way to a charger turns around as soon as there is work', () => {
  let known = 0, begins = 0; watch(long(room([{ id: 'R1', x: 14, y: 9, facing: 'N', battery: 420 }], [{ id: 'O1', shelf: 'S30', table: 'P2', at: 6, due: 300 }])), (now, s) => { if (now === 5) assert.ok(s.work.charging.has('R1') && s.sight.turtles[0]!.list.length > 0, 'it drives to a charger'); if (!known && s.sight.orders.has('O1')) known = now; if (known && !begins && s.work.trips.has('R1')) begins = now; }); assert.equal(begins, known);
});
test('somebody dead stands on the straight way to the charger, and the battery is low: it drives around', () => {
  let there = 0; const r = watch(long(room([{ id: 'R1', x: 13, y: 9, facing: 'N', battery: 23 }, { id: 'R2', x: 13, y: 5, facing: 'N', battery: 500 }, { id: 'R3', x: 14, y: 5, facing: 'N', battery: 500 }], [], { breakdowns: [{ robot: 'R2', begins: { step: 1 }, help: 'take-away' }, { robot: 'R3', begins: { step: 1 }, help: 'take-away' }] })), (now, s) => { if (!there && s.work.chargers.includes(s.sight.turtles[0]!.cell)) there = now; }); assert.deepEqual(judge(r).broken, []); assert.ok(there > 0 && there < 60, `it is at a charger in step ${there}`);
});
test('five robots, four chargers, all of them nearly empty: whoever is full makes room', () => {
  const r = watch(long(room([1, 4, 7, 10, 13].map((x, i) => ({ id: `R${i + 1}`, x, y: 8, facing: 'N' as const, battery: 60 })), [])), () => {}); for (const [id, track] of Object.entries(r.tracks)) assert.ok(track.at(-1)![4] > 400, `${id} ends the day with ${track.at(-1)![4]}`);
});

test('the green door: people give a list of cells, and nobody stands in them, not even to wait', () => {
  const stood = (keepFree: Cell[]): Map<number, number> => { const n = new Map<number, number>(); for (const s of [3, 8, 13, 18, 23]) run(made(s, { trouble: 0, map: 'two-doors', robots: 10, busy: 0.9 }), start => { const st = new Steering(start, { keepFree }); return (now, reports) => { const out = st.step(now, reports); for (const t of st.sight.turtles) if (t.list.length === 0 && start.map.rows[Math.floor(t.cell / 32)]![t.cell % 32] === '.') n.set(t.cell, (n.get(t.cell) ?? 0) + 1); return out; }; }); return n; };
  // the four cells in which they like to wait most are now the ones that have to be free
  const free = stood([]), worst = [...free].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([c]) => c), kept = stood(worst.map(c => [c % 32, Math.floor(c / 32)])), sum = (m: Map<number, number>): number => worst.reduce((s, c) => s + (m.get(c) ?? 0), 0); assert.ok(sum(free) > 100 && sum(kept) < sum(free) / 4, `${sum(free)} steps without the list, ${sum(kept)} with it`);
});
test('it knows for how long somebody stands, and who packs or charges does not stand', () => {
  let packs = 0, waits = 0; watch(made(105, { trouble: 0 }), (_, s) => { for (const t of s.sight.turtles) { const say = s.says.get(t.id)!, n = s.stands(t.id); if (/^(stands at|charges|has nothing)/.test(say)) { packs++; assert.equal(n, 0, say); } else waits = Math.max(waits, n); } }); assert.ok(packs > 100 && waits > 100, `${packs}, ${waits}`);
});

// ---- 2. pushed

test('"I have pushed R1" while it drives: the others keep away from where it stands in the end, and not from where it was', () => {
  const day = room([{ id: 'R1', x: 3, y: 5, facing: 'E', battery: 500 }, { id: 'R2', x: 12, y: 9, facing: 'N', battery: 500 }], []), ways = new Ways(mapOf('seed-room')), seen: Record<string, string> = {}; let stands = 0, pressed = 0;
  run(long(day), start => { const s = new Sight(start), k = new Keeper(start.map, s, (c, f, l) => ways.table([at(1, 1), at(13, 1)], l, true)[c * 4 + f]!); return (now, reports) => { s.hear(now, reports); k.begin(); const [a, b] = s.turtles; if (now === 1) for (let x = 4; x < 9; x++) k.ask(a!, { what: 'cell', cell: at(x, 5) }); if (now === 4) { pressed = a!.cell % 16; k.push('R1'); assert.equal(k.ask(b!, { what: 'cell', cell: at(12, 8) }), null); }
    if (now === 20) { stands = a!.cell; const x = stands % 16; assert.ok(x > pressed, 'it has driven on until it heard the stop'); for (const y of [5, 8, 9]) for (let c = 1; c < 15; c++) seen[`${c - x},${y - 5}`] = String(k.ask({ ...b!, cell: at(c, y === 9 ? 8 : y + 1), list: [], open: [], id: 'R2' }, { what: 'cell', cell: at(c, y) })?.why); } return k.end(); }; });
  for (const [k, why] of Object.entries(seen)) { const [dx, dy] = k.split(',').map(Number) as [number, number], near = Math.max(Math.abs(dx), Math.abs(dy)) <= 3; assert.equal(why === 'pushed', near, `${k} cells from it: ${why}`); }
});
test('a pushed robot dies and is taken away: its place is open again, although nobody has pressed "it is back"', () => {
  const pushed: number[] = []; const r = watch(long(room([{ id: 'R1', x: 4, y: 9, facing: 'E', battery: 500 }, { id: 'R2', x: 13, y: 1, facing: 'S', battery: 500 }], [{ id: 'O1', shelf: 'S30', table: 'P1', at: 90, due: 390 }], { breakdowns: [{ robot: 'R1', begins: { step: 10 }, help: 'take-away' }] })), (now, s) => { if (now === 5) { s.push('R1'); assert.match(s.says.get('R1')!, /^(has|is|fetches)/); } if (now === 8) assert.match(s.says.get('R1')!, /^was pushed/); pushed.push(s.keeper.pushed.size); }); assert.deepEqual([pushed[8], pushed.at(-1)], [1, 0]); assert.equal(judge(r).inTime, 1);
});
test('a robot steps aside with a low battery only as long as the straight way to a charger is still in it', () => {
  const ways = new Ways(mapOf('seed-room')), home = ways.table([at(1, 1), at(3, 1), at(10, 1), at(13, 1)], false), after = home[at(14, 9) * 4 + 2]!, said: Record<string, string | null> = {};
  for (const [name, battery, waits] of [['nobody waits', after + 5, false], ['enough', after + 5, true], ['one less', after + 4, true]] as const) run(long(room([{ id: 'R1', x: 14, y: 8, facing: 'S', battery }], [])), start => { const s = new Sight(start), k = new Keeper(start.map, s, (c, f, l) => ways.table([at(1, 1), at(3, 1), at(10, 1), at(13, 1)], l, true)[c * 4 + f]!); return (now, reports) => { s.hear(now, reports); k.begin(); if (now === 1 && waits) k.waits('R1'); if (now === 2) said[name] = k.ask(s.turtles[0]!, { what: 'cell', cell: at(14, 9) })?.why ?? null; return k.end(); }; });
  assert.deepEqual(said, { 'nobody waits': 'battery', enough: null, 'one less': 'battery' });
});
test('putting a shelf down costs battery, too', () => {
  const said: (string | null)[] = []; for (const battery of [2, 3]) { const s = new Sight({ map: mapOf('seed-room'), robots: [{ id: 'R1', x: 3, y: 3, facing: 'N', battery: 500 }], shelves: [], tables: [], steps: 9 }), k = new Keeper(mapOf('seed-room'), s, () => 0); s.hear(2, [{ kind: 'robot', at: 1, robot: 'R1', x: 3, y: 3, facing: 'N', shelf: 'S1', battery, doing: 'stands', heard: 0, left: 0 }]); k.begin(); said.push(k.ask(s.turtles[0]!, { what: 'put' })?.why ?? null); } assert.deepEqual(said, ['battery', null]);
});

// ---- 3. closed is closed

const heard = (...steps: Report[][]): Sight => { const s = new Sight({ map: mapOf('seed-room'), robots: [{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], shelves: [], tables: [], steps: 900 }); steps.forEach((r, i) => s.hear(i + 1, r)); return s; };
const shut = (s: Sight): string => [...s.closed.keys()].sort((a, b) => a - b).map(c => `${c % 16},${Math.floor(c / 16)}`).join(' ');
const sweeping: Report = { kind: 'closed', at: 1, cells: [[5, 5], [6, 5], [7, 5]], why: 'sweeping' }, wet: Report = { kind: 'closed', at: 2, cells: [[7, 5], [8, 5]], why: 'wet floor' };
test('two people close two parts of an aisle, and one cell lies in both: it opens when both have said so', () => {
  assert.equal(shut(heard([sweeping], [wet])), '5,5 6,5 7,5 8,5'); assert.equal(shut(heard([sweeping], [wet], [{ kind: 'free', at: 3, cells: [[7, 5], [8, 5]] }])), '5,5 6,5 7,5'); assert.equal(shut(heard([sweeping], [wet], [{ kind: 'free', at: 3, cells: [[5, 5], [6, 5], [7, 5]] }])), '7,5 8,5');
  assert.equal(shut(heard([sweeping], [{ kind: 'closed', at: 2, cells: [[7, 5]], why: 'a box' }], [{ kind: 'visit-cell', at: 3, x: 7, y: 5, found: 'cleared' }])), '5,5 6,5 7,5', 'whoever carries a box away has not finished the sweeping');
});
test('somebody goes to look, finds a robot in the first cell, and says that nothing is there: the rest of the aisle stays closed', () => {
  const here: Report = { kind: 'closed', at: 1, cells: [[1, 1], [2, 1], [3, 1]], why: 'stock taking' }, nothing = (x: number): Report => ({ kind: 'visit-cell', at: 3, x, y: 1, found: 'nothing' }); assert.equal(shut(heard([here], [], [nothing(1)])), '1,1 2,1 3,1', 'the robot stands in 1,1'); assert.equal(shut(heard([here], [], [nothing(2)])), '');
});
test('somebody who looks at one box opens that one, and not every box in the hall', () => {
  const box = (at: number, x: number, y: number): Report => ({ kind: 'blocked', at, robot: 'R1', x, y }), s = heard([box(1, 5, 5), box(1, 6, 5), box(1, 12, 9)], [], [{ kind: 'visit-cell', at: 3, x: 5, y: 5, found: 'cleared' }]); assert.equal(shut(s), '12,9', 'the one next to it was the same box');
  s.hear(4, [box(2, 5, 5)]); assert.equal(shut(s), '12,9', 'a word from before it was cleared comes late'); s.hear(5, [box(4, 5, 5)]); assert.equal(shut(s), '5,5 12,9', 'and a new one counts');
});
test('"it stays closed" is written down: nobody is sent there again for 200 steps, and then somebody is', () => {
  const s = heard([{ kind: 'blocked', at: 1, robot: 'R1', x: 5, y: 5 }], [{ kind: 'visit-cell', at: 2, x: 5, y: 5, found: 'stays' }]); assert.deepEqual([...s.closures].map(c => [c.by, c.purpose, c.asked]), [['person', true, 2]]);
  const r = run(long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 10, due: 690 }], { steps: 700, blockages: [{ what: 'closed', why: 'sweeping', cells: [[2, 1], [1, 2]], begins: { step: 2 }, lasts: 650 }] })), make), when = r.events.flatMap(e => (e.kind === 'said' && e.command.kind === 'call' ? [e.t] : [])); assert.ok(when.length >= 2, `calls in ${when}`); when.slice(1).forEach((t, i) => assert.ok(t - when[i]! >= 200, `calls in ${when}`));
});
test('a robot dies twice on one day, and somebody is called twice', () => {
  const r = run(long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 390 }], { breakdowns: [{ robot: 'R1', begins: { step: 10 }, help: 'restart' }, { robot: 'R1', begins: { step: 120 }, help: 'restart' }] })), make); assert.deepEqual(calls(r), [{ kind: 'call', robot: 'R1' }, { kind: 'call', robot: 'R1' }]); assert.equal(judge(r).inVain, 0);
});

// ---- 4. what is said

test('the reason for a customer says how late it would be, or that nobody can bring it', () => {
  const why = new Set<string>(); for (const day of [dayOf('day-5'), ...[2, 14, 63, 128, 190, 250].map(s => made(s, { trouble: 3 }))]) for (const e of run(day, make).events) if (e.kind === 'said' && e.command.kind === 'cannot') why.add(e.command.why); const steps = [...why].map(w => /^it would be packed (\d+) steps too late$/.exec(w)?.[1]).filter(n => n !== undefined).map(Number); assert.ok(steps.length > 20 && steps.every(n => n > 0 && n < 2000), `${steps}`); assert.deepEqual([...why].filter(w => !w.startsWith('it would')), ['nobody can bring this shelf now']);
});
test('somebody closes all four sides of a shelf while a robot is on its way to it: nobody can bring it now, and that is not "79,000 steps too late"', () => {
  const day = long(room([{ id: 'R1', x: 13, y: 9, facing: 'N', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 250 }], { blockages: [{ what: 'closed', why: 'wet floor', cells: [[3, 2], [2, 3], [4, 3], [3, 4]], begins: { step: 6 }, told: 0 }] })), late: (number | null)[] = [], r = watch(day, (now, s) => { if (now === 4 || now === 30) late.push(s.work.late('O1')); });
  assert.ok(late[0]! < 0, `it looks good in step 4: ${late[0]}`); assert.equal(late[1], null); assert.deepEqual(r.events.flatMap(e => (e.kind === 'said' && e.command.kind === 'cannot' && e.command.order === 'O1' ? [e.command.why] : [])), ['nobody can bring this shelf now']);
});
test('a sad one that is packed after all comes back as "packed after all", with the step', () => {
  let sad = 0, after = 0; for (const s of [1, 3, 8]) { const days = made(s, { trouble: 0 }); let last: Steering | null = null; const r = watch(days, (_, st) => { last = st; }), packed = new Map(r.events.flatMap(e => (e.kind === 'packed' ? [[e.order, e.t] as const] : []))); for (const x of (last as unknown as Steering).work.sad.values()) if (x.said !== null) { sad++; if (packed.has(x.order) && packed.get(x.order)! > x.said && packed.get(x.order)! < r.end) { after++; assert.ok(x.after !== null && x.after - packed.get(x.order)! <= 2, x.order); } else if (!packed.has(x.order)) assert.equal(x.after, null); } } assert.ok(after > 5 && sad > after, `${after} of ${sad}`);
});
test('an order whose promised time lies after the end of the day is said before the end', () => { for (const [s, trouble] of [[14, 2], [748, 2], [799, 2]] as const) assert.deepEqual(judge(run(made(s, { trouble }), make)).never, [], `day ${s}`); });
test('every sentence of every robot is true in the step in which it is said', () => {
  const kinds = new Map<string, number>(), wrong: string[] = []; for (const [s, trouble] of [[3, 0], [4, 1], [6, 2], [8, 3], [9, 1], [11, 2], [13, 3], [24, 2], [5, 2], [170, 1]] as const) { const day = made(s, { trouble }); watch(day, (now, st) => { for (const t of st.sight.turtles) {
    const say = st.says.get(t.id)!, trip = st.work.trips.get(t.id), no = (what: string): void => { wrong.push(`day ${s}, step ${now}, ${t.id}: "${say}" (${what})`); }, count = (k: string): void => { kinds.set(k, (kinds.get(k) ?? 0) + 1); }; let m: RegExpExecArray | null;
    if (t.state === 'dead') { count('dead'); if (!say.startsWith('is dead')) no('it is dead'); continue; } if (t.state === 'gone') { count('gone'); if (say !== 'has been taken off the floor') no('it is gone'); continue; }
    if (/^charges/.test(say)) { count('charges'); if (!st.work.chargers.includes(t.cell)) no('no charger here'); } if (/on its way to a charger/.test(say)) { count('to a charger'); if (!st.work.charging.has(t.id)) no('to no charger'); }
    if (/^has nothing to do/.test(say)) { count('nothing'); if (trip || st.work.charging.has(t.id)) no('it has something to do'); if (t.list.length > 0 && !say.includes('drives')) no('it drives'); } else if (!trip && !st.work.charging.has(t.id) && !/^stops/.test(say)) no('no trip');
    if ((m = /^stands at (P\d) until (O\d+) is packed/.exec(say))) { count('packs'); if (st.sight.orders.get(m[2]!)?.table !== m[1]) no('for another table'); if (t.cell !== st.work.table(m[1]!) && t.list.length === 0) no('not there'); }
    if ((m = /^brings (S\d+) to (P\d)/.exec(say))) { count('brings'); if (t.shelf !== m[1] && !t.list.some(i => i.what === 'lift')) no('no shelf'); } if ((m = /^takes (S\d+) back/.exec(say))) { count('back'); if (t.shelf !== m[1] && !t.list.some(i => i.what !== 'cell')) no('no shelf'); }
    if (/^fetches/.test(say)) { count('fetches'); if (t.shelf !== null) no('it has one'); } if ((m = /waits for (R\d+)/.exec(say))) { count('waits'); if (m[1] === t.id || st.sight.turtles.find(o => o.id === m![1])!.state === 'gone') no('for nobody'); }
    if (/No way is open/.test(say)) { count('shut'); if (st.sight.closed.size === 0 && ![...st.sight.standing.keys()].some(c => st.ways.kind[c] !== 2)) no('nothing is in the way'); } if (/too low/.test(say)) { count('low'); if (t.battery > 200) no(`with ${t.battery}`); }
  } }); }
  assert.deepEqual(wrong.slice(0, 3), []); for (const k of ['dead', 'gone', 'charges', 'to a charger', 'nothing', 'packs', 'brings', 'back', 'fetches', 'waits', 'shut']) assert.ok((kinds.get(k) ?? 0) > 5, `"${k}" was said ${kinds.get(k) ?? 0} times`);
});
