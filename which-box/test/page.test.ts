// The page, the questions, the card and the screen, from the exports of a whole year. The single sentences are in says.test.ts.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DATA } from '../demo/data.ts';
import { dot } from '../demo/demo.ts';
import { screenData } from '../demo/make-data.ts';
import { json, open } from '../src/box.ts';
import { asked, onMonday, page, restsOn } from '../src/page.ts';
import { changes, monday, questions, sizeLine } from '../src/pages.ts';
import { invoice } from '../src/parcels.ts';
import { check, decide, decideSize, rule } from '../src/rule.ts';
import { because, holds, stands } from '../src/says.ts';
import type { Rule, Settings } from '../world/types.ts';

const root = join(import.meta.dirname, '..'), world = join(root, 'world'), S = json(join(world, 'settings.json')) as Settings, copy = (): string => { const to = join(mkdtempSync(join(tmpdir(), 'baths-')), 'data'); cpSync(join(world, 'data'), to, { recursive: true }); return to; }, edit = (dir: string, file: string, change: (text: string) => string): void => { const f = join(dir, file); writeFileSync(f, change(readFileSync(f, 'utf8'))); }, dayOf = (d: string): number => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
const house = open(join(world, 'data')), lines = new Map(house.sizes.map(z => [z, sizeLine(house, z, S)])), RULE: Rule = { from: '2027-02-01', approvedBy: 'Marguerite Oduya', approvedOn: '2027-01-29', settings: S, packs: { wren: 'compact', robin: 'compact', starling: 'undecided', magpie: 'roomy', crow: 'roomy', heron: 'undecided', goose: 'undecided' } };

test('the price at which a line turns is the one at which the rule changes, and not the middle', () => { let looked = 0; for (const l of lines.values()) { const t = holds(l)!; for (const [price, before, after] of [[t.compactBelow, 'compact', 'undecided'], [t.roomyAbove, 'undecided', 'roomy']] as const) if (price > 1 && price < 1000 && Math.min(l.counts.compact, l.counts.roomy) >= 50) { looked++; assert.equal(decideSize(house, l.size, { ...S, hurtCost: price - 0.5 }).pack, before, `${l.size} below ${price}`); assert.equal(decideSize(house, l.size, { ...S, hurtCost: price + 0.5 }).pack, after, `${l.size} above ${price}`); } } assert.ok(looked >= 7); });
test('the silent ones: the worse of both workshops', () => { assert.deepEqual(house.sizes.map(z => stands(lines.get(z)!, 78, S)), [false, false, null, true, true, null, null]); for (const z of ['wren', 'robin', 'magpie', 'crow']) { const l = lines.get(z)!; assert.ok(l.silent!.compact.high > l.found!.apart.high && l.silent!.roomy.low < l.found!.apart.low, z); } });

// ---- after an invoice, and on Monday

test('an invoice that does not lie with the others gets the same questions, and each workshop hears its own dollars', () => {
  const bill = 'dropwell-2027-02.csv', text = readFileSync(join(world, 'data', 'invoices', bill), 'utf8'), here = questions(house, check(house, RULE, invoice(bill, text)), lines, 78), a = copy(); writeFileSync(join(a, 'invoices', bill), text.split('\n')[0]!); const out = open(a), there = questions(out, check(out, RULE, invoice(bill, text)), lines, 78); assert.ok(here.ask.length >= 6); assert.deepEqual(there.ask.map(q => [q.supplier, q.size, q.parcels.length]), here.ask.map(q => [q.supplier, q.size, q.parcels.length])); assert.equal(there.rest.doubtful, 0);
  const crow = here.ask.find(q => q.size === 'crow' && q.supplier === 'Grumley Enamel')!, w = lines.get('crow')!.workshops.find(x => x.name === 'Grumley Enamel')!; assert.ok(Math.abs(crow.hurtDollars! - 78 * w.apart.value * crow.parcels.length) < 1e-6); assert.ok(crow.hurtDollars! < 78 * lines.get('crow')!.found!.apart.value * crow.parcels.length, 'Grumley hurts fewer, in either box'); assert.ok(crow.dollars < 0); const slow = here.ask.find(q => q.size === 'crow' && q.supplier === 'Slow River Tin')!; assert.ok(slow.slipSaysRule > slow.parcels.length / 2, 'they meant to do it right');
  const c = check(house, RULE, invoice(bill, text)), wrong = c.wrong[0]!, p = house.parcels.get(wrong.parcel.slice(3))!, was = p.box; p.box = wrong.rule; assert.equal(questions(house, c, lines, 78).rest.doubtful, here.rest.doubtful + 1); p.box = null; p.mixed = true; assert.equal(questions(house, c, lines, 78).rest.doubtful, here.rest.doubtful + 1); p.box = was; p.mixed = false; assert.equal(questions(house, { ...c, wrong: [{ ...wrong, supplier: null }] }, lines, 78).rest.nobody, 1);
});
test('Monday: the week that is complete, and freight at the prices of the day on which the baths went out', () => {
  const old = { ...RULE, from: '2027-01-01', approvedOn: '2027-01-01' }, m = monday(house, old, lines); assert.deepEqual([m.complete.from, m.complete.complete, m.newest.from, m.newest.complete], ['2027-01-18', true, '2027-02-22', false]); assert.ok(m.complete.otherBox > 0 && m.newest.hurt < m.complete.hurt && m.complete.usual < 20);
  let freight = 0; for (const p of house.parcels.values()) if (p.delivered! >= dayOf(m.complete.from) && p.delivered! <= dayOf(m.complete.to) && p.shipped! >= dayOf('2027-01-01') && ['compact', 'roomy'].includes(old.packs[p.size]!) && p.box && p.box !== old.packs[p.size]) freight += house.price(p, p.box, p.shipped!)! - house.price(p, p.box === 'roomy' ? 'compact' : 'roomy', p.shipped!)!; assert.ok(Math.abs(freight - m.complete.freight) < 0.01); assert.match(onMonday(house, old), /^January 18 to January 24, 2027\.\n/);
});

