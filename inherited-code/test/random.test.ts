// Random weekends, see tools/weekends.ts. At the end four promises have to hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import * as now from '../src/index.ts';
import type { Lib } from '../demo/scenes.ts';
import { total } from '../tools/weekends.ts';

test('forty random weekends: no two bands in one room, the paper is the bank, the page is right, every refund arrives', async () => {
  assert.deepEqual(await total(now as unknown as Lib, 40), { twoBands: 0, paperAndBank: 0, wrongOnThePage: 0, refundsMissing: 0, stuck: 0 });
});

test('the same weekends on the old code, so that we know that this test can see something', async () => {
  const old = await total(before, 15);
  assert.ok(old.paperAndBank === 15 && old.wrongOnThePage > 100 && old.refundsMissing > 5, JSON.stringify(old));
});
