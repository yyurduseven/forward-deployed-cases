// Seven sizes and one line. Left of it compact is the better box, right of it roomy. The words come from says.ts, the same as on paper.
import type { Settings } from '../world/types.ts';
import { ask, because, big, card, count, rest, shown, side } from '../src/says.ts';
import type { Card, Question, Rest, SizeLine } from '../src/says.ts';
import { DATA } from './data.ts';

export interface Plain { apart: number; freight: number }
export interface Screen { takenOn: string; settings: Settings; sizes: SizeLine[]; steps: Record<string, Plain[]>; invoice: { lines: number; judged: number; wrong: number; ask: Question[]; rest: Rest }; monday: { complete: Card; newest: Card } }
type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
const wait = DATA.settings.windowDays;
export const STEPS: readonly { name: string; says: string }[] = [
  { name: 'Count everything', says: 'Every complaint and every return, whatever is in it. The box is the one on the packing slip.' },
  { name: 'The box that the machine measured', says: "The slip says what somebody wanted to pack. The carrier's machine has seen what went out." },
  { name: 'One hurt bath, once', says: 'We read what was written. Late, wrong color and the lawn mower do not count, and one angry lady is one bath.' },
  { name: `Only baths that had their ${wait} days`, says: 'A bath that arrived last week looks healthy, because nobody has written yet.' },
  { name: 'The same baths in both boxes', says: 'One workshop hurts more baths than the other, in either box. Now each size is packed twice, in thought: all compact, and all roomy.' },
];
const LAST = STEPS.length - 1;
/** Where the dot of a size stands. The first four ways know no doubt. */
export function dot(l: SizeLine, step: number, cost: number): { value: number; low: number | null; high: number | null; pack: string } | null {
  if (step === LAST) return shown(l, cost, DATA.settings); const p = DATA.steps[l.size]![step]!, value = cost * p.apart - p.freight; return { value, low: null, high: null, pack: value > 0 ? 'roomy' : 'compact' };
}

function mount(root: HTMLElement): void {
  root.classList.add('wb'); let step = 0, cost: number = DATA.settings.hurtCost, who = 'robin', young = false;
  const list = h('div', { class: 'wb-sizes' }), how = h('div', { class: 'wb-steps' }), says = h('p', { class: 'wb-says', 'aria-live': 'polite' }), detail = h('div', { class: 'wb-detail', 'aria-live': 'polite' }), price = h('b', {}), board = h('div', { class: 'wb-card' }), key = h('p', { class: 'wb-key' });
  const slide = h('input', { type: 'range', min: '20', max: '200', step: '1', value: String(cost), 'data-k': 'cost', 'aria-label': 'What one hurt bath costs', input: e => { cost = Number((e.target as HTMLInputElement).value); draw(); } });
  const SPAN = 23, x = (v: number): number => 50 + (Math.max(-SPAN, Math.min(SPAN, v)) / SPAN) * 50;
  const draw = (): void => {
    price.textContent = `$${cost}`; says.textContent = STEPS[step]!.says; key.textContent = step === LAST ? 'The dot is what a year of baths shows. The gray bar is where the truth can be. If it touches the orange line, nobody can know. An arrow: it goes on outside the picture.' : 'The dot is what this way of counting shows. Press a size, and its line stands below.';
    how.replaceChildren(...STEPS.map((s, i) => h('button', { type: 'button', 'data-k': `step-${i}`, 'aria-pressed': String(i === step), click: () => { step = i; draw(); } }, `${i + 1}. ${s.name}`)));
    list.replaceChildren(...DATA.sizes.map(s => {
      const v = dot(s, step, cost), bar = h('i', { class: 'wb-range' }), point = h('i', { class: 'wb-dot' }); if (v?.low != null) { bar.style.left = `${x(v.low)}%`; bar.style.width = `${Math.max(0.6, x(v.high!) - x(v.low))}%`; bar.dataset['cut'] = `${v.low < -SPAN ? 'left ' : ''}${v.high! > SPAN ? 'right' : ''}`; } else bar.hidden = true; if (v) point.style.left = `${x(v.value)}%`; else point.hidden = true;
      return h('button', { type: 'button', class: 'wb-size', 'data-k': `size-${s.size}`, 'data-v': v?.pack ?? 'undecided', 'aria-pressed': String(who === s.size), click: () => { who = s.size; draw(); } }, h('span', { class: 'wb-name' }, s.size), h('span', { class: 'wb-line' }, bar, point), h('span', { class: 'wb-pack' }, !v || v.pack === 'undecided' ? 'nobody can know' : v.pack));
    }));
    const s = DATA.sizes.find(z => z.size === who)!, v = dot(s, step, cost), [first = '', ...more] = step === LAST ? because(s, cost, DATA.settings) : [`Counting like this makes ${side(v!.value)}. ${step === 0 ? 'Go on, step by step, and see if it stays there.' : ''}`];
    detail.replaceChildren(h('h4', {}, `${big(s.size)}: ${v?.pack ?? 'undecided'}`), h('p', {}, first), ...(more.length ? [h('ul', { class: 'wb-more' }, ...more.map(t => h('li', {}, t)))] : []));
    const w = young ? DATA.monday.newest : DATA.monday.complete, [days, , ...others] = card(w), hurtLine = young ? card(w)[1]!.replace(/^.*, and this/, 'This') : `That is $${Math.round(w.hurtDollars).toLocaleString('en-US')}.`;
    board.replaceChildren(h('p', { class: 'wb-buttons' }, h('button', { type: 'button', 'data-k': 'old', 'aria-pressed': String(!young), click: () => { young = false; draw(); } }, 'The last complete week'), h('button', { type: 'button', 'data-k': 'new', 'aria-pressed': String(young), click: () => { young = true; draw(); } }, 'The week that has just ended')),
      h('p', { class: 'wb-big' }, h('b', {}, String(w.hurt)), ` hurt of ${w.parcels} baths`), ...[days!, hurtLine, ...others].map(t => h('p', {}, t)));
  };
  const a = DATA.invoice;
  root.replaceChildren(
    h('section', {}, h('p', { class: 'wb-ends' }, h('span', {}, 'compact is better'), h('span', {}, 'roomy is better')), list, key, h('div', { class: 'wb-how' }, h('div', {}, how, says), h('div', {}, h('label', { class: 'wb-cost' }, h('span', {}, 'One hurt bath costs ', price), slide), detail))),
    h('section', {}, h('h3', {}, 'An invoice comes in'), h('p', {}, `${a.lines} lines from Dropwell for February. If the rule had begun on January 4, ${a.judged} baths could be judged, and ${a.wrong} went out in the other box. That makes ${count(a.ask.length, 'question')} and not ${a.wrong} accusations.`),
      h('ul', { class: 'wb-ask' }, ...a.ask.map(q => { const [say, money] = ask(q); return h('li', {}, h('b', {}, `${q.supplier}, ${q.size}: `), say, h('small', {}, money)); })), h('p', { class: 'wb-mute' }, rest(a.rest))),
    h('section', {}, h('h3', {}, 'Monday, next to the coffee machine'), board));
  draw();
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="which-box"]')) mount(el);
