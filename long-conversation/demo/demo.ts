// One line is fourteen months of messages. Break the reading, then see what is left when space is short.
import { FIRST, lastThatFit, makeCard, NOW, OVER, type Card, type Quote } from '../src/card.ts';
import { grade, validOn, type Graded, type Question } from '../src/exam.ts';
import { fetchAll, type Reading } from '../src/fetch.ts';
import { join, today, unmarked, type Item, type Marks } from '../src/marks.ts';
import { StandIn, type Faults } from '../src/source.ts';
import { nice, type Message } from '../src/types.ts';
import { DATA } from './data.ts';
import { SEAL } from './seal.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};

const ALL = DATA.messages as Message[], READERS = DATA.marks as unknown as Marks[], SIZE = 40;
const FAULTS: [id: string, label: string, fault: Faults][] = [
  ['fail', 'Page 4 fails for good', { fails: { 4: Infinity } }],
  ['broken', 'Page 7 arrives in pieces', { broken: { 7: 2 } }],
  ['twice', 'Messages come twice', { overlap: 6 }],
  ['circle', 'The pages never end', { end: 'circle' }],
  ['gone', 'Three weeks are gone', { gone: [[161, 190]] }],
];

function mount(root: HTMLElement) {
  root.classList.add('lc');
  const on = new Set<string>(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let reading: Reading | null = null, space = 1500, busy = false, picked: number | null = null;
  const items = new Map<Reading, Item[]>();

  // ---- the line: one tick per message
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${ALL.length} 68`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const ticks = ALL.map(m => { const p = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement; p.setAttribute('d', `M${m.n - .5} 30 h1`); svg.append(p); return p; });
  const tail = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement; tail.setAttribute('class', 'usual'); svg.append(tail);
  const legend = h('p', { class: 'lc-note' }), log = h('ul', { class: 'lc-log' }), verdict = h('p', { class: 'lc-verdict', role: 'status' });
  const months = h('div', { class: 'lc-months', 'aria-hidden': 'true' }, h('span', {}, nice(ALL[0]!.at)), h('span', {}, nice(ALL.at(-1)!.at)));
  const read = h('button', { type: 'button', class: 'lc-main', click: () => void run() }, 'Read it again');
  const faults = h('fieldset', { class: 'lc-faults' }, h('legend', {}, 'Break the reading'), ...FAULTS.map(([id, label]) => h('label', {}, h('input', { type: 'checkbox', 'data-k': id, change: e => { (e.target as HTMLInputElement).checked ? on.add(id) : on.delete(id); void run(); } }), h('span', {}, label))));

  // ---- the card
  const amount = h('output', { for: 'lc-space' });
  const slider = h('input', { type: 'range', id: 'lc-space', min: '200', max: '3000', step: '100', value: String(space), input: e => { space = Number((e.target as HTMLInputElement).value); draw(); } });
  const card = h('section', { class: 'lc-card', 'aria-label': 'The card' }), usual = h('section', { class: 'lc-card lc-usual', 'aria-label': 'The usual way' }), exam = h('section', { class: 'lc-exam', 'aria-label': 'The sealed questions' });
  root.replaceChildren(faults, h('div', { class: 'lc-line' }, svg, months), verdict, log, h('div', { class: 'lc-space' }, h('label', { for: 'lc-space' }, 'Words you have room for'), amount, slider), legend, h('div', { class: 'lc-two' }, card, usual), exam);
  faults.append(read);

  async function run() {
    if (busy) return;
    busy = true; read.setAttribute('disabled', ''); root.dataset['busy'] = 'true';
    for (const t of ticks) t.setAttribute('class', '');
    log.replaceChildren(); verdict.textContent = 'Reading …';
    const faults = Object.assign({}, ...FAULTS.filter(([id]) => on.has(id)).map(f => f[2])) as Faults;
    const pause = (ms: number) => new Promise<void>(r => setTimeout(r, still ? 0 : ms));
    const slow = new StandIn(ALL, SIZE, faults), page = slow.page.bind(slow);
    slow.page = async c => { await pause(70); return page(c); };
    const r = await fetchAll(slow, { wait: () => pause(60), watch: p => { for (const m of p.messages) ticks[m.n - 1]!.setAttribute('class', 'got'); } });
    for (const m of r.messages) ticks[m.n - 1]!.setAttribute('class', 'got');
    reading = r; busy = false; read.removeAttribute('disabled'); root.dataset['busy'] = 'false';
    const lost = r.holes.reduce((n, x) => n + x.to - x.from + 1, 0);
    verdict.dataset['ok'] = String(r.complete);
    verdict.textContent = r.complete ? `All ${r.messages.length} messages are here, and the numbers prove it.` : `${lost} of ${r.newest} messages are missing. The first and the last one are right, so nobody would have noticed.`;
    log.replaceChildren(...r.log.map(l => h('li', {}, l + '.')));
    draw();
  }

  const quote = (q: Quote, cls = '') => h('blockquote', { class: cls, 'data-id': q.id }, h('p', {}, q.text), h('footer', {}, `${q.who}, ${q.day}`));
  function drawCard(c: Card) {
    const parts: Child[] = [h('h3', {}, 'Our card'), h('p', { class: 'lc-note' }, `${c.words.toLocaleString('en-US')} words. ${c.over ? 'Longer than the room you gave: the important things need it, and they are never dropped.' : `The first ${FIRST} are for tonight, the rest is there to look things up.`}`),
      ...c.warnings.map(w => h('p', { class: 'lc-warn' }, w)),
      c.waiting.length > 0 && h('div', {}, h('h4', {}, 'Waiting for an answer'), ...c.waiting.map(q => quote(q))),
      ...c.sections.map(s => h('div', { class: s.title === NOW ? 'lc-now' : '' }, h('h4', {}, s.title), ...s.lines.map(l => h('div', { class: 'lc-item', 'data-against': String(!!l.against && s.title !== OVER) }, ...l.with.map(q => quote(q, 'before')), quote(l.quote), l.against && quote(l.against, 'after'), l.note && h('p', { class: 'lc-ask' }, l.note))))),
      c.latest.length > 0 && h('div', {}, h('h4', {}, 'Latest'), ...c.latest.map(q => quote(q))),
      c.cut.length > 0 && h('p', { class: 'lc-note' }, `Not shown: ${c.cut.join(', ')}.`),
      c.readUpTo && h('p', { class: 'lc-note' }, `Read up to message ${c.readUpTo.n}, ${nice(c.readUpTo.at)}.`)];
    card.replaceChildren(...parts.filter((x): x is Node => x instanceof Node));
  }

  function draw() {
    if (!reading) return;
    const r = reading;
    if (!items.has(r)) { const have = new Set(r.messages.map(m => m.id)); items.set(r, join(r.messages, READERS.map(x => ({ marks: x.marks.filter(m => have.has(m.at)).map(m => ({ ...m, with: Object.fromEntries(Object.entries(m.with ?? {}).filter(([w]) => have.has(w))) })), endings: x.endings.filter(e => have.has(e.of) && have.has(e.by) && (!e.done || have.has(e.done))) })), today(r.messages))); }
    const mine = items.get(r)!, c = makeCard(r, mine, { unmarked: unmarked(r.messages, mine) }, { words: space }), last = lastThatFit(r.messages, { words: Math.max(space, c.words) });
    amount.textContent = `${space.toLocaleString('en-US')} words`;
    tail.setAttribute('d', last.length ? `M${last[0]!.n - 1} 64 H${ALL.length}` : '');
    const shown = new Set(c.shown), kept = new Set(last.map(q => q.id));
    ticks.forEach((t, i) => { const got = r.messages.some(m => m.n === i + 1); t.setAttribute('class', !got ? 'lost' : shown.has(ALL[i]!.id) ? 'kept' : 'got'); });
    legend.textContent = `The whole conversation has ${DATA.words.toLocaleString('en-US')} words. Tall ticks are the ${shown.size} messages that are on our card. The dark bar is the usual way: with the same room it keeps the last ${last.length} messages, back to ${last[0]?.day ?? 'nowhere'}.`;
    drawCard(c);
    usual.replaceChildren(h('h3', {}, 'The usual way'), h('p', { class: 'lc-note' }, 'The last messages that fit into the same room, and nothing else.'), ...last.map(q => quote(q)));
    drawExam(c, last, kept);
  }

  function drawExam(c: Card, last: Quote[], kept: Set<string>) {
    if (!SEAL.text) { exam.replaceChildren(h('h3', {}, '24 sealed questions'), h('p', { class: 'lc-note' }, 'Their author has sealed them. They will be here when the seal is open.')); return; }
    const questions = (JSON.parse(SEAL.text) as { questions: Question[] }).questions;
    const ours = grade(questions, c.shown, validOn(c)), theirs = grade(questions, kept, kept), n = (g: Graded[]) => g.filter(x => x.result === 'answered').length;
    exam.replaceChildren(h('h3', {}, `${questions.length} sealed questions`), h('p', { class: 'lc-score', role: 'status' }, h('b', {}, String(n(ours))), ' can be answered from our card, ', h('b', {}, String(n(theirs))), ' from the last messages.'),
      h('ol', {}, ...questions.map((q, i) => h('li', {}, h('button', { type: 'button', 'data-k': `q${i + 1}`, 'aria-expanded': String(picked === i), click: () => { picked = picked === i ? null : i; draw(); } }, q.q),
        h('span', { 'data-ok': String(ours[i]!.result === 'answered') }, `card: ${ours[i]!.result}`), h('span', { 'data-ok': String(theirs[i]!.result === 'answered') }, `last messages: ${theirs[i]!.result}`),
        picked === i && h('p', {}, q.a, ' ', q.why ?? '')))));
  }
  void run();
}

for (const el of document.querySelectorAll<HTMLElement>('[data-demo="long-conversation"]')) mount(el);
