// Ways through the grid and through the next steps. It knows cells and robots by number, and nothing of shelves, orders or reasons.
import { letterAt } from '../floor/floor.ts';
import type { FloorMap } from '../floor/types.ts';

export const FAR = 0xffff;
/** So many steps deep is the search. What is behind that, is known from the tables. */
export const DEEP = 40;
/** Between two robots in one cell there are at least so many steps, because the second one has to wait until the first one was heard. */
export const GAP = 1;
/** Nobody gets away in less: the word has to arrive, it turns, it drives. */
const AWAY = 3;

export type Leg = { goal: number; loaded: boolean; /** Steps that it stays there. */ stay: number };
export type Plan = { index: number; /** Step by step: cell and direction, beginning with the end of its list. */ cells: number[]; facings: number[]; /** The step, counted from now, of the first entry. */ from: number; found: boolean };
export type Body = { index: number; cell: number; facing: number; /** In so many steps it is there. */ from: number; legs: Leg[]; /** Its own cells until then, with the first and the last step. */ holds: { cell: number; a: number; b: number }[]; /** It will not move, whoever comes. */ stuck: boolean; urgent: number };

export class Ways {
  readonly map: FloorMap;
  readonly size: number;
  /** Per cell: 0 wall, 1 a robot with a shelf may pass, 2 only without (a shelf place). */
  readonly kind: Uint8Array;
  /** 2 for an aisle, 1 for a charger, 0 for everything else. */
  readonly #aisle: Uint8Array;
  readonly #next: Int32Array;
  #closed = new Uint8Array(0); #lone = new Uint8Array(0); #gap = new Uint8Array(0);
  #tables = new Map<string, Uint16Array>();
  #taken: Uint8Array;
  #stand: Uint8Array;
  // the search uses the same memory again and again; a stamp says what belongs to this search
  #stamp: Uint32Array; #parent: Int32Array; #run = 0;

