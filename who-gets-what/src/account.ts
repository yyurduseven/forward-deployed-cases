// The account of one person, apart from everybody else: 7.3 and 7.4. It goes from one thing that happens to the next, and keeps every step for the page.
import { newYear } from './days.ts';
import { min } from './money.ts';

/** So many days on the same money. */
export interface Stretch { from: number; days: number; capital: bigint; /** Return of the years before, which earns like capital. */ old: bigint }
/** From one occasion of Schedule C, 2 to the next: the stretches are added up, and rounded once. */
export interface Period { stretches: Stretch[]; /** The day after the last one. */ to: number; earned: bigint; why: 'year' | 'payment' }

/** How the return is worked out. The second set is only for taking the old sheet apart. */
export interface Habits { /** What earns, once a year is closed: all return that is still owing, or only that of the last year. */ compounds: 'all' | 'last year'; /** Rounded on the day of every payment, or only if return is paid on it. */ rounds: 'always' | 'if paid' }
export const AGREEMENT: Habits = { compounds: 'all', rounds: 'always' };

/** 8 percent of a year with 365 days: one cent earns 8 / 36,500 of a cent on each day. */
export const RATE = 8n, YEAR = 36_500n;

export class Account {
  /** Everything that counts so far: the weight of 7.2. */ paidIn = 0n;
  /** Unreturned Capital. */ capital = 0n;
  /** Return that is owing from closed years. It earns, too: 7.4(c). */ old = 0n;
  /** Return that is owing from this year. */ fresh = 0n;
  readonly periods: Period[] = [];
  /** Owing from closed years, but forgotten by the sheet. */ private asleep = 0n;
  private stretches: Stretch[] = [];
  /** Cents times days since the last occasion. */ private product = 0n;
  /** All days before this one have earned. */ private at: number | null = null;
  private readonly habits: Habits;
  constructor(habits: Habits = AGREEMENT) { this.habits = habits; }

  get owing(): bigint { return this.asleep + this.old + this.fresh; }

  /** Lets all days before this one earn, and closes each December 31 on the way. */
  until(day: number): void {
    this.at ??= day;
    while (this.at < day) {
      const year = newYear(this.at), to = Math.min(day, year), days = to - this.at, earning = this.capital + this.old;
      if (earning > 0n) { this.stretches.push({ from: this.at, days, capital: this.capital, old: this.old }); this.product += earning * BigInt(days); }
      this.at = to;
      if (to === year) { this.occasion('year'); if (this.habits.compounds === 'last year') { this.asleep += this.old; this.old = this.fresh; } else this.old += this.fresh; this.fresh = 0n; }
    }
  }
  /** Rounded down, once for the person. The fraction is dropped. */
  private occasion(why: Period['why']): void {
    const earned = (this.product * RATE) / YEAR; this.fresh += earned; this.product = 0n;
    if (this.stretches.length > 0) this.periods.push({ stretches: this.stretches, to: this.at!, earned, why }); this.stretches = [];
  }
  /** Money that counts from this day on. */
  add(day: number, cents: bigint): void { this.until(day); this.paidIn += cents; this.capital += cents; }
  /** 7.3 for the share of this person: capital, then return, the oldest first. What is left is profit. */
  pay(day: number, share: bigint): { capital: bigint; preferred: bigint; profit: bigint; owing: bigint } {
    this.until(day); if (this.habits.rounds === 'always' || share > this.capital) this.occasion('payment');
    const owing = this.owing, capital = min(share, this.capital), preferred = min(share - capital, owing); this.capital -= capital;
    let rest = preferred; for (const pot of ['asleep', 'old', 'fresh'] as const) { const part = min(rest, this[pot]); this[pot] -= part; rest -= part; }
    return { capital, preferred, profit: share - capital - preferred, owing };
  }
}
