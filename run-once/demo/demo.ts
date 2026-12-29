// Drag the second in which the power goes, and see what three ways of keeping a list make of it.
import { THINGS, afterward, before, ours } from './morning.ts';
import type { Answer, Outcome, Thing } from './morning.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};
const clock = (s: number, seconds = true): string => { const t = 7 * 3600 + Math.round(s); return `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}${seconds ? `:${String(t % 60).padStart(2, '0')}` : ''}`; };
const FROM = -10, TO = 40, BACK = [1, 4, 30, 55, 65, 180] as const;
const plural = (n: number, what: string): string => `${n === 0 ? 'no' : n === 1 ? 'one' : n === 2 ? 'two' : n} ${n === 1 ? what : what === 'switch' ? 'switches' : `${what}s`}`;

/** Is it good, bad, or honest? For a lamp, twice is no harm. */
function verdict(t: Thing, o: Outcome): 'good' | 'bad' | 'open' {
  const n = o.acted.length, late = t.id === 'insulin' && o.acted.some(a => a > 3600);
  if (late || (n > 1 && !['lamp', 'text'].includes(t.id))) return 'bad';
  if (o.says === 'unsure') return 'open';
  if (o.says === 'done') return n > 0 ? 'good' : 'bad';
  return n === 0 ? 'open' : 'bad';
}

