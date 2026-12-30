// The ten hard questions of step 10. What happens when things go wrong that no rule of the hall names: a plug, a switch, a packer who goes home.
import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../demo/demo.ts';
import { Floor } from '../floor/floor.ts';
import oneAtATime from '../floor/one-at-a-time.ts';
import type { Command, Day, Order, Report } from '../floor/types.ts';
import other from '../sealed/my-steering.ts';
import { HALLS, nameOf } from '../src/halls.ts';
import { judge } from '../src/judge.ts';
import { page } from '../src/page.ts';
import { Sight } from '../src/sight.ts';
import make, { Steering } from '../src/steering.ts';
import { dayOf, made, mapOf, run } from './made.ts';

const room = (robots: Day['robots'], orders: Day['orders'], more: Partial<Day> = {}): Day => ({ id: 'question', title: '', map: 'seed-room', steps: 500, seed: 5, radio: { lost: 0, late: [0, 0] }, robots, orders: [...orders, { id: 'END', shelf: 'S20', table: 'P2', at: (more.steps ?? 500) - 1, due: more.steps ?? 500 }], blockages: [], breakdowns: [], ...more });
const text = (s: Steering): string => page(s).map(p => `${p.title}: ${[...p.items, p.more].filter(Boolean).join(' | ')}`).join('\n');

// ---- 1. "The box in the office starts again at twenty to three. What do the turtles do?"

