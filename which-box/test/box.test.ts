// The range, the sentences, the boxes, and the people who read it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { DATA } from '../demo/data.ts';
import { because, shown } from '../demo/demo.ts';
import { screenData } from '../demo/make-data.ts';
import { open } from '../src/box.ts';
import { anyDay, dayOf, rows } from '../src/csv.ts';
import { questions, sizeLine } from '../src/pages.ts';
import { boxOf, hurt, invoice, number } from '../src/parcels.ts';
import { check, decide, monday, rule } from '../src/rule.ts';
import { empty, plain, verdict } from '../src/words.ts';
import type { Check, Decision, Rule, Scorecard, Settings } from '../world/types.ts';
import { dice } from './worlds.ts';

const root = join(import.meta.dirname, '..'), world = join(root, 'world'), example = join(world, 'example'), json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const run = (...words: string[]) => { const r = spawnSync(process.execPath, [join(root, 'src', 'box.ts'), ...words], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; }, copy = (from = join(example, 'data')): string => { const to = join(mkdtempSync(join(tmpdir(), 'baths-')), 'data'); cpSync(from, to, { recursive: true }); return to; };
const edit = (dir: string, file: string, change: (text: string) => string): void => { const f = join(dir, file); writeFileSync(f, change(readFileSync(f, 'utf8'))); }, SETTINGS = json<Settings>(join(world, 'settings.json')), house = open(join(world, 'data')), sorted = (x: unknown): unknown => (Array.isArray(x) ? x.map(sorted).sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1)) : typeof x === 'object' && x !== null ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => [k, sorted(v)])) : x);

test('the example: every number that can be exact is exact', () => {
  assert.deepEqual(sorted(JSON.parse(run('check', join(example, 'data'), join(example, 'rule.json'), join(example, 'data', 'invoices', 'dropwell-2027-01.csv')).out)), sorted(json<Check>(join(example, 'check.json')))); assert.deepEqual(sorted(JSON.parse(run('scorecard', join(example, 'data'), join(example, 'rule.json'), '2027-W02').out)), sorted(json<Scorecard>(join(example, 'scorecard.json'))));
  const d = JSON.parse(run('decide', join(example, 'data'), join(example, 'settings.json')).out) as Decision, want = json<Decision>(join(example, 'decide.json')); for (const [size, w] of Object.entries(want.sizes)) { const g = d.sizes[size]!; assert.equal(g.pack, w.pack); assert.deepEqual(g.parcels, w.parcels); for (const p of ['compact', 'roomy'] as const) if (w.hurtPer100[p] !== null) assert.ok(Math.abs(g.hurtPer100[p]! - w.hurtPer100[p]!) < 1, `${size}, ${p}: ${g.hurtPer100[p]}`); if (w.roomyWorth.value !== null) assert.ok(Math.abs(g.roomyWorth.value! - w.roomyWorth.value) < 1 && g.roomyWorth.low! < w.roomyWorth.value && g.roomyWorth.high! > w.roomyWorth.value - 1, JSON.stringify(g.roomyWorth)); }
});

// ---- the range

test('the same answer in whatever order the lines come, and also if they are there twice', () => {
  const a = copy(join(world, 'data')), r = dice(3), mix = (text: string): string => { const [head, ...lines] = text.replace(/\r/g, '').trimEnd().split('\n'); return [head, ...lines.map(l => [r(), l] as const).sort((x, y) => x[0] - y[0]).map(([, l]) => l), ...lines.slice(0, 50)].join('\n'); };
  // Only files in which no field has a line break can be mixed line by line.
  for (const f of ['parcels.csv', 'boxes.csv', 'prices.csv', ...readdirSync(join(a, 'invoices')).map(n => `invoices/${n}`)]) edit(a, f, mix); assert.deepEqual(decide(open(a), SETTINGS), decide(house, SETTINGS));
});
test('the settings are settings', () => {
  assert.deepEqual(Object.values(decide(house, { ...SETTINGS, hurtCost: 0 }).sizes).map(s => s.pack).filter(p => p === 'roomy'), [], 'if a hurt bath costs nothing, nobody pays for the roomy box'); assert.equal(decide(house, { ...SETTINGS, hurtCost: 5 }).sizes['magpie']!.pack, 'compact');
  const w = (s: number) => { const v = decide(house, { ...SETTINGS, sureness: s }).sizes['starling']!.roomyWorth; return v.high! - v.low!; }; assert.ok(w(0.5) < w(0.9) && w(0.9) < w(0.99)); assert.equal(decide(house, { ...SETTINGS, fewestParcels: 5000 }).sizes['wren']!.pack, 'undecided'); assert.ok(decide(house, { ...SETTINGS, windowDays: 200 }).sizes['wren']!.parcels.compact < 400, 'who waits 200 days has fewer ripe parcels');
});

