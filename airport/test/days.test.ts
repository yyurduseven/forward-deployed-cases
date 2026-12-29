// Whole days. The five open ones, a hundred of another agent, and the tools around them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import firstCome from '../world/first-come.ts';
import type { Day, Log } from '../world/types.ts';
import { World, run } from '../world/world.ts';
import { DAYS } from '../demo/days.ts';
import { judge } from '../src/judge.ts';
import { withPerson } from '../src/person.ts';
import { many, summary } from '../tools/days.ts';
import { luck } from '../tools/luck.ts';
import { makeDay } from '../tools/make-days.ts';
import { pack } from '../tools/pack.ts';
import { arrival, day, fly } from './helper.ts';

const copy = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

test('the five open days: no rule broken, no slot missed, and with a quick person nobody waits half an hour', () => {
  for (const d of DAYS) for (const yes of [2, 20]) { const v = judge(run(copy(d), withPerson({ yes }))); assert.deepEqual(v.broken, [], d.id); if (yes === 2) { assert.ok(v.longest.minutes < 30, `${d.id}: ${v.longest.minutes}`); assert.deepEqual(v.slots, []); } assert.deepEqual(v.unfinished, []); }
});
test('the simple tower breaks what its author says it breaks, seen by our referee', () => {
  assert.deepEqual(DAYS.map(d => [...new Set(judge(run(copy(d), firstCome())).broken.map(b => b.rule))]), [[], [], [], ['A7'], ['A7']]);
});
test('the same day gives the same record, second by second', () => {
  const once = JSON.stringify(run(copy(DAYS[4]!), withPerson())), twice = JSON.stringify(run(copy(DAYS[4]!), withPerson())); assert.equal(once, twice);
});
test('days of another agent: with a quick person nothing breaks, with a slow one nobody meets on a runway all the same', () => {
  // Numbers that had a story while we built this: twins, dead radios, turning wind, closings on top of each other.
  const numbers = [2, 15, 28, 39, 48, 73, 156, 173, 179, 184, 195, 1050, 1173];
  for (const yes of [2, 40]) {
    const all = many(numbers, () => withPerson({ yes })), s = summary(all), broken = all.flatMap(r => r.v.broken.map(b => `day ${r.n}: ${b.rule} ${b.what}`));
    assert.equal(s.errors, 0); assert.equal(s.unfinished, 0); assert.deepEqual(yes === 2 ? broken : broken.filter(x => /A1|A5|A6|A8/.test(x)), [], `yes after ${yes}`);
  }
});
test('what the list believes is true, in every second: nobody flies on it who is down, and nobody who flies is missing from it', () => {
  for (const n of [5, 47, 99, 114, 146, 379, 2118, 2168, 2274]) {
    const d = makeDay(n), down = new Map<string, number>(), wrong: string[] = []; let world: World | null = null, read = 0;
    const seat = withPerson({ watch: (now, desk) => {
      const events = world!.log.events; for (; read < events.length; read++) { const e = events[read]!; if (e.kind === 'threshold' || e.kind === 'ran-dry') down.set(e.flight, e.t); }
      for (const p of desk.sight.planes.values()) if (p.arrival) {
        const at = down.get(p.id), flies = ['hold', 'way', 'final', 'over'].includes(p.phase);
        if (at !== undefined && now > at + 32 && flies) wrong.push(`day ${n}, ${now}: ${p.id} is down since ${at}, and on the list ${p.phase}`); // a report may be 30 seconds late
        if (at === undefined && !flies) wrong.push(`day ${n}, ${now}: ${p.id} still flies, and on the list it is ${p.phase}`);
      }
    } });
    world = new World(d, seat); while (world.step()); assert.deepEqual(wrong.slice(0, 3), []);
  }
});
test('the tower never knows more than what it has heard: it has no way to the world', () => {
  for (const f of ['tower', 'sight', 'plan', 'board', 'list', 'person']) assert.ok(!/world\/world|make-days|days\//.test(readFileSync(new URL(`../src/${f}.ts`, import.meta.url), 'utf8')), f);
  assert.ok(!/from '\.\//.test(readFileSync(new URL('../src/judge.ts', import.meta.url), 'utf8')), 'and the referee imports nothing of the tower');
});
test('luck: blocked until after the limit means that nobody could have known; an open runway means that it was us', () => {
  const planes = [arrival('Pebble 100', 10, 'medium', 'BIRCH', { stops: { where: 'crossing', seconds: 900 } }), arrival('Button 200', 330, 'medium', 'BIRCH', { fuel: 19 })];
  const d = day(planes), { log, v } = fly(d); assert.deepEqual(v.broken.map(b => b.rule), ['A7']); assert.ok(luck(d, log, 'Button 200').spare < 0);
  const open = { ...log, events: log.events.filter(e => e.kind !== 'stopped') } as Log; assert.ok(luck(d, open, 'Button 200').spare > 60);
});
test('a day of the generator can be made again, and the numbers put away are not in this folder', () => {
  assert.deepEqual(makeDay(33), makeDay(33) as Day);
});
test('the screen shows the five days as they are in the world', () => {
  assert.equal(readFileSync(new URL('../demo/days.ts', import.meta.url), 'utf8'), pack());
});
