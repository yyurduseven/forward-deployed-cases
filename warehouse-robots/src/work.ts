// Who does what. It plays the whole line of orders through with all robots, again and again, and sees who will be left over at the end of it.
import { NUMBERS, letterAt } from '../floor/floor.ts';
import type { Order, Start } from '../floor/types.ts';
import { ENOUGH } from './keeper.ts';
import { atTheEnd, cellOf } from './sight.ts';
import type { Sight, Turtle } from './sight.ts';
import { DEEP, FAR } from './ways.ts';
import type { Leg, Ways } from './ways.ts';

/** One robot, one shelf. The orders are looked up when they are needed: whoever wants this shelf while it is on its way, gets it. */
export type Trip = { robot: string; shelf: string; stage: 'fetch' | 'bring' | 'pack' | 'back'; table: string | null; place: number | null };
export type Sad = { order: string; since: number; /** Said to the people, so the customer can be called. */ said: number | null; /** Packed after all. */ after: number | null; /** Since when it looks as if it would make it after all. */ good: number | null };

/** Driving takes longer than the shortest way: somebody is always in it. */
const SLOW = 1.2;
/** From one shelf to the next at a table: out through the one cell in front of it, and in again. */
const CHANGE = 5;
/** So many steps before the promised time an order has to be done in our plan. */
const SPARE = 4;
/** Three times as long as packing takes: then nobody packs at this table. And after so many steps we try it again. */
const NOBODY = 3 * NUMBERS.pack, AGAIN = 200;
/** Battery that is never planned with. */
const RESERVE = 30;

type Free = { t: Turtle; at: number; cell: number; battery: number };
type Job = { shelf: string; free: Free; begins: number; ends: number; length: number; at: Map<string, number>; orders: string[]; tidy: boolean };
type Open = Order & { since: number };

export type SavedWork = { trips: Trip[]; sad: Sad[]; expected: [string, number][]; charging: [string, number][]; next: number; left: string[]; jobs: { begins: number; orders: string[]; robot: string }[]; changes: number; known: number; empty: [string, number][]; waits: [string, { orders: number; since: number }][] };

export class Work {
  readonly start: Start;
  readonly sight: Sight;
  readonly ways: Ways;
  readonly trips = new Map<string, Trip>();
  readonly sad = new Map<string, Sad>();
  /** What each order would come to, if everything goes as planned. */
  readonly expected = new Map<string, number>();
  readonly chargers: number[];
  readonly places: number[];
  /** Robots that go to a charger, and to which one. */
  readonly charging = new Map<string, number>();
  readonly #tables: Map<string, number>;
  #next = 0; #left = new Set<string>(); #jobs: Job[] = []; #changes = -1; #known = 0;

