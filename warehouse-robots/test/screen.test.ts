// What a visitor does to the hall on the screen. What the page says about it has to have happened, also the second time.
import assert from 'node:assert/strict';
import test from 'node:test';
import { World } from '../demo/demo.ts';
import { dayOf, mapOf } from './made.ts';

const hall = (name = 'day-2'): World => { const day = dayOf(name); return new World(day, mapOf(day.map), true); };
/** Goes on until it is so, and says after how many steps. */
const until = (w: World, so: () => boolean): number => { const from = w.floor.now; while (!so()) assert.ok(w.step(), 'the day is over, and it was never so'); return w.floor.now - from; };
const office = (w: World, id: string): string => w.ours!.sight.turtles.find(t => t.id === id)!.state;

test('a robot that is broken is broken at once for whoever stands there, and only later for the office', () => {
  const w = hall(); for (let i = 0; i < 60; i++) w.step();
  assert.equal(w.isBroken('R2'), false); assert.ok(w.breakDown('R2')); assert.equal(w.isBroken('R2'), true, 'already before the next step'); w.step(); assert.deepEqual([w.isBroken('R2'), office(w, 'R2')], [true, 'works']); assert.equal(w.isBroken('R1'), false);
  assert.ok(until(w, () => office(w, 'R2') === 'dead') > 5); assert.equal(w.isBroken('R2'), true);
});
test('it can be broken again after somebody has repaired it. Before, the page said so and nothing happened', () => {
  const w = hall(); for (let i = 0; i < 60; i++) w.step();
  for (let time = 1; time <= 3; time++) { assert.ok(w.breakDown('R2')); until(w, () => office(w, 'R2') === 'dead'); until(w, () => !w.isBroken('R2')); until(w, () => office(w, 'R2') === 'works'); assert.equal(w.floor.record.events.filter(e => e.kind === 'broke' && e.robot === 'R2').length, time); }
});
test('a second box can be left where somebody has cleared the first one', () => {
  // right in front of a table, where everybody has to go
  const w = hall(), at = '4,9', boxes = (): number => w.floor.record.events.filter(e => e.kind === 'cell-blocked' && `${e.x},${e.y}` === at).length; for (let i = 0; i < 10; i++) w.step();
  for (let time = 1; time <= 2; time++) { assert.ok(w.leaveBox(4, 9)); until(w, () => w.inTheWay.has(at)); assert.equal(w.inTheWay.get(at), 'a box'); assert.equal(boxes(), time); until(w, () => !w.inTheWay.has(at)); }
});
test('there are not endless boxes, and then it says no. A shelf and a wall are no place for one', () => {
  const w = hall(); let left = 0; while (w.leaveBox(2, 1)) left++; assert.equal(left, 4); assert.deepEqual([w.leaveBox(0, 0), w.leaveBox(3, 3)], [false, false]);
});
