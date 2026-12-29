// A person and an agent at the two ends of one line. Both ask the real program, here in the browser, and get the same bytes.
import type { Measure, OrderKind, Who } from '../world/types.ts';
import { ask, explain, planned } from '../src/answer.ts';
import type { Asked } from '../src/answer.ts';
import type { Facts, Order } from '../src/facts.ts';
import { ENTRY, written } from '../src/measures.ts';
import type { Book } from '../src/measures.ts';
import { plus } from '../src/tables.ts';
import { DATA } from './data.ts';

const START = '2024-12-01', KINDS: OrderKind[] = ['canceled', 'exchange', 'staff', 'test', 'unpaid'];
type Packed = { today: string; asOf: string; recordsFrom: string; missing: { table: string; from: string; to: string }[]; products: [string, string][]; staff: string[][]; old: number[]; orders: [number, number, number, number, number, number, number, number[], number[]][]; refunds: [number, number, number, number, number][] };
export function unpack(d: Packed): Facts {
  const days = new Map<number, string>(), day = (n: number): string => (n < 0 ? '' : days.get(n) ?? days.set(n, plus(START, n)).get(n)!), pairs = (l: number[], n: number): number[][] => Array.from({ length: l.length / n }, (_, i) => l.slice(i * n, i * n + n));
  const orders = d.orders.map(([shop, on, kinds, person, discount, promised, back, parcels, items], i): Order => { const l = pairs(items, 5).map(([sku, quantity, goods, pieces, cost], no) => ({ no: String(no), sku: d.products[sku!]![0], type: d.products[sku!]![1], quantity: quantity!, goods: goods!, pieces: pieces!, cost: cost! })); return { id: String(i), shop: shop ? 'barn' : 'online', day: day(on), at: '', kinds: new Set(KINDS.filter((_, k) => (kinds >> k) & 1)), person: person < 0 ? null : String(person), items: l, discount, goods: l.reduce((n, x) => n + x.goods, 0) - discount, promised: day(promised), parcels: pairs(parcels, 2).map(([s, e]) => ({ shipped: day(s!), delivered: day(e!) })), back: back < 0 ? null : day(back) }; });
  return { holes: [], orders, byId: new Map(orders.map(o => [o.id, o])), old: new Set(d.old.map(String)), tables: { today: d.today, asOf: d.asOf, recordsFrom: d.recordsFrom, broken: new Set<string>(), missing: d.missing, products: new Map(d.products.map(([s, type]) => [s, { type, pieces: 1 }])), staff: d.staff.map(([id, kind, name, role, from, to, worksFor]) => ({ id, kind, name, role, from, to, worksFor, email: '' })), refunds: d.refunds.map(([o, line, goods, all, on]) => ({ order: String(o), line: line < 0 ? '' : String(line), goods, all, day: day(on) })) } as unknown as Facts['tables'] };
}

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
/** Who stands at the two ends: a person, and the agent that works for this person. Philippa has none. */
export const PAIRS: readonly { person: Who; says: string; agent: Who }[] = [
  { person: { kind: 'person', name: 'Philippa Ternwood', role: 'founder' }, says: 'runs the place', agent: { kind: 'agent', name: 'Nutcracker', role: 'finance' } },
  { person: { kind: 'person', name: 'Wren Abernathy', role: 'sales' }, says: 'sales', agent: { kind: 'agent', name: 'Magpie', role: 'sales' } },
  { person: { kind: 'person', name: 'Jay Holloway', role: 'warehouse' }, says: 'warehouse', agent: { kind: 'agent', name: 'Woodpecker', role: 'warehouse' } },
  { person: { kind: 'person', name: 'Martin Crake', role: 'finance' }, says: 'finance', agent: { kind: 'agent', name: 'Nutcracker', role: 'finance' } },
];
/** November 2026, as three departments have reported it. From world/reports. */
const REPORTS = [['Wren, sales', 110, 19, 'She counts what came in and what somebody asked to send back, by the date in the shop’s table.'], ['Jay, warehouse', 87, 15, 'He counts what the carrier took, and every box that stood at his door again.'], ['Martin, finance', 104, 21, 'He counts what reached the bank, and what left it.']] as const;
export const PERIODS: readonly [string, Asked['period']][] = [['November 2026', { from: '2026-11-01', to: '2026-11-30' }], ['October 2026', { from: '2026-10-01', to: '2026-10-31' }], ['December 2026, so far', { from: '2026-12-01', to: '2026-12-31' }], ['January to October 2026', { from: '2026-01-01', to: '2026-10-31' }], ['The year 2026', { from: '2026-01-01', to: '2026-12-31' }], ['The year 2025', { from: '2025-01-01', to: '2025-12-31' }], ['August 2025', { from: '2025-08-01', to: '2025-08-31' }]];
const MEASURES: Measure[] = ['returned_orders', 'return_rate', 'orders', 'on_time_rate', 'net_sales', 'margin'];

