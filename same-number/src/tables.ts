// How five programs write. Out come clean rows. Nothing here knows what anything means, and nothing here is ever printed.

export type Row = Record<string, string>;
export type Texts = (name: string) => string;

/** Commas and new lines inside of quotes belong to the field. `uneven`: what to do with a line that has more or fewer fields than there are headings. */
export function csv(text: string, uneven: () => void = () => {}): Row[] {
  const lines: string[][] = [[]]; let cell = '', quoted = false; const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true; else if (c === ',') { lines.at(-1)!.push(cell); cell = ''; } else if (c === '\n') { lines.at(-1)!.push(cell); cell = ''; lines.push([]); } else if (c !== '\r') cell += c;
  }
  lines.at(-1)!.push(cell); const head = lines[0]!.map(h => h.trim()); if (quoted) uneven(); return lines.slice(1).filter(l => l.length > 1 || l[0] !== '').map(l => { if (l.length !== head.length) uneven(); return Object.fromEntries(head.map((h, i) => [h, l[i] ?? ''])); });
}
/** `$1,344.08` or `9.95`, in whole cents. Whatever is not a number is not zero either: then it is null. */
export const cents = (text: string): number | null => { const t = text.replace(/[$,\s]/g, ''); return /^-?\d+(\.\d+)?$/.test(t) ? Math.round(Number(t) * 100) : null; };
const whole = (text: string): number | null => { const t = text.replace(/[,\s]/g, ''); return /^-?\d+$/.test(t) ? Number(t) : null; }, sum = (...l: (number | null)[]): number | null => (l.includes(null) ? null : l.reduce<number>((a, b) => a + b!, 0));
/** A table did not arrive whole. The message names the table and nothing that is in it. */
export class Broken extends Error {}
const broken = (name: string): never => { throw new Broken(name); };
/** The program writes the whole row again if something changes. The one that was written last counts, wherever it stands. If two were written in the same second, it is always the same one of them, whatever the order of the rows. */
function newest<T extends { written_at: string }>(rows: T[], key: keyof T): T[] {
  const out = new Map<unknown, T>(); for (const r of rows) { const old = out.get(r[key]); const late = old ? Date.parse(r.written_at) - Date.parse(old.written_at) : 1; if (late > 0 || (late === 0 && JSON.stringify(r) > JSON.stringify(old))) out.set(r[key], r); } return [...out.values()];
}

// ---- days

/** Turns a moment into a day in the kitchen. The only place in this program that knows a time zone. */
export function kitchen(zone: string): (moment: string) => string {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }), known = new Map<number, string>();
  // The day can only change on a full quarter of an hour.
  return moment => { const q = Math.floor(Date.parse(moment) / 900_000); let d = known.get(q); if (d === undefined) known.set(q, d = f.format(q * 900_000)); return d; };
}
/** What the clock on the wall has said is a day already. */
export const wall = (text: string): string => text.trim().slice(0, 10);
const DAY = 86_400_000;
/** The calendar of this program ends with the year 9999. */
export const plus = (day: string, n: number): string => { const t = new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY).toISOString(); return t.startsWith('+') ? '9999-12-31' : t.slice(0, 10); };
export const between = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

// ---- the clean rows

