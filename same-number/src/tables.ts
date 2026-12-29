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
/** `$1,344.08`, `9.95` or nothing, in whole cents. */
export const cents = (text: string): number => Math.round(Number(text.replace(/[$,\s]/g, '') || 0) * 100);
/** The program writes the whole row again if something changes. The one that was written last counts, wherever it stands. */
function newest<T extends { written_at: string }>(rows: T[], key: keyof T): T[] {
  const out = new Map<unknown, T>(); for (const r of rows) { const old = out.get(r[key]); if (!old || Date.parse(r.written_at) > Date.parse(old.written_at)) out.set(r[key], r); } return [...out.values()];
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
  today: string; asOf: string; recordsFrom: string; missing: { table: string; from: string; to: string }[];
  orders: { id: string; shop: string; customer: string; at: string; day: string; canceled: boolean; promised: string; replaces: boolean; tags: string[]; discount: number }[];
  lines: { order: string; no: string; sku: string; quantity: number; goods: number }[];
  paid: Set<string>;
  refunds: { order: string; line: string; goods: number; all: number; day: string }[];
  returns: { order: string; day: string }[];
  parcels: { order: string; shipped: string; delivered: string }[];
  customers: { id: string; email: string; since: string; sameAs: string }[];
  products: Map<string, { type: string; pieces: number }>;
  costs: Map<string, { from: string; cost: number }[]>;
  staff: { id: string; kind: string; name: string; role: string; email: string; from: string; to: string; worksFor: string }[];
}
/** The columns without which a table is not this table. A file that is empty, or cut off, or something else must never look like a quiet month. */
const NEEDS: Record<string, string[]> = {
  orders: ['order_id', 'shop', 'customer_id', 'placed_at', 'canceled_at', 'promised_on', 'replaces', 'tags', 'discount', 'written_at'], order_lines: ['order_id', 'line_no', 'sku', 'quantity', 'unit_price', 'discount'], payments: ['payment_id', 'order_id', 'state', 'written_at'], refunds: ['refund_id', 'order_id', 'line_no', 'goods', 'shipping', 'tax', 'state', 'at', 'written_at'],
  returns: ['return_id', 'order_id', 'reason', 'received_at', 'written_at'], customers: ['customer_id', 'email', 'since', 'same_as'], products: ['sku', 'type', 'pieces'], product_costs: ['sku', 'from', 'cost'], staff: ['staff_id', 'kind', 'name', 'role', 'email', 'from', 'to', 'works_for'],
};
const MOMENT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;
/** A table did not arrive whole. The message names the table and nothing that is in it. */
export class Broken extends Error {}
function checked(name: string, text: string): Row[] {
  const head = csv(`${text.replace(/^\uFEFF/, '').split(/\r?\n/)[0]}\n${'x,'.repeat(40)}`)[0] ?? {}; if (NEEDS[name]!.some(c => !Object.hasOwn(head, c))) throw new Broken(name); const rows = csv(text, () => { throw new Broken(name); }); if (rows.some(r => r[NEEDS[name]![0]!] === '' || (r['written_at'] !== undefined && !MOMENT.test(r['written_at'])))) throw new Broken(name); return rows;
}
export function tables(text: Texts): Tables {
  const meta = JSON.parse(text('export.json')) as { zone: string; takenAt: string; recordsFrom: string; missing?: Tables['missing'] }, day = kitchen(meta.zone), read = (name: string): Row[] => checked(name, text(`${name}.csv`)), last = (name: string, key: string): Row[] => newest(read(name) as (Row & { written_at: string })[], key);
  const costs: Tables['costs'] = new Map(); for (const r of read('product_costs')) (costs.get(r['sku']!) ?? costs.set(r['sku']!, []).get(r['sku']!)!).push({ from: r['from']!, cost: cents(r['cost']!) }); for (const l of costs.values()) l.sort((a, b) => (a.from < b.from ? 1 : -1));
  type Parcel = { parcel: string; order: string; state: string; shipped: string | null; delivered: string | null; written_at: string }; const parcels = newest(text('shipments.jsonl').split('\n').filter(l => l.trim()).map(l => { try { return JSON.parse(l) as Parcel; } catch { throw new Broken('shipments'); } }), 'parcel');
  return {
    today: day(meta.takenAt), asOf: meta.takenAt, recordsFrom: meta.recordsFrom, missing: meta.missing ?? [], costs,
    orders: last('orders', 'order_id').map(r => ({ id: r['order_id']!, shop: r['shop']!.trim().toLowerCase(), customer: r['customer_id']!.trim(), at: r['placed_at']!, day: day(r['placed_at']!), canceled: r['canceled_at']!.trim() !== '', promised: r['promised_on']!.trim(), replaces: r['replaces']!.trim() !== '', tags: r['tags']!.split('|').map(t => t.trim().toLowerCase()), discount: cents(r['discount']!) })),
    lines: read('order_lines').map(r => ({ order: r['order_id']!, no: r['line_no']!.trim(), sku: r['sku']!.trim(), quantity: Number(r['quantity']), goods: Number(r['quantity']) * cents(r['unit_price']!) - cents(r['discount']!) })),
    paid: new Set(last('payments', 'payment_id').filter(r => r['state'] === 'ok').map(r => r['order_id']!)),
    refunds: last('refunds', 'refund_id').filter(r => r['state'] === 'paid').map(r => ({ order: r['order_id']!, line: r['line_no']!.trim(), goods: cents(r['goods']!), all: cents(r['goods']!) + cents(r['shipping']!) + cents(r['tax']!), day: day(r['at']!) })),
    returns: last('returns', 'return_id').filter(r => r['received_at']!.trim() !== '' && r['reason']!.trim().toLowerCase() !== 'undeliverable').map(r => ({ order: r['order_id']!, day: wall(r['received_at']!) })),
    parcels: parcels.filter(p => p.state !== 'void').map(p => ({ order: p.order, shipped: p.shipped ? day(p.shipped) : '', delivered: p.delivered ? day(p.delivered) : '' })),
    customers: read('customers').map(r => ({ id: r['customer_id']!.trim(), email: r['email']!.trim().toLowerCase(), since: r['since']!.trim(), sameAs: r['same_as']!.trim() })),
    products: new Map(read('products').map(r => [r['sku']!.trim(), { type: r['type']!.trim().toLowerCase(), pieces: Number(r['pieces']) || 1 }])),
    staff: read('staff').map(r => ({ id: r['staff_id']!, kind: r['kind']!, name: r['name']!, role: r['role']!, email: r['email']!.trim().toLowerCase(), from: r['from']!, to: r['to']!, worksFor: r['works_for']! })),
  };
}
