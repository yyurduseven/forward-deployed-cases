// Whole days with the whole steering: nobody crashes, nobody stands for ever, and nothing is missed without a word.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Command, Day, DayRecord, MakeSteering, Report } from '../floor/types.ts';
import { judge } from '../src/judge.ts';
import { Sight } from '../src/sight.ts';
import make, { AHEAD, Steering } from '../src/steering.ts';
import { DEEP, GAP, Ways } from '../src/ways.ts';
import type { Body } from '../src/ways.ts';
import { dayOf, dice, made, mapOf, run } from './made.ts';

test('the five days that we know: no crash, nearly everything in time, and a word for the rest', () => {
  const least = { 'day-1': 7, 'day-2': 26, 'day-3': 33, 'day-4': 43, 'day-5': 81 }; for (const [id, n] of Object.entries(least)) { const v = judge(run(dayOf(id), make)); assert.deepEqual([v.broken, v.never, v.saidTooLate, v.shelvesOut], [[], [], 0, 0], id); assert.ok(v.inTime >= n, `${id}: ${v.inTime} in time`); }
});
test('a hundred quiet days: without trouble from outside nobody stands with a shelf for more than four minutes', () => {
  let inTime = 0, orders = 0; for (let s = 1; s <= 100; s++) { const v = judge(run(made(s, { trouble: 0 }), make)); assert.deepEqual([v.broken, v.never, v.saidTooLate, v.inVain], [[], [], 0, 0], `day ${s}`); assert.ok((v.longest?.steps ?? 0) <= 120, `day ${s}: ${v.longest?.robot} stands for ${v.longest?.steps} steps from ${v.longest?.from}`); inTime += v.inTime; orders += v.orders; } assert.ok(inTime / orders > 0.78, `${inTime} of ${orders}`);
});
test('a hundred and twenty bad days: boxes, closed aisles, dead ones, a bad radio', () => {
  let inTime = 0, orders = 0, notice = 0, possible = 0, nothing = 0; for (let s = 1; s <= 120; s++) { const v = judge(run(made(s, { trouble: 1 + (s % 3) }), make)); assert.deepEqual([v.broken, v.never, v.saidTooLate], [[], [], 0], `day ${s}`); inTime += v.inTime; orders += v.orders; notice += v.notice.filter(n => n >= 150).length; possible += v.notice.length; nothing += v.saidForNothing; }
  assert.ok(inTime / orders > 0.7, `${inTime} of ${orders} in time`); assert.ok(notice / possible > 0.45, `five minutes for ${notice} of ${possible}`); assert.ok(nothing / orders < 0.09, `${nothing} of ${orders} said for nothing`);
});
test('the same day twice is the same day', () => { for (const s of [3, 14]) assert.deepEqual(run(made(s, { trouble: 2 }), make), run(made(s, { trouble: 2 }), make)); });

// ---- Winnie's Saturday: two in one aisle, nose to nose, and a third and a fourth behind them

