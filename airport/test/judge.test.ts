// The referee, one rule after the other: one second too few is a break, exactly enough is not.
import assert from 'node:assert/strict';
import test from 'node:test';
import { STRIP, gap } from '../world/airport.ts';
import type { Runway, Use } from '../world/airport.ts';
import { judge } from '../src/judge.ts';
import { arrival, departure, ends, record, sizes } from './helper.ts';

type E = [number, string, Record<string, unknown>];
const rules = (list: E[], flights = [arrival('A', 0), arrival('B', 0)], tracks = {}): string[] => judge(record(flights, list, tracks)).broken.map(b => b.rule);

/** One use of a runway, with everything that belongs to a clean one. */
function use(id: string, u: Use, t: number, seconds = 1): E[] {
  const runway = u.runway;
  return u.kind === 'landing'
    ? [[0, 'on-final', { flight: id, runway }], [1, 'said', { command: { kind: 'land', flight: id, runway } }], [t, 'threshold', { flight: id, runway, fuel: 40 }], [t + seconds, 'vacated', { flight: id, runway }]]
    : [[0, 'at-line', { flight: id, runway }], [1, 'said', { command: { kind: 'take-off', flight: id, runway } }], [t - 1, 'enters', { flight: id, runway }], [t, 'rolls', { flight: id, runway }], [t + seconds, 'airborne', { flight: id, runway }]];
}
const possible = (u: Use): boolean => !(u.size === 'heavy' && STRIP[u.runway] === 'short');

test('A2 and A3: every pair of size, kind and direction, one second too few and exactly enough', () => {
  let pairs = 0;
  for (const a of sizes) for (const b of sizes) for (const ka of ['landing', 'take-off'] as const) for (const kb of ['landing', 'take-off'] as const) for (const ra of ends) for (const rb of ends) {
    const first: Use = { kind: ka, size: a, runway: ra }, second: Use = { kind: kb, size: b, runway: rb }; if (!possible(first) || !possible(second)) continue;
    const plane = (id: string, u: Use) => (u.kind === 'landing' ? arrival(id, 0, u.size) : departure(id, 0, u.size)), need = gap(first, second), flights = [plane('A', first), plane('B', second)];
    const rule = STRIP[ra] === STRIP[rb] ? 'A2' : 'A3'; pairs++;
    assert.deepEqual(rules([...use('A', first, 1000), ...use('B', second, 1000 + need)], flights), [], `${ka} ${a} ${ra}, then ${kb} ${b} ${rb}, after ${need}`);
    assert.deepEqual(rules([...use('A', first, 1000), ...use('B', second, 1000 + need - 1)], flights), [rule], `${ka} ${a} ${ra}, then ${kb} ${b} ${rb}, after ${need - 1}`);
  }
  assert.ok(pairs > 300, `${pairs} pairs`);
});

