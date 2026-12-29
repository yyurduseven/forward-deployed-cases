// The doorkeeper. Nothing goes to a robot that has not gone past it. It knows nothing of orders, and it does not trust the part that does.
import { NUMBERS, letterAt } from '../floor/floor.ts';
import type { Cell, Command, FloorMap, RobotCommand } from '../floor/types.ts';
import { atTheEnd, cellOf, quarters, side } from './sight.ts';
import type { Item, Sight, Turtle } from './sight.ts';

/** Why a robot does not get a cell. `who` has it. */
export type No = { why: 'taken'; who: string } | { why: 'shelf' | 'closed' | 'battery' | 'wall' | 'full' | 'stopping' | 'dead' | 'nonsense' | 'lost' } | { why: 'pushed'; who: string };
export type Wish = { what: 'cell'; cell: number } | { what: 'lift' | 'put' };
/** Steps from here to the nearest charger, turns included. */
export type Home = (cell: number, facing: number, loaded: boolean) => number;

/** Everybody within so many cells of a pushed robot stops. */
export const NEAR = 3;
/** The way to a charger can be a third longer than we think, and a little more. */
export const ENOUGH = (steps: number, loaded: boolean): number => Math.ceil((steps * (loaded ? NUMBERS.loaded : NUMBERS.empty) * 4) / 3) + 8;

export type SavedKeeper = { pushed: string[]; waitedFor: string[]; since: (number | null)[][] };

export class Keeper {
  readonly map: FloorMap;
  readonly sight: Sight;
  readonly home: Home;
  /** Robots that a person has pushed. */
  readonly pushed = new Set<string>();
  #out: Command[] = [];
  /** Who has a cell. Worked out anew in every step from what was said, so nothing can be forgotten in here. */
  #has = new Map<number, Turtle>();

