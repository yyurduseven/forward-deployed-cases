// My own solution. It knows only what stands in the open folder: contract.md, decisions.md and the tables.
// One place reads the tables, one place defines the measures, one place answers. Whoever asks gets there by the same way.
import { appendFileSync, closeSync, existsSync, openSync, readdirSync, readFileSync, rmSync, statSync, writeSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const DATA = process.env['GABLE_DATA'] ?? join(process.cwd(), 'world', 'data'), STATE = process.env['GABLE_STATE'] ?? '';

// ---- no ----
const NO = {
  bad_question: 'I cannot read this question. The contract says how one looks.',
  who_are_you: 'You are not on the list of the staff today, or not in this role.',
  unknown_measure: 'There is no such measure. Ask for the list.',
  not_for_you: 'Your role may not see this, or not in this much detail.',
  not_that_way: 'This measure cannot be split or filtered like that.',
  unknown_value: 'There is no such shop, type or product. Ask for the list.',
  before_records: 'Our records begin on January 1, 2025. This period begins earlier.',
  not_yet: 'This period has not begun.',
  days_missing: 'Some days of a table that this measure needs did not arrive. A number would be too low, and nobody would see it.',
  whole_months_only: 'Outside finance, money is there for whole months only.',
  too_small: 'Too few orders stand behind this. The number would tell what single customers paid.',
  nothing_to_count: 'There is nothing to count here, so there is no rate and no average. That is not zero.',
  not_yours: 'Only the owner of a measure can change it, in person.',
  bad_setting: 'This measure has no such setting, or it cannot have this value.',
  too_late: 'A change begins tomorrow at the earliest, and after the last change that is already there.',
};
type Reason = keyof typeof NO;
class No extends Error { reason: Reason; constructor(reason: Reason) { super(reason); this.reason = reason; } }
const need = (ok: unknown, reason: Reason): void => { if (!ok) throw new No(reason); };

// ---- days ----
type Day = string;
let zone = 'America/Boise';
let clock: Intl.DateTimeFormat | undefined;
const dayAt = (moment: string): Day => (clock ??= new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' })).format(new Date(moment));
const plus = (day: Day, n: number): Day => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const apart = (a: Day, b: Day): number => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
const isDay = (x: unknown): x is Day => typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().slice(0, 10) === x;
const lastOf = (month: string): Day => plus(plus(`${month}-28`, 4).slice(0, 8) + '01', -1);
const monthsIn = (from: Day, to: Day): string[] => { const out: string[] = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = plus(lastOf(m), 1).slice(0, 7)) out.push(m); return out; };

// ---- tables ----
type Row = Record<string, string>;
const parse = (text: string): Row[] => {
  const rows: string[][] = [[]];
  let field = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c !== '"') field += c; else if (text[i + 1] === '"') { field += '"'; i++; } else quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1)!.push(field); field = ''; }
    else if (c === '\n') { rows.at(-1)!.push(field); field = ''; rows.push([]); }
    else if (c !== '\r') field += c;
  }
  if (field) rows.at(-1)!.push(field);
  const [head, ...rest] = rows.filter(r => r.length > 1);
  return rest.map(r => Object.fromEntries(head!.map((h, i) => [h, r[i] ?? ''])));
};
const table = (name: string): Row[] => parse(readFileSync(join(DATA, `${name}.csv`), 'utf8'));
/** Two rows with the same id: the one that was written later counts. */
const latest = (rows: Row[], id: string): Row[] => { const by = new Map<string, Row>(); for (const r of rows) { const old = by.get(r[id]!); if (!old || Date.parse(r['written_at']!) > Date.parse(old['written_at']!)) by.set(r[id]!, r); } return [...by.values()]; };
const cents = (text: string): number => Math.round(Number(text.replace(/[$,\s]/g, '')) * 100);
const clean = (text: string): string => text.trim().toLowerCase();

type Kind = 'canceled' | 'exchange' | 'staff' | 'test' | 'unpaid';
type Line = { sku: string; type: string; qty: number; pieces: number; goods: number; cost: number };
type Sale = {
  id: string; shop: string; day: Day; moment: number; customer: string | null; kinds: Set<Kind>; lines: Line[]; off: number; promised: Day | null;
  parcels: { shipped: Day; delivered: Day | null }[]; back: Day | null; refunds: { day: Day; line: Line | null; goods: number; all: number }[];
};
type StaffRow = { id: string; kind: string; name: string; role: string; email: string; from: Day; to: Day; boss: string };
type World = { asOf: string; today: Day; records: Day; missing: { table: string; from: Day; to: Day }[]; staff: StaffRow[]; sales: Sale[]; known: Set<string>; values: Record<'shop' | 'type' | 'product', string[]>; typeOf: Map<string, string> };

