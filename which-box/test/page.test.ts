// The page, the rule, the questions, the card and the screen, from the exports of a whole year. The single sentences are in says.test.ts.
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
import { asked, onMonday, page, restsOn, signed } from '../src/page.ts';
import { monday, questions, sizeLine } from '../src/pages.ts';
import { invoice } from '../src/parcels.ts';
import type { Line, Pack } from '../src/parcels.ts';
import { check, decide, decideSize, onPurpose, rule, scorecard, wanted } from '../src/rule.ts';
import type { OurRule } from '../src/rule.ts';
import { because, holds, stands } from '../src/says.ts';
import type { Settings } from '../world/types.ts';

const root = join(import.meta.dirname, '..'), world = join(root, 'world'), S = json(join(world, 'settings.json')) as Settings, copy = (): string => { const to = join(mkdtempSync(join(tmpdir(), 'baths-')), 'data'); cpSync(join(world, 'data'), to, { recursive: true }); return to; }, edit = (dir: string, file: string, change: (text: string) => string): void => { const f = join(dir, file); writeFileSync(f, change(readFileSync(f, 'utf8'))); }, dayOf = (d: string): number => Date.parse(`${d}T00:00:00Z`) / 86_400_000;
const house = open(join(world, 'data')), lines = new Map(house.sizes.map(z => [z, sizeLine(house, z, S)])), IF = json(join(root, 'data', 'what-if.json')) as OurRule, bill = 'dropwell-2027-02.csv', text = readFileSync(join(world, 'data', 'invoices', bill), 'utf8');

test('the price at which a line turns is the one at which the rule changes, and not the middle', () => { let looked = 0; for (const l of lines.values()) { const t = holds(l, 78, S); if (!t) continue; for (const [price, side] of [[t.above, -0.5], [t.below, 0.5]] as const) if (price !== null) { looked++; const pack = (x: number): string => decideSize(house, l.size, { ...S, hurtCost: x }).pack; assert.equal(pack(price - side), pack(78), `${l.size} just before ${price}`); assert.equal(pack(price + side), 'undecided', `${l.size} just behind ${price}`); } } assert.equal(looked, 4); });
test('the silent ones: the worse of both workshops', () => { assert.deepEqual(house.sizes.map(z => stands(lines.get(z)!, 78, S)), [false, false, null, true, true, null, null]); for (const z of ['wren', 'robin', 'magpie', 'crow']) { const l = lines.get(z)!; assert.ok(l.silent!.compact.high > l.found!.apart.high && l.silent!.roomy.low < l.found!.apart.low, z); } });
test('the hurt ones, the last half year, and what each workshop has packed in twelve months', () => { const h = lines.get('heron')!, m = lines.get('magpie')!; assert.deepEqual([h.counts.compact, h.hurt.compact], [12, 2]); assert.ok(m.recent.compact > 50 && m.recent.compact < m.counts.compact / 2); assert.deepEqual(m.workshops.map(w => [w.name, w.year.compact]), [['Grumley Enamel', 515], ['Slow River Tin', 333]]); });

// ---- the signed page is a rule

