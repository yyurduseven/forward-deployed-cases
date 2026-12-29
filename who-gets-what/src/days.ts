// A day is a whole number: so many days after January 1, 1970.

const LENGTH = 86_400_000;
/** The number of a day like 2024-02-29, or null if there is no such day in the calendar. */
export function dayOf(text: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || text.startsWith('0000')) return null;
  const ms = Date.parse(`${text}T00:00:00Z`); return Number.isNaN(ms) || new Date(ms).toISOString().slice(0, 10) !== text ? null : ms / LENGTH;
}
export const textOf = (day: number): string => new Date(day * LENGTH).toISOString().slice(0, 10);
/** The first January 1 after this day. */
export function newYear(day: number): number { const d = new Date(day * LENGTH); return d.setUTCFullYear(d.getUTCFullYear() + 1, 0, 1) / LENGTH; }
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** January 1, 1970 was a Thursday. */
export const weekday = (day: number): string => ['Thursday', 'Friday', 'Saturday', 'Sunday', 'Monday', 'Tuesday', 'Wednesday'][((day % 7) + 7) % 7]!;
/** January 8, 2027 */
export function longDay(day: number): string { const d = new Date(day * LENGTH); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`; }

/** The days of the year on which American banks are closed. Which Monday or Thursday of the month, or 0 for a fixed day. */
const CLOSED: readonly (readonly [name: string, month: number, day: number])[] = [["New Year's Day", 1, 1], ['Juneteenth', 6, 19], ['Independence Day', 7, 4], ['Veterans Day', 11, 11], ['Christmas Day', 12, 25]];
const NTH: readonly (readonly [name: string, month: number, weekday: string, nth: number])[] = [['Martin Luther King Jr. Day', 1, 'Monday', 3], ["Washington's Birthday", 2, 'Monday', 3], ['Memorial Day', 5, 'Monday', -1], ['Labor Day', 9, 'Monday', 1], ['Columbus Day', 10, 'Monday', 2], ['Thanksgiving Day', 11, 'Thursday', 4]];
/** The name of the bank holiday on this day, or null. One that falls on a Sunday is kept on the Monday after it. */
export function holiday(day: number): string | null {
  const d = new Date(day * LENGTH), month = d.getUTCMonth() + 1, date = d.getUTCDate(), name = weekday(day), before = new Date((day - 1) * LENGTH);
  for (const [what, m, on] of CLOSED) if ((m === month && on === date) || (name === 'Monday' && before.getUTCMonth() + 1 === m && before.getUTCDate() === on)) return what;
  for (const [what, m, on, nth] of NTH) if (m === month && on === name && (nth > 0 ? Math.ceil(date / 7) === nth : new Date((day + 7) * LENGTH).getUTCMonth() + 1 !== month)) return what;
  return null;
}
