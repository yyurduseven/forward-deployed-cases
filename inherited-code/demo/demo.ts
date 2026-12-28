// The code we inherited and ours, both running in this page.
import * as before from '../before/src/index.ts';
import * as now from '../src/index.ts';
import { evening, type Tick } from './evening.ts';
import { SCENES, type Lib, type Outcome, type Scene } from './scenes.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};
const svg = (tag: string, attrs: Record<string, string>) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

const MINUTES = 16, W = 640, LANE = 24, clockAt = (minute: number) => { const m = Math.floor(minute); return `${19 + Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };

/** Four connections as four lines. A line is thick while somebody holds it. */
function friday(root: HTMLElement) {
  let stop = false, running = false;
  const panel = (title: string, lib: Lib) => {
    const picture = svg('svg', { viewBox: `0 0 ${W} ${LANE * 4}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': `${title}: four connections over the evening` });
    const lanes = [0, 1, 2, 3].map(i => { const y = LANE / 2 + i * LANE; picture.append(svg('path', { d: `M0 ${y} H${W}`, class: 'ic-lane' })); const p = svg('path', { d: '', class: 'ic-held' }); picture.append(p); return { p, y, d: '' }; });
    const doors = svg('svg', { viewBox: `0 0 ${W} 18`, preserveAspectRatio: 'none', class: 'ic-doors', 'aria-hidden': 'true' }), short = svg('g', {}); picture.append(short);
    const light = h('b', { class: 'ic-light' }, 'waiting'), texts = h('b', {}, '0'), longest = h('b', {}, 'none yet'), time = h('b', {}, clockAt(0)), sum = h('p', { class: 'ic-sum', role: 'status' });
    const el = h('section', { class: 'ic-panel', 'aria-label': title }, h('h4', {}, title), h('p', { class: 'ic-label' }, 'Four connections to the database'), picture, h('p', { class: 'ic-label' }, 'The right code, typed at the door'), doors, h('div', { class: 'ic-axis', 'aria-hidden': 'true' }, h('span', {}, clockAt(0)), h('span', {}, clockAt(MINUTES))), h('dl', {}, h('div', {}, h('dt', {}, 'Time'), h('dd', {}, time)), h('div', {}, h('dt', {}, 'Door, with the right code'), h('dd', {}, light)), h('div', {}, h('dt', {}, 'Texts to one band'), h('dd', {}, texts)), h('div', {}, h('dt', {}, 'Longest use of a connection'), h('dd', {}, longest))), sum);
    const go = async () => {
      for (const l of lanes) { l.d = ''; l.p.setAttribute('d', ''); } doors.replaceChildren(); short.replaceChildren(); sum.textContent = ''; longest.textContent = 'none yet'; let last = 0, most = 0;
      const call = (minute: number, seconds: number) => {
        if (seconds > most) { most = seconds; longest.textContent = seconds < 1 ? 'less than a second' : seconds < 90 ? `${Math.round(seconds)} seconds` : `${(seconds / 60).toFixed(1)} minutes`; }
        // Too short to be seen as a bar.
        if (seconds < 20 && minute < MINUTES) short.append(svg('path', { d: `M${(minute / MINUTES * W).toFixed(1)} ${LANE / 2 - 7} v14`, class: 'ic-short' }));
      };
      const show = (t: Tick) => {
        const a = last / MINUTES * W, b = Math.min(t.minute, MINUTES) / MINUTES * W; last = t.minute;
        lanes.forEach((l, i) => { if (i < t.used) { l.d += `M${a.toFixed(1)} ${l.y} H${b.toFixed(1)}`; l.p.setAttribute('d', l.d); } });
        doors.append(svg('path', { d: `M${b.toFixed(1)} 0 v18`, class: t.door === 'red' ? 'ic-red' : 'ic-green' }));
        light.textContent = t.door === 'red' ? 'red, stays shut' : 'green, open'; light.dataset['door'] = t.door; texts.textContent = String(t.texts); time.textContent = clockAt(t.minute);
      };
      const e = await evening(lib, { minutes: MINUTES, due: 8, slowFrom: 0, slowTo: 99, watch: show, call, stop: () => stop });
      // The last try alone would say little about the evening.
      if (!stop) { light.textContent = `red ${e.red} times out of ${e.doors}`; light.dataset['door'] = e.red ? 'red' : 'green'; }
      if (!stop) sum.textContent = e.red ? `The right code was typed ${e.doors} times and got a red light ${e.red} times.` : `The right code was typed ${e.doors} times and opened every time.`;
    };
    return { el, go };
  };
  const old = panel('The code we got', before), ours = panel('Ours', now as unknown as Lib);
  const button = h('button', { type: 'button', class: 'ic-main', 'data-k': 'evening', click: async () => { if (running) return; running = true; button.setAttribute('aria-disabled', 'true'); button.textContent = 'It is running, 200 times faster'; await Promise.all([old.go(), ours.go()]); running = false; button.removeAttribute('aria-disabled'); button.textContent = 'Live through it again'; } }, 'Live through Friday evening');
  root.append(h('section', { class: 'ic-friday', 'aria-label': 'Friday evening' }, h('h3', {}, 'Friday evening, seven o\'clock'),
    h('p', {}, 'Two texts are still waiting, and six more bands play tomorrow at seven. So eight texts are due. The company that carries them delivers them and does not answer. There are four connections to the database. At the door of Mill Yard, somebody types the right code every twenty seconds.'),
    button, h('ul', { class: 'ic-legend' }, h('li', { class: 'held' }, 'connection in use'), h('li', { class: 'green' }, 'door opens'), h('li', { class: 'red' }, 'red light')),
    h('div', { class: 'ic-two' }, old.el, ours.el),
    h('p', { class: 'ic-note' }, 'Both programs really run in this page, with a small stand-in for the text company.')));
  return () => { stop = true; };
}