/** Both years with the rulers that people have agreed on, or both with the same one. */
export function years(f: Facts, b: Book, measure: 'return_rate' | 'on_time_rate', one: boolean): [number, number] {
  const book: Book = one ? { ...b, [measure]: [{ version: 1, from: '2025-01-01', settings: b[measure].at(-1)!.settings }] } : b, of = (from: string, to: string): number => { const a = ask(f, book, { measure, period: { from, to }, split: null, filter: {}, who: null }, PAIRS[0]!.person); return 'value' in a ? a.value : NaN; };
  return measure === 'return_rate' ? [of('2025-01-01', '2025-12-31'), of('2026-01-01', '2026-12-31')] : [of('2025-11-01', '2025-11-30'), of('2026-11-01', '2026-11-30')];
}

function mount(root: HTMLElement): void {
  root.classList.add('sn'); const f = unpack(DATA as Packed), b = written(); let pair = 0, measure: Measure = 'returned_orders', period = 0, one = false, plan = false, all = false, which: 'return_rate' | 'on_time_rate' = 'return_rate';
  /** What the owner of the return rate could decide this evening. */ const later: Book = { ...b, return_rate: [...b.return_rate, { version: 3, from: '2027-01-01', settings: { windowDays: 60 } }] };
  const people = h('div', { class: 'sn-people' }), left = h('div', { class: 'sn-end' }), right = h('div', { class: 'sn-end sn-agent' }), line = h('div', { class: 'sn-answer', role: 'status' }), bytes = h('div', { class: 'sn-bytes' }), means = h('details', { class: 'sn-means' }), soon = h('div', { class: 'sn-planned' }), ruler = h('div', { class: 'sn-ruler' });
  const pick = (label: string, key: string, options: readonly string[], now: number, set: (i: number) => void) => h('label', {}, h('span', {}, label), h('select', { 'data-k': key, change: e => { set(Number((e.target as HTMLSelectElement).value)); draw(); } }, ...options.map((o, i) => h('option', { value: String(i), selected: i === now }, o))));
  const draw = (): void => {
    const p = PAIRS[pair]!, now = plan ? later : b, q: Asked = { measure, period: PERIODS[period]![1], split: null, filter: {}, who: null }, a = ask(f, now, q, p.person), other = ask(f, now, q, p.agent), same = JSON.stringify(a) === JSON.stringify(other), yes = 'value' in a ? (a as typeof a & { say: string }) : null;
    people.replaceChildren(...PAIRS.map((x, i) => h('button', { type: 'button', 'data-k': `who-${i}`, 'aria-pressed': String(i === pair), click: () => { pair = i; draw(); } }, x.person.name.split(' ')[0]!, h('small', {}, x.says))));
    left.replaceChildren(h('b', {}, p.person.name), h('span', {}, `a person, ${p.person.role === 'founder' ? 'on a phone in the barn' : p.person.role === 'warehouse' ? 'in the warehouse' : `in ${p.person.role}`}`)); right.replaceChildren(h('b', {}, p.agent.name), h('span', {}, pair === 0 ? 'an AI agent. It works for Martin' : `an AI agent. It works for ${p.person.name.split(' ')[0]}`));
    // The whole line is the same for everybody. The number and whether it can change are what somebody reads in a barn, and the rest is for a chair.
    const told = yes ? yes.say.split(/(?<=\.) (?=[A-Z])/) : [], big = told.findIndex(x => /is final/.test(x)) + 1; line.replaceChildren(h('p', { class: yes ? 'sn-say' : 'sn-say sn-no' }, yes ? told.slice(0, big).join(' ') : `No. ${(a as { words: string }).words}`), ...(told.length > big ? [h('p', { class: 'sn-rest' }, told.slice(big).join(' '))] : []));
    const coming = planned(f, now, measure); soon.replaceChildren(...(measure === 'return_rate' ? [h('label', { class: 'sn-one' }, h('input', { type: 'checkbox', 'data-k': 'plan', checked: plan, change: ev => { plan = (ev.target as HTMLInputElement).checked; draw(); } }), h('span', {}, 'Phoebe plans 60 days from January 1 on'))] : []), ...(coming ? [h('p', { class: 'sn-soon' }, `${coming} The line above has not changed by a single character.`)] : []));
    bytes.replaceChildren(h('p', {}, same ? h('b', {}, `${JSON.stringify(a).length} characters, and all of them the same.`) : h('b', {}, 'Not the same, and that is right.'), same ? ' This is the line that both of them get:' : ` ${p.agent.name} works for finance and gets a number. ${p.person.name.split(' ')[0]} does not get to see it, not even here. This is the line for ${p.person.name.split(' ')[0]}:`), h('pre', { tabindex: '0', 'data-all': String(all) }, JSON.stringify(a, null, 1)), h('button', { type: 'button', 'data-k': 'all', click: () => { all = !all; draw(); } }, all ? 'Show less' : `Show all ${JSON.stringify(a, null, 1).split('\n').length} rows of it`));
    const e = explain(b, measure) as { owner: string; versions: { version: number; words: string }[] }; means.replaceChildren(h('summary', { 'data-k': 'means' }, `What does “${ENTRY[measure].name}” mean?`), ...e.versions.map(v => h('p', {}, v.words)), h('p', {}, `It belongs to ${e.owner}. Nobody else can change it.`));
    const [x, y] = years(f, b, which, one), top = Math.max(x, y, 20), bar = (v: number, label: string) => h('div', { class: 'sn-bar' }, h('span', {}, label), h('i', {}), h('b', {}, `${v} percent`)), bars = which === 'return_rate' ? [bar(x, '2025'), bar(y, '2026')] : [bar(x, 'Nov 2025'), bar(y, 'Nov 2026')]; for (const [i, v] of [x, y].entries()) (bars[i]!.children[1] as HTMLElement).style.width = `${(v / top) * 100}%`;
    const words = which === 'return_rate' ? (one ? 'Both years with 45 days: nothing has happened.' : '2025 was measured with 30 days, 2026 with 45. Both numbers are right, and next to each other they say something that is not true.') : one ? 'Both with “delivered”: from 58 to 50. That is worse, but it is not the fall that everybody saw.' : 'In 2025 on time meant shipped, now it means delivered. In April this cost somebody in the warehouse her Saturdays.';
    ruler.replaceChildren(h('p', { class: 'sn-buttons' }, h('button', { type: 'button', 'data-k': 'rate', 'aria-pressed': String(which === 'return_rate'), click: () => { which = 'return_rate'; draw(); } }, 'Return rate'), h('button', { type: 'button', 'data-k': 'time', 'aria-pressed': String(which === 'on_time_rate'), click: () => { which = 'on_time_rate'; draw(); } }, 'On time')), h('label', { class: 'sn-one' }, h('input', { type: 'checkbox', 'data-k': 'one', checked: one, change: ev => { one = (ev.target as HTMLInputElement).checked; draw(); } }), h('span', {}, 'Measure both with the ruler of today')), ...bars, h('p', { class: 'sn-words' }, words));
  };
  root.replaceChildren(
    h('section', {}, h('h3', {}, 'How many orders came back in November?'), h('table', { class: 'sn-three' }, h('thead', {}, h('tr', {}, h('th', {}), h('th', { scope: 'col' }, 'Orders'), h('th', { scope: 'col' }, 'Came back'))), h('tbody', {}, ...REPORTS.map(([who, n, back, why]) => h('tr', {}, h('th', { scope: 'row' }, who, h('small', {}, why)), h('td', {}, String(n)), h('td', {}, String(back))))))),
    h('section', {}, h('h3', {}, 'Now everybody asks at the same door'), people, h('div', { class: 'sn-ask' }, pick('asks for', 'measure', MEASURES.map(m => ENTRY[m].name), 0, i => { measure = MEASURES[i]!; }), pick('for', 'period', PERIODS.map(([n]) => n), 0, i => { period = i; })), h('div', { class: 'sn-line' }, left, right), line, soon, means, bytes),
    h('section', {}, h('h3', {}, 'Two right numbers can say something wrong'), ruler));
  draw();
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="same-number"]')) mount(el);
