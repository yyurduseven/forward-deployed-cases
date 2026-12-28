// Nine small stories. Each one runs on the code as we got it and on ours, with the same steps.
// The tests use them, and so does the screen.
import type * as before from '../before/src/index.ts';

/** What both versions have in common. */
export type Lib = Pick<typeof before, 'createApp' | 'settableClock' | 'MemoryStore' | 'BookingError'>;
export interface Outcome { lines: string[]; right: boolean }
export interface Scene { id: string; title: string; rule: string; where: string; cause: string; run(lib: Lib): Promise<Outcome> }

/** House time in winter to milliseconds. */
const at = (local: string) => Date.parse(`${local}:00-06:00`);
const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;

interface World { refund?: () => Promise<void>; store?: InstanceType<Lib['MemoryStore']> }
function open(lib: Lib, now: number, world: World = {}) {
  const clock = lib.settableClock(now), texts: string[] = [], refunds: number[] = [];
  const app = lib.createApp({
    clock, store: world.store ?? new lib.MemoryStore(),
    provider: { createPayment: async o => ({ payUrl: `https://pay.example/${o.reference}` }), refund: async o => { await world.refund?.(); refunds.push(o.amountCents); } },
    messages: { send: async (_, text) => { texts.push(text); } },
  });
  let n = 0;
  const event = (type: 'payment.succeeded' | 'refund.succeeded', reference: string, amountCents: number, more = {}) => ({ id: `ev-${++n}`, delivery: `d-${n}`, type, reference, amountCents, at: clock.now(), ...more });
  const paid = async (roomId: string, start: string, minutes = 120) => {
    const b = await app.book({ roomId, start, minutes, band: 'The Late Trams', phone: '555-0142' });
    await app.cardEvent(event('payment.succeeded', b.id, b.priceCents));
    return (await app.getBooking(b.id))!;
  };
  return { app, clock, texts, refunds, event, paid };
}

