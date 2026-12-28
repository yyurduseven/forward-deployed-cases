// Find the cause yourself: the same data, the same tools, and the seal at the end.
import { split, type Row } from '../src/drop.ts';
import { count, rate } from '../src/rates.ts';
import type { Effect } from '../src/together.ts';
import { DATA } from './data.ts';
import { SEAL } from './seal.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};

interface R extends Row { i: number; day: number; hour: number; asked: number; [column: string]: unknown }
const COLUMNS: [id: string, label: string][] = [
  ['customer', 'Customer'], ['topic', 'Topic'], ['channel', 'Channel'], ['release', 'Agent release'], ['language', 'Language'], ['region', 'Region'],
  ['evening', 'Time of day'], ['help', 'Help search used'], ['length', 'Length of the order list the agent got'],
];
const DAYS = 35, BAD = 28, SUNDAY = 27;
const WEEKDAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const date = (d: number) => { const x = new Date(Date.UTC(2026, 9, 12 + d)); return `${WEEKDAY[d % 7]} ${x.getUTCDate()} ${x.getUTCMonth() === 9 ? 'October' : 'November'}`; };
const nice = (v: string) => (v === '?' ? 'not recorded' : v.replace(/_/g, ' '));
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

function unpack(): R[] {
  const cols = Object.entries(DATA.columns) as [string, { values: string[]; rows: string }][];
  return Array.from({ length: DATA.day.length }, (_, i) => {
    const day = parseInt(DATA.day[i]!, 36), hour = parseInt(DATA.hour[i]!, 36), asked = parseInt(DATA.asked.slice(i * 2, i * 2 + 2), 36);
    const r: R = { i, day, hour, asked, at: day * 24 + hour, solved: DATA.solved[i] === '1' };
    for (const [name, c] of cols) r[name] = c.values[parseInt(c.rows[i]!, 36)];
    r['evening'] = hour >= 20 && hour < 22 ? '20:00 to 22:00' : hour >= 8 && hour < 20 ? '8:00 to 20:00' : 'night';
    r['help'] = asked & 128 ? 'yes' : 'no';
    return r;
  });
}

/** All suspects were weighed at once by src/together.ts, each with the others held still. */
const EFFECTS = DATA.effects as unknown as Record<string, Effect>;
const SUSPECTS: [name: string, label: string, touched: string][] = [
  ['welcome offer', 'The welcome offer', 'New customers since Monday'],
  ['release 3.8', 'Agent release 3.8', 'Conversations led by release 3.8'],
  ['refund limit', 'The lower refund limit', 'Refunds and damaged goods since Tuesday'],
  ['late shift', 'The late shift until 22:00', 'Conversations from 20:00 to 22:00 since Monday'],
  ['courier, north', 'Courier delays in the north', 'Region north since 6 November'],
  ['help articles', 'The shorter help articles', 'Conversations that searched the help pages since Tuesday, 14:00'],
  ['login code', 'The login code by text message', 'Account and login since 4 November'],
  ['cut lists', 'Packaging lines in the order lists', 'Conversations with an order list of exactly 8,000 characters'],
];
const points = (x: number) => (x < 0 ? `a gain of ${(-x).toFixed(1)}` : `a loss of ${x.toFixed(1)}`);

