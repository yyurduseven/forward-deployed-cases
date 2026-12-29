// What we have heard, and nothing that we only think. The newest word of each robot counts, whatever order the words arrive in.
import { NUMBERS, letterAt } from '../floor/floor.ts';
import type { Command, Doing, Order, Report, RobotCommand, Start } from '../floor/types.ts';

/** Directions are 0 to 3: up, right, down, left. */
export const FACING = ['N', 'E', 'S', 'W'] as const;
/** One thing on a robot's list, with the cell in which it happens. */
export type Item = { what: 'cell' | 'lift' | 'put'; cell: number; n: number };
export type Turtle = {
  id: string; index: number;
  /** The step in which all of this was true. */
  at: number; cell: number; facing: number; shelf: string | null; battery: number; doing: Doing; heard: number;
  /** Everything we have said and that is not done yet, heard or not. */
  list: Item[];
  /** The commands that it has not confirmed. They are said again in every step. */
  open: RobotCommand[];
  /** The number of the next command. */
  next: number;
  /** The number of a stop that is not finished. Until then it gets nothing new. */
  stopping: number | null;
  state: 'works' | 'dead' | 'gone';
};
/** Why cells are closed: a robot has seen something, or a person has said so. Only a person can open the second kind. `purpose`: nobody can carry it away. `asked`: when somebody was last sent, or came back. `sent`: somebody is on the way there now. */
export type Closed = { by: 'eye' | 'person'; since: number; why: string; cells: number[]; /** The cells that this person has named. Others may have been added later. */ named: number[]; purpose: boolean; asked: number | null; sent: boolean };
/** Everything that this program would have to remember if somebody pulls the plug. */
export type SavedSight = { turtles: Turtle[]; standing: [number, string][]; orders: (Order & { since: number })[]; closures: Closed[]; changes: number; now: number; opened: [number, number][] };
/** Aisles that people close on purpose. For everything else, somebody can carry it away. */
const ON_PURPOSE = /sweep|wet|spill|clean|wash|paint|repair|dry/i;
const SEEN = 'something is there';

export class Sight {
  readonly width: number;
  readonly turtles: Turtle[];
  /** Shelves that stand somewhere, by cell. */
  readonly standing = new Map<number, string>();
  /** The cell of each shelf that stands. A shelf on a robot is not here. */
  readonly where = new Map<string, number>();
  readonly orders = new Map<string, Order & { since: number }>();
  /** Each closing by itself. Two of them can lie over one cell, and then one word that it is free is not enough. */
  closures: Closed[] = [];
  /** By cell, worked out from the closures. */
  readonly closed = new Map<number, Closed>();
  /** Counts up when a cell closes or opens, so that others know when their ways are old. */
  changes = 0;
  now = 0;
  /** What has happened in this step, in words that the others can use. */
  packed: string[] = [];
  #opened = new Map<number, number>();
  /** A robot has heard more than we have ever said. So this program has started again and has forgotten the day: it does not know where the shelves are, and nothing that it says is safe. */
  lost = false;
  /** Somebody else steers, and we only listen. */
  readonly listens: boolean;
  /** The step in which this program woke up. Nobody is silent for longer than it has been listening. */
  #awake = 0;
  readonly #isPlace: (cell: number) => boolean;