const room = (robots: Day['robots'], orders: Day['orders'], more: Partial<Day> = {}): Day => ({ id: 'beans', title: 'The Beans', map: 'seed-room', steps: 400, seed: 5, radio: { lost: 0, late: [0, 0] }, robots, orders, blockages: [], breakdowns: [], ...more });
/** The floor ends a day as soon as every order is packed or given up. One more order at the very end keeps it open. */
const long = (day: Day): Day => ({ ...day, orders: [...day.orders, { id: 'END', shelf: 'S20', table: 'P2', at: day.steps - 1, due: day.steps }] });
/** Runs a day and lets a test look at the steering in every step. */
const watch = (day: Day, look: (now: number, s: Steering, reports: readonly Report[]) => void): DayRecord => run(day, start => { const s = new Steering(start); return (now, reports) => { const out = s.step(now, reports); look(now, s, reports); return out; }; });
test('nose to nose in the Beans, with two more behind them: they get out by themselves, and each of them says for whom it waits', () => {
  const waits = new Set<string>(), alone = new Set<string>(), v = judge(watch(room([{ id: 'R1', x: 5, y: 5, facing: 'E', battery: 400 }, { id: 'R2', x: 6, y: 5, facing: 'W', battery: 400 }, { id: 'R3', x: 4, y: 5, facing: 'E', battery: 400 }, { id: 'R4', x: 7, y: 5, facing: 'W', battery: 400 }], [{ id: 'O1', shelf: 'S14', table: 'P2', at: 1, due: 200 }, { id: 'O2', shelf: 'S5', table: 'P1', at: 1, due: 200 }, { id: 'O3', shelf: 'S15', table: 'P2', at: 1, due: 200 }, { id: 'O4', shelf: 'S6', table: 'P1', at: 1, due: 200 }]), (_, s) => { for (const [r, say] of s.says) { if (/waits for R\d/.test(say)) waits.add(r); if (/It waits(?! for R\d| before| until|, because)/.test(say)) alone.add(say); } })); assert.deepEqual([...alone], [], 'whoever waits says for whom');
  assert.deepEqual([v.broken, v.inTime, v.shelvesOut], [[], 4, 0]); assert.ok(v.longest === null || v.longest.steps < 40); assert.ok(waits.size > 0);
});
test('a box in front of a shelf: a robot runs into it, one person is asked once, and the shelf comes out', () => {
  const day = room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 30, due: 395 }], { blockages: [{ what: 'box', why: 'a box', cells: [[2, 2], [3, 2], [4, 2]], begins: { step: 5 } }, { what: 'box', why: 'a box', cells: [[2, 3]], begins: { step: 5 } }] }), v = judge(run(day, make)); assert.deepEqual([v.broken, v.inTime, v.inVain], [[], 1, 0]); assert.ok(v.calls >= 1 && v.calls <= 3, `${v.calls} calls`);
});
test('an aisle that a person has closed stays closed until a person opens it, and after a long time somebody is asked', () => {
  const day = long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 20, due: 395 }], { steps: 400, blockages: [{ what: 'closed', why: 'sweeping', cells: [[2, 1], [1, 2]], begins: { step: 2 }, lasts: 30, told: 1 }] })); let asked = 0, moved = 0;
  const r = watch(day, now => { void now; }); for (const e of r.events) if (e.kind === 'said' && e.command.kind === 'call') asked ||= e.t; for (const row of r.tracks['R1']!) if (!moved && (row[1] !== 1 || row[2] !== 1)) moved = row[0]; assert.ok(asked >= 200, `asked in step ${asked}`); assert.ok(moved > asked + 59, `it moves in step ${moved}, although the aisle has been free since step 32`); assert.equal(judge(r).inTime, 1);
});
test('a robot dies with a shelf in the aisle: Tobias is called once, by name; it is taken away, and somebody else fetches the shelf', () => {
  const seen: string[] = [], day = long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }, { id: 'R2', x: 13, y: 1, facing: 'W', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 60 }], { breakdowns: [{ robot: 'R1', begins: { step: 14 }, help: 'take-away' }] }));
  const r = watch(day, (_, s) => { const say = s.says.get('R1')!; if (say !== seen.at(-1)) seen.push(say); }), v = judge(r); assert.deepEqual([v.broken, v.calls, v.inVain, v.shelvesOut], [[], 1, 0, 0]); assert.deepEqual(seen.slice(-2), ['is dead. Somebody is on the way', 'has been taken off the floor']); assert.equal(v.said, 1, 'and the order was said to be a sad one before its time'); assert.ok(r.events.some(e => e.kind === 'put' && e.robot === 'R2' && e.shelf === 'S1'));
});
test('an aisle that a person opens again is open at once, and nobody is sent there', () => {
  const day = room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 20, due: 395 }], { blockages: [{ what: 'closed', why: 'sweeping', cells: [[2, 1], [1, 2]], begins: { step: 2 }, lasts: 60, told: 1, toldFree: true }] }), r = run(day, make), v = judge(r); assert.deepEqual([v.inTime, v.calls], [1, 0]); assert.ok(r.tracks['R1']!.find(row => row[1] !== 1 || row[2] !== 1)![0] < 70);
});
test('a shelf that nobody has ordered any more stands alone in an aisle: somebody clears it, and until then nobody plans a way through it', () => {
  const day = long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }, { id: 'R2', x: 13, y: 1, facing: 'W', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 60 }], { breakdowns: [{ robot: 'R1', begins: { step: 33 }, help: 'take-away' }] })), r = run(day, make), v = judge(r); assert.equal(r.events.some(e => e.kind === 'packed'), true); const away = r.events.find(e => e.kind === 'taken-away') as { shelf: string | null; x: number; y: number }; assert.equal(away.shelf, 'S1'); assert.ok(!'Ss'.includes(mapOf('seed-room').rows[away.y]![away.x]!), 'it stands in an aisle'); assert.ok(r.events.some(e => e.kind === 'put' && e.robot === 'R2' && e.shelf === 'S1')); assert.equal(v.shelvesOut, 0);
  const w = new Ways(mapOf('seed-room')), a = 5 * 16 + 5, b = 5 * 16 + 9, lone = 5 * 16 + 7, body = (loaded: boolean): Body[] => [{ index: 0, cell: a, facing: 1, from: 0, legs: [{ goal: b, loaded, stay: 99 }], holds: [{ cell: a, a: 0, b: 0 }], stuck: false, urgent: 0 }]; w.close([], [lone]); assert.equal(w.plan(body(true), new Uint8Array(w.size))[0]!.cells.includes(lone), false); assert.equal(w.plan(body(false), new Uint8Array(w.size))[0]!.cells.includes(lone), true, 'without a shelf one drives under it');
});
test('more robots than the hall was made for: ten and twelve at two doors, six and eight in the seed room. Slower, but nobody stands for ever', () => {
  const longest = (map: string, robots: number, seeds: number[]): number => Math.max(...seeds.map(s => { const v = judge(run(made(s, { trouble: 0, map, robots, busy: 0.8 }), make)); assert.deepEqual(v.broken, [], `${robots} in ${map}, day ${s}`); return v.longest?.steps ?? 0; })); assert.ok(longest('two-doors', 10, [27, 28, 29, 30]) < 100); assert.ok(longest('two-doors', 12, [21, 22, 23, 24]) < 100); assert.ok(longest('seed-room', 6, [4, 5, 6, 28]) < 130); assert.ok(longest('seed-room', 8, [10, 11, 12]) < 160);
});
test('a radio that swallows two commands of three, and says everything two steps late', () => { for (const s of [1, 9, 11, 29]) { const v = judge(run({ ...made(s, { trouble: 1 }), radio: { lost: 100, late: [0, 100] } }, make)); assert.deepEqual(v.broken, []); assert.ok((v.longest?.steps ?? 0) < 150, `day ${s}: ${v.longest?.steps}`); assert.ok(v.inTime > 0, `day ${s}`); } });
test('no two robots are on their way to one free place', () => { for (const s of [6, 11, 21, 46]) watch(made(s, { trouble: 1, map: 'seed-room', busy: 1.4 }), (now, st) => { const places = [...st.work.trips.values()].flatMap(t => (t.place === null ? [] : [t.place])); assert.equal(new Set(places).size, places.length, `day ${s}, step ${now}`); }); });
test('a dead one leaves its shelf on the only table, and everybody else has a shelf on the back: somebody puts it down and clears the table', () => {
  const v = judge(run(made(272, { trouble: 3 }), make)); assert.deepEqual(v.broken, []); assert.ok(v.longest!.steps < 200, `${v.longest!.robot} stands for ${v.longest!.steps} steps`);
});
test('it is started again, has forgotten everything, and brings the shelf that it still has', () => {
  const day = room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 395 }], { breakdowns: [{ robot: 'R1', begins: { step: 14 }, help: 'restart' }], radio: { lost: 20, late: [30, 20] } }), v = judge(run(day, make)); assert.deepEqual([v.broken, v.inTime, v.calls, v.shelvesOut], [[], 1, 1, 0]);
});
test('a low battery in the morning: first a charger, and nobody runs flat', () => { for (const battery of [6, 20, 45]) { const v = judge(run(room([{ id: 'R1', x: 1, y: 3, facing: 'S', battery }], [{ id: 'O1', shelf: 'S30', table: 'P2', at: 1, due: 395 }]), make)); assert.deepEqual([v.broken, v.inTime], [[], 1], `${battery} units`); } });
test('an order that nobody can bring in time is said at once, and brought all the same if nobody else has to wait for it', () => {
  const day = long(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S30', table: 'P2', at: 1, due: 20 }])), r = run(day, make), v = judge(r); assert.deepEqual([v.said, v.late, v.saidTooLate], [1, 1, 1], 'the last one is END, for which nobody could have had a word in time'); const why = r.events.flatMap(e => (e.kind === 'said' && e.command.kind === 'cannot' ? [e.command.why] : []))[0]!; assert.match(why, /too late/);
});

// ---- what we have heard

test('words that come in the wrong order: the newest counts', () => {
  const start = { map: mapOf('seed-room'), robots: [{ id: 'R1', x: 1, y: 1, facing: 'E' as const, battery: 500 }], shelves: [], tables: [], steps: 9 }, s = new Sight(start), say = (at: number, x: number): Report => ({ kind: 'robot', at, robot: 'R1', x, y: 1, facing: 'E', shelf: null, battery: 500 - at, doing: 'drives', heard: 0, left: 0 }); s.hear(3, [say(3, 3), say(2, 2)]); assert.deepEqual([s.turtles[0]!.at, s.turtles[0]!.cell], [3, 19]); s.hear(4, [say(1, 1)]); assert.equal(s.turtles[0]!.cell, 19); s.hear(15, []); assert.equal(s.turtles[0]!.state, 'works', 'twelve steps of silence'); s.hear(16, []); assert.equal(s.turtles[0]!.state, 'dead', 'and thirteen');
});
test('ways: no two of them in one cell, and always a gap between them, also in a crowd', () => {
  const map = mapOf('seed-room'), w = new Ways(map), d = dice(7), free = Array.from({ length: w.size }, (_, c) => c).filter(c => w.kind[c] === 1); for (let round = 0; round < 300; round++) {
    const cells = free.map(c => [d(), c] as const).sort((a, b) => a[0] - b[0]).map(x => x[1]), n = d.int(2, 10), bodies: Body[] = Array.from({ length: n }, (_, i) => ({ index: i, cell: cells[i]!, facing: d.int(0, 3), from: d.int(0, 3), legs: [{ goal: cells[n + i]!, loaded: d.yes(50), stay: d.int(0, 5) }], holds: [], stuck: false, urgent: i })).map(b => ({ ...b, holds: [{ cell: b.cell, a: 0, b: b.from }] }));
    const plans = w.plan(bodies, new Uint8Array(w.size)), at = new Map<string, number>(); for (const p of plans) { if (!p.found) continue; for (let i = 0; i < p.cells.length && p.from + i <= DEEP; i++) for (let g = 0; g <= GAP; g++) { const key = `${p.cells[i]},${p.from + i + g}`, other = at.get(key); assert.ok(other === undefined || other === p.index || !plans[other]!.found, `round ${round}: ${other} and ${p.index} in ${key}`); } for (let i = 0; i < p.cells.length; i++) for (let g = 0; g <= GAP; g++) at.set(`${p.cells[i]},${p.from + i + g}`, p.index); }
  }
});
test('a robot hears only a few cells at a time', () => { let most = 0; watch(made(8, { trouble: 1 }), (_, s) => { for (const t of s.sight.turtles) most = Math.max(most, t.list.length); }); assert.ok(most > 1 && most <= AHEAD + 2, `${most} things on a list`); });
export type { Command, MakeSteering };
