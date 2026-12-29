// The thirteen. Each is one entry: whose it is, what it builds on, who may see it, its versions, its words, and how it is worked out.
// decisions.md is the authority. If a sentence there changes, exactly one entry here changes.
import type { Measure, OrderKind, Role, Settings, Split, Unit } from '../world/types.ts';
import { NOT_SENT } from './facts.ts';
import type { Facts, Hole, Item, Order } from './facts.ts';
import { between, plus } from './tables.ts';

export interface Version { version: number; from: string; settings: Settings }
export type Book = Record<Measure, Version[]>;
/** What was asked, without who asked. */
export interface Scope { from: string; to: string; shop?: readonly string[] | undefined; type?: readonly string[] | undefined; product?: readonly string[] | undefined; /** Only money that belongs to no product. */ loose?: boolean }
/** Above the line, and below it if there is a line. In cents for money, in whole things for counts. Halves are possible for days. */
export interface Sum { top: number; under?: number }
export interface Entry {
  measure: Measure; name: string; unit: Unit; owner: string; buildsOn: Measure[]; reads: string[]; roles: Role[]; split: Split[]; filter: ('shop' | 'type' | 'product')[];
  /** Splits whose parts add up to the whole, always. */ addsUp: Split[];
  first: Settings; later: { from: string; settings: Settings }[];
  words: (v: Version) => string; final: (to: string, book: Book) => string; work: (f: Facts, b: Book, s: Scope) => Sum;
  /** What the first line says after the number: how it was measured. */ ruler: (v: Version) => string; /** The same in a few words, for a period with two rulers. */ short?: (v: Version) => string;
}
const ALL: Role[] = ['finance', 'sales', 'care', 'warehouse', 'founder'], WREN = 'Wren Abernathy', PHOEBE = 'Phoebe Larkin', JAY = 'Jay Holloway', MARTIN = 'Martin Crake', FROM = '2025-01-01';

/** The version that holds on this day. What happened before the records goes by the first one. */
export const on = (versions: readonly Version[], day: string): Version => versions.findLast(v => v.from <= day) ?? versions[0]!;
const has = (o: Order, kinds: readonly OrderKind[]): boolean => kinds.some(k => o.kinds.has(k)), within = (day: string | null, s: Scope): boolean => day !== null && day !== '' && day >= s.from && day <= s.to;
/** Counted by Orders, by the definition of the day on which it was placed. */
export const counts = (o: Order, b: Book): boolean => !has(o, on(b.orders, o.day).settings.leaveOut!);
const shop = (o: Order, s: Scope): boolean => !s.shop || s.shop.includes(o.shop), fits = (i: Item, s: Scope): boolean => (!s.type || s.type.includes(i.type)) && (!s.product || s.product.includes(i.sku)), byLine = (s: Scope): boolean => s.type !== undefined || s.product !== undefined;
/** With a filter on type or product, at least one line has to be all of it at once, with a quantity above zero. */
const order = (o: Order, s: Scope): boolean => shop(o, s) && (!byLine(s) || o.items.some(i => i.quantity > 0 && fits(i, s)));
const placed = (f: Facts, b: Book, s: Scope): Order[] => f.orders.filter(o => within(o.day, s) && order(o, s) && counts(o, b));

/** Money for a line that nobody can find, or of a type that nobody knows: in all it counts, and by type or product nobody can say where. */
export class Nowhere extends Error {}
const NOT_SOLD: OrderKind[] = ['canceled', 'exchange', 'test', 'unpaid'];
/** Does this measure count this order at all? A line that is missing in an exchange keeps the margin away and not the pieces, and a bad price of a colleague's order keeps net sales away and not the average order. (Also from the author of the second program.) */
export function touches(m: Measure, h: Hole, f: Facts, b: Book): boolean {
  const o = f.byId.get(h.order); if (h.table === 'orders') return true; if (!o) return false; if (h.table === 'refunds') return m === 'refunded' ? !o.kinds.has('test') : !has(o, NOT_SOLD);
  if (m === 'net_sales') return !has(o, NOT_SOLD); if (m === 'margin' || m === 'margin_rate') return !has(o, h.table === 'prices' ? NOT_SOLD : NOT_SENT); return counts(o, b) && (m !== 'customers' || o.person !== null);
}
function net(f: Facts, _: Book, s: Scope): Sum {
  let top = 0; const lines = byLine(s);
  for (const o of f.orders) if (within(o.day, s) && shop(o, s) && !has(o, NOT_SOLD)) top += s.loose ? -o.discount : lines ? o.items.reduce((n, i) => n + (fits(i, s) ? i.goods : 0), 0) : o.goods;
  for (const r of f.tables.refunds) { const o = f.byId.get(r.order); if (!within(r.day, s) || !o || !shop(o, s) || has(o, NOT_SOLD)) continue; const item = r.line === '' ? undefined : o.items.find(i => i.no === r.line); if (r.line !== '' && !item?.type && (lines || s.loose)) throw new Nowhere(); if (s.loose ? !item : lines ? item && fits(item, s) : true) top -= r.goods ?? 0; }
  return { top };
}
function cost(f: Facts, s: Scope): number { let n = 0; if (!s.loose) for (const o of f.orders) if (within(o.day, s) && shop(o, s) && !has(o, NOT_SENT)) for (const i of o.items) if (fits(i, s)) n += i.cost; return n; }
const margin = (f: Facts, b: Book, s: Scope): Sum => ({ top: net(f, b, s).top - cost(f, s) });

