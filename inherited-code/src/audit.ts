import { HOUSES, closedForAll } from './houses.ts';
import { priceOf } from './pricing.ts';
import type { StoreData } from './store.ts';
import { DAY, HOUR, toLocal } from './time.ts';
import type { Cents, Ms } from './types.ts';

// Who was wronged by the faults of 2026? This only reads. It prints booking ids and
// amounts, no names and no phone numbers, and it moves no money. A person decides.

export interface Finding {
  kind: 'refund-lost' | 'refund-to-check' | 'counted-twice' | 'paid-too-much' | 'two-bands' | 'holiday';
  booking: string;
  house: string;
  cents: Cents;
  why: string;
}

export function audit(data: StoreData, now: Ms, zone: string): Finding[] {
  const out: Finding[] = [];
  const bookings = Object.values(data.bookings);
  const byId = new Map(bookings.map((booking) => [booking.id, booking]));
  const back = new Set(data.ledger.filter((e) => e.kind === 'refund').map((e) => e.bookingId));

  // The card company tells us when money is back. If it never did, the money is not back.
  for (const b of bookings) {
    const found = { booking: b.id, house: b.houseId };
    if (b.refund && b.refund.state !== 'done' && !back.has(b.id) && now - b.start > -30 * DAY) {
      const why = `refund is "${b.refund.state}", and the card company has not said that it arrived`;
      out.push({ ...found, kind: 'refund-lost', cents: b.refund.cents, why });
    }
    // We do not keep who canceled. If it was us, the band should have got everything.
    if (b.status === 'canceled' && !b.refund && b.paidCents > 0) {
      const why = 'canceled less than two hours before the start, nothing went back. Was it us?';
      out.push({ ...found, kind: 'refund-to-check', cents: b.paidCents, why });
    }
    if (b.status === 'paid') {
      const right = priceNow(data, b.id, zone);
      if (right !== null && b.paidCents > right) {
        out.push({ ...found, kind: 'paid-too-much', cents: b.paidCents - right, why: `paid ${b.paidCents}, by the rules ${right}` });
      }
      const day = toLocal(b.start, zone).slice(0, 10);
      if (b.start > now && closedForAll(day)) {
        out.push({ ...found, kind: 'holiday', cents: b.paidCents, why: `booked for ${day}, when we are closed` });
      }
    }
  }

  // Same booking, same moment, same kind: one event that came more than once.
  const seen = new Set<string>();
  for (const e of [...data.ledger].sort((a, b) => a.at - b.at)) {
    const key = `${e.kind} ${e.bookingId} ${e.at}`;
    if (seen.has(key)) {
      const why = `${e.kind} counted again in the month report of ${toLocal(e.at, zone).slice(0, 7)}`;
      out.push({ kind: 'counted-twice', booking: e.bookingId, house: byId.get(e.bookingId)?.houseId ?? e.houseId, cents: e.cents, why });
    }
    seen.add(key);
  }

  const paid = bookings.filter((b) => b.status === 'paid').sort((a, b) => a.start - b.start);
  paid.forEach((a, i) => {
    for (const b of paid.slice(i + 1)) {
      if (b.start >= a.end) break;
      if (b.roomId === a.roomId) {
        out.push({ kind: 'two-bands', booking: b.id, house: b.houseId, cents: b.paidCents, why: `same room and time as ${a.id}, ${toLocal(b.start, zone)}` });
      }
    }
  });
  return out;
}

/** What the booking would cost today by the rules. Null for a moved one: it keeps its old price. */
function priceNow(data: StoreData, id: string, zone: string): Cents | null {
  const b = data.bookings[id]!;
  if (b.firstStart !== b.start) return null;
  const house = HOUSES.find((h) => h.id === b.houseId);
  const room = house?.rooms.find((r) => r.id === b.roomId);
  if (!house || !room) return null;
  const member = b.memberId ? (data.members[b.memberId] ?? null) : null;
  return priceOf(house, room, b.start, (b.end - b.start) / (HOUR / 60), member, zone).totalCents;
}
