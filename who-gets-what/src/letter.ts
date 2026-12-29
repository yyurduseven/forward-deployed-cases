// The page for one person. Whoever has a pencil can do every line of it again, and nothing on it is about anybody else.
import type { Input } from '../fund/types.ts';
import { RATE, YEAR } from './account.ts';
import type { Period } from './account.ts';
import { longDay } from './days.ts';
import type { Answer, Divided, Part } from './divide.ts';
import { dollars } from './money.ts';

/** `math` gives `amount` if fractions of a cent are dropped. Rows with + and - make the next row with =. */
export interface Row { text: string; math?: string; amount: string; op?: '+' | '-' | '=' }
export interface Days { from: string; to: string; days: number; on: string; product: string }
export interface Block { title: string; rows: Row[]; days?: { rows: Days[]; sum: string; math: string; earned: string; what: string }[]; note?: string }
export interface Sheet { title: string; blocks: Block[] }
export interface Letter { name: string; code: string; day: string; total: string; sheets: Sheet[] }

const percent = (bps: bigint): string => `${Number(bps) / 100} percent`;
const DROPPED = 'Fractions of a cent are dropped.';

function returns(periods: readonly Period[]): NonNullable<Block['days']> {
  return periods.map(p => {
    const rows = p.stretches.map(s => ({ from: longDay(s.from), to: longDay(s.from + s.days - 1), days: s.days, on: s.old === 0n ? dollars(s.capital) : `(${dollars(s.capital)} + ${dollars(s.old)})`, product: dollars((s.capital + s.old) * BigInt(s.days)) })), sum = p.stretches.reduce((a, s) => a + (s.capital + s.old) * BigInt(s.days), 0n);
    return { rows, sum: dollars(sum), math: `${dollars(sum)} × ${RATE} ÷ ${YEAR.toLocaleString('en-US')}`, earned: dollars(p.earned), what: p.why === 'year' ? `Return until the end of the year, December 31, ${longDay(p.to - 1).slice(-4)}` : `Return until the evening before the payment, ${longDay(p.to - 1)}` };
  });
}
/** One distribution for one person: share, money back, return, profit. */
function tiers(d: Divided, p: Part, manager: boolean, before: Part | null): Block[] {
  const math = `${dollars(d.amount)} × ${dollars(p.paidIn)} ÷ ${dollars(d.paidIn)}`, plain = p.share - (p.extra ? 1n : 0n), left = p.share - p.capital, owing = (before ? before.owing - before.preferred : 0n), earned = p.periods.reduce((a, x) => a + x.earned, 0n), profit = p.profit + p.carry;
  const share: Block = { title: 'Your share', rows: [
    { text: 'To be divided among all', amount: dollars(d.amount) }, { text: 'You have paid in so far', amount: dollars(p.paidIn) }, { text: 'All together have paid in', amount: dollars(d.paidIn) },
    ...(p.extra ? [{ text: 'Your part of it', math, amount: dollars(plain), op: '+' as const }, { text: 'A cent that was left over from rounding', amount: '0.01', op: '+' as const }, { text: 'Your share', amount: dollars(p.share), op: '=' as const }] : [{ text: 'Your share', math, amount: dollars(p.share) }])], note: DROPPED };
  const back: Block = { title: '1. Your own money comes back first', rows: [
    { text: 'You have paid in so far', amount: dollars(p.paidIn), op: '+' }, { text: 'Of that you have already got back', amount: dollars(p.paidIn - p.unreturned), op: '-' }, { text: 'Not yet returned', amount: dollars(p.unreturned), op: '=' },
    { text: 'Your share', amount: dollars(p.share), op: '+' }, { text: 'Of it, your own money', amount: dollars(p.capital), op: '-' }, { text: 'Left for the next step', amount: dollars(left), op: '=' }] };
  const days = returns(p.periods);
  const eight: Block = { title: '2. Then eight percent a year on it', days, rows: [
    ...(owing > 0n ? [{ text: 'Return still owing from before', amount: dollars(owing), op: '+' as const }] : []), ...p.periods.map((x, i): Row => ({ text: days[i]!.what, amount: dollars(x.earned), op: '+' })),
    ...(owing > 0n || p.periods.length > 0 ? [{ text: 'Return owing to you', amount: dollars(owing + earned), op: '=' as const }] : [{ text: 'Return owing to you', amount: '0.00' }]),
    ...(left > 0n ? [{ text: 'Left from step 1', amount: dollars(left), op: '+' as const }, { text: 'Of it, your return', amount: dollars(p.preferred), op: '-' as const }, { text: 'Left for the next step', amount: dollars(profit), op: '=' as const }] : [{ text: 'Nothing is left for it this time, so it stays owing', amount: '0.00' }])],
    note: `Money that came early or up to five days late counts from the day on which it was due. The day of the payment does not count any more. Return that is owing at the end of a year earns, too, from January 1.` };
  const last: Block = { title: '3. Then the profit', rows: profit === 0n ? [{ text: 'Nothing is left for it this time', amount: '0.00' }] : manager ? [{ text: 'All of it is yours', amount: dollars(p.profit) }] : [{ text: 'Left from step 2', amount: dollars(profit), op: '+' }, { text: `The Manager gets ${percent(p.bps)}`, math: `${dollars(profit)} × ${Number(p.bps) / 100} ÷ 100`, amount: dollars(p.carry), op: '-' }, { text: 'Your profit', amount: dollars(p.profit), op: '=' }] };
  return [share, back, eight, last];
}

