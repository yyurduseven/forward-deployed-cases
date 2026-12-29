// One record for each order, with everything that a measure may want to know about it. Nothing here knows what will be asked.
import type { OrderKind } from '../world/types.ts';
import { plus } from './tables.ts';
import type { Tables } from './tables.ts';

export const TYPES = ['bath', 'extra', 'feeder', 'house'];
/** Nobody needs the lines of these. */
export const NOT_SENT: OrderKind[] = ['canceled', 'test', 'unpaid'];

export interface Item { no: string; sku: string; type: string; quantity: number; goods: number; pieces: number; cost: number }
export interface Order {
  id: string; shop: string; day: string; at: string; kinds: ReadonlySet<OrderKind>;
  /** One person, however many rows. Null for a walk-in. */ person: string | null;
  items: Item[]; /** Taken off the whole order. */ discount: number; /** Quantity times price, less both discounts. */ goods: number;
  promised: string; parcels: { shipped: string; delivered: string }[];
  /** The day on which the first piece of it stood at one of our desks. */ back: string | null;
}
export interface Facts {
  tables: Tables; /** What did not arrive whole, order by order. Not every measure needs it: see `touches`. */ holes: Hole[]; orders: Order[]; byId: Map<string, Order>;
  /** People whom we knew before the records began. */ old: ReadonlySet<string>;
}

/** Two rows are one person if they have the same address, or if care says so. And if A is B, and B is C, then A is C. */
function people(t: Tables): (id: string) => string {
  const up = new Map<string, string>(), top = (x: string): string => { let r = x; while (up.has(r)) r = up.get(r)!; return r; }, join = (a: string, b: string): void => { const [x, y] = [top(a), top(b)].sort(); if (x !== y) up.set(y!, x!); };
  for (const c of t.customers) { if (c.email) join(`row ${c.id}`, `mail ${c.email}`); if (c.sameAs) join(`row ${c.id}`, `row ${c.sameAs}`); } return id => top(`row ${id}`);
}
/** `prices` is no table of its own: the amounts in orders and order_lines, which only money needs. */
export interface Hole { table: string; from: string; to: string; order: string; why: string }
/** What did not arrive whole and belongs to one order counts as a missing day of its table, as if somebody had written it into export.json. So one bad line closes one day, and not the door.
 *  (The idea is from the author of the second program. We had closed everything.) */
function holes(t: Tables, orders: Order[], lines: Map<string, Tables['lines']>, costOn: (sku: string, day: string) => number | null): Hole[] {
  const out: Hole[] = [], hole = (table: string, from: string, order: string, why: string, to = from): void => { out.push({ table, from, to, order, why }); }, discount = new Map(t.orders.map(o => [o.id, o.discount])), named = new Map<string, string[]>(), tests = new Set(orders.filter(o => o.kinds.has('test')).map(o => o.id)); for (const n of t.named) (named.get(n.order) ?? named.set(n.order, []).get(n.order)!).push(n.line);
  for (const o of orders) {
    const own = lines.get(o.id) ?? [], some = own.filter(l => l.quantity !== 0), lost = own.length === 0 || (named.get(o.id) ?? []).some(n => !own.some(l => l.no === n));
    if (lost) hole('order_lines', o.day, o.id, 'a line is missing'); if (own.some(l => l.quantity === null)) hole('order_lines', o.day, o.id, 'a quantity is not a number'); if (discount.get(o.id) === null || own.some(l => l.goods === null && l.quantity !== null)) hole('prices', o.day, o.id, 'a price or a discount is not a number');
    if (some.some(l => { const p = t.products.get(l.sku); return !p || p.pieces === null || !TYPES.includes(p.type); })) hole('products', o.day, o.id, 'a product is not on the list, or its type or pieces cannot be read'); if (some.some(l => costOn(l.sku, o.day) === null)) hole('product_costs', o.day, o.id, 'a product has no cost on this day');
  }
  for (const s of t.strays) hole('orders', plus(s.day, -1), s.order, 'somebody has paid for this order, and it is not in the table', s.day);
  for (const r of t.refunds) if (r.all === null && !tests.has(r.order)) hole('refunds', r.day, r.order, 'an amount is not a number'); return out.sort((a, b) => (a.table + a.from + a.order < b.table + b.from + b.order ? -1 : 1));
}
export function facts(t: Tables): Facts {
  const person = people(t), group = <T extends { order: string }>(list: T[]): Map<string, T[]> => { const m = new Map<string, T[]>(); for (const x of list) (m.get(x.order) ?? m.set(x.order, []).get(x.order)!).push(x); return m; }, lines = group(t.lines), parcels = group(t.parcels), returns = group(t.returns);
  const mails = new Map<string, Set<string>>(), old = new Set<string>(); for (const c of t.customers) { const p = person(c.id); if (c.email) (mails.get(p) ?? mails.set(p, new Set()).get(p)!).add(c.email); if (c.since && c.since < t.recordsFrom) old.add(p); }
  // The address says who it is. If it was that person's address once, it is that person, also after the address has changed.
  const onStaff = (p: string, day: string): boolean => { const ids = new Set(t.staff.filter(s => s.email !== '' && mails.get(p)?.has(s.email)).map(s => s.id)); return ids.size > 0 && t.staff.some(s => ids.has(s.id) && s.from <= day && (s.to === '' || day <= s.to)); };
  const costOn = (sku: string, day: string): number | null => t.costs.get(sku)?.find(c => c.from <= day)?.cost ?? null;
  const orders = t.orders.map((o): Order => {
    const p = o.customer ? person(o.customer) : null, kinds = new Set<OrderKind>(); if (o.tags.includes('test')) kinds.add('test'); if (o.canceled) kinds.add('canceled'); if (o.replaces) kinds.add('exchange'); if (!t.paid.has(o.id) && !o.replaces) kinds.add('unpaid'); if (p && onStaff(p, o.day)) kinds.add('staff');
    const items = (lines.get(o.id) ?? []).map((l): Item => { const product = t.products.get(l.sku); return { no: l.no, sku: l.sku, type: product?.type ?? '', quantity: l.quantity ?? 0, goods: l.goods ?? 0, pieces: (l.quantity ?? 0) * (product?.pieces ?? 0), cost: (l.quantity ?? 0) * (costOn(l.sku, o.day) ?? 0) }; });
    return { id: o.id, shop: o.shop, day: o.day, at: o.at, kinds, person: p, items, discount: o.discount ?? 0, goods: items.reduce((s, i) => s + i.goods, 0) - (o.discount ?? 0), promised: o.promised, parcels: parcels.get(o.id) ?? [], back: (returns.get(o.id) ?? []).map(r => r.day).sort()[0] ?? null };
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));
  return { tables: t, holes: holes(t, orders, lines, costOn), orders, byId: new Map(orders.map(o => [o.id, o])), old };
}
