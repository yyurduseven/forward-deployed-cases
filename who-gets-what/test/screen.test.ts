// The page on Odette's desk: what she types, and what comes out.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { cents, morning } from '../demo/demo.ts';
import { LEDGER } from '../demo/ledger.ts';
import { read } from '../src/books.ts';
import { dayOf, textOf } from '../src/days.ts';
import { divide } from '../src/divide.ts';

const books = read(LEDGER);
test('the page has the same books as the command', () => assert.deepEqual(JSON.parse(LEDGER), JSON.parse(readFileSync(join(import.meta.dirname, '..', 'fund', 'ledger.json'), 'utf8'))));
test('an amount is read as a person means it, or not at all', () => {
  for (const [text, is] of [['1,486,202.91', 148_620_291], [' $1486202.91 ', 148_620_291], ['1,486,202', 148_620_200], ['0.00', 0], ['1.486.202,91', null], ['1,486,202.9', null], ['14,86202.91', null], ['-5.00', null], ['', null], ['ten', null], ['1 486 202.91', null]] as const) assert.equal(cents(text), is, text);
});
test('every day of January: it comes out, and each day later costs the Manager and helps the investors', () => {
  let before = divide(morning(books, '2027-01-08', 148_620_291, false)).output; for (let d = dayOf('2027-01-09')!; d <= dayOf('2027-01-31')!; d++) { const now = divide(morning(books, textOf(d), 148_620_291, false)).output; assert.equal(now.lines.reduce((s, l) => s + l.total_cents, 0), 144_675_266); for (const [i, l] of now.lines.entries()) assert.ok(l.code === 'PMM' ? l.total_cents < before.lines[i]!.total_cents : l.total_cents >= before.lines[i]!.total_cents, `${l.code}, ${textOf(d)}`); before = now; }
});
test("the bank's bill is taken off, once, on the day itself", () => { const a = divide(morning(books, '2027-01-12', 148_620_291, true)); assert.equal(a.output.distributable_cents, 144_670_716); assert.equal(books.ledger.expenses.some(e => e.id === 'BANK'), false); });