export function letter(input: Input, answer: Answer, code: string): Letter {
  const manager = code === input.fund.manager, name = input.fund.register.find(p => p.code === code)!.name, now = answer.all.at(-1)!, me = now.parts.get(code)!, old = answer.all.slice(0, -1), part = (i: number): Part | null => (i < 0 ? null : answer.all[i]!.parts.get(code)!);
  const correction = answer.corrections.get(code)!, open = answer.open.get(code)!, line = answer.output.lines.find(l => l.code === code)!, had = (id: string): bigint => BigInt(input.ledger.distributions.find(d => d.id === id)!.paid[code] ?? 0);
  const signed = (text: string, cents: bigint): Row[] => (cents === 0n ? [] : [{ text, amount: dollars(cents < 0n ? -cents : cents), op: cents < 0n ? '-' : '+' }]);
  const together = (p: Part, carry: bigint): Row[] => [{ text: 'Your own money', amount: dollars(p.capital), op: '+' }, { text: 'Your eight percent', amount: dollars(p.preferred), op: '+' }, { text: 'Your profit', amount: dollars(p.profit), op: '+' }, ...(manager ? [{ text: "The Manager's part of the investors' profit", amount: dollars(carry), op: '+' as const }] : [])];
  const first: Sheet = { title: `What you are paid on ${longDay(now.day)}`, blocks: [
    { title: 'In short', rows: [...together(me, now.carry), ...signed(open < 0n ? 'Too much in earlier payments' : 'Too little in earlier payments', correction), { text: 'You are paid', amount: dollars(BigInt(line.total_cents)), op: '=' }], ...(correction === 0n ? {} : { note: 'What was wrong with the earlier payments is in part 2. No interest is paid or taken for it.' }) },
    ...tiers(now, me, manager, part(old.length - 1))] };
  if (old.length === 0) return { name, code, day: longDay(now.day), total: dollars(BigInt(line.total_cents)), sheets: [first] };
  const should = old.map(d => d.parts.get(code)!.total), second: Sheet = { title: 'The earlier payments, worked out again', blocks: [
    { title: 'In short', rows: [...old.flatMap((d, i): Row[] => [{ text: `${longDay(d.day)}: it should have been`, amount: dollars(should[i]!), op: '+' }, { text: `${longDay(d.day)}: you were paid`, amount: dollars(had(d.id)), op: '-' }]), { text: open === 0n ? 'So nothing is open' : open < 0n ? 'So you were paid too much' : 'So you were paid too little', amount: dollars(open), op: '=' },
      ...(open === correction ? [] : [{ text: 'Put right today', amount: dollars(correction) }, { text: 'Put right in the next payment', amount: dollars(open - correction) }])] },
    ...old.flatMap((d, i) => [...tiers(d, d.parts.get(code)!, manager, part(i - 1)).map(b => ({ ...b, title: `${longDay(d.day)}. ${b.title}` })), { title: `${longDay(d.day)}. Together`, rows: [...together(d.parts.get(code)!, d.carry), { text: 'It should have been', amount: dollars(should[i]!), op: '=' as const }] }])] };
  return { name, code, day: longDay(now.day), total: dollars(BigInt(line.total_cents)), sheets: [first, second] };
}
