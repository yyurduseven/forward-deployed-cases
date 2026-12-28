import { findRoom } from './houses.ts';
import { dayOf, timeOf, toLocal } from './time.ts';
import type { Booking, Ctx, Ms } from './types.ts';

// The text on the day before. The timer calls this every five minutes, so a
// text that did not go out is simply tried again on the next round.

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

export async function sendReminders(ctx: Ctx): Promise<{ due: number; sent: number }> {
  const now = ctx.clock.now();
  const due = (await ctx.store.bookingsWith('paid')).filter((b) => isDue(ctx, b, now));

  let sent = 0;
  for (const { id } of due) {
    // It can have been canceled or moved since we made the list.
    const booking = await ctx.store.getBooking(id);
    if (!booking || !isDue(ctx, booking, ctx.clock.now())) continue;

    const began = ctx.clock.now();
    let ok = true;
    try {
      const text = ctx.messages.send(booking.phone, textFor(ctx, booking));
      await withTimeout(text, ctx.settings.messageTimeout);
    } catch {
      ok = false; // still due, the next round takes it
    }
    ctx.log(ok ? 'info' : 'debug', 'text', { booking: id, ok, ms: ctx.clock.now() - began });
    if (!ok) continue;

    await markReminded(ctx, booking);
    sent += 1;
  }
  return { due: due.length, sent };
}

async function markReminded(ctx: Ctx, told: Booking): Promise<void> {
  await ctx.locks.run(`booking:${told.id}`, async () => {
    const booking = await ctx.store.getBooking(told.id);
    // moved while the text was under way: the new time needs its own text
    if (!booking || booking.start !== told.start) return;
    await ctx.store.putBooking({ ...booking, remindedAt: ctx.clock.now() });
  });
}
