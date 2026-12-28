import { findRoom } from './houses.ts';
import { dayOf, timeOf, toLocal } from './time.ts';
import type { Booking, Ctx, Ms } from './types.ts';

// The text on the day before. The timer calls this every minute. A text that the
// gateway refused is tried again on the next round. A text without an answer may
// well have arrived, so it is not sent twice: the booking goes on a list instead.

function isDue(ctx: Ctx, booking: Booking, now: Ms): boolean {
  if (booking.status !== 'paid' || booking.remindedAt !== null) return false;
  const from = booking.start - ctx.settings.remindBefore;
  // Who booked later than that has just seen the code on the page.
  return booking.createdAt <= from && now >= from && now < booking.start;
}

function textFor(ctx: Ctx, booking: Booking): string {
  const { house, room } = findRoom(booking.roomId);
  const local = toLocal(booking.start, ctx.settings.zone);
  const what = `${booking.band}: ${house.name}, ${room.name}, ${dayOf(local)} at ${timeOf(local)}.`;
  return `${what} Your door code is ${booking.doorCode}.`;
}

/** Gives up after a while. A text that is under way can still arrive. */
async function withTimeout(work: Promise<void>, limit: Ms): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no answer')), limit);
  });
  try {
    await Promise.race([work, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}

type Answer = 'sent' | 'refused' | 'no-answer';

async function ask(ctx: Ctx, booking: Booking): Promise<Answer> {
  let refused = false;
  const text = ctx.messages.send(booking.phone, textFor(ctx, booking)).catch(() => {
    refused = true;
  });
  try {
    await withTimeout(text, ctx.settings.messageTimeout);
  } catch {
    return 'no-answer';
  }
  return refused ? 'refused' : 'sent';
}

export async function sendReminders(ctx: Ctx): Promise<{ due: number; sent: number }> {
  const now = ctx.clock.now();
  const due = (await ctx.store.bookingsWith('paid')).filter((b) => isDue(ctx, b, now));

  let sent = 0;
  for (const { id } of due) {
    // Written down before it goes out. If we stop half way, nobody gets it twice.
    const booking = await note(ctx, id, (b) => isDue(ctx, b, ctx.clock.now()), true);
    if (!booking) continue;

    const began = ctx.clock.now();
    const answer = await ctx.outside(() => ask(ctx, booking));
    const ms = ctx.clock.now() - began;
    if (answer === 'sent') ctx.log('info', 'text', { booking: id, ok: true, ms });
    else ctx.log('warn', 'text', { booking: id, ok: false, answer, ms });
    if (answer === 'no-answer') continue;

    // Moved while the text was under way: the new time needs its own text.
    await note(ctx, id, (b) => b.start === booking.start, false, answer === 'refused');
    if (answer === 'sent') sent += 1;
  }
  return { due: due.length, sent };
}

/** Remembers on the booking that its text is out, and whether we are sure of it. */
async function note(
  ctx: Ctx,
  id: string,
  when: (booking: Booking) => boolean,
  textUnsure: boolean,
  again = false,
): Promise<Booking | null> {
  return ctx.locks.run(`booking:${id}`, async () => {
    const booking = await ctx.store.getBooking(id);
    if (!booking || !when(booking)) return null;
    const remindedAt = again ? null : ctx.clock.now();
    await ctx.store.putBooking({ ...booking, remindedAt, textUnsure });
    return booking;
  });
}

/** Bands that may or may not have got their text. For a person to call, so no phone number here. */
export async function unsureTexts(ctx: Ctx): Promise<Booking[]> {
  const paid = await ctx.store.bookingsWith('paid');
  return paid.filter((booking) => booking.textUnsure && booking.start > ctx.clock.now());
}
