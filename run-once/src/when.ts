// The clock on the wall and the moments behind it. Works in a browser, too.
import type { When } from '../world/types.ts';

const formats = new Map<string, Intl.DateTimeFormat>();
/** What the clock on the wall shows at this moment: `2027-03-13T07:00:00`. */
export function wall(ms: number, zone: string): string {
  let f = formats.get(zone);
  if (!f) formats.set(zone, f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }));
  const p = Object.fromEntries(f.formatToParts(ms).map(x => [x.type, x.value]));
  return `${p['year']}-${p['month']}-${p['day']}T${p['hour']}:${p['minute']}:${p['second']}`;
}
const asIfUtc = (local: string): number => Date.parse(`${local}Z`);
/** How far the clock on the wall is ahead of UTC. */
const ahead = (ms: number, zone: string): number => { const s = Math.floor(ms / 1000) * 1000; return asIfUtc(wall(s, zone)) - s; };

/** The moment at which the clock on the wall shows this. The first of two if it does so twice; the end of the gap if it never does. */
export function moment(date: string, time: string, zone: string): number {
  const local = asIfUtc(`${date}T${time}:00`), early = ahead(local - 26 * 3600_000, zone), late = ahead(local + 26 * 3600_000, zone);
  const fits = [local - early, local - late].filter(ms => ahead(ms, zone) === local - ms);
  if (fits.length > 0) return Math.min(...fits);
  // The clock jumps over it. Look for the second in which it jumps.
  let before = local - Math.max(early, late), after = local - Math.min(early, late);
  while (after - before > 1000) { const middle = Math.floor((before + after) / 2000) * 1000; if (ahead(middle, zone) === early) before = middle; else after = middle; }
  return after;
}

const plusDays = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86400_000).toISOString().slice(0, 10);
/** One time of a job: the moment, and what the paper says. The paper decides who is newer if two times become the same moment. */
export interface Time { at: number; paper: string }

/** The first time after this moment, or null if there is none. */
export function next(when: When, after: number, zone: string): Time | null {
  const time = (date: string): Time => ({ at: moment(date, when.at, zone), paper: `${date}T${when.at}` });
  if ('on' in when) { const t = time(when.on); return t.at > after ? t : null; }
  const today = wall(after, zone).slice(0, 10);
  if (when.every === 'day') { for (let d = -1; ; d++) { const t = time(plusDays(today, d)); if (t.at > after) return t; } }
  for (let m = 0; ; m++) {
    const first = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 + m, when.day)), t = time(first.toISOString().slice(0, 10));
    if (t.at > after) return t;
  }
}

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/, only = (o: object, ...keys: string[]): boolean => Object.keys(o).sort().join() === [...keys].sort().join();
/** What is wrong with it, or null. */
export function wrongWhen(when: unknown): string | null {
  if (typeof when !== 'object' || when === null) return '`when` is missing';
  const w = when as Record<string, unknown>;
  if (typeof w['at'] !== 'string' || !TIME.test(w['at'])) return '`at` has to be a time like 07:00';
  if (only(w, 'on', 'at')) { const d = w['on']; return typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().slice(0, 10) === d ? null : '`on` has to be a day like 2027-03-13'; }
  if (only(w, 'every', 'at') && w['every'] === 'day') return null;
  if (only(w, 'every', 'day', 'at') && w['every'] === 'month') return Number.isInteger(w['day']) && (w['day'] as number) >= 1 && (w['day'] as number) <= 28 ? null : '`day` has to be 1 to 28';
  return '`when` has to be a day, every day, or a day of every month';
}

/** Whether this moment is in the quiet hours, `["21:00", "08:00"]`, and when they end. */
export function quietUntil(ms: number, [from, to]: readonly [string, string], zone: string): number | null {
  const now = wall(ms, zone), time = now.slice(11, 16), date = now.slice(0, 10), over = from > to;
  if (over ? time < from && time >= to : time < from || time >= to) return null;
  return moment(over && time >= from ? plusDays(date, 1) : date, to, zone);
}
export const isTime = (s: unknown): s is string => typeof s === 'string' && TIME.test(s);