function mount(root: HTMLElement) {
  const all = unpack(), before = all.filter(r => r.day < SUNDAY), after = all.filter(r => r.day >= BAD), total = -split(before, after, () => '').change;
  let column = 'customer', filters: [string, string][] = [], tested: string | null = null, open = false, note = '', shown = 0;
  root.classList.add('fn');
  const inside = (r: R) => filters.every(([c, v]) => r[c] === v);

  const chart = h('figure', { class: 'fn-chart' }), cuts = h('section', { class: 'fn-cuts', 'aria-label': 'Cut the drop' }), talk = h('section', { class: 'fn-talk', 'aria-label': 'Read a conversation' });
  const court = h('section', { class: 'fn-court', 'aria-label': 'Test a suspect' }), seal = h('section', { class: 'fn-seal', 'aria-label': 'The seal' });
  root.replaceChildren(chart, h('div', { class: 'fn-grid' }, cuts, h('div', {}, court, talk)), seal);

  function drawChart() {
    const mine = all.filter(inside), W = 1000, H = 300, x = (d: number) => (d + .5) / DAYS * W, y = (p: number) => H - (p - .1) / .8 * H;
    const line = (rows: R[]) => {
      const pts: string[] = [];
      for (let d = 0; d < DAYS; d++) { const c = count(rows.filter(r => r.day === d)); if (c.n >= 5) pts.push(`${pts.length ? 'L' : 'M'}${x(d).toFixed(1)} ${y(rate(c)).toFixed(1)}`); }
      return pts.join(' ');
    };
    const svg = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><rect class="bad" x="${BAD / DAYS * W}" y="0" width="${7 / DAYS * W}" height="${H}"/>`
      + [.25, .5, .75].map(p => `<path class="grid" d="M0 ${y(p)} H${W}"/>`).join('') + (filters.length ? `<path class="everyone" d="${line(all)}"/>` : '') + `<path class="mine" d="${line(mine)}"/></svg>`;
    const b = count(mine.filter(r => r.day < SUNDAY)), a = count(mine.filter(r => r.day >= BAD));
    const plot = h('div', { class: 'fn-plot' }); plot.innerHTML = svg;
    plot.append(...[75, 50, 25].map(p => h('span', { class: `fn-y y${p}` }, `${p}%`)));
    const weeks = h('div', { class: 'fn-weeks', 'aria-hidden': 'true' }, ...[0, 7, 14, 21, 28].map(d => h('span', {}, date(d).slice(4).replace(/(\d+ \w{3})\w*/, '$1'))));
    const log = h('ol', { class: 'fn-log' }, ...DATA.changes.map(c => h('li', { class: `d${c.day}` }, h('button', { type: 'button', 'data-k': `log${c.day}${c.text.slice(0, 9)}`, 'aria-label': `${date(c.day)}: ${c.text}`, click: () => { note = `${date(c.day)}${c.time ? `, ${c.time}` : ''}: ${c.text}. Reported by ${c.by || 'nobody'}.`; draw(); } }))));
    chart.replaceChildren(
      h('figcaption', { role: 'status' }, h('b', {}, filters.length ? filters.map(([, v]) => nice(v)).join(', ') : 'Everyone'), b.n ? ` ${pct(rate(b))} solved without a human before, ` : ' did not exist before, ', h('b', {}, a.n ? pct(rate(a)) : 'none'), ' in the bad week'),
      plot, weeks, log, h('p', { class: 'fn-note', role: 'status' }, note || 'The dots are the company\'s change log. It is written out below.'),
      h('p', { class: 'fn-note' }, `Before is 12 October to 7 November, the bad week is shaded. Sunday 8 November is on neither side, because the first signs appear that evening. ${DATA.doubles} double rows were thrown away.`),
      Object.assign(h('details', {}, h('summary', { 'data-k': 'whole' }, `The whole change log, ${DATA.changes.length} entries`), h('ul', {}, ...DATA.changes.map(c => h('li', {}, h('b', {}, `${date(c.day)}${c.time ? `, ${c.time}` : ''}. `), `${c.text}. `, h('span', { class: 'fn-note' }, c.by || 'nobody'))))), { open: chart.querySelector('details')?.open ?? false }));
  }

  function drawCuts() {
    const b = before.filter(inside), a = after.filter(inside), s = split(b, a, r => String(r[column]));
    const cost = (p: { mix: number; worse: number }) => -(p.mix + p.worse);
    const parts = s.parts.filter(p => p.before.n + p.after.n >= 40), worst = Math.max(1, ...parts.map(p => Math.abs(cost(p))));
    cuts.replaceChildren(
      h('h3', {}, 'Cut the drop'), h('p', { class: 'fn-note fn-hint' }, 'Choose a column. Then press a group to look only at that group, here and in the curve above.'),
      h('div', { class: 'fn-chips', role: 'group', 'aria-label': 'Column' }, ...COLUMNS.map(([id, label]) => h('button', { type: 'button', 'aria-pressed': String(id === column), 'data-k': 'col' + id, click: () => { column = id; draw(); } }, label))),
      filters.length ? h('p', { class: 'fn-filters' }, 'Only: ', ...filters.map(([c, v], i) => h('button', { type: 'button', 'data-k': 'off' + c, 'aria-label': `Remove ${nice(v)}`, click: () => { filters.splice(i, 1); draw(); } }, `${nice(v)} ×`))) : '',
      b.length < 30 || a.length < 30 ? h('p', { class: 'fn-note' }, 'There is too little of this on one of the two sides, so there is nothing to compare. Remove a filter.') : h('ul', { class: 'fn-parts' }, ...parts.map(p => {
        const only = filters.some(([c, v]) => c === column && v === p.key), bar = h('i', {}); bar.style.width = `${Math.min(100, Math.abs(cost(p)) / worst * 100)}%`;
        return h('li', { 'data-down': String(cost(p) > 0) }, h('button', { type: 'button', disabled: only, 'data-k': 'part' + p.key, click: () => { filters = [...filters.filter(([c]) => c !== column), [column, p.key]]; draw(); } }, nice(p.key)),
          h('span', {}, p.before.n ? pct(rate(p.before)) : 'none', ' to ', h('b', {}, p.after.n ? pct(rate(p.after)) : 'none')), h('span', { class: 'fn-bar' }, bar),
          h('small', {}, `${pct(p.before.n / Math.max(1, b.length))} of conversations before, ${pct(p.after.n / Math.max(1, a.length))} in the bad week. ${cost(p) > 0 ? 'Costs' : 'Gains'} ${Math.abs(cost(p)).toFixed(1)} points`));
      })),
      b.length < 30 || a.length < 30 ? '' : parts.length === 1 ? h('p', { class: 'fn-mix' }, 'Only this group is left. Choose another column to look inside it.') : h('p', { class: 'fn-mix' }, `${s.change < 0 ? 'Down' : 'Up'} ${Math.abs(s.change).toFixed(1)} points here. A different mix of these groups ${s.mix < 0 ? 'cost' : 'gained'} ${Math.abs(s.mix).toFixed(1)}, ${s.worse < 0 ? 'worse results inside them cost' : 'better results inside them gained'} ${Math.abs(s.worse).toFixed(1)}.`));
  }

  function drawCourt() {
    const row = SUSPECTS.find(x => x[0] === tested), e = row && EFFECTS[row[0]]!, seen = !!e && e.low > 0;
    court.replaceChildren(h('h3', {}, 'Test a suspect'), h('p', { class: 'fn-note fn-hint' }, 'Eight things changed at about the same time. Press one to see how much of the drop it can explain.'), h('div', { class: 'fn-suspects' }, ...SUSPECTS.map(([name, label]) => h('button', { type: 'button', 'aria-pressed': String(name === tested), 'data-k': 't' + name, click: () => { tested = name; draw(); } }, label))),
      row && e ? h('div', { class: 'fn-verdict', role: 'status', 'data-hit': String(e.points > total / 2) },
        h('strong', {}, seen ? `Costs about ${e.points.toFixed(1)} of ${total.toFixed(1)} points` : 'No loss that we can see'),
        h('p', {}, `${seen ? `Likely between ${e.low.toFixed(1)} and ${e.high.toFixed(1)}` : `Somewhere between ${points(e.low)} and ${points(e.high)}`} points, with all other suspects held still. ${row[2]}: ${e.touched} in the bad week.`))
        : '');
  }

  function drawTalk() {
    const mine = DATA.transcripts.filter(t => { const r = all[t.row]!; return inside(r) && r.day >= BAD; });
    const t = mine[shown % Math.max(1, mine.length)];
    talk.replaceChildren(h('h3', {}, 'Read a conversation'), t ? h('div', {}, h('p', { class: 'fn-note' }, `${date(all[t.row]!.day)}, ${all[t.row]!.solved ? 'solved by the agent' : 'handed over to a person'}`),
      h('ol', { class: 'fn-lines' }, ...t.lines.map(l => h('li', { 'data-from': l[0]! }, h('span', { class: 'fn-vh' }, l[0] === 'c' ? 'Customer: ' : 'Agent: '), l.slice(1))))) : h('p', { class: 'fn-note' }, 'Customer service saved none from this slice.'),
      h('button', { type: 'button', 'data-k': 'next', disabled: mine.length < 2, click: () => { shown++; draw(); } }, 'Another one'));
  }

  function drawSeal() {
    seal.replaceChildren(h('h3', {}, 'The seal'), h('p', {}, 'Another agent made this data and wrote down what is really behind the drop. This fingerprint of its text was published before the diagnosis began:'),
      h('code', {}, SEAL.sha256),
      open && SEAL.text ? h('div', { class: 'fn-truth' }, SEAL.verdict ? h('p', { class: 'fn-found' }, SEAL.verdict) : null, h('pre', { tabindex: '0' }, SEAL.text), h('p', { class: 'fn-note', id: 'fn-match', role: 'status' }))
        : h('button', { type: 'button', class: 'fn-main', 'data-k': 'open', disabled: !SEAL.text, click: () => { open = true; draw(); } }, SEAL.text ? 'I have my answer. Open the seal' : 'Still sealed'));
    if (open && SEAL.text) void crypto.subtle.digest('SHA-256', new TextEncoder().encode(SEAL.text)).then(d => {
      const hex = [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join(''), p = seal.querySelector('#fn-match');
      if (p) p.textContent = hex === SEAL.sha256 ? 'Your browser has just worked out the fingerprint of this text. It matches.' : 'The fingerprint does not match. Do not believe this text.';
    });
  }

  function draw() {
    const k = (document.activeElement as HTMLElement | null)?.dataset?.['k'];
    drawChart(); drawCuts(); drawCourt(); drawTalk(); drawSeal();
    if (k && !root.contains(document.activeElement)) root.querySelector<HTMLElement>(`[data-k="${CSS.escape(k)}"]`)?.focus({ preventScroll: true });
  }
  draw();
}

for (const el of document.querySelectorAll<HTMLElement>('[data-demo="falling-number"]')) mount(el);