const readExport = (): { asOf: string; today: Day; records: Day; missing: World['missing'] } => {
  const e = JSON.parse(readFileSync(join(DATA, 'export.json'), 'utf8')) as { zone: string; takenAt: string; recordsFrom: Day; missing: World['missing'] };
  zone = e.zone;
  return { asOf: e.takenAt, today: dayAt(e.takenAt), records: e.recordsFrom, missing: e.missing ?? [] };
};
const readStaff = (): StaffRow[] => table('staff').map(r => ({ id: r['staff_id']!, kind: r['kind']!, name: r['name']!, role: r['role']!, email: clean(r['email']!), from: r['from']!, to: r['to'] || '9999-12-31', boss: r['works_for']! }));

/** In a long conversation the tables are read again only when one of them is another one. */
let kept: { stamp: string; world: World } | undefined;
const load = (): World => {
  const stamp = readdirSync(DATA).sort().map(f => { const s = statSync(join(DATA, f)); return `${f} ${s.size} ${s.mtimeMs} ${s.ino}`; }).join();
  if (kept?.stamp !== stamp) kept = { stamp, world: read() };
  return kept.world;
};
const read = (): World => {
  const about = readExport(), staff = readStaff();
  // people: rows that belong together
  const up = new Map<string, string>(), top = (id: string): string => { let x = id; while ((up.get(x) ?? x) !== x) x = up.get(x)!; return x; }, join2 = (a: string, b: string): void => { up.set(top(a), top(b)); };
  const customers = table('customers'), byMail = new Map<string, string>();
  for (const c of customers) up.set(c['customer_id']!, c['customer_id']!);
  for (const c of customers) {
    const id = c['customer_id']!, mail = clean(c['email']!);
    if (c['same_as']) join2(id, c['same_as']);
    if (mail) { const other = byMail.get(mail); if (other) join2(id, other); else byMail.set(mail, id); }
  }
  const known = new Set<string>(), worked = new Map<string, StaffRow[]>();
  for (const c of customers) {
    const who = top(c['customer_id']!), mail = clean(c['email']!);
    if (c['since']! < about.records) known.add(who);
    if (mail) worked.set(who, [...(worked.get(who) ?? []), ...staff.filter(s => s.email === mail)]);
  }
  const products = new Map(table('products').map(p => [p['sku']!, { type: clean(p['type']!), pieces: Number(p['pieces']) }])), costs = table('product_costs');
  const costOn = (sku: string, day: Day): number => cents(costs.filter(c => c['sku'] === sku && c['from']! <= day).sort((a, b) => a['from']! < b['from']! ? 1 : -1)[0]?.['cost'] ?? '0');
  const group = (rows: Row[]): Map<string, Row[]> => { const by = new Map<string, Row[]>(); for (const r of rows) { const k = r['order_id']!; const list = by.get(k); if (list) list.push(r); else by.set(k, [r]); } return by; };
  const lines = group(table('order_lines')), pays = group(latest(table('payments'), 'payment_id')), refunds = group(latest(table('refunds'), 'refund_id')), returns = group(latest(table('returns'), 'return_id'));
  const shipments = group(latest(readFileSync(join(DATA, 'shipments.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => { const r = JSON.parse(l) as Row; return { ...r, order_id: r['order']! }; }), 'parcel'));
  const sales = latest(table('orders'), 'order_id').map((o): Sale => {
    const id = o['order_id']!, day = dayAt(o['placed_at']!), customer = o['customer_id'] ? top(o['customer_id']) : null, kinds = new Set<Kind>();
    if (o['tags']!.split('|').some(t => clean(t) === 'test')) kinds.add('test');
    if (o['canceled_at']) kinds.add('canceled');
    if (o['replaces']) kinds.add('exchange');
    else if (!pays.get(id)?.some(p => p['state'] === 'ok')) kinds.add('unpaid');
    if (customer && worked.get(customer)?.some(s => s.from <= day && day <= s.to)) kinds.add('staff');
    const byNo = new Map((lines.get(id) ?? []).map((l): [string, Line] => {
      const sku = l['sku']!, p = products.get(sku)!, qty = Number(l['quantity']);
      return [l['line_no']!, { sku, type: p.type, qty, pieces: qty * p.pieces, goods: qty * cents(l['unit_price']!) - cents(l['discount']!), cost: qty * costOn(sku, day) }];
    }));
    const back = (returns.get(id) ?? []).filter(r => r['received_at'] && r['reason'] !== 'undeliverable').map(r => r['received_at']!.slice(0, 10)).sort()[0] ?? null;
    return {
      id, shop: o['shop']!, day, moment: Date.parse(o['placed_at']!), customer, kinds, lines: [...byNo.values()], off: cents(o['discount']!), promised: o['promised_on'] || null, back,
      parcels: (shipments.get(id) ?? []).filter(p => p['state'] !== 'void').map(p => ({ shipped: dayAt(p['shipped']!), delivered: p['delivered'] ? dayAt(p['delivered']) : null })),
      refunds: (refunds.get(id) ?? []).filter(r => r['state'] === 'paid').map(r => ({ day: dayAt(r['at']!), line: byNo.get(r['line_no']!) ?? null, goods: cents(r['goods']!), all: cents(r['goods']!) + cents(r['shipping']!) + cents(r['tax']!) })),
    };
  });
  return { ...about, staff, sales, known, values: { shop: ['barn', 'online'], type: ['bath', 'extra', 'feeder', 'house'], product: [...products.keys()].sort() }, typeOf: new Map([...products].map(([k, v]) => [k, v.type])) };
};

// ---- the measures ----
type Settings = { leaveOut?: Kind[]; windowDays?: number; judgedBy?: string; graceDays?: number };
type Version = { version: number; from: Day; settings: Settings; words: string };
type Rules = (measure: string, day: Day) => Settings;
/** One thing that is counted: when, where, what of, whose. `n` is what it adds. */
type Bit = { day: Day; shop: string; line?: Pick<Line, 'sku' | 'type'> | null | undefined; key?: string; n: number };
type Counted = { above: Bit[]; below?: Bit[] };
type Way = 'sum' | 'different' | 'middle' | 'share' | 'ratio' | 'mean';
type Def = {
  id: string; name: string; unit: string; owner: string; on: string[]; way: Way; roles?: string[]; splits: string[]; filters: string[]; adds: string[]; reads: string[]; final: (last: Day, rules: Rules) => Day;
  loose?: true; history: [Day, Settings][]; words: (s: Settings) => string; count: (w: World, rules: Rules) => Counted;
};
const ALL = ['month', 'shop', 'type', 'product'], F = ['shop', 'type', 'product'], START = '2025-01-01', after = (n: number) => (last: Day): Day => plus(last, n), tenth = (last: Day): Day => `${plus(lastOf(last.slice(0, 7)), 1).slice(0, 8)}10`;
const counts = (o: Sale, rules: Rules): boolean => !rules('orders', o.day).leaveOut!.some(k => o.kinds.has(k)), none = (o: Sale, ...kinds: Kind[]): boolean => !kinds.some(k => o.kinds.has(k));
const inOrders = (w: World, rules: Rules, key: (o: Sale) => string | null): Bit[] => w.sales.filter(o => counts(o, rules) && key(o) !== null).flatMap(o => [{ day: o.day, shop: o.shop, key: key(o)!, n: 1 }, ...o.lines.filter(l => l.qty > 0).map(l => ({ day: o.day, shop: o.shop, line: l, key: key(o)!, n: 1 }))]);
const netSales = (w: World): Bit[] => w.sales.flatMap(o => [
  ...none(o, 'test', 'canceled', 'unpaid', 'exchange') ? [...o.lines.map(l => ({ day: o.day, shop: o.shop, line: l, n: l.goods })), { day: o.day, shop: o.shop, line: null, n: -o.off }] : [],
  ...none(o, 'test', 'canceled') ? o.refunds.map(r => ({ day: r.day, shop: o.shop, line: r.line, n: -r.goods })) : [],
]);
const margin = (w: World): Bit[] => [...netSales(w), ...w.sales.filter(o => none(o, 'test', 'canceled', 'unpaid')).flatMap(o => o.lines.map(l => ({ day: o.day, shop: o.shop, line: l, n: -l.cost })))];
const MONEY = ['orders', 'payments', 'refunds'], named = (kinds: string[]): string => kinds.length ? `Left out: ${kinds.join(', ')}.` : 'Nothing is left out.';

const defs: Def[] = [
  { id: 'orders', name: 'Orders', unit: 'orders', owner: 'Wren Abernathy', on: [], way: 'different', splits: ALL, filters: F, adds: ['month', 'shop'], reads: ['orders', 'payments'], final: after(14),
    history: [[START, { leaveOut: ['canceled', 'exchange', 'test', 'unpaid'] }], ['2026-07-01', { leaveOut: ['canceled', 'exchange', 'staff', 'test', 'unpaid'] }]],
    words: s => `Orders on the day they were placed. ${named(s.leaveOut!)}`, count: (w, r) => ({ above: inOrders(w, r, o => o.id) }) },
  { id: 'pieces', name: 'Pieces', unit: 'pieces', owner: 'Wren Abernathy', on: ['orders'], way: 'sum', splits: ALL, filters: F, adds: ALL, reads: ['orders', 'payments'], final: after(14), history: [[START, {}]],
    words: () => 'The things in the boxes, for orders counted by Orders. A set of six is six. What comes back is not taken off.', count: (w, r) => ({ above: w.sales.filter(o => counts(o, r)).flatMap(o => o.lines.map(l => ({ day: o.day, shop: o.shop, line: l, n: l.pieces }))) }) },
  { id: 'customers', name: 'Customers', unit: 'customers', owner: 'Wren Abernathy', on: ['orders'], way: 'different', splits: ALL, filters: F, adds: [], reads: ['orders', 'payments'], final: after(14), history: [[START, {}]],
    words: () => 'People with at least one order counted by Orders, each of them once. Walk-ins without a name are not in it.', count: (w, r) => ({ above: inOrders(w, r, o => o.customer) }) },
  { id: 'new_customers', name: 'New customers', unit: 'customers', owner: 'Wren Abernathy', on: ['orders'], way: 'sum', splits: ['month', 'shop'], filters: ['shop'], adds: ['month', 'shop'], reads: ['orders', 'payments'], final: after(14), history: [[START, {}]],
    words: () => 'People whose very first order counted by Orders is in the period. Whoever we knew before the records began is never new.',
    count: (w, r) => { const first = new Map<string, Sale>(); for (const o of w.sales) if (o.customer && !w.known.has(o.customer) && counts(o, r) && o.moment < (first.get(o.customer)?.moment ?? Infinity)) first.set(o.customer, o); return { above: [...first.values()].map(o => ({ day: o.day, shop: o.shop, n: 1 })) }; } },
  { id: 'returned_orders', name: 'Orders that came back', unit: 'orders', owner: 'Phoebe Larkin', on: ['orders'], way: 'sum', splits: ['month', 'shop'], filters: ['shop'], adds: ['month', 'shop'], reads: ['orders', 'payments', 'returns'], final: after(10), history: [[START, {}]],
    words: () => 'Orders counted by Orders, on the day the first piece came back to one of our desks. Each of them once, whenever it was bought. Parcels the carrier could not deliver are not in it.', count: (w, r) => ({ above: w.sales.filter(o => o.back && counts(o, r)).map(o => ({ day: o.back!, shop: o.shop, n: 1 })) }) },
  { id: 'return_rate', name: 'Return rate', unit: 'percent', owner: 'Phoebe Larkin', on: ['orders'], way: 'share', splits: ['month', 'shop'], filters: ['shop'], adds: [], reads: ['orders', 'payments', 'returns'], final: (last, r) => plus(last, r('return_rate', last).windowDays! + 1),
    history: [[START, { windowDays: 30 }], ['2026-01-01', { windowDays: 45 }]], words: s => `Of the orders placed in the period and counted by Orders, the share that came back within ${s.windowDays} days of the order. Orders that still have time are left out.`,
    count: (w, r) => { const ripe = w.sales.filter(o => counts(o, r) && plus(o.day, r('return_rate', o.day).windowDays!) < w.today), bit = (o: Sale): Bit => ({ day: o.day, shop: o.shop, n: 1 }); return { below: ripe.map(bit), above: ripe.filter(o => o.back && apart(o.day, o.back) <= r('return_rate', o.day).windowDays!).map(bit) }; } },
  { id: 'on_time_rate', name: 'On time', unit: 'percent', owner: 'Jay Holloway', on: [], way: 'share', splits: ['month'], filters: [], adds: [], reads: ['orders', 'payments', 'shipments'], final: after(14),
    history: [[START, { judgedBy: 'shipped', graceDays: 0 }], ['2026-04-01', { judgedBy: 'delivered', graceDays: 0 }]], words: s => `Of the orders promised for a day in the period, the share for which every parcel was ${s.judgedBy === 'shipped' ? 'shipped, that is handed to the carrier,' : 'delivered'} by that day, with a grace of ${s.graceDays} days. Not there yet is late.`,
    count: (w, r) => {
      const due = w.sales.filter(o => o.promised && none(o, 'test', 'canceled', 'unpaid') && plus(o.promised, r('on_time_rate', o.promised).graceDays!) < w.today), bit = (o: Sale): Bit => ({ day: o.promised!, shop: o.shop, n: 1 });
      return { below: due.map(bit), above: due.filter(o => { const s = r('on_time_rate', o.promised!), by = plus(o.promised!, s.graceDays!); return o.parcels.length > 0 && o.parcels.every(p => { const d = s.judgedBy === 'shipped' ? p.shipped : p.delivered; return d !== null && d <= by; }); }).map(bit) };
    } },
  { id: 'days_to_ship', name: 'Days to ship', unit: 'days', owner: 'Jay Holloway', on: [], way: 'middle', splits: ['month'], filters: [], adds: [], reads: ['orders', 'payments', 'shipments'], final: after(7), history: [[START, {}]],
    words: () => 'The day of the order to the day its first parcel was handed to the carrier. The one in the middle, not the average. Counted when it was handed over.', count: w => ({ above: w.sales.filter(o => none(o, 'test', 'canceled', 'unpaid') && o.parcels.length).map(o => { const day = o.parcels.map(p => p.shipped).sort()[0]!; return { day, shop: o.shop, n: apart(o.day, day) }; }) }) },
  { id: 'net_sales', name: 'Net sales', unit: 'USD', owner: 'Martin Crake', on: [], way: 'sum', roles: ['finance', 'sales', 'founder'], splits: ALL, filters: F, adds: ALL, reads: MONEY, loose: true, final: tenth, history: [[START, {}]],
    words: () => 'What customers paid for the goods of the orders of the period, without shipping and tax, less the goods we gave money back for in the period. Staff orders are in it. Test, canceled, unpaid and exchange orders are not.', count: w => ({ above: netSales(w) }) },
  { id: 'refunded', name: 'Refunded', unit: 'USD', owner: 'Martin Crake', on: [], way: 'sum', roles: ['finance', 'care'], splits: ['month', 'shop'], filters: ['shop'], adds: ['month', 'shop'], reads: MONEY, final: tenth, history: [[START, {}]],
    words: () => 'All money that went back to customers in the period: goods, shipping and tax, also for canceled orders. Not for test orders.', count: w => ({ above: w.sales.filter(o => none(o, 'test')).flatMap(o => o.refunds.map(r => ({ day: r.day, shop: o.shop, key: o.id, n: r.all }))) }) },
  { id: 'average_order', name: 'Average order', unit: 'USD', owner: 'Martin Crake', on: ['orders'], way: 'mean', roles: ['finance'], splits: ['month', 'shop'], filters: ['shop'], adds: [], reads: ['orders', 'payments'], final: tenth, history: [[START, {}]],
    words: () => 'The goods of the orders counted by Orders, divided by their number. Refunds are not taken off.', count: (w, r) => { const o = w.sales.filter(x => counts(x, r)); return { above: o.map(x => ({ day: x.day, shop: x.shop, n: x.lines.reduce((n, l) => n + l.goods, -x.off) })), below: o.map(x => ({ day: x.day, shop: x.shop, n: 1 })) }; } },
  { id: 'margin', name: 'Margin', unit: 'USD', owner: 'Martin Crake', on: ['net_sales'], way: 'sum', roles: ['finance'], splits: ALL, filters: F, adds: ALL, reads: MONEY, loose: true, final: tenth, history: [[START, {}]],
    words: () => 'Net sales, less what the goods cost us on the day of the order. Exchanged houses cost us too. What comes back is not worth anything again.', count: w => ({ above: margin(w) }) },
  { id: 'margin_rate', name: 'Margin rate', unit: 'percent', owner: 'Martin Crake', on: ['margin', 'net_sales'], way: 'ratio', roles: ['finance'], splits: ALL, filters: F, adds: [], reads: MONEY, final: tenth, history: [[START, {}]],
    words: () => 'Margin divided by Net sales. One division, at the very end.', count: w => ({ above: margin(w), below: netSales(w) }) },
];
const byId = new Map(defs.map(d => [d.id, d]));
const total = (bits: Bit[]): number => bits.reduce((n, b) => n + b.n, 0);
/** One number out of what was counted. This is the only place that adds, divides and rounds. */
const settle = (d: Def, above: Bit[], below: Bit[]): number | null => {
  switch (d.way) {
    case 'sum': return d.unit === 'USD' ? total(above) / 100 + 0 : total(above);
    case 'different': return new Set(above.map(b => b.key)).size;
    case 'middle': { const n = above.map(b => b.n).sort((a, b) => a - b), k = n.length / 2; return n.length ? (n[Math.ceil(k) - 1]! + n[Math.floor(k)]!) / 2 : null; }
    case 'share': case 'ratio': return total(below) > 0 ? Math.round(total(above) * 1000 / total(below)) / 10 + 0 : null;
    case 'mean': return total(below) > 0 ? Math.round(total(above) / total(below)) / 100 : null;
  }
};

// ---- definitions that were changed ----
const CHANGES = join(STATE, 'changes.jsonl'), ASKED = join(STATE, 'asked.jsonl');
const linesOf = <T>(file: string): T[] => existsSync(file) ? readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as T) : [];
const versionsOf = (d: Def): Version[] => {
  const all: [Day, Settings][] = [...d.history, ...linesOf<{ measure: string; from: Day; settings: Settings }>(CHANGES).filter(c => c.measure === d.id).map((c): [Day, Settings] => [c.from, c.settings])];
  return all.map(([from, settings], i) => ({ version: i + 1, from, settings, words: `${d.name}, version ${i + 1}, from ${from} on: ${d.words(settings)}` }));
};
const book = (): Map<string, Version[]> => new Map(defs.map(d => [d.id, versionsOf(d)]));
const rulesOf = (all: Map<string, Version[]>): Rules => (measure, day) => { const v = all.get(measure)!; return (v.findLast(x => x.from <= day) ?? v[0]!).settings; };

// ---- who asks ----
type Who = { kind: string; name: string; role: string };
const isWho = (x: unknown): x is Who => typeof x === 'object' && x !== null && Object.keys(x).sort().join() === 'kind,name,role' && Object.values(x).every(v => typeof v === 'string');
/** The roles that have to agree: one for a person, two for an agent. `null` if nobody like that works here today. */
const rolesOf = (who: Who, staff: StaffRow[], today: Day): string[] | null => {
  const now = staff.filter(s => s.from <= today && today <= s.to), me = now.find(s => s.kind === who.kind && s.name === who.name && s.role === who.role);
  if (!me) return null;
  if (me.kind === 'person') return [me.role];
  const boss = now.find(s => s.id === me.boss);
  return boss ? [me.role, boss.role] : null;
};
const may = (d: Def, roles: string[]): boolean => roles.every(r => !d.roles || d.roles.includes(r));
const inFull = (d: Def, roles: string[]): boolean => !d.roles || roles.every(r => r === 'finance');
const splitsFor = (d: Def, roles: string[]): string[] => inFull(d, roles) ? d.splits : d.splits.filter(s => s === 'month' || s === 'shop');
const filtersFor = (d: Def, roles: string[]): string[] => inFull(d, roles) ? d.filters : d.filters.filter(s => s === 'shop');

// ---- one answer ----
const readPeriod = (p: unknown): { from: Day; to: Day } => {
  need(typeof p === 'object' && p !== null, 'bad_question');
  const o = p as Record<string, unknown>, keys = Object.keys(o).sort().join(), text = (k: string, re: RegExp): string => { need(typeof o[k] === 'string' && re.test(o[k] as string), 'bad_question'); return o[k] as string; };
  if (keys === 'month') { const m = text('month', /^\d{4}-(0[1-9]|1[0-2])$/); return { from: `${m}-01`, to: lastOf(m) }; }
  if (keys === 'quarter') { const q = text('quarter', /^\d{4}-Q[1-4]$/), last = Number(q[6]) * 3, m = (n: number): string => `${q.slice(0, 4)}-${String(n).padStart(2, '0')}`; return { from: `${m(last - 2)}-01`, to: lastOf(m(last)) }; }
  if (keys === 'year') { const y = text('year', /^\d{4}$/); return { from: `${y}-01-01`, to: `${y}-12-31` }; }
  need(keys === 'from,to' && isDay(o['from']) && isDay(o['to']) && o['from'] <= o['to'], 'bad_question');
  return { from: o['from'] as Day, to: o['to'] as Day };
};
type Asked = { measure: string | null; who: Who | null };
const answer = (raw: unknown, note: Asked): object => {
  const known = ['measure', 'period', 'split', 'filter', 'said', 'who'];
  need(typeof raw === 'object' && raw !== null && !Array.isArray(raw), 'bad_question');
  const q = raw as Record<string, unknown>, about = readExport(), roles = isWho(q['who']) ? rolesOf(q['who'], readStaff(), about.today) : null;
  if (typeof q['measure'] === 'string' && byId.has(q['measure'])) note.measure = q['measure'];
  if (roles) note.who = q['who'] as Who;
  need(Object.keys(q).every(k => known.includes(k)) && typeof q['measure'] === 'string' && isWho(q['who']) && (q['split'] === undefined || typeof q['split'] === 'string') && (q['said'] === undefined || typeof q['said'] === 'string'), 'bad_question');
  const { from, to } = readPeriod(q['period']), asked = q['filter'] ?? {}, split = (q['split'] ?? null) as string | null;
  need(typeof asked === 'object' && !Array.isArray(asked), 'bad_question');
  const filter: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(asked).sort(([a], [b]) => F.indexOf(a) - F.indexOf(b))) { const list = Array.isArray(v) ? v : [v]; need(list.length && list.every(x => typeof x === 'string'), 'bad_question'); filter[k] = [...new Set(list as string[])].sort(); }

  need(roles, 'who_are_you');
  const d = byId.get(q['measure'] as string);
  if (!d) throw new No('unknown_measure');
  need(may(d, roles!), 'not_for_you');
  const uses = [...(split === null ? [] : [['s', split]]), ...Object.keys(filter).map(k => ['f', k])] as [string, string][];
  need(uses.every(([a, k]) => !(a === 's' ? d.splits : d.filters).includes(k) || (a === 's' ? splitsFor : filtersFor)(d, roles!).includes(k)), 'not_for_you');
  need(uses.every(([a, k]) => (a === 's' ? d.splits : d.filters).includes(k)), 'not_that_way');
  const w = load();
  need(Object.entries(filter).every(([k, v]) => v.every(x => w.values[k as 'shop'].includes(x))), 'unknown_value');
  need(from >= w.records, 'before_records');
  need(from <= w.today, 'not_yet');
  need(!w.missing.some(m => d.reads.includes(m.table) && m.from <= to && from <= m.to), 'days_missing');

  const all = book(), rules = rulesOf(all), upTo = to < w.today ? to : w.today, months = monthsIn(from, upTo);
  if (!inFull(d, roles!)) {
    need(from.endsWith('-01') && to === lastOf(to.slice(0, 7)), 'whole_months_only');
    const behind = d.id === 'refunded' ? d.count(w, rules).above : inOrders(w, rules, o => o.id), byShop = split === 'shop' || filter['shop']?.length === 1;
    for (const m of months) for (const shops of byShop ? [['barn'], ['online']] : [['barn', 'online']]) need(new Set(behind.filter(b => b.day.startsWith(m) && shops.includes(b.shop)).map(b => b.key)).size >= 5, 'too_small');
  }
  const wanted = (b: Bit): boolean => b.day >= from && b.day <= to && (!filter['shop'] || filter['shop'].includes(b.shop)) && (!filter['type'] || !!b.line && filter['type'].includes(b.line.type)) && (!filter['product'] || !!b.line && filter['product'].includes(b.line.sku));
  const c = d.count(w, rules), above = c.above.filter(wanted), below = (c.below ?? []).filter(wanted), value = settle(d, above, below);
  if (value === null) throw new No('nothing_to_count');
  const used = [d.id, ...d.on].flatMap(m => { const v = all.get(m)!; return v.filter((x, i) => x.from <= upTo && (!v[i + 1] || v[i + 1]!.from > from)).map(x => ({ tag: `${m}@${x.version}`, words: x.words })); }).sort((a, b) => a.tag < b.tag ? -1 : 1);
  let parts: object[] | undefined;
  if (split) {
    const of = (b: Bit): string | null => split === 'month' ? b.day.slice(0, 7) : split === 'shop' ? b.shop : split === 'type' ? b.line?.type ?? null : b.line?.sku ?? null;
    const names = split === 'month' ? months : split === 'shop' ? filter['shop'] ?? w.values.shop : split === 'type' ? w.values.type.filter(t => (!filter['type'] || filter['type'].includes(t)) && (!filter['product'] || filter['product'].some(p => w.typeOf.get(p) === t))) : w.values.product.filter(p => (!filter['product'] || filter['product'].includes(p)) && (!filter['type'] || filter['type'].includes(w.typeOf.get(p)!)));
    const one = (part: string, is: (b: Bit) => boolean): object => { const v = settle(d, above.filter(is), below.filter(is)); return v === null ? { part, value: null, no: 'nothing_to_count' } : { part, value: v }; };
    parts = names.map(n => one(n, b => of(b) === n));
    if (d.loose && (split === 'type' || split === 'product') && !filter['type'] && !filter['product']) parts.unshift(one('(no product)', b => !b.line));
  }
  const finalOn = d.final(to, rules);
  return { measure: d.id, value, unit: d.unit, period: { from, to }, split, filter, ...(parts ? { parts, addsUp: d.adds.includes(split!) } : {}), definitions: used.map(u => u.tag), words: used.map(u => u.words).join(' '), canChange: w.today < finalOn, finalOn, asOf: w.asOf };
};

// ---- the commands ----
const json = (text: string | undefined): unknown => { try { return JSON.parse(text ?? ''); } catch { throw new No('bad_question'); } };
const signedIn = (who: unknown): string[] => { need(isWho(who), 'bad_question'); const roles = rolesOf(who as Who, readStaff(), readExport().today); need(roles, 'who_are_you'); return roles!; };
const no = (e: unknown): { no: Reason; words: string } => { if (!(e instanceof No)) throw e; return { no: e.reason, words: NO[e.reason] }; };
const commands: Record<string, (raw: unknown) => object> = {
  ask: raw => {
    const note: Asked = { measure: null, who: null };
    let said: Reason | null = null;
    try { return answer(raw, note); } catch (e) { said = no(e).no; throw e; }
    finally { if (STATE) appendFileSync(ASKED, JSON.stringify({ ...note, no: said }) + '\n'); }
  },
  list: raw => {
    const roles = signedIn(raw), w = load();
    return { measures: defs.filter(d => may(d, roles)).map(d => ({ measure: d.id, name: d.name, unit: d.unit, splits: splitsFor(d, roles), filters: filtersFor(d, roles) })), values: w.values };
  },
  explain: raw => {
    need(typeof raw === 'string', 'bad_question');
    const [, id, , v] = /^([a-z_]+)(@([1-9]\d*))?$/.exec(raw as string) ?? [], d = byId.get(id ?? '');
    if (!d) throw new No('unknown_measure');
    const versions = versionsOf(d).filter(x => !v || x.version === Number(v));
    need(versions.length, 'unknown_measure');
    return { measure: d.id, name: d.name, unit: d.unit, owner: d.owner, buildsOn: d.on, versions };
  },
  used: raw => {
    signedIn(raw);
    const by = new Map<string, { measure: string | null; kind: string | null; name: string | null; role: string | null; answered: number; refused: number; reasons: Record<string, number> }>(), asked = linesOf<Asked & { no: Reason | null }>(ASKED);
    for (const a of asked) {
      const key = JSON.stringify([a.measure, a.who?.kind, a.who?.name, a.who?.role]), e = by.get(key) ?? { measure: a.measure, kind: a.who?.kind ?? null, name: a.who?.name ?? null, role: a.who?.role ?? null, answered: 0, refused: 0, reasons: {} };
      if (a.no) { e.refused++; e.reasons[a.no] = (e.reasons[a.no] ?? 0) + 1; } else e.answered++;
      by.set(key, e);
    }
    const order = (a: string | null, b: string | null): number => a === b ? 0 : a === null ? -1 : b === null ? 1 : a < b ? -1 : 1;
    return { used: [...by.values()].sort((a, b) => order(a.measure, b.measure) || order(a.kind, b.kind) || order(a.name, b.name) || order(a.role, b.role)), never: defs.map(d => d.id).filter(m => !asked.some(a => a.measure === m)).sort() };
  },
  define: raw => {
    need(typeof raw === 'object' && raw !== null && Object.keys(raw).sort().join() === 'from,measure,set,who', 'bad_question');
    const c = raw as { measure: unknown; from: unknown; set: Record<string, unknown>; who: Who };
    need(typeof c.measure === 'string' && isDay(c.from) && typeof c.set === 'object' && c.set !== null && !Array.isArray(c.set) && isWho(c.who), 'bad_question');
    signedIn(c.who);
    const d = byId.get(c.measure as string);
    if (!d) throw new No('unknown_measure');
    need(c.who.kind === 'person' && c.who.name === d.owner, 'not_yours');
    const whole = (x: unknown, a: number, b: number): boolean => Number.isInteger(x) && (x as number) >= a && (x as number) <= b, kinds = ['canceled', 'exchange', 'staff', 'test', 'unpaid'];
    const good: Record<string, Record<string, (x: unknown) => boolean>> = { orders: { leaveOut: x => Array.isArray(x) && x.every(k => kinds.includes(k as string)) }, return_rate: { windowDays: x => whole(x, 1, 365) }, on_time_rate: { judgedBy: x => x === 'shipped' || x === 'delivered', graceDays: x => whole(x, 0, 30) } };
    need(Object.keys(c.set).length && Object.entries(c.set).every(([k, v]) => good[d.id]?.[k]?.(v)), 'bad_setting');
    const unlock = lock();
    try {
      const last = versionsOf(d).at(-1)!, set = { ...c.set } as Settings;
      need((c.from as Day) > readExport().today && (c.from as Day) > last.from, 'too_late');
      if (set.leaveOut) set.leaveOut = [...new Set(set.leaveOut)].sort();
      appendFileSync(CHANGES, JSON.stringify({ measure: d.id, from: c.from, settings: { ...last.settings, ...set } }) + '\n');
      return { ok: true, measure: d.id, version: last.version + 1, from: c.from };
    } finally { unlock(); }
  },
};
/** Only one at a time writes a definition. A lock that somebody left behind is worth nothing after ten seconds. */
const lock = (): (() => void) => {
  const file = join(STATE, 'lock');
  for (;;) {
    try { const f = openSync(file, 'wx'); writeSync(f, String(process.pid)); closeSync(f); return () => rmSync(file, { force: true }); }
    catch { try { if (Date.now() - statSync(file).mtimeMs > 10_000) rmSync(file, { force: true }); } catch { /* gone already */ } Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); }
  }
};
const go = (command: string, raw: () => unknown): { line: string; ok: boolean } => {
  try { const f = Object.hasOwn(commands, command) ? commands[command] : undefined; if (!f) throw new No('bad_question'); return { line: JSON.stringify(f(raw())), ok: true }; }
  catch (e) { return { line: JSON.stringify(no(e)), ok: false }; }
};
const broken = Symbol('broken');

const [command = '', arg, ...more] = process.argv.slice(2);
if (command === 'tool') {
  let who: Who | null = null;
  for await (const text of createInterface({ input: process.stdin })) {
    if (!text.trim()) continue;
    let id: unknown = null, out: string;
    try {
      const m = json(text) as Record<string, unknown>;
      need(typeof m === 'object' && m !== null && !Array.isArray(m), 'bad_question');
      if (typeof m['id'] === 'string' || typeof m['id'] === 'number') id = m['id'];
      const only = (...keys: string[]): void => need(Object.keys(m).every(k => k === 'id' || k === 'do' || keys.includes(k)), 'bad_question');
      need(id !== null, 'bad_question');
      if (m['do'] === 'hello') { only('who'); need(!who, 'bad_question'); const r = go('list', () => m['who']); if (r.ok) who = m['who'] as Who; out = r.line; }
      else if (m['do'] === 'explain') { only('measure'); out = go('explain', () => m['measure']).line; }
      else if (m['do'] === 'list') { only(); need(who, 'who_are_you'); out = go('list', () => who).line; }
      else if (m['do'] === 'ask') {
        only('question');
        const q = m['question'];
        const bad = typeof q !== 'object' || q === null || Array.isArray(q) || 'who' in q;
        out = go('ask', () => bad ? { [broken]: 1, ...(who ? { who } : {}), broken: 1, ...(typeof q === 'object' && q !== null && 'measure' in q ? { measure: q.measure } : {}) } : who ? { ...q, who } : { ...q, who: { kind: '', name: '', role: '' } }).line;
      } else throw new No('bad_question');
    } catch (e) { out = JSON.stringify(no(e)); }
    process.stdout.write(`{"id":${JSON.stringify(id)},"answer":${out}}\n`);
  }
} else {
  const r = go(more.length ? '' : command, () => {
    if (command === 'explain') return arg;
    // a question that cannot be read was asked as well
    if (command === 'ask') { try { return JSON.parse(arg ?? ''); } catch { return null; } }
    return json(arg);
  });
  console.log(r.line);
  process.exitCode = r.ok ? 0 : 1;
}
