// One line is fourteen months of messages. Break the reading, then see what is left when space is short.
import { ALSO, cardFor, EARLIER, LAST_DAY, lastThatFit, NOW, OVER, type Card, type Quote } from '../src/card.ts';
import { grade, validOn, type Graded, type Question } from '../src/exam.ts';
import { fetchAll, type Reading } from '../src/fetch.ts';
import type { Marks } from '../src/marks.ts';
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

/** What the seal says is dangerous stands out: filling to 1.5, and a third press. */
const DANGEROUS = /(fill up until the needle is on 1\.5, not higher\.|Then press once\.)/;
const mark = (line: string) => h('p', {}, ...line.split(DANGEROUS).map((part, i) => (i % 2 ? h('mark', {}, part) : part)));

function mount(root: HTMLElement) {
  root.classList.add('lc');
  const on = new Set<string>(), still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let reading: Reading | null = null, space = 2000, busy = false, again = false, picked: number | null = null;

  // ---- the line: one tick per message
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', `0 0 ${ALL.length} 68`); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('aria-hidden', 'true');
  const ticks = ALL.map(m => { const p = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement; p.setAttribute('d', `M${m.n - .5} 30 h1`); svg.append(p); return p; });
  const tail = document.createElementNS(svg.namespaceURI, 'path') as SVGPathElement; tail.setAttribute('class', 'usual'); svg.append(tail);
  const legend = h('ul', { class: 'lc-legend' }), log = h('ul', { class: 'lc-log' }), verdict = h('p', { class: 'lc-verdict', role: 'status' });
  const months = h('div', { class: 'lc-months', 'aria-hidden': 'true' }, h('span', {}, nice(ALL[0]!.at)), h('span', {}, nice(ALL.at(-1)!.at)));
  const read = h('button', { type: 'button', class: 'lc-main', click: () => void run() }, 'Read it again');
  const faults = h('fieldset', { class: 'lc-faults' }, h('legend', {}, h('b', {}, 'Break the reading.'), ' Tick one or more. It starts again at once.'), ...FAULTS.map(([id, label]) => h('label', {}, h('input', { type: 'checkbox', 'data-k': id, change: e => { (e.target as HTMLInputElement).checked ? on.add(id) : on.delete(id); void run(); } }), h('span', {}, label))));

  // ---- the card
  const amount = h('output', { for: 'lc-space' });
  const slider = h('input', { type: 'range', id: 'lc-space', min: '400', max: '4000', step: '100', value: String(space), input: e => { space = Number((e.target as HTMLInputElement).value); draw(); } });
  const card = h('section', { class: 'lc-card', 'aria-label': 'The card', tabindex: '0' }), usual = h('section', { class: 'lc-card lc-usual', 'aria-label': 'The usual way', tabindex: '0' }), exam = h('section', { class: 'lc-exam', 'aria-label': 'The sealed questions' });
  /** A box that scrolls has to say so. The button goes away at the end. */
  const box = (inside: HTMLElement) => {
    const more = h('button', { type: 'button', class: 'lc-more', click: () => inside.scrollBy({ top: inside.clientHeight * .8, behavior: still ? 'auto' : 'smooth' }) }, 'Scroll for more');
    const look = () => { more.hidden = inside.scrollTop + inside.clientHeight >= inside.scrollHeight - 40; };
    inside.addEventListener('scroll', look, { passive: true });
    new MutationObserver(look).observe(inside, { childList: true });
    return h('div', { class: 'lc-box' }, inside, more);
  };
  const replies = h('section', { class: 'lc-replies', 'aria-label': 'Two answers to Nadia' }, h('h3', {}, 'Two answers to Nadia'), h('p', { class: 'lc-note' }, 'Two agents played Jonas. All that each of them had was one of the two texts above, both with 2,000 words.'),
    h('div', {}, ...DATA.replies.map((r, i) => h('article', { 'data-bad': String(i === 1) }, h('h4', {}, i ? 'Written from the last messages' : 'Written from our card'), ...r.message.split(/\n+/).map(mark), h('p', { class: 'lc-next' }, h('b', {}, 'And then: '), r.next)))),
    h('p', { class: 'lc-why' }, 'The two marked sentences can hurt somebody. Marta allows 1.0 bar at the most, because of a leaking clamp under the floor. And Nadia has already pressed twice: after a third time, unburnt gas can go off with a bang. Both messages are months old. Another agent, who had read everything and did not know which answer came from where, would send the first one and not the second.'));
  root.replaceChildren(faults, h('div', { class: 'lc-line' }, svg, months), legend, verdict, log, h('div', { class: 'lc-space' }, h('label', { for: 'lc-space' }, 'Words you have room for'), amount, slider), h('p', { class: 'lc-note' }, `The whole conversation has ${DATA.words.toLocaleString('en-US')}.`), h('div', { class: 'lc-two' }, box(card), box(usual)), replies, exam);
  faults.append(read);

  async function run() {
    if (busy) { again = true; return; }
    busy = true; again = false; read.setAttribute('disabled', ''); root.dataset['busy'] = 'true';
    for (const t of ticks) t.setAttribute('class', '');
    log.replaceChildren(); verdict.textContent = 'Reading …';
    const faults = Object.assign({}, ...FAULTS.filter(([id]) => on.has(id)).map(f => f[2])) as Faults;
    const pause = (ms: number) => new Promise<void>(r => setTimeout(r, still ? 0 : ms));
    const slow = new StandIn(ALL, SIZE, faults), page = slow.page.bind(slow);
    slow.page = async c => { await pause(70); return page(c); };
    const r = await fetchAll(slow, { wait: () => pause(60), watch: p => { for (const m of p.messages) ticks[m.n - 1]!.setAttribute('class', 'got'); } });
    for (const m of r.messages) ticks[m.n - 1]!.setAttribute('class', 'got');
    busy = false;
    // Somebody changed the faults while we were reading. What we have now belongs to the old ones.
    if (again) return void run();
    reading = r; read.removeAttribute('disabled'); root.dataset['busy'] = 'false';
    const lost = r.holes.reduce((n, x) => n + x.to - x.from + 1, 0);
    verdict.dataset['ok'] = String(r.complete);
    verdict.textContent = r.complete ? `All ${r.messages.length} messages are here, and the numbers prove it.` : `${lost} of ${r.newest} messages are missing. The first and the last one are right, so nobody would have noticed.`;
    log.replaceChildren(...r.log.map(l => h('li', {}, l + '.')));
    draw();
  }

  const quote = (q: Quote, cls = '', word = '') => h('blockquote', { class: cls, 'data-id': q.id }, h('p', {}, word && h('span', {}, word), q.text), h('footer', {}, `${q.who}, ${q.day}`));
  function drawCard(c: Card) {
    const parts: Child[] = [h('h3', {}, 'Our card'), h('p', { class: 'lc-note' }, `${c.words.toLocaleString('en-US')} words. ${c.over ? 'Longer than the room you gave: the important things need it, and they are never dropped.' : `The first ${c.first} are for tonight, the rest is there to look things up.`}`),
      ...c.warnings.map(w => h('p', { class: 'lc-warn' }, w)),
      c.waiting.length > 0 && h('div', {}, h('h4', {}, 'Waiting for an answer'), ...c.waiting.map(q => quote(q))),
      c.earlier.length > 0 && h('div', {}, h('h4', {}, c.waiting.length ? EARLIER : LAST_DAY), ...c.earlier.map(q => quote(q))),
      ...c.sections.map(s => h('div', { class: s.title === NOW ? 'lc-now' : '' }, h('h4', {}, s.title), ...s.lines.map(l => h('div', { class: 'lc-item', 'data-against': String(!!l.against && s.title !== OVER) }, ...l.with.map(q => quote(q, 'before', 'before: ')), quote(l.quote), l.against && quote(l.against, 'after', 'later: '), l.note && h('p', { class: 'lc-ask' }, l.note))), s.also.length > 0 && h('div', { class: 'lc-also' }, h('p', {}, ALSO), h('ul', {}, ...s.also.map(q => h('li', {}, `${q.who}: ${q.text}`)))))),
      c.latest.length > 0 && h('div', {}, h('h4', {}, 'Latest'), ...c.latest.map(q => quote(q))),
      c.cut.length > 0 && h('p', { class: 'lc-note' }, `Not shown: ${c.cut.join(', ')}.`),
      c.readUpTo && h('p', { class: 'lc-note' }, `Read up to message ${c.readUpTo.n}, ${nice(c.readUpTo.at)}.`)];
    card.replaceChildren(...parts.filter((x): x is Node => x instanceof Node));
  }

  function draw() {
    if (!reading) return;
    const r = reading;
    const c = cardFor(r, READERS, { words: space }, ALL.at(-1)!.at.slice(0, 10)), last = lastThatFit(r.messages, { words: Math.max(space, c.words) });
    amount.textContent = `${space.toLocaleString('en-US')} words`;
    tail.setAttribute('d', last.length ? `M${last[0]!.n - 1} 64 H${ALL.length}` : '');
    const shown = new Set(c.shown), kept = new Set(last.map(q => q.id));
    ticks.forEach((t, i) => { const got = r.messages.some(m => m.n === i + 1); t.setAttribute('class', !got ? 'lost' : shown.has(ALL[i]!.id) ? 'kept' : 'got'); });
    legend.replaceChildren(h('li', { class: 'tick' }, `On our card: ${shown.size} messages`), h('li', { class: 'bar' }, `The last messages, with the same room: ${last.length}, back to ${last[0]?.day ?? 'nowhere'}`), ...(r.complete ? [] : [h('li', { class: 'gap' }, 'Missing')]));
    drawCard(c);
    usual.replaceChildren(h('h3', {}, 'The usual way'), h('p', { class: 'lc-note' }, 'The last messages that fit into the same room, and nothing else.'), ...last.map(q => quote(q)));
    drawExam(c, last, kept);
  }

  function drawExam(c: Card, last: Quote[], kept: Set<string>) {
    if (!SEAL.text) { exam.replaceChildren(h('h3', {}, '24 sealed questions'), h('p', { class: 'lc-note' }, 'Their author has sealed them. They will be here when the seal is open.')); return; }
    const questions = (JSON.parse(SEAL.text) as { questions: Question[] }).questions;
    const ours = grade(questions, c.shown, validOn(c)), theirs = grade(questions, kept, kept), n = (g: Graded[]) => g.filter(x => x.result === 'answered').length;
    const said = (k: number, id: number) => { const a = SEAL.answers[k]?.answers.find(x => x.id === id); return a ? h('p', { 'data-grade': a.grade }, h('b', {}, `${k ? 'From the last messages' : 'From our card'}, ${a.grade}: `), a.answer) : null; };
    exam.replaceChildren(h('h3', {}, `${questions.length} sealed questions`), h('p', { class: 'lc-score', role: 'status' }, h('b', {}, String(n(ours))), ' have their answer on our card, ', h('b', {}, String(n(theirs))), ' in the last messages.'),
      h('p', { class: 'lc-note' }, 'This count moves with the room you give above. It only checks whether the right message is there. Open a question to see what two agents really answered, when all they had was one of the two texts, with 2,000 words.'),
      h('ol', {}, ...questions.map((q, i) => h('li', {}, h('button', { type: 'button', 'data-k': `q${i + 1}`, 'aria-expanded': String(picked === i), click: () => { picked = picked === i ? null : i; draw(); } }, q.q),
        h('span', { 'data-ok': String(ours[i]!.result === 'answered') }, `our card: ${ours[i]!.result}`), h('span', { 'data-ok': String(theirs[i]!.result === 'answered') }, `last messages: ${theirs[i]!.result}`),
        picked === i && h('div', { class: 'lc-answer' }, h('p', {}, h('b', {}, 'Under the seal: '), q.a), said(0, q.id), said(1, q.id))))));
  }
  void run();
}

for (const el of document.querySelectorAll<HTMLElement>('[data-demo="long-conversation"]')) mount(el);
