import { test } from 'node:test';
import assert from 'node:assert/strict';
import { next, parse, report, spans, type Entry, type Kind } from './clock.ts';

const at = (m: number) => new Date(Date.UTC(2026, 0, 1, 10, m));
const run = (...events: [number, Kind, object?][]): Entry[] => {
  const log: Entry[] = [];
  for (const [m, e, arg] of events) log.push(next(log, e, at(m), arg));
  return log;
};

test('work and waiting are counted apart', () => {
  const r = report(run([0, 'start', { step: 2 }], [5, 'wait', { on: 'challenger' }], [8, 'resume'], [10, 'end']));
  assert.deepEqual(r.steps, [{ step: 2, rounds: 1, workMs: 7 * 60000, waitMs: 3 * 60000 }]);
});

test('ending while waiting counts the tail as waiting', () => {
  const r = report(run([0, 'start', { step: 2 }], [5, 'wait'], [8, 'end']));
  assert.equal(r.waitMs, 3 * 60000);
});

test('a step opened twice is two rounds, and the gap is in the elapsed time only', () => {
  const r = report(run([0, 'start', { step: 7 }], [4, 'end'], [10, 'start', { step: 7 }], [11, 'end']));
  assert.equal(r.steps[0]!.rounds, 2);
  assert.equal(r.workMs, 5 * 60000);
  assert.equal(r.elapsedMs, 11 * 60000);
});

test('a note does not change any duration', () => {
  const r = report(run([0, 'start', { step: 5 }], [3, 'note', { note: 'halfway' }], [6, 'end']));
  assert.equal(r.workMs, 6 * 60000);
});

test('the stretches keep their order and add up to the report', () => {
  const log = run([0, 'start', { step: 1 }], [2, 'wait', { on: 'customer' }], [5, 'resume'], [6, 'end'], [9, 'start', { step: 2 }], [10, 'end'], [10, 'start', { step: 1 }], [12, 'end']);
  assert.deepEqual(spans(log).map(s => [s.step, s.kind, s.ms / 60000]), [[1, 'work', 2], [1, 'wait', 3], [1, 'work', 1], [2, 'work', 1], [1, 'work', 2]]);
  const r = report(log);
  assert.equal(spans(log).reduce((n, s) => n + s.ms, 0), r.workMs + r.waitMs);
});

test('the log cannot be made to lie', () => {
  assert.throws(() => run([0, 'start', { step: 1 }], [1, 'start', { step: 2 }]), /still open/);
  assert.throws(() => run([0, 'end']), /no step is open/);
  assert.throws(() => run([5, 'start', { step: 1 }], [4, 'end']), /backwards/);
  assert.throws(() => run([0, 'start', { step: 11 }]), /1 to 10/);
  assert.throws(() => run([0, 'start', { step: 1 }], [1, 'resume']), /not waiting/);
});

test('a log line survives a round trip', () => {
  const log = run([0, 'start', { step: 1, note: 'a "quoted" note' }]);
  assert.deepEqual(parse(log.map(e => JSON.stringify(e)).join('\n') + '\n'), log);
});
