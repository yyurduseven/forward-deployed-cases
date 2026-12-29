import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { type Department, readCsv, ways } from '../three-answers.ts';
import { differences, type Example } from '../try-example.ts';
import type { Export } from '../types.ts';

const world = join(import.meta.dirname, '..'), read = (...path: string[]): string => readFileSync(join(world, ...path), 'utf8');
const examples = JSON.parse(read('example', 'answers.json')) as Example[];
const open = (folder: string) => {
  const table = (name: string) => readCsv(join(world, folder, `${name}.csv`));
  return { orders: table('orders'), lines: table('order_lines'), payments: table('payments'), refunds: table('refunds'), returns: table('returns'), customers: table('customers'), products: table('products'), costs: table('product_costs'), staff: table('staff'), parcels: read(folder, 'shipments.jsonl').split('\n').filter(Boolean).map(l => JSON.parse(l) as Record<string, string | null>), about: JSON.parse(read(folder, 'export.json')) as Export };
};

for (const folder of ['data', 'example/data']) {
  const t = open(folder), ids = new Set(t.orders.map(o => o['order_id'])), skus = new Set(t.products.map(p => p['sku'])), taken = Date.parse(t.about.takenAt);

  test(`${folder}: every row belongs to something`, () => {
    for (const [name, rows] of Object.entries({ lines: t.lines, payments: t.payments, refunds: t.refunds, returns: t.returns })) for (const r of rows) assert.ok(ids.has(r['order_id']!), `${name}: ${JSON.stringify(r)}`);
    for (const p of t.parcels) assert.ok(ids.has(p['order']!), JSON.stringify(p));
    for (const l of t.lines) assert.ok(skus.has(l['sku']!) && t.costs.some(c => c['sku'] === l['sku']), JSON.stringify(l));
    const lines = new Set(t.lines.map(l => `${l['order_id']} ${l['line_no']}`)), customers = new Set(t.customers.map(c => c['customer_id'])), staff = new Set(t.staff.map(s => s['staff_id']));
    for (const r of [...t.returns, ...t.refunds]) assert.ok(!r['line_no'] || lines.has(`${r['order_id']} ${r['line_no']}`), JSON.stringify(r));
    for (const c of t.customers) assert.ok(!c['same_as'] || customers.has(c['same_as']), JSON.stringify(c));
    for (const s of t.staff) assert.ok(s['kind'] === 'agent' ? staff.has(s['works_for']!) : !s['works_for'], JSON.stringify(s));
    for (const o of t.orders) assert.ok(!o['replaces'] || ids.has(o['replaces']), JSON.stringify(o));
  });

  test(`${folder}: days, moments and money look as the README says`, () => {
    const day = /^\d{4}-\d\d-\d\d$/, utc = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/, wall = /^(\d{4}-\d\d-\d\d \d\d:\d\d)?$/, money = /^\$?-?\d[\d,]*\.\d\d$/, far = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:00$/;
    for (const o of t.orders) assert.ok(utc.test(o['placed_at']!) && (!o['canceled_at'] || utc.test(o['canceled_at'])) && (!o['promised_on'] || day.test(o['promised_on'])) && ['online', 'barn'].includes(o['shop']!) && ['discount', 'shipping', 'tax', 'total'].every(k => money.test(o[k]!)), JSON.stringify(o));
    for (const l of t.lines) assert.ok(money.test(l['unit_price']!) && money.test(l['discount']!) && /^\d+$/.test(l['quantity']!), JSON.stringify(l));
    for (const r of t.returns) assert.ok(wall.test(r['asked_at']!) && wall.test(r['received_at']!) && utc.test(r['written_at']!), JSON.stringify(r));
    for (const r of t.refunds) assert.ok(['paid', 'failed', 'pending'].includes(r['state']!) && (r['state'] === 'pending') === !r['at'], JSON.stringify(r));
    for (const p of t.parcels) assert.ok(far.test(p['shipped']!) && (p['delivered'] === null || far.test(p['delivered']!)) && ['ok', 'void'].includes(p['state']!), JSON.stringify(p));
    for (const r of [...t.orders, ...t.payments]) assert.ok(Date.parse((r['placed_at'] ?? r['at'])!) <= taken, JSON.stringify(r));
  });

  test(`${folder}: two rows with the same id were not written at the same moment`, () => {
    for (const [id, rows] of [['order_id', t.orders], ['payment_id', t.payments], ['refund_id', t.refunds], ['return_id', t.returns], ['parcel', t.parcels]] as const) assert.equal(new Set(rows.map(r => `${r[id]} ${r['written_at']}`)).size, rows.length, id);
  });

  test(`${folder}: the owners are there today, once, in their roles`, () => {
    for (const [name, role] of [['Wren Abernathy', 'sales'], ['Phoebe Larkin', 'care'], ['Jay Holloway', 'warehouse'], ['Martin Crake', 'finance']]) assert.equal(t.staff.filter(s => s['name'] === name && s['role'] === role && s['kind'] === 'person' && !s['to']).length, 1, name);
  });
}

