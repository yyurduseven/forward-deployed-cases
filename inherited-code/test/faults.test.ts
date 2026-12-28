// Every fault twice: on the code as we got it, where it has to fail, and on ours.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import * as now from '../src/index.ts';
import { SCENES, type Lib } from '../demo/scenes.ts';

for (const scene of SCENES) {
  test(`${scene.title}: wrong before, right now`, async () => {
    // One of the faults stays in memory: after the scene at Mill Yard the old code charges 57.20 in all later scenes too.
    const old = await scene.run(before), ours = await scene.run(now as unknown as Lib);
    assert.equal(old.right, false, old.lines.join(' | '));
    assert.equal(ours.right, true, ours.lines.join(' | '));
  });
}

test('there are nine of them', () => assert.equal(new Set(SCENES.map(s => s.id)).size, 9));
