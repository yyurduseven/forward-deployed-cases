// What a tired person types at eight in the morning. The division comes out to the cent with every one of these.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cents } from '../demo/demo.ts';
import { read } from '../src/books.ts';
import { weekday } from '../src/days.ts';
import { doubts } from '../src/doubts.ts';

const books = read(readFileSync(join(import.meta.dirname, '..', 'fund', 'ledger.json'), 'utf8')), ask = (day: string, typed: string): string[] => doubts(books, day, cents(typed)!), PRICE = '1,486,202.91', DAY = '2027-01-08';

test('the day and the amount that everybody expects raise no question, and a week later neither', () => { for (const d of [DAY, '2027-01-12', '2027-01-15', '2027-02-22']) assert.deepEqual(ask(d, PRICE), [], d); });
test('the point is missing', () => { assert.deepEqual(ask(DAY, '148620291'), ['That is 100 times the price in the books. Is the point in the right place?']); assert.deepEqual(ask(DAY, '14,862.03'), ['The price in the books is 100 times as much. Is the point in the right place?']); assert.match(ask(DAY, '7,431,014.55')[0]!, /^That is 5 times/); assert.doesNotMatch(ask(DAY, '7,431,014.54')[0]!, /point/); assert.doesNotMatch(ask(DAY, '297,240.59')[0]!, /point/); assert.match(ask(DAY, '297,240.58')[0]!, /5 times as much/); });
test('more than the price, and less than the price', () => { assert.deepEqual(ask(DAY, '1,486,202.92'), ['That is $0.01 more than the price in the books. A buyer seldom pays more than the price.']); assert.deepEqual(ask(DAY, '1,286,202.91'), ['That is $200,000.00 less than the price in the books. If the buyer has kept it back, it is right. If not, not everything has arrived.']); assert.deepEqual(ask(DAY, '0'), ['That is $1,486,202.91 less than the price in the books. If the buyer has kept it back, it is right. If not, not everything has arrived.']); });
test('a Sunday in August is two questions', () => { assert.deepEqual(ask('2027-08-01', PRICE), ['August 1, 2027 is a Sunday, and on that day no bank sends anything.', 'That is 205 days after January 8, 2027, the day in the books. Are the day and the month the right way round?']); assert.deepEqual(ask('2027-01-09', PRICE), ['January 9, 2027 is a Saturday, and on that day no bank sends anything.']); assert.match(ask('2026-11-23', PRICE)[0]!, /^That is 46 days before January 8/); assert.deepEqual(ask('2026-11-24', PRICE), []); assert.match(ask('2027-02-23', PRICE)[0]!, /^That is 46 days after/); });
test('days of the week, also before 1970', () => { assert.deepEqual(['1970-01-01', '1969-12-31', '2027-01-08', '2024-02-29'].map(d => weekday(Date.parse(`${d}T00:00:00Z`) / 86_400_000)), ['Thursday', 'Wednesday', 'Friday', 'Thursday']); });
