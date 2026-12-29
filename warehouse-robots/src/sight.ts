// What we have heard, and nothing that we only think. The newest word of each robot counts, whatever order the words arrive in.
import { NUMBERS } from '../floor/floor.ts';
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
export type Closed = { by: 'eye' | 'person'; since: number; why: string; cells: number[]; purpose: boolean; asked: number | null; sent: boolean };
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

  constructor(start: Start) {
    this.width = start.map.width;
    for (const s of start.shelves) this.#stand(s.id, s.y * this.width + s.x);
    this.turtles = start.robots.map((r, index) => ({
      id: r.id, index, at: 0, cell: r.y * this.width + r.x, facing: FACING.indexOf(r.facing), shelf: null, battery: r.battery, doing: 'stands', heard: 0,
      list: [], open: [], next: 1, stopping: null, state: 'works',
    }));
  }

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
    if (by === 'person') this.closures = this.closures.filter(c => c.by === 'person' || !c.cells.every(x => cells.includes(x))); this.closures.push({ by, since: at, why, cells, purpose, asked: null, sent: false }); this.#lay();
  }
  #lay(): void { this.closed.clear(); for (const c of [...this.closures].sort((a, b) => Number(a.purpose) - Number(b.purpose))) for (const x of c.cells) this.closed.set(x, c); this.changes += 1; }

  hear(now: number, reports: readonly Report[]): void {
    this.now = now; this.packed = [];
    for (const r of reports) {
      if (r.kind === 'order') this.orders.set(r.order.id, { ...r.order, since: r.at });
      else if (r.kind === 'packed') { this.orders.delete(r.order); this.packed.push(r.order); }
      else if (r.kind === 'closed') this.#close(r.cells.map(c => this.#cell(...c)), 'person', r.why, r.at);
      else if (r.kind === 'free') { const cells = r.cells.map(c => this.#cell(...c)); this.#open(c => c.cells.every(x => cells.includes(x)), r.at); }
      else if (r.kind === 'blocked') { const cell = this.#cell(r.x, r.y); if ((this.#opened.get(cell) ?? -1) < r.at && !this.closed.has(cell)) this.#close([cell], 'eye', SEEN, r.at); }
      else if (r.kind === 'visit-cell') this.#visitCell(this.#cell(r.x, r.y), r.found, r.at);
      else if (r.kind === 'visit') this.#visit(r);
      else if (r.kind === 'robot') this.#robot(r);
    }
    // a robot that works is never silent for longer than this
    for (const t of this.turtles) if (t.state === 'works' && now - t.at > NUMBERS.word + 2) t.state = 'dead';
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
    // it can have put the shelf down and driven on since the last word, so the place is the one on the list
    if (t.shelf !== null && r.shelf !== t.shelf) this.#stand(t.shelf, t.list.find(i => i.what === 'put')?.cell ?? this.#cell(r.x, r.y));
    if (r.shelf !== null && r.shelf !== t.shelf) this.#lift(r.shelf);
    Object.assign(t, { at: r.at, cell: this.#cell(r.x, r.y), facing: FACING.indexOf(r.facing), shelf: r.shelf, battery: r.battery, doing: r.doing, heard: r.heard, state: 'works' });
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
