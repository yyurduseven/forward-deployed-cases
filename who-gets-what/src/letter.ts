// The page for one person. Whoever has a pencil can do every line of it again, and nothing on it is about anybody else.
import type { Input } from '../fund/types.ts';
import { RATE, YEAR } from './account.ts';
import type { Period } from './account.ts';
import { dayOf, longDay } from './days.ts';
import type { Answer, Contribution, Divided, Part } from './divide.ts';
import { dollars, sum } from './money.ts';
import { WHAT } from './morning.ts';
import { explained, repairs } from './sheet.ts';

/** `math` gives `amount` if fractions of a cent are dropped. Rows with + and - make the next row with =. */
export interface Row { text: string; math?: string; amount: string; op?: '+' | '-' | '=' }
export interface Days { from: string; to: string; days: number; on: string; product: string }
export interface Stretches { /** Where the second number in the brackets comes from. */ old?: { math: string; amount: string; note?: string }; rows: Days[]; sum: string; math: string; earned: string; what: string }
export interface Block { title: string; /** Sentences that come before the numbers. The lead is printed bold. */ says?: { lead?: string; text: string }[]; rows: Row[]; days?: Stretches[]; note?: string }
export interface Sheet { title: string; blocks: Block[]; /** What stands under the line for a signature. */ sign?: string }
export interface Letter { name: string; code: string; day: string; total: string; sheets: Sheet[] }

const percent = (bps: bigint): string => `${Number(bps) / 100} percent`;
const DROPPED = 'Fractions of a cent are dropped.';
const size = (x: bigint): string => dollars(x < 0n ? -x : x);
const signed = (text: string, cents: bigint): Row[] => (cents === 0n ? [] : [{ text, amount: size(cents), op: cents < 0n ? '-' : '+' }]);

