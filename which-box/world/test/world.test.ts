import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import type { Check, Decision, Numbers, Rule, Scorecard, Settings } from '../types.ts';

const world = join(import.meta.dirname, '..'), example = join(world, 'example');
const json = <T>(...path: string[]): T => JSON.parse(readFileSync(join(...path), 'utf8')) as T;
const plain = (...args: string[]) => spawnSync(process.execPath, [join(world, 'plain-average.ts'), ...args], { encoding: 'utf8', maxBuffer: 1e8 });
const answer = <T>(...args: string[]): T => { const r = plain(...args); assert.equal(r.status, 0, r.stderr); return JSON.parse(r.stdout) as T; };
/** Rows of a file without line breaks in its fields. */
const table = (...path: string[]): Record<string, string>[] => { const [head = '', ...rows] = readFileSync(join(...path), 'utf8').replace(/^\uFEFF/, '').trimEnd().split(/\r?\n/); return rows.map(r => Object.fromEntries(head.split(',').map((h, i) => [h, r.split(',')[i] ?? '']))); };
const head = (...path: string[]): string => readFileSync(join(...path), 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)[0]!;

const COLUMNS = {
  'parcels.csv': 'parcel,shipped,delivered,status,supplier,carrier,zone,size,color,slip_pack', 'complaints.csv': 'Ticket,Opened,Order No,Channel,Topic,Message', 'returns.csv': 'return_id,parcel,registered,reason,words',
  'reviews.csv': 'Posted,Stars,Parcel,Name,Review', 'boxes.csv': 'size,across_in,pack,length_in,width_in,height_in', 'prices.csv': 'carrier,size,pack,zone,dollars,valid_from', 'people.csv': 'name,job,may_approve,since,until', 'habit.csv': 'supplier,size,packs_today,who_says_so',
};
const DROPWELL = 'Item,Invoice Date,Reference,Zone,Dimensions,Billed Lb,Amount', PERHAPS = 'line,ref,zone,side_a,side_b,side_c,unit,kg,amount_usd';

for (const [name, dir] of [['open', join(world, 'data')], ['example', join(example, 'data')]] as const) {
  test(`${name} data: every file is there, with the columns of the README`, () => {
    for (const [file, columns] of Object.entries(COLUMNS)) assert.equal(head(dir, file), columns, file);
    for (const f of readdirSync(join(dir, 'invoices'))) assert.equal(head(dir, 'invoices', f), /^dropwell-20\d\d-\d\d\.csv$/.test(f) ? DROPWELL : /^perhaps-20\d\d-\d\d\.csv$/.test(f) ? PERHAPS : '', f);
    assert.match(json<{ takenOn: string }>(dir, 'export.json').takenOn, /^\d{4}-\d\d-\d\d$/);
  });

  test(`${name} data: two boxes for each size, and a price for each box, carrier and zone from the first day on`, () => {
    const boxes = table(dir, 'boxes.csv'), prices = table(dir, 'prices.csv'), sizes = new Set(boxes.map(b => b['size']!));
    for (const size of sizes) for (const pack of ['compact', 'roomy']) {
      assert.equal(boxes.filter(b => b['size'] === size && b['pack'] === pack).length, 1, `${size} ${pack}`);
      for (const carrier of ['Dropwell', 'Perhaps']) for (const zone of ['1', '2', '3']) assert.ok(prices.some(p => p['carrier'] === carrier && p['size'] === size && p['pack'] === pack && p['zone'] === zone && Number(p['dollars']) > 0 && p['valid_from']! < '2026-03-01'), `${carrier} ${size} ${pack} ${zone}`);
    }
  });

  test(`${name} data: every parcel has a number, a day, a carrier and a zone`, () => {
    for (const p of table(dir, 'parcels.csv')) assert.ok(/^DD-\d{6}$/.test(p['parcel']!) && /^\d{4}-\d\d-\d\d$/.test(p['shipped']!) && /^(\d{4}-\d\d-\d\d)?$/.test(p['delivered']!) && /^(dropwell|perhaps)/i.test(p['carrier']!) && /^[123]$/.test(p['zone']!), JSON.stringify(p));
  });
}

test('the open data are a year with a few thousand parcels, seven sizes and two dozen invoices', () => {
  const dir = join(world, 'data'), parcels = new Set(table(dir, 'parcels.csv').map(p => p['parcel']));
  assert.ok(parcels.size > 7000 && parcels.size < 9000, String(parcels.size));
  assert.equal(new Set(table(dir, 'boxes.csv').map(b => b['size'])).size, 7);
  assert.equal(readdirSync(join(dir, 'invoices')).length, 24);
});

