// What a tired person types at eight in the morning. The division comes out to the cent with every one of these.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cents } from '../src/desk.ts';
import { read } from '../src/books.ts';
import { dayOf, holiday, textOf, weekday } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import { doubts } from '../src/doubts.ts';
import { after, morning } from '../src/morning.ts';
import type { Bill } from '../src/morning.ts';

const books = read(readFileSync(join(import.meta.dirname, '..', 'fund', 'ledger.json'), 'utf8')), PRICE = '1,486,202.91', DAY = '2027-01-08';
const ask = (day: string, typed: string, ...bills: [date: string, kind: Bill['kind'], amount: string][]): string[] => doubts(books, day, cents(typed)!, bills.map(([date, kind, amount]) => ({ date, kind, cents: cents(amount)! })));

test('the day and the amount that everybody expects raise no question, and a week later neither', () => { for (const d of [DAY, '2027-01-12', '2027-01-15', '2027-02-22']) assert.deepEqual(ask(d, PRICE), [], d); });
test('the point is in the wrong place', () => { assert.deepEqual(ask(DAY, '148620291.00'), ['That is 100 times the price in the books. Is the point in the right place?']); assert.deepEqual(ask(DAY, '14,862.03'), ['The price in the books is 100 times as much. Is the point in the right place?']); assert.match(ask(DAY, '7,431,014.55')[0]!, /^That is 5 times/); assert.doesNotMatch(ask(DAY, '7,431,014.54')[0]!, /point/); assert.doesNotMatch(ask(DAY, '297,240.59')[0]!, /point/); assert.match(ask(DAY, '297,240.58')[0]!, /5 times as much/); });
test('more than the price, and less than the price', () => { assert.deepEqual(ask(DAY, '1,486,202.92'), ['That is $0.01 more than the price in the books. A buyer seldom pays more than the price.']); const less = (x: string): string => `That is $${x} less than the price in the books. If the buyer has kept it back, it is right. If not, not everything has arrived.`; assert.deepEqual(ask(DAY, '1,286,202.91'), [less('200,000.00')]); assert.deepEqual(ask(DAY, '0.00'), [less(PRICE)]); });
test('a Sunday in August, and the wrong year, are asked about', () => {
  assert.deepEqual(ask('2027-08-01', PRICE), ['That is 205 days after January 8, 2027, the day in the books. Is the year right, and are the day and the month the right way round? And if the payment of January 8, 2027 has already left, this page does not know it. Then open the books that you have saved.', 'August 1, 2027 is a Sunday, and on that day no bank sends anything.']);
  assert.deepEqual(ask('2027-01-09', PRICE), ['January 9, 2027 is a Saturday, and on that day no bank sends anything.']); assert.deepEqual(ask('2026-01-08', PRICE), ['That is 365 days before January 8, 2027, the day in the books. Is the year right, and are the day and the month the right way round?']); assert.match(ask('2026-11-23', PRICE)[0]!, /^That is 46 days before January 8/); assert.deepEqual(ask('2026-11-24', PRICE), []); assert.match(ask('2027-02-23', PRICE)[0]!, /^That is 46 days after/);
});
test('days of the week, also before 1970', () => { assert.deepEqual(['1970-01-01', '1969-12-31', '2027-01-08', '2024-02-29'].map(d => weekday(dayOf(d)!)), ['Thursday', 'Wednesday', 'Friday', 'Thursday']); });
test('the days of 2027 on which banks are closed, and no other', () => {
  const year = Array.from({ length: 365 }, (_, i) => dayOf('2027-01-01')! + i), all = year.filter(d => !['Saturday', 'Sunday'].includes(weekday(d)) && holiday(d)).map(textOf);
  assert.deepEqual(all, ['2027-01-01', '2027-01-18', '2027-02-15', '2027-05-31', '2027-07-05', '2027-09-06', '2027-10-11', '2027-11-11', '2027-11-25']); assert.deepEqual(ask('2027-01-18', PRICE), ['January 18, 2027 is Martin Luther King Jr. Day, and on that day no bank sends anything.']);
  // June 19 and Christmas are Saturdays in 2027, and then the Federal Reserve is open on Friday
  assert.deepEqual(['2027-06-18', '2027-12-24', '2026-06-19', '2026-05-25', '2026-05-18'].map(d => holiday(dayOf(d)!)), [null, null, 'Juneteenth', 'Memorial Day', null]);
});
test('a bill without its point, and a bill that is there twice', () => {
  assert.deepEqual(ask(DAY, PRICE, ['2027-01-06', 'legal', '1,210.00']), []); assert.deepEqual(ask(DAY, PRICE, [DAY, 'bank', '45.50']), []);
  assert.deepEqual(ask(DAY, PRICE, ['2027-01-06', 'legal', '121,000.00']), ['A bill of 121,000.00 for a lawyer is 8 times the largest one so far. Is the point in the right place?']); assert.match(ask(DAY, PRICE, [DAY, 'bank', '4550.00'])[0]!, /^A bill of 4,550\.00 for the bank is 100 times/); assert.match(ask(DAY, PRICE, [DAY, 'office', '500000.00'])[0]!, /for the office is 6 times/, 'there has never been one of this kind');
  assert.deepEqual(ask(DAY, PRICE, ['2027-01-05', 'sale', '27,900.00']), ['There are two bills of 27,900.00: one of December 14, 2026 and one of January 5, 2027. Are they really two?']); assert.match(ask(DAY, PRICE, [DAY, 'bank', '45.50'], [DAY, 'bank', '45.50'])[0]!, /two bills of 45\.50/); assert.deepEqual(ask(DAY, PRICE, [DAY, 'bank', '45.51'], [DAY, 'bank', '45.50']), []);
});
test('a tick is a question, for each bill, because whoever goes down a list ticks what has been checked', () => { const all = doubts(books, DAY, 148_620_291, [], new Set(['E16', 'E17', 'E18', 'E19'])); assert.equal(all.length, 4); assert.equal(all[2], 'The bill of 27,900.00 for the sale itself is not taken off, because you have ticked it. That is right only if it was paid out of money that Corwin had called, before the sale.'); assert.deepEqual(doubts(books, DAY, 148_620_291, [], new Set(['E12'])), [], 'an old bill is not on this pile'); });
test('a payment that nobody has planned: is it new money, is it too much, is it too little, is it too late, and has anybody paid in?', () => {
  const third = morning(books, DAY, 148_620_291), next = after(third, divide(third)), q = (day: string, typed: string): string[] => doubts(next, day, cents(typed)!), paid = 'Go on only if nobody has paid money into the fund since January 8, 2027. There is no place for that on this page, and without it every amount is wrong.';
  assert.deepEqual(q('2027-12-15', '200,000.00'), [paid]); assert.deepEqual(q('2027-12-15', '20000000.00'), ['That is more than in any payment before. The largest was 3,386,915.07. Is the point in the right place?', paid]); assert.match(q('2027-12-15', '2,000.00')[0]!, /^That is very little next to the largest payment before, 3,386,915\.07/);
  assert.deepEqual(q('2027-01-12', PRICE), ['On January 8, 2027 exactly the same amount was divided. Go on only if this is other money. If it is the same money, take that payment out of the books again, or open the books from before it.', paid]); assert.match(q('2027-01-12', '200,000.00')[0]!, /^The last payment was only 4 days before, on January 8, 2027/); assert.match(q('2027-03-08', '200,000.00')[0]!, /only 59 days/); assert.deepEqual(q('2027-03-09', '200,000.00'), [paid]);
  assert.match(q('2028-12-15', '200,000.00')[0]!, /^That is 707 days after the last payment\. Is the year right\?$/); assert.match(q('2027-12-18', '200,000.00').at(-1)!, /is a Saturday/);
});
