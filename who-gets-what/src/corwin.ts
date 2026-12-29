// The page for the man who signs: the bills, the readings that we took, and what he himself wins or loses by the other ones.
import type { Expense, Input } from '../fund/types.ts';
import { dayOf, textOf } from './days.ts';
import { divide } from './divide.ts';

export interface Reading { rule: string; sentence: string; ours: string; other: string; /** Something that the amount does not show. */ also?: string; books: (input: Input) => Input }
export const READINGS: readonly Reading[] = [
  { rule: 'The side letter, 2', sentence: 'An earlier Distribution stays at 20 percent, also when it is worked out again', ours: '"Earlier" means before the day that the letter names. The sentence before it says so.', other: '"Earlier" means every payment before this one.',
    books: b => { const last = b.ledger.distributions.map(d => d.pay_date).sort().at(-1); return last === undefined ? b : { ...b, fund: { ...b.fund, register: b.fund.register.map(p => (p.side_letter && p.side_letter.from <= last ? { ...p, side_letter: { ...p.side_letter, from: textOf(dayOf(last)! + 1) } } : p)) } }; } },
  { rule: 'Article 1, Fund Expenses', sentence: "The Manager's own costs, among them its office and its travel, are not Fund Expenses", ours: 'Trips to a buyer are travel, so the Manager pays for them.', other: 'Trips to a buyer are a cost of the sale.', also: 'But then the fund pays the bill, and not you.',
    books: b => ({ ...b, ledger: { ...b.ledger, expenses: b.ledger.expenses.map(e => (e.kind === 'travel' ? { ...e, kind: 'sale' as const } : e)) } }) },
  { rule: 'Article 1, Contribution Day', sentence: 'on or before the fifth calendar day after that Due Date', ours: 'A weekend is five days like any others.', other: 'If the fifth day is a Saturday or a Sunday, Monday is still in time.',
    books: b => { const due = new Map(b.ledger.calls.map(c => [c.id, dayOf(c.due)!])), day = (d: number) => (d + 4) % 7; // 0 is Sunday
      return { ...b, ledger: { ...b.ledger, payments: b.ledger.payments.map(p => { const fifth = due.get(p.call)! + 5, monday = fifth + (day(fifth) === 6 ? 2 : day(fifth) === 0 ? 1 : 0), received = dayOf(p.received)!; return received > fifth && received <= monday ? { ...p, received: textOf(fifth) } : p; }) } }; } },
];
/** By how much each person's payment of now would change with the other reading. */
export function readings(input: Input): { reading: Reading; change: Map<string, bigint> }[] {
  const ours = new Map(divide(input).output.lines.map(l => [l.code, l.total_cents]));
  return READINGS.map(reading => ({ reading, change: new Map(divide(reading.books(input)).output.lines.map(l => [l.code, BigInt(l.total_cents - ours.get(l.code)!)])) }));
}
/** The bills that were put on the pile for this sale and that 7.1 does not let through. */
export function refusedBills(input: Input): Expense[] {
  const now = divide(input).all.at(-1)!, before = input.ledger.distributions.map(d => d.pay_date).sort().at(-1) ?? '';
  return input.ledger.expenses.filter(e => e.paid_from === 'proceeds' && e.date > before && e.date <= input.distribution.pay_date && !now.deducted.includes(e));
}
