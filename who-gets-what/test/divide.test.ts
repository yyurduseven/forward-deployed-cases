// Two programs that do not know each other, a sheet that was wrong, and a pencil.
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import type { Input, Output } from '../fund/types.ts';
import { read } from '../src/books.ts';
import { Refused } from '../src/books.ts';
import { readings, refusedBills } from '../src/corwin.ts';
import { dayOf, newYear, textOf } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import { letter } from '../src/letter.ts';
import type { Letter } from '../src/letter.ts';
import { MISTAKES, repairs, withMistakes } from '../src/sheet.ts';
import { dice, fund, shuffled } from './funds.ts';

const here = join(import.meta.dirname, '..'), books = (): Input => read(readFileSync(join(here, 'fund', 'ledger.json'), 'utf8')), total = (o: Output): Record<string, number> => Object.fromEntries(o.lines.map(l => [l.code, l.total_cents]));
const second = (inputs: Input[]): (Output & { refused?: string })[] => { const f = join(mkdtempSync(join(tmpdir(), 'fund-')), 'many'); writeFileSync(f, inputs.map(i => JSON.stringify(i)).join('\n')); return execFileSync('python3', ['-I', join(here, 'second', 'divide.py'), '--many', f], { encoding: 'utf8', maxBuffer: 1 << 28 }).trim().split('\n').map(l => JSON.parse(l) as Output); };
const ours = (i: Input): Output | null => { try { return divide(read(JSON.stringify(i))).output; } catch (e) { if (e instanceof Refused) return null; throw e; } };

test('the example of the contract', () => { const [input, output] = [...readFileSync(join(here, 'fund', 'contract.md'), 'utf8').matchAll(/```json\n(.*?)```/gs)].map(m => JSON.parse(m[1]!) as unknown); assert.deepEqual(divide(read(JSON.stringify(input))).output, output); });
test('the second program says the same about the real books, to the cent', () => assert.deepEqual(divide(books()).output, second([books()])[0]));
test('three thousand made-up funds: both programs say the same, or both refuse', () => {
  const inputs = Array.from({ length: 3000 }, (_, i) => fund(i + 1)), theirs = second(inputs); let divided = 0, corrected = 0, short = 0;
  for (const [i, input] of inputs.entries()) { const a = ours(input), b = theirs[i]!; if (a === null) assert.ok(b.refused, `fund ${i + 1}: only ours refuses`); else { assert.deepEqual(a, b, `fund ${i + 1}`); divided++; if (a.lines.some(l => l.correction_cents !== 0)) corrected++; if (a.lines.some(l => l.correction_cents < 0 && l.total_cents === 0)) short++; } }
  assert.ok(divided > 2000 && corrected > 700 && short > 100, `${divided} divided, ${corrected} with a correction, ${short} in which somebody owes more than there is`);
});
test('what always holds: the sum is right, nobody is below zero, the order of the lists does not matter', () => {
  for (let seed = 1; seed <= 600; seed++) {
    const input = fund(seed), a = ours(input); if (!a) continue; const r = dice(seed + 7);
    assert.equal(a.lines.reduce((s, l) => s + l.total_cents, 0), a.distributable_cents); for (const l of a.lines) { assert.ok(l.total_cents >= 0 && l.capital_cents >= 0 && l.preferred_cents >= 0 && l.profit_cents >= 0 && l.carry_cents >= 0); assert.equal(l.capital_cents + l.preferred_cents + l.profit_cents + l.carry_cents + l.correction_cents, l.total_cents); }
    const { fund: f, ledger: l } = input; assert.deepEqual(ours({ ...input, fund: { ...f, register: shuffled(f.register, r) }, ledger: { calls: shuffled(l.calls, r), payments: shuffled(l.payments, r), expenses: shuffled(l.expenses, r), distributions: shuffled(l.distributions, r) } }), a);
  }
});
test('a fourth payment: what was put right in the third one is not put right again', () => {
  const b = books(), third = divide(b).output, fourth = { ...b, ledger: { ...b.ledger, distributions: [...b.ledger.distributions, { ...b.distribution, paid: total(third) }] }, distribution: { id: 'D4', notice_date: '2027-12-01', pay_date: '2027-12-15', proceeds_cents: 20_000_000 } };
  const o = divide(fourth).output; assert.deepEqual(o.lines.map(l => l.correction_cents), Array(8).fill(0)); assert.deepEqual(o, second([fourth])[0]);
});

