import { forgetDay, isFree } from './availability.ts';
import { findHouse, findRoom, isOpen } from './houses.ts';
import { findMember } from './members.ts';
import { sendRefund } from './payments.ts';
import { percentOf, priceOf } from './pricing.ts';
import { newId } from './store.ts';
import { HOUR, MINUTE, nextDay, startOfDay, toEpoch, toLocal, withTimeout } from './time.ts';
import { BookingError } from './types.ts';
import type { Booking, BookingView, BookRequest, Ctx, House } from './types.ts';
import type { Ms, Quote, QuoteRequest, Refund } from './types.ts';

// The life of a booking, by status:
//
// held      the room is kept while the band pays
// paid      the band is in and has a door code
// expired   nobody paid in time. Late money can still make it paid.
// canceled  by the band or by us, or late money that we sent back

function viewOf(ctx: Ctx, booking: Booking): BookingView {
  const { id, houseId, roomId, status, priceCents, refund } = booking;
  const start = toLocal(booking.start, ctx.settings.zone);
  const end = toLocal(booking.end, ctx.settings.zone);
  const doorCode = status === 'paid' ? booking.doorCode : null;
  return { id, houseId, roomId, start, end, status, priceCents, doorCode, refund };
}

export async function getBooking(ctx: Ctx, bookingId: string): Promise<BookingView | null> {
  const booking = await ctx.store.getBooking(bookingId);
  return booking && viewOf(ctx, booking);
}

/** The paid bookings of one house on one day, in the order in which the bands come. No phone numbers. */
export async function dayList(ctx: Ctx, houseId: string, day: string) {
  const house = findHouse(houseId);
  if (!house) throw new BookingError('unknown-room', `There is no house ${houseId}`);
  const { zone } = ctx.settings;
  const from = startOfDay(day, zone);
  const to = startOfDay(nextDay(day), zone);
  const all = [];
  for (const room of house.rooms) all.push(...(await ctx.store.bookingsInRoom(room.id, from, to)));
  return all
    .filter((booking) => booking.status === 'paid')
    .sort((a, b) => a.start - b.start || a.roomId.localeCompare(b.roomId))
    .map((booking) => ({ ...viewOf(ctx, booking), band: booking.band }));
}

async function mustFind(ctx: Ctx, bookingId: string): Promise<Booking> {
  const booking = await ctx.store.getBooking(bookingId);
  if (!booking) throw new BookingError('unknown-booking', `There is no booking ${bookingId}`);
  return booking;
}

function checkLength(ctx: Ctx, minutes: number): void {
  const { shortestMinutes, longestMinutes, stepMinutes } = ctx.settings;
  const fits = minutes >= shortestMinutes && minutes <= longestMinutes;
  if (!fits || minutes % stepMinutes !== 0) {
    throw new BookingError('bad-request', 'We rent by the half hour, from one hour up to eight');
  }
}

function checkWhen(ctx: Ctx, house: House, start: Ms, minutes: number): void {
  const { zone, stepMinutes } = ctx.settings;
  if (start < ctx.clock.now()) throw new BookingError('in-past', 'That time is over');
  if ((start / MINUTE) % stepMinutes !== 0) {
    throw new BookingError('bad-request', 'Bookings start on the hour or at half past');
  }
  if (!isOpen(house, start, minutes, zone)) {
    throw new BookingError('closed', `${house.name} is not open all of that time`);
  }
}

// --- Price and booking ---

export async function quote(ctx: Ctx, request: QuoteRequest): Promise<Quote> {
  const { zone } = ctx.settings;
  const { house, room } = findRoom(request.roomId);
  checkLength(ctx, request.minutes);
  const member = request.memberId === undefined ? null : await findMember(ctx, request.memberId);
  return priceOf(house, room, toEpoch(request.start, zone), request.minutes, member, zone);
}

/**
 * Keeps the room for the band and orders the payment. The booking is only
 * real when the card event comes in, see payments.ts.
 */
export async function book(ctx: Ctx, request: BookRequest) {
  const { house, room } = findRoom(request.roomId);
  const start = toEpoch(request.start, ctx.settings.zone);
  const band = request.band.trim();
  const phone = request.phone.trim();
  if (!band || !phone) throw new BookingError('bad-request', 'We need a band and a phone number');
  checkLength(ctx, request.minutes);
  checkWhen(ctx, house, start, request.minutes);

  const { totalCents } = await quote(ctx, request);
  const now = ctx.clock.now();
  const booking: Booking = {
    id: newId('b'),
    houseId: house.id,
    roomId: room.id,
    start,
    end: start + request.minutes * MINUTE,
    firstStart: start,
    band,
    phone,
    memberId: request.memberId ?? null,
    status: 'held',
    priceCents: totalCents,
    paidCents: 0,
    createdAt: now,
    holdUntil: now + ctx.settings.holdFor,
    doorCode: null,
    remindedAt: null,
    refund: null,
  };

  await ctx.locks.run(`room:${room.id}`, async () => {
    if (!(await isFree(ctx, room.id, booking.start, booking.end))) {
      throw new BookingError('taken', `${room.name} is taken at that time`);
    }
    await ctx.store.putBooking(booking);
  });
  forgetDay(ctx, room.id, booking.start);

  // Not under the lock: the provider can be slow and the room is already ours.
  const order = { reference: booking.id, amountCents: booking.priceCents };
  const answer = await ctx.outside(async () => {
    try {
      return await withTimeout(ctx.provider.createPayment(order), ctx.settings.cardTimeout);
    } catch (err) {
      return { failed: String(err) };
    }
  });
  if ('payUrl' in answer) return { ...viewOf(ctx, booking), payUrl: answer.payUrl };

  ctx.log('error', 'createPayment', { booking: booking.id, msg: answer.failed });
  await ctx.store.putBooking({ ...booking, status: 'expired' });
  forgetDay(ctx, room.id, booking.start);
  throw new BookingError('card-provider', 'We can not take cards right now. Nothing was booked.');
}