test('A2: a plane that goes around over the runway counts like a landing', () => {
  const over: E[] = [[1000, 'over', { flight: 'A', runway: '27', reason: 'told' }]], b: Use = { kind: 'landing', size: 'medium', runway: '27' };
  assert.deepEqual(rules([...over, ...use('B', b, 1079)]), ['A2']);
  assert.deepEqual(rules([...over, ...use('B', b, 1080)]), []);
});
test('A2: who goes around behind a plane that has landed is not too close to it', () => {
  assert.deepEqual(rules([...use('A', { kind: 'landing', size: 'medium', runway: '27' }, 1000), [1040, 'over', { flight: 'B', runway: '27', reason: 'not-free' }]]), []);
});
test('A1: nobody comes onto a runway while somebody is on it', () => {
  const a: Use = { kind: 'landing', size: 'medium', runway: '27' }, b: Use = { kind: 'take-off', size: 'medium', runway: '27' }, planes = [arrival('A', 0), departure('B', 0)];
  assert.deepEqual(rules([...use('A', a, 1000, 100), ...use('B', b, 1100)], planes), ['A1']);
  assert.deepEqual(rules([...use('A', a, 1000, 98), ...use('B', b, 1100)], planes), []);
});
test('A3: while a plane stands on the crossing, nobody uses the other runway', () => {
  const a: E[] = [...use('A', { kind: 'landing', size: 'light', runway: '27' }, 1000, 400), [1030, 'stopped', { flight: 'A', runway: '27', onCrossing: true }]], planes = [arrival('A', 0, 'light'), arrival('B', 0)];
  assert.deepEqual(rules([...a, ...use('B', { kind: 'landing', size: 'medium', runway: '15' }, 1200)], planes), ['A3']);
  assert.deepEqual(rules([...a, ...use('B', { kind: 'landing', size: 'medium', runway: '15' }, 1400)], planes), []);
  const exit: E[] = a.map(e => (e[1] === 'stopped' ? [e[0], e[1], { ...e[2], onCrossing: false }] : e));
  assert.deepEqual(rules([...exit, ...use('B', { kind: 'landing', size: 'medium', runway: '15' }, 1200)], planes), [], 'at the exit it is in nobody\'s way on the other runway');
});
test('A4: thirty seconds from hearing of the closing, not from the closing', () => {
  const shut = (heard: number): E[] => [[900, 'closed', { strip: 'long', reason: 'x' }], [heard, 'heard', { report: { kind: 'runway', strip: 'long', open: false, at: 900, id: 1, seconds: 600, reason: 'x' } }]], b: Use = { kind: 'landing', size: 'medium', runway: '27' };
  assert.deepEqual(rules([...shut(920), ...use('B', b, 950)]), []);
  assert.deepEqual(rules([...shut(920), ...use('B', b, 951)]), ['A4']);
  assert.deepEqual(rules([...shut(920), [940, 'opened', { strip: 'long', reason: 'x' }], ...use('B', b, 951)]), []);
  assert.deepEqual(rules([...shut(920), ...use('B', { ...b, runway: '15' }, 951)]), [], 'the other runway stays open');
});
test('A4: a runway that was closed twice is open after one opening', () => {
  const twice: E[] = [[900, 'closed', { strip: 'long', reason: 'x' }], [910, 'closed', { strip: 'long', reason: 'y' }], [915, 'heard', { report: { kind: 'runway', strip: 'long', open: false, at: 900, id: 1, seconds: 60, reason: 'x' } }], [916, 'heard', { report: { kind: 'runway', strip: 'long', open: false, at: 910, id: 2, seconds: 60, reason: 'y' } }], [1000, 'opened', { strip: 'long', reason: 'x' }]];
  assert.deepEqual(rules([...twice, ...use('B', { kind: 'landing', size: 'medium', runway: '27' }, 1200)]), []);
});
test('A5: the newest wind by the time at which it was measured, not by the time at which it was heard', () => {
  const wind = (t: number, at: number, from: number, knots: number): E => [t, 'heard', { report: { kind: 'wind', from, knots, at, id: t } }], b: Use = { kind: 'landing', size: 'medium', runway: '27' };
  const later = (list: E[]): E[] => [...list, [500, 'on-final', { flight: 'B', runway: '27' }], [600, 'said', { command: { kind: 'land', flight: 'B', runway: '27' } }], [700, 'threshold', { flight: 'B', runway: '27', fuel: 40 }], [750, 'vacated', { flight: 'B', runway: '27' }]];
  assert.equal(b.runway, '27');
  assert.deepEqual(rules(later([wind(10, 10, 90, 10)])), [], 'ten knots from behind is the limit, and allowed');
  assert.deepEqual(rules(later([wind(10, 10, 90, 11)])), ['A5']);
  assert.deepEqual(rules(later([wind(10, 10, 270, 11), wind(20, 5, 90, 11)])), [], 'the second one is older news');
});
test('A6: never the short runway for a heavy plane or for engine trouble, except on its final', () => {
  const sent = (list: E[], size: 'medium' | 'heavy' = 'medium') => rules(list, [arrival('A', 0, size)]);
  assert.deepEqual(sent([[10, 'said', { command: { kind: 'approach', flight: 'A', runway: '15' } }]], 'heavy'), ['A6']);
  const engine: E = [50, 'heard', { report: { kind: 'emergency', flight: 'A', what: 'engine', at: 50, id: 1 } }];
  assert.deepEqual(sent([engine, [60, 'said', { command: { kind: 'approach', flight: 'A', runway: '15' } }]]), ['A6']);
  assert.deepEqual(sent([engine, [60, 'said', { command: { kind: 'land', flight: 'A', runway: '15' } }]]), ['A6'], 'it was not on that final yet');
  assert.deepEqual(sent([[40, 'on-final', { flight: 'A', runway: '15' }], engine, [60, 'said', { command: { kind: 'land', flight: 'A', runway: '15' } }]]), [], 'it was on the final already');
});
test('A7: less than ten minutes of fuel counts once for each plane', () => {
  const planes = [arrival('A', 0)], track = (low: number) => ({ A: [[0, 0, 0, 12], [5, 0, 0, low], [10, 0, 0, low]] as [number, number, number, number][] });
  assert.deepEqual(rules([], planes, track(10)), []);
  assert.deepEqual(rules([], planes, track(9.99)), ['A7']);
});
test('A8: the clearance has to be for this plane, this runway and this final', () => {
  const b = { flight: 'B', runway: '27' }, land = (t: number, flight = 'B', runway: Runway = '27'): E => [t, 'said', { command: { kind: 'land', flight, runway } }], down: E[] = [[500, 'on-final', b], [700, 'threshold', { ...b, fuel: 40 }], [750, 'vacated', b]];
  assert.deepEqual(rules([...down, land(600)]), []);
  assert.deepEqual(rules(down), ['A8']);
  assert.deepEqual(rules([...down, land(600, 'A')]), ['A8'], 'for the other plane');
  assert.deepEqual(rules([...down, land(600, 'B', '09')]), ['A8'], 'for the other end');
  assert.deepEqual(rules([...down, land(400)]), ['A8'], 'before it was on the final');
});
test('A8: a clearance that he refused, did not hear, or gave back is none, and what he does next he does on somebody else\'s', () => {
  const b = { flight: 'B', runway: '27' }, take = { kind: 'take-off', ...b }, planes = [departure('A', 0), departure('B', 0)], go: E[] = [[100, 'at-line', b], [300, 'said', { command: take }], [900, 'enters', b], [920, 'rolls', b], [970, 'airborne', b]];
  assert.deepEqual(rules(go, planes), []);
  assert.deepEqual(rules([...go, [306, 'heard', { report: { kind: 'not-ready', flight: 'B', seconds: 60, reason: 'crew', at: 306, id: 1 } }]], planes), ['A8']);
  assert.deepEqual(rules([...go, [306, 'heard', { report: { kind: 'unable', flight: 'B', command: 'take-off', runway: '27', reason: 'wind', at: 306, id: 1 } }]], planes), ['A8']);
  assert.deepEqual(rules([...go, [300, 'missed', { flight: 'B', command: take }]], planes), ['A8']);
  assert.deepEqual(rules([...go, [300, 'misheard', { flight: 'B', by: 'A', command: take, as: take }]], planes), ['A8']);
  const back: E[] = [[400, 'said', { command: { kind: 'cancel', flight: 'B' } }]];
  assert.deepEqual(rules([...go, ...back, [404, 'heard', { report: { kind: 'readback', flight: 'B', command: 'cancel', at: 404, id: 1 } }]], planes), ['A8']);
  assert.deepEqual(rules([...go, ...back, [400, 'missed', { flight: 'B', command: back[0]![2]['command'] }]], planes), [], 'he did not hear the "cancel", so he still has what we gave him');
});
test('whose turn it was: an old "closed" does not shut a runway, low fuel begins once, and a plane that is back in its line waits again', () => {
  const turns = (list: E[], flights: Parameters<typeof record>[0]) => judge(record(flights, [[0, 'heard', { report: { kind: 'wind', from: 270, knots: 8, at: 0, id: 1 } }], ...list])).wrongTurns.length, called = (id: string, t: number): E => [t, 'called', { flight: id, fuel: 80 }], first = (t: number): E => [t, 'said', { command: { kind: 'approach', flight: 'A', runway: '27' } }];
  const sick: E[] = [called('A', 10), called('B', 20), [100, 'heard', { report: { kind: 'emergency', flight: 'B', what: 'engine', at: 100, id: 2 } }], first(900)], runway = (t: number, at: number, open: boolean): E => [t, 'heard', { report: { kind: 'runway', strip: 'long', open, at, id: t, seconds: 0, reason: 'x' } }], two = [arrival('A', 10), arrival('B', 20)];
  assert.equal(turns(sick, two), 1); assert.equal(turns([...sick, runway(501, 500, true), runway(509, 480, false)], two), 1);
  for (const t of [100, 325, 385]) assert.equal(turns([called('A', 10), called('C', 20), [321, 'heard', { report: { kind: 'fuel', flight: 'C', minutes: 14, at: 320, id: 5 } }], first(t)], [arrival('A', 10), arrival('C', 20, 'medium', 'ALDER', { fuel: 19 })]), 1, `at ${t}`);
  const line = (id: string): E => [100, 'at-line', { flight: id, runway: '27' }]; assert.equal(turns([line('D'), line('F'), [510, 'enters', { flight: 'D', runway: '27' }], [540, 'vacated', { flight: 'D', runway: '27' }], [700, 'said', { command: { kind: 'take-off', flight: 'F', runway: '27' } }]], [departure('D', 0, 'medium', { slot: [500, 1100] }), departure('F', 0)]), 1);
});
test('a plane with a dead radio is not judged for what nobody could tell it, everybody else is', () => {
  const b: Use = { kind: 'landing', size: 'medium', runway: '27' }, dead: E = [100, 'silent', { flight: 'A' }], down: E[] = [[500, 'on-final', { flight: 'A', runway: '27' }], [700, 'threshold', { flight: 'A', runway: '27', fuel: 40 }], [750, 'vacated', { flight: 'A', runway: '27' }]];
  assert.deepEqual(rules([dead, ...down]), []);
  assert.deepEqual(rules([dead, ...down, ...use('B', b, 770)]), ['A2'], 'the one behind it kept too little distance');
});
test('waiting is counted from the first call, less the best case, and points are added up', () => {
  const v = judge(record([departure('A', 100)], [[0, 'at-line', { flight: 'A', runway: '27' }], [1, 'said', { command: { kind: 'take-off', flight: 'A', runway: '27' } }], [879, 'enters', { flight: 'A', runway: '27' }], [880, 'rolls', { flight: 'A', runway: '27' }], [930, 'airborne', { flight: 'A', runway: '27' }], [600, 'slot-missed', { flight: 'A' }]]));
  assert.equal(v.longest.minutes, 10); assert.deepEqual(v.slots, ['A']); assert.equal(v.points, 25);
});
