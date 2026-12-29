// The page on Odette's desk: what she types, and what comes out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cents } from '../demo/demo.ts';
import { LEDGER } from '../demo/ledger.ts';
import { read } from '../src/books.ts';
import { dayOf, textOf } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import { doubts } from '../src/doubts.ts';
import { letter } from '../src/letter.ts';
import { after, morning, old, planned } from '../src/morning.ts';

const books = read(LEDGER);
test('the page has the same books as the command', () => assert.deepEqual(JSON.parse(LEDGER), JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fund', 'ledger.json'), 'utf8'))));
test('an amount is read as a person means it, or not at all', () => {
  for (const [text, is] of [['1,486,202.91', 148_620_291], [' $1486202.91 ', 148_620_291], ['1,486,202', 148_620_200], ['0.00', 0], ['1.486.202,91', null], ['1,486,202.9', null], ['14,86202.91', null], ['-5.00', null], ['', null], ['ten', null], ['1 486 202.91', null]] as const) assert.equal(cents(text), is, text);
});
test('every day of January: it comes out, and each day later costs the Manager and helps the investors', () => {
  let before = divide(morning(books, '2027-01-08', 148_620_291)).output; for (let d = dayOf('2027-01-09')!; d <= dayOf('2027-01-31')!; d++) { const now = divide(morning(books, textOf(d), 148_620_291)).output; assert.equal(now.lines.reduce((s, l) => s + l.total_cents, 0), 144_675_266); for (const [i, l] of now.lines.entries()) assert.ok(l.code === 'PMM' ? l.total_cents < before.lines[i]!.total_cents : l.total_cents >= before.lines[i]!.total_cents, `${l.code}, ${textOf(d)}`); before = now; }
});
const DAY = '2027-01-12', MONEY = 148_620_291, bill = (date: string, cents_ = 121_000, kind: 'legal' | 'travel' | 'bank' = 'legal') => ({ date, kind, cents: cents_ });
test("the bank's bill is taken off, once, on the day itself", () => { const a = divide(morning(books, DAY, MONEY, [bill(DAY, 4550, 'bank')])); assert.equal(a.output.distributable_cents, 144_670_716); assert.equal(books.ledger.expenses.some(e => e.id.startsWith('LATE')), false); });
test('a bill that comes on the last evening: taken off, or not, as the agreement says, and never too old or too young', () => {
  const left = (...b: Parameters<typeof bill>[]): number => divide(read(JSON.stringify(morning(books, DAY, MONEY, b.map(x => bill(...x)))))).output.distributable_cents, all = left(); assert.equal(left(['2027-01-11'], [DAY, 100]), all - 121_100); assert.equal(left(['2027-01-11', 121_000, 'travel']), all, 'a trip is the Manager\'s own'); assert.equal(left(['2025-08-27']), all - 121_000);
  assert.throws(() => left(['2025-08-26']), /too old.*August 26, 2025.*Ask Corwin/); assert.throws(() => left(['2027-01-13']), /after this payment/); assert.throws(() => left(['']), /no day/);
});
test('the fourth payment has room: what was paid is in the books, nothing is corrected twice, and the next one waits for a day and an amount', () => {
  const third = morning(books, DAY, MONEY, [bill(DAY, 4550, 'bank')]), paid = divide(third), next = read(JSON.stringify(after(third, paid))); assert.deepEqual([next.distribution.id, next.ledger.distributions.length, next.ledger.distributions.at(-1)!.paid['DAL'], planned(next), planned(third), old(books), old(next)], ['D4', 3, paid.output.lines.find(l => l.code === 'DAL')!.total_cents, false, true, 'the two old payments', 'the three old payments']);
  const fourth = divide(read(JSON.stringify(morning(next, '2027-12-15', 20_000_000)))); assert.equal(fourth.output.distributable_cents, 20_000_000, 'the bills of January are not taken off again'); assert.ok(fourth.output.lines.every(l => l.correction_cents === 0)); assert.equal(fourth.output.lines.reduce((s, l) => s + l.total_cents, 0), 20_000_000);
  const page = JSON.stringify(letter(morning(next, '2027-12-15', 20_000_000), fourth, 'DAL')); assert.match(page, /So nothing is open/); assert.doesNotMatch(page, /too little|too much/i);
  assert.deepEqual(doubts(next, '2027-12-15', 20_000_000), [], 'nobody has planned it, so there is nothing to compare with'); assert.match(doubts(next, '2027-12-18', 20_000_000).join(), /Saturday/); const fifth = after(morning(next, '2027-12-15', 20_000_000, [bill('2027-06-01')]), fourth); assert.equal(fifth.distribution.id, 'D5'); assert.equal(new Set(fifth.ledger.expenses.map(e => e.id)).size, fifth.ledger.expenses.length, 'two late bills, two names');
});