// ---- the sentences, the numbers, the boxes

test('every sentence of the year has been read, and the easy mistakes are not made', () => {
  assert.equal(house.unread.size, 0); for (const [s, is] of [['My back is broken from carrying it up the hill. Nice bath.', false], ['The driver came at the CRACK of dawn and woke the dog.', false], ['Hello,\n\nNo cracks, no chips, just birds.', false], ['A squirrel knocked it over and chipped the rim.', false], ['The box was a bit crushed, but the bath is fine.', false], ['The box was crushed and so was the bath.', true], ['"It came nine days late, and then the rim is bent too." That is what my husband says.', true], ['ARIVED CRAKED. NOT HAPY.', true], ['Arrived cracked, but they sent a new one in two days. Five stars for that.', true], ['I was afraid it would arrive broken. It did not.', false]] as const) assert.equal(verdict(s).hurt, is, s);
  assert.equal(plain('Hi, Wrong color. My number is 139861.'), 'wrong color.'); for (const e of ['', ' - ', 'N/A']) assert.ok(empty(e));
});
test('a sentence that nobody has read yet is judged, and counted as unread', () => { for (const [s, is] of [['There was a crack in the foot when I got it.', true], ['My dog broke it.', false], ['Is it normal that enamel chips?', false], ['Not a single dent!', false], ['The parcel was dented, the bath is perfect.', false], ['It is bent.', true]] as const) { const v = verdict(s); assert.equal(v.read, false, s); assert.equal(v.hurt, is, s); } });
test('the number of a parcel is the last six digits, whatever stands in front', () => { for (const [t, is] of [['DD-139804', '139804'], ['dd139659', '139659'], ['DD/149636', '149636'], ['2026-139580', '139580'], ['no. 7 / 139580 ', '139580'], ['13958', null], ['', null]] as const) assert.equal(number(t), is, t); });
test('a box is a box from every side, in three units, at most an inch off', () => {
  const two = { compact: [7, 17.5, 17.5], roomy: [11, 22, 22] }, bill = (row: string) => invoice('x.csv', `line,ref,zone,side_a,side_b,side_c,unit,kg,amount_usd\n1,DD-139804,Z1,${row},8,9`)[0]!; assert.equal(boxOf(bill('44,18,45,cm').sides, two), 'compact'); assert.equal(boxOf(bill('560,279,559,mm').sides, two), 'roomy'); assert.equal(boxOf([8, 18.5, 18.5], two), 'compact', 'one inch is still in'); assert.equal(boxOf([8.1, 18.5, 18.5], two), null); assert.equal(bill('34.5,34.5,,in').sides, null); assert.equal(bill('0,0,0,in').sides, null); assert.equal(bill('40,40,40,ells').sides, null);
  const d = (dims: string) => invoice('y.csv', `Item,Invoice Date,Reference,Zone,Dimensions,Billed Lb,Amount\nA,7/1/2026,DD-139804,3,${dims},1,2`)[0]!.sides; assert.deepEqual(d('17X7X18 in'), [7, 17, 18]); for (const bad of ['see label', '13x26', '0x0x0', '']) assert.equal(d(bad), null, bad);
});
test('a parcel that is in the list three times is one parcel, and the delivery is not forgotten', () => {
  const a = copy(), before = open(a).parcels.get('100063')!; edit(a, 'parcels.csv', t => { const line = t.split('\n').find(l => l.includes('100063'))!.split(','); return `${t.trimEnd()}\n${[line[0], line[1], '', 'on the way', '', ...line.slice(5, 9), ''].join(',')}\n`; }); assert.deepEqual(open(a).parcels.get('100063'), before);
});
test('the thirtieth day counts, and the thirty-first does not, and nobody can complain before the delivery', () => { const p = { ...house.parcels.values().next().value!, delivered: 100 }; for (const [day, is] of [[99, false], [100, true], [130, true], [131, false]] as const) assert.equal(hurt({ ...p, reports: [day] }, 30), is, String(day)); });
test('days as three programs write them', () => { assert.equal(anyDay('3/8/2026'), dayOf('2026-03-08')); assert.equal(anyDay('Mar 4, 2026'), dayOf('2026-03-04')); assert.equal(anyDay('2/30/2026'), null); assert.equal(anyDay('soon'), null); assert.deepEqual(rows('\uFEFFa, b\r\n"x, ""y""\nz" , 2\r\n\r\n', 'f', ['a', 'b']), [{ a: 'x, "y"\nz', b: '2' }]); });

