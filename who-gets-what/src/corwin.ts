// The page for the man who signs: the list, the bills, what was wrong before, the readings that we took, and what only he can know.
import type { Expense, Input } from '../fund/types.ts';
import { dayOf, longDay, textOf } from './days.ts';
import { divide } from './divide.ts';
import type { Answer } from './divide.ts';
import type { Letter, Row } from './letter.ts';
import { dollars } from './money.ts';
import { WHAT, last, old, planned } from './morning.ts';
import { explained, repairs } from './sheet.ts';

export interface Reading { rule: string; sentence: string; ours: string; other: string; /** Something that the amounts do not show. */ also?: string; books: (input: Input) => Input }
export const READINGS: readonly Reading[] = [
  { rule: 'The side letter, 2', sentence: 'An earlier Distribution stays at 20 percent, also when it is worked out again', ours: '"Earlier" means before the day that the letter names. The sentence before it says so.', other: '"Earlier" means every payment before this one.',
    books: b => { const before = last(b); return before === '' ? b : { ...b, fund: { ...b.fund, register: b.fund.register.map(p => (p.side_letter && p.side_letter.from <= before ? { ...p, side_letter: { ...p.side_letter, from: textOf(dayOf(before)! + 1) } } : p)) } }; } },
  { rule: 'Article 1, Fund Expenses', sentence: "The Manager's own costs, among them its office and its travel, are not Fund Expenses", ours: 'Trips to a buyer are travel, so the Manager pays for them.', other: 'Trips to a buyer are a cost of the sale.', also: 'But then the fund pays the bill, and not you.',
    // only the bills of now: what was paid before was paid under our reading
    books: b => ({ ...b, ledger: { ...b.ledger, expenses: b.ledger.expenses.map(e => (e.kind === 'travel' && e.date > last(b) ? { ...e, kind: 'sale' as const } : e)) } }) },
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
  const now = divide(input).all.at(-1)!;
  return input.ledger.expenses.filter(e => e.paid_from === 'proceeds' && e.date > last(input) && e.date <= input.distribution.pay_date && !now.deducted.includes(e));
}
/** `settled`: bills that somebody has ticked, so they are not taken off. He has to see them, because nobody else could notice a tick too many. */
export function toSign(input: Input, answer: Answer, settled: readonly Expense[] = []): Letter {
  const now = answer.all.at(-1)!, name = (code: string): string => input.fund.register.find(p => p.code === code)!.name, change = (x: bigint): string => `${x < 0n ? '−' : '+'}${dollars(x < 0n ? -x : x)}`, pmm = input.fund.manager;
  const people = (m: Map<string, bigint>): string => { const list = [...m].filter(([, x]) => x !== 0n).sort(([a], [b]) => (a === pmm ? -1 : b === pmm ? 1 : 0)); return list.length === 0 ? 'nothing changes' : list.map(([code, x]) => `${code === pmm ? 'your own payment' : name(code)} ${change(x)}`).join(', '); };
  const wrong = [...answer.open.values()].some(x => x !== 0n), list: Row[] = answer.output.lines.map(l => ({ text: l.correction_cents === 0 ? name(l.code) : `${name(l.code)}, with ${change(BigInt(l.correction_cents))} for ${old(input)}`, amount: dollars(BigInt(l.total_cents)), op: '+' }));
  return { name: 'For Corwin Pell, to sign', code: 'SIGN', day: longDay(now.day), total: dollars(now.amount), sheets: [{ title: `Who gets what on ${longDay(now.day)}`, sign: `Signed, for the payment of ${longDay(now.day)}, ${dollars(now.amount)} in all`, blocks: [
    { title: 'The list', rows: [...list, { text: 'All together', amount: dollars(now.amount), op: '=' }] },
    { title: 'The money', rows: now.proceeds < now.deducted.reduce((s, e) => s + BigInt(e.amount_cents), 0n) ? [{ text: 'The bills are greater than what came in, so there is nothing to divide', amount: '0.00' }] : [{ text: 'What has arrived', amount: dollars(now.proceeds), op: '+' }, ...now.deducted.map((e): Row => ({ text: `Bill of ${longDay(dayOf(e.date)!)}, for ${WHAT[e.kind]}`, amount: dollars(BigInt(e.amount_cents)), op: '-' })), { text: 'To be divided', amount: dollars(now.amount), op: '=' }],
      ...(settled.length ? { note: `Not taken off, because they are said to be paid out of money that you had called: ${settled.map(e => `${dollars(BigInt(e.amount_cents))} for ${WHAT[e.kind]}`).join(', ')}.` } : {}) },
    ...(wrong ? [{ title: 'What was wrong before', rows: [], says: [{ text: `The total of ${old(input)} was right. The amounts were not. By 7.6 it is put right now, and nobody has to pay anything back. Everybody reads it on their own page.` }, ...(explained(input) ? repairs(input).map(r => ({ lead: `${r.mistake.name}. `, text: `${r.mistake.says} Repaired, it is: ${people(r.worth)}.` })) : [])] }] : []),
    { title: 'What you have to know before you sign', rows: [], says: [
      ...refusedBills(input).map(e => ({ lead: `The bill of ${dollars(BigInt(e.amount_cents))} for ${WHAT[e.kind]} is yours. `, text: 'By Article 1 the Manager pays for its own office and its own travel, so it is not taken from the sale.' })),
      ...settled.filter(e => e.kind === 'travel' || e.kind === 'office').map(e => ({ lead: `The bill of ${dollars(BigInt(e.amount_cents))} for ${WHAT[e.kind]} is yours, and the fund has paid it. `, text: 'By Article 1 it is not a cost of the fund. So you owe the fund this amount. It is not in this payment.' })),
      ...readings(input).map(({ reading: r, change: c }) => ({ lead: `${r.rule}. `, text: `"${r.sentence}" We read: ${r.ours} It could be read: ${r.other} Then ${people(c)}.${r.also && [...c.values()].some(x => x !== 0n) ? ` ${r.also}` : ''}` }))] },
    { title: 'What only you can answer', rows: [], says: [
      { lead: '1. ', text: planned(input) ? 'Does the buyer keep anything back, and is it already taken off what has arrived?' : 'Is this really money from a sale?' },
      { lead: '2. ', text: 'Was any of the bills above paid out of money that you had called, before the sale? Only then it must not be taken off (7.1). A bill that was paid out of the sale is taken off all the same.' },
      { lead: '3. ', text: 'May each person see the total that all have paid in, and the bills? They stand on every page. Without them nobody can check their own share.' },
      { text: 'If one of your answers, or one of the readings above, is not what stands here: do not sign. This page cannot take another answer, and all amounts would change.' }] }] }] };
}