  /** Tables at which a robot has waited for nothing: nobody packs there. With the step in which we have noticed it. */
  readonly empty = new Map<string, number>();
  /** Who stands at a table, for how many orders, and since when nothing has happened. */
  readonly #waits = new Map<string, { orders: number; since: number }>();
  save(): SavedWork { return { trips: [...this.trips.values()], sad: [...this.sad.values()], expected: [...this.expected], charging: [...this.charging], next: this.#next, left: [...this.#left], jobs: this.#jobs.map(j => ({ begins: j.begins, orders: j.orders, robot: j.free.t.id })), changes: this.#changes, known: this.#known, empty: [...this.empty], waits: [...this.#waits] }; }

  constructor(start: Start, sight: Sight, ways: Ways, saved?: SavedWork) {
    this.start = start; this.sight = sight; this.ways = ways; const w = start.map.width;
    if (saved) {
      const fill = <K, V>(m: Map<K, V>, all: [K, V][]): void => { for (const [k, v] of all) m.set(k, v); }; fill(this.trips, saved.trips.map(t => [t.robot, t])); fill(this.sad, saved.sad.map(s => [s.order, s])); fill(this.expected, saved.expected); fill(this.charging, saved.charging); fill(this.empty, saved.empty); fill(this.#waits, saved.waits);
      this.#next = saved.next; this.#left = new Set(saved.left); this.#changes = saved.changes; this.#known = saved.known; this.#jobs = saved.jobs.map(j => ({ begins: j.begins, orders: j.orders, free: { t: sight.turtles.find(t => t.id === j.robot)! } }) as Job);
    }
    this.#tables = new Map(start.tables.map(t => [t.id, t.y * w + t.x]));
    const cells = Array.from({ length: ways.size }, (_, c) => c); this.chargers = cells.filter(c => letterAt(start.map, ...cellOf(c, w)) === 'C'); this.places = cells.filter(c => ways.kind[c] === 2);
    const out = ways.table([...this.#tables.values()], true, true, false); this.#deep = this.places.some(p => Math.min(out[p * 4]!, out[p * 4 + 1]!, out[p * 4 + 2]!, out[p * 4 + 3]!) >= FAR);
  }

  table(id: string): number { return this.#tables.get(id)!; }
  #far(from: number, to: number, loaded: boolean): number { const f = this.ways.table([to], loaded); return Math.min(f[from * 4]!, f[from * 4 + 1]! + 1, f[from * 4 + 2]! + 1, f[from * 4 + 3]! + 1); }
  #home(cell: number, loaded = false): number { const f = this.ways.table(this.chargers, loaded)[cell * 4]!; return f === FAR ? this.ways.table(this.chargers, loaded, true)[cell * 4]! : f; }
  /** What the keeper wants to see in a battery before it lets a robot with a shelf come here. Whoever plans with less, stands still on the way. */
  #least(cell: number): number { return ENOUGH(this.#home(cell, true) + 2, true); }
  /** Open orders for a shelf, the most urgent first. */
  wanted(shelf: string): Open[] { return [...this.sight.orders.values()].filter(o => o.shelf === shelf && !this.nobodyAt(o.table)).sort((a, b) => a.due - b.due); }
  /** Nobody packs there, as far as we know. After a while somebody tries it again. */
  nobodyAt(table: string): boolean { const since = this.empty.get(table); return since !== undefined && this.sight.now - since < AGAIN; }
  /** A packer needs a few steps for an order. If nothing at all happens for much longer than that, there is no packer: she has gone home, or to lunch. */
  #look(now: number): void {
    for (const t of this.sight.turtles) {
      const trip = this.trips.get(t.id), orders = trip?.stage === 'pack' && t.state === 'works' && t.list.length === 0 && t.cell === this.table(trip.table!) && t.shelf === trip.shelf ? this.wanted(trip.shelf).filter(o => o.table === trip.table).length : 0, old = this.#waits.get(t.id);
      if (orders === 0) this.#waits.delete(t.id); else if (old?.orders !== orders) this.#waits.set(t.id, { orders, since: now }); else if (now - old.since > NOBODY) { this.empty.set(trip!.table!, now); this.#waits.delete(t.id); this.#next = 0; }
    }
  }

  /** Shelf places that have to stay empty, because a shelf from behind is carried out through them. */
  readonly kept = new Set<number>();
  /** For each shelf that stands behind others: the ones in front of it, the outermost first, and the steps from its place to the table. */
  readonly #behind = new Map<string, { front: string[]; steps: number }>();
  /** Shelves that somebody has to carry aside now. */
  readonly #front = new Set<string>();
  /** Of these, the ones behind which a robot is shut in. They go before everything else. */
  readonly #shut = new Set<string>();
  /** Where a shelf is wanted that nobody can carry out, because other shelves stand around it. "There is no way" is not the end: somebody carries another one aside first. */
  dig(): void {
    this.kept.clear(); this.#behind.clear(); this.#front.clear(); this.#shut.clear(); if (!this.#deep) return; const { sight, ways } = this;
    const look = (cell: number, goals: number[], mine: Trip | undefined, need = -1): { front: string[]; steps: number } | null => {
      const far = ways.table(goals, true, true, false); if (Math.min(far[cell * 4]!, far[cell * 4 + 1]!, far[cell * 4 + 2]!, far[cell * 4 + 3]!) < FAR) return null;
      const out = ways.dig(cell, goals, this.#full(mine)); if (!out) return null; if (need >= 0 && free.filter(p => !this.kept.has(p) && !out.places.includes(p)).length < need) return null;
      for (const p of out.places) this.kept.add(p); return { front: out.places.flatMap(p => this.#shelfAt(p) ?? []).reverse(), steps: out.steps };
    };
    const free = [...this.#reach(this.#full())].filter(c => ways.kind[c] === 2 && !sight.closed.has(c));
    // first the shelves that are on their way out already, or on their way in
    for (const t of sight.turtles) { const end = atTheEnd(t, this.start.map.width), trip = this.trips.get(t.id), way = trip?.stage === 'back' && trip.place !== null ? [trip.place] : []; if (end.loaded) for (const c of new Set([t.cell, end.cell, ...way])) if (ways.kind[c] === 2) { const shut = look(c, [...this.#tables.values()], trip)?.front[0]; if (shut) { this.#front.add(shut); this.#shut.add(shut); } } }
    // Then those that are wanted, the most urgent first. But whoever has a shelf on the back needs a place for it: if all empty places were kept for ways out, it would stand at its table for ever
    const need = sight.turtles.filter(t => t.state === 'works' && atTheEnd(t, this.start.map.width).loaded && (this.trips.get(t.id)?.place ?? null) === null).length;
    for (const shelf of new Set([...sight.orders.values()].sort((a, b) => a.due - b.due).map(o => o.shelf))) { const cell = sight.where.get(shelf); if (cell === undefined || ways.kind[cell] !== 2) continue; const first = this.wanted(shelf)[0]; if (!first) continue; const found = look(cell, [this.table(first.table)], undefined, need); if (found) { this.#behind.set(shelf, found); if (found.front[0]) this.#front.add(found.front[0]); } }
  }

  /** The shelf in this cell, or the one that a robot has been told to put there. In between, the place looks empty, and it is not. */
  #shelfAt(cell: number): string | null { return this.sight.standing.get(cell) ?? this.sight.turtles.find(t => t.list.some(i => i.what === 'put' && i.cell === cell))?.shelf ?? null; }
  /** Empty places through which a shelf from behind may be carried now. */
  gaps(): number[] { return [...this.kept].filter(c => this.#shelfAt(c) === null); }

  /** At the beginning of a step: what has changed, and who begins something new. */
  step(now: number): void {
    const { sight } = this;
    for (const id of sight.packed) { const s = this.sad.get(id); if (s && s.after === null) s.after = now; }
    this.#look(now);
    for (const [robot, trip] of this.trips) {
      const t = sight.turtles.find(t => t.id === robot)!;
      if (t.state === 'gone') { this.trips.delete(robot); this.#next = 0; } else if (t.state === 'works') this.#move(trip, t);
    }
    // What is on its back is what counts. If a stop has come before a put, the robot still has the shelf, and we had thought that it was free.
    for (const t of sight.turtles) if (t.state === 'works' && t.shelf !== null && !t.list.some(i => i.what !== 'cell') && this.trips.get(t.id)?.shelf !== t.shelf) { const trip: Trip = { robot: t.id, shelf: t.shelf, stage: 'back', table: null, place: null }; this.trips.set(t.id, trip); this.charging.delete(t.id); this.#move(trip, t); }
    for (const t of sight.turtles) if (t.state === 'works' && this.trips.has(t.id)) this.#tired(t);
    for (const [robot] of this.charging) if (sight.turtles.find(t => t.id === robot)!.state === 'gone') this.charging.delete(robot);
    if (sight.changes !== this.#changes || sight.orders.size !== this.#known) { this.#changes = sight.changes; this.#known = sight.orders.size; this.#next = 0; }
    if (now >= this.#next) { this.#play(now); this.#next = now + 6; this.#begin(now); }
    this.#charge();
  }
  /** Where a trip is now, by what its robot will have done at the end of its list. */
  #move(trip: Trip, t: Turtle): void {
    const end = atTheEnd(t, this.start.map.width), // a table that nobody can come to does not count. Otherwise everybody waits before it with a shelf on the back, and nobody has a free back for what stands there
      all = this.wanted(trip.shelf).filter(o => trip.stage === 'fetch' || this.table(o.table) === end.cell || this.#far(end.cell, this.table(o.table), true) < FAR), good = all.filter(o => !this.#left.has(o.id) || o.table === trip.table),
      // a sad one is brought, too, as long as nobody who can still be in time has to wait for this robot
      want = good.length > 0 || (trip.stage !== 'fetch' && this.#jobs.some(j => j.begins <= t.at + 30 && j.orders.some(o => !this.#left.has(o)) && !this.trips.has(j.free.t.id))) ? good : all, said = t.list.some(i => i.what === 'lift');
    if (trip.stage === 'fetch' && end.loaded) trip.stage = 'bring';
    if (trip.stage !== 'fetch' && !end.loaded) { if (t.shelf === null && !said && this.sight.where.has(trip.shelf) && trip.stage !== 'back') { trip.stage = 'fetch'; return; } this.trips.delete(trip.robot); this.#next = 0; return; }
    if (trip.stage === 'fetch' && !this.sight.where.has(trip.shelf) && t.shelf !== trip.shelf) { this.trips.delete(trip.robot); this.#next = 0; return; }
    // under a shelf that cannot get out: it is not lifted. Somebody has put another one in front of it in the meantime
    if (this.#deep && trip.stage === 'fetch' && !said && this.sight.where.get(trip.shelf) === end.cell && this.ways.kind[end.cell] === 2) { const out = this.ways.table([...this.#tables.values()], true, true); if (Math.min(out[end.cell * 4]!, out[end.cell * 4 + 1]!, out[end.cell * 4 + 2]!, out[end.cell * 4 + 3]!) >= FAR) { this.trips.delete(trip.robot); this.#next = 0; return; } }
    // nobody wants it any more, or an aisle was closed on the way to it. Whoever waits there for the rest of the day keeps nothing but itself
    if (trip.stage === 'fetch') { if ((want.length === 0 && this.#placed(trip.shelf) && !this.#front.has(trip.shelf)) || (!said && this.#far(end.cell, this.sight.where.get(trip.shelf)!, false) >= FAR)) { this.trips.delete(trip.robot); this.#next = 0; } return; }
    const here = want.find(o => this.table(o.table) === end.cell), first = here ?? want[0];
    if (first) { trip.table = first.table; trip.place = null; trip.stage = this.table(first.table) === end.cell ? 'pack' : 'bring'; }
    else { trip.stage = 'back'; trip.table = null; if (trip.place === null || !this.#open(trip.place, trip) || this.#far(end.cell, trip.place, true) >= FAR) trip.place = this.#place(end.cell, trip); }
  }
  /** In the middle of a trip, and the battery is not enough for the rest of it: first to a charger, with the shelf if there is one. A robot charges with a shelf on its back, too. */
  #tired(t: Turtle): void {
    const trip = this.trips.get(t.id)!, end = atTheEnd(t, this.start.map.width), near = (a: number, b: number, loaded: boolean): number => Math.min(this.#far(a, b, loaded), 120); let cell = end.cell, need = 0;
    if (trip.stage === 'fetch') { const c = this.sight.where.get(trip.shelf); if (c === undefined) return; need += near(cell, c, false); cell = c; }
    for (const o of this.wanted(trip.shelf)) { const c = this.table(o.table); need += 2 * near(cell, c, true); cell = c; }
    need += 2 * (trip.place !== null ? near(cell, trip.place, true) : 14); need = Math.min(0.9 * NUMBERS.battery, Math.ceil(1.25 * need) + this.#least(trip.place ?? cell) + 6);
    const mine = this.charging.get(t.id); if (mine !== undefined) { if (t.battery >= Math.min(NUMBERS.battery, need + 50)) { this.charging.delete(t.id); return; } if (end.cell === mine) return; } else if (end.battery >= need || trip.stage === 'pack') return;
    // booked is not the same as empty: somebody can stand there who cannot leave. So whoever is still on the way looks again
    const taken = new Set([...this.charging].filter(([r]) => r !== t.id).map(([, c]) => c)), stands = new Set(this.sight.turtles.filter(o => o !== t && o.state !== 'gone').map(o => o.cell)); let best: number | null = null, far = FAR; for (const c of this.chargers) { if (taken.has(c) || this.sight.closed.has(c)) continue; const f = this.#far(end.cell, c, end.loaded) + (stands.has(c) ? 30 : 0) - (c === mine ? 3 : 0); if (f < far) { far = f; best = c; } }
    // all booked: whoever has more than enough and nothing to do gives its place
    if (best === null) for (const [r, c] of this.charging) if (!this.trips.has(r)) { this.charging.delete(r); best = c; break; }
    if (best !== null) this.charging.set(t.id, best);
  }
  /** Does this shelf stand where shelves stand? If not, it is in the way of everybody who carries one. */
  #placed(shelf: string): boolean { const c = this.sight.where.get(shelf); return c === undefined || this.ways.kind[c] === 2; }
  #open(place: number, mine: Trip): boolean { return !this.sight.standing.has(place) && !this.kept.has(place) && !this.sight.closed.has(place) && ![...this.trips.values()].some(o => o !== mine && o.place === place); }
  /** The nearest free place. So a shelf that is wanted often is never far away for long. */
  #place(from: number, mine: Trip): number | null {
    let best: number | null = null, far = FAR; for (const p of this.places) { if (!this.#open(p, mine)) continue; const f = this.#far(from, p, true); if (f < far) { far = f; best = p; } } if (!this.#deep) return best;
    // Rows behind rows: the innermost place first. Whoever puts a shelf in front of empty places loses all of them
    const full = this.#full(mine), all = this.#reach(full); best = null; far = Infinity;
    for (const p of this.places) { if (!all.has(p) || !this.#open(p, mine)) continue; const steps = Math.min(this.#far(from, p, true), this.ways.dig(p, [...this.#tables.values()], full)?.steps ?? FAR), lost = [...all].filter(c => this.ways.kind[c] === 2).length - 1 - [...this.#reach(c => c === p || full(c))].filter(c => this.ways.kind[c] === 2).length, f = lost * 1000 + steps; if (f < far) { far = f; best = p; } } return best;
  }
  /** There are shelf places behind shelf places in this hall. */
  readonly #deep: boolean;
  /** Places with a shelf, or with one that is on its way there. */
  #full(mine?: Trip): (cell: number) => boolean { const promised = new Set([...[...this.trips.values()].flatMap(t => (t === mine || t.place === null ? [] : [t.place])), ...this.sight.turtles.flatMap(t => t.list.filter(i => i.what === 'put').map(i => i.cell))]); return c => this.sight.standing.has(c) || promised.has(c); }
  /** Every cell to which a shelf can be carried from a table, over aisles and empty places. */
  #reach(full: (cell: number) => boolean): Set<number> { const all = new Set(this.#tables.values()); for (const c of all) for (const n of this.ways.around(c)) if (this.ways.kind[n] === 1 || !full(n)) all.add(n); return all; }

  /** Steps and battery for a whole trip from here, and when the shelf is at its first table. */
  #trip(free: Free, cell: number, table: number | null, out: number | null): { to: number; bring: number; back: number; need: number } | null {
    const to = this.#far(free.cell, cell, false); if (to === FAR) return null;
    const bring = table === null ? 0 : out ?? this.#far(cell, table, true), back = table === null ? 12 : Math.min(this.#far(table, cell, true), 40); if (bring === FAR) return null;
    return { to, bring, back, need: Math.ceil(1.3 * (to + 2 * (bring + back))) + 4 + this.#least(cell) + RESERVE };
  }
  /** When a robot can begin a trip that needs so much battery. */
  #ready(f: Free, need: number): number { const more = Math.min(need, NUMBERS.battery) - f.battery; return more <= 0 ? f.at : f.at + (this.chargers.includes(f.cell) ? 0 : this.#home(f.cell)) + Math.ceil(more / NUMBERS.charge); }

  /** Plays all open orders through. If one comes out late, the longest trip of the same robot before it is left out and tried again at the end. */
  #play(now: number): void {
    const { sight } = this, last = this.start.steps, w = this.start.map.width, frees: Free[] = [], tables = new Map<number, number>(), bound = new Map<string, Map<string, number>>(); this.expected.clear();
    for (const t of sight.turtles) {
      if (t.state !== 'works') continue; const end = atTheEnd(t, w), at = Math.max(now, t.at + end.steps), trip = this.trips.get(t.id); if (!trip) { frees.push({ t, at, cell: end.cell, battery: end.battery }); continue; }
      // the rest of a trip that is on its way
      let time = at, cell = end.cell, battery = end.battery; const spend = (n: number, loaded: boolean): void => { time += Math.ceil(n * SLOW); battery -= n * (loaded ? 2 : 1); };
      if (trip.stage === 'fetch') { const c = sight.where.get(trip.shelf); if (c !== undefined) { spend(this.#far(cell, c, false), false); cell = c; time += NUMBERS.lift; } }
      const due = new Map<string, number>(); bound.set(trip.shelf, due);
      for (const o of this.wanted(trip.shelf)) { const c = this.table(o.table); if (c !== cell) { spend(Math.min(this.#far(cell, c, true), 200), true); cell = c; time = Math.max(time, tables.get(c) ?? 0); } time += NUMBERS.pack + 1; due.set(o.id, time); if (time < FAR) tables.set(c, time + CHANGE); }
      if (trip.stage !== 'back' || trip.place === null) spend(12, true); else spend(Math.min(this.#far(cell, trip.place, true), 200), true);
      frees.push({ t, at: time + NUMBERS.put, cell: trip.place ?? cell, battery });
    }
    for (const due of bound.values()) for (const [o, at] of due) this.expected.set(o, at);
    const open = [...sight.orders.values()].filter(o => !bound.has(o.shelf) && !this.nobodyAt(o.table)).sort((a, b) => a.due - b.due), left = new Set<string>(), limit = (o: Open): number => Math.min(o.due, last) - SPARE;
    const lone = [...sight.where].filter(([shelf, c]) => this.ways.kind[c] !== 2 && !bound.has(shelf)).map(([shelf]) => shelf);
    // whoever is wanted from behind has to wait until those in front of it are out of the way
    const serve = (o: Open, free: Free[], busy: Map<number, number>, jobs: Map<string, Job>, until = Infinity): number => { let from = now; for (const f of this.#behind.get(o.shelf)?.front ?? []) { if (!bound.has(f)) this.#give(f, [], free, busy, jobs, now, until, from); from = Math.max(from, jobs.get(f)?.ends ?? frees.find(x => this.trips.get(x.t.id)?.shelf === f)?.at ?? now); } return this.#give(o.shelf, [o], free, busy, jobs, now, until, from); };
    for (let round = 0; ; round++) {
      const free = frees.map(f => ({ ...f })), busy = new Map(tables), jobs = new Map<string, Job>(); let late: Open | null = null;
      // A shelf that stands in the way goes first if nobody wants it any more, or if everybody who wants it is too late anyway. Otherwise it would wait at the end of the line, in front of a table
      for (const shelf of this.#shut) if (!bound.has(shelf)) this.#give(shelf, [], free, busy, jobs, now);
      for (const shelf of lone) if (!open.some(o => o.shelf === shelf && !left.has(o.id))) this.#give(shelf, [], free, busy, jobs, now);
      for (const o of open) { if (left.has(o.id)) continue; const eta = serve(o, free, busy, jobs); if (eta > limit(o)) { late = o; break; } }
      if (late && round < 40) {
        const mine = jobs.get(late.shelf), line = mine ? [...jobs.values()].filter(j => j.free.t === mine.free.t && !j.tidy && j.begins <= mine.begins) : [], longest = line.sort((a, b) => b.length / b.orders.length - a.length / a.orders.length)[0];
        for (const id of longest?.orders ?? [late.id]) left.add(id); if (!longest) left.add(late.id); continue;
      }
      // whoever is left over still gets a place at the end, the shortest first, but only if the shelf can be back before the day ends
      for (const o of open.filter(o => left.has(o.id)).map(o => ({ o, c: sight.where.get(o.shelf) })).filter(x => x.c !== undefined).sort((a, b) => this.#far(a.c!, this.table(a.o.table), true) - this.#far(b.c!, this.table(b.o.table), true))) serve(o.o, free, busy, jobs, last);
      this.#jobs = [...jobs.values()]; for (const j of this.#jobs) for (const [id, at] of j.at) this.expected.set(id, at); break;
    }
    // on a trip already, and it will be late: that is as sad as not being fetched at all
    for (const due of bound.values()) for (const [id, at] of due) { const o = sight.orders.get(id)!; if (at > Math.min(o.due, last)) left.add(id); }
    this.#left = left;
  }
  /** Gives a shelf to the robot that has it at the table first, or adds an order to the trip that takes this shelf anyway. Returns when the order is packed. */
  #give(shelf: string, orders: Open[], free: Free[], busy: Map<number, number>, jobs: Map<string, Job>, now: number, until = Infinity, from = now): number {
    const cell = this.sight.where.get(shelf), o = orders[0], old = jobs.get(shelf); if (cell === undefined) return FAR;
    const table = o ? this.table(o.table) : null;
    if (old) {
      if (!o) return old.ends; const there = [...old.at].filter(([id]) => this.sight.orders.get(id)?.table === o.table).map(([, at]) => at), at = there.length ? Math.max(...there) + NUMBERS.pack : old.ends + 20;
      old.at.set(o.id, at); old.orders.push(o.id); old.ends += there.length ? NUMBERS.pack : 30; old.free.at = old.ends; busy.set(table!, Math.max(busy.get(table!) ?? 0, at + CHANGE)); return at;
    }
    let best: { f: Free; at: number; begins: number; back: number; need: number } | null = null;
    for (const f of free) {
      const trip = this.#trip(f, cell, table, this.#behind.get(shelf)?.steps ?? null); if (!trip) continue;
      const begins = Math.max(this.#ready(f, trip.need), from > now ? from - trip.to : now), at = Math.max(begins + Math.ceil((trip.to + trip.bring) * SLOW) + NUMBERS.lift, table === null ? 0 : busy.get(table) ?? 0) + (o ? NUMBERS.pack + 1 : 0);
      if (!best || at < best.at) best = { f, at, begins, back: trip.back, need: trip.need };
    }
    if (!best || best.at + best.back > until) return FAR;
    const ends = best.at + Math.ceil(best.back * SLOW) + NUMBERS.put, job: Job = { shelf, free: best.f, begins: best.begins, ends, length: ends - best.begins, at: new Map(o ? [[o.id, best.at]] : []), orders: o ? [o.id] : [], tidy: !o };
    best.f.battery = Math.max(best.f.battery, Math.min(best.need, NUMBERS.battery)) - best.need + RESERVE; best.f.at = ends; best.f.cell = table ?? cell; if (table !== null) busy.set(table, best.at + CHANGE); jobs.set(shelf, job); return best.at;
  }
  /** Whoever is free and whose turn it is now, begins. */
  #begin(now: number): void {
    const seen = new Set<string>();
    let room = this.#deep ? [...this.#reach(this.#full())].filter(c => this.ways.kind[c] === 2 && !this.kept.has(c) && !this.sight.closed.has(c)).length - [...this.trips.values()].filter(t => t.place === null).length : 0;
    for (const j of this.#jobs.sort((a, b) => a.begins - b.begins)) {
      const { t } = j.free; if (seen.has(t.id)) continue;
      // nobody carries a shelf aside before it is its turn, or if there is no place to put it
      if (j.tidy && this.#placed(j.shelf) && (!this.#front.has(j.shelf) || room-- <= 0)) continue; seen.add(t.id);
      // it can begin as soon as its list is done. While it drives to a charger, that is never now
      if (this.trips.has(t.id) || j.begins > Math.max(now + 1, t.at + atTheEnd(t, this.start.map.width).steps) || t.stopping !== null) continue;
      this.trips.set(t.id, { robot: t.id, shelf: j.shelf, stage: 'fetch', table: null, place: null }); this.charging.delete(t.id);
    }
  }
  /** Chargers are booked. Whoever has little goes first, and whoever is full leaves if somebody else needs the place. */
  #charge(): void {
    const works = this.sight.turtles.filter(t => t.state === 'works' && !this.trips.has(t.id)), hold = new Set(this.charging.values());
    for (const [r, c] of this.charging) { if (this.trips.has(r)) continue; const t = works.find(t => t.id === r); if (!t || (t.battery >= NUMBERS.battery && works.some(o => !this.charging.has(o.id) && o.battery < 0.8 * NUMBERS.battery))) { this.charging.delete(r); if (t) hold.delete(c); } }
    for (const t of works.filter(t => !this.charging.has(t.id) && t.battery < 0.9 * NUMBERS.battery).sort((a, b) => a.battery - b.battery)) {
      const { cell } = atTheEnd(t, this.start.map.width); let best: number | null = null, far = FAR; for (const c of this.chargers) { if (hold.has(c) || this.sight.closed.has(c)) continue; const f = this.#far(cell, c, false); if (f < far) { far = f; best = c; } }
      if (best !== null) { this.charging.set(t.id, best); hold.add(best); }
    }
  }

  /** Where a robot goes from the end of its list, and what it does there. */
  legs(t: Turtle, now: number, parked: Set<number>): Leg[] {
    const trip = this.trips.get(t.id), end = atTheEnd(t, this.start.map.width);
    if (!trip) {
      if (end.loaded) return [{ goal: end.cell, loaded: true, stay: DEEP }];
      const charger = this.charging.get(t.id); if (charger !== undefined) return [{ goal: charger, loaded: false, stay: DEEP }];
      return [{ goal: this.#park(end.cell, parked), loaded: false, stay: DEEP }];
    }
    if (this.charging.has(t.id)) return [{ goal: this.charging.get(t.id)!, loaded: end.loaded, stay: DEEP }];
    const legs: Leg[] = [], shelf = this.sight.where.get(trip.shelf), pack = (id: string): number => { const n = this.wanted(trip.shelf).filter(o => o.table === id).length; return n * NUMBERS.pack + 2; };
    const back = (from: number): void => { const p = trip.place ?? this.#place(from, trip); if (p !== null) legs.push({ goal: p, loaded: true, stay: NUMBERS.put }); };
    if (trip.stage === 'fetch') { if (shelf === undefined) return [{ goal: end.cell, loaded: false, stay: DEEP }]; legs.push({ goal: shelf, loaded: false, stay: NUMBERS.lift }); const o = this.wanted(trip.shelf)[0]; if (o) { legs.push({ goal: this.table(o.table), loaded: true, stay: pack(o.table) }); back(this.table(o.table)); } return legs; }
    if (trip.stage === 'back') { back(end.cell); return legs.length ? legs : [{ goal: end.cell, loaded: true, stay: DEEP }]; }
    const c = this.table(trip.table!); if (trip.stage === 'bring') legs.push({ goal: c, loaded: true, stay: pack(trip.table!) }); else { const first = Math.min(...this.wanted(trip.shelf).filter(o => o.table === trip.table).map(o => this.expected.get(o.id) ?? now + NUMBERS.pack)); legs.push({ goal: c, loaded: true, stay: Math.max(1, Math.min(pack(trip.table!), Number.isFinite(first) ? first - now + (pack(trip.table!) - NUMBERS.pack) : 1)) }); }
    back(c); return legs;
  }
  /** Out of everybody's way: under a shelf that nobody wants now, or on an empty shelf place. */
  #park(cell: number, parked: Set<number>): number {
    const wanted = new Set([...this.trips.values()].flatMap(t => [t.place ?? -1, this.sight.where.get(t.shelf) ?? -1])), far = this.ways.table([cell], false); let best = cell, d = this.ways.kind[cell] === 2 && !parked.has(cell) && !wanted.has(cell) ? 0 : FAR;
    if (d > 0) for (const p of this.places) { if (parked.has(p) || wanted.has(p) || this.kept.has(p) || this.sight.closed.has(p)) continue; const f = Math.min(far[p * 4]!, far[p * 4 + 1]!, far[p * 4 + 2]!, far[p * 4 + 3]!); if (f < d) { d = f; best = p; } }
    parked.add(best); return best;
  }

  /** By how many steps an order would miss its time, as it looks now. Below zero it looks good, and null means that nobody can get to it. */
  late(order: string): number | null { const o = this.sight.orders.get(order), at = this.expected.get(order); return o === undefined || at === undefined || at > this.start.steps * 3 ? null : at - o.due; }
  /** The orders that have to be said now. */
  sayings(now: number): Sad[] {
    const out: Sad[] = [];
    for (const o of this.sight.orders.values()) {
      // the day can be over before the promised time
      const s = this.sad.get(o.id), at = this.expected.get(o.id) ?? FAR, last = Math.min(o.due, this.start.steps);
      if (s?.said != null) { s.good = at <= last ? s.good ?? now : null; continue; }
      // nobody gets there now, but somebody may be on the way to open it. There is time to wait for that, until five minutes before the promise
      if (at >= FAR && last - now > 180) continue;
      // twice in a row, and not only for the moment in which a door closes. But shortly before the end there is no second look
      if (at <= last) { if (s) this.sad.delete(o.id); if (now < last - 3) continue; }
      const mine = s ?? { order: o.id, since: now, said: null, after: null, good: null }; this.sad.set(o.id, mine);
      if (now - mine.since >= 12 || now >= last - 12) { mine.said = now; out.push(mine); }
    }
    return out;
  }
}