  constructor(map: FloorMap) {
    this.map = map; this.size = map.width * map.height;
    const letters = Array.from({ length: this.size }, (_, c) => letterAt(map, c % map.width, Math.floor(c / map.width))); this.kind = Uint8Array.from(letters, l => (l === '#' ? 0 : 'Ss'.includes(l) ? 2 : 1)); this.#aisle = Uint8Array.from(letters, l => (l === '.' ? 2 : l === 'C' ? 1 : 0));
    this.#next = Int32Array.from({ length: this.size * 4 }, (_, i) => { const c = i >> 2, x = c % map.width, y = Math.floor(c / map.width), [dx, dy] = ([[0, -1], [1, 0], [0, 1], [-1, 0]] as const)[i & 3]!; const l = letterAt(map, x + dx, y + dy); return l === '#' ? -1 : c + dx + dy * map.width; });
    this.#closed = new Uint8Array(this.size); this.#lone = new Uint8Array(this.size); this.#gap = new Uint8Array(this.size);
    this.#taken = new Uint8Array((DEEP + 1) * this.size);
    this.#stand = new Uint8Array(this.size);
    this.#stamp = new Uint32Array((DEEP + 1) * this.size * 4); this.#parent = new Int32Array((DEEP + 1) * this.size * 4);
  }
  /** The cells that are closed now, and those in which a shelf stands alone where no shelf belongs. Nobody with a shelf gets past that one. All tables are made again when they are needed. */
  /** `gaps`: empty shelf places through which a shelf from behind may be carried out. */
  close(cells: Iterable<number>, lone: Iterable<number> = [], gaps: Iterable<number> = []): void { this.#closed.fill(0); this.#lone.fill(0); this.#gap.fill(0); for (const c of cells) this.#closed[c] = 1; for (const c of lone) this.#lone[c] = 1; for (const c of gaps) this.#gap[c] = 1; for (const k of this.#tables.keys()) if (!k.startsWith('map')) this.#tables.delete(k); }

  /** The way out for a shelf that stands behind others: through as few of them as possible, to where a robot with a shelf can get to the goal. `places` are the shelf places on it, from the inside to the outside. Null if there is a wall around it. */
  dig(from: number, goals: readonly number[], full: (cell: number) => boolean): { places: number[]; steps: number } | null {
    const far = this.table(goals, true, true, false), near = (c: number): number => Math.min(far[c * 4]!, far[c * 4 + 1]!, far[c * 4 + 2]!, far[c * 4 + 3]!), lines: number[][] = [[from]], best = new Map([[from, 0]]), parent = new Map<number, number>();
    for (let f = 0; f < lines.length; f++) for (const c of lines[f] ?? []) {
      if (best.get(c)! < f) continue; if (near(c) < FAR) { const all: number[] = []; for (let x: number | undefined = c; x !== undefined; x = parent.get(x)) all.push(x); return { places: all.reverse().slice(1).filter(x => this.kind[x] === 2), steps: all.length + near(c) }; }
      for (const n of this.around(c)) { const g = f + 1 + (this.kind[n] === 2 && full(n) ? 60 : 0) + (this.#closed[n] ? 200 : 0); if (g < (best.get(n) ?? Infinity)) { best.set(n, g); parent.set(n, c); (lines[g] ??= []).push(n); } }
    }
    return null;
  }

  /** The cells next to this one that are no wall: up, right, down, left. At the edge of the map there is nothing, and not the other side. */
  around(cell: number): number[] { return [0, 1, 2, 3].map(f => this.#next[cell * 4 + f]!).filter(c => c >= 0); }
  /** Ways out of a cell: aisles, and for an aisle also a charger. A table is no way out for anybody, because somebody stands in there. */
  out(cell: number): number[] { const aisle = this.#aisle[cell] === 2; return this.around(cell).filter(n => this.#aisle[n]! > (aisle ? 0 : 1)); }
  /** Cells with one way out, or none. A box or a shelf that stands alone makes new ones. */
  deadEnds(shut: Iterable<number> = []): Set<number> { const no = new Set(shut), dead = new Set<number>(); for (let c = 0; c < this.size; c++) if (this.kind[c] === 1 && this.out(c).filter(n => !no.has(n)).length <= 1) dead.add(c); return dead; }

  /** Steps to the nearest of these goals from every cell and direction. With a shelf, shelf places are only beginnings and ends. */
  table(goals: readonly number[], loaded: boolean, evenClosed = false, gaps = true): Uint16Array {
    const key = `${gaps ? '' : 'map'}${evenClosed ? 'open' : ''}${loaded ? 'L' : 'E'}${goals.join()}`, old = this.#tables.get(key); if (old) return old;
    const far = new Uint16Array(this.size * 4).fill(FAR), line: number[] = [];
    for (const g of goals) for (let f = 0; f < 4; f++) { far[g * 4 + f] = 0; line.push(g * 4 + f); }
    // backward: who could have come here with one move or one turn?
    for (let i = 0; i < line.length; i++) {
      const s = line[i]!, d = far[s]! + 1, cell = s >> 2, f = s & 3;
      for (const turned of [cell * 4 + ((f + 1) & 3), cell * 4 + ((f + 3) & 3)]) if (far[turned] === FAR) { far[turned] = d; line.push(turned); }
      const from = this.#next[cell * 4 + ((f + 2) & 3)]!;
      // nobody drives into a closed cell, and nobody with a shelf passes a shelf place
      if (from < 0 || far[from * 4 + f] !== FAR || (!evenClosed && this.#closed[cell]) || (loaded && !evenClosed && this.#lone[cell]) || (loaded && this.kind[cell] === 2 && !goals.includes(cell) && !(gaps && this.#gap[cell]))) continue;
      far[from * 4 + f] = d; line.push(from * 4 + f);
    }
    this.#tables.set(key, far);
    return far;
  }
  far(cell: number, facing: number, goal: number, loaded: boolean): number { return this.table([goal], loaded)[cell * 4 + facing]!; }

  /** Ways for everybody, one after the other: who stands here first in the list may choose first. */
  plan(bodies: readonly Body[], costly: Uint8Array): Plan[] {
    this.#taken.fill(0); this.#stand.fill(0);
    for (const b of bodies) {
      for (const h of b.holds) this.#take(b.index, h.cell, h.a, h.b);
      const end = b.holds.at(-1)!; this.#take(b.index, end.cell, end.a, b.stuck ? DEEP : b.from + AWAY); this.#stand[b.cell] = b.index + 1;
    }
    return bodies.map(b => {
      if (b.stuck) return { index: b.index, cells: [b.cell], facings: [b.facing], from: b.from, found: true };
      this.#stand[b.cell] = 0;
      const plan: Plan = { index: b.index, cells: [b.cell], facings: [b.facing], from: b.from, found: true };
      for (const leg of b.legs) {
        const k = plan.from + plan.cells.length - 1; if (k >= DEEP) break;
        const part = this.#search(b.index, plan.cells.at(-1)!, plan.facings.at(-1)!, k, leg, costly);
        if (!part) { plan.found = false; break; }
        plan.cells.push(...part.cells); plan.facings.push(...part.facings);
        if (!part.there) break;
        for (let i = 0; i < leg.stay && plan.from + plan.cells.length <= DEEP; i++) { plan.cells.push(leg.goal); plan.facings.push(plan.facings.at(-1)!); }
      }
      // where the plan ends, it stands. If somebody else is planned to come there later, it has to get out of the way
      const end = plan.cells.at(-1)!, k = plan.from + plan.cells.length - 1; if (plan.found && k < DEEP) { const part = this.#search(b.index, end, plan.facings.at(-1)!, k, { goal: end, loaded: b.legs.at(-1)?.loaded === true && this.kind[end] !== 2, stay: DEEP }, costly); if (part) { plan.cells.push(...part.cells); plan.facings.push(...part.facings); } else plan.found = false; }
      while (plan.from + plan.cells.length <= DEEP) { plan.cells.push(plan.cells.at(-1)!); plan.facings.push(plan.facings.at(-1)!); }
      for (let i = 0; i < plan.cells.length;) { let j = i; while (j + 1 < plan.cells.length && plan.cells[j + 1] === plan.cells[i]) j++; this.#take(b.index, plan.cells[i]!, plan.from + i, plan.from + j); i = j + 1; }
      return plan;
    });
  }
  #take(index: number, cell: number, a: number, b: number): void { for (let k = Math.max(0, a - GAP); k <= Math.min(DEEP, b + GAP); k++) this.#taken[k * this.size + cell] = index + 1; }
  /** Somebody else who is planned to be in this cell in one of these steps. */
  other(index: number, cell: number, from: number, to: number): number | null { for (let k = Math.max(0, from); k <= Math.min(DEEP, to); k++) { const who = this.#taken[k * this.size + cell]!; if (who !== 0 && who !== index + 1) return who - 1; } return null; }

  /** The best first by steps so far and steps that are at least left. Ends at the goal, or at the last step with the way that is nearest. */
  #search(index: number, cell0: number, facing0: number, k0: number, leg: Leg, costly: Uint8Array): { cells: number[]; facings: number[]; there: boolean } | null {
    const { goal, loaded, stay } = leg, far = this.table([goal], loaded), layer = this.size * 4, me = index + 1, run = ++this.#run;
    const lines: number[][] = [], put = (f: number, node: number, parent: number): void => { if (this.#stamp[node] === run) return; this.#stamp[node] = run; this.#parent[node] = parent; (lines[f] ??= []).push(node); };
    const h = (s: number): number => Math.min(far[s]!, 400), free = (c: number, k: number): boolean => { const who = this.#taken[k * this.size + c]!; return who === 0 || who === me; };
    const first = k0 * layer + cell0 * 4 + facing0; put(h(cell0 * 4 + facing0), first, -1);
    for (let f = 0, seen = 0; f < lines.length; f++) {
      const line = lines[f]; if (!line) continue;
      while (line.length > 0) {
        const node = line.pop()!, k = Math.floor(node / layer), s = node - k * layer, cell = s >> 2, dir = s & 3, extra = f - (k - k0) - h(s);
        let there = cell === goal; if (there) for (let j = k; j <= Math.min(DEEP, k + stay); j++) if (!free(cell, j)) { there = false; break; }
        if (there || k === DEEP) { const cells: number[] = [], facings: number[] = []; for (let n = node; n !== first; n = this.#parent[n]!) { const q = n % layer; cells.push(q >> 2); facings.push(q & 3); } return { cells: cells.reverse(), facings: facings.reverse(), there }; }
        if (++seen > 20000) return null;
        const k1 = k + 1, add = (s1: number, more: number): void => put(k1 - k0 + h(s1) + extra + more, k1 * layer + s1, node);
        if (free(cell, k1)) { add(s, costly[cell]!); add(cell * 4 + ((dir + 1) & 3), 0); add(cell * 4 + ((dir + 3) & 3), 0); }
        const to = this.#next[s]!;
        if (to >= 0 && !this.#closed[to] && !(loaded && (this.#lone[to] || (this.kind[to] === 2 && to !== goal && !this.#gap[to]))) && free(to, k1)) add(to * 4 + dir, this.#stand[to] ? 4 : 0);
      }
    }
    return null;
  }
}
