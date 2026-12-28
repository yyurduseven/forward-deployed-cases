import { BookingError } from './types.ts';
import type { Ms } from './types.ts';

// House time in, house time out. This is the only file that knows about time
// zones. A "local" string is 'YYYY-MM-DDTHH:mm', a day is 'YYYY-MM-DD',
// a month is 'YYYY-MM'.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(zone: string): Intl.DateTimeFormat {
  let format = formats.get(zone);
  if (!format) {
    const two = '2-digit';
    const wanted = { year: 'numeric', month: two, day: two, hour: two, minute: two } as const;
    format = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', ...wanted });
    formats.set(zone, format);
  }
  return format;
}

export function toLocal(at: Ms, zone: string): string {
  const parts: Record<string, string> = {};
  for (const part of formatFor(zone).formatToParts(at)) parts[part.type] = part.value;
  return `${parts['year']}-${parts['month']}-${parts['day']}T${parts['hour']}:${parts['minute']}`;
}

/** How far house time is ahead of UTC at that moment (negative in the US). */
function offsetAt(at: Ms, zone: string): Ms {
  const minute = Math.floor(at / MINUTE) * MINUTE;
  return Date.parse(`${toLocal(minute, zone)}:00Z`) - minute;
}

export function toEpoch(local: string, zone: string): Ms {
  const asUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local) ? Date.parse(`${local}:00Z`) : NaN;
  // Date.parse lets a February 30 through, so look at what came out of it
  if (Number.isNaN(asUtc) || new Date(asUtc).toISOString().slice(0, 16) !== local) {
    throw new BookingError('bad-request', `Not a time: ${local}`);
  }
  // The offset can differ between asUtc and the real moment, so look twice.
  const guess = asUtc - offsetAt(asUtc, zone);
  return asUtc - offsetAt(guess, zone);
}

export function dayOf(local: string): string {
  return local.slice(0, 10);
}

export function timeOf(local: string): string {
  return local.slice(11, 16);
}

/** '18:30' is 1110. '24:00' is fine too, some houses close then. */
export function minutesOf(time: string): number {
  return Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
}

/** 1110 is '18:30'. */
export function clockTime(minutes: number): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(Math.floor(minutes / 60))}:${two(minutes % 60)}`;
}

/** 0 is Sunday. */
export function weekdayOf(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function nextDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

export function startOfDay(day: string, zone: string): Ms {
  return toEpoch(`${day}T00:00`, zone);
}

/** First moment of the month and first moment of the next one. */
export function monthRange(month: string, zone: string): { from: Ms; to: Ms } {
  const from = startOfDay(`${month}-01`, zone);
  const [year = 0, number = 0] = month.split('-').map(Number);
  const next = number === 12 ? `${year + 1}-01` : `${year}-${String(number + 1).padStart(2, '0')}`;
  return { from, to: startOfDay(`${next}-01`, zone) };
}

/** Gives up after a while. What is under way can still arrive. */
export async function withTimeout<T>(work: Promise<T>, limit: Ms): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const tooLong = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('no answer')), limit);
  });
  try {
    return await Promise.race([work, tooLong]);
  } finally {
    clearTimeout(timer);
  }
}
