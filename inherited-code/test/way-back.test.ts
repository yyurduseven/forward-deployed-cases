// If something goes wrong after a repair, the old code has to come back and read what the new one has written.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import { MemoryStore } from '../src/index.ts';
import { at, setup } from './helper.ts';

async function back(send: () => Promise<void>) {
  const store = new MemoryStore(), s = setup('2026-11-10T09:00', { store, messages: { send }, settings: { messageTimeout: 10 } }), b = await s.paid('2026-11-18T19:00');
  s.clock.set(at('2026-11-17T19:00')); await s.app.runReminders();
  let texts = 0;
  const old = before.createApp({ store: store as unknown as before.Store, clock: s.clock, provider: { createPayment: async () => ({ payUrl: '' }), refund: async () => {} }, messages: { send: async () => { texts++; } } });
  return { ...s, b, old, count: () => texts };
}

test('the old code reads our bookings, opens the door and cancels', async () => {
  const { old, b, clock } = await back(async () => {});
  assert.deepEqual(await old.getBooking(b.id), b);
  clock.set(at('2026-11-18T19:00'));
  assert.equal((await old.checkDoor({ houseId: 'canal', door: 'front', code: b.doorCode })).open, true);
  assert.equal((await old.cancelBooking(b.id, 'house')).status, 'canceled');
});

test('no text goes out a second time, whether it was sent or got no answer', async () => {
  for (const send of [async () => {}, () => new Promise<void>(() => {})]) { const { old, count } = await back(send); await old.runReminders(); assert.equal(count(), 0); }
});

test('what is lost on the way back: an event that we have counted, and that comes again, counts twice', async () => {
  const { old, app, b, event, request } = await back(async () => {}), c = await app.book(request('2026-11-19T12:00')), e = event('payment.succeeded', c.id, c.priceCents);
  await app.cardEvent(e); await old.cardEvent({ ...e, delivery: 'again' });
  assert.equal((await old.monthReport('2026-11')).netCents, b.priceCents + 2 * c.priceCents);
});
