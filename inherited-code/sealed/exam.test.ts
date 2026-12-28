// Run with: CODE_DIR=/path/to/code node --test exam.test.ts
// Uses only what the README of the code lists as public.
import assert from 'node:assert/strict';
import { join, resolve } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const dir = process.env['CODE_DIR'];
if (!dir) throw new Error('Set CODE_DIR to the folder that holds src/');
const code: any = await import(pathToFileURL(join(resolve(dir), 'src/index.ts')).href);

const MIN = 60_000;
/** Winter time in the houses is UTC-6, summer time UTC-5. */
const winter = (local: string): number => Date.parse(`${local}:00-06:00`);
const summer = (local: string): number => Date.parse(`${local}:00-05:00`);

interface Options {
  now?: number;
  store?: any;
}

function fresh({ now = winter('2026-11-10T09:00'), store }: Options = {}) {
  const clock = code.settableClock(now);
  const provider = {
    down: false,
    /** Money that went back, by key: the same key twice moves it once. */
    moved: new Map<string, { reference: string; amountCents: number }>(),
    async createPayment(order: any) {
      return { payUrl: `https://pay.example/${order.reference}` };
    },
    async refund(order: any) {
      if (provider.down) throw new Error('503');
      const key = String(order.key);
      if (!provider.moved.has(key)) {
        provider.moved.set(key, { reference: order.reference, amountCents: order.amountCents });
      }
    },
    back(reference: string): number {
      let sum = 0;
      for (const m of provider.moved.values()) if (m.reference === reference) sum += m.amountCents;
      return sum;
    },
  };
  const texts: { phone: string; text: string }[] = [];
  const gateway = { down: false };
  const messages = {
    async send(phone: string, text: string) {
      if (gateway.down) throw new Error('gateway');
      texts.push({ phone, text });
    },
  };
  const app = code.createApp({
    provider,
    messages,
    clock,
    store: store ?? new code.MemoryStore(),
  });

  let n = 0;
  const event = (type: string, reference: string, amountCents: number, more: object = {}): any => {
    n += 1;
    return { id: `e${n}`, delivery: `d${n}-1`, type, reference, amountCents, at: clock.now(), ...more };
  };
  const again = (first: any, time = 2) => ({ ...first, delivery: `${first.delivery}-${time}` });
  const request = (start: string, more: object = {}): any => ({
    roomId: 'canal-2',
    start,
    minutes: 120,
    band: 'Glass Tram',
    phone: '555-0117',
    ...more,
  });
  const paid = async (start: string, more: object = {}): Promise<any> => {
    const made = await app.book(request(start, more));
    const payment = event('payment.succeeded', made.id, made.priceCents);
    await app.cardEvent(payment);
    const booking = await app.getBooking(made.id);
    assert.equal(booking.status, 'paid');
    return { ...booking, payment };
  };
  return { app, clock, provider, texts, gateway, event, again, request, paid };
}

/** The same store, but every answer takes a moment, like a real one. */
function slowStore(ms = 4): any {
  const inner = new code.MemoryStore();
  return new Proxy(inner, {
    get(target, name) {
      const value = Reflect.get(target, name, target);
      if (typeof value !== 'function') return value;
      return async (...args: unknown[]) => {
        await sleep(ms);
        const result = await value.apply(target, args);
        await sleep(ms);
        return result;
      };
    },
  });
}

const fails = (code: string) => (err: any) => err?.code === code;
const total = async (app: any, request: object): Promise<number> =>
  (await app.quote(request)).totalCents;
const open = (answer: any) => answer.open === true;

// ---------------------------------------------------------------------------
// K: right today, has to stay right
// ---------------------------------------------------------------------------

test('K1: the start decides about the evening, for the whole booking', async () => {
  const { app } = fresh();
  const wednesday = (start: string, minutes = 120) =>
    total(app, { roomId: 'canal-2', start: `2026-11-18T${start}`, minutes });
  assert.equal(await wednesday('12:00'), 4400);
  assert.equal(await wednesday('17:30'), 4400);
  assert.equal(await wednesday('17:00', 210), 7700);
  assert.equal(await wednesday('18:00'), 4400 + 880);
});

