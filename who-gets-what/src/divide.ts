// Who gets what: Article 7, from the sale to the list. The books go in, and nothing else is known. No disk, no clock: the page in the browser uses the same file.
import type { Distribution, Expense, Input, Line, Output } from '../fund/types.ts';
import { AGREEMENT, Account } from './account.ts';
import type { Habits, Period } from './account.ts';
import { Refused } from './books.ts';
import { dayOf } from './days.ts';
import { min, split, sum } from './money.ts';

export interface Contribution { day: number; due: number; received: number; cents: bigint; charge: bigint; call: string }
/** One person in one distribution, as 7.6(a) wants it: before any correction. */
export interface Part { code: string; paidIn: bigint; share: bigint; extra: boolean; owing: bigint; capital: bigint; preferred: bigint; profit: bigint; /** Taken from this person for the Manager. */ carry: bigint; bps: bigint; /** Everything that was earned since the last distribution. */ periods: Period[]; unreturned: bigint; total: bigint }
export interface Divided { id: string; day: number; proceeds: bigint; deducted: Expense[]; amount: bigint; paidIn: bigint; parts: Map<string, Part>; carry: bigint }
export interface Answer { output: Output; /** All distributions, the one of now last. */ all: Divided[]; /** What each should have had so far, less what each did have. */ open: Map<string, bigint>; corrections: Map<string, bigint>; contributions: Map<string, Contribution[]> }

const day = (text: string): number => dayOf(text)!, GRACE = 5, CARRY = 2000n;
/** Article 1: the Manager's own costs are not Fund Expenses. */
const FUND = new Set(['sale', 'audit', 'legal', 'tax', 'bank']);

/** Article 1, Contribution Day: the Due Date, unless the money came later than the fifth day after it. */
export function contributions({ ledger }: Input): Map<string, Contribution[]> {
  const due = new Map(ledger.calls.map(c => [c.id, day(c.due)])), out = new Map<string, Contribution[]>();
  for (const p of ledger.payments) { const d = due.get(p.call)!, received = day(p.received); (out.get(p.person) ?? out.set(p.person, []).get(p.person)!).push({ due: d, received, day: received <= d + GRACE ? d : received, cents: BigInt(p.amount_cents - p.late_charge_cents), charge: BigInt(p.late_charge_cents), call: p.call }); }
  for (const list of out.values()) list.sort((a, b) => a.day - b.day || a.received - b.received); return out;
}

const sorted = <T extends { code: string }>(register: readonly T[]): T[] => [...register].sort((a, b) => (a.code < b.code ? -1 : 1));

/** Every distribution, from the first one to that of now, as the agreement wants it (7.6(a)). */
export function history(input: Input, habits: Habits = AGREEMENT): Divided[] {
  const { fund, ledger } = input, people = sorted(fund.register), paid = contributions(input);
  const accounts = new Map(people.map(p => [p.code, new Account(habits)])), waiting = new Map(people.map(p => [p.code, [...(paid.get(p.code) ?? [])]]));
  const all: Divided[] = []; let before = -Infinity;
  for (const d of [...past(input), input.distribution] as Distribution[]) {
    const at = day(d.pay_date), proceeds = BigInt(d.proceeds_cents);
    // 7.1. What is divided. If the bills are greater than the sale, the Manager bears it, and it does not come back.
    const deducted = ledger.expenses.filter(e => e.paid_from === 'proceeds' && FUND.has(e.kind) && day(e.date) > before && day(e.date) <= at), bills = sum(deducted.map(e => BigInt(e.amount_cents))), amount = proceeds > bills ? proceeds - bills : 0n;
    const seen = new Map(people.map(p => [p.code, accounts.get(p.code)!.periods.length]));
    // 7.4(a). New money counts before the payment of the same day.
    for (const p of people) { const list = waiting.get(p.code)!; while (list[0] && list[0].day <= at) { const c = list.shift()!; accounts.get(p.code)!.add(c.day, c.cents); } }
    // 7.2. The shares.
    const weights = people.map(p => ({ code: p.code, weight: accounts.get(p.code)!.paidIn, investor: p.code !== fund.manager })), paidIn = sum(weights.map(w => w.weight));
    if (paidIn === 0n) throw new Refused(`nobody has paid anything in by ${d.pay_date}, so ${d.id} cannot be divided`);
    const shares = split(amount, weights), parts = new Map<string, Part>();
    // 7.3. Each person apart.
    for (const p of people) {
      const account = accounts.get(p.code)!, { cents: share, extra } = shares.get(p.code)!, unreturned = account.capital, got = account.pay(at, share), letter = p.side_letter;
      const bps = p.code === fund.manager ? 0n : letter && at >= day(letter.from) ? BigInt(letter.carry_bps) : CARRY, carry = (got.profit * bps) / 10_000n;
      parts.set(p.code, { code: p.code, paidIn: account.paidIn, share, extra, unreturned, owing: got.owing, capital: got.capital, preferred: got.preferred, profit: got.profit - carry, carry, bps, periods: account.periods.slice(seen.get(p.code)!), total: share - carry });
    }
    const carry = sum([...parts.values()].map(p => p.carry)); parts.get(fund.manager)!.total += carry;
    all.push({ id: d.id, day: at, proceeds, deducted, amount, paidIn, parts, carry }); before = at;
  }
  return all;
}
const past = ({ ledger }: Input) => [...ledger.distributions].sort((a, b) => day(a.pay_date) - day(b.pay_date));

export function divide(input: Input): Answer {
  const { fund } = input, people = sorted(fund.register), all = history(input);
  // 7.6. What each should have had in all earlier distributions, as one total, less what each did have. An earlier correction is not part of "should".
  const now = all.at(-1)!, old = all.slice(0, -1), open = new Map(people.map(p => [p.code, 0n]));
  for (const [i, d] of old.entries()) {
    const had = past(input)[i]!.paid, total = sum(Object.values(had).map(BigInt)); if (total !== d.amount) throw new Refused(`${d.id} paid out ${total} cents, but ${d.amount} were to be divided`);
    for (const p of people) open.set(p.code, open.get(p.code)! + d.parts.get(p.code)!.total - BigInt(had[p.code] ?? 0));
  }
  // (c) Nobody falls below nil. What cannot be taken now stays open, and those who are owed share what there is.
  const taken = new Map([...open].filter(([, o]) => o < 0n).map(([code, o]) => [code, min(-o, now.parts.get(code)!.total)]));
  const given = split(sum(taken.values()), people.filter(p => open.get(p.code)! > 0n).map(p => ({ code: p.code, weight: open.get(p.code)!, investor: p.code !== fund.manager })));
  const corrections = new Map(people.map(p => [p.code, (given.get(p.code)?.cents ?? 0n) - (taken.get(p.code) ?? 0n)]));

  const lines = people.map((p): Line => { const x = now.parts.get(p.code)!, correction = corrections.get(p.code)!; return { code: p.code, capital_cents: Number(x.capital), preferred_cents: Number(x.preferred), profit_cents: Number(x.profit), carry_cents: p.code === fund.manager ? Number(now.carry) : 0, correction_cents: Number(correction), total_cents: Number(x.total + correction) }; });
  return { output: { distribution: now.id, distributable_cents: Number(now.amount), lines }, all, open, corrections, contributions: contributions(input) };
}