  constructor(start: Start, { saved, listens = false }: { saved?: SavedSight; listens?: boolean } = {}) {
    this.width = start.map.width; this.listens = listens; this.#isPlace = c => 'Ss'.includes(letterAt(start.map, c % this.width, Math.floor(c / this.width)));
    if (saved) {
      for (const [cell, shelf] of saved.standing) this.#stand(shelf, cell); for (const o of saved.orders) this.orders.set(o.id, o);
      this.turtles = saved.turtles; this.closures = saved.closures; this.#opened = new Map(saved.opened); this.#lay(); this.changes = saved.changes; this.now = saved.now; return;
    }
    for (const s of start.shelves) this.#stand(s.id, s.y * this.width + s.x);
    this.turtles = start.robots.map((r, index) => ({
      id: r.id, index, at: 0, cell: r.y * this.width + r.x, facing: FACING.indexOf(r.facing), shelf: null, battery: r.battery, doing: 'stands', heard: 0,
      list: [], open: [], next: 1, stopping: null, state: 'works',
    }));
  }
  save(): SavedSight { return { turtles: this.turtles, standing: [...this.standing], orders: [...this.orders.values()], closures: this.closures, changes: this.changes, now: this.now, opened: [...this.#opened] }; }
  /** The program was away for a while. What was said in that time is lost, so everybody gets the time to say something again. The open orders come from the office. */
  wake(now: number, open: readonly Order[]): void { this.#awake = now; for (const c of this.closures) if (c.sent) { c.sent = false; c.asked = null; } const old = new Map(this.orders); this.orders.clear(); for (const o of open) this.orders.set(o.id, old.get(o.id) ?? { ...o, since: now }); }

  #stand(shelf: string, cell: number): void { this.standing.set(cell, shelf); this.where.set(shelf, cell); }
  #lift(shelf: string): void { const cell = this.where.get(shelf); if (cell !== undefined) { this.standing.delete(cell); this.where.delete(shelf); } }
  #cell = (x: number, y: number): number => y * this.width + x;
  /** Takes away some closings. A cell is open again only if none of the others lies over it. */
  #open(which: (c: Closed) => boolean, at: number): void {
    const gone = this.closures.filter(which); if (gone.length === 0) return; this.closures = this.closures.filter(c => !gone.includes(c)); this.#lay();
    for (const c of gone) for (const cell of c.cells) if (!this.closed.has(cell)) this.#opened.set(cell, at);
  }
  #close(cells: number[], by: Closed['by'], why: string, at: number, purpose = by === 'person' && ON_PURPOSE.test(why)): void {
    // what a robot has seen there was this
    if (by === 'person') this.closures = this.closures.filter(c => c.by === 'person' || !c.cells.every(x => cells.includes(x))); this.closures.push({ by, since: at, why, cells, named: cells, purpose, asked: null, sent: false }); this.#lay();
  }
  #lay(): void { this.closed.clear(); for (const c of [...this.closures].sort((a, b) => Number(a.purpose) - Number(b.purpose))) for (const x of c.cells) this.closed.set(x, c); this.changes += 1; }

  hear(now: number, reports: readonly Report[]): void {
    this.now = now; this.packed = [];
    for (const r of reports) {
      if (r.kind === 'order') this.orders.set(r.order.id, { ...r.order, since: r.at });
      else if (r.kind === 'packed') { this.orders.delete(r.order); this.packed.push(r.order); }
      else if (r.kind === 'closed') this.#close(r.cells.map(c => this.#cell(...c)), 'person', r.why, r.at);
      else if (r.kind === 'free') { const cells = r.cells.map(c => this.#cell(...c)); this.#open(c => c.named.every(x => cells.includes(x)), r.at); }
      else if (r.kind === 'blocked') { const cell = this.#cell(r.x, r.y); if ((this.#opened.get(cell) ?? -1) < r.at && !this.closed.has(cell)) this.#close([cell], 'eye', SEEN, r.at); }
      else if (r.kind === 'visit-cell') this.#visitCell(this.#cell(r.x, r.y), r.found, r.at);
      else if (r.kind === 'visit') this.#visit(r);
      else if (r.kind === 'robot') this.#robot(r);
    }
    // a robot that works is never silent for longer than this
    for (const t of this.turtles) if (t.state === 'works' && now - Math.max(t.at, this.#awake) > NUMBERS.word + 2) t.state = 'dead';
  }

  #visitCell(cell: number, found: 'cleared' | 'stays' | 'nothing', at: number): void {
    const w = this.width, here = this.closures.filter(c => c.cells.includes(cell)), next = (c: Closed): boolean => c.by === 'eye' && c.cells.some(x => Math.abs((x % w) - (cell % w)) + Math.abs(Math.floor(x / w) - Math.floor(cell / w)) <= 2);
    for (const c of here) { c.sent = false; c.asked = at; }
    if (found === 'stays') {
      if (here.length === 0) { this.#close([cell], 'person', 'somebody has closed it', at, true); return; }
      // what robots have seen right next to it belongs to it. Otherwise somebody walks there once for each cell of one wet floor
      const beside = this.closures.filter(c => !here.includes(c) && next(c)); here[0]!.cells = [...here[0]!.cells, ...beside.flatMap(c => c.cells)]; this.closures = this.closures.filter(c => !beside.includes(c));
      for (const c of here) { c.by = 'person'; c.purpose = true; if (c.why === SEEN) c.why = 'somebody has closed it'; } this.#lay(); return;
    }
    // A cell with a robot in it is not closed, whatever lies around it. So "nothing" in there says nothing about the others
    if (found === 'nothing' && this.turtles.some(t => t.state !== 'gone' && t.cell === cell)) { this.#open(c => c.by === 'eye' && c.cells.includes(cell), at); return; }
    // what robots have seen right next to it was probably the same box. If not, the next one will see it again
    this.#open(c => (found === 'cleared' ? !c.purpose : true) && (here.includes(c) || next(c)), at);
  }

  #visit(r: Extract<Report, { kind: 'visit' }>): void {
    const t = this.turtles.find(t => t.id === r.robot)!;
    t.cell = this.#cell(r.x, r.y);
    if (r.found === 'taken-away') { if (r.shelf) this.#stand(r.shelf, t.cell); this.#fresh(t); t.shelf = null; t.state = 'gone'; }
    // it has forgotten everything, and what it says in this step is newer than this
    if (r.found === 'restarted') { this.#fresh(t); t.state = 'works'; t.at = r.at - 1; }
    if (r.found === 'nothing' && t.state === 'dead') { t.state = 'works'; t.at = r.at - 1; }
  }
  #fresh(t: Turtle): void { t.list = []; t.open = []; t.next = 1; t.heard = 0; t.stopping = null; t.doing = 'stands'; }

  #robot(r: Extract<Report, { kind: 'robot' }>): void {
    const t = this.turtles.find(t => t.id === r.robot)!;
    if (r.at <= t.at || t.state === 'gone') return;
    // it can have put the shelf down and driven on since the last word, so the place is the one on the list. If we have not said it, it is a shelf place near by
    const here = this.#cell(r.x, r.y), put = t.list.find(i => i.what === 'put')?.cell ?? [here, t.cell].find(c => this.#isPlace(c) && !this.standing.has(c)) ?? here;
    // it counts from 1 again: somebody has switched it off and on, and has told nobody
    if (r.heard < t.heard) this.#fresh(t); if (r.heard >= t.next && !this.listens) this.lost = true;
    if (t.shelf !== null && r.shelf !== t.shelf) this.#stand(t.shelf, put);
    if (r.shelf !== null && r.shelf !== t.shelf) this.#lift(r.shelf);
    Object.assign(t, { at: r.at, cell: here, facing: FACING.indexOf(r.facing), shelf: r.shelf, battery: r.battery, doing: r.doing, heard: r.heard, state: 'works' });
    t.open = t.open.filter(c => c.n > r.heard);
    if (t.stopping !== null) {
      // a lift or a put that has begun is still finished after a stop
      if (r.heard >= t.stopping && r.left === 0) { t.stopping = null; t.list = []; }
      return;
    }
    t.list = t.list.slice(t.list.filter(i => i.n <= r.heard).length - r.left);
  }
}

/** What a robot will be when it has done everything that it has been told, and how many steps that takes from its last word. */
export function atTheEnd(t: Turtle, width: number): { cell: number; facing: number; loaded: boolean; battery: number; steps: number } {
  let { cell, facing, battery } = t, loaded = t.shelf !== null, steps = 0;
  for (const i of t.list) {
    if (i.what !== 'cell') { steps += NUMBERS[i.what]; battery -= NUMBERS.arms * NUMBERS[i.what]; loaded = i.what === 'lift'; continue; }
    const to = side(cell, i.cell, width), turns = quarters(facing, to), unit = loaded ? NUMBERS.loaded : NUMBERS.empty;
    steps += turns + 1; battery -= unit * (turns + 1); facing = to; cell = i.cell;
  }
  return { cell, facing, loaded, battery, steps };
}
/** The direction from a cell to the one next to it. */
export const side = (from: number, to: number, width: number): number => (to === from - width ? 0 : to === from + 1 ? 1 : to === from + width ? 2 : 3);
export const quarters = (from: number, to: number): number => [0, 1, 2, 1][(to - from + 4) % 4]!;
export const cellOf = (cell: number, width: number): [number, number] => [cell % width, Math.floor(cell / width)];
export type { Command };
