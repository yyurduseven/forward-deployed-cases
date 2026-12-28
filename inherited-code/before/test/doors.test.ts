import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, setup } from './helper.ts';

test('a code opens the front door and its own room', async () => {
  const { app, clock, paid } = setup();
  const { id, doorCode: code } = await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T19:05'));
  const yes = { open: true, bookingId: id };
  assert.deepEqual(await app.checkDoor({ houseId: 'canal', door: 'front', code }), yes);
  assert.deepEqual(await app.checkDoor({ houseId: 'canal', door: 'canal-2', code }), yes);
  const other = await app.checkDoor({ houseId: 'canal', door: 'canal-3', code });
  assert.deepEqual(other, { open: false, reason: 'wrong-room' });
});

test('a code is good a little before and a little after', async () => {
  const { app, clock, paid } = setup();
  const { doorCode: code } = await paid('2026-11-18T19:00');
  const front = async (time: string) => {
    clock.set(at(`2026-11-18T${time}`));
    return (await app.checkDoor({ houseId: 'canal', door: 'front', code })).open;
  };
  assert.equal(await front('18:30'), false);
  assert.equal(await front('19:00'), true);
  assert.equal(await front('21:15'), true);
  assert.equal(await front('21:16'), false);
});

test('codes do not work after a cancellation or in another house', async () => {
  const { app, clock, paid } = setup();
  const { id, doorCode: code } = await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T19:05'));
  const unknown = { open: false, reason: 'unknown-code' };
  assert.deepEqual(await app.checkDoor({ houseId: 'mill', door: 'front', code }), unknown);
  await app.cancelBooking(id, 'band');
  assert.deepEqual(await app.checkDoor({ houseId: 'canal', door: 'front', code }), unknown);
});