  constructor(map: FloorMap, sight: Sight, home: Home, saved?: SavedKeeper) {
    this.map = map; this.sight = sight; this.home = home; if (!saved) return;
    for (const r of saved.pushed) this.pushed.add(r); this.#waitedFor = new Set(saved.waitedFor); sight.turtles.forEach((t, i) => t.open.forEach((c, k) => { const since = saved.since[i]?.[k]; if (since != null) this.#since.set(c, since); }));
  }
  save(): SavedKeeper { return { pushed: [...this.pushed], waitedFor: [...this.#waitedFor], since: this.sight.turtles.map(t => t.open.map(c => this.#since.get(c) ?? null)) }; }

  /** Robots for which somebody has waited in the last step, or that were looking for a way to their charger. */
  #inTheWay = new Set<string>(); #waitedFor = new Set<string>();
  /** Somebody waits for this robot, or it has to get around somebody on its way to a charger. */
  waits(who: string): void { this.#waitedFor.add(who); }

  /** At the beginning of a step, after everything has been heard. */
  begin(): void {
    this.#inTheWay = this.#waitedFor; this.#waitedFor = new Set();
    this.#out = []; this.#has.clear(); for (const t of this.sight.turtles) if (t.state === 'gone') this.pushed.delete(t.id);
    for (const t of this.sight.turtles) if (t.state !== 'gone') for (const cell of [t.cell, ...t.list.map(i => i.cell)]) this.#has.set(cell, t);
    for (const t of this.sight.turtles) if (t.state === 'works' && t.stopping === null && this.#mustStop(t)) this.stop(t);
  }
  owner(cell: number): Turtle | null { return this.#has.get(cell) ?? null; }

  /** A closed cell ahead, a shelf that was not there, or somebody who was pushed. */
  #mustStop(t: Turtle): boolean {
    let loaded = t.shelf !== null;
    return t.list.some(i => { if (i.what !== 'cell') { loaded = i.what === 'lift'; return false; } return this.sight.closed.has(i.cell) || (loaded && this.#shelfIn(t, i.cell)) || this.#pushedNear(i.cell) !== null; });
  }
  /** Another shelf in this cell. The one that this robot is going to lift there does not count. */
  #shelfIn(t: Turtle, cell: number): boolean { return this.sight.standing.has(cell) && !t.list.some(i => i.what === 'lift' && i.cell === cell); }
  #pushedNear(cell: number): string | null {
    const [x, y] = cellOf(cell, this.map.width);
    // where it is now, and where it can still be going until it hears that it has to stop
    for (const t of this.sight.turtles) if (this.pushed.has(t.id)) for (const at of [t.cell, ...t.list.map(i => i.cell)]) { const [a, b] = cellOf(at, this.map.width); if (Math.max(Math.abs(a - x), Math.abs(b - y)) <= NEAR) return t.id; }
    return null;
  }

  /** Asks for the next thing on a robot's list. Null is a yes, and then it has been said. */
  ask(t: Turtle, wish: Wish): No | null {
    // whoever does not know where the shelves are moves nobody
    if (this.sight.lost) return { why: 'lost' };
    if (t.state !== 'works') return { why: 'dead' };
    if (t.stopping !== null) return { why: 'stopping' };
    if (t.list.length >= NUMBERS.list) return { why: 'full' };
    const { width } = this.map, end = atTheEnd(t, width);
    const near = this.pushed.has(t.id) ? t.id : this.#pushedNear(wish.what === 'cell' ? wish.cell : end.cell);
    if (near !== null) return { why: 'pushed', who: near };
    if (wish.what !== 'cell') {
      if (wish.what === 'lift' ? end.loaded || !this.sight.standing.has(end.cell) : !end.loaded) return { why: 'nonsense' };
      if (wish.what === 'put' && (!'Ss'.includes(this.#letter(end.cell)) || this.#shelfIn(t, end.cell))) return { why: 'nonsense' };
      if (end.battery - NUMBERS.arms * NUMBERS[wish.what] < (wish.what === 'lift' ? ENOUGH(this.home(end.cell, end.facing, true), true) : 1)) return { why: 'battery' };
      this.#say(t, { kind: wish.what, robot: t.id, n: t.next }, { what: wish.what, cell: end.cell, n: t.next });
      return null;
    }
    const { cell } = wish, [x, y] = cellOf(cell, width), [ex, ey] = cellOf(end.cell, width);
    if (Math.abs(x - ex) + Math.abs(y - ey) !== 1) return { why: 'nonsense' };
    if (this.#letter(cell) === '#') return { why: 'wall' };
    const has = this.#has.get(cell);
    if (has && has !== t) return { why: 'taken', who: has.id };
    if (this.sight.closed.has(cell)) return { why: 'closed' };
    if (end.loaded && this.#shelfIn(t, cell)) return { why: 'shelf' };
    const to = side(end.cell, cell, width), left = end.battery - (quarters(end.facing, to) + 1) * (end.loaded ? NUMBERS.loaded : NUMBERS.empty), after = this.home(cell, to, end.loaded);
    // Nearer to a charger it may always go. And if somebody waits for it, or somebody stands on that way, it may step aside with less than we like, as long as the straight way to a charger is still in the battery.
    const aside = this.#inTheWay.has(t.id) && left >= after * (end.loaded ? NUMBERS.loaded : NUMBERS.empty) + 4;
    if (left < ENOUGH(after, end.loaded) && !aside && !(left >= 1 && after < this.home(end.cell, end.facing, end.loaded))) return { why: 'battery' };
    this.#has.set(cell, t);
    this.#say(t, { kind: 'go', robot: t.id, n: t.next, cells: [[x, y]] }, { what: 'cell', cell, n: t.next });
    return null;
  }
  #letter(cell: number): string { return letterAt(this.map, ...cellOf(cell, this.map.width)); }

  #say(t: Turtle, command: RobotCommand, item: Item): void {
    t.next += 1; t.list.push(item);
    // several cells in one step are one command
    const last = t.open.at(-1);
    if (command.kind === 'go' && last?.kind === 'go' && this.#fresh.has(last) && last.cells.length < NUMBERS.go) {
      t.next -= 1; item.n = last.n; (last.cells as Cell[]).push(...command.cells); return;
    }
    t.open.push(command); this.#fresh.add(command);
  }
  /** What was said in this step for the first time. */
  #fresh = new Set<RobotCommand>();

  /** Everything on the list that has not begun is void. Its cells come back when the stop was heard, and not before. */
  stop(t: Turtle): void {
    if (t.state !== 'works' || t.stopping !== null) return;
    t.stopping = t.next; t.open = [{ kind: 'stop', robot: t.id, n: t.next }]; t.next += 1;
  }
  call(what: { robot: string } | { cell: number }): void { this.#out.push('robot' in what ? { kind: 'call', robot: what.robot } : { kind: 'call', cell: cellOf(what.cell, this.map.width) }); }
  cannot(order: string, why: string): void { this.#out.push({ kind: 'cannot', order, why }); }

  /** "I have pushed R4." It stops, and so does everybody near it, until somebody says that it stands where it stood. */
  push(robot: string): void { const t = this.sight.turtles.find(t => t.id === robot); if (t && t.state !== 'gone') this.pushed.add(robot); }
  back(robot: string): void { this.pushed.delete(robot); }

  /** At the end of a step: what goes out. What has not been confirmed is said again, in the old order. */
  end(): Command[] {
    this.#fresh.clear(); const { now } = this.sight;
    return [...this.#out, ...this.sight.turtles.flatMap(t => {
      if (t.state !== 'works' || !t.open[0]) return []; for (const c of t.open) if (!this.#since.has(c)) this.#since.set(c, now);
      // if the first one is not heard for a while, it is said alone. In a list of three, a radio that swallows two and lets one through would let the same one through for ever
      return (now - this.#since.get(t.open[0])! > 4 ? t.open.slice(0, 1) : t.open).map(c => (c.kind === 'go' ? { ...c, cells: [...c.cells] } : c));
    })];
  }
  /** When each command was said for the first time. */
  #since = new WeakMap<RobotCommand, number>();
}
