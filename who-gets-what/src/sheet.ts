// Takes the old sheet apart. With all its mistakes put back in, our program pays what the sheet paid. Then they are repaired one after the other.
import type { Input } from '../fund/types.ts';
import { AGREEMENT } from './account.ts';
import type { Habits } from './account.ts';
import { history } from './divide.ts';
import type { Contribution } from './divide.ts';

export interface Mistake { id: string; name: string; says: string; /** Where it is wrong. */ rule: string; /** The same for the page of one person. It must not say whose money it was, unless it was their own. */ page: (manager: boolean, mine: readonly Contribution[]) => string; /** Some mistakes sit in the books, some in the way of counting. */ books?: (input: Input) => Input; habits?: Partial<Habits> }
/** In this order they are repaired. In another order each one would be worth a little more or less, and the end would be the same. */
export const MISTAKES: readonly Mistake[] = [
  { id: 'charge', name: 'A late charge was counted as an investment', says: 'The whole transfer was typed in, the late charge with it.', rule: 'Article 1, Contribution',
    page: (_, mine) => (mine.some(c => c.charge > 0n) ? 'What you paid for being late had been counted as invested money' : 'The total that all have paid in had been typed in too high'),
    books: b => ({ ...b, ledger: { ...b.ledger, payments: b.ledger.payments.map(p => ({ ...p, late_charge_cents: 0 })) } }) },
  { id: 'day', name: 'Late money earned from the first day', says: 'The sheet has one day for each call, and not one for each transfer.', rule: 'Article 1, Contribution Day',
    page: manager => (manager ? 'Money that came late had earned eight percent from the day on which it was due' : 'Your money that came late had earned eight percent from the day on which it was due'),
    books: b => { const due = new Map(b.ledger.calls.map(c => [c.id, c.due])); return { ...b, ledger: { ...b.ledger, payments: b.ledger.payments.map(p => ({ ...p, received: due.get(p.call)! })) } }; } },
  { id: 'years', name: 'Return from earlier years was forgotten', says: 'The formula for a year looks at the return of the year before, and not at those before that.', rule: '7.4(c)', page: () => 'Return from earlier years had been forgotten', habits: { compounds: 'last year' } },
  { id: 'cents', name: 'Fractions were not dropped on the day of a payment', says: 'The sheet rounds at the end of the year only.', rule: 'Schedule C, 2', page: () => 'Fractions of a cent had not been dropped on the day of a payment', habits: { rounds: 'if paid' } },
  { id: 'letter', name: 'A side letter was not in the sheet', says: 'The sheet has one rate for everybody.', rule: '7.7 and the letter',
    page: manager => (manager ? 'A lower rate, agreed in a side letter, had not been used' : 'The lower rate of your side letter had not been used'),
    books: b => ({ ...b, fund: { ...b.fund, register: b.fund.register.map(({ side_letter: _, ...p }) => p) } }) },
];

/** What each person should have received in all payments so far, with some of the mistakes still in it. */
export function withMistakes(input: Input, ids: ReadonlySet<string>): Map<string, bigint> {
  let books = input, habits = AGREEMENT; for (const m of MISTAKES) if (ids.has(m.id)) { books = m.books?.(books) ?? books; habits = { ...habits, ...m.habits }; }
  const out = new Map(input.fund.register.map(p => [p.code, 0n]));
  for (const d of history(books, habits).slice(0, -1)) for (const p of d.parts.values()) out.set(p.code, out.get(p.code)! + p.total);
  return out;
}
/** With all five mistakes we come to what was really paid. Only then may a page say that these were the mistakes. */
export function explained(input: Input): boolean {
  const was = withMistakes(input, new Set(MISTAKES.map(m => m.id))); return [...was].every(([code, cents]) => cents === input.ledger.distributions.reduce((a, d) => a + BigInt(d.paid[code] ?? 0), 0n));
}
/** What the repair of each mistake is worth to each person, one after the other. Together that is what 7.6 puts right. */
export function repairs(input: Input): { mistake: Mistake; worth: Map<string, bigint> }[] {
  const left = new Set(MISTAKES.map(m => m.id)); let from = withMistakes(input, left);
  return MISTAKES.map(mistake => { left.delete(mistake.id); const to = withMistakes(input, left), worth = new Map([...to].map(([code, cents]) => [code, cents - from.get(code)!])); from = to; return { mistake, worth }; });
}
