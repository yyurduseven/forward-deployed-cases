// Slow, and the most important one: is it ninety percent if we say ninety percent?
import assert from 'node:assert/strict';
import test from 'node:test';
import { WORLDS, honest } from './worlds.ts';

test('worlds of our own: nine of ten truths are in the range, also where the boxes were not mixed', { timeout: 900_000 }, () => {
  let all = 0; for (const w of WORLDS) { const h = honest(w, 40, 5000); all += h.inside; assert.ok(h.inside >= 75, `${w.name}: only ${h.inside}`); assert.ok(h.wrong <= 13, `${w.name}: ${h.wrong} wrong decisions of 100`); } assert.ok(all / WORLDS.length >= 86 && all / WORLDS.length <= 97, `${all / WORLDS.length} of 100 on average`);
});