test('the sheet with all its mistakes is what was paid, to the cent, and the repairs together are what is put right now', () => {
  const b = books(), paid = Object.fromEntries(b.fund.register.map(p => [p.code, b.ledger.distributions.reduce((s, d) => s + BigInt(d.paid[p.code] ?? 0), 0n)]));
  assert.deepEqual(Object.fromEntries(withMistakes(b, new Set(MISTAKES.map(m => m.id)))), paid);
  const { open } = divide(b); for (const p of b.fund.register) assert.equal(repairs(b).reduce((s, r) => s + r.worth.get(p.code)!, 0n), open.get(p.code)); for (const { worth } of repairs(b)) assert.equal([...worth.values()].reduce((a, x) => a + x, 0n), 0n, 'the total never moves');
});
test("Dalia's pencil: nearly six hundred dollars for the two payments together", () => { const d = divide(books()).open.get('DAL')!; assert.ok(d > 590_00n && d < 600_00n, String(d)); });
test('Corwin: his trips are not on the bill, and next to each reading stands what he would win by the other one', () => { assert.deepEqual(refusedBills(books()).map(e => e.id), ['E17']); assert.deepEqual(readings(books()).map(r => r.change.get('PMM')), [1_917_635n, -62_656n, -922n]); });

// ---- the pencil

