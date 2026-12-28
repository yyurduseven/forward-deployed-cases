import { HOUSES, closedForAll } from './houses.ts';
import { priceOf, rulesFor } from './pricing.ts';
import type { PriceRules } from './pricing.ts';
import type { StoreData } from './store.ts';
import { MINUTE, toLocal } from './time.ts';
import type { Booking, Cents, Ms } from './types.ts';

// Who was wronged by the faults of 2026? This only reads. It prints booking ids and
// amounts, no names and no phone numbers, and it moves no money. A person decides.
//
// Bookings do not say who canceled them, or that they were moved. So where the file
// can not prove something, the finding is called "to check" and says what to look for.

export interface Finding {
  kind:
    | ('refund-lost' | 'refund-to-check')
    | ('counted-twice' | 'paid-too-much' | 'two-bands' | 'holiday');
  booking: string;
  house: string;
  cents: Cents;
  why: string;
}

export function audit(data: StoreData, now: Ms, zone: string): Finding[] {
  const out: Finding[] = [];
  const bookings = Object.values(data.bookings);
  const add = (kind: Finding['kind'], b: Booking, cents: Cents, why: string) =>
    out.push({ kind, booking: b.id, house: b.houseId, cents, why });

  // Same booking, same moment, same kind: one event that came more than once.
  const seen = new Set<string>();
  const again = new Set<string>();
  for (const e of [...data.ledger].sort((a, b) => a.at - b.at)) {
    const key = `${e.kind} ${e.bookingId} ${e.at}`;
    if (seen.has(key)) {
      const why = `${e.kind} counted again in the month report of ${toLocal(e.at, zone).slice(0, 7)}`;
      out.push({ kind: 'counted-twice', booking: e.bookingId, house: e.houseId, cents: e.cents, why });
      if (e.kind === 'payment') again.add(e.bookingId);
    }
    seen.add(key);
  }

  // What really went back, by the card company. The booking only says what we ordered.
  const back = new Map<string, Cents>();
  for (const e of data.ledger) if (e.kind === 'refund') back.set(e.bookingId, e.cents);
  for (const b of bookings) {
    const { refund } = b;
    const went = back.get(b.id) ?? 0;
    const twice = b.status === 'canceled' && again.has(b.id);
    if (refund && refund.state !== 'done' && went === 0) {
      const unsure = twice ? '. The payment came twice, so the amount may be too high' : '';
      add('refund-lost', b, refund.cents, `refund is "${refund.state}", and the card company has not said that it arrived${unsure}`);
    }
    if (twice && went > 0 && went === b.paidCents) {
      // The second event found a canceled booking and sent all the money back, whatever the rules said.
      add('refund-to-check', b, went, 'the payment came twice, and all of it went back. Was all of it due when they canceled?');
    }
    if (b.status === 'canceled' && !refund && b.paidCents > 0) {
      add('refund-to-check', b, b.paidCents, 'canceled less than two hours before the start, nothing went back. Was it us?');
    }

    const tooMuch = overcharged(data, b, zone);
    // Whoever canceled got a part of the wrong price back, so only the rest is open.
    const kept = b.paidCents > 0 ? 1 - (went || (refund?.cents ?? 0)) / b.paidCents : 1;
    if (tooMuch && kept > 0) {
      add('paid-too-much', b, Math.round(tooMuch.cents * kept), `paid ${b.paidCents}, by the rules ${b.paidCents - tooMuch.cents}: ${tooMuch.why}`);
    }

    const day = toLocal(b.start, zone).slice(0, 10);
    if (b.status === 'paid' && b.start > now && closedForAll(day)) {
      add('holiday', b, b.paidCents, `booked for ${day}, when we are closed`);
    }
  }

  const paid = bookings.filter((b) => b.status === 'paid').sort((a, b) => a.start - b.start);
  paid.forEach((a, i) => {
    for (const b of paid.slice(i + 1)) {
      if (b.start >= a.end) break;
      if (b.roomId === a.roomId) add('two-bands', b, b.paidCents, `same room and time as ${a.id}, ${toLocal(b.start, zone)}`);
    }
  });
  return out;
}

/**
 * Not "is this the right price": a booking that was moved keeps its old price, and the file does not say
 * that it was moved. The question is: is this exactly what one of the two price faults makes of it?
 */
function overcharged(data: StoreData, b: Booking, zone: string): { cents: Cents; why: string } | null {
  const house = HOUSES.find((h) => h.id === b.houseId);
  const room = house?.rooms.find((r) => r.id === b.roomId);
  if (!house || !room || b.paidCents === 0) return null;
  const member = b.memberId ? (data.members[b.memberId] ?? null) : null;
  const minutes = (b.end - b.start) / MINUTE;
  const price = (rules: PriceRules) => priceOf(house, room, b.start, minutes, member, zone, rules).totalCents;

  const rules = rulesFor(house);
  const mill = { ...rules, evening: { ...rules.evening, percent: 30 } };
  const above = (r: PriceRules) => ({ ...r, long: { ...r.long, minutes: r.long.minutes + 1 } });
  const right = price(rules);
  for (const [wrong, why] of [
    [price(mill), 'the evening price of Mill Yard'],
    [price(above(rules)), 'four hours without the discount'],
    [price(above(mill)), 'the evening price of Mill Yard, and four hours without the discount'],
  ] as const) {
    if (wrong > right && b.paidCents === wrong) return { cents: wrong - right, why };
  }
  return null;
}