/** `before`: what is still owing from the closed years when these periods begin. */
function returns(periods: readonly Period[], before: bigint): Stretches[] {
  const owing = before > 0n ? [before] : [];
  return periods.map(p => {
    const rows = p.stretches.map(s => ({ from: longDay(s.from), to: longDay(s.from + s.days - 1), days: s.days, on: s.old === 0n ? dollars(s.capital) : `(${dollars(s.capital)} + ${dollars(s.old)})`, product: dollars((s.capital + s.old) * BigInt(s.days)) })), all = p.stretches.reduce((a, s) => a + (s.capital + s.old) * BigInt(s.days), 0n);
    // Return of a year that is not over does not earn yet. So after a payment in the middle of a year, less earns than is owing.
    const old = p.stretches[0]!.old, all_ = sum(owing), young = all_ - old, from = old === 0n || (owing.length === 1 && young === 0n) ? {} : { old: { math: young === 0n ? owing.map(dollars).join(' + ') : `${dollars(all_)} − ${dollars(young)}`, amount: dollars(old), ...(young === 0n ? {} : { note: `The ${dollars(young)} are from this year, and earn from January 1.` }) } }; owing.push(p.earned);
    return { ...from, rows, sum: dollars(all), math: `${dollars(all)} × ${RATE} ÷ ${YEAR.toLocaleString('en-US')}`, earned: dollars(p.earned), what: p.why === 'year' ? `Return until the end of the year, December 31, ${longDay(p.to - 1).slice(-4)}` : `Return until the evening before the payment, ${longDay(p.to - 1)}` };
  });
}
/** What is divided: what came in, less the bills. */
function money(d: Divided): Row[] {
  const bills = sum(d.deducted.map(e => BigInt(e.amount_cents)));
  if (bills > d.proceeds) return [{ text: 'The bills are greater than what came in, so there is nothing to divide', amount: dollars(d.amount) }];
  return [{ text: 'What came in from the sale', amount: dollars(d.proceeds), op: '+' }, ...d.deducted.map((e): Row => ({ text: `A bill for ${WHAT[e.kind]}, of ${longDay(dayOf(e.date)!)}`, amount: dollars(BigInt(e.amount_cents)), op: '-' })), { text: 'To be divided among all', amount: dollars(d.amount), op: '=' }];
}
/** One distribution for one person: share, money back, return, profit. Only the Manager sees what each Investor leaves to it. */
function tiers(d: Divided, p: Part, manager: boolean, before: Part | null, name: (code: string) => string): Block[] {
  const math = `${dollars(d.amount)} × ${dollars(p.paidIn)} ÷ ${dollars(d.paidIn)}`, plain = p.share - (p.extra ? 1n : 0n), left = p.share - p.capital, owing = (before ? before.owing - before.preferred : 0n), earned = p.periods.reduce((a, x) => a + x.earned, 0n), profit = p.profit + p.carry;
  const share: Block = { title: 'Your share', rows: [
    ...money(d), { text: 'You have paid in so far', amount: dollars(p.paidIn) }, { text: 'All together have paid in', amount: dollars(d.paidIn) },
    ...(p.extra ? [{ text: 'Your part of it', math, amount: dollars(plain), op: '+' as const }, { text: 'A cent that was left over from rounding', amount: '0.01', op: '+' as const }, { text: 'Your share', amount: dollars(p.share), op: '=' as const }] : [{ text: 'Your share', math, amount: dollars(p.share) }])], note: DROPPED };
  const back: Block = { title: '1. Your own money comes back first', rows: [
    { text: 'You have paid in so far', amount: dollars(p.paidIn), op: '+' }, { text: 'Of that you should have got back before', amount: dollars(p.paidIn - p.unreturned), op: '-' }, { text: 'Not yet returned', amount: dollars(p.unreturned), op: '=' },
    { text: 'Your share', amount: dollars(p.share), op: '+' }, { text: 'Of it, your own money', amount: dollars(p.capital), op: '-' }, { text: 'Left for the next step', amount: dollars(left), op: '=' }],
    ...(before ? { note: 'This is worked out as if every payment before it had been right. If one was wrong, that is put right apart from this.' } : {}) };
  const days = returns(p.periods, owing);
  const eight: Block = { title: '2. Then eight percent a year on it', days, rows: [
    ...(owing > 0n ? [{ text: 'Return still owing from before', amount: dollars(owing), op: '+' as const }] : []), ...p.periods.map((x, i): Row => ({ text: days[i]!.what, amount: dollars(x.earned), op: '+' })),
    ...(owing > 0n || p.periods.length > 0 ? [{ text: 'Return owing to you', amount: dollars(owing + earned), op: '=' as const }] : [{ text: 'Return owing to you', amount: '0.00' }]),
    ...(left > 0n ? [{ text: 'Left from step 1', amount: dollars(left), op: '+' as const }, { text: 'Of it, your return', amount: dollars(p.preferred), op: '-' as const }, { text: 'Left for the next step', amount: dollars(profit), op: '=' as const }] : owing + earned > 0n ? [{ text: 'Nothing is left for it this time. It stays owing to you', amount: dollars(owing + earned) }] : [])],
    note: 'Which money counts from which day stands under "What you have paid in", in part 1. From the day of a payment on, only what stays behind earns. Return that is owing at the end of a year earns, too, from January 1.' };
  const last: Block = { title: '3. Then the profit', rows: profit === 0n ? [{ text: 'Nothing is left for it this time', amount: '0.00' }] : manager ? [{ text: 'All of it is yours', amount: dollars(p.profit) }] : [{ text: 'Left from step 2', amount: dollars(profit), op: '+' }, { text: `The Manager gets ${percent(p.bps)}`, math: `${dollars(profit)} × ${Number(p.bps) / 100} ÷ 100`, amount: dollars(p.carry), op: '-' }, { text: 'Your profit', amount: dollars(p.profit), op: '=' }] };
  const from = [...d.parts.values()].filter(x => x.carry > 0n);
  return [share, back, eight, last, ...(manager && from.length > 0 ? [{ title: "4. The Manager's part of the investors' profit", rows: [...from.map((x): Row => ({ text: name(x.code), math: `${dollars(x.profit + x.carry)} × ${Number(x.bps) / 100} ÷ 100`, amount: dollars(x.carry), op: '+' })), { text: 'Together', amount: dollars(d.carry), op: '=' as const }] }] : [])];
}
/** Every transfer with the day from which it counts. Without this nobody whose money came late could follow the eight percent. */
function paidIn(list: readonly Contribution[], until: number): Block {
  const mine = list.filter(c => c.day <= until), charge = sum(mine.map(c => c.charge)), from = (c: Contribution): string => (c.day === c.due ? longDay(c.due) : `${longDay(c.day)}, the day on which it came. It was due on ${longDay(c.due)}`);
  return { title: 'What you have paid in', rows: mine.length === 0 ? [{ text: 'Nothing so far', amount: '0.00' }] : [...mine.map((c): Row => ({ text: `Counts from ${from(c)}`, amount: dollars(c.cents), op: '+' })), { text: 'You have paid in so far', amount: dollars(sum(mine.map(c => c.cents))), op: '=' }],
    note: `Money that came early, or up to five days late, counts from the day on which it was due.${charge > 0n ? ` You have also paid ${dollars(charge)} for being late. That is not invested money, so nothing is paid out on it.` : ''}` };
}