test('the rule is made from the page, and not from a coin', () => {
  assert.deepEqual(signed(house, S, IF.from, IF.approvedBy, IF.approvedOn), IF); const p = page(house, S); for (const [z, box] of Object.entries(IF.packs)) assert.match(p, new RegExp(`\\n${z.toUpperCase()}: ${box}\\n`)); assert.equal(signed(house, S, IF.from, IF.approvedBy, IF.approvedOn, 10).oneIn, 10); for (const oneIn of [1, 0, 2.5, NaN, '10', null]) assert.throws(() => rule({ ...IF, oneIn }, house), /"oneIn"/, String(oneIn)); assert.throws(() => signed(house, S, IF.from, 'Barnaby Dunkworth', IF.approvedOn), /not allowed/); assert.doesNotMatch(readFileSync(join(root, 'package.json'), 'utf8'), /example\/rule/, 'the rules of the example were picked with a coin');
});
test('one bath in ten goes out in the other box on purpose: whoever obeys is not asked, and whoever does not is only counted', () => {
  const r: OurRule = { ...IF, oneIn: 10 }, all = invoice(bill, text), sides = (size: string, box: Pack): number[] => house.boxes.get(size)![box], obey = (rule_: OurRule): Line[] => all.map(l => { const p = l.id ? house.parcels.get(l.id) : undefined, box = p && wanted(rule_, p); return p && box && box !== 'undecided' && l.sides ? { ...l, sides: sides(p.size, box) } : l; }), was = new Map([...house.parcels].map(([id, p]) => [id, p.box])); for (const p of house.parcels.values()) p.box = null;
  const good = check(house, r, obey(r)); assert.equal(good.wrong.length, 0, 'to the letter'); const plain = check(house, r, obey(IF)), n = plain.wrong.length; assert.ok(n > 8 && plain.wrong.every(w => Number(w.parcel.slice(3)) % 10 === 0)); const q = questions(house, r, plain, lines); assert.deepEqual([q.ask.length, q.rest.trial], [0, n]); for (const [id, p] of house.parcels) p.box = was.get(id)!;
  assert.deepEqual([wanted(r, { id: '139800', size: 'magpie' }), wanted(r, { id: '139801', size: 'magpie' }), wanted(IF, { id: '139800', size: 'magpie' }), wanted(r, { id: '139800', size: 'heron' }), wanted(r, { id: '139800', size: 'ostrich' })], ['compact', 'roomy', 'roomy', 'undecided', undefined]); assert.equal(onPurpose(IF, { id: '139800' }), false); const week = (x: OurRule) => scorecard(house, x, '2027-W03'); assert.equal(week(r).judged, week(IF).judged); assert.notEqual(week(r).asTheRule, week(IF).asTheRule);
});

// ---- after an invoice, and on Monday

test('an invoice that does not lie with the others gets the same questions, and each workshop hears its own dollars', () => {
  const c = check(house, IF, invoice(bill, text)), here = questions(house, IF, c, lines), a = copy(); writeFileSync(join(a, 'invoices', bill), text.split('\n')[0]!); const out = open(a), there = questions(out, IF, check(out, IF, invoice(bill, text)), lines); assert.ok(here.ask.length >= 6); assert.deepEqual(there.ask.map(q => [q.supplier, q.size, q.parcels.length]), here.ask.map(q => [q.supplier, q.size, q.parcels.length])); assert.equal(there.rest.doubtful, 0);
  const crow = here.ask.find(q => q.size === 'crow' && q.supplier === 'Grumley Enamel')!, w = lines.get('crow')!.workshops.find(x => x.name === 'Grumley Enamel')!; assert.ok(Math.abs(crow.hurtDollars! - 78 * w.apart.value * crow.parcels.length) < 1e-6); assert.ok(crow.hurtDollars! < 78 * lines.get('crow')!.found!.apart.value * crow.parcels.length, 'Grumley hurts fewer, in either box'); assert.ok(crow.dollars < 0); const slow = here.ask.find(q => q.size === 'crow' && q.supplier === 'Slow River Tin')!; assert.ok(slow.slipSaysRule > slow.parcels.length / 2, 'they meant to do it right'); assert.ok(!here.ask.some(q => q.size === 'magpie' && q.rule === 'compact'), 'nobody is asked why she did what the page says');
  const wrong = c.wrong[0]!, p = house.parcels.get(wrong.parcel.slice(3))!, was = p.box; p.box = wrong.rule; assert.equal(questions(house, IF, c, lines).rest.doubtful, here.rest.doubtful + 1); p.box = null; p.mixed = true; assert.equal(questions(house, IF, c, lines).rest.doubtful, here.rest.doubtful + 1); p.box = was; p.mixed = false; assert.equal(questions(house, IF, { ...c, wrong: [{ ...wrong, supplier: null }] }, lines).rest.nobody, 1);
});
test('Monday: the week that is complete, and freight at the prices of the day on which the baths went out', () => {
  const old = { ...IF, from: '2027-01-01', approvedOn: '2027-01-01' }, m = monday(house, old, lines); assert.deepEqual([m.complete.from, m.complete.complete, m.newest.from, m.newest.complete], ['2027-01-18', true, '2027-02-22', false]); assert.ok(m.complete.otherBox > 0 && m.newest.hurt < m.complete.hurt && m.complete.usual < 20);
  let freight = 0; for (const p of house.parcels.values()) if (p.delivered! >= dayOf(m.complete.from) && p.delivered! <= dayOf(m.complete.to) && p.shipped! >= dayOf('2027-01-01') && ['compact', 'roomy'].includes(old.packs[p.size]!) && p.box && p.box !== old.packs[p.size]) freight += house.price(p, p.box, p.shipped!)! - house.price(p, p.box === 'roomy' ? 'compact' : 'roomy', p.shipped!)!; assert.ok(Math.abs(freight - m.complete.freight) < 0.01); assert.match(onMonday(house, old), /^January 18 to January 24, 2027\.\n/);
});

