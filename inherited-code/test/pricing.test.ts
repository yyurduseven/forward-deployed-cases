import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setup, withCode } from './helper.ts';

const { app } = setup();
const quote = (start: string, minutes: number, roomId = 'canal-2', memberId?: string) =>
  app.quote({ roomId, start, minutes, ...(memberId ? { memberId } : {}) });

// 2026-11-18 is a Wednesday

test('a plain booking costs hours times price, half hours cost half', async () => {
  assert.equal((await quote('2026-11-18T12:00', 120)).totalCents, 4400);
  assert.equal((await quote('2026-11-18T12:00', 90)).totalCents, 3300);
});

test('evening bookings cost 20 % more', async () => {
  const { lines, totalCents } = await quote('2026-11-18T18:00', 120);
  assert.deepEqual(lines, [
    { label: 'Room', cents: 4400 },
    { label: 'Evening', cents: 880 },
  ]);
  assert.equal(totalCents, 5280);
});

test('weekend and evening both count from the room price', async () => {
  assert.equal((await quote('2026-11-21T19:00', 120)).totalCents, 4400 + 880 + 660);
});

test('a six hour booking gets the long booking discount', async () => {
  assert.equal((await quote('2026-11-18T10:00', 360)).totalCents, 13200 - 1320);
});

// This test said "above four hours" and expected 88.00. The rule says four hours or longer.
test('the long booking discount starts at four hours', async () => {
  assert.equal((await quote('2026-11-18T10:00', 210)).totalCents, 7700);
  assert.equal((await quote('2026-11-18T10:00', 240)).totalCents, 8800 - 880);
  assert.equal((await quote('2026-11-18T10:00', 270)).totalCents, 9900 - 990);
});

test('members pay less', async () => {
  const member = await app.addMember({ name: 'Ada', plan: 'regular', validUntil: '2026-12-31' });
  const plain = await quote('2026-11-18T12:00', 120);
  const cheaper = await quote('2026-11-18T12:00', 120, 'canal-2', member.id);
  assert.ok(cheaper.totalCents < plain.totalCents);
});

test('Mill Yard takes 30 % in the evening', async () => {
  assert.equal((await quote('2026-11-18T19:00', 120, 'mill-3')).totalCents, 4800 + 1440);
});

test('nobody can book twenty minutes or nine hours', async () => {
  await assert.rejects(quote('2026-11-18T12:00', 20), withCode('bad-request'));
  await assert.rejects(quote('2026-11-18T12:00', 540), withCode('bad-request'));
});
