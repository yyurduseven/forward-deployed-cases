import { findRoom, hoursOn } from './houses.ts';
import { MINUTE, dayOf, minutesOf, nextDay, startOfDay, toLocal } from './time.ts';
import type { Booking, Ctx, Ms } from './types.ts';

/** Held and paid bookings keep others out, the rest is history. */
function blocks(booking: Booking): boolean {
  return booking.status === 'held' || booking.status === 'paid';
}

/** Asks the store itself, never the cache. */
export async function isFree(ctx: Ctx, roomId: string, start: Ms, end: Ms, exceptId?: string) {
  const there = await ctx.store.bookingsInRoom(roomId, start, end);
  return !there.some((booking) => blocks(booking) && booking.id !== exceptId);
}

function keyFor(roomId: string, day: string): string {
  return `${roomId} ${day}`;
}

/**
 * The starts on that day from which the shortest booking still fits. This is
 * what the web page asks for most, so the bookings behind it are cached.
 */
export async function freeSlots(ctx: Ctx, roomId: string, day: string): Promise<string[]> {
  const { zone, shortestMinutes, stepMinutes } = ctx.settings;
  const { house } = findRoom(roomId);
  const from = startOfDay(day, zone);
  const to = startOfDay(nextDay(day), zone);
  const hours = hoursOn(house, day);
  if (!hours) return [];

  const booked = await ctx.days.get(keyFor(roomId, day), async () =>
    (await ctx.store.bookingsInRoom(roomId, from, to)).filter(blocks),
  );

  const slots: string[] = [];
  const last = minutesOf(hours.close) - shortestMinutes;
  for (let minute = minutesOf(hours.open); minute <= last; minute += stepMinutes) {
    const start = from + minute * MINUTE;
    const end = start + shortestMinutes * MINUTE;
    if (start < ctx.clock.now()) continue;
    if (booked.some((booking) => booking.start < end && booking.end > start)) continue;
    slots.push(toLocal(start, zone));
  }
  return slots;
}

/** The next question about that day goes to the store again. */
export function forgetDay(ctx: Ctx, roomId: string, at: Ms): void {
  ctx.days.forget(keyFor(roomId, dayOf(toLocal(at, ctx.settings.zone))));
}
