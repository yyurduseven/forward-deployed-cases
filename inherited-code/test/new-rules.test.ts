// Two things the code had never heard of: closed days, and events that were counted before the repair.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MemoryStore } from '../src/index.ts';
import * as before from '../before/src/index.ts';
import { at, setup, withCode } from './helper.ts';

test('closed on Thanksgiving, Christmas Day and New Year\'s Day, open on every other holiday', async () => {
  const { app, request, paid } = setup();
  for (const day of ['2026-11-26', '2026-12-25', '2027-01-01', '2027-11-25']) {
    assert.deepEqual(await app.freeSlots('canal-2', day), [], day);
    await assert.rejects(app.book(request(`${day}T19:00`)), withCode('closed'));
  }
  const b = await paid('2026-11-25T19:00');
  await assert.rejects(app.moveBooking(b.id, { roomId: 'canal-2', start: '2026-11-26T19:00' }), withCode('closed'));
  for (const day of ['2026-11-19', '2026-11-27', '2026-12-24', '2026-12-26', '2026-12-31', '2027-07-04', '2027-11-18']) assert.ok((await app.freeSlots('canal-2', day)).length > 0, day);
});

test('both days on which the clocks change have the right starts', async () => {
  const { app } = setup('2026-03-01T09:00');
  for (const day of ['2026-03-08', '2026-11-01']) {
    const slots = await app.freeSlots('canal-2', day);
    assert.deepEqual([slots[0], slots.at(-1), slots.length], [`${day}T10:00`, `${day}T21:00`, 23]);
  }
});

test('on the day the clocks change, what is booked is what the page leaves out', async () => {
  const { app } = setup('2026-10-20T09:00');
  await app.book({ roomId: 'canal-2', start: '2026-11-01T14:00', minutes: 60, band: 'x', phone: '555-0142' });
  const slots = await app.freeSlots('canal-2', '2026-11-01'), all = Array.from({ length: 23 }, (_, i) => `2026-11-01T${String(10 + (i >> 1))}:${i % 2 ? '30' : '00'}`);
  assert.deepEqual(all.filter(s => !slots.includes(s)), ['2026-11-01T13:30', '2026-11-01T14:00', '2026-11-01T14:30']);
});

test('the same event with a new delivery is not handled again, not even a declined card', async () => {
  const { app, event, request, lines } = setup(), b = await app.book(request('2026-11-18T19:00')), e = event('payment.failed', b.id, b.priceCents);
  await app.cardEvent(e); await app.cardEvent({ ...e, delivery: 'again' });
  assert.equal(lines.filter(l => l.op === 'cardDeclined').length, 1);
});

test('a refund that the old code counted is not counted again either', async () => {
  const store = new MemoryStore(), { app, event, paid, clock } = setup('2026-11-10T09:00', { store }), b = await paid('2026-11-18T19:00');
  await app.cancelBooking(b.id, 'band'); clock.advance(60_000);
  const e = event('refund.succeeded', b.id, b.priceCents);
  await store.addToLedger({ id: 'l-old', kind: 'refund', bookingId: b.id, houseId: 'canal', cents: b.priceCents, at: e.at });
  await app.cardEvent(e);
  assert.equal((await app.monthReport('2026-11')).netCents, 0);
});

test('the payment event again after a late cancellation: no money goes out', async () => {
  const { app, clock, event, request, refunds } = setup(), b = await app.book(request('2026-11-18T19:00')), e = event('payment.succeeded', b.id, b.priceCents);
  await app.cardEvent(e); clock.set(at('2026-11-18T18:00')); await app.cancelBooking(b.id, 'band');
  await app.cardEvent({ ...e, delivery: 'again' });
  assert.deepEqual([refunds, (await app.getBooking(b.id))!.refund], [[], null]);
});

test('an event that the old code counted is not counted again after the repair', async () => {
  const store = new before.MemoryStore(), clock = before.settableClock(at('2026-11-10T09:00'));
  const old = before.createApp({ store, clock, provider: { createPayment: async () => ({ payUrl: '' }), refund: async () => {} }, messages: { send: async () => {} } });
  const b = await old.book({ roomId: 'canal-2', start: '2026-11-18T19:00', minutes: 120, band: 'x', phone: '555-0142' });
  const e = { id: 'ev', delivery: 'one', type: 'payment.succeeded' as const, reference: b.id, amountCents: b.priceCents, at: clock.now() };
  await old.cardEvent(e);
  const { app } = setup('2026-11-10T10:00', { store: store as unknown as MemoryStore });
  await app.cardEvent({ ...e, delivery: 'two' });
  assert.equal((await app.monthReport('2026-11')).netCents, b.priceCents);
});
