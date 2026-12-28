import { BookingError, MemoryStore, createApp, settableClock } from '../src/index.ts';
import type { AppOptions, BookRequest, CardEvent, CardProvider, LogLine } from '../src/index.ts';

/** House time to milliseconds, in winter time. Good enough for November. */
export const at = (local: string): number => Date.parse(`${local}:00-06:00`);

export function setup(now = '2026-11-10T09:00', options: Partial<AppOptions> = {}) {
  const clock = settableClock(at(now));
  const refunds: { reference: string; amountCents: number }[] = [];
  const texts: { phone: string; text: string }[] = [];
  const lines: LogLine[] = [];
  const provider: CardProvider = {
    createPayment: async ({ reference }) => ({ payUrl: `https://pay.example/${reference}` }),
    refund: async ({ reference, amountCents }) => {
      refunds.push({ reference, amountCents });
    },
  };
  const app = createApp({
    store: new MemoryStore(),
    clock,
    provider,
    messages: {
      send: async (phone, text) => {
        texts.push({ phone, text });
      },
    },
    log: (line) => lines.push(line),
    ...options,
  });

  let count = 0;
  const event = (
    type: CardEvent['type'],
    reference: string,
    amountCents: number,
    more: Partial<CardEvent> = {},
  ): CardEvent => {
    count += 1;
    const id = `ev-${count}`;
    return { id, delivery: `${id}-1`, type, reference, amountCents, at: clock.now(), ...more };
  };

  const request = (start: string, more: Partial<BookRequest> = {}): BookRequest => ({
    roomId: 'canal-2',
    start,
    minutes: 120,
    band: 'The Late Trams',
    phone: '555-0142',
    ...more,
  });

  /** Books and pays. */
  const paid = async (start: string, more: Partial<BookRequest> = {}) => {
    const made = await app.book(request(start, more));
    await app.cardEvent(event('payment.succeeded', made.id, made.priceCents));
    const booking = await app.getBooking(made.id);
    if (!booking?.doorCode) throw new Error('not paid');
    return { ...booking, doorCode: booking.doorCode };
  };

  return { app, clock, refunds, texts, lines, event, request, paid };
}

export const withCode = (code: string) => (err: unknown) =>
  err instanceof BookingError && err.code === code;
