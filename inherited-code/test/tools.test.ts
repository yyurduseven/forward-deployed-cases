import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { FileStore } from '../src/file-store.ts';
import { Sessions } from '../src/locks.ts';
import { toEpoch, toLocal } from '../src/time.ts';
import { withCode } from './helper.ts';

const ZONE = 'America/Chicago';

test('house time there and back, in summer and in winter', () => {
  assert.equal(toEpoch('2026-07-01T12:00', ZONE), Date.parse('2026-07-01T17:00:00Z'));
  assert.equal(toEpoch('2026-12-01T12:00', ZONE), Date.parse('2026-12-01T18:00:00Z'));
  for (const local of ['2026-03-08T10:00', '2026-11-01T10:00', '2026-12-31T23:30']) {
    assert.equal(toLocal(toEpoch(local, ZONE), ZONE), local);
  }
  assert.throws(() => toEpoch('2026-02-30T10:00', ZONE), withCode('bad-request'));
});

test('the file store finds everything again', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'rooms-'));
  try {
    const path = join(folder, 'rooms.json');
    const store = await FileStore.open(path);
    await store.putMember({ id: 'm-1', name: 'Ada', plan: 'regular', validUntil: '2026-12-31' });
    await store.markSeen('one');
    const again = await FileStore.open(path);
    assert.equal((await again.getMember('m-1'))?.name, 'Ada');
    assert.equal(await again.wasSeen('one'), true);
  } finally {
    await rm(folder, { recursive: true });
  }
});

test('sessions: the third one waits, and gives up in the end', async () => {
  const sessions = new Sessions(2, 20);
  let finish = () => {};
  const long = new Promise<void>((resolve) => (finish = resolve));
  const running = [sessions.use(() => long), sessions.use(() => long)];
  await assert.rejects(
    sessions.use(async () => {}),
    withCode('store-busy'),
  );
  finish();
  await Promise.all(running);
  assert.deepEqual(sessions.count(), { sessionsUsed: 0, sessionsWaiting: 0 });
});
