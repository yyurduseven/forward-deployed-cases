// One record for each order, with everything that a measure may want to know about it. Nothing here knows what will be asked.
import type { OrderKind } from '../world/types.ts';
import type { Tables } from './tables.ts';

export interface Item { no: string; sku: string; type: string; quantity: number; goods: number; pieces: number; /** Null: nobody has written down what it cost us on that day. */ cost: number | null }
export interface Order {
  id: string; shop: string; day: string; at: string; kinds: ReadonlySet<OrderKind>;
  /** One person, however many rows. Null for a walk-in. */ person: string | null;
  items: Item[]; /** Taken off the whole order. */ discount: number; /** Quantity times price, less both discounts. */ goods: number;
  promised: string; parcels: { shipped: string; delivered: string }[];
  /** The day on which the first piece of it stood at one of our desks. */ back: string | null;
}
export interface Facts {
  tables: Tables; orders: Order[]; byId: Map<string, Order>;
  /** People whom we knew before the records began. */ old: ReadonlySet<string>;
}

/** Two rows are one person if they have the same address, or if care says so. And if A is B, and B is C, then A is C. */
function people(t: Tables): (id: string) => string {
  const up = new Map<string, string>(), top = (x: string): string => { let r = x; while (up.has(r)) r = up.get(r)!; return r; }, join = (a: string, b: string): void => { const [x, y] = [top(a), top(b)].sort(); if (x !== y) up.set(y!, x!); };
  for (const c of t.customers) { if (c.email) join(`row ${c.id}`, `mail ${c.email}`); if (c.sameAs) join(`row ${c.id}`, `row ${c.sameAs}`); } return id => top(`row ${id}`);
}
export function facts(t: Tables): Facts {
  const person = people(t), group = <T extends { order: string }>(list: T[]): Map<string, T[]> => { const m = new Map<string, T[]>(); for (const x of list) (m.get(x.order) ?? m.set(x.order, []).get(x.order)!).push(x); return m; }, lines = group(t.lines), parcels = group(t.parcels), returns = group(t.returns);
  const mails = new Map<string, Set<string>>(), old = new Set<string>(); for (const c of t.customers) { const p = person(c.id); if (c.email) (mails.get(p) ?? mails.set(p, new Set()).get(p)!).add(c.email); if (c.since && c.since < t.recordsFrom) old.add(p); }
  // The address says who it is. If it was that person's address once, it is that person, also after the address has changed.
  const onStaff = (p: string, day: string): boolean => { const ids = new Set(t.staff.filter(s => s.email !== '' && mails.get(p)?.has(s.email)).map(s => s.id)); return ids.size > 0 && t.staff.some(s => ids.has(s.id) && s.from <= day && (s.to === '' || day <= s.to)); };
  const costOn = (sku: string, day: string): number | null => t.costs.get(sku)?.find(c => c.from <= day)?.cost ?? null;
  const orders = t.orders.map((o): Order => {
    const p = o.customer ? person(o.customer) : null, kinds = new Set<OrderKind>(); if (o.tags.includes('test')) kinds.add('test'); if (o.canceled) kinds.add('canceled'); if (o.replaces) kinds.add('exchange'); if (!t.paid.has(o.id) && !o.replaces) kinds.add('unpaid'); if (p && onStaff(p, o.day)) kinds.add('staff');
    const items = (lines.get(o.id) ?? []).map((l): Item => { const product = t.products.get(l.sku); return { no: l.no, sku: l.sku, type: product?.type ?? '', quantity: l.quantity, goods: l.goods, pieces: l.quantity * (product?.pieces ?? 1), cost: ((c): number | null => (l.quantity === 0 ? 0 : c === null ? null : l.quantity * c))(costOn(l.sku, o.day)) }; });
    return { id: o.id, shop: o.shop, day: o.day, at: o.at, kinds, person: p, items, discount: o.discount, goods: items.reduce((s, i) => s + i.goods, 0) - o.discount, promised: o.promised, parcels: parcels.get(o.id) ?? [], back: (returns.get(o.id) ?? []).map(r => r.day).sort()[0] ?? null };
  }).sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || (a.id < b.id ? -1 : 1));
  return { tables: t, orders, byId: new Map(orders.map(o => [o.id, o])), old };
}
