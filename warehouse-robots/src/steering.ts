// Puts the parts together. The floor calls this once after every step.
import type { Cell, Command, MakeSteering, Order, Report, Start } from '../floor/types.ts';
import { HALLS, nameOf } from './halls.ts';
import type { Hall } from './halls.ts';
import { Keeper, NEAR } from './keeper.ts';
import type { No, SavedKeeper, Wish } from './keeper.ts';
import { Sight, atTheEnd, cellOf, side, quarters } from './sight.ts';
import type { Closed, SavedSight, Turtle } from './sight.ts';
import { DEEP, FAR, Ways } from './ways.ts';
import type { Body, Plan } from './ways.ts';
import { Work } from './work.ts';
import type { SavedWork } from './work.ts';

type Saved = { sight: SavedSight; keeper: SavedKeeper; work: SavedWork; says: [string, string][]; called: [string, number][]; moved: [number, number][] };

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
  /** Dead ends of the map in the morning, and those of now. */
  readonly #ends: Set<number>; #dead: Set<number>;
  /** The last step in which each robot had something on its list. */
  readonly #moved = new Map<number, number>(); #turn: Turtle | null = null;

  /** Cells in which nobody may stand without need. */
  readonly #free: Set<number>; readonly #hall: Hall | undefined;
  /** The open orders, as the office knows them, if this program has just been started again with what it had saved. */
  #again: readonly Order[] | null = null;

  /** `keepFree`: people make this list, by walking around and looking. `listens`: somebody else steers. `saved`: what another one of us had saved. `open`: it was away for a while, and these are the open orders from the office. Without them it goes on in the next step. */
  constructor(start: Start, { keepFree, listens = false, saved, open }: { keepFree?: readonly Cell[]; listens?: boolean; saved?: string; open?: readonly Order[] } = {}) {
    const old = saved === undefined ? undefined : JSON.parse(saved) as Saved; this.sight = new Sight(start, { listens, ...(old ? { saved: old.sight } : {}) }); this.ways = new Ways(start.map); this.work = new Work(start, this.sight, this.ways, old?.work);
    this.#hall = HALLS[start.map.name]; this.#free = new Set((keepFree ?? this.#hall?.keepFree ?? []).map(([x, y]) => y * start.map.width + x)); if (old) { for (const [k, v] of old.says) this.says.set(k, v); for (const [k, v] of old.called) this.called.set(k, v); for (const [k, v] of old.moved) this.#moved.set(k, v); this.#again = open ?? null; }
    const all = (cell: number, facing: number, loaded: boolean): number => { const near = this.ways.table(this.work.chargers, loaded)[cell * 4 + facing]!; return near === FAR ? this.ways.table(this.work.chargers, loaded, true)[cell * 4 + facing]! : near; };
    this.keeper = new Keeper(start.map, this.sight, all, old?.keeper);
    // standing is free, but not everywhere: in front of a table, in a door and in a narrow aisle somebody else has to pass
    const { ways } = this; this.#costly = new Uint8Array(ways.size); this.#ends = ways.deadEnds(); this.#dead = this.#ends;
    for (let c = 0; c < ways.size; c++) if (ways.kind[c] === 1) this.#costly[c] = ways.around(c).some(n => this.#ends.has(n)) ? 2 : ways.out(c).length === 2 ? 1 : 0;
    for (const c of this.#free) this.#costly[c] = 8;
  }
  /** What has to be on the disk before the commands of this step go out. With it, another one of us can go on. */
  save(): string { const all: Saved = { sight: this.sight.save(), keeper: this.keeper.save(), work: this.work.save(), says: [...this.says], called: [...this.called], moved: [...this.#moved] }; return JSON.stringify(all); }

  step(now: number, reports: readonly Report[]): Command[] {
    this.now = now; const { sight, ways, keeper, work } = this; if (this.#again) { sight.wake(now, this.#again); this.called.clear(); } sight.hear(now, reports);
    for (const r of reports) if (r.kind === 'visit') this.called.delete(r.robot);
    if (sight.listens) { keeper.begin(); this.#people(now); for (const t of sight.turtles) this.says.set(t.id, t.state === 'gone' ? 'has been taken off the floor' : t.state === 'dead' ? 'is dead' : `${t.shelf ? `carries ${t.shelf}, and ` : ''}${t.doing}`); return []; }
    work.dig(); const lone = [...sight.standing.keys()].filter(c => ways.kind[c] !== 2), gaps = work.gaps(), key = `${sight.changes} ${lone.join()} ${gaps.join()}`; if (key !== this.#changes) { this.#changes = key; ways.close(sight.closed.keys(), lone, gaps); this.#dead = ways.deadEnds([...sight.closed.keys(), ...lone]); }
    keeper.begin();
    // Whatever was said while we were away is lost. So everybody stops first, and we go on from where they really are
    if (this.#again) { this.#again = null; for (const t of sight.turtles) keeper.stop(t); }
    this.#people(now); work.step(now);
    for (const s of work.sayings(now)) { const late = work.late(s.order), { table } = sight.orders.get(s.order)!; keeper.cannot(s.order, work.nobodyAt(table) ? `nobody packs at ${table}` : late === null ? 'nobody can bring this shelf now' : `it would be packed ${Math.max(1, late)} steps too late`); }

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
      if (c.sent || all.some(o => o !== c && o.sent && near(o, c))) continue;
      if (now - Math.max(c.since, c.asked ?? -Infinity) >= (c.asked === null && !c.purpose ? 0 : OLD) && this.#inTheWay(c)) { c.asked = now; c.sent = true; keeper.call({ cell: c.cells[0]! }); }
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
    // Whoever is at its table stays there: otherwise somebody on a charger next to it chooses first, and they take turns for ever
    const urgent = (this.#dead.has(end.cell) || trip?.stage === 'pack' ? 1 : waits && end.loaded && this.ways.kind[end.cell] === 2 && end.cell !== trip?.place ? 2 : end.loaded ? 3 : trip ? 4 : this.work.charging.has(t.id) ? 5 : 6) * 10000 + due;
    return { index: t.index, cell: end.cell, facing: end.facing, from, legs, holds, stuck: stands, urgent: t.state !== 'works' ? -1 : t === this.#turn ? 0 : urgent };
  }
  /** "After you" has gone on for too long, whatever the reason: one after the other, each of those who stand gets to choose its way before everybody else. */
  #whoseTurn(now: number): Turtle | null { const all = this.sight.turtles.filter(t => this.stands(t.id) > LONG); return all.length < 2 ? null : all[Math.floor(now / TURN) % all.length]!; }
  /** For how many steps a robot has stood although it wants to go somewhere. Packing and charging is not standing. */
  stands(robot: string): number {
    const t = this.sight.turtles.find(t => t.id === robot)!, trip = this.work.trips.get(robot), charger = this.work.charging.get(robot); if (t.state !== 'works' || t.stopping !== null || t.list.length > 0) return 0;
    return (charger !== undefined ? charger !== t.cell : trip !== undefined && trip.stage !== 'pack') ? this.now - (this.#moved.get(t.index) ?? this.now) : 0;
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
    if (t.state !== 'works' || t.stopping !== null || t.list.length > 0 || no?.why === 'pushed') return null; if (no?.why === 'taken') return no.who; if (no?.why === 'battery') return null;
    const { ways, sight, keeper } = this, next = plan.cells.findIndex(c => c !== plan.cells[0]), first = next > 0 ? ways.other(t.index, plan.cells[next]!, 0, plan.from + next - 1) : null; if (first !== null) return sight.turtles[first]!.id;
    // the plan does not move at all: then it is about the straight way
    const leg = this.work.legs(t, this.now, new Set())[0]; if (next > 0 || !leg || leg.goal === t.cell) return null; const far = ways.table([leg.goal], leg.loaded), straight = ways.around(t.cell).map(c => ({ c, far: far[c * 4 + side(t.cell, c, ways.map.width)]! })).sort((a, b) => a.far - b.far)[0]; if (!straight || straight.far >= FAR) return null; const has = keeper.owner(straight.c), later = ways.other(t.index, straight.c, 0, DEEP); return has && has !== t ? has.id : later !== null ? sight.turtles[later]!.id : null;
  }

  /** The truth about one robot, in the words of somebody who works there. */
  #sentence(t: Turtle, no: No | null, who: string | null): string {
    const { work, keeper, ways } = this, trip = work.trips.get(t.id), charger = work.charging.get(t.id);
    if (t.state === 'dead') return 'is dead. Somebody is on the way'; if (this.sight.lost) return 'gets nothing from us. We do not know where the shelves are';
    if (keeper.pushed.has(t.id)) return t.stopping !== null || t.list.length > 0 ? 'was pushed. We have told it to stop' : 'was pushed. It stands still until somebody says that it is back';
    if (t.stopping !== null || no?.why === 'stopping') return 'stops, and thinks again';
    if (charger === t.cell) return t.shelf ? `charges, with ${t.shelf} on its back` : 'charges';
    const order = trip ? work.wanted(trip.shelf).find(o => trip.table === null || o.table === trip.table) : undefined;
    const does = charger !== undefined ? `is on its way to a charger${t.shelf ? `, with ${t.shelf} on its back` : ''}` : !trip ? (t.list.length > 0 ? 'has nothing to do, and drives out of the way' : 'has nothing to do') : trip.stage === 'fetch' && t.shelf !== null && t.shelf !== trip.shelf ? `puts ${t.shelf} down, and then fetches ${trip.shelf}` : trip.stage === 'fetch' ? `fetches ${trip.shelf}${order ? ` for ${order.id}` : ', which stands in the way'}` : trip.stage === 'back' ? `takes ${trip.shelf} back` : trip.stage === 'pack' ? `stands at ${trip.table} until ${order?.id ?? 'the last order'} is packed` : `brings ${trip.shelf} to ${trip.table}`;
    if (t.list.length > 0 || trip?.stage === 'pack') return does;
    if (no?.why === 'pushed') return `${does}. It waits, because ${no.who} was pushed near here`;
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
  /** A place in words that one can walk to. */
  place(cell: number): string { const [x, y] = cellOf(cell, this.ways.map.width), name = nameOf(this.#hall, x, y); return `${name ? `${name}, ` : ''}row ${y}, cell ${x}`; }
  /** Somebody has said that this cell has to be free at all times. */
  hasToBeFree(cell: number): boolean { return this.#free.has(cell); }
}
export { NEAR };

const make: MakeSteering = start => { const s = new Steering(start); return (now, reports) => s.step(now, reports); };
export default make;