const after = (days: number) => (to: string): string => plus(to, days), books = (to: string): string => { const [y, m] = to.split('-').map(Number); return `${m === 12 ? y! + 1 : y}-${String(m === 12 ? 1 : m! + 1).padStart(2, '0')}-10`; };
const and = (l: readonly string[]): string => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`), since = (v: Version): string => `From ${v.from} on:`, KIND: Record<OrderKind, string> = { canceled: 'canceled', exchange: 'exchange (it replaces an earlier order)', staff: 'staff (somebody who worked here on that day)', test: 'test', unpaid: 'unpaid' }, days = (n: number): string => `${n} day${n === 1 ? '' : 's'}`;
/** For numbers that take orders of another time: which of them count was decided when they were bought. */
const THEIR_DAY = 'Each order goes by the rules of the day on which it was bought.';

export const ENTRIES: readonly Entry[] = [
  { measure: 'orders', name: 'Orders', unit: 'orders', owner: WREN, buildsOn: [], reads: ['orders', 'payments'], roles: ALL, split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: ['month', 'shop'],
    first: { leaveOut: ['canceled', 'exchange', 'test', 'unpaid'] }, later: [{ from: '2026-07-01', settings: { leaveOut: ['canceled', 'exchange', 'staff', 'test', 'unpaid'] } }], final: after(14),
    words: v => `${since(v)} an order counts on the day on which it was placed in our kitchen's time, not when it was paid or sent. ${v.settings.leaveOut!.length ? `Left out: ${v.settings.leaveOut!.map(k => KIND[k]).join(', ')}.` : 'Nothing is left out.'}`,
    work: (f, b, s) => ({ top: placed(f, b, s).length }), ruler: v => `Counted on the day of the order, without ${and(v.settings.leaveOut!) || 'leaving anything out'}`, short: v => (v.settings.leaveOut!.length ? `it was without ${and(v.settings.leaveOut!)}` : 'nothing was left out') },
  { measure: 'pieces', name: 'Pieces', unit: 'pieces', owner: WREN, buildsOn: ['orders'], reads: ['orders', 'payments'], roles: ALL, split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: ['month', 'shop', 'type', 'product'], first: {}, later: [], final: after(14),
    words: v => `${since(v)} the things in the boxes, for every order that Orders counts, on the day of the order. A set of six is six pieces. What comes back later is not taken off.`,
    work: (f, b, s) => ({ top: placed(f, b, s).reduce((n, o) => n + o.items.reduce((m, i) => m + (fits(i, s) ? i.pieces : 0), 0), 0) }), ruler: () => 'A set of six is six pieces, and what comes back is not taken off' },
  { measure: 'customers', name: 'Customers', unit: 'customers', owner: WREN, buildsOn: ['orders'], reads: ['orders', 'payments'], roles: ALL, split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: [], first: {}, later: [], final: after(14),
    words: v => `${since(v)} the people with at least one order that Orders counts, each of them once, however often they came. Somebody who bought without giving a name is not in it.`,
    work: (f, b, s) => ({ top: new Set(placed(f, b, s).flatMap(o => o.person ?? [])).size }), ruler: () => 'People and not visits, and without walk-ins' },
  { measure: 'new_customers', name: 'New customers', unit: 'customers', owner: WREN, buildsOn: ['orders'], reads: ['orders', 'payments'], roles: ALL, split: ['month', 'shop'], filter: ['shop'], addsUp: ['month', 'shop'], first: {}, later: [], final: after(14),
    words: v => `${since(v)} the people whose very first order that Orders counts is in the period. Whoever we knew before the records began is never new. A new customer belongs to the shop of that first order.`,
    work: (f, b, s) => { const seen = new Set<string>(); let top = 0; for (const o of f.orders) if (o.person && !seen.has(o.person) && counts(o, b)) { seen.add(o.person); if (within(o.day, s) && shop(o, s) && !f.old.has(o.person)) top++; } return { top }; }, ruler: () => 'People whose very first order it was, in either shop' },
  { measure: 'returned_orders', name: 'Orders that came back', unit: 'orders', owner: PHOEBE, buildsOn: ['orders'], reads: ['orders', 'payments', 'returns'], roles: ALL, split: ['month', 'shop'], filter: ['shop'], addsUp: ['month', 'shop'], first: {}, later: [], final: after(10),
    words: v => `${since(v)} an order that Orders counts comes back once, on the day on which the first piece of it arrives at one of our desks, whatever month it was bought in. To have asked is not enough. A parcel that could not be delivered did not come back. ${THEIR_DAY}`,
    work: (f, b, s) => ({ top: f.orders.filter(o => within(o.back, s) && shop(o, s) && counts(o, b)).length }), ruler: () => `Counted on the day on which they stood at our desk, whenever they were bought. ${THEIR_DAY} How many of the orders of a month come back is another question: Return rate` },
  { measure: 'return_rate', name: 'Return rate', unit: 'percent', owner: PHOEBE, buildsOn: ['orders'], reads: ['orders', 'payments', 'returns'], roles: ALL, split: ['month', 'shop'], filter: ['shop'], addsUp: [], first: { windowDays: 30 }, later: [{ from: '2026-01-01', settings: { windowDays: 45 } }], final: (to, b) => plus(to, on(b.return_rate, to).settings.windowDays! + 1),
    words: v => `${since(v)} of 100 orders that Orders counts and that were placed in the period, how many came back within ${days(v.settings.windowDays!)} of the order. An order that has not had its ${days(v.settings.windowDays!)} yet is left out, above the line and below it.`,
    work: (f, b, s) => { let top = 0, under = 0; for (const o of placed(f, b, s)) { const end = plus(o.day, on(b.return_rate, o.day).settings.windowDays!); if (end >= f.tables.today) continue; under++; if (o.back !== null && o.back <= end) top++; } return { top, under }; }, ruler: v => `Back within ${days(v.settings.windowDays!)} of the order, and younger orders are left out. Compare it only with numbers that say ${days(v.settings.windowDays!)}. How many stood at our desk in these days is another question: Orders that came back`, short: v => `it was ${days(v.settings.windowDays!)}` },
  { measure: 'on_time_rate', name: 'On time', unit: 'percent', owner: JAY, buildsOn: [], reads: ['orders', 'payments', 'shipments'], roles: ALL, split: ['month'], filter: [], addsUp: [], first: { judgedBy: 'shipped', graceDays: 0 }, later: [{ from: '2026-04-01', settings: { judgedBy: 'delivered', graceDays: 0 } }], final: after(14),
    words: v => `${since(v)} of 100 orders that were promised for a day in the period, how many had every parcel ${v.settings.judgedBy} by the promised day, with ${days(v.settings.graceDays!)} of grace. An order that is still on its way, or that nobody has sent, is late. Left out: test, canceled, unpaid, and whatever was carried home.`,
    work: (f, b, s) => { let top = 0, under = 0; for (const o of f.orders) { if (!within(o.promised, s) || has(o, NOT_SENT)) continue; const { judgedBy, graceDays } = on(b.on_time_rate, o.promised).settings, end = plus(o.promised, graceDays!); if (end >= f.tables.today) continue; under++; if (o.parcels.length > 0 && o.parcels.every(p => p[judgedBy!] !== '' && p[judgedBy!] <= end)) top++; } return { top, under }; }, ruler: v => `On time means ${v.settings.judgedBy} by the promised day${v.settings.graceDays ? ` and ${days(v.settings.graceDays)}` : ''}. Compare it only with numbers that say ${v.settings.judgedBy}`, short: v => `it was ${v.settings.judgedBy} by the promised day${v.settings.graceDays ? ` and ${days(v.settings.graceDays)}` : ''}` },
  { measure: 'days_to_ship', name: 'Days to ship', unit: 'days', owner: JAY, buildsOn: [], reads: ['orders', 'payments', 'shipments'], roles: ALL, split: ['month'], filter: [], addsUp: [], first: {}, later: [], final: after(7),
    words: v => `${since(v)} the typical number of days from the order to the day on which its first parcel was handed to the carrier, for the orders whose first parcel was handed over in the period. Typical is the one in the middle, not the average. Left out: test, canceled, unpaid.`,
    work: (f, _, s) => { const l = f.orders.flatMap(o => { if (has(o, NOT_SENT)) return []; const first = o.parcels.map(p => p.shipped).filter(Boolean).sort()[0]; return first && within(first, s) ? [between(o.day, first)] : []; }).sort((a, b) => a - b), m = l.length >> 1; return l.length === 0 ? { top: 0, under: 0 } : { top: l.length % 2 ? 2 * l[m]! : l[m - 1]! + l[m]!, under: 2 }; }, ruler: () => 'The one in the middle and not the average' },
  { measure: 'net_sales', name: 'Net sales', unit: 'USD', owner: MARTIN, buildsOn: [], reads: ['orders', 'payments', 'refunds'], roles: ['finance', 'sales', 'founder'], split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: ['month', 'shop', 'type', 'product'], first: {}, later: [], final: books,
    words: v => `${since(v)} the goods on the orders of the period, less the goods that we gave money back for in the period, whenever they were bought. Without shipping and tax. Left out: test, canceled, unpaid, exchange. What our own people buy is in it.`,
    work: net, ruler: () => 'Goods without shipping and tax, less refunds on the day they were paid' },
  { measure: 'refunded', name: 'Refunded', unit: 'USD', owner: MARTIN, buildsOn: [], reads: ['orders', 'payments', 'refunds'], roles: ['finance', 'care'], split: ['month', 'shop'], filter: ['shop'], addsUp: ['month', 'shop'], first: {}, later: [], final: books,
    words: v => `${since(v)} everything that we gave back: goods, shipping and tax, on the day on which it was paid. Refunds for canceled orders are in it. Left out: test.`,
    work: (f, _, s) => ({ top: f.tables.refunds.reduce((n, r) => { const o = f.byId.get(r.order); return within(r.day, s) && o && shop(o, s) && !o.kinds.has('test') ? n + (r.all ?? 0) : n; }, 0) }), ruler: () => 'Goods, shipping and tax, on the day they were paid back' },
  { measure: 'average_order', name: 'Average order', unit: 'USD', owner: MARTIN, buildsOn: ['orders'], reads: ['orders', 'payments'], roles: ['finance'], split: ['month', 'shop'], filter: ['shop'], addsUp: [], first: {}, later: [], final: books,
    words: v => `${since(v)} the goods of the orders that Orders counts, divided by the number of those orders. Nothing is taken off for refunds, so it is not Net sales divided by Orders.`,
    work: (f, b, s) => { const l = placed(f, b, s); return { top: l.reduce((n, o) => n + o.goods, 0), under: l.length }; }, ruler: () => 'Not Net sales divided by Orders: refunds are not taken off' },
  { measure: 'margin', name: 'Margin', unit: 'USD', owner: MARTIN, buildsOn: ['net_sales'], reads: ['orders', 'payments', 'refunds', 'product_costs'], roles: ['finance'], split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: ['month', 'shop', 'type', 'product'], first: {}, later: [], final: books,
    words: v => `${since(v)} Net sales, less what the goods cost us on the day of the order. The cost is for all orders of the period except test, canceled and unpaid, so the second house of an exchange is in it. When goods come back, their cost stays.`,
    work: margin, ruler: () => 'Net sales less what the goods cost us' },
  { measure: 'margin_rate', name: 'Margin rate', unit: 'percent', owner: MARTIN, buildsOn: ['margin', 'net_sales'], reads: ['orders', 'payments', 'refunds', 'product_costs'], roles: ['finance'], split: ['month', 'shop', 'type', 'product'], filter: ['shop', 'type', 'product'], addsUp: [], first: {}, later: [], final: books,
    words: v => `${since(v)} Margin divided by Net sales, in percent. If Net sales are zero or less, there is no rate.`,
    work: (f, b, s) => { const under = net(f, b, s).top; return { top: margin(f, b, s).top, under: Math.max(0, under) }; }, ruler: () => 'Margin in percent of Net sales' },
];
export const ENTRY = Object.fromEntries(ENTRIES.map(e => [e.measure, e])) as Record<Measure, Entry>;
export const isMeasure = (x: string): x is Measure => Object.hasOwn(ENTRY, x);
export const ORDER_KINDS: readonly OrderKind[] = ['canceled', 'exchange', 'staff', 'test', 'unpaid'];
/** The versions of December 8. */
export const written = (): Book => Object.fromEntries(ENTRIES.map(e => [e.measure, [{ version: 1, from: FROM, settings: e.first }, ...e.later.map((l, i) => ({ version: i + 2, ...l }))]])) as Book;
