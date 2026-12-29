// Odette's desk: what she types, what comes out, what may be printed, and what stands on paper.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { office } from '../demo/demo.ts';
import { LEDGER } from '../demo/ledger.ts';
import { read } from '../src/books.ts';
import { Desk, cents } from '../src/desk.ts';
import { dayOf, textOf } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import { letter } from '../src/letter.ts';
import { after, morning, old, planned } from '../src/morning.ts';
import { page } from '../src/page.ts';
import { screen, sheets, turnOn } from './tiny-page.ts';
import type { El } from './tiny-page.ts';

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
  const text = JSON.stringify(letter(morning(next, '2027-12-15', 20_000_000), fourth, 'DAL')); assert.match(text, /So nothing is open/); assert.doesNotMatch(text, /too little|too much|We have made a mistake|What was wrong/i);
  const fifth = after(morning(next, '2027-12-15', 20_000_000, [bill('2027-06-01')]), fourth); assert.equal(fifth.distribution.id, 'D5'); assert.equal(new Set(fifth.ledger.expenses.map(e => e.id)).size, fifth.ledger.expenses.length, 'two late bills, two names');
});

// ---- the desk itself, without a screen

const at = (day = '2027-01-08', arrived = '1,486,202.91'): Desk => { const d = new Desk(books, false); d.typed = { ...d.typed, day, arrived }; return d; }, pays = (d: Desk, code: string): number => d.see().answer!.output.lines.find(l => l.code === code)!.total_cents;
test("it begins empty on Odette's computer, and with what everybody expects on the website", () => { const d = new Desk(books, false); assert.deepEqual(d.see(), { known: 'In these books: the payments of October 16, 2024 and August 26, 2025. This is the third one, planned for January 8, 2027.', says: "Type in the two things from the bank's page.", stuck: true, doubts: [], ready: false }); assert.deepEqual(d.papers(), []); const w = new Desk(books, true); assert.equal(w.see().says, 'Friday, January 8, 2027: 1,446,752.66 to be divided, and it comes out to the cent.'); });
test('each thing that is missing or impossible has its sentence', () => { assert.equal(at('').see().says, 'Which day does the money leave?'); assert.equal(at('2027-01-08', '1486202,91').see().says, 'Type the amount like this: 1,486,202.91'); for (const d of ['2025-08-26', '2024-01-01']) assert.equal(at(d).see().says, 'The last payment went out on August 26, 2025. This one has to be later.'); const d = at(); d.typed.bills = [{ date: '2027-01-08', kind: 'bank', typed: '45,50' }]; assert.equal(d.see().says, 'Type the amount of the bill like this: 1,210.00'); d.typed.bills = [{ date: '2025-08-20', kind: 'bank', typed: '45.50' }]; assert.match(d.see().says, /too old/); assert.equal(d.see().ready, false); });
test('as long as a question is open nothing is printed, and whoever has looked again has to look again after every change', () => {
  const d = at('2027-01-08', '1,286,202.91'); assert.deepEqual([d.see().doubts.length, d.see().ready, d.papers().length], [1, false, 0]); d.looked = true; assert.deepEqual([d.see().ready, d.papers().length], [true, 9]);
  d.typed = { ...d.typed, bills: [{ date: '2027-01-08', kind: 'legal', typed: '121000' }] }; assert.deepEqual([d.looked, d.see().ready, d.see().doubts.length], [false, false, 2]); d.looked = true; assert.equal(d.see().ready, true); d.looked = false; assert.equal(d.see().ready, false); d.looked = true; d.typed = { ...d.typed, settled: ['E16'] }; assert.equal(d.see().ready, false);
});
test('a bill that the account has already paid is not taken off again', () => { const d = at(); assert.deepEqual(d.pile().map(b => [b.id, b.amount, b.settled]), [['E16', '4,187.75', false], ['E17', '3,184.60', false], ['E18', '27,900.00', false], ['E19', '7,362.50', false]]); assert.equal(d.pile()[0]!.text, 'Tax filing after the second sale, October 5, 2026'); d.typed = { ...d.typed, settled: ['E16'] }; assert.equal(d.see().answer!.output.distributable_cents, 144_675_266 + 418_775); assert.equal(d.pile()[0]!.settled, true); });
test('"the bank is slow": the payment is kept too early, and the day moves. It asks, and the payment can be taken out again', () => {
  const d = at(); assert.throws(() => d.keep(), /has to leave/); d.left = true; const typed = d.typed, saved = d.keep(); assert.equal(saved.file, 'books after 2027-01-08.json'); assert.deepEqual(read(saved.text), d.books); assert.deepEqual([d.typed.day, d.typed.arrived, d.canUndo], ['', '', true]); assert.match(d.see().known, /October 16, 2024, August 26, 2025 and January 8, 2027\. This is the fourth one\.$/);
  d.typed = { ...d.typed, day: DAY, arrived: '1,486,202.91' }; assert.equal(pays(d, 'DAL'), 7_773_415, 'nearly five thousand too little'); assert.match(d.see().doubts[0]!, /Is this the same money\?/); assert.equal(d.see().ready, false); assert.throws(() => d.keep(), /has to leave/);
  d.undo(); assert.deepEqual([d.books, d.typed, d.canUndo, d.left], [books, typed, false, false]); d.typed = { ...d.typed, day: DAY }; assert.equal(pays(d, 'DAL'), 8_268_040); assert.deepEqual(d.see().doubts, []);
});
test('the wrong file: nothing is shown until the right one is there', () => { const d = at(); d.open('{"fund": 1}'); assert.deepEqual([d.see().stuck, d.see().ready, d.papers().length], [true, false, 0]); assert.match(d.see().says, /^These are not the books: fund is missing or is not an object\. Nothing is shown/); d.typed = { ...d.typed, day: '2027-01-08', arrived: '1.00' }; assert.equal(d.see().stuck, true); d.open(LEDGER); assert.equal(d.see().says, "Type in the two things from the bank's page."); });

