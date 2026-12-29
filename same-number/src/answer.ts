// From a question to one line. The command line, the conversation with an agent and the screen all call this, and none of them calculates.
import type { Answer, FilterKey, Listing, Measure, No, Part, Question, Reason, Role, Settings, Split, Version, Who } from '../world/types.ts';
import { TYPES } from './facts.ts';
import type { Facts } from './facts.ts';
import { ENTRIES, ENTRY, Nowhere, ORDER_KINDS, counts, isMeasure, on, touches } from './measures.ts';
import type { Book, Entry, Scope, Sum, Version as Kept } from './measures.ts';
import { plus } from './tables.ts';

/** Every no has one line, always the same one, whatever was asked. It says where to go, and nothing else. */
const NO: Record<Reason, string> = {
  bad_question: 'This cannot be read as a question. contract.md shows how one looks.',
  who_are_you: 'This name is not on the list of the staff today in this role. Merle Ouzel keeps the list.',
  unknown_measure: 'There is no such measure. `list` shows the ones that there are.',
  not_for_you: 'This is money that your role may not see like that. The money is Martin Crake\'s. Ask him.',
  not_that_way: 'This measure cannot be split or filtered like that, by nobody. `list` shows what can be done.',
  unknown_value: 'There is no such shop, type or product. `list` shows how they are written.',
  before_records: 'The period begins before the records do. There is no number, not even for a part of it.',
  not_yet: 'The period has not begun.',
  days_missing: 'Some days of a table did not arrive, and the period touches them. A number without them would look normal and be wrong. Ask Merle Ouzel for the copy.',
  whole_months_only: 'Outside finance, money is only shown for whole months. For anything else ask Martin Crake.',
  too_small: 'There are too few orders in it, so it would show somebody\'s bill. Ask Martin Crake.',
  nothing_to_count: 'There is nothing to count. That is not zero.',
  not_yours: 'Only the owner changes a definition, in person. `explain` says who that is.',
  bad_setting: 'This measure has no such setting, or it cannot have this value.',
  too_late: 'A change begins tomorrow at the earliest, and after every change that is already planned.',
};
export const no = (reason: Reason): No => ({ no: reason, words: NO[reason] });
class Stop extends Error { readonly reason: Reason; constructor(reason: Reason) { super(reason); this.reason = reason; } }
const stop = (reason: Reason): never => { throw new Stop(reason); };
export const caught = <T>(what: () => T): T | No => { try { return what(); } catch (e) { if (e instanceof Stop) return no(e.reason); if (e instanceof Nowhere) return no('days_missing'); throw e; } };

// ---- reading what somebody typed

