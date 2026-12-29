// The floor from above. Everything runs in here: the warehouse as we got it, our steering, and the simple one next to it on the same day.
import { Floor, letterAt, readMap } from '../floor/floor.ts';
import simple from '../floor/one-at-a-time.ts';
import type { Blockage, Breakdown, Command, Day, FloorMap, Steering as Steer } from '../floor/types.ts';
import { Steering } from '../src/steering.ts';
import { DAYS, MAPS } from './data.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
const svg = (tag: string, attrs: Record<string, string>): SVGElement => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); return el; };

/** The day, with a box that is waiting in every cell and a breakdown for every robot. They only happen if the visitor wants them to. */
function open(day: Day, map: FloorMap): Day & { boxes: Map<string, Blockage>; faults: Map<string, Breakdown> } {
  const never = (): { step: number } => ({ step: Infinity }), boxes = new Map<string, Blockage>(), faults = new Map<string, Breakdown>();
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (letterAt(map, x, y) === '.') boxes.set(`${x},${y}`, { what: 'box', why: 'a box', cells: [[x, y]], begins: never() });
  for (const r of day.robots) faults.set(r.id, { robot: r.id, begins: never(), help: 'restart' });
  return { ...day, blockages: [...day.blockages, ...boxes.values()], breakdowns: [...day.breakdowns, ...faults.values()], boxes, faults };
}
/** One floor with somebody who steers it. */
class World {
  readonly floor: Floor; readonly day: ReturnType<typeof open>; readonly ours: Steering | null; #steer: Steer; #commands: readonly Command[] = [];
  constructor(day: Day, map: FloorMap, mine: boolean) { this.day = open(day, map); this.floor = new Floor(map, this.day); this.ours = mine ? new Steering(this.floor.start) : null; this.#steer = this.ours ? (now, reports) => this.ours!.step(now, reports) : simple(this.floor.start); }
  step(): boolean { if (this.floor.over) return false; const reports = this.floor.step(this.#commands); this.#commands = this.#steer(this.floor.now, reports); return true; }
  get score(): { inTime: number; late: number; said: number; after: number; crashed: number; open: number } {
    const e = this.floor.record.events, orders = e.filter(x => x.kind === 'order').length, packed = e.filter(x => x.kind === 'packed'), said = new Set(e.flatMap(x => (x.kind === 'said' && x.command.kind === 'cannot' ? [x.command.order] : []))), done = new Set(packed.map(x => x.order));
    return { inTime: packed.filter(x => x.late === 0).length, late: packed.filter(x => x.late > 0).length, said: said.size, after: [...said].filter(o => done.has(o)).length, crashed: this.accidents + e.filter(x => x.kind === 'crash' || x.kind === 'flat').length, open: orders - packed.length };
  }
  /** Crashes of pushed robots. The floor does not know them, but they have happened. */
  accidents = 0;
}

function mount(root: HTMLElement): void {
  /** On a phone the big hall is too small to press on. */
  root.classList.add('wr'); let pick = innerWidth < 600 ? DAYS.length - 1 : 0, map!: FloorMap, ours!: World, other!: World, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 6, who: string | null = null, visible = false, last = 0, carry = 0;
  /** Somebody has pushed a robot. The floor does not know it, and the robot neither: it is drawn where it really is. */
  const pushed = new Map<string, { dx: number; dy: number; told: boolean }>(); let news = '';
  const field = svg('svg', { role: 'img', 'aria-label': 'The floor from above' }), ground = svg('g', {}), line = svg('path', { class: 'wr-line' }), shelves = svg('g', {}), boxes = svg('g', {}), robots = svg('g', {}); field.append(ground, line, shelves, boxes, robots);
  const clock = h('b', { class: 'wr-time' }), says = h('p', { class: 'wr-says', 'aria-live': 'polite' }), hands = h('p', { class: 'wr-hands' }), page = h('div', { class: 'wr-page' }), score = h('div', { class: 'wr-score' }), word = h('p', { class: 'wr-news', role: 'status' });
  const drawn = new Map<string, { g: SVGElement; body: SVGElement; shelf: SVGElement; name: SVGElement }>(), standing = new Map<string, SVGElement>();

  const start = (): void => {
    const day = DAYS[pick]!; map = readMap(day.map, MAPS[day.map]!); ours = new World(day, map, true); other = new World(day, map, false); who = null; pushed.clear(); news = ''; carry = 0;
    field.setAttribute('viewBox', `0 0 ${map.width * 10} ${map.height * 10}`); drawn.clear(); standing.clear(); for (const g of [ground, shelves, boxes, robots]) g.replaceChildren();
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) { const l = letterAt(map, x, y); if (l === '#') ground.append(svg('rect', { x: String(x * 10), y: String(y * 10), width: '10.2', height: '10.2', class: 'wall' })); else if (l !== '.') ground.append(svg('rect', { x: String(x * 10 + 0.8), y: String(y * 10 + 0.8), width: '8.4', height: '8.4', class: l === 'P' ? 'table' : l === 'C' ? 'charger' : 'place' })); }
    for (const r of day.robots) { const g = svg('g', { class: 'robot', 'data-r': r.id }), shelf = svg('rect', { x: '-4.4', y: '-4.4', width: '8.8', height: '8.8', class: 'on' }), body = svg('circle', { r: '3.5' }), name = svg('text', { y: '1.5' }); name.textContent = r.id.slice(1); g.append(shelf, body, name); robots.append(g); drawn.set(r.id, { g, body, shelf, name }); }
    draw();
  };
  field.addEventListener('click', e => {
    const el = (e.target as Element).closest('[data-r]'); if (el) { who = el.getAttribute('data-r'); draw(); return; }
    const box = field.getBoundingClientRect(), x = Math.floor(((e as MouseEvent).clientX - box.left) / box.width * map.width), y = Math.floor(((e as MouseEvent).clientY - box.top) / box.height * map.height), a = ours.day.boxes.get(`${x},${y}`);
    // robots do not wait for a finger: whoever stands next to it is meant
    const near = ours.ours!.sight.turtles.filter(t => t.state !== 'gone').map(t => ({ id: t.id, d: Math.abs((t.cell % map.width) - x) + Math.abs(Math.floor(t.cell / map.width) - y) })).sort((p, q) => p.d - q.d)[0]; if (near && near.d <= 1) { who = near.id; draw(); return; }
    if (!a) { news = 'Boxes are left in aisles. This is a shelf, a table or a wall.'; draw(); return; }
    for (const w of [ours, other]) { const b = w.day.boxes.get(`${x},${y}`)!; if (b.begins.step === Infinity) b.begins = { step: w.floor.now + 1 }; } news = 'You have left a box in the aisle, and told nobody. Somebody has to run into it first.'; playing = true; draw();
  });
  const push = (id: string): void => {
    const t = ours.ours!.sight.turtles.find(t => t.id === id)!, w = map.width, free = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dy]) => letterAt(map, (t.cell % w) + dx!, Math.floor(t.cell / w) + dy!) === '.')[0] ?? [0, 1];
    pushed.set(id, { dx: free[0]!, dy: free[1]!, told: false }); news = `You have pushed ${id} aside with your hip. It does not know that, and neither does anybody else.`; draw();
  };

  const bar = h('div', { class: 'wr-bar' }), play = h('button', { type: 'button', class: 'wr-main', 'data-k': 'play', click: () => { if (ours.floor.over) { start(); playing = true; } else playing = !playing; draw(); } });
  bar.append(h('label', {}, 'Day ', h('select', { 'data-k': 'day', change: e => { pick = Number((e.target as HTMLSelectElement).value); playing = true; start(); } }, ...DAYS.map((d, i) => h('option', { value: String(i), selected: i === pick }, `${d.title}: ${d.robots.length} robots, ${d.orders.length} orders`)))), play,
    h('label', { class: 'wr-pace' }, 'Speed ', h('input', { type: 'range', min: '1', max: '40', value: String(speed), 'data-k': 'speed', input: e => { speed = Number((e.target as HTMLInputElement).value); } })));
  root.replaceChildren(bar, h('div', { class: 'wr-top' }, h('div', {}, h('p', { class: 'wr-clock' }, clock), h('div', { class: 'wr-field' }, field), h('p', { class: 'wr-key' }, 'A dot is a robot, and a dot on a dark square carries a shelf. Press a robot to read what it thinks. Press an aisle to leave a box in it.'), word),
    h('div', { class: 'wr-side' }, h('div', { class: 'wr-one' }, says, hands), h('h3', {}, "On Winnie's page"), page)), h('h3', {}, 'The same day, one robot at a time'), h('p', { class: 'wr-key' }, 'Below our numbers are those of the steering that came with the hall. Your boxes and your broken robots are there, too. Your pushes are not.'), score);

  const at = (cell: number): string => `translate(${(cell % map.width) * 10 + 5}px, ${Math.floor(cell / map.width) * 10 + 5}px)`;
  function draw(): void {
    const s = ours.ours!, now = ours.floor.now, w = map.width; play.textContent = ours.floor.over ? 'Start again' : playing ? 'Pause' : 'Start'; clock.textContent = `Minute ${Math.floor(now / 30)} of ${Math.round(ours.day.steps / 30)}`; word.textContent = news;
    const seen = new Set<string>(); for (const [cell, id] of s.sight.standing) { seen.add(id); let el = standing.get(id); if (!el) { el = svg('rect', { x: '-4.2', y: '-4.2', width: '8.4', height: '8.4', class: 'shelf' }); shelves.append(el); standing.set(id, el); } el.style.transform = at(cell); el.style.display = ''; } for (const [id, el] of standing) if (!seen.has(id)) el.style.display = 'none';
    // what a person would see who stands there, and not only what we have heard
    const real = new Set<string>(); for (const e of ours.floor.record.events) { if (e.kind === 'cell-blocked') real.add(`${e.x},${e.y},${e.why === 'sweeping' || e.why === 'wet floor' || e.why === 'a spilled bag' ? 1 : 0}`); if (e.kind === 'cell-free') for (const k of [0, 1]) real.delete(`${e.x},${e.y},${k}`); }
    boxes.replaceChildren(...[...real].map(k => { const [x, y, p] = k.split(',').map(Number) as [number, number, number], known = s.sight.closed.has(y * w + x); return svg('path', { d: `M${x * 10 + 2} ${y * 10 + 2} l6 6 m0 -6 l-6 6`, class: `box${p ? ' closed' : ''}${known ? '' : ' unknown'}` }); }));
    for (const t of s.sight.turtles) {
      const d = drawn.get(t.id)!, p = pushed.get(t.id); d.g.style.display = t.state === 'gone' ? 'none' : ''; d.g.style.transform = `translate(${(t.cell % w + (p?.dx ?? 0)) * 10 + 5}px, ${(Math.floor(t.cell / w) + (p?.dy ?? 0)) * 10 + 5}px)`; d.shelf.style.display = t.shelf ? '' : 'none'; d.g.setAttribute('class', `robot${t.state === 'dead' ? ' dead' : ''}${t.id === who ? ' chosen' : ''}${p ? ' pushed' : ''}`);
    }
    const path = who && s.sight.turtles.find(t => t.id === who)!.state === 'works' ? s.line(who) : []; line.setAttribute('d', path.length > 1 ? `M${path.map(c => `${(c % w) * 10 + 5} ${Math.floor(c / w) * 10 + 5}`).join(' L')}` : '');
    const t = who ? s.sight.turtles.find(t => t.id === who)! : null, p = who ? pushed.get(who) : undefined; says.replaceChildren(...(t ? [h('b', {}, t.id), ` ${s.says.get(t.id) ?? ''}. `, h('small', {}, `Battery ${Math.round(t.battery / 5)} percent. The orange line is its way.`)] : ['Press a robot.']));
    hands.replaceChildren(...(t && t.state === 'works' && !ours.floor.over ? (p || s.keeper.pushed.has(t.id) ? [h('button', { type: 'button', 'data-k': 'tell', disabled: s.keeper.pushed.has(t.id), click: () => { if (p) p.told = true; s.push(t.id); news = `Now it is known. ${t.id} and everybody near it are told to stop.`; draw(); } }, `Say it: I have pushed ${t.id}`), h('button', { type: 'button', 'data-k': 'back', click: () => { pushed.delete(t.id); s.back(t.id); news = `${t.id} stands where it stood, and goes on.`; draw(); } }, 'Put it back')] : [h('button', { type: 'button', 'data-k': 'break', click: () => { for (const x of [ours, other]) { const f = x.day.faults.get(t.id)!; if (f.begins.step === Infinity) f.begins = { step: x.floor.now + 1 }; } news = `${t.id} is broken. It says nothing any more, and nobody comes by himself.`; playing = true; draw(); } }, 'Break it'), h('button', { type: 'button', 'data-k': 'push', click: () => push(t.id) }, 'Push it with the hip')]) : []));
    drawPage(); drawScore();
  }
  function drawPage(): void {
    const s = ours.ours!, now = ours.floor.now, look = s.sight.turtles.filter(t => t.state === 'dead'), cells = [...new Set(s.sight.closed.values())].filter(c => c.asked !== null && now - c.asked < 70), sad = [...s.work.sad.values()].filter(x => x.said !== null && x.after === null && s.sight.orders.has(x.order)).map(x => ({ id: x.order, left: s.sight.orders.get(x.order)!.due - now, late: s.work.late(x.order) })).sort((a, b) => a.left - b.left), still = sad.filter(x => x.left > 0), over = sad.length - still.length, after = [...s.work.sad.values()].filter(x => x.said !== null && x.after !== null), stands = s.sight.turtles.filter(t => t.state === 'works' && !s.keeper.pushed.has(t.id) && s.stands(t.id) > 45), minutes = (n: number): string => `${Math.max(1, Math.round(n / 30))} ${Math.round(n / 30) <= 1 ? 'minute' : 'minutes'}`;
    const list = (title: string, items: string[], more = ''): HTMLElement[] => (items.length || more ? [h('h4', {}, title), h('ul', {}, ...items.map(t => h('li', {}, t)), more && h('li', { class: 'wr-more' }, more))] : []);
    const all = [...list('Tobias, please go and look', [...look.map(t => `${t.id} is dead, in ${s.place(t.id)}`), ...cells.map(c => { const place = `row ${Math.floor(c.cells[0]! / map.width)}, cell ${c.cells[0]! % map.width}`; return c.by === 'eye' ? `Something is in the way, in ${place}` : `Is it still closed in ${place}? (${c.why})`; })]),
      ...list('Pushed', [...s.keeper.pushed].map(id => `${id}, in ${s.place(id)}. Nobody drives near it until it is back`)),
      ...list('Stands for more than a minute', stands.map(t => `${t.id} ${s.says.get(t.id)}`)),
      // the next ones with their time, and the others at least with their name: nobody is hidden behind "and 16 more"
      ...list('Sad ones', still.slice(0, 4).map(x => `${x.id}, promised in ${minutes(x.left)}. ${x.late === null ? 'Nobody can get to it now' : x.late <= 0 ? 'It looks good again' : `It would be ${minutes(x.late)} late`}`), [still.length > 4 ? `Later: ${still.slice(4).map(x => x.id).join(', ')}` : '', over ? `${over} ${over === 1 ? 'is' : 'are'} past their time` : ''].filter(Boolean).join('. ')), ...list('Packed after all', [], after.map(x => x.order).join(', '))];
    page.replaceChildren(...(all.length ? all : [h('p', { class: 'wr-well' }, 'All is well.')]));
  }
  function drawScore(): void {
    const row = (name: string, w: World): HTMLElement => { const v = w.score; return h('tr', {}, h('th', { scope: 'row' }, name), ...([['Packed in time', v.inTime], ['Packed late', v.late], ['Said: will not make it', v.said], ['and then it did', v.after], ['Crashed', v.crashed]] as const).map(([n, x]) => h('td', { 'data-name': n }, String(x)))); };
    score.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ...['', 'Packed in time', 'Packed late', 'Said: will not make it', 'and then it did', 'Crashed'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, row('Ours', ours), row('One robot at a time', other))));
  }
  /** A robot that was pushed drives where it thinks it is. One cell further it can meet a shelf, a wall or somebody else. */
  const accidents = (): void => {
    const s = ours.ours!, w = map.width; for (const [id, p] of pushed) {
      const t = s.sight.turtles.find(t => t.id === id)!, x = (t.cell % w) + p.dx, y = Math.floor(t.cell / w) + p.dy, cell = y * w + x, meets = s.sight.turtles.find(o => o !== t && o.state !== 'gone' && o.cell === cell), hits = letterAt(map, x, y) === '#' ? 'a wall' : meets ? meets.id : t.shelf && s.sight.standing.has(cell) ? 'a shelf. Four thousand little envelopes are on the floor' : null; if (!hits || t.state !== 'works') continue;
      pushed.delete(id); s.back(id); ours.accidents++; const f = ours.day.faults.get(id)!; f.begins = { step: ours.floor.now + 1 }; news = `${id} was one cell away from where it thought, and has driven into ${hits}. ${p.told ? 'You had told it, but its next few cells were on their way already.' : 'Nobody had told it.'}`;
    }
  };
  const frame = (t: number): void => {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (!playing || !visible || ours.floor.over) return;
    carry += dt * speed; let n = Math.floor(carry); carry -= n; if (n === 0) return; while (n-- > 0 && ours.step()) { other.step(); accidents(); } root.style.setProperty('--wr-step', `${Math.min(400, 1000 / speed)}ms`); if (ours.floor.over) { playing = false; while (other.step()); } draw();
  };
  new IntersectionObserver(e => { visible = e.some(x => x.isIntersecting); }).observe(root); start(); requestAnimationFrame(frame);
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="warehouse-robots"]')) mount(el);
export { World, open };