// ---- the whole page

test('the page: each size with its own box, the question about Slow River, what it rests on, and what is not in it', () => {
  const p = page(house, S); for (const [z, box] of Object.entries(RULE.packs)) assert.match(p, new RegExp(`\\n${z.toUpperCase()}: ${box}\\n`)); assert.match(p, /TO ASK BEFORE YOU SIGN\n {2}Slow River Tin, heron, roomy box: until the end of August 6\.1 of 100 arrived hurt, and since then 20\.7\./); for (const w of ['497 email, 264 phone, 258 chat', '329 DAMAGED', 'For 36 baths the parcel list does not say who packed them', 'Every sentence that customers wrote has been read before', 'one invoice a month', 'Approved by: ____']) assert.ok(p.includes(w), w);
  const s = { ...S, hurtCost: 130, windowDays: 14, fewestParcels: 10 }, dear = page(house, s); assert.match(dear, /One hurt bath costs \$130\. A report counts for 14 days/); assert.match(dear, /arrived in the last 14 days/); assert.match(dear, /more than 14 days before/); for (const [z, x] of Object.entries(decide(house, s).sizes)) assert.match(dear, new RegExp(`\\n${z.toUpperCase()}: ${x.pack}\\n`), 'the page and the rule name the same box, whatever the settings are');
});
test('a sentence that nobody has read stands on the page, with what we took it for', () => { const a = copy(); edit(a, 'complaints.csv', t => `${t.trimEnd()}\nT9001,3/8/2026,DD-139804,chat,Other,The rim looks like a mountain road.\nT9002,3/8/2026,DD-139804,chat,Other,Cracked bowl. Can you send another?\n`); const r = restsOn(open(a)).join('\n'); assert.match(r, /2 sentences that nobody has read before\. We took them like this: "The rim looks like a mountain road\." \(not hurt\), "Cracked bowl\. Can you send another\?" \(hurt\)\./); assert.match(r, /260 chat/); });
test('one box of one workshop becomes worse, and the other workshop does not: one question, and none by chance', () => assert.deepEqual(changes(house, S).map(c => [c.name, c.size, c.pack, c.since]), [['Slow River Tin', 'heron', 'roomy', '2026-09-01']]));
test('the commands, and a refusal is one line', () => {
  const run = (...w: string[]) => { const r = spawnSync(process.execPath, [join(root, 'src', 'page.ts'), ...w], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; }, data = join(world, 'data'), file = join(mkdtempSync(join(tmpdir(), 'baths-')), 'rule.json'), bill = join(data, 'invoices', 'dropwell-2027-02.csv'); writeFileSync(file, JSON.stringify(RULE)); assert.ok(rule(RULE, house));
  assert.equal(run('questions', data, file, bill).out, `${asked(house, RULE, 'dropwell-2027-02.csv', readFileSync(bill, 'utf8'))}\n`); assert.equal(run('card', data, file).out, `${onMonday(house, RULE)}\n`); for (const w of [['sing'], ['page', data], ['questions', data, file], ['page', '/nowhere', '/nowhere']]) { const r = run(...w); assert.deepEqual([r.code, r.out], [2, '']); assert.match(r.err, /^[^\n]+\n$/); }
});

// ---- the screen

test('the screen has the numbers of the program, and at every price it names the box that the rule would name', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(DATA)), JSON.parse(JSON.stringify(screenData()))); assert.doesNotMatch(JSON.stringify(DATA), /DD-/); const said = new Map([20, 44, 200].map(cost => [cost, decide(house, { ...S, hurtCost: cost })]));
  for (const l of DATA.sizes) for (let cost = 20; cost <= 200; cost += 4) { const v = dot(l, 4, cost)!, real = said.get(cost)?.sizes[l.size]; if (real) { assert.equal(v.pack, real.pack, `${l.size} at ${cost}`); assert.ok(Math.abs(v.low! - real.roomyWorth.low!) < 0.03 && Math.abs(v.high! - real.roomyWorth.high!) < 0.03 && Math.abs(v.value - real.roomyWorth.value!) < 0.03); } for (const t of because(l, cost, S)) assert.ok(!/NaN|undefined|null|Infinity/.test(t), t); for (let step = 0; step < 4; step++) assert.ok(Number.isFinite(dot(l, step, cost)!.value)); }
  const step = (z: string, i: number): string => dot(DATA.sizes.find(l => l.size === z)!, i, 78)!.pack; assert.deepEqual(['robin', 'crow'].map(z => [step(z, 0), step(z, 4)]), [['roomy', 'compact'], ['compact', 'roomy']], 'whoever counts everything gets these two wrong');
});