export interface Tables {
  today: string; asOf: string; recordsFrom: string; /** Tables that did not arrive whole. No measure that reads one of them has a number. */ broken: ReadonlySet<string>; missing: { table: string; from: string; to: string }[];
  orders: { id: string; shop: string; customer: string; at: string; day: string; canceled: boolean; promised: string; replaces: boolean; tags: string[]; discount: number | null }[];
  /** Null: something stands there that is not a number. */ lines: { order: string; no: string; sku: string; quantity: number | null; goods: number | null }[];
  paid: Set<string>; /** Payments for orders that are nowhere, with the day on which they were paid. */ strays: { order: string; day: string }[];
  refunds: { order: string; line: string; goods: number | null; all: number | null; day: string }[]; /** Lines that a refund or a return speaks of. They have to be there. */ named: { order: string; line: string }[];
  returns: { order: string; day: string }[];
  parcels: { order: string; shipped: string; delivered: string }[];
  customers: { id: string; email: string; since: string; sameAs: string }[];
  products: Map<string, { type: string; pieces: number | null }>;
  costs: Map<string, { from: string; cost: number | null }[]>;
  staff: { id: string; kind: string; name: string; role: string; email: string; from: string; to: string; worksFor: string }[];
}
/** The columns without which a table is not this table. A file that is empty, or cut off, or something else must never look like a quiet month. */
const NEEDS: Record<string, string[]> = {
  orders: ['order_id', 'shop', 'customer_id', 'placed_at', 'canceled_at', 'promised_on', 'replaces', 'tags', 'discount', 'written_at'], order_lines: ['order_id', 'line_no', 'sku', 'quantity', 'unit_price', 'discount'], payments: ['payment_id', 'order_id', 'at', 'state', 'written_at'], refunds: ['refund_id', 'order_id', 'line_no', 'goods', 'shipping', 'tax', 'state', 'at', 'written_at'],
  returns: ['return_id', 'order_id', 'line_no', 'reason', 'received_at', 'written_at'], customers: ['customer_id', 'email', 'since', 'same_as'], products: ['sku', 'type', 'pieces'], product_costs: ['sku', 'from', 'cost'], staff: ['staff_id', 'kind', 'name', 'role', 'email', 'from', 'to', 'works_for'],
};
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
function checked(name: string, text: string): Row[] {
  const head = csv(`${text.replace(/^\uFEFF/, '').split(/\r?\n/)[0]}\n${'x,'.repeat(40)}`)[0] ?? {}; if (NEEDS[name]!.some(c => !Object.hasOwn(head, c))) throw new Broken(name); const rows = csv(text, () => { throw new Broken(name); }); if (rows.some(r => r[NEEDS[name]![0]!] === '' || (r['written_at'] !== undefined && !MOMENT.test(r['written_at'])))) throw new Broken(name); return rows;
}
const PARCEL = (p: unknown): p is Parcel => typeof p === 'object' && p !== null && (['parcel', 'order', 'state', 'written_at'] as const).every(k => typeof (p as Parcel)[k] === 'string') && (['shipped', 'delivered'] as const).every(k => (p as Parcel)[k] === null || !Number.isNaN(Date.parse((p as Parcel)[k]!)));
type Parcel = { parcel: string; order: string; state: string; shipped: string | null; delivered: string | null; written_at: string };
export function tables(text: Texts): Tables {
  const meta = JSON.parse(text('export.json').replace(/^\uFEFF/, '')) as { zone: string; takenAt: string; recordsFrom: string; missing?: Tables['missing'] }, day = kitchen(meta.zone), bad = new Set<string>(), taken = Date.parse(meta.takenAt);
  /** One table, or nothing and a mark that it is broken. */
  const table = <T>(name: string, make: () => T[]): T[] => { try { return make(); } catch (e) { if (name === 'staff') throw e; bad.add(name); return []; } }, read = (name: string): Row[] => checked(name, text(`${name}.csv`));
  /** A row that was written after the moment of the copy is not part of the copy. The older one counts. */
  const inTime = <T extends { written_at: string }>(rows: T[]): T[] => rows.filter(r => Date.parse(r.written_at) <= taken), last = (name: string, key: string): Row[] => newest(inTime(read(name) as (Row & { written_at: string })[]), key);
  const costs: Tables['costs'] = new Map(); for (const r of table('product_costs', () => read('product_costs').map(r => ({ sku: r['sku']!.trim(), from: r['from']!, cost: cents(r['cost']!) })))) (costs.get(r.sku) ?? costs.set(r.sku, []).get(r.sku)!).push({ from: r.from, cost: r.cost }); for (const l of costs.values()) l.sort((a, b) => (a.from < b.from ? 1 : -1));
  const orders = table('orders', () => last('orders', 'order_id').map(r => ({ id: r['order_id']!, shop: r['shop']!.trim().toLowerCase(), customer: r['customer_id']!.trim(), at: r['placed_at']!, day: MOMENT.test(r['placed_at']!) ? day(r['placed_at']!) : broken('orders'), canceled: r['canceled_at']!.trim() !== '', promised: r['promised_on']!.trim(), replaces: r['replaces']!.trim() !== '', tags: r['tags']!.split('|').map(t => t.trim().toLowerCase()), discount: cents(r['discount']!) })));
  const products = new Map(table('products', () => read('products').map(r => [r['sku']!.trim(), { type: r['type']!.trim().toLowerCase(), pieces: whole(r['pieces']!) }] as const))), lines = table('order_lines', () => read('order_lines').map(r => { const quantity = whole(r['quantity']!), /* nothing of it: then nobody needs the price */ price = quantity === 0 ? 0 : cents(r['unit_price']!), off = cents(r['discount']!); return { order: r['order_id']!, no: r['line_no']!.trim(), sku: r['sku']!.trim(), quantity, goods: quantity === null || price === null || off === null ? null : quantity * price - off }; }));
  const parcels = table('shipments', () => newest(inTime(text('shipments.jsonl').replace(/^\uFEFF/, '').split('\n').filter(l => l.trim()).map((l): Parcel => { const p: unknown = JSON.parse(l); return PARCEL(p) ? p : broken('shipments'); })), 'parcel').filter(p => p.state !== 'void').map(p => ({ order: p.order, shipped: p.shipped ? day(p.shipped) : '', delivered: p.delivered ? day(p.delivered) : '' }))), today = day(meta.takenAt);
  const pays = table('payments', () => last('payments', 'payment_id')), gone = table('refunds', () => last('refunds', 'refund_id')), came = table('returns', () => last('returns', 'return_id')), customers = table('customers', () => read('customers').map(r => ({ id: r['customer_id']!.trim(), email: r['email']!.trim().toLowerCase(), since: r['since']!.trim(), sameAs: r['same_as']!.trim() }))), paid = new Set(pays.filter(r => r['state'] === 'ok').map(r => r['order_id']!));
  // Somebody has paid for an order, and the order is not there. So the end of the orders is missing, or a line in the middle, or it was written down too late for this copy.
  const known = new Set(orders.map(o => o.id)), strays = bad.has('orders') ? [] : pays.filter(r => r['state'] === 'ok' && !known.has(r['order_id']!)).map(r => ({ order: r['order_id']!, day: MOMENT.test(r['at']!) ? day(r['at']!) : today }));
  // A table with its headings and nothing below them looks like a quiet year. The other tables know if there should be something.
  const proof: [string, readonly unknown[], boolean][] = [['orders', orders, lines.length + pays.length > 0], ['order_lines', lines, orders.length > 0], ['products', [...products], lines.length > 0], ['product_costs', [...costs], lines.length > 0], ['payments', pays, orders.some(o => !o.replaces)], ['customers', customers, orders.some(o => o.customer !== '')], ['returns', came, orders.some(o => o.replaces)], ['shipments', parcels, orders.some(o => o.promised !== '' && o.promised < today && !o.canceled && !o.tags.includes('test') && (paid.has(o.id) || o.replaces))]]; for (const [name, rows, needed] of proof) if (rows.length === 0 && needed) bad.add(name);
  return {
    named: [...gone, ...came].filter(r => r['line_no']!.trim() !== '').map(r => ({ order: r['order_id']!, line: r['line_no']!.trim() })), customers, paid, strays,
    today, asOf: meta.takenAt, recordsFrom: meta.recordsFrom, missing: meta.missing ?? [], costs, orders, lines, parcels, products, broken: bad,
    refunds: table('refunds', () => gone.filter(r => r['state'] === 'paid').map(r => ({ order: r['order_id']!, line: r['line_no']!.trim(), goods: cents(r['goods']!), all: sum(cents(r['goods']!), cents(r['shipping']!), cents(r['tax']!)), day: MOMENT.test(r['at']!) ? day(r['at']!) : broken('refunds') }))),
    returns: table('returns', () => came.filter(r => r['received_at']!.trim() !== '' && r['reason']!.trim().toLowerCase() !== 'undeliverable').map(r => ({ order: r['order_id']!, day: /^\d{4}-\d{2}-\d{2}/.test(wall(r['received_at']!)) ? wall(r['received_at']!) : broken('returns') }))),
    staff: table('staff', () => read('staff').map(r => ({ id: r['staff_id']!, kind: r['kind']!, name: r['name']!, role: r['role']!, email: r['email']!.trim().toLowerCase(), from: r['from']!, to: r['to']!, worksFor: r['works_for']! }))),
  };
}
