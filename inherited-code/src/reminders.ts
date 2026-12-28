import { findRoom } from './houses.ts';
import { MINUTE, dayOf, timeOf, toLocal, withTimeout } from './time.ts';
import type { Booking, Ctx, Ms, UnsureText } from './types.ts';

// The text on the day before. The timer calls this every minute. A text that the
// gateway refused is tried again on the next round, and then less and less often. A
// text without an answer may well have arrived, so it is not sent twice. Both kinds
// go on a list, so that a person can call the band.

function isDue(ctx: Ctx, booking: Booking, now: Ms): boolean {
  if (booking.status !== 'paid' || booking.remindedAt !== null) return false;
  if (now < nextTry(booking)) return false;
  const from = booking.start - ctx.settings.remindBefore;
  // Who booked later than that has just seen the code on the page.
  return booking.createdAt <= from && now >= from && now < booking.start;
}

/** After the first no at once, then after 1, 2, 4 minutes, and at most an hour. */
function nextTry(booking: Booking): Ms {
  const times = booking.textRefused ?? 0;
  if (times < 2) return 0;
  return (booking.textRefusedAt ?? 0) + Math.min(60, 2 ** (times - 2)) * MINUTE;
}

function textFor(ctx: Ctx, booking: Booking): string {
  const { house, room } = findRoom(booking.roomId);
  const local = toLocal(booking.start, ctx.settings.zone);
  const what = `${booking.band}: ${house.name}, ${room.name}, ${dayOf(local)} at ${timeOf(local)}.`;
  return `${what} Your door code is ${booking.doorCode}.`;
}

type Answer = 'sent' | 'refused' | 'no-answer';

/** The client of the gateway has a time limit of its own. If that runs out, the text may have arrived. */
function isTimeout(err: unknown): boolean {
  const { code, name, status } = (err ?? {}) as { code?: unknown; name?: unknown; status?: unknown };
  const words = `${String(code)} ${String(name)} ${String(status)}`;
  return /TIMEDOUT|TIMEOUT|ECONNRESET|EPIPE|AbortError|\b(408|502|504)\b/i.test(words);
}

async function ask(ctx: Ctx, booking: Booking): Promise<Answer> {
  let refused = false;
  let lost = false;
  const send = async () => ctx.messages.send(booking.phone, textFor(ctx, booking));
  const text = send().catch((err: unknown) => {
    if (isTimeout(err)) lost = true;
    else refused = true;
  });
  try {
    await withTimeout(text, ctx.settings.messageTimeout);
  } catch {
    return 'no-answer';
  }
  if (lost) return 'no-answer';
  return refused ? 'refused' : 'sent';
}

export async function sendReminders(ctx: Ctx): Promise<{ due: number; sent: number }> {
  const now = ctx.clock.now();
  const due = (await ctx.store.bookingsWith('paid')).filter((b) => isDue(ctx, b, now));

  let sent = 0;
  for (const { id } of due) {
    // Written down before it goes out. If we stop half way, nobody gets it twice.
    const booking = await change(ctx, id, (b) =>
      isDue(ctx, b, ctx.clock.now()) ? { remindedAt: ctx.clock.now(), textUnsure: true } : null,
    );
    if (!booking) continue;

    const began = ctx.clock.now();
    const answer = await ctx.outside(() => ask(ctx, booking));
    const ms = ctx.clock.now() - began;
    if (answer === 'sent') ctx.log('info', 'text', { booking: id, ok: true, ms });
    else ctx.log('warn', 'text', { booking: id, ok: false, answer, ms });
    if (answer === 'no-answer') continue;

    // If it was moved in the meantime, moveBooking has cleared `remindedAt`, and the new time gets its own text.
    await change(ctx, id, (b) => {
      if (answer === 'sent') return { textUnsure: false };
      const textRefused = (b.textRefused ?? 0) + 1;
      return { remindedAt: null, textUnsure: false, textRefused, textRefusedAt: ctx.clock.now() };
    });
    if (answer === 'sent') sent += 1;
  }
  return { due: due.length, sent };
}

/** Changes a booking under its lock. Gives back the booking as it was, or null if there was nothing to do. */
async function change(
  ctx: Ctx,
  id: string,
  what: (booking: Booking) => Partial<Booking> | null,
): Promise<Booking | null> {
  return ctx.locks.run(`booking:${id}`, async () => {
    const booking = await ctx.store.getBooking(id);
    const next = booking && what(booking);
    if (!next) return null;
    await ctx.store.putBooking({ ...booking, ...next });
    return booking;
  });
}

const OFTEN = 3;

/** Who may not have got their text: no answer, or refused three times. Which band, but no phone number and no code. */
export async function unsureTexts(ctx: Ctx): Promise<UnsureText[]> {
  const coming = (await ctx.store.bookingsWith('paid')).filter((b) => b.start > ctx.clock.now());
  return coming
    .filter((b) => b.textUnsure || (b.remindedAt === null && (b.textRefused ?? 0) >= OFTEN))
    .map(({ id, band, houseId, roomId, start, textUnsure }) => {
      const why = textUnsure ? 'no-answer' : 'refused';
      return { id, band, houseId, roomId, start: toLocal(start, ctx.settings.zone), why };
    });
}