const cents = (s: string): bigint => BigInt(s.replace(/[,.]/g, ''));
/** Works out `a × b ÷ c` as a person would, from the text and from nothing else. */
function pencil(math: string): bigint { const [top, bottom] = math.split(' ÷ '), at = (s: string): [bigint, bigint] => { const [w, f = ''] = s.replace(/,/g, '').split('.'); return [BigInt(w! + f), 10n ** BigInt(f.length)]; }; let n = 100n, d = 1n; for (const x of top!.split(' × ')) { const [a, b] = at(x); n *= a; d *= b; } const [a, b] = at(bottom!); return (n * b) / (d * a); }
/** Does every line of the page again. Says what is wrong with it. */
export function again(l: Letter): string[] {
  const wrong: string[] = []; for (const sheet of l.sheets) for (const b of sheet.blocks) {
    const at = `${l.code}, ${sheet.title}, ${b.title}`, block = b.days ?? [];
    for (const d of block) { let sum = 0n; for (const r of d.rows) { const on = r.on.replace(/[()]/g, '').split(' + ').map(cents).reduce((a, x) => a + x, 0n), days = (Date.parse(`${r.to} UTC`) - Date.parse(`${r.from} UTC`)) / 86_400_000 + 1; if (days !== r.days) wrong.push(`${at}: ${r.from} to ${r.to} is ${days} days`); if (on * BigInt(r.days) !== cents(r.product)) wrong.push(`${at}: ${r.days} × ${r.on}`); sum += cents(r.product); } if (sum !== cents(d.sum) || !d.math.startsWith(d.sum)) wrong.push(`${at}: the sum of the days`); if (pencil(d.math) !== cents(d.earned)) wrong.push(`${at}: ${d.math}`); if (!b.rows.some(r => r.text === d.what && r.amount === d.earned)) wrong.push(`${at}: ${d.what} is not used`); }
    let run = 0n; for (const r of b.rows) { if (r.math && pencil(r.math) !== cents(r.amount)) wrong.push(`${at}: ${r.math} is not ${r.amount}`); if (r.op === '+') run += cents(r.amount); if (r.op === '-') run -= cents(r.amount); if (r.op === '=') { if (run !== cents(r.amount)) wrong.push(`${at}: ${r.text} should be ${run}`); run = 0n; } } if (run !== 0n) wrong.push(`${at}: a sum without an end`);
  }
  return wrong;
}
/** What one block says has to be what the next one uses. */
function joined(l: Letter): string[] {
  const wrong: string[] = [], get = (b: { rows: { text: string; amount: string }[] }, text: string): string | undefined => b.rows.find(r => r.text === text)?.amount, same = (a: string | undefined, b: string | undefined, what: string): void => { if (a !== b) wrong.push(`${l.code}: ${what}: ${a} and ${b}`); };
  const runs = l.sheets.flatMap((s, i) => { const t = s.blocks.filter(b => !/In short|Together/.test(b.title)); return Array.from({ length: t.length / 4 }, (_, k) => ({ sheet: i, blocks: t.slice(k * 4, k * 4 + 4) })); }), order = [...runs.filter(r => r.sheet === 1), ...runs.filter(r => r.sheet === 0)]; let back = 0n, owing = 0n;
  for (const { blocks: [share, one, two, three] } of order) {
    same(get(share!, 'Your share'), get(one!, 'Your share'), 'the share'); assert.equal(cents(get(one!, 'Of that you have already got back')!), back, 'got back'); back += cents(get(one!, 'Of it, your own money')!);
    assert.equal(cents(get(two!, 'Return still owing from before') ?? '0.00'), owing, `${l.code}: owing from before`); owing = cents(get(two!, 'Return owing to you')!) - cents(get(two!, 'Of it, your return') ?? '0.00');
    if (get(two!, 'Left from step 1')) same(get(one!, 'Left for the next step'), get(two!, 'Left from step 1'), 'step 1 to 2'); if (get(three!, 'Left from step 2')) same(get(two!, 'Left for the next step'), get(three!, 'Left from step 2'), 'step 2 to 3');
  }
  return wrong;
}
test('every page adds up under a pencil, line by line, and each number is used where the next one needs it', () => {
  for (const input of [books(), ...Array.from({ length: 500 }, (_, i) => fund(i + 1))]) { let a; try { a = divide(input); } catch { continue; } for (const l of a.output.lines) { const page = letter(input, a, l.code); assert.deepEqual(again(page), []); assert.deepEqual(joined(page), []); assert.equal(cents(page.total), BigInt(l.total_cents)); } }
});
test('a page says nothing about anybody else', () => {
  const b = books(), a = divide(b); for (const p of b.fund.register) { const text = JSON.stringify(letter(b, a, p.code)); for (const o of b.fund.register) if (o !== p) { for (const word of [o.code, o.name, o.name.split(' ')[0]!]) assert.ok(!new RegExp(`\\b${word}\\b`).test(text), `${p.code} reads ${word}`); } if (p.code !== 'WIL') assert.ok(!text.includes('12.5 percent'), `${p.code} reads about another rate`); }
});

// ---- the command

