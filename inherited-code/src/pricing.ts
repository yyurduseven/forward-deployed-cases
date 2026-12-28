import { memberPercent } from './members.ts';
import { dayOf, timeOf, toLocal, weekdayOf } from './time.ts';
import type { Cents, House, Member, Ms, Quote, Room } from './types.ts';

export interface PriceRules {
  evening: { from: string; percent: number };
  weekend: { days: readonly number[]; percent: number };
  long: { minutes: number; percent: number };
}

const USUAL_RULES: PriceRules = {
  evening: { from: '18:00', percent: 20 },
  weekend: { days: [0, 6], percent: 15 },
  long: { minutes: 4 * 60, percent: 10 },
};

export function rulesFor(house: House): PriceRules {
  // A copy of `evening` too. Changing the shared one would change every house.
  const evening = { ...USUAL_RULES.evening, percent: house.eveningPercent ?? USUAL_RULES.evening.percent };
  return { ...USUAL_RULES, evening };
}

/** Whole cents, half a cent goes up. */
export function percentOf(cents: Cents, percent: number): Cents {
  return Math.round((cents * percent) / 100);
}

function sumOf(lines: Quote['lines']): Cents {
  return lines.reduce((sum, line) => sum + line.cents, 0);
}

export function dollars(cents: Cents): string {
  const sign = cents < 0 ? '-' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

/**
 * The price of one booking, line by line. The time of the start decides about
 * evening and weekend for the whole booking, we do not split it by the hour.
 */
export function priceOf(
  house: House,
  room: Room,
  start: Ms,
  minutes: number,
  member: Member | null,
  zone: string,
  rules: PriceRules = rulesFor(house),
): Quote {
  const local = toLocal(start, zone);
  const day = dayOf(local);

  const base = Math.round((room.centsPerHour * minutes) / 60);
  const lines: Quote['lines'] = [{ label: 'Room', cents: base }];

  // Surcharges both count from the plain room price.
  if (timeOf(local) >= rules.evening.from) {
    lines.push({ label: 'Evening', cents: percentOf(base, rules.evening.percent) });
  }
  if (rules.weekend.days.includes(weekdayOf(day))) {
    lines.push({ label: 'Weekend', cents: percentOf(base, rules.weekend.percent) });
  }

  // Discounts count from what is on the bill so far, long bookings first.
  if (minutes >= rules.long.minutes) {
    lines.push({ label: 'Long booking', cents: -percentOf(sumOf(lines), rules.long.percent) });
  }
  const off = member ? memberPercent(member, day) : 0;
  if (off > 0) {
    lines.push({ label: 'Member', cents: -percentOf(sumOf(lines), off) });
  }

  return { lines, totalCents: sumOf(lines) };
}
