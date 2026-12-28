import { forgetDay, isFree } from './availability.ts';
import { newDoorCode } from './doors.ts';
import { newId } from './store.ts';
import { BookingError } from './types.ts';
import type { Booking, CardEvent, Cents, Ctx, LedgerEntry, Refund } from './types.ts';

// Money. The card provider keeps the cards, we only make payments, ask for
// refunds and listen to its events. The README says how the events behave.

/**
 * Orders a refund. The provider throws when it is down or does not like it.
 * The key keeps a second try harmless.
 */
export async function sendRefund(ctx: Ctx, bookingId: string, cents: Cents): Promise<boolean> {
  try {
    const key = `refund-${bookingId}`;
    await ctx.provider.refund({ reference: bookingId, amountCents: cents, key });
    return true;
  } catch (err) {
    ctx.log('warn', 'refund', { booking: bookingId, cents, msg: String(err) });
    return false;
  }
}

export async function handleCardEvent(ctx: Ctx, event: CardEvent): Promise<void> {
  await ctx.locks.run(`booking:${event.reference}`, async () => {
    if (await ctx.store.wasSeen(event.delivery)) return;

    const booking = await ctx.store.getBooking(event.reference);
    if (!booking) {
      throw new BookingError('unknown-booking', `Card event for ${event.reference}, not ours`);
    }

    switch (event.type) {
      case 'payment.succeeded':
        await onPaid(ctx, booking, event);
        break;
      case 'payment.failed':
        // The band can try another card until the hold runs out.
        ctx.log('info', 'cardDeclined', { booking: booking.id });
        break;
      case 'refund.succeeded':
        await onRefunded(ctx, booking, event);
        break;
    }

    // Last, so that an event that went wrong half way is taken again.
    await ctx.store.markSeen(event.delivery);
  });
}

async function onPaid(ctx: Ctx, booking: Booking, event: CardEvent): Promise<void> {
  if (event.amountCents !== booking.priceCents) {
    ctx.log('warn', 'amount', { booking: booking.id, paid: event.amountCents });
  }

  if (booking.status === 'held') {
    await confirm(ctx, booking, event.amountCents);
  } else if (booking.status === 'expired') {
    await takeLateMoney(ctx, booking, event.amountCents);
  } else if (booking.status === 'canceled') {
    await giveBack(ctx, booking, event.amountCents);
  }

  await ctx.store.addToLedger(entryFor(booking, event, 'payment'));
}

async function onRefunded(ctx: Ctx, booking: Booking, event: CardEvent): Promise<void> {
  if (booking.refund) {
    await ctx.store.putBooking({ ...booking, refund: { ...booking.refund, state: 'done' } });
  }
  await ctx.store.addToLedger(entryFor(booking, event, 'refund'));
}

/** From here on the band is in: paid, and with a code for the door. */
async function confirm(ctx: Ctx, booking: Booking, paidCents: Cents): Promise<void> {
  await ctx.locks.run('codes', async () => {
    const doorCode = await newDoorCode(ctx);
    await ctx.store.putBooking({ ...booking, status: 'paid', paidCents, doorCode });
  });
  forgetDay(ctx, booking.roomId, booking.start);
}

/**
 * The hold ran out and then the money came. If nobody took the room in the
 * meantime the band gets it after all, otherwise all of the money goes back.
 */
async function takeLateMoney(ctx: Ctx, booking: Booking, paidCents: Cents): Promise<void> {
  const taken = await ctx.locks.run(`room:${booking.roomId}`, async () => {
    if (booking.start <= ctx.clock.now()) return true;
    if (!(await isFree(ctx, booking.roomId, booking.start, booking.end))) return true;
    await confirm(ctx, booking, paidCents);
    return false;
  });
  if (taken) await giveBack(ctx, booking, paidCents);
}

/** All of it, for a booking that never took place. */
async function giveBack(ctx: Ctx, booking: Booking, cents: Cents): Promise<void> {
  const sent = await sendRefund(ctx, booking.id, cents);
  const refund: Refund = { cents, state: sent ? 'sent' : 'open' };
  await ctx.store.putBooking({ ...booking, status: 'canceled', paidCents: cents, refund });
}

function entryFor(booking: Booking, event: CardEvent, kind: LedgerEntry['kind']): LedgerEntry {
  const { id: bookingId, houseId } = booking;
  return { id: newId('l'), kind, bookingId, houseId, cents: event.amountCents, at: event.at };
}