const run = (text: string, zone = 'UTC') => { const f = join(mkdtempSync(join(tmpdir(), 'fund-')), 'in.json'); writeFileSync(f, text); return spawnSync(process.execPath, [join(here, 'src', 'main.ts'), f], { encoding: 'utf8', env: { ...process.env, TZ: zone } }); };
test('the command prints the same in Kiritimati and in Honolulu, and refuses with 2, one line, and nothing else', () => {
  const text = readFileSync(join(here, 'fund', 'ledger.json'), 'utf8'), a = run(text, 'Pacific/Kiritimati'), b = run(text, 'Pacific/Honolulu'); assert.equal(a.status, 0); assert.equal(a.stdout, b.stdout); assert.deepEqual(JSON.parse(a.stdout), divide(books()).output);
  for (const bad of ['', '{', '[]', 'null', '{"fund":\n3}']) { const r = run(bad); assert.equal(r.status, 2, bad); assert.equal(r.stdout, ''); assert.match(r.stderr, /^[^\n]+\n$/); } assert.equal(spawnSync(process.execPath, [join(here, 'src', 'main.ts'), '/nowhere'], { encoding: 'utf8' }).status, 2);
});
test('books that make no sense are refused, each for its own reason', () => {
  const cases: [string, (b: any) => void, RegExp][] = [
    ['no field', b => delete b.ledger.calls, /calls/], ['no name', b => delete b.fund.name, /name/], ['half a cent', b => { b.ledger.payments[0].amount_cents = 0.5; }, /whole/], ['less than nothing', b => { b.distribution.proceeds_cents = -1; }, /whole/], ['too much', b => { b.distribution.proceeds_cents = 1e12 + 1; }, /whole/], ['a text', b => { b.ledger.expenses[0].amount_cents = '5'; }, /whole/],
    ['a late charge above the transfer', b => { b.ledger.payments[0].late_charge_cents = 4_000_001; }, /late charge/], ['a rate above 20 percent', b => { b.fund.register[7].side_letter.carry_bps = 2001; }, /2000/], ['February 29, 2023', b => { b.ledger.calls[0].due = '2023-02-29'; }, /no day/], ['a day with an hour', b => { b.ledger.calls[0].due = '2023-02-20T10:00'; }, /no day/], ['a letter from no day', b => { b.fund.register[7].side_letter.from = '2025-13-01'; }, /no day/],
    ['a small letter', b => { b.fund.register[0].code = 'dal'; }, /capital/], ['nine letters', b => { b.fund.register[0].code = 'ABCDEFGHI'; }, /capital/], ['a manager from nowhere', b => { b.fund.manager = 'ZZ'; }, /nobody/], ['a payer from nowhere', b => { b.ledger.payments[0].person = 'ZZ'; }, /nobody/], ['a call from nowhere', b => { b.ledger.payments[0].call = 'C9'; }, /no call/], ['somebody else was paid', b => { b.ledger.distributions[0].paid.ZZ = 0; }, /nobody/],
    ['two of a code', b => { b.fund.register[0].code = 'FEN'; }, /twice/], ['two of a call', b => { b.ledger.calls[0].id = 'C2'; }, /twice/], ['two of a bill', b => { b.ledger.expenses[0].id = 'E02'; }, /twice/], ['an old id', b => { b.distribution.id = 'D1'; }, /twice/], ['a kind that we do not know', b => { b.ledger.expenses[0].kind = 'party'; }, /not one of/], ['paid from a pocket', b => { b.ledger.expenses[0].paid_from = 'pocket'; }, /not one of/],
    ['two on one day', b => { b.ledger.distributions[1].pay_date = b.ledger.distributions[0].pay_date; }, /same pay_date/], ['the new one is not later', b => { b.distribution.pay_date = '2025-08-26'; }, /later/], ['nobody has paid in', b => { b.ledger.payments = []; }, /nobody has paid/], ['only cents that do not count yet', b => { b.ledger.distributions[0].pay_date = '2022-03-14'; }, /nobody has paid/], ['one cent was lost', b => { b.ledger.distributions[1].paid.DAL -= 1; }, /were to be divided/], ['a bill that turned up late', b => b.ledger.expenses.push({ id: 'E99', date: '2025-08-01', kind: 'bank', amount_cents: 1, paid_from: 'proceeds' }), /were to be divided/],
  ];
  for (const [what, spoil, why] of cases) { const b = JSON.parse(readFileSync(join(here, 'fund', 'ledger.json'), 'utf8')) as unknown; spoil(b); assert.throws(() => divide(read(JSON.stringify(b))), (e: Error) => e instanceof Refused && why.test(e.message), what); }
  const text = readFileSync(join(here, 'fund', 'ledger.json'), 'utf8'); assert.throws(() => read(text.replace('"DAL": 12128325', '"DAL": 12128325, "DAL": 5')), /"DAL" stands twice/);
});
test('days', () => { assert.equal(dayOf('1970-01-02'), 1); assert.equal(dayOf('2024-02-30'), null); assert.equal(dayOf('0000-01-01'), null); assert.equal(textOf(newYear(dayOf('2024-12-31')!)), '2025-01-01'); assert.equal(textOf(newYear(dayOf('2025-01-01')!)), '2026-01-01'); assert.equal(textOf(newYear(dayOf('0050-05-05')!)), '0051-01-01'); });
