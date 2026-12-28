import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, setup, withCode } from './helper.ts';

test('an event that comes twice counts once', async () => {
  const { app, event, request } = setup();
  const made = await app.book(request('2026-11-18T19:00'));
  const paid = event('payment.succeeded', made.id, made.priceCents);
  await app.cardEvent(paid);
  await app.cardEvent(paid);
  assert.equal((await app.monthReport('2026-11')).netCents, made.priceCents);
});

test('late money still gets the room if it is free', async () => {
  const { app, clock, event, request } = setup();
  const made = await app.book(request('2026-11-18T19:00'));
  clock.advance(20 * 60_000);
  await app.releaseHolds();
  await app.cardEvent(event('payment.succeeded', made.id, made.priceCents));
  assert.equal((await app.getBooking(made.id))?.status, 'paid');
});

test('late money goes back if somebody else has the room', async () => {
  const { app, clock, event, paid, refunds, request } = setup();
  const made = await app.book(request('2026-11-18T19:00'));
  clock.advance(20 * 60_000);
  await app.releaseHolds();
  await paid('2026-11-18T19:00');
  await app.cardEvent(event('payment.succeeded', made.id, made.priceCents));
  assert.equal((await app.getBooking(made.id))?.status, 'canceled');
  assert.deepEqual(refunds, [{ reference: made.id, amountCents: made.priceCents }]);
});

test('canceling works when the card provider is down', async () => {
  const { app, paid } = setup('2026-11-10T09:00', {
    provider: {
      createPayment: async () => ({ payUrl: 'https://pay.example/x' }),
      refund: async () => {
        throw new Error('503 from the card provider');
      },
    },
  });
  const booking = await paid('2026-11-18T19:00');
  const canceled = await app.cancelBooking(booking.id, 'band');
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.refund?.cents, booking.priceCents);
});

test('nothing is booked when no payment can be made', async () => {
  const { app, request } = setup('2026-11-10T09:00', {
    provider: {
      createPayment: async () => {
        throw new Error('503 from the card provider');
      },
      refund: async () => {},
    },
  });
  await assert.rejects(app.book(request('2026-11-18T19:00')), withCode('card-provider'));
  assert.ok((await app.freeSlots('canal-2', '2026-11-18')).includes('2026-11-18T19:00'));
});

test('the report counts money in the month in which it moved', async () => {
  const { app, clock, event, request } = setup('2026-11-30T23:50');
  const made = await app.book(request('2026-12-05T12:00'));
  clock.advance(15 * 60_000);
  const late = event('payment.succeeded', made.id, made.priceCents, { at: at('2026-11-30T23:55') });
  await app.cardEvent(late);
  assert.equal((await app.monthReport('2026-11')).netCents, made.priceCents);
  assert.equal((await app.monthReport('2026-12')).netCents, 0);
});