type Fields = Record<string, unknown>;
const object = (x: unknown, may: readonly string[], must: readonly string[] = may): Fields => { if (typeof x !== 'object' || x === null || Array.isArray(x)) return stop('bad_question'); const keys = Object.keys(x); if (keys.some(k => !may.includes(k)) || must.some(k => !keys.includes(k))) return stop('bad_question'); return x as Fields; };
const text = (x: unknown): string => (typeof x === 'string' ? x : stop('bad_question'));
export const isDay = (d: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d);
const lastOf = (month: string): string => { const [y, m] = month.split('-').map(Number), d = new Date(0); d.setUTCFullYear(y!, m!, 0); return d.toISOString().slice(0, 10); }, isMonth = (m: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(m);
export function readWho(x: unknown): Who { const w = object(x, ['kind', 'name', 'role']); return { kind: text(w['kind']), name: text(w['name']), role: text(w['role']) } as Who; }
function readPeriod(x: unknown): { from: string; to: string } {
  const p = object(x, ['month', 'quarter', 'year', 'from', 'to'], []), keys = Object.keys(p).sort().join();
  if (keys === 'month') { const m = text(p['month']); return isMonth(m) ? { from: `${m}-01`, to: lastOf(m) } : stop('bad_question'); }
  if (keys === 'quarter') { const q = /^(\d{4})-Q([1-4])$/.exec(text(p['quarter'])); if (!q) return stop('bad_question'); const m = Number(q[2]) * 3; return { from: `${q[1]}-${String(m - 2).padStart(2, '0')}-01`, to: lastOf(`${q[1]}-${String(m).padStart(2, '0')}`) }; }
  if (keys === 'year') { const y = text(p['year']); return /^\d{4}$/.test(y) ? { from: `${y}-01-01`, to: `${y}-12-31` } : stop('bad_question'); }
  if (keys === 'from,to') { const from = text(p['from']), to = text(p['to']); return isDay(from) && isDay(to) && from <= to ? { from, to } : stop('bad_question'); }
  return stop('bad_question');
}
interface Asked { measure: string; period: { from: string; to: string }; split: string | null; filter: Record<string, string[]>; who: Who | null }
export function readQuestion(x: unknown, whoInside = true): Asked {
  const q = object(x, ['measure', 'period', 'split', 'filter', 'said', ...(whoInside ? ['who'] : [])], ['measure', 'period', ...(whoInside ? ['who'] : [])]), filter = Object.create(null) as Record<string, string[]>; // without a prototype, so that no name is special
  if ('said' in q) text(q['said']); if ('filter' in q) { const f = q['filter']; if (typeof f !== 'object' || f === null || Array.isArray(f)) stop('bad_question'); for (const [k, v] of Object.entries(f as Fields)) { const l = Array.isArray(v) ? v.map(text) : [text(v)]; if (l.length === 0) stop('bad_question'); filter[k] = [...new Set(l)].sort(); } }
  return { measure: text(q['measure']), period: readPeriod(q['period']), split: 'split' in q ? text(q['split']) : null, filter, who: whoInside ? readWho(q['who']) : null };
}

// ---- who may see what

const MONEY_OUTSIDE: Split[] = ['month', 'shop'];
/** The roles that count for this asker today. Nobody: null. For an agent, its own and that of its person. */
export function rolesOf(f: Facts, who: Who): Role[] | null {
  const today = (s: { from: string; to: string }): boolean => s.from <= f.tables.today && (s.to === '' || f.tables.today <= s.to), rows = f.tables.staff.filter(s => s.kind === who.kind && s.name === who.name && s.role === who.role && today(s)); if (rows.length === 0) return null; if (who.kind !== 'agent') return [who.role];
  const boss = rows.flatMap(r => f.tables.staff.filter(s => s.kind === 'person' && s.id === r.worksFor && today(s))); return boss.length === 0 ? null : [who.role, ...boss.map(b => b.role as Role)];
}
export const sees = (e: Entry, roles: readonly Role[]): boolean => roles.every(r => e.roles.includes(r)), finance = (roles: readonly Role[]): boolean => roles.every(r => r === 'finance');
/** Money that somebody outside finance looks at: whole months, at most by shop. */
const narrow = (e: Entry, roles: readonly Role[]): boolean => e.unit === 'USD' && !finance(roles);
const allowed = <T extends string>(e: Entry, roles: readonly Role[], list: readonly T[]): T[] => list.filter(x => !narrow(e, roles) || (MONEY_OUTSIDE as string[]).includes(x));

export const SHOPS = ['barn', 'online'];
const values = (f: Facts, k: FilterKey): string[] => (k === 'shop' ? SHOPS : k === 'type' ? TYPES : [...f.tables.products.keys()].sort());
export const list = (f: Facts, who: Who): Listing | No => caught(() => { const roles = rolesOf(f, who) ?? stop('who_are_you'); return { measures: ENTRIES.filter(e => sees(e, roles)).map(e => ({ measure: e.measure, name: e.name, unit: e.unit, splits: allowed(e, roles, e.split), filters: allowed(e, roles, e.filter) })), values: { shop: values(f, 'shop'), type: values(f, 'type'), product: values(f, 'product') } }; });

// ---- the number

/** Up at the half: 7.25 is 7.3, and -7.25 is -7.2. In whole numbers, because 7.25 itself is not safe in a computer. */
const half = (top: number, under: number): number => Number((2n * BigInt(top) + BigInt(under)) >= 0n ? (2n * BigInt(top) + BigInt(under)) / (2n * BigInt(under)) : -((-(2n * BigInt(top) + BigInt(under)) + 2n * BigInt(under) - 1n) / (2n * BigInt(under))));
/** What a person reads, or null if there is nothing to count. */
function value(e: Entry, s: Sum): number | null { if (e.unit === 'percent') return s.under! > 0 ? half(s.top * 1000, s.under!) / 10 : null; if (e.unit === 'days') return s.under! > 0 ? s.top / s.under! : null; if (e.unit === 'USD') return s.under === undefined ? s.top / 100 : s.under > 0 ? half(s.top, s.under) / 100 : null; return s.top; }
const monthsOf = (from: string, to: string): string[] => { const out: string[] = []; for (let m = from.slice(0, 7); m <= to.slice(0, 7); m = plus(lastOf(m), 1).slice(0, 7)) out.push(m); return out; };
const cut = (s: Scope, month: string): Scope => ({ ...s, from: s.from > `${month}-01` ? s.from : `${month}-01`, to: s.to < lastOf(month) ? s.to : lastOf(month) });

/** Outside finance, a number may never come so close that it is one customer's bill. */
function tooSmall(f: Facts, b: Book, m: Measure, s: Scope, byShop: boolean): boolean {
  return monthsOf(s.from, s.to < f.tables.today ? s.to : f.tables.today).some(month => {
    const c = cut(s, month), n = (shop: string | null): number => (m === 'refunded' ? new Set(f.tables.refunds.filter(r => { const o = f.byId.get(r.order); return o && r.day >= c.from && r.day <= c.to && !o.kinds.has('test') && (shop === null || o.shop === shop); }).map(r => r.order)).size : f.orders.filter(o => o.day >= c.from && o.day <= c.to && counts(o, b) && (shop === null || o.shop === shop)).length);
    return byShop ? SHOPS.some(x => n(x) < 5) : n(null) < 5;
  });
}
const KNOWN = ['orders', 'payments', 'returns', 'shipments', 'refunds', 'product_costs', 'order_lines', 'prices', 'products', 'customers'], PRICED: Measure[] = ['net_sales', 'average_order', 'margin', 'margin_rate'];
/** Does this number depend on this table? A price that cannot be read is no reason to refuse a return rate. A table that the contract does not know is one that everybody needs. */
function reads(e: Entry, table: string, split: string | null, filter: object): boolean {
  if (e.reads.includes(table) || !KNOWN.includes(table)) return true; const byLine = split === 'type' || split === 'product' || 'type' in filter || 'product' in filter;
  return table === 'customers' ? e.measure === 'orders' || e.buildsOn.includes('orders') : table === 'prices' ? PRICED.includes(e.measure) : table === 'order_lines' ? byLine || e.measure === 'pieces' || PRICED.includes(e.measure) : table === 'products' && (byLine || e.measure === 'pieces');
}
/** Every version that was in force on at least one day of the period, of the measure itself and of what it builds on. */
const used = (f: Facts, b: Book, e: Entry, from: string, to: string): { measure: Measure; version: Version }[] => { const end = to < f.tables.today ? to : f.tables.today; return [e.measure, ...e.buildsOn].flatMap(m => b[m].filter((v, i) => (i === 0 || v.from <= end) && (b[m][i + 1] === undefined || b[m][i + 1]!.from > from)).map(v => ({ measure: m, version: { ...v, words: ENTRY[m].words(v) } }))).sort((x, y) => (`${x.measure}@${x.version.version}` < `${y.measure}@${y.version.version}` ? -1 : 1)); };

const NUMBER = new Intl.NumberFormat('en-US'), DOLLARS = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }), LONG = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long', day: 'numeric' }), MONTH = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', year: 'numeric', month: 'long' });
export const longDay = (d: string): string => LONG.format(Date.parse(`${d}T00:00:00Z`));
const span = (from: string, to: string): string => (from.endsWith('-01') && to === lastOf(from.slice(0, 7)) ? `in ${MONTH.format(Date.parse(`${from}T00:00:00Z`))}` : from.endsWith('-01-01') && to === `${from.slice(0, 4)}-12-31` ? `in ${from.slice(0, 4)}` : `from ${longDay(from)} to ${longDay(to)}`);
export const spoken = (e: Entry, v: number): string => (e.unit === 'USD' ? DOLLARS.format(v) : e.unit === 'percent' ? `${v} percent` : `${NUMBER.format(v)} ${v === 1 ? e.unit.slice(0, -1) : e.unit}`);
/** The first line, for a barn. The number comes first, because people read the first number that they see and stop. Then if it can change, how it was measured, and what it may not be compared with.
 *  It is made from the answer, its definitions and the tables, and from nothing else, so the same answer has the same line. */
