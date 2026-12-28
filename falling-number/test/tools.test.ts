// The four tools, on made-up rows with a cause we planted ourselves.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { onset, pairs, scan, split, type Row } from '../src/drop.ts';
import { count, gap, range, rate } from '../src/rates.ts';
import { together } from '../src/together.ts';

interface R extends Row { kind: string; mark: boolean; color: string }
function dice(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
const close = (a: number, b: number, by: number, what = '') => assert.ok(Math.abs(a - b) <= by, `${what} ${a.toFixed(3)} should be within ${by} of ${b}`);

/** `p` decides how likely a row is solved. */
function rows(n: number, seed: number, make: (r: () => number, i: number) => Omit<R, 'solved' | 'at'> & { p: number; at?: number }): R[] {
  const r = dice(seed);
  return Array.from({ length: n }, (_, i) => { const { p, at, ...x } = make(r, i); return { ...x, at: at ?? i, solved: r() < p }; });
}
const plain = (r: () => number) => ({ kind: r() < .5 ? 'easy' : 'hard', mark: false, color: r() < .3 ? 'red' : 'blue' });

test('a share and its range', () => {
  assert.equal(rate({ n: 4, solved: 3 }), .75);
  assert.equal(rate({ n: 0, solved: 0 }), 0);
  const [lo, hi] = range({ n: 100, solved: 50 });
  close(lo, .404, .001); close(hi, .596, .001);
  assert.ok(range({ n: 10, solved: 5 })[1] - range({ n: 10, solved: 5 })[0] > hi - lo, 'small groups are less sure');
  close(gap({ n: 1000, solved: 700 }, { n: 1000, solved: 600 }), -4.69, .01);
});

describe('split', () => {
  test('its parts add up to the change', () => {
    const b = rows(4000, 1, r => ({ ...plain(r), p: .7 })), a = rows(3000, 2, r => ({ ...plain(r), p: .6 })), s = split(b, a, x => x.kind);
    close(s.mix + s.worse, s.change, 1e-9);
    close(s.change, (rate(count(a)) - rate(count(b))) * 100, 1e-9);
  });
  test('more difficult rows are mix, not worse results', () => {
    const make = (hard: number) => (r: () => number) => { const kind = r() < hard ? 'hard' : 'easy'; return { ...plain(r), kind, p: kind === 'hard' ? .3 : .8 }; };
    const s = split(rows(20000, 3, make(.2)), rows(20000, 4, make(.5)), x => x.kind);
    close(s.mix, -15, 1); close(s.worse, 0, 1);
  });
  test('worse results with the same rows are not mix', () => {
    const s = split(rows(20000, 5, r => ({ ...plain(r), p: .7 })), rows(20000, 6, r => ({ ...plain(r), p: .6 })), x => x.kind);
    close(s.worse, -10, 1); close(s.mix, 0, .3);
  });
  test('a group that is new has no result of its own to be worse than', () => {
    const b = rows(2000, 7, r => ({ ...plain(r), color: 'blue', p: .7 })), a = rows(2000, 8, r => ({ ...plain(r), p: .7 }));
    assert.equal(split(b, a, x => x.color).parts.find(p => p.key === 'red')!.worse, 0);
  });
});

test('scan puts the slice that was hit first, and leaves small ones out', () => {
  const b = rows(8000, 9, r => ({ ...plain(r), p: .7 })), a = rows(8000, 10, r => { const x = plain(r); return { ...x, p: x.color === 'red' && x.kind === 'hard' ? .2 : .7 }; });
  const columns = { kind: (r: R) => r.kind, color: (r: R) => r.color };
  assert.deepEqual([scan(b, a, columns)[0]!.part.key, scan(b, a, pairs(columns))[0]!.part.key], ['red', 'hard, red']);
  assert.equal(scan(b.slice(0, 90), a, columns).length, 0);
});

describe('onset', () => {
  test('finds the row at which a planted step began', () => {
    const o = onset(rows(6000, 21, (r, i) => ({ ...plain(r), p: i < 4500 ? .7 : .4 })))!;
    close(o.at, 4500, 40); assert.ok(o.from <= 4500 && o.to >= 4500 - 40); assert.ok(o.strength > 50);
  });
  test('sees no strong step where there is none', () => {
    for (let s = 30; s < 50; s++) assert.ok(onset(rows(4000, s, r => ({ ...plain(r), p: .7 })))!.strength < 9);
  });
  test('a handful of bad rows at the edge is not a step', () => {
    const o = onset(rows(2000, 23, (r, i) => ({ ...plain(r), p: i < 12 ? 0 : .7 })))!;
    assert.ok(o.at >= 50 && o.at <= 1950);
  });
  test('needs enough rows on both sides', () => assert.equal(onset(rows(60, 22, r => ({ ...plain(r), p: .5 }))), null));
});

describe('together', () => {
  // two changes at once. The first costs 20 points per row, the second nothing, but both sit on the same rows half of the time
  const world = (on: boolean, seed: number) => rows(20000, seed, r => { const x = plain(r), first = on && r() < .3, second = on && (first ? r() < .8 : r() < .2); return { ...x, mark: first, color: second ? 'red' : 'blue', p: (x.kind === 'hard' ? .5 : .8) - (first ? .2 : 0) }; });
  const b = world(false, 40), a = world(true, 41), suspects = [{ name: 'guilty', touched: (r: R) => r.mark }, { name: 'bystander', touched: (r: R) => r.color === 'red' }];
  test('the bystander is cleared, although alone it looks guilty', () => {
    assert.ok(together(b, a, [suspects[1]!], [r => r.kind])[0]!.low > 3, 'alone it looks guilty');
    const [guilty, bystander] = together(b, a, suspects, [r => r.kind]);
    close(guilty!.points, 6, .8); assert.ok(guilty!.low > 4.5 && guilty!.low < guilty!.points && guilty!.high > guilty!.points);
    assert.ok(bystander!.low < 0 && bystander!.high > 0);
  });
  test('a mark that sits on difficult rows is not blamed for their difficulty', () => {
    const f = (share: number, seed: number) => rows(40000, seed, r => { const x = plain(r), hard = x.kind === 'hard'; return { ...x, mark: hard ? r() < share : r() < share / 10, p: hard ? .4 : .8 }; });
    const old = f(.1, 17), now = f(.6, 18), run = (kinds: ((r: R) => string)[]) => together(old, now, [suspects[0]!], kinds)[0]!;
    assert.ok(run([]).low > 5, 'without a look at the kind of row it looks guilty');
    close(run([r => r.kind]).points, 0, .8, 'among its own kind it is innocent:');
  });
  test('a mark that helped comes out negative', () => assert.ok(together(world(true, 50), world(false, 51), suspects, [r => r.kind])[0]!.high < 0));
  test('its range is honest: a cause of nothing is called something in about one week of twenty', () => {
    let wrong = 0;
    for (let s = 0; s < 200; s++) { const make = (n: number, seed: number, share: number) => rows(n, seed, r => ({ ...plain(r), mark: r() < share, p: .7 })); const [e] = together(make(1500, 5000 + s, 0), make(700, 9000 + s, .4), [suspects[0]!], [r => r.kind]); if (e!.low > 0 || e!.high < 0) wrong++; }
    assert.ok(wrong >= 2 && wrong <= 22, `${wrong} of 200`);
  });
  test('a column that repeats another one does not break it', () => assert.ok(Number.isFinite(together(b, a, suspects, [r => r.kind, r => r.kind])[0]!.points)));
});

test('in a week in which nothing happened, nobody is found guilty', () => {
  let loud = 0;
  for (let s = 100; s < 130; s++) {
    const b = rows(8000, s, r => ({ ...plain(r), p: .7 })), a = rows(2700, s + 1000, r => ({ ...plain(r), p: .7 }));
    if (scan(b, a, { kind: r => r.kind, color: r => r.color }).some(x => Math.abs(x.part.gap) > 4)) loud++;
  }
  assert.equal(loud, 0);
});
