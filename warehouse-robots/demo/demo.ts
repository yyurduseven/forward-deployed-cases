// The floor from above. Everything runs in here: the warehouse as we got it, our steering, and the simple one next to it on the same day.
import { Floor, letterAt, readMap } from '../floor/floor.ts';
import simple from '../floor/one-at-a-time.ts';
import type { Blockage, Breakdown, Command, Day, FloorMap, Order, Steering as Steer } from '../floor/types.ts';
import { page as pageOf } from '../src/page.ts';
import { Steering } from '../src/steering.ts';
import { DAYS, MAPS } from './data.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
const svg = (tag: string, attrs: Record<string, string>, ...kids: Node[]): SVGElement => { const el = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v); el.append(...kids); return el; };

/** The floor wants to know in the morning what can happen. So often a visitor can leave a box in one cell, and break one robot. */
const BOXES = 4, BREAKS = 9;
/** For so many steps the plug is out. A step is two seconds. */
const OFF = 45, seconds = (steps: number): number => steps * 2;
/** The day, with boxes that are waiting in every cell and breakdowns for every robot. They only happen if the visitor wants them to. */
function open(day: Day, map: FloorMap): Day & { boxes: Map<string, Blockage[]>; faults: Map<string, Breakdown[]> } {
  const never = (): { step: number } => ({ step: Infinity }), boxes = new Map<string, Blockage[]>(), faults = new Map<string, Breakdown[]>();
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (letterAt(map, x, y) === '.') boxes.set(`${x},${y}`, Array.from({ length: BOXES }, () => ({ what: 'box', why: 'a box', cells: [[x, y]], begins: never() })));
  for (const r of day.robots) faults.set(r.id, Array.from({ length: BREAKS }, () => ({ robot: r.id, begins: never(), help: 'restart' })));
  return { ...day, blockages: [...day.blockages, ...[...boxes.values()].flat()], breakdowns: [...day.breakdowns, ...[...faults.values()].flat()], boxes, faults };
}
/** One floor with somebody who steers it. */
class World {
  readonly floor: Floor; readonly day: ReturnType<typeof open>; ours: Steering | null; #steer: Steer; #commands: readonly Command[] = []; #saved = ''; readonly #open = new Map<string, Order>();
  /** For so many steps more the box in the office has no power. */
  off = 0;
  constructor(day: Day, map: FloorMap, mine: boolean) { this.day = open(day, map); this.floor = new Floor(map, this.day); this.ours = mine ? new Steering(this.floor.start) : null; this.#steer = this.ours ? (now, reports) => this.ours!.step(now, reports) : simple(this.floor.start); }
  step(): boolean {
    if (this.floor.over) return false; const reports = this.floor.step(this.#commands); this.#commands = []; for (const r of reports) { if (r.kind === 'order') this.#open.set(r.order.id, r.order); if (r.kind === 'packed') this.#open.delete(r.order); }
    // while it is off, what the robots say is heard by nobody. Then a new one of us reads what the old one had saved
    if (this.off > 0) { if (--this.off > 0) return true; this.ours = new Steering(this.floor.start, { saved: this.#saved, open: [...this.#open.values()] }); }
    this.#commands = this.#steer(this.floor.now, reports); return true;
  }
  plug(steps: number): void { if (!this.ours || this.off > 0 || this.floor.over) return; this.#saved = this.ours.save(); this.#commands = []; this.off = steps; }
  /** The next one that is still waiting happens in the next step. False: there is none left. */
  #soon(waiting: { begins: Blockage['begins'] }[] | undefined): boolean { const next = waiting?.find(b => b.begins.step === Infinity); if (!next) return false; next.begins = { step: this.floor.now + 1 }; return true; }
  leaveBox(x: number, y: number): boolean { return this.#soon(this.day.boxes.get(`${x},${y}`)); }
  breakDown(robot: string): boolean { return this.#soon(this.day.faults.get(robot)); }
  /** What a person sees who stands next to the robot. The box in the office hears of it later. */
  isBroken(robot: string): boolean {
    if (this.day.faults.get(robot)!.some(f => f.begins.step === this.floor.now + 1)) return true;
    let broken = false; for (const e of this.floor.record.events) { if (e.kind === 'crash' ? e.robots.includes(robot) : (e.kind === 'broke' || e.kind === 'flat') && e.robot === robot) broken = true; if (e.kind === 'restarted' && e.robot === robot) broken = false; } return broken;
  }
  /** What is in the way now, by cell, and why. Also what we have not heard of. */
  get inTheWay(): Map<string, string> { const now = new Map<string, string>(); for (const e of this.floor.record.events) { if (e.kind === 'cell-blocked') now.set(`${e.x},${e.y}`, e.why); if (e.kind === 'cell-free') now.delete(`${e.x},${e.y}`); } return now; }
  get score(): { inTime: number; late: number; said: number; after: number; crashed: number; open: number } {
    const e = this.floor.record.events, orders = e.filter(x => x.kind === 'order').length, packed = e.filter(x => x.kind === 'packed'), said = new Set(e.flatMap(x => (x.kind === 'said' && x.command.kind === 'cannot' ? [x.command.order] : []))), done = new Set(packed.map(x => x.order));
    return { inTime: packed.filter(x => x.late === 0).length, late: packed.filter(x => x.late > 0).length, said: said.size, after: [...said].filter(o => done.has(o)).length, crashed: this.accidents + e.filter(x => x.kind === 'crash' || x.kind === 'flat').length, open: orders - packed.length };
  }
  /** Crashes of pushed robots. The floor does not know them, but they have happened. */
  accidents = 0;
}

/** Mirrored at the diagonal: what was wide is high. Done twice, it is as before. */
const ON_ITS_SIDE = 'matrix(0 1 1 0 0 0)';
const HINT = 'Press a robot to read what it thinks. Press an aisle to leave a box in it.';
/** Somebody is at work in this aisle, and has closed it. Everything else just lies there. */
const CLEANING = ['sweeping', 'wet floor', 'a spilled bag'];
const cross = (x: number, y: number, kind: string): SVGElement => svg('path', { d: `M${x} ${y} l6 6 m0 -6 l-6 6`, class: `box${kind}` });
const square = (kind: string, half: number): SVGElement => svg('rect', { x: String(-half), y: String(-half), width: String(half * 2), height: String(half * 2), class: kind });
/** What the signs mean, drawn with the same signs. */
function legend(): HTMLElement {
  const dot = (): SVGElement => svg('circle', { r: '3.5' }), item = (words: string, ...signs: Node[]): HTMLElement => h('li', {}, svg('svg', { viewBox: '-5.5 -5.5 11 11', 'aria-hidden': 'true' }, ...signs), words);
  return h('ul', { class: 'wr-legend' }, item('Robot', svg('g', { class: 'robot' }, dot())), item('Robot with a shelf', svg('g', { class: 'robot' }, square('on', 4.4), dot())), item('Shelf', square('shelf', 4.2)), item('Packing table', square('table', 4.2)), item('Charger', square('charger', 4.2)), item('Something is in the way', cross(-3, -3, '')), item('Closed for cleaning', cross(-3, -3, ' closed')), item('Dotted: the office does not know it yet',cross(-3, -3, ' unknown')));
}

function mount(root: HTMLElement): void {
  /** On a phone the small hall is easier to begin with. */
  root.classList.add('wr'); let pick = innerWidth < 600 ? DAYS.length - 1 : 0, map!: FloorMap, ours!: World, other!: World, playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, speed = 6, who: string | null = null, visible = false, last = 0, carry = 0;
  /** Somebody has pushed a robot. The floor does not know it, and the robot neither: it is drawn where it really is. */
  const pushed = new Map<string, { dx: number; dy: number; told: boolean }>(); let news = '', told = { news: '', at: 0 }, dark = false;
  const ground = svg('g', {}), line = svg('path', { class: 'wr-line' }), shelves = svg('g', {}), boxes = svg('g', {}), robots = svg('g', {}), hall = svg('g', {}, ground, line, shelves, boxes, robots) as SVGGElement, field = svg('svg', { role: 'img', 'aria-label': 'The floor from above' }, hall), frameOf = h('div', { class: 'wr-field' }, field);
  const clock = h('b', { class: 'wr-time' }), count = h('span', { class: 'wr-count' }), says = h('p', { class: 'wr-says', 'aria-live': 'polite' }), hands = h('p', { class: 'wr-hands' }), page = h('div', { class: 'wr-page' }), score = h('div', { class: 'wr-score' }), word = h('p', { class: 'wr-news', role: 'status' }), names = h('div', { class: 'wr-names', role: 'group', 'aria-label': 'Robots' });
  const drawn = new Map<string, { g: SVGElement; body: SVGElement; shelf: SVGElement; name: SVGElement; button: HTMLElement }>(), standing = new Map<string, SVGElement>();

  /** How many pixels wide a cell is on this screen. */
  let cellSize = 20;
  /** A long hall on a narrow screen lies on its side, because there it gets bigger cells. Only the numbers stay upright. */
  const fit = (): void => {
    const room = frameOf.clientWidth || 358, tall = Math.min(600, innerHeight * 0.85), { width: w, height: d } = map, lies = Math.min(room / w, tall / d), stands = Math.min(room / d, tall / w), turned = lies < 16 && stands > lies * 1.2; cellSize = turned ? stands : lies;
    field.setAttribute('viewBox', turned ? `0 0 ${d * 10} ${w * 10}` : `0 0 ${w * 10} ${d * 10}`); field.style.maxHeight = `${Math.round(tall)}px`; const how = turned ? ON_ITS_SIDE : 'matrix(1 0 0 1 0 0)', small = cellSize < 20; hall.setAttribute('transform', how); root.classList.toggle('wr-small', small);
    for (const { body, shelf, name } of drawn.values()) { name.setAttribute('transform', how); name.setAttribute('y', small ? '2.1' : '1.5'); body.setAttribute('r', small ? '4.7' : '3.5'); const half = small ? 5.4 : 4.4; for (const [k, v] of [['x', -half], ['y', -half], ['width', half * 2], ['height', half * 2]] as const) shelf.setAttribute(k, String(v)); }
  };
  const start = (): void => {
    const day = DAYS[pick]!; map = readMap(day.map, MAPS[day.map]!); ours = new World(day, map, true); other = new World(day, map, false); who = null; pushed.clear(); news = ''; dark = false; carry = 0;
    drawn.clear(); standing.clear(); for (const g of [ground, shelves, boxes, robots]) g.replaceChildren(); ground.append(svg('rect', { width: String(map.width * 10), height: String(map.height * 10), class: 'floor' }));
    for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) { const l = letterAt(map, x, y); if (l === '#') ground.append(svg('rect', { x: String(x * 10), y: String(y * 10), width: '10.2', height: '10.2', class: 'wall' })); else if (l !== '.') ground.append(svg('rect', { x: String(x * 10 + 0.8), y: String(y * 10 + 0.8), width: '8.4', height: '8.4', class: l === 'P' ? 'table' : l === 'C' ? 'charger' : 'place' })); }
    for (const r of day.robots) { const shelf = square('on', 4.4), body = svg('circle', { r: '3.5' }), name = svg('text', {}), g = svg('g', { class: 'robot', 'data-r': r.id }, shelf, body, name), button = h('button', { type: 'button', 'data-k': `robot-${r.id}`, click: () => { who = who === r.id ? null : r.id; draw(); } }, r.id); name.textContent = r.id.slice(1); robots.append(g); drawn.set(r.id, { g, body, shelf, name, button }); }
    names.replaceChildren(...[...drawn.values()].map(d => d.button)); fit(); draw();
  };
  field.addEventListener('click', e => {
    const el = (e.target as Element).closest('[data-r]'); if (el) { who = el.getAttribute('data-r'); draw(); return; }
    const at = new DOMPoint((e as MouseEvent).clientX, (e as MouseEvent).clientY).matrixTransform(hall.getScreenCTM()!.inverse()), fx = at.x / 10, fy = at.y / 10, aisle = (x: number, y: number): boolean => ours.day.boxes.has(`${x},${y}`); let x = Math.floor(fx), y = Math.floor(fy);
    // robots do not wait for a finger: whoever stands next to it is meant
    const near = ours.ours!.sight.turtles.filter(t => t.state !== 'gone').map(t => ({ id: t.id, d: Math.abs((t.cell % map.width) - x) + Math.abs(Math.floor(t.cell / map.width) - y) })).sort((p, q) => p.d - q.d)[0]; if (near && near.d <= 1) { who = near.id; draw(); return; }
    // and a finger is wider than a small aisle: the aisle next to it is meant
    if (!aisle(x, y) && cellSize < 24 && (e as PointerEvent).pointerType !== 'mouse') { const next = ([[x - 1, y, fx - x], [x + 1, y, x + 1 - fx], [x, y - 1, fy - y], [x, y + 1, y + 1 - fy]] as const).filter(([a, b]) => aisle(a, b)).sort((p, q) => p[2] - q[2])[0]; if (next) [x, y] = next; }
    if (!aisle(x, y)) { news = 'Boxes are left in aisles. This is a shelf, a table or a wall.'; draw(); return; }
    if (ours.floor.over) return;
    if (ours.inTheWay.has(`${x},${y}`)) news = 'Something is in the way there already.'; else if (!ours.leaveBox(x, y)) news = 'That is enough boxes for one place.'; else { other.leaveBox(x, y); news = 'You have left a box in the aisle, and told nobody. Somebody has to run into it first.'; playing = true; }
    draw();
  });
  const push = (id: string): void => {
    const t = ours.ours!.sight.turtles.find(t => t.id === id)!, w = map.width, free = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([dx, dy]) => letterAt(map, (t.cell % w) + dx!, Math.floor(t.cell / w) + dy!) === '.')[0] ?? [0, 1];
    pushed.set(id, { dx: free[0]!, dy: free[1]!, told: false }); news = `You have pushed ${id} aside with your hip. It does not know that, and neither does anybody else.`; draw();
  };
  const breakIt = (id: string): void => {
    if (ours.breakDown(id)) { other.breakDown(id); news = `${id} is broken. It says nothing any more, and nobody comes by himself.`; playing = true; } else news = `${id} has broken down often enough for one day.`; draw();
  };

  const bar = h('div', { class: 'wr-bar' }), play = h('button', { type: 'button', class: 'wr-main', 'data-k': 'play', click: () => { if (ours.floor.over) { start(); playing = true; } else playing = !playing; draw(); } });
  const plug = h('button', { type: 'button', 'data-k': 'plug', click: () => { ours.plug(OFF); dark = true; news = `You have pulled the plug of the box that steers them. The robots do what they have heard, and then they stand. In ${seconds(OFF)} seconds somebody puts it back in.`; playing = true; draw(); } });
  bar.append(h('label', { class: 'wr-day' }, 'Day ', h('select', { 'data-k': 'day', change: e => { pick = Number((e.target as HTMLSelectElement).value); playing = true; start(); } }, ...DAYS.map((d, i) => h('option', { value: String(i), selected: i === pick }, `${d.title}: ${d.robots.length} robots`)))), play, plug,
    h('label', { class: 'wr-pace' }, 'Speed ', h('input', { type: 'range', min: '1', max: '40', value: String(speed), 'data-k': 'speed', input: e => { speed = Number((e.target as HTMLInputElement).value); } })));
  root.replaceChildren(bar, h('div', { class: 'wr-top' }, h('div', {}, h('p', { class: 'wr-clock' }, clock, ' ', count), frameOf, word, legend()),
    h('div', {}, h('div', { class: 'wr-one' }, names, says, hands), h('h3', {}, "On Winnie's page"), page)), h('h3', {}, 'The same day, one robot at a time'), h('p', { class: 'wr-key' }, 'Below our numbers are those of the steering that came with the hall. Your boxes and your broken robots are there, too. Your pushes and the plug are not.'), score);

  const at = (cell: number): string => `translate(${(cell % map.width) * 10 + 5}px, ${Math.floor(cell / map.width) * 10 + 5}px)`;
  function draw(): void {
    const s = ours.ours!, now = ours.floor.now, over = ours.floor.over, w = map.width, mine = ours.score, packed = mine.inTime + mine.late, all = ours.day.orders.length;
    // what was said about a visitor's own doing holds for a while, and not for the rest of the day
    if (dark && ours.off === 0) { dark = false; news = 'Somebody has put the plug back in. The box has read what it had saved. Everybody has to stop first, says where it is, and goes on.'; } if (news !== told.news) told = { news, at: now }; else if (news !== '' && now - told.at > 90) news = '';
    plug.toggleAttribute('disabled', ours.off > 0 || over); plug.textContent = ours.off > 0 ? 'The plug is out' : 'Pull the plug'; play.textContent = over ? 'Start again' : playing ? 'Pause' : 'Start'; clock.textContent = `Minute ${Math.floor(now / 30)} of ${Math.round(ours.day.steps / 30)}`; count.textContent = `${packed} of ${all} orders packed`;
    word.textContent = over ? `The day is over. ${packed === all ? `All ${all}` : `${packed} of ${all}`} orders are packed, ${mine.late === 0 ? 'and none of them was late' : `${mine.late} of them late`}.` : news || HINT;
    const seen = new Set<string>(); for (const [cell, id] of s.sight.standing) { seen.add(id); let el = standing.get(id); if (!el) { el = square('shelf', 4.2); shelves.append(el); standing.set(id, el); } el.style.transform = at(cell); el.style.display = ''; } for (const [id, el] of standing) if (!seen.has(id)) el.style.display = 'none';
    // what a person would see who stands there, and not only what we have heard
    boxes.replaceChildren(...[...ours.inTheWay].map(([k, why]) => { const [x, y] = k.split(',').map(Number) as [number, number]; return cross(x * 10 + 2, y * 10 + 2, `${CLEANING.includes(why) ? ' closed' : ''}${s.sight.closed.has(y * w + x) ? '' : ' unknown'}`); }));
    for (const t of s.sight.turtles) {
      const d = drawn.get(t.id)!, p = pushed.get(t.id), dead = t.state === 'dead' || (t.state === 'works' && ours.isBroken(t.id)), mood = `${dead ? ' dead' : ''}${t.id === who ? ' chosen' : ''}${p ? ' pushed' : ''}`; d.g.style.display = t.state === 'gone' ? 'none' : ''; d.g.style.transform = `translate(${(t.cell % w + (p?.dx ?? 0)) * 10 + 5}px, ${(Math.floor(t.cell / w) + (p?.dy ?? 0)) * 10 + 5}px)`; d.shelf.style.display = t.shelf ? '' : 'none'; d.g.setAttribute('class', `robot${mood}`);
      d.button.className = mood.trim(); d.button.setAttribute('aria-pressed', String(t.id === who)); d.button.toggleAttribute('disabled', t.state === 'gone');
    }
    const t = who ? s.sight.turtles.find(t => t.id === who)! : null, p = who ? pushed.get(who) : undefined, secret = t !== null && t.state === 'works' && ours.isBroken(t.id), path = t && t.state === 'works' && !secret ? s.line(t.id) : []; line.setAttribute('d', path.length > 1 ? `M${path.map(c => `${(c % w) * 10 + 5} ${Math.floor(c / w) * 10 + 5}`).join(' L')}` : '');
    says.replaceChildren(...(t ? [h('b', {}, t.id), secret ? ` is broken, and the office does not know it yet. There it still ${s.says.get(t.id) ?? 'works'}. ` : ` ${s.says.get(t.id) ?? ''}. `, h('small', {}, `Battery ${Math.round(t.battery / 5)} percent${secret || t.state === 'dead' ? ' when it last said something' : ''}.${path.length > 1 ? ' The orange line is its way.' : ''}`)] : ['No robot is chosen.']));
    const known = t !== null && s.keeper.pushed.has(t.id); drawHands(t && t.state === 'works' && !secret && !over && ours.off === 0 ? t.id : null, p || known ? (known ? 'known' : 'pushed') : 'well');
    drawPage(); drawScore();
  }
  /** Only when something about them changes: a button that is new at every step is gone before the finger is up again. */
  let inHand = '';
  function drawHands(id: string | null, how: 'well' | 'pushed' | 'known'): void {
    if (inHand === `${id} ${how}`) return; inHand = `${id} ${how}`; if (id === null) { hands.replaceChildren(); return; }
    const button = (k: string, words: string, click: () => void, disabled = false): HTMLElement => h('button', { type: 'button', 'data-k': k, disabled, click }, words);
    hands.replaceChildren(...(how === 'well' ? [button('break', 'Break it', () => breakIt(id)), button('push', 'Push it with the hip', () => push(id))] : [
      button('tell', `Say it: I have pushed ${id}`, () => { const p = pushed.get(id); if (p) p.told = true; ours.ours!.push(id); news = `Now it is known. ${id} and everybody near it are told to stop.`; draw(); }, how === 'known'),
      button('back', 'Put it back', () => { pushed.delete(id); ours.ours!.back(id); news = `${id} stands where it stood, and goes on.`; draw(); }),
    ]));
  }
  function drawPage(): void {
    const parts = ours.off > 0 ? [{ title: 'The box in the office is off', items: ['Nobody steers, and nobody hears what the robots say'], more: `${seconds(ours.off)} seconds until somebody puts the plug back in` }] : pageOf(ours.ours!); page.replaceChildren(...(parts.length ? parts.flatMap(p => [h('h4', {}, p.title), h('ul', {}, ...p.items.map(t => h('li', {}, t)), p.more !== '' && h('li', { class: 'wr-more' }, p.more))]) : [h('p', { class: 'wr-well' }, 'All is well.')]));
  }
  function drawScore(): void {
    const row = (name: string, w: World): HTMLElement => { const v = w.score; return h('tr', {}, h('th', { scope: 'row' }, name), ...([['Packed in time', v.inTime], ['Packed late', v.late], ['Said: will not make it', v.said], ['Packed after all', v.after], ['Crashed', v.crashed]] as const).map(([n, x]) => h('td', { 'data-name': n }, String(x)))); };
    score.replaceChildren(h('table', {}, h('thead', {}, h('tr', {}, ...['', 'Packed in time', 'Packed late', 'Said: will not make it', 'Packed after all', 'Crashed'].map(t => h('th', { scope: 'col' }, t)))), h('tbody', {}, row('Ours', ours), row('One robot at a time', other))));
  }
  /** A robot that was pushed drives where it thinks it is. One cell further it can meet a shelf, a wall or somebody else. */
  const accidents = (): void => {
    const s = ours.ours!, w = map.width; for (const [id, p] of pushed) {
      const t = s.sight.turtles.find(t => t.id === id)!, x = (t.cell % w) + p.dx, y = Math.floor(t.cell / w) + p.dy, cell = y * w + x, meets = s.sight.turtles.find(o => o !== t && o.state !== 'gone' && o.cell === cell), hits = letterAt(map, x, y) === '#' ? 'a wall' : meets ? meets.id : t.shelf && s.sight.standing.has(cell) ? 'a shelf. Four thousand little envelopes are on the floor' : null; if (!hits || t.state !== 'works') continue;
      pushed.delete(id); s.back(id); ours.accidents++; ours.breakDown(id); news = `${id} was one cell away from where it thought, and has driven into ${hits}. ${p.told ? 'You had told it, but its next few cells were on their way already.' : 'Nobody had told it.'}`;
    }
  };
  const frame = (t: number): void => {
    requestAnimationFrame(frame); const dt = Math.min(0.1, (t - last) / 1000); last = t; if (!playing || !visible || ours.floor.over) return;
    carry += dt * speed; let n = Math.floor(carry); carry -= n; if (n === 0) return; while (n-- > 0 && ours.step()) { other.step(); accidents(); } root.style.setProperty('--wr-step', `${Math.min(400, 1000 / speed)}ms`); if (ours.floor.over) { playing = false; while (other.step()); } draw();
  };
  new IntersectionObserver(e => { visible = e.some(x => x.isIntersecting); }).observe(root); start(); new ResizeObserver(fit).observe(frameOf); requestAnimationFrame(frame);
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="warehouse-robots"]')) mount(el);
export { World, open };