test('what is saved is everything: a new box after every 37 steps, or after every single one, and the day is the same day, to the last word', () => {
  for (const [s, trouble, every, more] of [[3, 0, 37], [4, 3, 37], [8, 2, 37], [23, 1, 37], [6, 3, 1], [11, 3, 1], [16, 3, 1], [31, 2, 1], [5, 2, 1], [21, 3, 1, { map: 'seed-room', robots: 7, busy: 1.4 }]] as const) { const day: Day = { ...made(s, { trouble, ...more }), ...(every === 1 ? { radio: { lost: 60, late: [40, 40] as const } } : {}) };
    const pages: string[][] = [[], []], [once, again] = [Infinity, every].map((n, i) => run(day, start => { let st = new Steering(start); return (now, reports) => { const out = st.step(now, reports); pages[i]!.push(text(st)); if (now % n === 0) st = new Steering(start, { saved: st.save() }); return out; }; })); assert.deepEqual(again!.events, once!.events, `day ${s}`); assert.deepEqual(pages[1], pages[0], `what Winnie reads on day ${s}`); }
  // a robot has seen a box, somebody clears it, the box in the office starts again, and only then the old word arrives
  const start = { map: mapOf('seed-room'), robots: [{ id: 'R1', x: 1, y: 1, facing: 'E' as const, battery: 500 }], shelves: [], tables: [], steps: 900 }, box = (at: number): Report => ({ kind: 'blocked', at, robot: 'R1', x: 5, y: 5 }), s = new Sight(start); s.hear(1, [box(1)]); s.hear(3, [{ kind: 'visit-cell', at: 3, x: 5, y: 5, found: 'cleared' }]); const t = new Sight(start, { saved: JSON.parse(JSON.stringify(s.save())) as ReturnType<Sight['save']> }); t.hear(4, [box(2)]); assert.equal(t.closed.size, 0); t.hear(5, [box(4)]); assert.equal(t.closed.size, 1);
});
/** The box is away for some steps: nobody hears what the robots say, and nobody says anything. */
function away(day: Day, from: number, steps: number, saves: boolean): { crashes: string[]; inTime: number; page: string; moved: number; calls: number } {
  const map = mapOf(day.map), floor = new Floor(map, day), open = new Map<string, Order>(); let st = new Steering(floor.start), saved = '', out: readonly Command[] = [], seen = ''; const at = new Map<string, string>(); let moved = 0;
  while (!floor.over) {
    const reports = floor.step(out); out = []; for (const r of reports) { if (r.kind === 'order') open.set(r.order.id, r.order); if (r.kind === 'packed') open.delete(r.order); }
    if (floor.now >= from && floor.now < from + steps) continue; if (floor.now === from + steps) st = saves ? new Steering(floor.start, { saved, open: [...open.values()] }) : new Steering(floor.start);
    out = st.step(floor.now, reports); saved = st.save(); if (floor.now === from + steps + 60) seen = text(st);
    if (floor.now > from + steps + 30) for (const [id, track] of Object.entries(floor.record.tracks)) { const [, x, y] = track.at(-1)!; if (at.has(id) && at.get(id) !== `${x},${y}`) moved++; at.set(id, `${x},${y}`); }
  }
  const v = judge(floor.record); return { crashes: v.broken, inTime: v.inTime, page: seen, moved, calls: v.calls };
}
test('the box was away for up to three minutes, and has what it had saved: everybody stops, says where it is, and the day goes on. Nobody crashes', () => {
  let inTime = 0, without = 0; for (let s = 1; s <= 80; s++) { const day = made(s, { trouble: s % 3 }), o = away(day, 150 + (s % 5) * 40, [1, 5, 20, 45, 90][s % 5]!, true); assert.deepEqual(o.crashes, [], `day ${s}`); inTime += o.inTime; without += judge(run(day, make)).inTime; } assert.ok(inTime / without > 0.93, `${inTime} in time, and ${without} without the plug`);
});
test('while the box was away nobody has died, and a robot has run into a box: nobody is called, except for that', () => {
  for (const s of [3, 8, 13]) { const day = made(s, { trouble: 0 }), o = away(day, 200, 90, true); assert.deepEqual([o.crashes, o.calls], [[], 0], `day ${s}`); }
  // it says only once that something is in the way, and nobody has heard it. Whoever drives on where it was waits there until the evening
  const o = away(room([{ id: 'R1', x: 1, y: 8, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S30', table: 'P2', at: 1, due: 420 }], { blockages: [{ what: 'box', why: 'a box', cells: [[3, 8], [3, 9]], begins: { step: 3 } }] }), 3, 20, true); assert.equal(o.inTime, 1); assert.ok(o.calls <= 2, `${o.calls} calls`);
});
test('the box has forgotten everything: it moves nobody, says so, and no shelf falls', () => {
  for (const s of [3, 8, 13, 24]) { const o = away(made(s, { trouble: 0 }), 200, 5, false); assert.deepEqual(o.crashes, [], `day ${s}`); assert.equal(o.moved, 0); assert.match(o.page, /does not know where the shelves are/); }
});

test('and on the screen: a visitor pulls the plug three times on her Saturday, and nobody crashes', () => {
  const day = dayOf('day-5'), w = new World(day, mapOf(day.map), true); let off = 0; while (w.step()) { if ([200, 420, 700].includes(w.floor.now)) w.plug(45); if (w.off > 0) off++; } const v = judge(w.floor.record); assert.deepEqual(v.broken, []); assert.equal(off, 3 * 45); assert.ok(v.inTime > 65, `${v.inTime} in time`);
});

// ---- 2. "Tobias switches R4 off and on, because that is what he does. Who tells the box?"

test('a robot counts from 1 again: it was switched off and on. Its list is empty, and it gets new things, without anybody telling us', () => {
  const start = { map: mapOf('seed-room'), robots: [{ id: 'R1', x: 1, y: 1, facing: 'E' as const, battery: 500 }], shelves: [], tables: [], steps: 900 }, s = new Sight(start), word = (at: number, heard: number, left = 0): Report => ({ kind: 'robot', at, robot: 'R1', x: 1, y: 1, facing: 'E', shelf: null, battery: 500, doing: 'stands', heard, left }), t = s.turtles[0]!;
  t.next = 8; t.list = [{ what: 'cell', cell: 18, n: 7 }]; t.open = []; s.hear(5, [word(5, 6, 0)]); assert.deepEqual([t.next, t.list.length, t.heard], [8, 1, 6]); s.hear(9, [word(9, 0)]); assert.deepEqual([t.next, t.list.length, t.heard, s.lost], [1, 0, 0, false]);
  // the person says so: then it does not even need the first word
  t.next = 5; t.list = [{ what: 'cell', cell: 18, n: 4 }]; s.hear(20, [{ kind: 'visit', at: 20, robot: 'R1', found: 'restarted', x: 1, y: 1, shelf: null }]); assert.deepEqual([t.next, t.list.length], [1, 0]);
  // and in a whole day: a dead one is started again, and the word of the person never arrives
  let moves = 0; const r = run(room([{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }], [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 400 }], { breakdowns: [{ robot: 'R1', begins: { step: 12 }, help: 'restart' }] }), start => { const st = new Steering(start); return (now, reports) => { if (now > 90 && st.sight.turtles[0]!.list.length > 0) moves++; return st.step(now, reports.filter(x => x.kind !== 'visit')); }; }); assert.ok(moves > 5); assert.equal(judge(r).inTime, 1);
});

// ---- 3. "In week 1 it only listens. What will you learn from that?"

test('it only listens while somebody else steers: it knows where every robot and every shelf is, moves nobody, and calls nobody dead who is not', () => {
  for (const [old, name] of [[other, 'day-5'], [oneAtATime, 'day-5'], [other, 'day-4'], [other, 'day-3']] as const) { let wrong = 0, said = 0; const off = new Map<string, number>(); const day: Day = { ...dayOf(name), radio: { lost: 10, late: [50, 40] } }, map = mapOf(day.map), floor = new Floor(map, day), drives = old(floor.start), listens = new Steering(floor.start, { listens: true }), shelf = new Map(floor.start.shelves.map(s => [s.id, s.y * map.width + s.x])); let out: readonly Command[] = [], seen = 0;
    while (!floor.over) { const reports = floor.step(out); out = drives(floor.now, reports); said += listens.step(floor.now, reports).length; const { events } = floor.record; for (; seen < events.length; seen++) { const e = events[seen]!; if (e.kind === 'lifted') shelf.delete(e.shelf); if (e.kind === 'put') shelf.set(e.shelf, e.y * map.width + e.x); if (e.kind === 'taken-away' && e.shelf) shelf.set(e.shelf, e.y * map.width + e.x); }
      for (const [id, cell] of shelf) { const n = listens.sight.where.get(id) === cell ? 0 : (off.get(id) ?? 0) + 1; off.set(id, n); wrong = Math.max(wrong, n); } for (const t of listens.sight.turtles) if (t.state === 'dead') assert.ok(floor.record.tracks[t.id]!.at(-1)![5] === 'broken', `${name}, step ${floor.now}: ${t.id} is called dead`); }
    assert.equal(said, 0); assert.ok(wrong <= 2, `${name}: a shelf is believed somewhere else for ${wrong} steps. Until the word arrives it is one or two`); }
});

test('it only listens, and the word "I have put it down" comes later than the next one: the shelf is on the shelf place, and not in the aisle', () => {
  const start = { map: mapOf('seed-room'), robots: [{ id: 'R1', x: 3, y: 2, facing: 'S' as const, battery: 500 }], shelves: [{ id: 'S1', x: 4, y: 3 }], tables: [], steps: 900 }, s = new Sight(start, { listens: true }), word = (at: number, y: number, shelf: string | null): Report => ({ kind: 'robot', at, robot: 'R1', x: 3, y, facing: 'S', shelf, battery: 400, doing: 'drives', heard: 9, left: 0 });
  s.hear(2, [word(2, 2, 'S9')]); s.hear(3, [word(3, 3, 'S9')]); s.hear(7, [word(6, 2, null)]); assert.equal(s.where.get('S9'), 3 * 16 + 3); assert.equal(s.lost, false);
});

// ---- 4. "Lin goes home at three. What do your turtles do at her table?"

/** An order that no packer knows: nothing ever happens at its table. */
const ghost = (order: Order, from: number, look: (now: number, s: Steering) => void): ((d: Day) => void) => d => { run(d, start => { const s = new Steering(start); return (now, reports) => { const out = s.step(now, now === from ? [...reports, { kind: 'order', at: now, order }] : reports); look(now, s); return out.filter(c => c.kind !== 'cannot' || c.order !== order.id); }; }); };
test('nobody packs at P2: the robot does not wait there for the rest of the day, the page says it, and after a while somebody tries it again', () => {
  const there: number[] = [], says: string[] = []; ghost({ id: 'O9', shelf: 'S30', table: 'P2', due: 450 }, 2, (now, s) => { if (s.sight.turtles.some(t => t.cell === s.work.table('P2') && t.shelf !== null)) there.push(now); const p = page(s).find(p => p.title === 'Nobody packs here'); if (p) says.push(p.items[0]!); })(room([{ id: 'R1', x: 13, y: 9, facing: 'N', battery: 500 }], []));
  const visits = there.filter((n, i) => n - (there[i - 1] ?? -99) > 5); assert.ok(visits.length >= 2 && visits[1]! - visits[0]! > 150, `it is at the table from ${visits}`); assert.ok(there.length / visits.length < 45, `${there.length} steps in ${visits.length} visits`); assert.equal(says[0], 'P2: a robot has waited there for nothing. 1 order is for this table'); assert.ok(says.length > 300);
});
test('and where somebody packs, nobody ever says that', () => { for (const s of [3, 8, 14, 19]) run(made(s, { trouble: 2, busy: 1.2 }), start => { const st = new Steering(start); return (now, reports) => { const out = st.step(now, reports); assert.equal(st.work.empty.size, 0, `day ${s}, step ${now}`); return out; }; }); });

// ---- 6. "I have told it that the aisle is free. Why does it not believe me?"

test('a box lies next to a swept cell, somebody looks, "still closed", and then the sweeper says that it is free: it is free', () => {
  const start = { map: mapOf('seed-room'), robots: [{ id: 'R1', x: 1, y: 1, facing: 'E' as const, battery: 500 }], shelves: [], tables: [], steps: 900 }, s = new Sight(start); s.hear(1, [{ kind: 'closed', at: 1, cells: [[5, 5]], why: 'sweeping' }, { kind: 'blocked', at: 1, robot: 'R1', x: 6, y: 5 }]); s.hear(2, [{ kind: 'visit-cell', at: 2, x: 5, y: 5, found: 'stays' }]); assert.equal(s.closed.size, 2); s.hear(3, [{ kind: 'free', at: 3, cells: [[5, 5]] }]); assert.equal(s.closed.size, 0);
});

// ---- 9 and 10. "Where do I write down the green door?" and "Where is row 22, cell 32?"

test('the green door is in a small file, a dead robot in it stands first on the page, and every place has the name that people use', () => {
  const hall = HALLS['main-floor']!; assert.equal(nameOf(hall, 19, 9), 'the Beans'); assert.equal(nameOf(hall, 38, 20), 'front of the green door'); assert.equal(nameOf(undefined, 1, 1), null); const w = mapOf('main-floor').width; for (const h of Object.keys(HALLS)) for (const [x, y] of HALLS[h]!.keepFree) assert.equal(mapOf(h).rows[y]![x], '.', `${h} ${x},${y} is an aisle`);
  const s = new Steering(new Floor(mapOf('main-floor'), dayOf('day-5')).start), [a, b, c] = s.sight.turtles as [Steering['sight']['turtles'][0], Steering['sight']['turtles'][0], Steering['sight']['turtles'][0]]; a.state = b.state = 'dead'; a.cell = 9 * w + 19; b.cell = 20 * w + 38; a.at = b.at = 0; s.now = 120; s.sight.now = 120; assert.ok(c);
  assert.deepEqual(page(s)[0]!.items, [`${b.id} is dead, in front of the green door, row 20, cell 38, for 4 minutes. This place has to be free: please go there first`, `${a.id} is dead, in the Beans, row 9, cell 19, for 4 minutes`]);
});