function faults(root: HTMLElement) {
  const list = h('ol', { class: 'ic-faults' }), results = new Map<string, [Outcome, Outcome]>();
  let open: string | null = null;
  /** One fault stays in memory and would show up in later scenes too. So every scene runs once, in order, and the price scene comes last. */
  const ready = (async () => {
    const order = [...SCENES].sort((a, b) => Number(a.id === 'price') - Number(b.id === 'price'));
    for (const s of order) results.set(s.id, [await s.run(before), await s.run(now as unknown as Lib)]);
  })();
  const column = (title: string, o: Outcome, other: Outcome) => h('div', { 'data-right': String(o.right) }, h('h4', {}, title, h('span', {}, o.right ? 'keeps the rule' : 'breaks the rule')), ...o.lines.map((l, i) => h('p', { class: l === other.lines[i] ? '' : 'differs' }, l)));
  const draw = () => {
    list.replaceChildren(...SCENES.map((s: Scene) => {
      const r = results.get(s.id), on = open === s.id;
      return h('li', { 'data-open': String(on) }, h('button', { type: 'button', 'data-k': s.id, 'aria-expanded': String(on), click: () => { open = on ? null : s.id; draw(); list.querySelector<HTMLElement>(`[data-k="${s.id}"]`)?.focus(); } }, h('b', {}, s.title), h('span', {}, s.rule)),
        on && r !== undefined && h('div', { class: 'ic-two' }, column('The code we got', r[0], r[1]), column('Ours', r[1], r[0])), on && h('p', { class: 'ic-cause' }, s.cause, ' ', h('code', {}, s.where)));
    }));
  };
  root.append(h('section', { class: 'ic-nine', 'aria-label': 'Nine faults' }, h('h3', {}, 'Nine places where the code did not keep its own rules'), h('p', {}, 'Open one, and the same story runs through both programs.'), list));
  void ready.then(() => { open = SCENES[0]!.id; draw(); });
}

function mount(root: HTMLElement) { root.classList.add('ic'); root.replaceChildren(); friday(root); faults(root); }
for (const el of document.querySelectorAll<HTMLElement>('[data-demo="inherited-code"]')) mount(el);
