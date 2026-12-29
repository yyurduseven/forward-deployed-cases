// Packs the facts of the made-up company as small as possible, so that the screen can ask the real program and not a list of answers: node demo/make-data.ts
// No names of customers, no addresses, no notes. The screen never sees them.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { facts } from '../src/facts.ts';
import type { Facts } from '../src/facts.ts';
import { between, tables } from '../src/tables.ts';

export const KINDS = ['canceled', 'exchange', 'staff', 'test', 'unpaid'] as const, START = '2024-12-01';
export function pack(f: Facts) {
  const t = f.tables, skus = [...t.products.keys()].sort(), people = [...new Set(f.orders.flatMap(o => o.person ?? []))].sort(), at = (day: string | null): number => (day ? between(START, day) : -1), index = new Map(f.orders.map((o, i) => [o.id, i]));
  return {
    today: t.today, asOf: t.asOf, recordsFrom: t.recordsFrom, missing: t.missing, products: skus.map(s => [s, t.products.get(s)!.type]), staff: t.staff.map(s => [s.id, s.kind, s.name, s.role, s.from, s.to, s.worksFor]), old: people.flatMap((p, i) => (f.old.has(p) ? [i] : [])),
    orders: f.orders.map(o => [o.shop === 'barn' ? 1 : 0, at(o.day), KINDS.reduce((n, k, i) => n + (o.kinds.has(k) ? 2 ** i : 0), 0), o.person ? people.indexOf(o.person) : -1, o.discount, at(o.promised), at(o.back), o.parcels.flatMap(p => [at(p.shipped), at(p.delivered)]), o.items.flatMap(i => [skus.indexOf(i.sku), i.quantity, i.goods, i.pieces, i.cost])]),
    refunds: t.refunds.map(r => { const i = index.get(r.order); return i === undefined ? null : [i, r.line === '' ? -1 : f.orders[i]!.items.findIndex(x => x.no === r.line), r.goods, r.all, at(r.day)]; }).filter(r => r !== null),
  };
}
if (import.meta.main) {
  const data = join(import.meta.dirname, '..', 'world', 'data'), text = JSON.stringify(pack(facts(tables(n => readFileSync(join(data, n), 'utf8')))));
  writeFileSync(join(import.meta.dirname, 'data.ts'), `// Made by make-data.ts from the tables. A test makes it again and compares.\nexport const DATA = JSON.parse(${JSON.stringify(text)});\n`); console.log(`demo/data.ts, ${Math.round(text.length / 1024)} KB`);
}
