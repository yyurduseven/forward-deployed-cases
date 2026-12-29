// Puts the parts together. The floor calls this once after every step.
import { letterAt } from '../floor/floor.ts';
import type { Command, MakeSteering, Report, Start } from '../floor/types.ts';
import { Keeper, NEAR } from './keeper.ts';
import type { No, Wish } from './keeper.ts';
import { Sight, atTheEnd, cellOf, side, quarters } from './sight.ts';
import type { Closed, Turtle } from './sight.ts';
import { DEEP, FAR, Ways } from './ways.ts';
import type { Body, Plan } from './ways.ts';
import { Work } from './work.ts';

/** So many things on a list, and not more. Enough for the steps that a lost word takes. */
export const AHEAD = 3;
/** So many steps a robot with a shelf stands between other shelves before it goes first. */
const PATIENCE = 15;
/** After so many steps, two or more who stand are a jam, and then each of them goes first for so many. */
const LONG = 40, TURN = 12;
/** After so long, somebody has to look if an aisle is really still closed. */
const OLD = 200;

export class Steering {
  readonly sight: Sight; readonly ways: Ways; readonly keeper: Keeper; readonly work: Work;
  /** One sentence for each robot: what it does, or for whom it waits. */
  readonly says = new Map<string, string>();
  /** Robots to which somebody was sent, with the step. */
  readonly called = new Map<string, number>();
  now = 0;
  #changes = ''; #costly: Uint8Array; #plans = new Map<number, Plan>();
  /** 2 for an aisle, 1 for a charger, 0 for a table and everything else. A table is no way out for anybody, because somebody stands in there. A charger is one from an aisle, but not from a table next to it. */
  readonly #aisle: Uint8Array;
  /** Dead ends of the map in the morning, and those of now. */
  readonly #ends: Set<number>; #dead: Set<number>;
  /** The last step in which each robot had something on its list. */
  readonly #moved = new Map<number, number>(); #turn: Turtle | null = null;