function say(f: Facts, b: Book, e: Entry, a: Omit<Answer, 'words'>): string {
  const t = f.tables, { from, to } = a.period, all = used(f, b, e, from, to), of = (m: Measure): Version[] => all.filter(u => u.measure === m).map(u => u.version), own = of(e.measure), orders = e.measure === 'orders' ? [] : of('orders'), only = Object.entries(a.filter).map(([k, l]) => `${k} ${l!.join(' or ')}`).join(', '), out: string[] = [];
  const before = (day: string): string => longDay(plus(day, -1)), turn = (x: Kept, y: Kept): string => { const more = y.settings.leaveOut!.filter(k => !x.settings.leaveOut!.includes(k)), less = x.settings.leaveOut!.filter(k => !y.settings.leaveOut!.includes(k)); return [more.length ? `${more.join(' and ')} orders are left out` : '', less.length ? `${less.join(' and ')} orders count` : ''].filter(Boolean).join(', and '); };
  out.push(`${e.name} ${span(from, to)}${only ? `, only ${only}` : ''}: ${spoken(e, a.value)}${own.length > 1 ? `, measured in ${own.length === 2 ? 'two' : own.length} ways` : ''}.`, a.canChange ? `This can still change. It is final on ${longDay(a.finalOn)}.` : 'This is final.');
  if (own.length > 1) out.push(`${own.map((v, i) => (i + 1 < own.length ? `Until ${before(own[i + 1]!.from)} ${e.short!(v)}` : `from ${longDay(v.from)} on ${e.short!(v)}`)).join(', ')}. Compare it with nothing else.`); else out.push(`${e.ruler(own[0]!)}.`);
  // A new rule about which orders count moves every number that builds on it, also if it began long before.
  if (orders.length > 1) { for (const [i, v] of orders.entries()) if (i > 0 && turn(orders[i - 1]!, v)) out.push(`Since ${longDay(v.from)}, inside this period, ${turn(orders[i - 1]!, v)}.`); } else { const last = own.length === 1 && e.measure === 'orders' ? own[0]! : orders[0], old = last && last.version > 1 ? b.orders[last.version - 2]! : undefined; if (last && old && turn(old, last)) out.push(`Since ${longDay(last.from)} ${turn(old, last)}, so do not compare it with a number from before.`); }
  // Whoever bought for the first time on a day that is missing looks new on the next visit, however much later. And money for an order that is missing can be paid back at any time.
  const far = (table: string): boolean => (table === 'orders' || table === 'payments') && (e.measure === 'new_customers' || e.reads.includes('refunds') || e.measure === 'returned_orders'); if ([...t.missing, ...f.holes.filter(h => touches(e.measure, h, f, b))].some(m => reads(e, m.table, a.split, a.filter) && m.from <= plus(to, 60) && (far(m.table) || m.to >= plus(from, -60)))) out.push('Some days of a table are missing near this period or before it, and this number may need them.');
  return out.join(' ');
}
/** A change that is planned: for the screen, next to the number and never in it. */
export const planned = (f: Facts, b: Book, m: Measure): string | null => { const next = [m, ...ENTRY[m].buildsOn].flatMap(x => b[x].filter(v => v.from > f.tables.today).map(v => ({ x, v }))).sort((p, q) => (p.v.from < q.v.from ? -1 : 1))[0]; return next ? `From ${longDay(next.v.from)} on this will be measured in another way:${ENTRY[next.x].words(next.v).replace(/^From [\d-]+ on:/, '')}` : null; };

