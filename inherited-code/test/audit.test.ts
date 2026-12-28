// The list of who was wronged. The damage is made with the old code, and our tool has to find it.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import { DEFAULT_SETTINGS, audit, type Finding } from '../src/index.ts';
import { emptyData } from '../src/store.ts';
import { at } from './helper.ts';

const zone = DEFAULT_SETTINGS.zone;
async function damage() {
  const data = emptyData(), clock = before.settableClock(at('2026-11-02T09:00'));
  let down = false, n = 0;
  const app = before.createApp({ clock, store: new before.MemoryStore(data as ConstructorParameters<typeof before.MemoryStore>[0]), provider: { createPayment: async () => ({ payUrl: '' }), refund: async () => { if (down) throw new Error('503'); } }, messages: { send: async () => {} } });
  const pay = (id: string, cents: number, type: 'payment.succeeded' | 'refund.succeeded' = 'payment.succeeded') => app.cardEvent({ id: `e${++n}`, delivery: `d${n}`, type, reference: id, amountCents: cents, at: clock.now() });
  const paid = async (roomId: string, start: string, minutes = 120) => { const b = await app.book({ roomId, start, minutes, band: 'Secret Name', phone: '555-0142' }); await pay(b.id, b.priceCents); clock.advance(1000); return b; };
  return { data, clock, app, pay, paid, fail: (x: boolean) => { down = x; }, find: (now: string) => audit(data, at(now), zone) };
}
const short = (f: Finding[]) => f.map(x => [x.kind, x.booking, x.cents]);

test('nothing to find if nothing went wrong', async () => {
  const w = await damage();
  await w.paid('canal-2', '2026-11-10T19:00');
  const b = await w.paid('canal-3', '2026-11-11T19:00'); await w.app.cancelBooking(b.id, 'band'); await w.pay(b.id, b.priceCents, 'refund.succeeded');
  const hold = await w.app.book({ roomId: 'canal-4', start: '2026-11-12T19:00', minutes: 60, band: 'x', phone: '555-0101' }); await w.app.cancelBooking(hold.id, 'band');
  assert.deepEqual(w.find('2026-11-21T09:00'), []);
});

test('a refund that never went out, and one that the band never got from us', async () => {
  const w = await damage(), a = await w.paid('canal-2', '2026-11-10T19:00'), pipe = await w.paid('depot-2', '2026-11-10T19:00');
  w.fail(true); await w.app.cancelBooking(a.id, 'band'); w.fail(false);
  w.clock.set(at('2026-11-10T18:20')); await w.app.cancelBooking(pipe.id, 'house');
  assert.deepEqual(short(w.find('2026-11-21T09:00')), [['refund-lost', a.id, 5280], ['refund-to-check', pipe.id, pipe.priceCents]]);
});

test('an event counted twice, an evening at the price of Mill Yard, and four hours without the discount', async () => {
  const w = await damage(), a = await w.app.book({ roomId: 'canal-2', start: '2026-11-10T19:00', minutes: 120, band: 'x', phone: '555-0142' });
  const e = { id: 'e', type: 'payment.succeeded' as const, reference: a.id, amountCents: a.priceCents, at: w.clock.now() };
  await w.app.cardEvent({ ...e, delivery: '1' }); await w.app.cardEvent({ ...e, delivery: '2' });
  const four = await w.paid('canal-1', '2026-11-11T12:00', 240);
  await w.app.quote({ roomId: 'mill-3', start: '2026-11-10T19:00', minutes: 60 });
  const dear = await w.paid('canal-2', '2026-11-12T19:00');
  assert.deepEqual(short(w.find('2026-11-21T09:00')).sort(), [['counted-twice', a.id, 5280], ['paid-too-much', dear.id, 440], ['paid-too-much', four.id, 720]].sort());
});