export function letter(input: Input, answer: Answer, code: string): Letter {
  const manager = code === input.fund.manager, names = new Map(input.fund.register.map(p => [p.code, p.name])), name = names.get(code)!, now = answer.all.at(-1)!, me = now.parts.get(code)!, old = answer.all.slice(0, -1), part = (i: number): Part | null => (i < 0 ? null : answer.all[i]!.parts.get(code)!), named = (c: string): string => names.get(c)!;
  const correction = answer.corrections.get(code)!, open = answer.open.get(code)!, line = answer.output.lines.find(l => l.code === code)!, had = (id: string): bigint => BigInt(input.ledger.distributions.find(d => d.id === id)!.paid[code] ?? 0), mine = answer.contributions.get(code) ?? [];
  const together = (p: Part, carry: bigint): Row[] => [{ text: 'Your own money', amount: dollars(p.capital), op: '+' }, { text: 'Your eight percent', amount: dollars(p.preferred), op: '+' }, { text: 'Your profit', amount: dollars(p.profit), op: '+' }, ...(manager ? [{ text: "The Manager's part of the investors' profit", amount: dollars(carry), op: '+' as const }] : [])];
  // Nobody should find a correction in a table before it has been said in words.
  const rest = open - correction, now_ = rest === 0n ? 'it is' : `${size(correction)} of it is`, later = rest === 0n ? '' : ` The other ${size(rest)} has to wait for the next payment, because there is not enough in this one.`;
  const sorry = { lead: 'We have made a mistake. ', text: open < 0n ? `In the earlier payments you got ${size(open)} too much. You do not have to pay anything back. By 7.6 of the agreement ${now_} taken from what you are paid now, without interest.${later} We are sorry. Part 2 shows what was wrong.` : `In the earlier payments you got ${size(open)} too little. By 7.6 of the agreement ${now_} put right now, without interest.${later} We are sorry. Part 2 shows what was wrong.` };
  const first: Sheet = { title: `What you are paid on ${longDay(now.day)}`, blocks: [
    { title: 'In short', ...(open === 0n ? {} : { says: [sorry] }), rows: [...together(me, now.carry), ...signed(open < 0n ? 'Too much in earlier payments' : 'Too little in earlier payments', correction), { text: 'You are paid', amount: dollars(BigInt(line.total_cents)), op: '=' }] },
    ...tiers(now, me, manager, part(old.length - 1), named), paidIn(mine, now.day)] };
  if (old.length === 0) return { name, code, day: longDay(now.day), total: dollars(BigInt(line.total_cents)), sheets: [first] };
  // What is too much is counted as too much, so that nobody has to add up numbers below zero.
  const less = open < 0n, count = (c: bigint): bigint => (less ? -c : c), should = old.map(d => d.parts.get(code)!.total);
  const why = open !== 0n && explained(input) ? repairs(input).flatMap(r => signed(r.mistake.page(manager, mine), count(r.worth.get(code)!))) : [];
  const second: Sheet = { title: 'The earlier payments, worked out again', blocks: [
    { title: 'In short', rows: [...old.flatMap((d, i): Row[] => { const right: Row = { text: `${longDay(d.day)}: it should have been`, amount: dollars(should[i]!), op: less ? '-' : '+' }, was: Row = { text: `${longDay(d.day)}: you were paid`, amount: dollars(had(d.id)), op: less ? '+' : '-' }; return less ? [was, right] : [right, was]; }), { text: open === 0n ? 'So nothing is open' : less ? 'So you were paid too much' : 'So you were paid too little', amount: size(open), op: '=' },
      ...(open === correction ? [] : [{ text: 'Put right today', amount: size(correction) }, { text: 'Put right in the next payment', amount: size(open - correction) }])] },
    ...(why.length === 0 ? [] : [{ title: 'What was wrong', rows: [...why, { text: less ? 'Together, too much' : 'Together, too little', amount: size(open), op: '=' as const }], note: 'This is the only list that cannot be worked out again from these pages: it comes from the old way of counting. Ask us, and we show it to you. The mistakes are repaired in this order, one after the other. In another order one would be worth a little more and another one a little less. The sum is the same.' }]),
    ...old.flatMap((d, i) => [...tiers(d, d.parts.get(code)!, manager, part(i - 1), named).map(b => ({ ...b, title: `${longDay(d.day)}. ${b.title}` })), { title: `${longDay(d.day)}. Together`, rows: [...together(d.parts.get(code)!, d.carry), { text: 'It should have been', amount: dollars(should[i]!), op: '=' as const }] }])] };
  return { name, code, day: longDay(now.day), total: dollars(BigInt(line.total_cents)), sheets: [first, second] };
}
