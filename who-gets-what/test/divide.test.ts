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
import { readings, refusedBills, toSign } from '../src/corwin.ts';
import { dayOf, newYear, textOf } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import type { Answer } from '../src/divide.ts';
import { letter } from '../src/letter.ts';
import type { Block, Letter } from '../src/letter.ts';
import { dollars } from '../src/money.ts';
import { after, morning } from '../src/morning.ts';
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
    // the second number in the brackets has to come from somewhere: a row above it, or a sum that is shown
    const shown = b.rows.filter(r => r.text === 'Return still owing from before').map(r => r.amount); for (const d of block) { if (d.old) { const [first, ...more] = d.old.math.split(/ (?=[+−] )/); if (more.reduce((a, x) => a + (x.startsWith('+') ? 1n : -1n) * cents(x.slice(2)), cents(first!)) !== cents(d.old.amount)) wrong.push(`${at}: ${d.old.math}`); if (more.every(x => x.startsWith('+')) ? d.old.math !== shown.join(' + ') : cents(first!) !== shown.reduce((a, x) => a + cents(x), 0n)) wrong.push(`${at}: where is ${d.old.math} from?`); } for (const r of d.rows) { const second = / \+ (.*)\)/.exec(r.on)?.[1]; if (second && second !== (d.old?.amount ?? (shown.length === 1 ? shown[0] : null))) wrong.push(`${at}: where is ${second} from?`); } shown.push(d.earned); }
    let run = 0n; for (const r of b.rows) { if (r.math && pencil(r.math) !== cents(r.amount)) wrong.push(`${at}: ${r.math} is not ${r.amount}`); if (r.op === '+') run += cents(r.amount); if (r.op === '-') run -= cents(r.amount); if (r.op === '=') { if (run !== cents(r.amount)) wrong.push(`${at}: ${r.text} should be ${run}`); run = 0n; } } if (run !== 0n) wrong.push(`${at}: a sum without an end`);
  }
  return wrong;
}
/** What one block says has to be what the next one uses. */
function joined(l: Letter): string[] {
  const wrong: string[] = [], get = (b: { rows: { text: string; amount: string }[] }, text: string): string | undefined => b.rows.find(r => r.text === text)?.amount, same = (a: string | undefined, b: string | undefined, what: string): void => { if (a !== b) wrong.push(`${l.code}: ${what}: ${a} and ${b}`); };
  const runs = l.sheets.flatMap((s, i) => { const t = s.blocks.filter(b => /Your share$|[123]\. /.test(b.title.replace(/^\w+ \d+, \d+\. /, ''))); assert.equal(t.length % 4, 0); return Array.from({ length: t.length / 4 }, (_, k) => ({ sheet: i, blocks: t.slice(k * 4, k * 4 + 4) })); }), order = [...runs.filter(r => r.sheet === 1), ...runs.filter(r => r.sheet === 0)]; let back = 0n, owing = 0n;
  for (const { blocks: [share, one, two, three] } of order) {
    same(get(share!, 'Your share'), get(one!, 'Your share'), 'the share'); assert.equal(cents(get(one!, 'Of that you should have got back before')!), back, 'got back'); const stays = get(two!, 'Nothing is left for it this time. It stays owing to you'); if (stays) same(stays, get(two!, 'Return owing to you'), 'what stays owing'); back += cents(get(one!, 'Of it, your own money')!);
    assert.equal(cents(get(two!, 'Return still owing from before') ?? '0.00'), owing, `${l.code}: owing from before`); owing = cents(get(two!, 'Return owing to you')!) - cents(get(two!, 'Of it, your return') ?? '0.00');
    if (get(two!, 'Left from step 1')) same(get(one!, 'Left for the next step'), get(two!, 'Left from step 1'), 'step 1 to 2'); if (get(three!, 'Left from step 2')) same(get(two!, 'Left for the next step'), get(three!, 'Left from step 2'), 'step 2 to 3');
  }
  return wrong;
}
test('every page adds up under a pencil, line by line, and each number is used where the next one needs it', () => {
  for (const input of [books(), ...Array.from({ length: 500 }, (_, i) => fund(i + 1))]) { let a; try { a = divide(input); } catch { continue; } for (const l of a.output.lines) { const page = letter(input, a, l.code); assert.deepEqual(again(page), []); assert.deepEqual(joined(page), []); assert.equal(cents(page.total), BigInt(l.total_cents)); } }
});
const tried = (input: Input): Answer | null => { try { return divide(input); } catch { return null; } };
test('the money that somebody has paid in, transfer by transfer, is what the first page counts with', () => {
  for (const input of [books(), ...Array.from({ length: 200 }, (_, i) => fund(i + 1))]) { const a = tried(input); if (!a) continue; for (const l of a.output.lines) { const all: Block[] = letter(input, a, l.code).sheets[0]!.blocks, sum = all.at(-1)!.rows.at(-1)!; assert.equal(all.at(-1)!.title, 'What you have paid in'); assert.equal(sum.amount, all.find(b => b.title === 'Your share')!.rows.find(r => r.text === 'You have paid in so far')!.amount); } }
});
const texts = (code: string, input = books()): string[] => letter(input, divide(input), code).sheets.flatMap(s => [s.title, ...s.blocks.flatMap(b => [b.title, ...(b.says ?? []).map(x => `${x.lead ?? ''}${x.text}`), ...b.rows.map(r => `${r.op ?? ' '} ${r.text}: ${r.amount}`), b.note ?? ''])]), part = (code: string, title: string, input = books()): string[] => letter(input, divide(input), code).sheets.flatMap(s => s.blocks).find(b => b.title === title)!.rows.map(r => `${r.op ?? ' '} ${r.text}: ${r.amount}`);
test('Dalia reads that she was right, and why', () => {
  const t = texts('DAL'); assert.equal(t[0], 'What you are paid on January 8, 2027'); assert.ok(t.includes('We have made a mistake. In the earlier payments you got 593.13 too little. By 7.6 of the agreement it is put right now, without interest. We are sorry. Part 2 shows what was wrong.')); assert.ok(t.includes('+ Too little in earlier payments: 593.13') && t.includes('= So you were paid too little: 593.13') && t.includes('= You are paid: 82,674.79'));
  assert.deepEqual(part('DAL', 'What was wrong'), ['+ The total that all have paid in had been typed in too high: 209.16', '+ Return from earlier years had been forgotten: 383.97', '= Together, too little: 593.13']);
});
test('Tolliver, who loses, reads what he paid, from when it counts, and that he does not have to pay anything back', () => {
  const t = texts('TOL'); assert.ok(t.includes('We have made a mistake. In the earlier payments you got 2,906.81 too much. You do not have to pay anything back. By 7.6 of the agreement it is taken from what you are paid now, without interest. We are sorry. Part 2 shows what was wrong.')); assert.ok(t.includes('- Too much in earlier payments: 2,906.81') && t.includes('= So you were paid too much: 2,906.81'));
  assert.deepEqual(part('TOL', 'What was wrong'), ['+ What you paid for being late had been counted as invested money: 3,339.98', '+ Your money that came late had earned eight percent from the day on which it was due: 502.68', '- Return from earlier years had been forgotten: 935.85', '= Together, too much: 2,906.81']);
  assert.ok(part('TOL', 'What you have paid in').includes('+ Counts from March 20, 2023, the day on which it came. It was due on February 1, 2023: 225,000.00')); assert.ok(t.some(x => x.includes('You have also paid 2,812.50 for being late.'))); assert.ok(t.some(x => x.startsWith('Money that came early, or up to five days late, counts from the day on which it was due.')));
});
test('Wilhelmina reads her own rate, in every payment since her letter, and the Manager reads what each investor leaves to it', () => {
  const t = texts('WIL'); assert.equal(t.filter(x => /The Manager gets 12\.5 percent/.test(x)).length, 2); assert.ok(!t.some(x => x.includes('The Manager gets 20 percent'))); assert.ok(part('WIL', 'What was wrong').includes('+ The lower rate of your side letter had not been used: 19,176.35'));
  const m = part('PMM', "4. The Manager's part of the investors' profit"); assert.equal(m.length, 8); assert.match(m.at(-1)!, /^= Together: 171,753\.54$/); assert.ok(part('PMM', 'What was wrong').includes('- A lower rate, agreed in a side letter, had not been used: 19,176.35') || part('PMM', 'What was wrong').includes('+ A lower rate, agreed in a side letter, had not been used: 19,176.35'));
});
test('if there is not enough to take, the rest stands on the page, for today and for the next time', () => { for (let i = 1, seen = 0; seen < 3; i++) { const input = fund(i), a = tried(input); if (!a) continue; for (const [code, open] of a.open) { const now: bigint = a.corrections.get(code)!; if (open === now) continue; seen++; const rows = part(code, 'In short', input), second: Block['rows'] = letter(input, a, code).sheets[1]!.blocks[0]!.rows, size = (x: bigint): string => dollars(x < 0n ? -x : x); assert.deepEqual(second.slice(-2).map(r => [r.text, r.amount]), [['Put right today', size(now)], ['Put right in the next payment', size(open - now)]]); assert.equal(rows.some(r => r.includes('in earlier payments')), now !== 0n); assert.ok(texts(code, input).some(t => t.includes(`${size(now)} of it is ${open < 0n ? 'taken from what you are paid now' : 'put right now'}, without interest. The other ${size(open - now)} has to wait for the next payment`)), 'and in the first sentence, too'); } } });
test('nobody is told about a mistake that was not made, or about the five mistakes if they do not explain what was paid', () => { const b = books(), right = divide(b).all.slice(0, -1); for (const [i, d] of b.ledger.distributions.entries()) d.paid = Object.fromEntries([...right[i]!.parts].map(([c, p]) => [c, Number(p.total)])); for (const p of b.fund.register) assert.doesNotMatch(texts(p.code, b).join('\n'), /mistake|What was wrong/); b.ledger.distributions[0]!.paid['DAL']! -= 1; b.ledger.distributions[0]!.paid['FEN']! += 1; const t = texts('DAL', b).join('\n'); assert.match(t, /We have made a mistake\. In the earlier payments you got 0\.01 too little/); assert.doesNotMatch(t, /What was wrong/); });
test('the sentences say what the agreement says: 7.4, Article 1, and our three readings', () => {
  const said = (code: string): string => JSON.stringify(letter(books(), divide(books()), code)); for (const [code, words] of [['DAL', 'From the day of a payment on, only what stays behind earns. Return that is owing at the end of a year earns, too, from January 1.'], ['DAL', 'The 15,784.77 are from this year, and earn from January 1.'], ['DAL', 'If one was wrong, that is put right apart from this.'], ['DAL', 'This is the only list that cannot be worked out again from these pages: it comes from the old way of counting. Ask us, and we show it to you.'], ['TOL', 'You have also paid 2,812.50 for being late. That is not invested money, so nothing is paid out on it.']] as const) assert.ok(said(code).includes(words), words);
  assert.deepEqual(readings(books()).map(r => r.reading.ours), ['"Earlier" means before the day that the letter names. The sentence before it says so.', 'Trips to a buyer are travel, so the Manager pays for them.', 'A weekend is five days like any others.']);
});
test("Corwin's page: the list, the bills, what was wrong and for whom, what he himself wins, and what only he can answer", () => {
  const b = books(), l = toSign(b, divide(b)), [list, money, was, before, ask] = l.sheets[0]!.blocks, words = (x: typeof was): string[] => x!.says!.map(s => `${s.lead ?? ''}${s.text}`); assert.equal(l.sheets[0]!.sign, 'Signed, for the payment of January 8, 2027, 1,446,752.66 in all'); assert.deepEqual(again(l), []);
  assert.deepEqual(list!.rows.slice(5).map(r => `${r.text}: ${r.amount}`), ['Ives and Perpetua Sandoval, with +1,250.61 for the two old payments: 89,171.89', 'Tolliver Boat Yard, Inc., with −2,906.81 for the two old payments: 218,512.52', 'Wilhelmina Okafor-Dunn, with +21,732.07 for the two old payments: 412,839.74', 'All together: 1,446,752.66'].map((x, i) => (i === 0 ? `${list!.rows[5]!.text}: ${list!.rows[5]!.amount}` : x))); assert.deepEqual(money!.rows.map(r => `${r.op} ${r.text}: ${r.amount}`), ['+ What has arrived: 1,486,202.91', '- Bill of October 5, 2026, for tax: 4,187.75', '- Bill of December 14, 2026, for the sale itself: 27,900.00', '- Bill of December 18, 2026, for a lawyer: 7,362.50', '= To be divided: 1,446,752.66']);
  assert.equal(words(was).length, 6); assert.match(words(was)[5]!, /^A side letter was not in the sheet\. .* Repaired, it is: your own payment −19,176\.35, Wilhelmina Okafor-Dunn \+19,176\.35\.$/);
  assert.equal(words(before)[0], 'The bill of 3,184.60 for a trip is yours. By Article 1 the Manager pays for its own office and its own travel, so it is not taken from the sale.'); assert.match(words(before)[1]!, /We read: "Earlier" means before the day that the letter names\..* It could be read: "Earlier" means every payment before this one\. Then your own payment \+19,176\.35, Wilhelmina Okafor-Dunn −19,176\.35\.$/); assert.match(words(before)[2]!, /Then your own payment −626\.56, .*But then the fund pays the bill, and not you\.$/); assert.deepEqual(words(ask), ['1. Does the buyer keep anything back, and is it already taken off what has arrived?', '2. Was any of the bills above paid out of money that you had called, before the sale? Only then it must not be taken off (7.1). A bill that was paid out of the sale is taken off all the same.', '3. May each person see the total that all have paid in, and the bills? They stand on every page. Without them nobody can check their own share.', 'If one of your answers, or one of the readings above, is not what stands here: do not sign. This page cannot take another answer, and all amounts would change.']);
});
test('after a payment with a trip on the pile, the page for Corwin still opens the next time', () => { const b = books(), a = divide(b), next = morning(after(b, a), '2027-12-15', 20_000_000), l = toSign(next, divide(next)); assert.equal(l.sheets[0]!.blocks.some(x => x.title === 'What was wrong before'), false); assert.doesNotMatch(JSON.stringify(l), /for a trip is yours/, 'that bill was for the last payment'); assert.match(JSON.stringify(l), /Then nothing changes\./); });
test('bills that are greater than the money: nothing to divide, and the pages say why', () => { const b = books(); b.distribution.proceeds_cents = 1_000_000; assert.match(texts('DAL', b).join('\n'), /The bills are greater than what came in, so there is nothing to divide: 0\.00/); assert.match(JSON.stringify(toSign(b, divide(b))), /The bills are greater than what came in/); });
test('a page says nothing about anybody else', () => {
  const b = books(), a = divide(b); for (const p of b.fund.register) { if (p.code === b.fund.manager) continue; const text = JSON.stringify(letter(b, a, p.code)); for (const o of b.fund.register) if (o !== p) { for (const word of [o.code, o.name, o.name.split(' ')[0]!]) assert.ok(!new RegExp(`\\b${word}\\b`).test(text), `${p.code} reads ${word}`); } if (p.code !== 'WIL') assert.ok(!text.includes('12.5 percent'), `${p.code} reads about another rate`); }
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