export function ask(f: Facts, b: Book, q: Asked, asker: Who | null = q.who): Answer | No {
  return caught(() => {
    const t = f.tables, roles = (asker && rolesOf(f, asker)) ?? stop('who_are_you'); if (!isMeasure(q.measure)) return stop('unknown_measure'); const e = ENTRY[q.measure], keys = Object.keys(q.filter);
    if (!sees(e, roles)) stop('not_for_you'); const wants = [...(q.split === null ? [] : [q.split]), ...keys], can = (x: string, i: number): boolean => (q.split !== null && i === 0 ? (e.split as string[]) : (e.filter as string[])).includes(x);
    if (narrow(e, roles) && wants.some((x, i) => can(x, i) && !(MONEY_OUTSIDE as string[]).includes(x))) stop('not_for_you'); if (!wants.every(can)) stop('not_that_way');
    for (const k of keys) if (!q.filter[k]!.every(v => values(f, k as FilterKey).includes(v))) stop('unknown_value');
    const { from, to } = q.period; if (from < t.recordsFrom) stop('before_records'); if (from > t.today) stop('not_yet'); // Outside finance the rule of the five orders looks at who the customers are, so there money needs them, too.
    const need = (table: string): boolean => reads(e, table, q.split, q.filter) || (table === 'customers' && narrow(e, roles) && e.measure !== 'refunded'), inside = (m: { from: string; to: string }): boolean => m.from <= to && m.to >= from; if ([...t.broken].some(need) || t.missing.some(m => need(m.table) && inside(m)) || f.holes.some(h => need(h.table) && inside(h) && touches(e.measure, h, f, b))) stop('days_missing');
    const s: Scope = { from, to, shop: q.filter['shop'], type: q.filter['type'], product: q.filter['product'] }, split = q.split as Split | null;
    if (narrow(e, roles)) { if (!from.endsWith('-01') || to !== lastOf(to.slice(0, 7))) stop('whole_months_only'); if (tooSmall(f, b, e.measure, s, split === 'shop' || s.shop?.length === 1)) stop('too_small'); }
    const whole = value(e, e.work(f, b, s)) ?? stop('nothing_to_count'), finalOn = e.final(to, b), parts: Part[] = [];
    if (split) {
      const types = (sku: string): string => t.products.get(sku)?.type ?? '', add = (part: string, x: Scope): void => { const v = value(e, e.work(f, b, x)); parts.push(v === null ? { part, value: null, no: 'nothing_to_count' } : { part, value: v }); };
      if ((split === 'type' || split === 'product') && (e.measure === 'net_sales' || e.measure === 'margin') && !s.type && !s.product) add('(no product)', { ...s, loose: true });
      if (split === 'month') for (const m of monthsOf(from, to < t.today ? to : t.today)) add(m, cut(s, m)); if (split === 'shop') for (const x of s.shop ?? SHOPS) add(x, { ...s, shop: [x] });
      if (split === 'type') for (const x of TYPES) if ((!s.type || s.type.includes(x)) && (!s.product || s.product.some(p => types(p) === x))) add(x, { ...s, type: [x] }); if (split === 'product') for (const x of values(f, 'product')) if ((!s.product || s.product.includes(x)) && (!s.type || s.type.includes(types(x)))) add(x, { ...s, product: [x] });
    }
    const own = used(f, b, e, from, to), filter = Object.fromEntries((['product', 'shop', 'type'] as const).filter(k => q.filter[k]).map(k => [k, q.filter[k]!])), a = { measure: e.measure, value: whole, unit: e.unit, period: { from, to }, split, filter, ...(split ? { parts, addsUp: e.addsUp.includes(split) } : {}), definitions: own.map(u => `${u.measure}@${u.version.version}`), canChange: t.today < finalOn, finalOn, asOf: t.asOf };
    return { ...a, words: own.map(u => u.version.words).join(' '), say: say(f, b, e, a) } as Answer;
  });
}