test('the reports say what their way of counting gives for November', () => {
  for (const d of ['sales', 'warehouse', 'finance'] as Department[]) {
    const way = ways[d](join(world, 'data'), '2026-11-01', '2026-11-30'), text = read('reports', `${d}.md`);
    assert.ok(text.includes(`| Orders | ${way.orders} |`) && text.includes(`| Orders that came back | ${way.back} |`), d);
    if (way.money) assert.ok(text.includes(way.money.toLocaleString('en-US', { minimumFractionDigits: 2 })), d);
  }
  assert.equal(new Set((['sales', 'warehouse', 'finance'] as const).map(d => ways[d](join(world, 'data'), '2026-11-01', '2026-11-30').back)).size, 3, 'three answers');
});

test('the example does not contradict itself', () => {
  assert.ok(examples.length > 10);
  for (const { shows, answer } of examples) {
    if ('no' in answer || !answer.parts) continue;
    const sum = answer.parts.reduce((n, p) => n + Math.round((p.value ?? 0) * 100), 0);
    if (answer.addsUp) assert.equal(sum, Math.round(answer.value * 100), shows);
    assert.deepEqual(answer.parts.map(p => p.part), answer.parts.map(p => p.part).sort(), shows);
  }
});

test('try-example finds what is different and leaves what is right alone', () => {
  const { answer } = examples[0]!;
  assert.deepEqual(differences(answer, { ...answer, words: 'whatever' }), []);
  assert.equal(differences(answer, { ...answer, value: 4 }).length, 1);
  assert.equal(differences(answer, null).length, 1);
});

test('three-answers.ts keeps to the shape: one line, an exit code, and the same through both doors', () => {
  const state = mkdtempSync(join(tmpdir(), 'gable-test-')), env = { ...process.env, GABLE_DATA: join(world, 'data'), GABLE_STATE: state }, program = join(world, 'three-answers.ts');
  const who = { kind: 'person', name: 'Jay Holloway', role: 'warehouse' }, question = { measure: 'orders', period: { month: '2026-11' } };
  const asked = spawnSync(process.execPath, [program, 'ask', JSON.stringify({ ...question, who })], { encoding: 'utf8', env }), told = spawnSync(process.execPath, [program, 'tool'], { encoding: 'utf8', env, input: `${JSON.stringify({ id: 1, do: 'hello', who })}\n${JSON.stringify({ id: 2, do: 'ask', question })}\n` });
  assert.equal(asked.status, 0);
  assert.equal(asked.stdout.trim().split('\n').length, 1);
  assert.equal(told.stdout.trim().split('\n')[1], `{"id":2,"answer":${asked.stdout.trim()}}`);
  assert.equal(spawnSync(process.execPath, [program, 'ask', 'what?'], { encoding: 'utf8', env }).status, 1);
  rmSync(state, { recursive: true });
});

test('links lead somewhere', () => {
  for (const file of readdirSync(world, { recursive: true, encoding: 'utf8' }).filter(f => f.endsWith('.md'))) for (const [, to] of read(file).matchAll(/\]\((?!https?:|#)([^)#]+)(?:#[^)]*)?\)/g)) assert.ok(existsSync(join(world, dirname(file), to!)), `${file}: ${to}`);
});

test('readCsv reads quotes, commas and new lines', () => {
  const notes = open('data').orders.map(o => o['note']!);
  assert.ok(notes.some(n => n.includes('\n')) && notes.some(n => n.includes('"')) && notes.some(n => n.includes(',')));
});
