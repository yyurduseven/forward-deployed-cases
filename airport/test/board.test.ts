// The board and the order: where is room, who gets it, and does the list keep still?
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { CROSSING, SAME_RUNWAY, gap } from '../world/airport.ts';
import type { Runway } from '../world/airport.ts';
import { firstRoom, fits, short } from '../src/board.ts';
import type { Slot } from '../src/board.ts';
import { List } from '../src/list.ts';
import { Order, seat, seatAll } from '../src/plan.ts';
import type { Waiting } from '../src/plan.ts';
import { Sight } from '../src/sight.ts';
import type { Line } from '../src/tower.ts';
import { ends, report, sizes } from './helper.ts';

let seed = 5; const dice = (n: number): number => { seed = (seed * 48271) % 2147483647; return seed % n; };
const slot = (id: string, lo: number, more: Partial<Slot> = {}): Slot => ({ id, kind: 'landing', size: 'medium', runway: '27', lo, hi: lo + 4, ...more });
const any = (id: string, lo: number): Slot => { const size = sizes[dice(3)]!, runway = ends[dice(size === 'heavy' ? 2 : 4)]!; return slot(id, lo, { size, runway, kind: dice(2) ? 'landing' : 'take-off', hi: lo + dice(20) }); };

test('the tables in the code are the tables on the page of rules', () => {
  const page = readFileSync(new URL('../world/rules.md', import.meta.url), 'utf8'), table = (name: string): number[][] => {
    const rows = page.split(`*${name}*`)[1]!.split('\n').filter(l => /^\| (Light|Medium|Heavy) \|/.test(l)).slice(0, 3); return rows.map(r => r.split('|').slice(2, 5).map(Number));
  };
  const code = (t: Record<string, Record<string, number>>): number[][] => sizes.map(a => sizes.map(b => t[a]![b]!));
  assert.deepEqual(table('Landing behind a landing'), code(SAME_RUNWAY.landing.landing)); assert.deepEqual(table('Take-off behind a landing'), code(SAME_RUNWAY.landing['take-off']));
  assert.deepEqual(table('Take-off behind a take-off'), code(SAME_RUNWAY['take-off']['take-off'])); assert.deepEqual(table('Landing behind a take-off'), code(SAME_RUNWAY['take-off'].landing));
  assert.deepEqual(table('Crossing'), code(CROSSING));
});
test('whatever the board calls room keeps every gap, at the worst end of both windows', () => {
  for (let round = 0; round < 3000; round++) {
    const others = Array.from({ length: 6 }, (_, i) => any(`p${i}`, dice(1500))), want = any('x', 0), width = want.hi - want.lo, r = firstRoom(want, dice(600), width, others), mine = { ...want, lo: r.at, hi: r.at + width };
    for (const o of others) {
      const first = mine.lo + mine.hi < o.lo + o.hi ? mine : o, second = first === mine ? o : mine;
      assert.ok(second.lo - first.hi >= gap(first, second), `${JSON.stringify(first)} ${JSON.stringify(second)}`); assert.ok(fits(mine, o)); assert.equal(short(mine, o), 0);
    }
  }
});
test('it finds the first room, not a later one', () => {
  for (let round = 0; round < 400; round++) {
    const others = Array.from({ length: 5 }, (_, i) => any(`p${i}`, dice(900))), want = any('x', 0), width = want.hi - want.lo, from = dice(300), r = firstRoom(want, from, width, others);
    for (let t = from; t < r.at; t++) assert.ok(others.some(o => !fits({ ...want, lo: t, hi: t + width }, o)), `there was room at ${t}, not only at ${r.at}`);
  }
});
test('a take-off behind a landing waits until the plane in front has left, and we have heard it', () => {
  const landing = slot('a', 100, { size: 'heavy' }), r = firstRoom({ id: 'b', kind: 'take-off', size: 'heavy', runway: '27' }, 100, 20, [landing]);
  assert.ok(r.at - 29 > 104 + 70, 'the word is said 29 seconds before the roll');
  assert.equal(r.after?.id, 'a');
});

// ---- the order

const sight = new Sight();
function waiting(id: string, asked: number, more: Partial<Waiting> & { runway?: Runway; from?: number; size?: 'light' | 'medium' | 'heavy'; slot?: [number, number] } = {}): Waiting {
  sight.hear(report({ kind: more.slot ? 'departure' : 'arrival', at: asked, flight: id, size: more.size ?? 'medium', hold: 'ALDER', fuel: 80, ...(more.slot ? { slot: more.slot } : {}) }), asked);
  const plane = sight.planes.get(id)!;
  return { plane, rank: 4, by: Infinity, wishes: [{ runway: more.runway ?? '27', from: more.from ?? 1000, width: 4, now: 1000, no: null, doubt: 0 }], ...more };
}
const ids = (o: Waiting[]): string => o.map(w => w.plane.id).join(' ');