// ---- the whole page

test('the page: each workshop, what it rests on, and what is not in it', () => {
  const p = page(house, S); for (const w of ['Slow River Tin would pack 595 more baths a year in the roomy box, and 383 fewer. That is 212 more in all.', '497 email, 264 phone, 258 chat', '329 DAMAGED', 'For 36 baths the parcel list does not say who packed them', 'Every sentence that customers wrote has been read before', 'one invoice a month', 'Why somebody at the bench took one box', 'Approved by: ____']) assert.ok(p.includes(w), w);
  const s = { ...S, hurtCost: 130, windowDays: 14, fewestParcels: 10 }, dear = page(house, s); assert.match(dear, /One hurt bath costs \$130\. A report counts for 14 days/); assert.match(dear, /arrived in the last 14 days/); assert.match(dear, /more than 14 days before/); for (const [z, x] of Object.entries(decide(house, s).sizes)) assert.match(dear, new RegExp(`\\n${z.toUpperCase()}: ${x.pack}\\n`), 'the page and the rule name the same box, whatever the settings are');
});
test('a sentence that nobody has read stands on the page, with what we took it for', () => { const a = copy(); edit(a, 'complaints.csv', t => `${t.trimEnd()}\nT9001,3/8/2026,DD-139804,chat,Other,The rim looks like a mountain road.\nT9002,3/8/2026,DD-139804,chat,Other,Cracked bowl. Can you send another?\n`); const r = restsOn(open(a)).join('\n'); assert.match(r, /2 sentences that nobody has read before\. We took them like this: "The rim looks like a mountain road\." \(not hurt\), "Cracked bowl\. Can you send another\?" \(hurt\)\./); assert.match(r, /260 chat/); });
test('the commands, and a refusal is one line', () => {
  const run = (...w: string[]) => { const r = spawnSync(process.execPath, [join(root, 'src', 'page.ts'), ...w], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; }, data = join(world, 'data'), file = join(root, 'data', 'what-if.json'), set = join(world, 'settings.json'), at = join(data, 'invoices', bill);
  assert.deepEqual(JSON.parse(run('rule', data, set, IF.from, IF.approvedBy, IF.approvedOn).out), IF); assert.equal(run('questions', data, file, at).out, `${asked(house, IF, bill, text)}\n`); assert.equal(run('card', data, file).out, `${onMonday(house, IF)}\n`); for (const w of [['sing'], ['page', data], ['questions', data, file], ['page', '/nowhere', '/nowhere'], ['rule', data, set, IF.from, 'Agnes', IF.approvedOn]]) { const r = run(...w); assert.deepEqual([r.code, r.out], [2, '']); assert.match(r.err, /^[^\n]+\n$/); }
});

// ---- the screen

test('the screen has the numbers of the program, and at every price it names the box that the rule would name', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(DATA)), JSON.parse(JSON.stringify(screenData()))); assert.doesNotMatch(JSON.stringify(DATA), /DD-/); const said = new Map([20, 44, 200].map(cost => [cost, decide(house, { ...S, hurtCost: cost })]));
  for (const l of DATA.sizes) for (let cost = 20; cost <= 200; cost += 4) { const v = dot(l, 4, cost)!, real = said.get(cost)?.sizes[l.size]; if (real) { assert.equal(v.pack, real.pack, `${l.size} at ${cost}`); assert.ok(Math.abs(v.low! - real.roomyWorth.low!) < 0.03 && Math.abs(v.high! - real.roomyWorth.high!) < 0.03 && Math.abs(v.value - real.roomyWorth.value!) < 0.03); } const t = because(l, cost, S).join(' '); assert.ok(!/NaN|undefined|null|Infinity/.test(t), t); assert.ok(!(/hardly matters/.test(t) && /alone/.test(t)), `${l.size} at ${cost} contradicts itself`); for (let step = 0; step < 4; step++) assert.ok(Number.isFinite(dot(l, step, cost)!.value)); }
  const step = (z: string, i: number): string => dot(DATA.sizes.find(l => l.size === z)!, i, 78)!.pack; assert.deepEqual(['robin', 'crow'].map(z => [step(z, 0), step(z, 4)]), [['roomy', 'compact'], ['compact', 'roomy']], 'whoever counts everything gets these two wrong');
});