const NUMBERS: (keyof Numbers)[] = ['parcels', 'compact', 'roomy', 'unknown', 'judged', 'asTheRule', 'hurt'];
const isDecision = (d: Decision, sizes: string[]): void => {
  assert.deepEqual(Object.keys(d.sizes).sort(), [...sizes].sort());
  for (const [size, s] of Object.entries(d.sizes)) {
    assert.ok(['compact', 'roomy', 'undecided'].includes(s.pack), size);
    assert.ok(Number.isInteger(s.parcels.compact) && Number.isInteger(s.parcels.roomy), size);
    const { value, low, high } = s.roomyWorth;
    if (value === null || low === null || high === null) assert.equal(s.pack, 'undecided', size); else assert.ok(low <= value && value <= high, size);
  }
};
const isCard = (c: Scorecard): void => { for (const k of NUMBERS) assert.equal(c[k], Object.values(c.sizes).reduce((a, s) => a + s[k], 0), k); assert.equal(c.parcels, c.compact + c.roomy + c.unknown); assert.ok(c.asTheRule <= c.judged); };

test('the answers of the example have the form of the contract, and their sums are right', () => {
  const settings = json<Settings>(example, 'settings.json'), decision = json<Decision>(example, 'decide.json'), check = json<Check>(example, 'check.json'), card = json<Scorecard>(example, 'scorecard.json');
  isDecision(decision, ['wren', 'heron']);
  for (const s of Object.values(decision.sizes)) if (Math.min(s.parcels.compact, s.parcels.roomy) < settings.fewestParcels) assert.equal(s.pack, 'undecided');
  assert.equal(check.lines, table(example, 'data', 'invoices', 'dropwell-2027-01.csv').length);
  assert.equal(check.judged + check.notJudged.length, check.lines); // no parcel is there twice in this one
  assert.equal(check.cost - check.saved, check.wrong.reduce((a, w) => a + w.dollars, 0));
  isCard(card);
  assert.equal(card.hurtDollars, card.hurt * settings.hurtCost);
});

test('the example, counted by hand', () => {
  const heron = json<Decision>(example, 'decide.json').sizes['heron']!, { hurtCost } = json<Settings>(example, 'settings.json');
  // eight of twelve compact ones arrived hurt, none of the roomy ones; the roomy box costs five dollars more since January
  assert.deepEqual([heron.parcels, heron.hurtPer100], [{ compact: 12, roomy: 12 }, { compact: 66.67, roomy: 0 }]);
  assert.equal(heron.roomyWorth.value, hurtCost * 8 / 12 - 5);
});

test('the rules of the example are complete and approved', () => {
  for (const [file, dir] of [['rule.json', join(example, 'data')], ['rule-open.json', join(world, 'data')]] as const) {
    const rule = json<Rule>(example, file);
    assert.deepEqual(Object.keys(rule.packs).sort(), [...new Set(table(dir, 'boxes.csv').map(b => b['size']!))].sort());
    assert.ok(rule.approvedOn <= rule.from && rule.approvedBy === 'Marguerite Oduya' && rule.approvedOn >= '2026-09-01');
  }
});

test('plain-average.ts speaks the language of the contract', () => {
  const data = join(world, 'data'), rule = join(example, 'rule-open.json');
  isDecision(answer<Decision>('decide', data, join(world, 'settings.json')), [...new Set(table(data, 'boxes.csv').map(b => b['size']!))]);
  const check = answer<Check>('check', data, rule, join(data, 'invoices', 'dropwell-2027-02.csv'));
  assert.ok(check.lines > 100 && check.judged + check.notJudged.length === check.lines);
  isCard(answer<Scorecard>('scorecard', data, rule, '2027-W03'));
});

test('plain-average.ts says 2 and prints nothing when it cannot go on', () => {
  for (const args of [[], ['frobnicate'], ['decide', join(world, 'nowhere'), join(world, 'settings.json')], ['decide', join(world, 'data'), join(world, 'nothing.json')]]) {
    const r = plain(...args);
    assert.deepEqual([r.status, r.stdout, r.stderr.trimEnd().split('\n').length], [2, '', 1], args.join(' '));
  }
});

test('every link in the documents leads somewhere', () => {
  for (const file of ['README.md', 'contract.md', 'rules.md']) for (const [, link] of readFileSync(join(world, file), 'utf8').matchAll(/\]\(([^)#]+)\)/g)) assert.ok(existsSync(join(world, link!)), `${file}: ${link}`);
});