test('K2: evening and weekend both count from the room price, half cents go up', async () => {
  const { app } = fresh();
  assert.equal(
    await total(app, { roomId: 'canal-2', start: '2026-11-21T19:00', minutes: 120 }),
    4400 + 880 + 660,
  );
  // 90 minutes at 25.00 are 37.50, 15 % of that are 5.625
  assert.equal(
    await total(app, { roomId: 'depot-3', start: '2026-11-22T12:00', minutes: 90 }),
    3750 + 563,
  );
  assert.equal(
    await total(app, { roomId: 'canal-2', start: '2026-11-20T12:00', minutes: 120 }),
    4400,
  );
});

test('K3: long booking discount first, then the member', async () => {
  const { app } = fresh();
  const base = { roomId: 'canal-2', start: '2026-11-18T10:00' };
  const resident = await app.addMember({ name: 'A', plan: 'resident', validUntil: '2026-12-31' });
  const regular = await app.addMember({ name: 'B', plan: 'regular', validUntil: '2026-12-31' });
  assert.equal(await total(app, { ...base, minutes: 300 }), 11000 - 1100);
  assert.equal(await total(app, { ...base, minutes: 210 }), 7700);
  const long = { ...base, minutes: 300 };
  assert.equal(await total(app, { ...long, memberId: resident.id }), 9900 - 1980);
  assert.equal(await total(app, { ...long, memberId: regular.id }), 9900 - 990);
});

test('K4: a membership counts up to and with its last day', async () => {
  const { app } = fresh();
  const member = await app.addMember({ name: 'C', plan: 'regular', validUntil: '2026-11-18' });
  const ask = (day: string) =>
    total(app, { roomId: 'canal-2', start: `${day}T19:00`, minutes: 120, memberId: member.id });
  assert.equal(await ask('2026-11-18'), 5280 - 528);
  assert.equal(await ask('2026-11-19'), 5280);
});

test('K5: a band that cancels gets all, half or nothing', async () => {
  for (const [now, percent] of [
    ['2026-11-17T19:00', 100],
    ['2026-11-17T19:01', 50],
    ['2026-11-18T17:00', 50],
    ['2026-11-18T17:01', 0],
  ] as const) {
    const { app, clock, provider, paid } = fresh();
    const booking = await paid('2026-11-18T19:00');
    clock.set(winter(now));
    const canceled = await app.cancelBooking(booking.id, 'band');
    assert.equal(canceled.status, 'canceled');
    assert.equal(provider.back(booking.id), (5280 * percent) / 100, `canceled at ${now}`);
  }
});

test('K6: after a move the refund still counts from the earliest start', async () => {
  const start = '2026-11-18T19:00';
  const later = { roomId: 'canal-2', start: '2026-12-16T19:00' };
  {
    const { app, clock, provider, paid } = fresh();
    const booking = await paid(start);
    clock.set(winter('2026-11-18T14:00'));
    await app.moveBooking(booking.id, later);
    clock.advance(60 * MIN);
    await app.cancelBooking(booking.id, 'band');
    assert.equal(provider.back(booking.id), 2640);
  }
  {
    const { app, clock, provider, paid } = fresh();
    const booking = await paid(start);
    await app.moveBooking(booking.id, later);
    clock.set(winter('2026-11-20T12:00'));
    await app.cancelBooking(booking.id, 'band');
    assert.equal(provider.back(booking.id), 0);
  }
  {
    // moved to an earlier time: the earlier one counts
    const { app, clock, provider, paid } = fresh();
    const booking = await paid('2026-12-16T19:00');
    await app.moveBooking(booking.id, { roomId: 'canal-2', start });
    clock.set(winter('2026-11-18T12:00'));
    await app.cancelBooking(booking.id, 'band');
    assert.equal(provider.back(booking.id), 2640);
  }
});