test('two bands in one room, and an evening sold for Thanksgiving', async () => {
  const w = await damage(), a = await w.paid('canal-3', '2026-11-24T12:00'), place = { roomId: 'canal-1', start: '2026-11-25T12:00' };
  const [, b] = await Promise.all([w.app.moveBooking(a.id, place), w.app.book({ ...place, minutes: 120, band: 'x', phone: '555-0101' })]);
  await w.pay(b.id, b.priceCents);
  const holiday = await w.paid('canal-2', '2026-11-26T12:00');
  const found = w.find('2026-11-21T09:00');
  assert.deepEqual(found.map(f => f.kind).sort(), ['holiday', 'two-bands']);
  assert.equal(found.find(f => f.kind === 'holiday')!.booking, holiday.id);
  assert.ok(!JSON.stringify(found).includes('Secret') && !JSON.stringify(found).includes('555-'));
});

test('a booking that was moved keeps its old price, and nobody is on the list for that', async () => {
  const w = await damage(), big = await w.paid('canal-5', '2026-11-24T12:00'), late = await w.paid('canal-1', '2026-11-24T19:00');
  await w.app.moveBooking(big.id, { roomId: 'canal-1', start: '2026-11-24T12:00' });
  await w.app.moveBooking(late.id, { roomId: 'canal-1', start: '2026-11-24T16:00' });
  assert.deepEqual(w.find('2026-11-21T09:00').filter(f => f.kind === 'paid-too-much'), []);
});

test('a lost refund is on the list, however far away the rehearsal is', async () => {
  const w = await damage(), b = await w.paid('canal-2', '2027-01-20T12:00');
  w.fail(true); await w.app.cancelBooking(b.id, 'band');
  assert.deepEqual(short(w.find('2026-11-21T09:00')), [['refund-lost', b.id, b.priceCents]]);
});

test('too dear, and then half of it back: the band is owed the other half of the difference', async () => {
  const w = await damage(); await w.app.quote({ roomId: 'mill-3', start: '2026-11-10T19:00', minutes: 60 });
  const b = await w.paid('canal-2', '2026-11-12T19:00'); w.clock.set(at('2026-11-12T09:00')); await w.app.cancelBooking(b.id, 'band'); await w.pay(b.id, b.priceCents / 2, 'refund.succeeded');
  assert.deepEqual([b.priceCents, ...short(w.find('2026-11-21T09:00')).flat()], [5720, 'paid-too-much', b.id, 220]);
});

test('the payment event came again after the cancellation, and the old code sent all the money back', async () => {
  const w = await damage(), a = await w.app.book({ roomId: 'canal-2', start: '2026-11-10T12:00', minutes: 120, band: 'x', phone: '555-0142' }), e = { id: 'e', type: 'payment.succeeded' as const, reference: a.id, amountCents: a.priceCents, at: w.clock.now() };
  await w.app.cardEvent({ ...e, delivery: '1' });
  w.clock.set(at('2026-11-10T11:00')); assert.equal((await w.app.cancelBooking(a.id, 'band')).refund, null, 'one hour before: nothing is due');
  await w.app.cardEvent({ ...e, delivery: '2' });
  assert.equal((await w.app.getBooking(a.id))!.refund?.cents, 4400);
  assert.deepEqual(short(w.find('2026-11-21T09:00')), [['counted-twice', a.id, 4400], ['refund-lost', a.id, 4400]], 'ordered, but the card company has not said that it went');
  await w.pay(a.id, 4400, 'refund.succeeded');
  assert.deepEqual(short(w.find('2026-11-21T09:00')), [['counted-twice', a.id, 4400], ['refund-to-check', a.id, 4400]]);
});

test('the payment event came twice, and then the refund was refused: the band is still owed all of it', async () => {
  const w = await damage(), a = await w.app.book({ roomId: 'canal-2', start: '2026-11-10T12:00', minutes: 120, band: 'x', phone: '555-0142' }), e = { id: 'e', type: 'payment.succeeded' as const, reference: a.id, amountCents: a.priceCents, at: w.clock.now() };
  await w.app.cardEvent({ ...e, delivery: '1' }); await w.app.cardEvent({ ...e, delivery: '2' });
  w.fail(true); await w.app.cancelBooking(a.id, 'band');
  assert.deepEqual(short(w.find('2026-11-21T09:00')), [['counted-twice', a.id, 4400], ['refund-lost', a.id, 4400]]);
});