export const SCENES: Scene[] = [
  {
    id: 'door', title: 'Ten minutes early', rule: 'A code opens from 10 minutes before the start.', where: 'settings.ts, doors.ts',
    cause: 'The setting says 10 × 60. Every other time in that file is in milliseconds, so the ten minutes were six tenths of a second.',
    async run(lib) {
      const { app, clock, paid } = open(lib, at('2026-11-10T09:00')), b = await paid('canal-2', '2026-11-18T19:00'), lines: string[] = [];
      let right = true;
      for (const [time, wanted] of [['18:49', false], ['18:50', true], ['18:55', true], ['19:00', true]] as const) {
        clock.set(at(`2026-11-18T${time}`));
        const a = await app.checkDoor({ houseId: 'canal', door: 'front', code: b.doorCode! });
        lines.push(`${time}  ${a.open ? 'green, open' : `red, ${a.reason}`}`); right &&= a.open === wanted;
      }
      return { lines, right };
    },
  },
  {
    id: 'pipe', title: 'The burst pipe', rule: 'We cancel: always all the money back, no matter when.', where: 'booking.ts',
    cause: 'The code first asked how many hours were left, and only then who canceled. Under two hours it never got to the second question.',
    async run(lib) {
      const { app, clock, paid, refunds } = open(lib, at('2026-10-20T09:00')), b = await paid('depot-2', '2026-11-21T19:00');
      clock.set(at('2026-11-21T18:20'));
      const c = await app.cancelBooking(b.id, 'house'), back = refunds.reduce((n, r) => n + r, 0);
      return { lines: [`Paid: ${usd(b.priceCents)}`, 'We cancel 40 minutes before the start', `Sent back: ${usd(back)}`], right: back === b.priceCents && c.refund?.cents === b.priceCents };
    },
  },
  {
    id: 'price', title: '52.80 in the morning, 57.20 after lunch', rule: 'Evenings cost 20 % more. Only Mill Yard takes 30 %.', where: 'pricing.ts',
    cause: 'The rules were copied, but only on the surface. Asking for one evening at Mill Yard wrote its 30 % into the rule for every house, until the next restart.',
    async run(lib) {
      const { app } = open(lib, at('2026-11-10T09:00')), ask = (roomId: string) => app.quote({ roomId, start: '2026-11-18T19:00', minutes: 120 });
      const first = (await ask('canal-2')).totalCents, mill = (await ask('mill-3')).totalCents, then = (await ask('canal-2')).totalCents;
      return { lines: [`Canal Street, Room 2: ${usd(first)}`, `Somebody asks for Mill Yard: ${usd(mill)}`, `Canal Street, Room 2: ${usd(then)}`], right: then === 5280 && mill === 6240 };
    },
  },
  {
    id: 'clocks', title: 'The day the clocks changed', rule: 'Every start on the page can be booked, and every start that can be booked is on the page.', where: 'availability.ts',
    cause: 'The page counted minutes from midnight. On November 1 that day had 25 hours, so everything after two in the morning was an hour off.',
    async run(lib) {
      const { app } = open(lib, at('2026-10-20T09:00')), slots = (await app.freeSlots('canal-2', '2026-11-01')).map(s => s.slice(11));
      return { lines: ['Sunday, November 1. Open from 10:00 to 22:00', `First start on the page: ${slots[0]}`, `Last start on the page: ${slots.at(-1)}`], right: slots[0] === '10:00' && slots.at(-1) === '21:00' && slots.length === 23 };
    },
  },
  {
    id: 'full', title: 'It looks full, and the room is empty', rule: 'Not paid for 15 minutes: everybody can have the room again.', where: 'booking.ts, availability.ts',
    cause: 'The room was free again on time. But the page keeps its answers for half an hour, and nobody told it.',
    async run(lib) {
      const { app, clock } = open(lib, at('2026-11-18T12:00')), lines: string[] = [], day = '2026-11-20', free = async () => (await app.freeSlots('canal-2', day)).includes(`${day}T19:00`);
      await app.book({ roomId: 'canal-2', start: `${day}T19:00`, minutes: 120, band: 'Nobody Pays', phone: '555-0101' });
      lines.push(`12:00  a band books Friday 19:00. On the page: ${await free() ? 'free' : 'full'}`);
      clock.set(at('2026-11-18T12:16')); await app.releaseHolds();
      const page = await free();
      lines.push('12:16  they never paid, the room is free again', `12:16  on the page: ${page ? 'free' : 'full'}`);
      return { lines, right: page };
    },
  },
  {
    id: 'twice', title: 'The paper says more than the bank', rule: 'A card event counts once, no matter how often it comes.', where: 'payments.ts, report.ts',
    cause: 'The code remembered the number of the delivery, and that is new each time. The number of the event stays the same. If the band had canceled in between, the second event even sent all the money back.',
    async run(lib) {
      const { app, event } = open(lib, at('2026-11-10T09:00')), b = await app.book({ roomId: 'canal-2', start: '2026-11-18T19:00', minutes: 120, band: 'The Late Trams', phone: '555-0142' });
      const e = event('payment.succeeded', b.id, b.priceCents);
      await app.cardEvent(e); await app.cardEvent({ ...e, delivery: 'd-again' });
      const { netCents } = await app.monthReport('2026-11');
      return { lines: [`The band pays ${usd(b.priceCents)} once`, 'The card company tells us twice', `The month report says ${usd(netCents)}`], right: netCents === b.priceCents };
    },
  },
  {
    id: 'four', title: 'Four hours', rule: '4 hours or longer: 10 % off.', where: 'pricing.ts',
    cause: 'The code said "longer than", the rule says "or longer". A test was there, and it said the same wrong thing.',
    async run(lib) {
      const { app } = open(lib, at('2026-11-10T09:00')), ask = async (minutes: number) => (await app.quote({ roomId: 'canal-2', start: '2026-11-18T12:00', minutes })).totalCents;
      const [a, b, c] = [await ask(210), await ask(240), await ask(270)];
      return { lines: [`3.5 hours: ${usd(a)}`, `4 hours: ${usd(b)}`, `4.5 hours: ${usd(c)}`], right: b === 7920 && a === 7700 && c === 8910 };
    },
  },
  {
    id: 'race', title: 'Two bands, one room', rule: 'A room is never given to two bands at the same time.', where: 'booking.ts',
    cause: 'Moving a booking locked the room it came from. The room it went to was open, and somebody else could book it in the same moment.',
    async run(lib) {
      const { app, clock, paid } = open(lib, at('2026-11-10T09:00')), b = await paid('canal-3', '2026-11-18T19:00');
      clock.advance(60_000);
      const place = { roomId: 'canal-2', start: '2026-11-19T19:00' };
      const both = await Promise.allSettled([app.moveBooking(b.id, place), app.book({ ...place, minutes: 120, band: 'Paper Lions', phone: '555-0133' })]);
      const got = both.filter(x => x.status === 'fulfilled').length;
      return { lines: ['The Late Trams move to Room 2, Thursday 19:00', 'Paper Lions book Room 2, Thursday 19:00, in the same moment', `Bands that got the room: ${got}`], right: got === 1 };
    },
  },
  {
    id: 'refund', title: 'The refund that never went out', rule: 'If the card company does not take a refund, it stays open and is tried again.', where: 'booking.ts, payments.ts',
    cause: 'The function that sends a refund answers yes or no. Nobody looked at the answer, so a refused refund counted as sent and was never tried again.',
    async run(lib) {
      let down = true;
      const { app, paid, refunds } = open(lib, at('2026-11-10T09:00'), { refund: async () => { if (down) throw new Error('503'); } }), b = await paid('canal-2', '2026-11-18T19:00');
      const c = await app.cancelBooking(b.id, 'band'), first = c.refund?.state;
      down = false; await app.retryRefunds();
      const back = refunds.reduce((n, r) => n + r, 0);
      return { lines: [`The band cancels in time, ${usd(b.priceCents)} should go back`, `The card company is down. The page says: ${first}`, `Ten minutes later it is up again. Sent back: ${usd(back)}`], right: first === 'open' && back === b.priceCents };
    },
  },
];
