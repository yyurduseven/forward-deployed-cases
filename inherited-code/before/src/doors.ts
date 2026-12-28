import { findHouse } from './houses.ts';
import { BookingError } from './types.ts';
import type { Ctx, DoorAnswer, DoorRequest } from './types.ts';

// Codes for the keypads. A code has four digits and is good for the front
// door of the house and for the one room that was booked.

const DIGITS = '12346789';

function randomCode(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (byte) => DIGITS[byte % DIGITS.length]).join('');
}

/** A code that no coming booking has. Call it under the 'codes' lock. */
export async function newDoorCode(ctx: Ctx): Promise<string> {
  const now = ctx.clock.now();
  const inUse = new Set(
    (await ctx.store.bookingsWith('paid'))
      .filter((booking) => booking.end + ctx.settings.doorLate >= now)
      .map((booking) => booking.doorCode),
  );
  for (;;) {
    const code = randomCode(ctx.settings.codeLength);
    if (!inUse.has(code)) return code;
  }
}

/**
 * Asked by the door system for every code that is typed in. The band may come
 * a little early and has some time at the end to carry the gear out.
 */
export async function checkDoor(ctx: Ctx, request: DoorRequest): Promise<DoorAnswer> {
  const house = findHouse(request.houseId);
  const known = request.door === 'front' || house?.rooms.some((room) => room.id === request.door);
  if (!house || !known) {
    throw new BookingError('unknown-room', `No door ${request.door} in ${request.houseId}`);
  }

  const { doorEarly, doorLate } = ctx.settings;
  const now = ctx.clock.now();
  // Old codes come back after a while, so there can be more than one.
  const bookings = (await ctx.store.bookingsByCode(house.id, request.code)).filter(
    (booking) => booking.status === 'paid',
  );
  if (bookings.length === 0) return { open: false, reason: 'unknown-code' };

  const current = bookings.find(
    (booking) => now >= booking.start - doorEarly && now <= booking.end + doorLate,
  );
  if (!current) {
    const early = bookings.some((booking) => now < booking.start);
    return { open: false, reason: early ? 'too-early' : 'too-late' };
  }
  if (request.door !== 'front' && request.door !== current.roomId) {
    return { open: false, reason: 'wrong-room' };
  }
  return { open: true, bookingId: current.id };
}