// ---- explain and define

export function explain(b: Book, name: string): object {
  const [m, v, more] = name.split('@'); if (m === undefined || !isMeasure(m) || more !== undefined) return no('unknown_measure'); const e = ENTRY[m], versions = b[m].filter(x => v === undefined || String(x.version) === v); if (versions.length === 0) return no('unknown_measure');
  return { measure: m, name: e.name, unit: e.unit, owner: e.owner, buildsOn: [...e.buildsOn].sort(), versions: versions.map(x => ({ version: x.version, from: x.from, settings: x.settings, words: e.words(x) })) };
}
const HOME: Record<string, Role> = { 'Wren Abernathy': 'sales', 'Phoebe Larkin': 'care', 'Jay Holloway': 'warehouse', 'Martin Crake': 'finance' };
/** The settings of the next version, or why not. It is written down by somebody else, while nobody can get between. */
export function change(f: Facts, x: unknown): { measure: Measure; from: string; set: Settings } {
  const c = object(x, ['measure', 'from', 'set', 'who']), name = text(c['measure']), from = text(c['from']), who = readWho(c['who']), set = c['set']; if (!isDay(from) || typeof set !== 'object' || set === null || Array.isArray(set)) stop('bad_question');
  if (rolesOf(f, who) === null) stop('who_are_you'); if (!isMeasure(name)) return stop('unknown_measure'); const e = ENTRY[name], same = new Set(f.tables.staff.filter(s => s.kind === 'person' && s.name === who.name).map(s => s.id));
  // Two people can have the same name. Then the owner is the one in the department that the measure belongs to.
  if (who.kind !== 'person' || who.name !== e.owner || (same.size > 1 && who.role !== HOME[e.owner])) stop('not_yours');
  const whole = (v: unknown, least: number, most: number): boolean => typeof v === 'number' && Number.isInteger(v) && v >= least && v <= most, fine: Record<string, (v: unknown) => boolean> = { leaveOut: v => Array.isArray(v) && v.every(k => (ORDER_KINDS as unknown[]).includes(k)), windowDays: v => whole(v, 1, 365), judgedBy: v => v === 'shipped' || v === 'delivered', graceDays: v => whole(v, 0, 30) }, s = set as Fields, keys = Object.keys(s);
  if (keys.length === 0 || keys.some(k => !Object.hasOwn(e.first, k) || !fine[k]!(s[k]))) stop('bad_setting'); if (from <= f.tables.today) stop('too_late');
  return { measure: name, from, set: ('leaveOut' in s ? { ...s, leaveOut: [...new Set(s['leaveOut'] as string[])].sort() } : s) as Settings };
}
export { stop };
export type { Asked, Question };