/** Timer job. Lets go of the rooms that nobody paid for in time. */
export async function releaseHolds(ctx: Ctx): Promise<number> {
  const now = ctx.clock.now();
  const held = await ctx.store.bookingsWith('held');
  let released = 0;
  for (const { id } of held.filter((booking) => booking.holdUntil <= now)) {
    await ctx.locks.run(`booking:${id}`, async () => {
      // The money can have come in since we made the list.
      const booking = await mustFind(ctx, id);
      if (booking.status !== 'held') return;
      await ctx.store.putBooking({ ...booking, status: 'expired' });
      forgetDay(ctx, booking.roomId, booking.start);
      released += 1;
    });
  }
  return released;
}

// --- Moving ---

type Place = { roomId: string; start: string };

/**
 * Another room of the same house, another time, or both. The length and the
 * price stay as they are, and so does the door code.
 */
export async function moveBooking(ctx: Ctx, bookingId: string, to: Place) {
  const { house, room } = findRoom(to.roomId);
  const start = toEpoch(to.start, ctx.settings.zone);

  return ctx.locks.run(`booking:${bookingId}`, async () => {
    const booking = await mustFind(ctx, bookingId);
    if (booking.status !== 'paid') {
      throw new BookingError('wrong-state', 'Only a paid booking can be moved');
    }
    if (booking.houseId !== house.id) {
      throw new BookingError('wrong-house', 'A booking stays in its house');
    }
    if (booking.start - ctx.clock.now() < ctx.settings.moveUntil) {
      throw new BookingError('too-late', 'It is less than two hours to go');
    }
    const length = booking.end - booking.start;
    checkWhen(ctx, house, start, length / MINUTE);

    // The room it goes to. The one it leaves can only get emptier.
    const moved = await ctx.locks.run(`room:${room.id}`, async () => {
      if (!(await isFree(ctx, room.id, start, start + length, booking.id))) {
        throw new BookingError('taken', `${room.name} is taken at that time`);
      }
      const place = { roomId: room.id, start, end: start + length };
      const firstStart = Math.min(booking.firstStart, start);
      const next: Booking = { ...booking, ...place, firstStart, remindedAt: null, textUnsure: false, textRefused: 0 };
      await ctx.store.putBooking(next);
      return next;
    });

    forgetDay(ctx, booking.roomId, booking.start);
    forgetDay(ctx, moved.roomId, moved.start);
    return viewOf(ctx, moved);
  });
}

// --- Canceling and money back ---

/** How much of the money goes back, in percent. The rules are in NOTES.md. */
function refundPercent(booking: Booking, now: Ms, by: 'band' | 'house'): number {
  if (by === 'house') return 100;
  const hoursLeft = (booking.firstStart - now) / HOUR;
  if (hoursLeft < 2) return 0;
  return hoursLeft >= 24 ? 100 : 50;
}

/**
 * Takes a booking off the calendar and sends back what the rules say.
 * Canceling twice does no harm, the second call only looks.
 */
export async function cancelBooking(ctx: Ctx, bookingId: string, by: 'band' | 'house') {
  return ctx.locks.run(`booking:${bookingId}`, async () => {
    const booking = await mustFind(ctx, bookingId);
    if (booking.status === 'canceled') return viewOf(ctx, booking);
    const now = ctx.clock.now();
    if (now >= booking.end) throw new BookingError('too-late', 'That rehearsal is over');

    // Nothing was paid yet for a hold. If money still comes it goes back.
    const percent = booking.status === 'paid' ? refundPercent(booking, now, by) : 0;
    const cents = percentOf(booking.paidCents, percent);
    const refund: Refund | null = cents > 0 ? { cents, state: 'open' } : null;

    // The room first. The band must not keep it because the money is slow.
    let canceled: Booking = { ...booking, status: 'canceled', refund };
    await ctx.store.putBooking(canceled);
    forgetDay(ctx, booking.roomId, booking.start);

    // If the provider does not take it, it stays open and retryRefunds has another go.
    if (refund && (await sendRefund(ctx, booking.id, refund.cents))) {
      canceled = { ...canceled, refund: { ...refund, state: 'sent' } };
      await ctx.store.putBooking(canceled);
    }
    return viewOf(ctx, canceled);
  });
}

/** Timer job. Refunds that the provider did not take the first time. */
export async function retryRefunds(ctx: Ctx): Promise<number> {
  const canceled = await ctx.store.bookingsWith('canceled');
  let sent = 0;
  for (const { id } of canceled.filter((booking) => booking.refund?.state === 'open')) {
    await ctx.locks.run(`booking:${id}`, async () => {
      const booking = await mustFind(ctx, id);
      if (booking.refund?.state !== 'open') return;
      if (!(await sendRefund(ctx, id, booking.refund.cents))) return;
      await ctx.store.putBooking({ ...booking, refund: { ...booking.refund, state: 'sent' } });
      sent += 1;
    });
  }
  return sent;
}