test('the order: emergencies, low fuel, slots, then who has waited longest', () => {
  const o = new Order().arrange([waiting('late', 300), waiting('early', 100), waiting('slot', 400, { rank: 3 }), waiting('low', 500, { rank: 1 }), waiting('sick', 600, { rank: 0 })], [], 900);
  assert.equal(ids(o), 'sick low slot early late');
});
test('small behind heavy costs time, so the order may change inside the last group', () => {
  const planes = ['a', 'b', 'c', 'd'].map((id, i) => waiting(`mix ${id}`, 800 + i, { size: i % 2 ? 'light' : 'heavy' })), order = new Order(), before = seatAll(planes, []);
  const last = (s: Map<string, { at: number }>): number => Math.max(...[...s.values()].map(x => x.at)), after = order.seats(order.arrange(planes, [], 900), []);
  assert.ok(last(after) < last(before) - 60, `${last(before)} before, ${last(after)} after`);
});
test('the order stays as it was as long as nothing speaks against it', () => {
  const order = new Order(), all = Array.from({ length: 9 }, (_, i) => waiting(`stay ${i}`, 100 + 7 * i, { size: i % 2 ? 'light' : 'heavy' })); let last = ids(order.arrange(all, [], 1000));
  assert.notEqual(last, all.map(w => w.plane.id).join(' '), 'it did change places');
  assert.equal(ids(order.arrange([...all].reverse(), [], 1001)), last, 'also in the seconds in which it is not thinking about it');
  for (let now = 1010; now < 1400; now += 10) { const next = ids(order.arrange([...all].reverse(), [], now)); if (now > 1050) assert.equal(next, last); last = next; }
});
test('who would lose his slot moves up', () => {
  const others = Array.from({ length: 4 }, (_, i) => waiting(`other ${i}`, 100 + i)), slotted = waiting('slotted', 500, { slot: [1000, 1180], kind: 'take-off' } as never), order = new Order();
  const seats = order.seats(order.arrange([...others, slotted], [], 900), []); assert.ok(seats.get('slotted')!.at + 2 <= 1180, `it is planned for ${seats.get('slotted')!.at}`);
});
test('a plane that would land with too little fuel goes ahead of a sick passenger with an hour of fuel', () => {
  const order = new Order(), sick = waiting('sick one', 100, { rank: 0, size: 'heavy' }), low = waiting('thirsty', 200, { rank: 1, by: 1050 });
  assert.equal(ids(order.arrange([sick, low], [], 900)), 'thirsty sick one');
  assert.equal(ids(new Order().arrange([sick, { ...low, by: 2000 }], [], 900)), 'sick one thirsty', 'and only then');
});
test('one hole and two planes low on fuel: it goes to the one who is worse off, even if that makes both of them late', () => {
  const wall = Array.from({ length: 6 }, (_, i) => slot(`wall ${i}`, 1090 + 80 * i)), worse = waiting('worse', 100, { rank: 1, by: 990 }), other = waiting('other', 200, { rank: 1, by: 1010 });
  assert.equal(ids(new Order().arrange([worse, other], wall, 900)), 'worse other');
});
test('a seat is kept through small changes, but not by a plane that is low on fuel', () => {
  const w = waiting('kept', 100, { from: 1000 }), wall = slot('wall', 1500), kept = new Map([['kept', { runway: '27' as const, at: 1412 }]]);
  const tight = 1500 - 80 - 4 - 2; // two seconds to spare, not four
  const now = { ...w, wishes: [{ ...w.wishes[0]!, from: tight }] };
  assert.ok(seat(now, [wall])!.at > 1500, 'a new plane does not get this hole'); assert.equal(seat(now, [wall], kept)!.at, tight, 'the one who had it keeps it');
  assert.ok(seat({ ...now, rank: 1 }, [wall], kept)!.at > 1500);
});
test('a plane changes the runway only for half a minute or more', () => {
  const wish = (runway: Runway, from: number) => ({ runway, from, width: 4, now: 1000, no: null, doubt: 0 }), w = waiting('two ends', 100), kept = new Map([['two ends', { runway: '15' as const, at: 1100 }]]);
  assert.equal(seat({ ...w, wishes: [wish('27', 1080), wish('15', 1100)] }, [], kept)!.wish.runway, '15');
  assert.equal(seat({ ...w, wishes: [wish('27', 1060), wish('15', 1100)] }, [], kept)!.wish.runway, '27');
  assert.equal(seat({ ...w, wishes: [wish('27', 1080), wish('15', 1100)] }, [])!.wish.runway, '27', 'without a seat, the earlier one');
});

// ---- the list on the screen

const line = (flight: string, at: number, more: Partial<Line> = {}): Line => ({ flight, word: 'approach', runway: '27', at, ready: false, why: '', needsYes: false, urgent: false, ...more });
test('the list does not dance when two times move by a few seconds', () => {
  const list = new List(), order = (l: Line[]): string => l.map(x => x.flight).join(' ');
  assert.equal(order(list.arrange([line('a', 100), line('b', 105)], 50)), 'a b');
  assert.equal(order(list.arrange([line('a', 108), line('b', 101)], 51)), 'a b'); assert.equal(order(list.arrange([line('a', 101), line('b', 109)], 52)), 'a b');
  assert.equal(order(list.arrange([line('a', 140), line('b', 109)], 53)), 'b a', 'more than a quarter of a minute is a reason');
});
test('red lines come first, and a plane without a time comes last but is there', () => {
  const out = new List().arrange([line('waits', 0, { word: 'wait', runway: null }), line('soon', 60), line('red', 90, { urgent: true })], 50);
  assert.deepEqual(out.map(l => l.flight), ['red', 'soon', 'waits']);
});