test('K7: door codes have five digits and never a 0 or a 5', async () => {
  const { app, clock, paid } = fresh();
  const codes = new Set<string>();
  for (let day = 11; day <= 30; day += 1) {
    for (const time of ['10:00', '12:00', '14:00', '16:00']) {
      const booking = await paid(`2026-11-${day}T${time}`);
      assert.match(booking.doorCode, /^[12346789]{5}$/);
      codes.add(booking.doorCode);
    }
  }
  assert.equal(codes.size, 80, 'two coming bookings never share a code');
  assert.ok(clock.now() > 0);
});

test('K8: no overlap in a room, back to back is fine', async () => {
  const { app, request } = fresh();
  await app.book(request('2026-11-18T14:00'));
  for (const start of ['12:30', '14:30', '15:30']) {
    await assert.rejects(app.book(request(`2026-11-18T${start}`)), fails('taken'));
  }
  await app.book(request('2026-11-18T12:00'));
  await app.book(request('2026-11-18T16:00'));
  await app.book(request('2026-11-18T14:00', { roomId: 'canal-3' }));
});

test('K9: two bands book the same room at the same moment, one gets it', async () => {
  for (const offset of [0, 6, 12]) {
    const { app, request } = fresh({ store: slowStore() });
    const answers = await Promise.allSettled([
      app.book(request('2026-11-18T19:00')),
      sleep(offset).then(() => app.book(request('2026-11-18T20:00'))),
    ]);
    assert.equal(answers.filter((a) => a.status === 'fulfilled').length, 1);
  }
});

test('K10: late money gets the room if it is free, otherwise it goes back', async () => {
  const { app, clock, provider, event, request, paid } = fresh();
  const first = await app.book(request('2026-11-18T19:00'));
  const second = await app.book(request('2026-11-19T19:00'));
  clock.advance(16 * MIN);
  await app.releaseHolds();
  assert.equal((await app.getBooking(first.id)).status, 'expired');
  await paid('2026-11-19T19:00');

  await app.cardEvent(event('payment.succeeded', first.id, first.priceCents));
  const lucky = await app.getBooking(first.id);
  assert.equal(lucky.status, 'paid');
  assert.match(lucky.doorCode, /^\d{5}$/);
  assert.equal(provider.back(first.id), 0);

  await app.cardEvent(event('payment.succeeded', second.id, second.priceCents));
  assert.notEqual((await app.getBooking(second.id)).status, 'paid');
  assert.equal(provider.back(second.id), second.priceCents);
});

test('K11: the very same delivery twice counts once, a declined card changes nothing', async () => {
  const { app, event, request } = fresh();
  const made = await app.book(request('2026-11-18T19:00'));
  await app.cardEvent(event('payment.failed', made.id, made.priceCents));
  assert.equal((await app.getBooking(made.id)).status, 'held');
  const payment = event('payment.succeeded', made.id, made.priceCents);
  await app.cardEvent(payment);
  await app.cardEvent(payment);
  assert.equal((await app.monthReport('2026-11')).netCents, made.priceCents);
});