  constructor(start: Start) {
    this.sight = new Sight(start); this.ways = new Ways(start.map); this.work = new Work(start, this.sight, this.ways);
    const all = (cell: number, facing: number, loaded: boolean): number => { const near = this.ways.table(this.work.chargers, loaded)[cell * 4 + facing]!; return near === FAR ? this.ways.table(this.work.chargers, loaded, true)[cell * 4 + facing]! : near; };
    this.keeper = new Keeper(start.map, this.sight, all);
    // standing is free, but not everywhere: in front of a table, in a door and in a narrow aisle somebody else has to pass
    this.#aisle = Uint8Array.from(this.ways.kind, (k, c) => { const l = letterAt(start.map, ...cellOf(c, start.map.width)); return k !== 1 || l === 'P' ? 0 : l === 'C' ? 1 : 2; }); this.#costly = new Uint8Array(this.ways.size); this.#ends = this.#deadEnds([]); this.#dead = this.#ends;
    const out = (c: number): number => this.ways.around(c).filter(n => this.#aisle[n]).length;
    for (let c = 0; c < this.ways.size; c++) if (this.ways.kind[c] === 1) { if (out(c) === 2) this.#costly[c] = 1; if (this.ways.around(c).some(n => this.#aisle[n] && out(n) <= 1)) this.#costly[c] = 2; }
  }
  /** Cells with one way out, or none. A box or a shelf that stands alone makes new ones. */
  #deadEnds(shut: Iterable<number>): Set<number> {
    const no = new Set(shut), dead = new Set<number>(); for (let c = 0; c < this.ways.size; c++) if (this.ways.kind[c] === 1 && this.ways.around(c).filter(n => this.#aisle[n]! > (this.#aisle[c] === 2 ? 0 : 1) && !no.has(n)).length <= 1) dead.add(c); return dead;
  }

  step(now: number, reports: readonly Report[]): Command[] {
    this.now = now; const { sight, ways, keeper, work } = this; sight.hear(now, reports);
    for (const r of reports) if (r.kind === 'visit') this.called.delete(r.robot);
    const lone = [...sight.standing.keys()].filter(c => ways.kind[c] !== 2), key = `${sight.changes} ${lone.join()}`; if (key !== this.#changes) { this.#changes = key; ways.close(sight.closed.keys(), lone); this.#dead = this.#deadEnds([...sight.closed.keys(), ...lone]); }
    keeper.begin(); this.#people(now); work.step(now);
    for (const s of work.sayings(now)) keeper.cannot(s.order, work.expected.has(s.order) ? `it would be packed ${Math.max(1, work.expected.get(s.order)! - sight.orders.get(s.order)!.due)} steps too late` : 'nobody can bring this shelf in time');

    this.#turn = this.#whoseTurn(now); const parked = new Set<number>(), bodies = sight.turtles.filter(t => t.state !== 'gone').map(t => this.#body(t, now, parked)).sort((a, b) => a.urgent - b.urgent || a.index - b.index), plans = ways.plan(bodies, this.#costly); this.#plans.clear(); for (const p of plans) this.#plans.set(p.index, p);
    for (const p of plans) this.#give(sight.turtles[p.index]!, p);
    for (const t of sight.turtles) if (t.state === 'gone') this.says.set(t.id, 'has been taken off the floor');
    return keeper.end();
  }

  /** Who has to go and look. One name, one place, and only if it is certain. */
  #people(now: number): void {
    const { sight, keeper } = this;
    for (const t of sight.turtles) if (t.state === 'dead' && !this.called.has(t.id)) { this.called.set(t.id, now); keeper.call({ robot: t.id }); }
    const all = sight.closures, w = this.ways.map.width, near = (a: Closed, b: Closed): boolean => a.cells.some(x => b.cells.some(y => Math.abs((x % w) - (y % w)) + Math.abs(Math.floor(x / w) - Math.floor(y / w)) <= 2));
    for (const c of all) {
      // whoever goes to one of two cells next to each other sees the other one, too
      if (c.asked === null && all.some(o => o !== c && o.asked !== null && now - o.asked <= 62 && near(o, c))) continue;
      if (now - Math.max(c.since, c.asked ?? -Infinity) >= (c.asked === null && !c.purpose ? 0 : OLD) && this.#inTheWay(c)) { c.asked = now; keeper.call({ cell: c.cells[0]! }); }
    }
  }
  /** Nobody is sent to a box that is in nobody's way: it stands before a shelf or in a dead end, or around it there is a real detour. */
  #inTheWay(c: Closed): boolean {
    const { ways } = this, around = (x: number): number[] => ways.around(x); if (c.cells.some(x => around(x).some(n => ways.kind[n] === 2 && !around(n).some(m => ways.kind[m] === 1 && !this.sight.closed.has(m))))) return true;
    const next = c.cells.flatMap(around).filter(x => ways.kind[x] === 1 && !c.cells.includes(x)); if (c.cells.some(x => this.#ends.has(x))) return true;
    for (const a of next) for (const b of next) if (a < b) { const now = this.ways.far(a, 0, b, true), open = this.ways.table([b], true, true)[a * 4]!; if (now > open + 6) return true; } return false;
  }

  #body(t: Turtle, now: number, parked: Set<number>): Body {
    const w = this.ways.map.width, end = atTheEnd(t, w), stands = t.state !== 'works' || t.doing === 'blocked' || t.stopping !== null, holds: Body['holds'] = []; let k = t.at - now, cell = t.cell, facing = t.facing, a = 0;
    // its own cells, with the steps in which it is probably there
    for (const i of t.list) { if (i.what !== 'cell') { k += 2; continue; } const to = side(cell, i.cell, w); k += quarters(facing, to) + 1; holds.push({ cell, a, b: stands ? DEEP : Math.max(1, k - 1) }); a = Math.max(0, k); cell = i.cell; facing = to; }
    for (const i of t.list) if (i.what !== 'cell' && i === t.list.at(-1)) k = Math.max(k, t.at - now + end.steps);
    const from = Math.min(DEEP, Math.max(0, t.at + end.steps - now)); holds.push({ cell: end.cell, a, b: stands ? DEEP : from });
    // among those of one kind, whoever is nearer to its goal goes first. Otherwise somebody stands in front of a table until everybody with an earlier promise has come from far away
    const legs = stands ? [] : this.work.legs(t, now, parked), trip = this.work.trips.get(t.id), due = legs[0] ? Math.min(9999, this.ways.far(end.cell, end.facing, legs[0].goal, legs[0].loaded)) : 9999;
    // whoever has just lifted a shelf between other shelves is in a dead end, too: there is one way out, and somebody can stand in it who wants to come in
    // But only if it does not get out by itself: always letting them go first costs two orders of a hundred
    if (t.list.length > 0) this.#moved.set(t.index, now); const waits = now - (this.#moved.get(t.index) ?? now) > PATIENCE;
    const urgent = (this.#dead.has(end.cell) && trip?.stage !== 'pack' ? 1 : waits && end.loaded && this.ways.kind[end.cell] === 2 && end.cell !== trip?.place ? 2 : end.loaded ? 3 : trip ? 4 : this.work.charging.has(t.id) ? 5 : 6) * 10000 + due;
    return { index: t.index, cell: end.cell, facing: end.facing, from, legs, holds, stuck: stands, urgent: t.state !== 'works' ? -1 : t === this.#turn ? 0 : urgent };
  }
  /** "After you" has gone on for too long, whatever the reason: one after the other, each of those who stand gets to choose its way before everybody else. */
  #whoseTurn(now: number): Turtle | null {
    const all = this.sight.turtles.filter(t => { if (t.state !== 'works' || t.stopping !== null || t.list.length > 0 || now - (this.#moved.get(t.index) ?? now) <= LONG) return false; const trip = this.work.trips.get(t.id), charger = this.work.charging.get(t.id); return charger !== undefined ? charger !== t.cell : trip !== undefined && trip.stage !== 'pack'; });
    return all.length < 2 ? null : all[Math.floor(now / TURN) % all.length]!;
  }

  /** Gives a robot the next things of its way, as many as the keeper allows. */
  #give(t: Turtle, plan: Plan): void {
    const { keeper, ways, work, sight } = this, trip = work.trips.get(t.id), w = ways.map.width; let no: No | null = null;
    if (t.state === 'works' && t.stopping === null) {
      for (let i = 1; i < plan.cells.length && t.list.length < AHEAD; i++) {
        const cell = plan.cells[i]!, was = plan.cells[i - 1]!; if (cell === was) { if (plan.facings[i] !== plan.facings[i - 1]) continue; break; }
        // somebody else is planned to be there before: the order of the plan is kept, also if one of them is late
        const first = ways.other(t.index, cell, 0, plan.from + i - 1); if (first !== null) { no = { why: 'taken', who: sight.turtles[first]!.id }; break; }
        no = keeper.ask(t, { what: 'cell', cell }); if (no) break;
      }
      const end = atTheEnd(t, w), act = (wish: Wish): void => { no = keeper.ask(t, wish) ?? no; };
      if (work.charging.has(t.id)) { /* first the battery */ }
      else if (trip?.stage === 'fetch' && !end.loaded && end.cell === sight.where.get(trip.shelf) && t.list.length < AHEAD + 2) act({ what: 'lift' });
      else if (trip?.stage === 'back' && end.loaded && end.cell === trip.place && t.list.length < AHEAD + 2) act({ what: 'put' });
    }
    // on its way to a charger it may have to drive around somebody, and that is not nearer at first
    if (work.charging.has(t.id)) keeper.waits(t.id); const who = this.#before(t, plan, no); if (who !== null) keeper.waits(who); this.says.set(t.id, this.#sentence(t, no, who));
  }
  /** For whom it waits: whoever has the next cell of its way, or is planned to be there first. */
  #before(t: Turtle, plan: Plan, no: No | null): string | null {
    if (t.state !== 'works' || t.stopping !== null || t.list.length > 0 || no?.why === 'closed' || no?.why === 'pushed') return null; if (no?.why === 'taken') return no.who; if (no?.why === 'battery') return null;
    const { ways, sight, keeper } = this, next = plan.cells.findIndex(c => c !== plan.cells[0]), first = next > 0 ? ways.other(t.index, plan.cells[next]!, 0, plan.from + next - 1) : null; if (first !== null) return sight.turtles[first]!.id;
    // the plan does not move at all: then it is about the straight way
    const leg = this.work.legs(t, this.now, new Set())[0]; if (next > 0 || !leg || leg.goal === t.cell) return null; const far = ways.table([leg.goal], leg.loaded), straight = ways.around(t.cell).map(c => ({ c, far: far[c * 4 + side(t.cell, c, ways.map.width)]! })).sort((a, b) => a.far - b.far)[0]; if (!straight || straight.far >= FAR) return null; const has = keeper.owner(straight.c), later = ways.other(t.index, straight.c, 0, DEEP); return has && has !== t ? has.id : later !== null ? sight.turtles[later]!.id : null;
  }

  /** The truth about one robot, in the words of somebody who works there. */
  #sentence(t: Turtle, no: No | null, who: string | null): string {
    const { work, keeper, ways } = this, trip = work.trips.get(t.id), charger = work.charging.get(t.id);
    if (t.state === 'dead') return 'is dead. Somebody is on the way';
    if (keeper.pushed.has(t.id)) return t.stopping !== null || t.list.length > 0 ? 'was pushed. We have told it to stop' : 'was pushed. It stands still until somebody says that it is back';
    if (t.stopping !== null || no?.why === 'stopping') return 'stops, and thinks again';
    if (charger === t.cell) return t.shelf ? `charges, with ${t.shelf} on its back` : 'charges';
    const order = trip ? work.wanted(trip.shelf).find(o => trip.table === null || o.table === trip.table) : undefined;
    const does = charger !== undefined ? `is on its way to a charger${t.shelf ? `, with ${t.shelf} on its back` : ''}` : !trip ? (t.list.length > 0 ? 'has nothing to do, and drives out of the way' : 'has nothing to do') : trip.stage === 'fetch' && t.shelf !== null && t.shelf !== trip.shelf ? `puts ${t.shelf} down, and then fetches ${trip.shelf}` : trip.stage === 'fetch' ? `fetches ${trip.shelf}${order ? ` for ${order.id}` : ', which stands in the way'}` : trip.stage === 'back' ? `takes ${trip.shelf} back` : trip.stage === 'pack' ? `stands at ${trip.table} until ${order?.id ?? 'the last order'} is packed` : `brings ${trip.shelf} to ${trip.table}`;
    if (t.list.length > 0 || trip?.stage === 'pack') return does;
    if (no?.why === 'pushed') return `${does}. It waits, because ${no.who} was pushed near here`;
    if (no?.why === 'closed') return `${does}. It waits before a closed aisle`;
    // no way at all: that is worse than waiting for somebody, and it comes first
    const leg = work.legs(t, this.now, new Set())[0], shut = leg !== undefined && (trip !== undefined || charger !== undefined) && (leg.goal === t.cell ? trip?.stage === 'back' : ways.far(t.cell, t.facing, leg.goal, leg.loaded) >= FAR);
    if (shut) return `${does}. No way is open for it now`;
    if (no?.why === 'battery') return `${does}. Its battery is too low for that`;
    return who !== null ? `${does}. It waits for ${who}` : trip || charger !== undefined ? `${does}. It waits until its way is free` : does;
  }

  /** A person has pushed it a little. Everybody within three cells stops. */
  push(robot: string): void { this.keeper.push(robot); }
  back(robot: string): void { this.keeper.back(robot); }
  /** The cells that it will drive over: what it has been told, and what we plan after that. */
  line(robot: string): number[] { const t = this.sight.turtles.find(t => t.id === robot)!, all = [t.cell, ...t.list.map(i => i.cell), ...(this.#plans.get(t.index)?.cells ?? [])]; return all.filter((c, i) => c !== all[i - 1]); }
  /** The place of a robot in words that one can walk to. */
  place(robot: string): string { const t = this.sight.turtles.find(t => t.id === robot)!, [x, y] = cellOf(t.cell, this.ways.map.width); return `row ${y}, cell ${x}`; }
}
export { NEAR };

const make: MakeSteering = start => { const s = new Steering(start); return (now, reports) => s.step(now, reports); };
export default make;
