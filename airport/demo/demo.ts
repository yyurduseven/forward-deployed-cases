// The airport, live. The same world, the same tower and the same referee as in the tests, only slow enough to watch.
import { HOLDS, HOLD_RADIUS, FINAL, STRIP, along } from '../world/airport.ts';
import type { Hold, Runway, Strip } from '../world/airport.ts';
import firstCome from '../world/first-come.ts';
import type { Command, Day, Report, Tower } from '../world/types.ts';
import { World } from '../world/world.ts';
import { judge } from '../src/judge.ts';
import { List } from '../src/list.ts';
import { Desk } from '../src/tower.ts';
import type { Line } from '../src/tower.ts';
import { DAYS } from './days.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false));
  return el;
};
const svg = (tag: string, attrs: Record<string, string>, ...kids: Element[]) => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };
const clock = (day: Day, t: number) => { const [a = 0, b = 0] = day.startsAt.split(':').map(Number), m = a * 60 + b + Math.floor(t / 60); return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
const copy = (day: Day): Day => JSON.parse(JSON.stringify(day)) as Day;
const HEADS = ['Down or gone', 'Average wait', 'Longest wait', 'Sent around', 'Rules broken'];
const WORD: Record<string, string> = { approach: 'approach', land: 'land on', 'take-off': 'take off from', line: 'go to the line of', 'go-around': 'go around', cancel: 'stop' };

const YES: Record<string, string> = { land: 'Yes, clear to land', 'take-off': 'Yes, clear for take-off', approach: 'Yes, start the approach', 'go-around': 'Yes, go around' };
const plain = (why: string) => why.replace(/, (light|medium|heavy)$/, (_, s: string) => `, a ${{ light: 'small', medium: 'medium', heavy: 'big' }[s]} plane`);

/** The desk, with the person who sits in front of this page. */
class Seat implements Tower {
  readonly desk = new Desk(); private readonly list = new List(); lines: Line[] = []; you = false; yes = new Set<string>(); private seen = new Map<string, number>(); private now = -1;
  static key(l: Line) { return `${l.flight} ${l.word} ${l.runway ?? ''}`; }
  hear(r: Report) { this.desk.hear(r, this.now + 1); }
  tick(t: number): Command[] {
    this.now = t; this.lines = this.list.arrange(this.desk.think(t), t); const out: Command[] = [];
    for (const l of this.lines) {
      const k = Seat.key(l); if (!l.ready) { this.seen.delete(k); continue; } if (!this.seen.has(k)) this.seen.set(k, t);
      if (l.needsYes && (this.you ? !this.yes.has(k) : t - this.seen.get(k)! < 2)) continue;
      const c = this.desk.say(l, t); if (c) { out.push(c); this.seen.delete(k); }
    }
    this.yes.clear(); // a yes is for this second. It must not wait for a line that comes back in five minutes
    return out;
  }
}

function mount(root: HTMLElement) {
  root.classList.add('ap');
  let pick = 4, speed = 30, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, you = false, visible = false;
  let day = copy(DAYS[pick]!), seat = new Seat(), world = new World(day, seat), other = new World(copy(day), firstCome()), carry = 0, last = 0, over = false;
  const say = (text: string) => { news.prepend(h('li', {}, h('b', {}, clock(day, world.now)), ` ${text}`)); while (news.children.length > 5) news.lastChild!.remove(); };

  // ---- the map: the whole sky, and the field
  const sky = svg('svg', { viewBox: '-22500 -19500 45000 45000', role: 'img', 'aria-label': 'Map of the airport from above, with all planes in the air' });
  const field = svg('svg', { viewBox: '-2300 -1700 4600 3400', role: 'img', 'aria-label': 'The two runways, close up' });
  const strips: Record<Strip, Element[]> = { long: [], short: [] }, ends = (r: Runway) => [along(r, 0), along(r, STRIP[r] === 'long' ? 3000 : 1700)] as const;
  for (const map of [sky, field]) for (const r of ['27', '33'] as const) { const [a, b] = ends(r), p = svg('path', { d: `M${a.x} ${-a.y} L${b.x} ${-b.y}`, class: 'strip' }); strips[STRIP[r]].push(p); map.append(p); }
  const finals = new Map<Runway, Element>();
  for (const r of ['09', '27', '15', '33'] as const) { const a = along(r, -FINAL), b = along(r, 0), p = svg('path', { d: `M${a.x} ${-a.y} L${b.x} ${-b.y}`, class: 'final' }); finals.set(r, p); sky.prepend(p); const f = along(r, -FINAL - 1500), n = svg('text', { x: String(f.x), y: String(-f.y + 350), class: 'name' }); n.textContent = r; sky.append(n); const t = svg('text', { x: String(along(r, STRIP[r] === 'long' ? -330 : -300).x), y: String(-along(r, -300).y + 70), class: 'end' }); t.textContent = r; field.append(t); }
  for (const [name, c] of Object.entries(HOLDS) as [Hold, { x: number; y: number }][]) { sky.append(svg('circle', { cx: String(c.x), cy: String(-c.y), r: String(HOLD_RADIUS), class: 'hold' })); const t = svg('text', { x: String(c.x), y: String(-c.y + HOLD_RADIUS + 1300), class: 'name' }); t.textContent = name[0] + name.slice(1).toLowerCase(); sky.append(t); }
  const windName = svg('text', { x: '15500', y: '23900', class: 'name' }); windName.textContent = 'wind'; sky.append(windName);
  const wind = svg('g', { class: 'wind' }), dots = svg('g', {}), near = svg('g', {}); sky.append(wind, dots); field.append(near);

  // ---- the line: the next ten minutes
  const SPAN = 600, ahead = svg('svg', { viewBox: `0 0 ${SPAN} 60`, preserveAspectRatio: 'none', 'aria-hidden': 'true' }), names = h('div', { class: 'ap-names', 'aria-hidden': 'true' });
  const list = h('ol', { class: 'ap-list' }), rest = h('p', { class: 'ap-rest' }), news = h('ul', { class: 'ap-news', role: 'log', 'aria-label': 'What has just happened' }), time = h('b', { class: 'ap-time' }), score = h('div', { class: 'ap-score' }), weather = h('span', {});

  // ---- the controls
  /** The day begins in the middle of things, not with an empty sky. */
  /** What the visitor has done to a plane. It stands next to its name, also as long as the tower does not know it. */
  const marks = new Map<string, string>();
  const begin = () => { seat.you = false; for (let i = 0; i < 3000; i++) { world.step(); other.step(); } seat.you = you; }; // the part that nobody has seen runs without him
  const restart = () => { day = copy(DAYS[pick]!); seat = new Seat(); world = new World(day, seat); other = new World(copy(day), firstCome()); over = false; carry = 0; news.replaceChildren(); for (const e of shown.values()) { e.dot.remove(); e.far.remove(); e.label.remove(); e.tag.remove(); } shown.clear(); marks.clear(); begin(); draw(); };
  const chooser = h('select', { 'data-k': 'day', change: e => { pick = Number((e.target as HTMLSelectElement).value); restart(); } }, ...DAYS.map((d, i) => h('option', { value: String(i), selected: i === pick }, `${d.title}, ${d.flights.length} planes`)));
  const play = h('button', { type: 'button', class: 'ap-main', 'data-k': 'play', click: () => { if (over) { restart(); playing = true; } else playing = !playing; draw(); } });
  const pace = h('input', { type: 'range', min: '1', max: '120', value: String(speed), 'data-k': 'speed', input: e => { speed = Number((e.target as HTMLInputElement).value); draw(); } }), paceText = h('output', {});
  const mic = h('button', { type: 'button', 'data-k': 'mic', click: () => { you = !you; seat.you = you; if (you) { speed = Math.min(speed, 12); (pace as HTMLInputElement).value = String(speed); } draw(); if (you) inView(); } });
  /** On a phone the list is under the map, and the button for the yes would be below the edge of the screen. Nobody would know that a pilot waits. */
  const inView = () => { if (list.getBoundingClientRect().top + 130 > innerHeight) root.querySelector('.ap-top')!.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); };
  const both = (change: (d: Day) => void) => { change(day); change((other as unknown as { day: Day }).day); };
  const flying = () => { const l = world.log.events, down = new Set(l.flatMap(e => (e.kind === 'threshold' || e.kind === 'ran-dry' ? [e.flight] : []))); return day.flights.filter(f => f.kind === 'arrival' && f.at < world.now - 15 && !down.has(f.id)); };
  const trouble: [string, string, () => void][] = [
    ['closed', 'Close the long runway', () => { if (seat.desk.sight.shut.long) { say('The long runway is closed already.'); return; } both(d => d.closures.push({ strip: 'long', at: world.now + 1, seconds: 480, reason: 'snowplow' })); say('You sent a snowplow onto the long runway, for eight minutes.'); }],
    ['wind', 'Turn the wind around', () => { const w = [...day.wind].filter(x => x.at <= world.now).at(-1)!, from = (w.from + 180) % 360; both(d => { d.wind = d.wind.filter(x => x.at <= world.now); d.wind.push({ at: world.now + 1, from, knots: Math.max(12, w.knots) }); }); say(`You turned the wind around. It comes from ${from} degrees now.`); }],
    ['sick', 'A passenger is sick', () => { const f = flying().find(x => !x.emergency && x.silentAfter === undefined); if (!f) { say('Nobody is in the air right now.'); return; } both(d => { const g = d.flights.find(x => x.id === f.id)!; g.emergency = { what: 'sick', after: world.now - f.at + 1 }; }); marks.set(f.id, 'sick passenger'); say(`${f.id} has a sick passenger.`); }],
    ['radio', 'A radio dies', () => { const f = flying().find(x => !x.emergency && x.silentAfter === undefined); if (!f) { say('Nobody is in the air right now.'); return; } both(d => { d.flights.find(x => x.id === f.id)!.silentAfter = world.now - f.at + 1; }); marks.set(f.id, 'radio dead'); say(`The radio of ${f.id} is dead. The tower does not know that yet.`); }],
    ['stop', 'One stops on the crossing', () => { const f = flying().at(-1); if (!f) { say('Nobody is in the air right now.'); return; } both(d => { d.flights.find(x => x.id === f.id)!.stops = { where: 'crossing', seconds: 300 }; }); marks.set(f.id, 'will break down'); say(`${f.id} will break down on the crossing when it lands.`); }],
  ];
  root.replaceChildren(
    h('div', { class: 'ap-bar' }, h('label', {}, 'Day ', chooser), play, h('label', { class: 'ap-pace' }, 'Speed ', pace, paceText), mic),
    h('div', { class: 'ap-top' }, h('div', {}, h('p', { class: 'ap-here' }, time, ' ', weather), h('div', { class: 'ap-sky' }, sky), h('p', { class: 'ap-key' }, 'Orange: the runway is in use, and planes come in along this line. Dashed: it is closed. Planes wait in the circles until it is their turn. An orange dot may land.')), h('div', { class: 'ap-side' }, h('h3', {}, 'What is next'), list, rest)),
    h('h3', {}, 'The next ten minutes on the runways'), h('div', { class: 'ap-line' }, names, ahead, h('div', { class: 'ap-axis' }, h('span', {}, 'now'), h('span', {}, 'in 5 minutes'), h('span', {}, 'in 10 minutes'))), h('p', { class: 'ap-key' }, 'Up: a landing. Down, dashed: a take-off that is planned. Orange is the long runway, the other color the short one.'),
    h('div', { class: 'ap-low' }, h('div', {}, h('h3', {}, 'Make trouble'), h('div', { class: 'ap-trouble' }, ...trouble.map(([k, label, act]) => h('button', { type: 'button', 'data-k': k, click: () => { if (over) { say('The day is over. Start it again first.'); return; } act(); playing = true; draw(); } }, label))), news), h('div', { class: 'ap-field' }, h('h3', {}, 'The crossing, close up'), field)),
    h('h3', {}, 'The same day, two towers'), score);

  // ---- drawing
  const shown = new Map<string, { dot: Element; label: Element; far: Element; tag: Element }>();
  const place = (id: string): { x: number; y: number } | null => { const t = world.log.tracks[id], b = t?.at(-1), a = t?.at(-2); if (!b) return null; if (!a || b[0] === a[0]) return { x: b[1], y: b[2] }; const k = Math.min(1, Math.max(0, (world.now + carry - 5 - a[0]) / (b[0] - a[0]))); return { x: a[1] + (b[1] - a[1]) * k, y: a[2] + (b[2] - a[2]) * k }; };
  function drawMap() {
    const s = seat.desk.sight, alive = new Set<string>();
    for (const p of s.planes.values()) {
      if (p.phase === 'gone') continue; const at = place(p.id); if (!at) continue; alive.add(p.id);
      let e = shown.get(p.id);
      if (!e) { const r = { light: 260, medium: 360, heavy: 500 }[p.size]; e = { dot: svg('circle', { r: String(r) }), far: svg('circle', { r: String(r / 5.2) }), label: svg('text', { class: 'flight' }), tag: svg('text', { class: 'flight tag' }) }; e.tag.textContent = p.id; dots.append(e.dot, e.label); near.append(e.far, e.tag); shown.set(p.id, e); }
      const mood = p.emergency ? 'emergency' : p.silent ? 'silent' : p.cleared || p.rolls ? 'cleared' : 'plain';
      for (const d of [e.dot, e.far]) { d.setAttribute('cx', String(Math.round(at.x))); d.setAttribute('cy', String(-Math.round(at.y))); d.setAttribute('class', mood); }
      // On the big map only what flies. What is on the ground is in the small one, with its name while it is on a runway.
      const flies = p.arrival && ['hold', 'way', 'final', 'over'].includes(p.phase), onRunway = ['down', 'entering', 'rolling'].includes(p.phase), mark = marks.get(p.id) ?? (p.silent ? 'no radio' : p.emergency ? { sick: 'sick passenger', engine: 'engine trouble', fuel: 'low on fuel' }[p.emergency.what[0]!] : undefined);
      if (!flies) e.dot.setAttribute('class', 'none'); e.label.textContent = mark ? `${p.id}, ${mark}` : p.id;
      e.tag.setAttribute('x', String(Math.round(at.x) + 110)); e.tag.setAttribute('y', String(-Math.round(at.y) - 90)); e.tag.setAttribute('class', onRunway ? 'flight tag' : 'flight none');
      const side = at.x > 11500 ? -1 : 1; e.label.setAttribute('x', String(Math.round(at.x) + 620 * side)); e.label.setAttribute('y', String(-Math.round(at.y) + 200)); e.label.setAttribute('class', flies ? `flight ${mood}${side < 0 ? ' left' : ''}${mark ? ' marked' : ''}` : 'flight none');
    }
    for (const [id, e] of shown) if (!alive.has(id)) { e.dot.remove(); e.far.remove(); e.label.remove(); e.tag.remove(); shown.delete(id); }
    const shut = (strip: Strip) => !!s.shut[strip] || [...s.stuck.values()].some(b => b.crossing || b.strip === strip);
    for (const [r, el] of finals) el.setAttribute('class', seat.desk.active[STRIP[r]] !== r ? 'final' : shut(STRIP[r]) ? 'final closed' : 'final used');
    for (const strip of ['long', 'short'] as const) for (const el of strips[strip]) el.setAttribute('class', shut(strip) ? 'strip shut' : 'strip');
    const w = s.wind, a = ((w.from + 180) * Math.PI) / 180; wind.replaceChildren(svg('path', { d: `M${15500 - Math.sin(a) * 1700} ${20500 + Math.cos(a) * 1700} L${15500 + Math.sin(a) * 1700} ${20500 - Math.cos(a) * 1700} m${Math.sin(a + 2.6) * 1100} ${-Math.cos(a + 2.6) * 1100} L${15500 + Math.sin(a) * 1700} ${20500 - Math.cos(a) * 1700} l${Math.sin(a - 2.6) * 1100} ${-Math.cos(a - 2.6) * 1100}` }));
    weather.textContent = `Wind from ${Math.round(w.from)} degrees, ${w.knots} knots`;
  }
  function drawBoard() {
    const now = world.now, planned = seat.lines.filter(l => (l.word === 'approach' && l.runway) || l.word === 'take-off'), busy = seat.desk.busy(now);
    const uses = [...busy.map(u => ({ id: u.id, at: (u.lo + u.hi) / 2, strip: STRIP[u.runway], landing: u.kind === 'landing', sure: true })), ...planned.filter(l => l.word === 'take-off').map(l => ({ id: l.flight, at: l.at + 39, strip: STRIP[l.runway!], landing: false, sure: false }))].filter(u => u.at >= now && u.at < now + SPAN).sort((a, b) => a.at - b.at);
    ahead.replaceChildren(svg('path', { d: `M0 30 H${SPAN}`, class: 'base' }), ...uses.map(u => svg('path', { d: u.landing ? `M${(u.at - now).toFixed(1)} 30 V4` : `M${(u.at - now).toFixed(1)} 30 V56`, class: `${u.sure ? 'sure' : 'maybe'} ${u.strip}` })));
    const room = 11000 / Math.max(300, names.clientWidth), edge = [-100, -100]; names.replaceChildren(...uses.filter(u => u.landing).flatMap(u => { const x = (u.at - now) / SPAN * 100; const row = x - edge[0]! >= room ? 0 : x - edge[1]! >= room ? 1 : -1; if (row < 0) return []; edge[row] = x; const el = h('span', { 'data-row': String(row) }, u.id); el.style.left = `${x}%`; return [el]; }));
  }
  // While a finger is on the list, it stands still. Otherwise the button is a new one before the finger is up, and the yes is lost.
  let held = false; list.addEventListener('pointerdown', () => { held = true; }); for (const e of ['pointerup', 'pointercancel']) addEventListener(e, () => setTimeout(() => { held = false; }));
  const ROWS = () => (matchMedia('(max-width: 860px)').matches ? 4 : 5);
  function drawList() {
    if (held) return;
    const now = world.now, rows = seat.lines.filter(l => !l.flight || !['wait', 'line', 'watch'].includes(l.word)).slice(0, ROWS()), focus = document.activeElement instanceof HTMLElement ? document.activeElement.dataset['yes'] : undefined;
    list.replaceChildren(...rows.map(l => {
      const k = Seat.key(l), wait = Math.max(0, l.at - now), when = l.ready ? 'now' : wait < 5 ? 'soon' : wait < 90 ? `in ${Math.round(wait / 5) * 5} s` : `in ${Math.round(wait / 60)} min`;
      return h('li', { 'data-now': String(l.ready), 'data-red': String(l.urgent) }, h('b', {}, l.flight), h('span', { class: 'when' }, l.flight ? when : ''), h('span', {}, `${WORD[l.word] ?? ''}${l.runway ? ` ${l.runway}` : ''}`), h('small', {}, plain(l.why)),
        you && l.needsYes && l.ready && h('button', { type: 'button', 'data-yes': k, click: () => { seat.yes.add(k); } }, YES[l.word] ?? 'Yes'));
    }), ...(rows.length ? [] : [h('li', { class: 'none' }, over ? 'The day is over.' : 'Nothing to do.')]));
    const others = seat.lines.filter(l => l.flight && !rows.includes(l)), soon = (l: Line) => `${l.flight} in ${Math.max(1, Math.round((l.at - now) / 60))} min`, say = (title: string, l: string[]) => (l.length ? `${title}: ${l.join(', ')}. ` : '');
    rest.textContent = say('Coming in', others.filter(l => l.word === 'watch' && /(way|final) to/.test(l.why) && !/no radio/.test(l.why)).map(soon)) + say('No radio', others.filter(l => /no radio/.test(l.why)).map(soon)) + say('Still waiting', others.filter(l => ['wait', 'line', 'approach', 'take-off'].includes(l.word)).map(l => l.flight));
    if (focus) list.querySelector<HTMLElement>(`[data-yes="${focus}"]`)?.focus();
  }
  function drawScore() {
    const row = (name: string, w: World) => {
      const v = judge({ ...w.log, end: w.now, unfinished: [] }), sum = [...v.waits].filter(([id]) => day.flights.find(f => f.id === id)!.at < w.now), wait = sum.length ? sum.reduce((a, [, m]) => a + m, 0) / sum.length : 0, worst = sum.sort((a, b) => b[1] - a[1])[0];
      return h('tr', {}, h('th', { scope: 'row' }, name), ...([[String(v.moved)], [`${wait.toFixed(1)} min`], [worst && worst[1] >= .1 ? `${worst[1].toFixed(0)} min, ${worst[0]}` : 'nobody'], [String(v.around.length)], [String(v.broken.length), v.broken.length > 0]] as [string, boolean?][]).map(([text, bad], i) => h('td', { 'data-bad': String(!!bad), 'data-name': HEADS[i]! }, text)));
    };
    score.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ...['', ...HEADS].map(x => h('th', { scope: 'col' }, x)))), h('tbody', {}, row('Ours', world), row('First come, first served', other))));
  }
  function draw() {
    play.textContent = over ? 'Start again' : playing ? 'Pause' : 'Start'; paceText.textContent = `${speed} times faster`; mic.textContent = you ? 'Give it back' : 'Take the microphone'; mic.setAttribute('aria-pressed', String(you)); root.dataset['you'] = String(you);
    time.textContent = clock(day, world.now); drawMap(); drawBoard(); drawList(); drawScore();
  }
  let slowDraw = 0;
  function frame(t: number) {
    requestAnimationFrame(frame); const dt = Math.min(.1, (t - last) / 1000); last = t; if (!playing || !visible || over) return;
    carry += dt * speed; const steps = Math.floor(carry); carry -= steps;
    for (let i = 0; i < steps && !over; i++) { if (!world.step()) { over = true; playing = false; } other.step(); }
    drawMap(); time.textContent = clock(day, world.now);
    if (t - slowDraw > 250 || over) { slowDraw = t; drawBoard(); drawList(); } if (Math.floor(t / 1000) !== Math.floor((t - dt * 1000) / 1000) || over) drawScore(); if (over) draw();
  }
  new IntersectionObserver(e => { visible = e.some(x => x.isIntersecting); }).observe(root);
  begin(); draw(); requestAnimationFrame(frame);
}
for (const el of document.querySelectorAll<HTMLElement>('[data-demo="airport"]')) mount(el);