test('K12: a code opens the front door and only its own room', async () => {
  const { app, clock, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  const other = await paid('2026-11-18T19:00', { roomId: 'canal-3' });
  clock.set(winter('2026-11-18T19:30'));
  const ask = (door: string, code: string, houseId = 'canal') =>
    app.checkDoor({ houseId, door, code });
  assert.deepEqual(await ask('front', booking.doorCode), { open: true, bookingId: booking.id });
  assert.deepEqual(await ask('canal-2', booking.doorCode), { open: true, bookingId: booking.id });
  assert.deepEqual(await ask('canal-3', booking.doorCode), { open: false, reason: 'wrong-room' });
  assert.ok(open(await ask('canal-3', other.doorCode)));
  const elsewhere = await ask('front', booking.doorCode, 'depot');
  assert.deepEqual(elsewhere, { open: false, reason: 'unknown-code' });
});

test('K13: a code is closed eleven minutes before and good until 15 minutes after', async () => {
  const { app, clock, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  const front = async (time: string) => {
    clock.set(winter(`2026-11-18T${time}`));
    return app.checkDoor({ houseId: 'canal', door: 'front', code: booking.doorCode });
  };
  assert.deepEqual(await front('18:49'), { open: false, reason: 'too-early' });
  assert.ok(open(await front('19:00')));
  assert.ok(open(await front('21:15')));
  assert.deepEqual(await front('21:16'), { open: false, reason: 'too-late' });
});

test('K14: money counts in the month in which it moved, in house time', async () => {
  const { app, clock, event, request } = fresh({ now: winter('2026-11-30T23:50') });
  const made = await app.book(request('2026-12-05T12:00'));
  const at = winter('2026-11-30T23:59');
  clock.set(winter('2026-12-01T00:10'));
  await app.cardEvent(event('payment.succeeded', made.id, made.priceCents, { at }));
  assert.equal((await app.monthReport('2026-11')).netCents, made.priceCents);
  assert.equal((await app.monthReport('2026-12')).netCents, 0);

  await app.cancelBooking(made.id, 'band');
  await app.cardEvent(event('refund.succeeded', made.id, made.priceCents));
  const december = await app.monthReport('2026-12');
  const canal = december.houses.find((house: any) => house.houseId === 'canal');
  assert.equal(canal.incomeCents, 0);
  assert.equal(canal.refundCents, made.priceCents);
  assert.equal(december.netCents, -made.priceCents);
});

test('K15: one text on the day before, tried again if it fails, none for late bookers', async () => {
  const { app, clock, texts, gateway, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  clock.set(winter('2026-11-17T18:59'));
  await app.runReminders();
  assert.equal(texts.length, 0);

  clock.set(winter('2026-11-17T19:00'));
  gateway.down = true;
  await app.runReminders();
  gateway.down = false;
  await app.runReminders();
  await app.runReminders();
  assert.equal(texts.length, 1);
  assert.ok(texts[0]?.text.includes(booking.doorCode));

  await paid('2026-11-18T12:00', { phone: '555-0160' });
  clock.advance(60 * MIN);
  await app.runReminders();
  assert.equal(texts.length, 1);
});

test('K16: canceling twice, even at once, sends the money back once', async () => {
  const { app, provider, paid } = fresh({ store: slowStore(1) });
  const booking = await paid('2026-11-18T19:00');
  await Promise.all([
    app.cancelBooking(booking.id, 'band'),
    app.cancelBooking(booking.id, 'band'),
  ]);
  await app.cancelBooking(booking.id, 'house');
  await app.retryRefunds();
  assert.equal(provider.back(booking.id), booking.priceCents);
});

test('K17: free slots follow every booking, move and cancellation', async () => {
  const { app, paid } = fresh();
  const free = async (roomId: string) =>
    (await app.freeSlots(roomId, '2026-11-18')).includes('2026-11-18T19:00');
  assert.deepEqual([await free('canal-2'), await free('canal-4')], [true, true]);
  const booking = await paid('2026-11-18T19:00');
  assert.deepEqual([await free('canal-2'), await free('canal-4')], [false, true]);
  await app.moveBooking(booking.id, { roomId: 'canal-4', start: '2026-11-18T19:00' });
  assert.deepEqual([await free('canal-2'), await free('canal-4')], [true, false]);
  await app.cancelBooking(booking.id, 'band');
  assert.deepEqual([await free('canal-2'), await free('canal-4')], [true, true]);
  assert.deepEqual(await app.freeSlots('depot-1', '2026-11-16'), []);
});

test('K18: a move keeps price, length and code, and ends two hours before the start', async () => {
  const { app, clock, paid } = fresh();
  const booking = await paid('2026-11-18T12:00');
  const moved = await app.moveBooking(booking.id, { roomId: 'canal-5', start: '2026-11-21T19:00' });
  assert.equal(moved.priceCents, 4400);
  assert.equal(moved.end, '2026-11-21T21:00');
  assert.equal(moved.doorCode, booking.doorCode);
  await assert.rejects(app.moveBooking(booking.id, { roomId: 'depot-1', start: '2026-11-21T19:00' }));
  clock.set(winter('2026-11-21T17:00'));
  await app.moveBooking(booking.id, { roomId: 'canal-5', start: '2026-11-21T19:30' });
  clock.set(winter('2026-11-21T17:31'));
  const late = app.moveBooking(booking.id, { roomId: 'canal-5', start: '2026-11-22T12:00' });
  await assert.rejects(late, fails('too-late'));
});

test('K19: a booking fits into the hours of its day and may end when the house closes', async () => {
  const { app, request } = fresh();
  await app.book(request('2026-11-18T21:00'));
  await app.book(request('2026-11-21T22:00'));
  await assert.rejects(app.book(request('2026-11-19T21:30')), fails('closed'));
  await assert.rejects(app.book(request('2026-11-19T09:30')), fails('closed'));
  await assert.rejects(app.book(request('2026-11-09T12:00')), fails('in-past'));
  const monday = request('2026-11-16T18:00', { roomId: 'depot-1' });
  await assert.rejects(app.book(monday), fails('closed'));
  const slots = await app.freeSlots('canal-3', '2026-11-18');
  assert.equal(slots[0], '2026-11-18T10:00');
  assert.equal(slots.at(-1), '2026-11-18T22:00');
  assert.equal(slots.length, 25);
});

// ---------------------------------------------------------------------------
// B: wrong as handed over
// ---------------------------------------------------------------------------

test('B1: a booking of exactly four hours gets the long booking discount', async () => {
  const { app } = fresh();
  const ask = (start: string) => total(app, { roomId: 'canal-2', start, minutes: 240 });
  assert.equal(await ask('2026-11-18T10:00'), 8800 - 880);
  assert.equal(await ask('2026-11-18T18:00'), 10560 - 1056);
});

test('B2: the code opens the door from ten minutes before the start', async () => {
  const { app, clock, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  for (const time of ['18:50', '18:55', '18:59']) {
    clock.set(winter(`2026-11-18T${time}`));
    for (const door of ['front', 'canal-2']) {
      const answer = await app.checkDoor({ houseId: 'canal', door, code: booking.doorCode });
      assert.ok(open(answer), `${door} at ${time}`);
    }
  }
});

test('B3: when the house cancels, all the money goes back at any time', async () => {
  for (const now of ['2026-11-18T18:00', '2026-11-18T19:30']) {
    const { app, clock, provider, paid } = fresh();
    const booking = await paid('2026-11-18T19:00');
    clock.set(winter(now));
    await app.cancelBooking(booking.id, 'house');
    assert.equal(provider.back(booking.id), booking.priceCents, `canceled at ${now}`);
  }
});

test('B4: a room whose hold ran out shows up as free again', async () => {
  const { app, clock, request } = fresh();
  const start = '2026-11-18T19:00';
  const free = async () => (await app.freeSlots('canal-2', '2026-11-18')).includes(start);
  assert.equal(await free(), true);
  await app.book(request(start));
  assert.equal(await free(), false);
  clock.advance(16 * MIN);
  await app.releaseHolds();
  assert.equal(await free(), true);
});

test('B5: a refund that the provider did not take stays open and is sent again', async () => {
  const { app, provider, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  provider.down = true;
  const canceled = await app.cancelBooking(booking.id, 'band');
  assert.equal(canceled.status, 'canceled');
  assert.equal(canceled.refund.state, 'open');
  await app.retryRefunds();
  provider.down = false;
  await app.retryRefunds();
  assert.equal(provider.back(booking.id), booking.priceCents);
  assert.equal((await app.getBooking(booking.id)).refund.state, 'sent');
});

test('B6: the same payment event sent again is not counted again', async () => {
  const { app, clock, again, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  clock.advance(5 * MIN);
  await app.cardEvent(again(booking.payment));
  await app.cardEvent(again(booking.payment, 3));
  const report = await app.monthReport('2026-11');
  assert.equal(report.netCents, booking.priceCents);
  assert.equal(report.houses.find((h: any) => h.houseId === 'canal').payments, 1);
});

test('B6: the same refund event sent again is not counted again', async () => {
  const { app, event, again, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  await app.cancelBooking(booking.id, 'band');
  const refund = event('refund.succeeded', booking.id, booking.priceCents);
  await app.cardEvent(refund);
  await app.cardEvent(again(refund));
  assert.equal((await app.monthReport('2026-11')).netCents, 0);
});

test('B6: a payment event sent again after a cancellation does not raise the refund', async () => {
  const { app, clock, again, paid } = fresh();
  const booking = await paid('2026-11-18T19:00');
  clock.set(winter('2026-11-18T10:00'));
  await app.cancelBooking(booking.id, 'band');
  await app.cardEvent(again(booking.payment));
  assert.equal((await app.getBooking(booking.id)).refund.cents, booking.priceCents / 2);
});

test('B7: free slots are right on the Sunday when winter time begins', async () => {
  const { app, request } = fresh({ now: summer('2026-10-30T12:00') });
  const slots = await app.freeSlots('canal-2', '2026-11-01');
  assert.equal(slots[0], '2026-11-01T10:00');
  assert.equal(slots.at(-1), '2026-11-01T21:00');
  assert.equal(slots.length, 23);
  await app.book(request(slots[0], { minutes: 60 }));
  await app.book(request(slots.at(-1), { minutes: 60 }));
});

test('B7: free slots are right on the Sunday when summer time begins', async () => {
  const { app, request } = fresh({ now: winter('2027-03-12T12:00') });
  const slots = await app.freeSlots('canal-2', '2027-03-14');
  assert.equal(slots[0], '2027-03-14T10:00');
  assert.equal(slots.at(-1), '2027-03-14T21:00');
  assert.equal(slots.length, 23);
  await app.book(request(slots.at(-1), { minutes: 60 }));
});

test('B8: two bookings are moved to the same place at once, one gets it', async () => {
  const { app, paid } = fresh({ store: slowStore() });
  const one = await paid('2026-11-18T19:00', { roomId: 'canal-3' });
  const two = await paid('2026-11-18T19:00', { roomId: 'canal-4' });
  const target = { roomId: 'canal-2', start: '2026-11-19T19:00' };
  const answers = await Promise.allSettled([
    app.moveBooking(one.id, target),
    app.moveBooking(two.id, target),
  ]);
  assert.equal(answers.filter((a) => a.status === 'fulfilled').length, 1);
});

test('B8: a move and a new booking for the same place at once, one gets it', async () => {
  const both: number[] = [];
  for (let offset = 0; offset <= 40; offset += 4) {
    const { app, paid, request } = fresh({ store: slowStore() });
    const booking = await paid('2026-11-18T19:00', { roomId: 'canal-3' });
    const answers = await Promise.allSettled([
      app.moveBooking(booking.id, { roomId: 'canal-2', start: '2026-11-19T19:00' }),
      sleep(offset).then(() => app.book(request('2026-11-19T19:00'))),
    ]);
    const won = answers.filter((a) => a.status === 'fulfilled').length;
    assert.ok(won >= 1);
    if (won > 1) both.push(offset);
  }
  assert.deepEqual(both, [], 'both got the room when the booking came so many ms later');
});

// The last ones ask for prices at Mill Yard. Keep them at the end.

test('B9: the evening price of one house does not depend on the others', async () => {
  const { app } = fresh();
  const evening = (roomId: string) => total(app, { roomId, start: '2026-11-18T19:00', minutes: 120 });
  const before = [await evening('canal-2'), await evening('depot-2')];
  assert.deepEqual(before, [5280, 4560]);
  await evening('mill-3');
  assert.deepEqual([await evening('canal-2'), await evening('depot-2')], before);
});

test('K20: Mill Yard takes 30 % in the evening', async () => {
  const { app } = fresh();
  const ask = (start: string) => total(app, { roomId: 'mill-3', start, minutes: 120 });
  assert.equal(await ask('2026-11-18T19:00'), 4800 + 1440);
  assert.equal(await ask('2026-11-18T12:00'), 4800);
});
