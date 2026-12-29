// The books of one morning, and the books after it. "When I went to add the third payment there was no room for it": here a payment is a line in a list, and the fourth has room.
import type { Expense, ExpenseKind, Input } from '../fund/types.ts';
import { Refused } from './books.ts';
import { longDay, dayOf } from './days.ts';
import type { Answer } from './divide.ts';

/** A bill that has come late. The agreement decides if it is taken from the sale, and not the person who types it in. */
export interface Bill { date: string; kind: ExpenseKind; cents: number }
export const KINDS: readonly (readonly [ExpenseKind, string])[] = [['sale', 'the sale itself'], ['legal', 'a lawyer'], ['audit', 'the audit'], ['tax', 'tax'], ['bank', 'the bank'], ['office', 'the office'], ['travel', 'a trip']];
/** "A bill for ..." */
export const WHAT: Record<ExpenseKind, string> = { ...(Object.fromEntries(KINDS) as Record<ExpenseKind, string>), management_fee: 'the management fee' };

/** The day of the last payment, or nothing. */
export const last = (books: Input): string => books.ledger.distributions.map(d => d.pay_date).sort().at(-1) ?? '';
/** The bills in the books that wait for this payment. */
export const pile = (books: Input): Expense[] => books.ledger.expenses.filter(e => e.paid_from === 'proceeds' && e.date > last(books));
/** The books of this morning, with what somebody has read from the bank's page. `settled`: bills of the pile that the account has already paid, so 7.1 does not take them off again. */
export function morning(books: Input, day: string, arrived: number, bills: readonly Bill[] = [], settled: ReadonlySet<string> = new Set()): Input {
  const taken = new Set(books.ledger.expenses.map(e => e.id)), before = last(books); let n = 0; const id = (): string => { do n++; while (taken.has(`LATE${n}`)); return `LATE${n}`; };
  // Dated on the day of the last payment or before it, a bill was forgotten then, and 7.1 has no place for it any more. Dated after today, it belongs to the next one.
  for (const b of bills) { if (dayOf(b.date) === null) throw new Refused('A bill has no day.'); if (b.date <= before) throw new Refused(`A bill of ${longDay(dayOf(b.date)!)} is too old. It should have been taken off at the last payment, on ${longDay(dayOf(before)!)}, and the agreement has no place for it now. Ask Corwin.`); if (b.date > day) throw new Refused(`A bill of ${longDay(dayOf(b.date)!)} is from after this payment. It belongs to the next one.`); }
  return { ...books, ledger: { ...books.ledger, expenses: [...books.ledger.expenses.map((e): Expense => (settled.has(e.id) ? { ...e, paid_from: 'contributions' } : e)), ...bills.map((b): Expense => ({ id: id(), date: b.date, kind: b.kind, amount_cents: b.cents, paid_from: 'proceeds' }))] }, distribution: { ...books.distribution, pay_date: day, proceeds_cents: arrived } };
}
/** The books after the money has left: this payment is one of the old ones now, with what each person did get, and the next one is open. */
export function after(input: Input, answer: Answer): Input {
  const { distribution: d, ledger } = input, ids = new Set([...ledger.distributions, d].map(x => x.id)); let n = ids.size + 1; while (ids.has(`D${n}`)) n++;
  return { ...input, ledger: { ...ledger, distributions: [...ledger.distributions, { ...d, paid: Object.fromEntries(answer.output.lines.map(l => [l.code, l.total_cents])) }] }, distribution: { id: `D${n}`, notice_date: d.pay_date, pay_date: textAfter(d.pay_date), proceeds_cents: 0 } };
}
/** The books cannot be without a day. The day after the last payment means that nobody has said one yet. */
const textAfter = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
export const planned = (books: Input): boolean => books.distribution.proceeds_cents > 0;
/** two, three, four … old payments */
export const old = (books: Input): string => { const n = books.ledger.distributions.length, words = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine']; return `the ${words[n] ?? n} old payment${n === 1 ? '' : 's'}`; };
