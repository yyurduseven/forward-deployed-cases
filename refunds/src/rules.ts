// What is owed, and why. No storage, no payments, no clock: the same input always gives the same answer.
import { nice, type Day, type Harm, type Order, type Unit } from './types.ts';

export const SETTINGS = {
  lateAfterWorkingDays: 2,
  lostAfterDays: 10,
  trackingGoodForDays: 2,
  reportWithinLate: 14,
  reportWithinOnTime: 3,
  sadWaitDays: 7,
  yesNeededOver: 6000,
};
export type Settings = typeof SETTINGS;

export interface Verdict { what: 'pay' | 'wait' | 'no' | 'ask'; why: string }

const DAY = 86400000;
const ms = (d: Day) => Date.parse(d + 'T00:00:00Z');
export const addDays = (d: Day, n: number): Day => new Date(ms(d) + n * DAY).toISOString().slice(0, 10);
export const daysBetween = (a: Day, b: Day) => Math.round((ms(b) - ms(a)) / DAY);
const earlier = (a: Day, b: Day) => (a < b ? a : b);

/** Monday to Friday, counted after `from` and up to `to`. Public holidays are not known here. */
export function workingDaysBetween(from: Day, to: Day): number {
  let n = 0;
  for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) {
    const wd = new Date(ms(d)).getUTCDay();
    if (wd !== 0 && wd !== 6) n++;
  }
  return n;
}

export type Parcel =
  | { state: 'arrived'; on: Day; late: boolean }
  | { state: 'lost'; since: Day }
  | { state: 'moving'; lostOn: Day }
  | { state: 'unread'; checked: Day };

export function parcel(o: Order, today: Day, s: Settings = SETTINGS): Parcel {
  if (o.arrived) {
    const held = o.frostFrom && o.frostTo ? workingDaysBetween(addDays(o.frostFrom, -1), o.frostTo) : 0;
    return { state: 'arrived', on: o.arrived, late: workingDaysBetween(o.promised, o.arrived) - held >= s.lateAfterWorkingDays };
  }
  const since = o.lastSeen ?? o.handed;
  const lostOn = addDays(since, s.lostAfterDays);
  if (today >= lostOn && daysBetween(o.checked, today) > s.trackingGoodForDays) return { state: 'unread', checked: o.checked };
  return today >= lostOn ? { state: 'lost', since } : { state: 'moving', lostOn };
}

/** One damaged unit in a parcel that arrived. */
export function decide(o: Order, u: Unit, harm: Harm, reported: Day, today: Day, s: Settings = SETTINGS): Verdict {
  if (u.kind === 'fee') return { what: 'no', why: 'The delivery fee is only paid back when the whole parcel is lost.' };
  if (u.kind === 'other' && harm !== 'broken') return { what: 'no', why: 'Being late does not harm it.' };
  const p = parcel(o, today, s);
  if (p.state !== 'arrived') return { what: 'no', why: 'The parcel has not arrived yet.' };
  if (reported < p.on) return { what: 'no', why: `That is before the parcel arrived on ${nice(p.on)}.` };

  const last = addDays(p.on, p.late ? s.reportWithinLate : s.reportWithinOnTime);
  const how = p.late ? 'late' : 'on time';
  if (reported > last) return { what: 'no', why: `It came ${how} on ${nice(p.on)}, and ${nice(last)} was the last day to report it.` };
  if (harm === 'sad') {
    const until = p.late ? earlier(addDays(reported, s.sadWaitDays), last) : last;
    return { what: 'wait', why: `Water it and wait. If it dies, we pay when we hear by ${nice(until)}.` };
  }
  if (harm !== 'died' && harm !== 'broken') return { what: 'no', why: 'Nobody knows what happened to it.' };
  return { what: 'pay', why: `It came ${how} on ${nice(p.on)} and was reported in time.` };
}

/** The whole parcel, when the customer says it never came. */
export function decideNeverCame(o: Order, today: Day, s: Settings = SETTINGS): Verdict {
  const p = parcel(o, today, s);
  if (p.state === 'arrived') return { what: 'no', why: `Tracking says it arrived on ${nice(p.on)}.` };
  if (p.state === 'unread') return { what: 'wait', why: `Tracking was last read on ${nice(p.checked)}. Read it again before calling the parcel lost.` };
  if (p.state === 'moving') return { what: 'wait', why: `It counts as lost on ${nice(p.lostOn)} if it does not move before then.` };
  return { what: 'pay', why: `No movement since ${nice(p.since)}, so it is lost.` };
}

/** Card first, because that is the customer's real money. Never more than what is left of either. */
export function split(cents: number, cardLeft: number, voucherLeft: number): { card: number; voucher: number } {
  const card = Math.min(cents, cardLeft);
  const voucher = cents - card;
  if (voucher > voucherLeft) throw new Error('more than what was paid');
  return { card, voucher };
}
