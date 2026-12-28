import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, setup, withCode } from './helper.ts';

test('a new booking is held and comes with an address to pay', async () => {
  const { app, request } = setup();
  const made = await app.book(request('2026-11-18T19:00'));
  assert.equal(made.status, 'held');
  assert.equal(made.end, '2026-11-18T21:00');
  assert.equal(made.doorCode, null);
  assert.match(made.payUrl, new RegExp(made.id));
});

test('a room can not be booked twice, but back to back is fine', async () => {
  const { app, request } = setup();
  await app.book(request('2026-11-18T19:00'));
  await assert.rejects(app.book(request('2026-11-18T20:00')), withCode('taken'));
  await app.book(request('2026-11-18T17:00'));
  await app.book(request('2026-11-18T21:00'));
});

test('two bands at the same moment, only one gets the room', async () => {
  const { app, request } = setup();
  const answers = await Promise.allSettled([
    app.book(request('2026-11-18T19:00')),
    app.book(request('2026-11-18T19:30')),
  ]);
  assert.deepEqual(answers.map((a) => a.status).sort(), ['fulfilled', 'rejected']);
});

test('bookings have to fit into the opening hours', async () => {
  const { app, request } = setup();
  await app.book(request('2026-11-18T21:00'));
  await assert.rejects(app.book(request('2026-11-19T21:30')), withCode('closed'));
  await assert.rejects(app.book(request('2026-11-19T09:00')), withCode('closed'));
  // The Depot is closed on Mondays
  const depot = request('2026-11-16T18:00', { roomId: 'depot-1' });
  await assert.rejects(app.book(depot), withCode('closed'));
});

test('free slots leave out what is booked', async () => {
  const { app, request } = setup();
  await app.book(request('2026-11-18T12:00'));
  const slots = await app.freeSlots('canal-2', '2026-11-18');
  assert.ok(slots.length > 0);
  assert.ok(slots.includes('2026-11-18T11:00'));
  assert.ok(!slots.includes('2026-11-18T12:30'));
  assert.ok(slots.includes('2026-11-18T14:00'));
});

test('free slots follow a booking and a cancellation', async () => {
  const { app, paid } = setup();
  assert.ok((await app.freeSlots('canal-2', '2026-11-18')).includes('2026-11-18T19:00'));
  const booking = await paid('2026-11-18T19:00');
  assert.ok(!(await app.freeSlots('canal-2', '2026-11-18')).includes('2026-11-18T19:00'));
  await app.cancelBooking(booking.id, 'band');
  assert.ok((await app.freeSlots('canal-2', '2026-11-18')).includes('2026-11-18T19:00'));
});

test('a hold that nobody pays runs out after 15 minutes', async () => {
  const { app, clock, request } = setup();
  const made = await app.book(request('2026-11-18T19:00'));
  clock.advance(14 * 60_000);
  assert.equal(await app.releaseHolds(), 0);
  clock.advance(60_000);
  assert.equal(await app.releaseHolds(), 1);
  assert.equal((await app.getBooking(made.id))?.status, 'expired');
  await app.book(request('2026-11-18T19:00'));
});

test('a booking can be moved to another room and time', async () => {
  const { app, paid } = setup();
  const booking = await paid('2026-11-18T19:00');
  assert.match(booking.doorCode, /^\d{5}$/);
  const moved = await app.moveBooking(booking.id, { roomId: 'canal-4', start: '2026-11-19T12:00' });
  assert.equal(moved.roomId, 'canal-4');
  assert.equal(moved.end, '2026-11-19T14:00');
  assert.equal(moved.priceCents, booking.priceCents);
  assert.equal(moved.doorCode, booking.doorCode);
});

test('a booking can not be moved onto another one or at the last moment', async () => {
  const { app, clock, paid } = setup();
  const first = await paid('2026-11-18T19:00');
  await paid('2026-11-18T19:00', { roomId: 'canal-3' });
  const onto = app.moveBooking(first.id, { roomId: 'canal-3', start: '2026-11-18T18:00' });
  await assert.rejects(onto, withCode('taken'));
  clock.set(at('2026-11-18T17:30'));
  const late = app.moveBooking(first.id, { roomId: 'canal-4', start: '2026-11-25T18:00' });
  await assert.rejects(late, withCode('too-late'));
});

test('canceling early gives everything back, later half, at the end nothing', async () => {
  for (const [now, percent] of [
    ['2026-11-17T18:00', 100],
    ['2026-11-18T10:00', 50],
    ['2026-11-18T18:00', 0],
  ] as const) {
    const { app, clock, paid, refunds } = setup();
    const booking = await paid('2026-11-18T19:00');
    clock.set(at(now));
    await app.cancelBooking(booking.id, 'band');
    const back = refunds.reduce((sum, refund) => sum + refund.amountCents, 0);
    assert.equal(back, (booking.priceCents * percent) / 100);
  }
});

test('when we cancel the band gets everything back', async () => {
  const { app, clock, paid, refunds } = setup();
  const booking = await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T09:00'));
  await app.cancelBooking(booking.id, 'house');
  assert.deepEqual(refunds, [{ reference: booking.id, amountCents: booking.priceCents }]);
});

test('a moved booking is canceled by the clock of its first start', async () => {
  const { app, clock, paid, refunds } = setup();
  const booking = await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T12:00'));
  await app.moveBooking(booking.id, { roomId: 'canal-2', start: '2026-12-02T19:00' });
  await app.cancelBooking(booking.id, 'band');
  assert.equal(refunds[0]?.amountCents, booking.priceCents / 2);
});