/** What has come of the answer. `cap`: he had had it before somebody asked. */
export function ending(answer: Answer, cap: boolean, acted: readonly number[], paper = false): string {
  if (paper && answer === 'by-hand') return 'So the machine leaves it at that. One shot. A list that does not ask would have given him a second one now.';
  if (answer === 'by-hand') return cap ? 'There was a cap, so that makes two. The list believes the person who has looked.' : acted.at(-1)! > 3600 ? 'You gave it yourself, more than an hour late. That is for you to decide, and the machine leaves it at that. One shot.' : 'You gave it yourself, and the machine leaves it at that. One shot.';
  if (answer === 'yes') return cap ? 'Nothing more is given. One shot.' : 'He did not get it, and the list believes you. A person can be wrong, too.';
  if (acted.length === (cap ? 1 : 0)) return cap ? 'There is a cap, and you said no. It is too late for another shot, so nothing happens. This time.' : 'It is more than an hour late. Nothing is given now, the list says "missed", and the bell rings.';
  return cap ? 'That makes two. The list believes the person who has looked.' : `The shot is given now, at ${clock(acted.at(-1)!, false)}. One shot.`;
}
function mount(root: HTMLElement) {
  root.classList.add('ro');
  let cut = 9, back = 1, answer: Answer | null = null, drawer = false;
  const slider = h('input', { type: 'range', min: String(FROM), max: String(TO), step: '1', value: String(cut), 'data-k': 'cut', 'aria-label': 'The second in which the power goes', input: e => { cut = Number((e.target as HTMLInputElement).value); answer = null; drawer = false; draw(); } }) as HTMLInputElement;
  const when = h('b', { class: 'ro-when' }), means = h('span', {}), line = h('div', { class: 'ro-line' }), table = h('div', { class: 'ro-table' }), ask = h('div', { class: 'ro-ask', 'aria-live': 'polite' }), diary = h('ol', { class: 'ro-diary' });
  const choose = h('select', { 'data-k': 'back', change: e => { back = Number((e.target as HTMLSelectElement).value); answer = null; drawer = false; draw(); } }, ...BACK.map((m, i) => h('option', { value: String(i), selected: i === back }, `${m === 1 ? 'a minute' : m < 60 ? `${m} minutes` : m === 65 ? 'an hour and five minutes' : 'three hours'} later`)));
  root.replaceChildren(
    h('div', { class: 'ro-top' }, h('p', { class: 'ro-cut' }, 'The power goes at ', when, ' ', means), h('label', {}, 'and it is back ', choose)),
    h('div', { class: 'ro-drag' }, line, slider),
    table, h('div', { class: 'ro-two' }, ask, h('div', {}, h('h3', {}, 'What our list has written down about the insulin'), diary)));

  function draw() {
    const insulin = THINGS[0]!, off = Math.max(cut, FROM) + BACK[back]! * 60, power = { cut, back: off }, x = (s: number) => `${((s - FROM) / (TO - FROM)) * 100}%`;
    when.textContent = clock(cut);
    means.textContent = cut <= 0 ? 'before anything has begun' : cut <= insulin.acts ? 'after the start, before the shot' : cut <= insulin.says ? 'after the shot, before the machine has said so' : 'when everything is over';
    const mark = (s: number, text: string, k: string) => { const el = h('span', { class: `ro-mark ${k}` }, text); el.style.left = x(s); return el; };
    const gone = h('i', { class: 'ro-gone' }); gone.style.left = x(cut);
    line.replaceChildren(gone, mark(0, 'it begins', 'a'), mark(insulin.acts, 'the shot', 'b'), mark(insulin.says, 'it says "done"', 'c'));

    const o = ours(insulin, power, answer), open = ours(insulin, power, null);
    /** What Mags has given by hand is in the dog, whatever list is on the wall. The two that do not ask give theirs on top of it. */ const more = (t: Thing, x: Outcome): Outcome => (t === insulin && open.paper && answer === 'by-hand' ? { ...x, acted: [o.acted[0]!, ...x.acted] } : x);
    const cell = (t: Thing, o: Outcome, name: string) => {
      const v = verdict(t, o), n = o.acted.length, late = t.id === 'insulin' && o.acted.some(a => a > 3600);
      return h('td', { 'data-v': v, 'data-name': name }, h('b', {}, `${plural(n, t.what)}${late ? `, ${n > 1 ? 'the last one ' : ''}at ${clock(o.acted.at(-1)!, false)}` : ''}`), h('span', {}, o.says === 'done' ? (n === 0 ? 'the list says "done"' : 'done') : o.says === 'missed' ? 'the list says "missed"' : 'the list says "nobody knows"'));
    };
    const heads = ['Ticks it off afterward', 'Ticks it off before', 'Ours'];
    table.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, h('th', {}), ...heads.map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, ...THINGS.map(t => h('tr', {}, h('th', { scope: 'row' }, t.name), cell(t, more(t, afterward(t, power)), heads[0]!), cell(t, more(t, before(t, power)), heads[1]!), cell(t, ours(t, power, t === insulin ? answer : null), heads[2]!))))));

    const cap = open.acted.length > 0, reply = (say: Answer, label: string) => drawer && h('button', { type: 'button', 'data-k': say, 'aria-pressed': String(answer === say), click: () => { answer = say; draw(); } }, label);
    ask.replaceChildren(...(open.question
      ? [h('h3', {}, 'It asks'), h('p', {}, open.question),
        open.paper ? h('p', { class: 'ro-buttons' }, h('button', { type: 'button', 'data-k': 'by-hand', 'aria-pressed': String(answer === 'by-hand'), click: () => { answer = 'by-hand'; draw(); } }, 'Yes, Mags gave it by hand'), h('button', { type: 'button', 'data-k': 'no', 'aria-pressed': String(answer === 'no'), click: () => { answer = 'no'; draw(); } }, 'No, nobody has'))
          : h('p', { class: 'ro-buttons' }, !drawer && h('button', { type: 'button', 'data-k': 'drawer', click: () => { drawer = true; draw(); } }, 'Look in the drawer'), reply('yes', 'Yes, he got it'), reply('no', 'No, he did not'), reply('by-hand', 'No, so I gave it by hand')),
        h('p', { class: 'ro-seen' }, open.paper ? 'You are Dale. The computer was dark, and somebody may have been faster.' : !drawer ? 'You are Dale. It is early, and you are alone in the kitchen.' : cap ? 'There is a cap, with a 7 on it.' : 'The drawer is empty.'),
        answer !== null && h('p', { class: 'ro-end', 'data-v': (answer === 'yes') === cap && !(answer === 'by-hand' && o.acted.at(-1)! > 3600) ? 'good' : 'bad' }, ending(answer, cap, o.acted, open.paper))]
      : [h('h3', {}, 'Nobody is asked'), h('p', {}, o.bell ? `The bell rings. ${o.bell}.` : o.says === 'done' ? 'The list knows what has happened. Nobody has to get up.' : '')]).filter((c): c is HTMLElement => !!c));
    diary.replaceChildren(...o.diary.map(d => h('li', {}, h('b', {}, clock(d.at)), ` ${d.text}`)));
  }
  draw();
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="run-once"]')) mount(el);