// ---- the rule, the questions, the week

const RULE: Rule = { from: '2027-02-01', approvedBy: 'Marguerite Oduya', approvedOn: '2027-01-29', settings: SETTINGS, packs: Object.fromEntries(house.sizes.map(s => [s, 'roomy'])) };
test('a rule needs a name that was allowed to sign on that day', () => { assert.ok(rule(RULE, house)); const no = (x: object, why: RegExp) => assert.throws(() => rule({ ...RULE, ...x }, house), why); no({ approvedBy: 'Barnaby Dunkworth' }, /not allowed/); no({ approvedBy: 'marguerite oduya' }, /not allowed/); no({ approvedBy: 'Marguerite Oduya', approvedOn: '2026-08-31', from: '2026-09-01' }, /not allowed/); assert.ok(rule({ ...RULE, approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-08-31' }, house), 'his last day'); no({ from: '2027-01-28' }, /before it was approved/); no({ packs: { ...RULE.packs, ostrich: 'roomy' } }, /do not have/); no({ packs: { wren: 'roomy' } }, /says nothing/); no({ settings: { ...SETTINGS, mood: 1 } }, /no setting/); });
test('weeks: 2027 has 52, and a week that is not over has no card', () => { assert.equal(monday('2027-W03', house.takenOn), dayOf('2027-01-18')); assert.equal(monday('2026-W53', house.takenOn), dayOf('2026-12-28')); for (const w of ['2027-W53', '2027-W00', '2027-3', '2027-W10', '27-W03', '']) assert.throws(() => monday(w, house.takenOn), /week/, w); assert.throws(() => monday('2027-W09', house.takenOn), /not over/, 'its Monday is the day of the export'); assert.throws(() => monday('2027-W53', house.takenOn + 900), /there is no week/); });
test('to decide from now on, the prices of today', () => { const a = copy(), s = { ...SETTINGS, fewestParcels: 10 }, before = decide(open(a), s).sizes['heron']!.roomyWorth.value!; edit(a, 'prices.csv', t => { const lines = t.trimEnd().split('\n'); return [...lines, ...lines.filter(l => /heron,roomy/i.test(l)).map(l => { const c = l.split(','); return [...c.slice(0, 4), (Number(c[4]) + 10).toFixed(2), '2027-02-27'].join(','); })].join('\n'); }); assert.ok(decide(open(a), s).sizes['heron']!.roomyWorth.value! < before - 8, 'nobody has shipped at these prices yet, and they decide'); });
test('questions and not accusations: grouped, with what the slip says, and nobody is asked if another invoice shows the other box', () => {
  const bill = join(world, 'data', 'invoices', 'dropwell-2027-02.csv'), packs = { ...RULE.packs, robin: 'compact' as const }, c = check(house, { ...RULE, packs }, invoice('b', readFileSync(bill, 'utf8'))), sizes = new Map(house.sizes.map(s => [s, sizeLine(house, s, SETTINGS)])), q = questions(house, c, sizes, 78); assert.equal(q.ask.reduce((n, a) => n + a.parcels.length, 0) + q.doubtful, c.wrong.length); assert.ok(q.ask.length < 15 && c.wrong.length > 60); const crow = q.ask.find(a => a.size === 'crow' && a.supplier === 'Slow River Tin')!; assert.ok(crow.slipSaysRule > crow.parcels.length / 2, 'they meant to do it right'); assert.ok(crow.dollars < 0 && crow.hurtDollars! > 0, 'saved freight, and paid for it in baths');
  const twin = c.wrong[0]!, p = house.parcels.get(twin.parcel.slice(3))!, was = p.box; p.box = null; assert.equal(questions(house, c, sizes, 78).doubtful, q.doubtful + 1); p.box = was;
});
test('the habit that nobody approved is on the page, with its day', () => { const l = sizeLine(house, 'heron', SETTINGS); assert.equal(l.now.since, '2027-01-26'); assert.ok(l.now.before.roomy > 600 && l.now.before.compact < 20); assert.equal(sizeLine(house, 'wren', SETTINGS).now.since, null); });

// ---- what is refused, and what is not

test('refused: exit code 2, nothing on stdout, one line that says why', () => {
  const d = join(world, 'data'), s = join(world, 'settings.json'), broken = copy(), r = join(example, 'rule.json'); edit(broken, 'reviews.csv', t => t.replace('Review', 'Text')); const tmp = mkdtempSync(join(tmpdir(), 'baths-')), file = (name: string, text: string): string => { writeFileSync(join(tmp, name), text); return join(tmp, name); };
  for (const w of [[], ['guess'], ['decide', d], ['decide', d, s, 'x'], ['decide', '/nowhere', s], ['decide', d, '/nowhere'], ['decide', broken, s], ['decide', d, file('a.json', '{')], ['decide', d, file('b.json', '{"hurtCost":78}')], ['decide', d, file('c.json', JSON.stringify({ ...SETTINGS, sureness: 1 }))], ['decide', d, file('d.json', JSON.stringify({ ...SETTINGS, windowDays: 2.5 }))], ['check', join(example, 'data'), r, file('e.csv', 'a,b\n1,2')], ['check', join(example, 'data'), r, '/nowhere'], ['scorecard', join(example, 'data'), r, '2027-W53']]) { const x = run(...w); assert.equal(x.code, 2, w.join(' ')); assert.equal(x.out, ''); assert.match(x.err, /^[^\n]+\n$/); }
});
test('tolerated: one bad line never stops the program', () => { const a = copy(), before = decide(open(a), { ...SETTINGS, fewestParcels: 10 }); edit(a, 'parcels.csv', t => `${t.trimEnd()}\n\nDD-999999,2027-13-45,,delivered,Nobody,,9,Ostrich,,\nnonsense\n`); edit(a, 'complaints.csv', t => `${t.trimEnd()}\nT1,someday,DD-000001,chat,Damage,Broken on arrival.\n,,,,,\n`); edit(a, 'prices.csv', t => `${t.trimEnd()}\nDropwell,heron,roomy,1,,2026-01-01\n`); assert.deepEqual(decide(open(a), { ...SETTINGS, fewestParcels: 10 }), before); writeFileSync(join(a, 'empty.csv'), 'line,ref,zone,side_a,side_b,side_c,unit,kg,amount_usd\n'); assert.equal(JSON.parse(run('check', a, join(example, 'rule.json'), join(a, 'empty.csv')).out).lines, 0); });

test('a hole in the export is not a good month', () => {
  const a = copy(join(world, 'data')); for (const f of ['complaints.csv', 'returns.csv', 'reviews.csv']) edit(a, f, t => `${t.split('\n')[0]}\n`); const none = open(a); assert.ok(none.quiet.length >= 30); for (const s of Object.values(decide(none, SETTINGS).sizes)) { assert.equal(s.pack, 'undecided', 'nobody has written at all, and that says nothing about the boxes'); assert.match(s.why!, /no complaints at all/); }
  const b = copy(join(world, 'data')); edit(b, 'complaints.csv', t => t.split('\n').filter(l => !/^T\d+,[67]\//.test(l)).join('\n')); const some = open(b); assert.deepEqual(some.quiet, [{ list: 'complaints', month: '2026-06' }, { list: 'complaints', month: '2026-07' }]); const d = decide(some, SETTINGS); assert.ok(d.sizes['robin']!.parcels.compact < 800); assert.equal(d.sizes['robin']!.pack, 'compact'); assert.deepEqual(house.quiet, []);
});
test('who never writes: the line says if it would stand', () => { assert.deepEqual(house.sizes.map(s => sizeLine(house, s, SETTINGS).stands), [true, false, null, true, true, null, null]); });

// ---- the screen

test('the screen shows what the program says, and its words fit its numbers', () => {
  assert.deepEqual(JSON.parse(JSON.stringify(DATA)), JSON.parse(JSON.stringify(screenData()))); const said = new Map([20, 110, 200].map(cost => [cost, decide(house, { ...SETTINGS, hurtCost: cost })]));
  for (const s of DATA.sizes) { assert.equal(shown(s, 4, 78).pack, s.pack); for (let cost = 20; cost <= 200; cost += 5) { const v = shown(s, 4, cost), real = said.get(cost)?.sizes[s.size]; if (real) { assert.equal(v.pack, real.pack, `${s.size} at ${cost}`); assert.ok(Math.abs(v.low! - real.roomyWorth.low!) < 0.03); } for (const t of because(s, cost)) assert.ok(!/NaN|undefined|null|Infinity/.test(t), t); } }
});