// ---- the same with buttons and paper

const press = (box: El, k: string): void => { const el = box.querySelector(`[data-k="${k}"]`); assert.ok(el, `there is no ${k}`); el.click(); }, put = (box: El, k: string, value: string, what = 'input'): void => { const el = box.querySelector(`[data-k="${k}"]`)!; el.value = value; el.fire(what); }, set = (box: El, k: string, yes = true): void => { const el = box.querySelector(`[data-k="${k}"]`)!; el.checked = yes; el.fire('change'); }, on = (box: El, name: string): string => box.all(e => e.attrs['class'] === name).map(e => e.textContent).join(' | ');
turnOn();
const live = (): El => office(books, true) as unknown as El, typed = (box: El, day = '2027-01-08', arrived = '1,486,202.91'): El => { put(box, 'day', day); put(box, 'arrived', arrived); return box; };
test('the list, the page of each person, and the page that Corwin signs', () => {
  const box = typed(live()), names = books.fund.register.map(p => [p.code, p.name] as const); assert.match(on(box, 'wg-list'), /Dalia Renwick82,674\.79Fennimore Oyelaran118,841\.74.*Wilhelmina Okafor-Dunn412,839\.74The page that Corwin signs$/);
  for (const [code, name] of names) { press(box, `who-${code}`); const paper = box.all(e => e.attrs['data-who'] === code); assert.equal(paper.length, 1, code); assert.ok(paper[0]!.textContent.startsWith(`${name}Pellwick Mill Fund I, L.P., January 8, 2027Part 1 of 2What you are paid on January 8, 2027`), code); press(box, 'turn'); assert.match(on(box, 'wg-paper'), /Part 2 of 2The earlier payments, worked out again/); }
  press(box, 'who-SIGN'); assert.match(on(box, 'wg-paper'), /^For Corwin Pell, to sign.*Dalia Renwick, with \+593\.13 for the two old payments\+82,674\.79/);
});
test('plus, minus and equals stand where they belong', () => { const box = typed(live()), ops = box.all(e => e.attrs['data-op'] !== undefined).map(e => `${e.attrs['data-op']}${e.all(x => x.attrs['class'] === 'wg-op')[0]!.textContent}`); assert.ok(ops.includes('++') && ops.includes('-−') && ops.includes('==') && ops.includes('')); assert.deepEqual([...new Set(ops)].sort(), ['', '++', '-−', '==']); });
test('printing: everything, one page, with the keyboard, and never what was on the desk before', () => {
  const box = typed(live()), last = (): El[] => sheets.at(-1)!, who = (): string[] => last().map(e => e.attrs['data-who'] ?? 'nobody'); screen.listens.splice(0, screen.listens.length - 2);
  press(box, 'print'); assert.deepEqual(who(), ['SIGN', ...books.fund.register.flatMap(p => [p.code, p.code])]); for (const e of last()) assert.ok(e.kids[0]!.textContent.length > 20 && (e.kids[0] as El).tag === 'thead', 'the name stands in the head of the table, which is printed on every sheet'); assert.equal(screen.out.kids.length, 0, 'nothing old stays behind');
  press(box, 'who-QUE'); press(box, 'print-one'); assert.deepEqual(who(), ['QUE', 'QUE']); press(box, 'print'); assert.equal(who().length, 17);
  put(box, 'arrived', '1,286,202.91'); const before = screen.printed.length; press(box, 'print'); assert.equal(screen.printed.length, before, 'the button is off'); window.print(); assert.equal(screen.printed.at(-1), 'Nothing is printed as long as a question is open.'); set(box, 'looked'); window.print(); assert.match(screen.printed.at(-1)!, /1,246,752\.66/); assert.doesNotMatch(screen.printed.at(-1)!, /1,446,752\.66/);
});
test('a bill that she types is taken off, a bill that she ticks is not, and one that she takes away is gone', () => { const box = typed(live()), left = (): string => /: ([\d,.]+) to be/.exec(on(box, 'wg-says'))![1]!; press(box, 'more'); put(box, 'bill-0', '45.50'); assert.equal(left(), '1,446,707.16'); put(box, 'kind-0', 'travel', 'change'); assert.equal(left(), '1,446,752.66'); put(box, 'kind-0', 'legal', 'change'); put(box, 'date-0', '2027-01-07'); assert.equal(left(), '1,446,707.16'); press(box, 'drop-0'); assert.equal(left(), '1,446,752.66'); set(box, 'settled-E18'); assert.equal(left(), '1,474,652.66'); set(box, 'settled-E18', false); assert.equal(left(), '1,446,752.66'); });
test('kept, saved, printed in December, and taken out again', async () => {
  const box = typed(live()); screen.listens.splice(0, screen.listens.length - 2); press(box, 'keep'); assert.equal(screen.saved.length, 0, 'the money has not left'); set(box, 'left'); press(box, 'keep'); await new Promise(r => setTimeout(r, 20)); assert.equal(screen.saved.length, 1); const saved = read(screen.saved[0]!); assert.equal(saved.ledger.distributions[2]!.paid['DAL'], 8_267_479); assert.match(on(box, 'wg-kept'), /January 8, 2027 is in the books, and the page is empty again/); assert.equal(on(box, 'wg-list'), '');
  typed(box, '2027-12-15', '200,000.00'); set(box, 'looked'); press(box, 'print'); assert.equal(sheets.at(-1)!.length, 17, 'also the page for Corwin'); assert.match(screen.printed.at(-1)!, /December 15, 2027/); assert.doesNotMatch(screen.printed.at(-1)!, /We have made a mistake/);
  press(box, 'undo'); assert.match(on(box, 'wg-says'), /January 8, 2027: 1,446,752\.66/); assert.match(on(box, 'wg-kept'), /Throw away the file/);
});
test('the cursor stays where it was', () => { const box = typed(live()); screen.focus = box.querySelector('[data-k="who-SAN"]'); press(box, 'who-SAN'); assert.equal(screen.focus!.attrs['data-k'], 'who-SAN'); assert.equal(screen.focus, box.querySelector('[data-k="who-SAN"]'), 'on the new button, not on the one that is gone'); });
test("the file for her computer is her page, loads nothing, and begins each person on a new sheet", async () => {
  const html = await page(); assert.match(html, /data-demo="who-gets-what" data-live>/); assert.match(html, /<div id="print" class="wg">/); assert.match(html, /\.wg-paper \+ \.wg-paper \{ break-before: page \}/); assert.doesNotMatch(html.replace(/base64,[\w+/=]+/g, ''), /https?:|src="/); for (const [, code] of html.matchAll(/base64,([\w+/=]+)/g)) assert.doesNotMatch(Buffer.from(code!, 'base64').toString(), /from '\.|https?:\/\//);
});
