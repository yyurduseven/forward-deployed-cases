// The author's own steering. It exists to show that every sealed day can be done without breaking an absolute rule.
//
// How it works, in one breath: a robot is only ever given a cell that nobody else holds, and a cell is held until the robot that
// was in it has SAID that it is out. On top of that sits a planner that finds a way for all robots together (a search over whole
// floor pictures, one step at a time), and the plan is only used for the ORDER in which robots go through a cell, not for times.
import type { Cell, Command, MakeSteering, Order, Report, RobotCommand, Start } from '../floor/types.ts';

const FULL = 500, WORD = 10, LATE = 2, LOOKAHEAD = 6;

type Entry = { n: number; what: 'cell'; c: number } | { n: number; what: 'lift' | 'put' };
type Task =
  | { kind: 'trip'; shelf: string; tidy: boolean; place: number | null; wait: number | null; table: string | null; charge: { c: number; until: number } | null; short: boolean;
      /** Do not put it down here again: it was lifted to make this place free. */
      not: number | null }
  | { kind: 'charge'; c: number; until: number };
type Robot = {
  id: string; c: number; facing: string; battery: number; shelf: string | null; heard: number; left: number; at: number; doing: string;
  entries: Entry[]; sent: { command: RobotCommand; at: number }[]; nextN: number; stop: number | null;
  dead: boolean; away: boolean; called: boolean; task: Task | null; tired: boolean;
  /** How far it is to where it goes, and the battery that it needs when it is there. */
  goal: { dist: Int32Array; after: number } | null;
  visits: number[]; pos: number; given: number;
};
type Agent = { r: Robot; from: number; loaded: boolean; goal: number; hard: boolean; rank: number; dist: Int32Array };

const make: MakeSteering = (start: Start) => {
  const { map } = start, W = map.width, H = map.height, SIZE = W * H;
  const at = (x: number, y: number): number => y * W + x;
  const cellOf = (c: number): Cell => [c % W, Math.floor(c / W)];
  const letter = Array.from({ length: SIZE }, (_, c) => map.rows[Math.floor(c / W)]![c % W]!);
  const next: number[][] = letter.map((l, c) => (l === '#' ? [] : [c - W, c + 1, c + W, c - 1].filter(d => d >= 0 && d < SIZE && Math.abs((d % W) - (c % W)) <= 1 && letter[d] !== '#')));
  const isPlace = letter.map(l => l === 'S' || l === 's');
  const places = letter.flatMap((_, c) => (isPlace[c] ? [c] : []));
  const chargers = letter.flatMap((l, c) => (l === 'C' ? [c] : []));
  const tables = new Map(start.tables.map(t => [t.id, at(t.x, t.y)]));
  const tableCells = new Set(tables.values());

  const robots: Robot[] = start.robots.map(r => ({
    id: r.id, c: at(r.x, r.y), facing: r.facing, battery: r.battery, shelf: null, heard: 0, left: 0, at: 0, doing: 'stands',
    entries: [], sent: [], nextN: 1, stop: null, dead: false, away: false, called: false, task: null, tired: false, goal: null, visits: [at(r.x, r.y)], pos: 0, given: 1,
  }));
  const byId = new Map(robots.map(r => [r.id, r]));
  const standing = new Map<string, number>(start.shelves.map(s => [s.id, at(s.x, s.y)]));
  const orders = new Map<string, Order>();
  const said = new Set<string>();
  const blocked = new Map<number, { until: number; stays: boolean }>();
  const calledCells = new Map<number, number>();
  const owner = new Map<string, string>();
  /** For a shelf that stands behind others: the cells that must stay free until it is out. */
  const gaps = new Map<string, Set<number>>();
  let queues = new Map<number, { r: Robot; i: number }[]>();
  let planned = '', retry = 0, tries = 0, now = 0, unhappy = false;

  // ---- small questions ----
  const endOf = (r: Robot): number => {
    for (let i = r.entries.length - 1; i >= 0; i--) { const e = r.entries[i]!; if (e.what === 'cell') return e.c; }
    return r.c;
  };
  const loadedAfter = (r: Robot): boolean => {
    for (let i = r.entries.length - 1; i >= 0; i--) { const e = r.entries[i]!; if (e.what !== 'cell') return e.what === 'lift'; }
    return r.shelf !== null;
  };
  const present = (): Robot[] => robots.filter(r => !r.away);
  const can = (r: Robot): boolean => !r.dead && !r.away && r.stop === null;
  /** Cells where a shelf stands, or is about to be put down. */
  const standingCells = (): Set<number> => {
    const cells = new Set(standing.values());
    for (const r of present()) {
      let c = r.c;
      for (const e of r.entries) { if (e.what === 'cell') c = e.c; else if (e.what === 'put') cells.add(c); }
    }
    return cells;
  };
  const far = (from: number | number[], ok: (c: number) => boolean): Int32Array => {
    const dist = new Int32Array(SIZE).fill(-1), line = Array.isArray(from) ? [...from] : [from];
    for (const c of line) dist[c] = 0;
    for (let i = 0; i < line.length; i++) { const c = line[i]!; for (const d of next[c]!) if (dist[d] === -1 && ok(d)) { dist[d] = dist[c]! + 1; line.push(d); } }
    return dist;
  };
  /** From a start that may itself be a cell where one could not drive in. */
  const reach = (dist: Int32Array, from: number): number => {
    if (dist[from]! >= 0) return dist[from]!;
    const best = Math.min(...next[from]!.map(d => dist[d]!).filter(d => d >= 0));
    return Number.isFinite(best) ? best + 1 : -1;
  };

  // ---- batteries: what it takes to get to a charger from here, blocked cells or not ----
  const homeEmpty = far(chargers, c => letter[c] !== '#');
  let homeLoaded = homeEmpty;
  const reserve = (c: number, loaded: boolean): number => (loaded ? 2.7 * Math.max(0, reach(homeLoaded, c)) + 14 : 1.3 * Math.max(0, reach(homeEmpty, c)) + 5);
  /** The battery when everything on the list is done. */
  const later = (r: Robot): number => {
    let c = r.c, facing = r.facing, battery = r.battery, carries = r.shelf !== null;
    for (const e of r.entries) {
      if (e.what !== 'cell') { battery -= 2; carries = e.what === 'lift'; continue; }
      const side = sideOf(c, e.c);
      battery -= (1 + turns(facing, side)) * (carries ? 2 : 1);
      [c, facing] = [e.c, side];
    }
    return battery;
  };
  const sideOf = (c: number, d: number): string => (d === c - W ? 'N' : d === c + W ? 'S' : d === c + 1 ? 'E' : 'W');
  const turns = (a: string, b: string): number => { const k = Math.abs('NESW'.indexOf(a) - 'NESW'.indexOf(b)); return k === 3 ? 1 : k; };

  // ---- waiting cells near a table: a loaded robot may stand there without cutting the floor in two ----
  const cuts = (c: number, ok: (c: number) => boolean): boolean => {
    const around = next[c]!.filter(ok);
    if (around.length <= 1) return false;
    const dist = far(around[0]!, d => d !== c && ok(d));
    return around.some(d => dist[d] === -1);
  };
  const morning = new Set(standing.values());
  const openCell = (c: number): boolean => letter[c] !== '#' && !morning.has(c);
  const waitCells = new Map([...tables].map(([id, t]) => {
    const dist = far(t, openCell);
    const good = letter.flatMap((l, c) => (l === '.' && dist[c]! >= 3 && dist[c]! <= 9 && next[c]!.filter(openCell).length >= 3 && !cuts(c, openCell) && !next[c]!.some(d => 'PC'.includes(letter[d]!)) ? [c] : []));
    return [id, good.sort((a, b) => dist[a]! - dist[b]! || a - b)] as const;
  }));

  // ---- hearing ----
  const hearRobot = (rep: Extract<Report, { kind: 'robot' }>): void => {
    const r = byId.get(rep.robot)!;
    if (rep.at < r.at || r.away) return;
    if (r.dead) return;
    const c = at(rep.x, rep.y);
    Object.assign(r, { facing: rep.facing, battery: rep.battery, heard: rep.heard, left: rep.left, at: rep.at, doing: rep.doing });
    if (rep.shelf !== null) standing.delete(rep.shelf);
    else if (r.shelf !== null) {
      // reports overtake each other: it may already have driven on since it put the shelf down
      let spot = r.c, found = c;
      for (const e of r.entries) { if (e.what === 'cell') spot = e.c; else if (e.what === 'put') { found = spot; break; } }
      standing.set(r.shelf, found);
    }
    r.shelf = rep.shelf;
    r.c = c;
    r.sent = r.sent.filter(s => s.command.n > rep.heard);
    if (r.stop !== null) {
      if (rep.heard >= r.stop && rep.left === 0) { r.stop = null; r.entries = []; }
      return;
    }
    let done = r.entries.filter(e => e.n <= rep.heard).length - rep.left;
    while (done-- > 0) if (r.entries.shift()!.what === 'cell') r.pos += 1;
  };

  const hear = (rep: Report): void => {
    if (rep.kind === 'robot') hearRobot(rep);
    else if (rep.kind === 'blocked') {
      const c = at(rep.x, rep.y), r = byId.get(rep.robot)!;
      if (!r.dead && rep.at >= r.at) { r.at = rep.at; r.doing = 'blocked'; }
      if (!blocked.has(c)) blocked.set(c, { until: now + 90, stays: false });
    } else if (rep.kind === 'refused') {
      const r = byId.get(rep.robot)!;
      if (rep.why !== 'gap' && rep.why !== 'old' && !r.dead && rep.at > r.at - 3) halt(r);
    } else if (rep.kind === 'order') orders.set(rep.order.id, rep.order);
    else if (rep.kind === 'packed') orders.delete(rep.order);
    else if (rep.kind === 'closed') for (const [x, y] of rep.cells) blocked.set(at(x, y), { until: now + 150, stays: false });
    else if (rep.kind === 'free') for (const [x, y] of rep.cells) blocked.delete(at(x, y));
    else if (rep.kind === 'visit-cell') {
      const c = at(rep.x, rep.y);
      calledCells.delete(c);
      if (rep.found === 'stays') blocked.set(c, { until: now + 150, stays: true });
      else blocked.delete(c);
    } else if (rep.kind === 'visit') {
      const r = byId.get(rep.robot)!;
      r.called = false;
      if (rep.found === 'restarted') Object.assign(r, { dead: false, heard: 0, left: 0, at: now, nextN: 1, entries: [], sent: [], stop: null, doing: 'stands' });
      if (rep.found === 'taken-away') {
        Object.assign(r, { away: true, entries: [], sent: [], stop: null, task: null });
        if (rep.shelf !== null) standing.set(rep.shelf, at(rep.x, rep.y));
        r.shelf = null;
      }
    }
  };

  // ---- saying ----
  let out: Command[] = [];
  const say = (r: Robot, command: RobotCommand): void => {
    r.sent.push({ command, at: now });
    out.push(command);
  };
  const halt = (r: Robot): void => {
    if (r.stop !== null || r.dead || r.away) return;
    r.sent = [];
    r.stop = r.nextN;
    say(r, { kind: 'stop', robot: r.id, n: r.nextN++ });
  };
  const arms = (r: Robot, what: 'lift' | 'put'): void => {
    r.entries.push({ what, n: r.nextN });
    say(r, { kind: what, robot: r.id, n: r.nextN++ });
  };

  // ---- the work ----
  const wants = (shelf: string): Order[] => [...orders.values()].filter(o => o.shelf === shelf).sort((a, b) => a.due - b.due);
  const trips = (): { r: Robot; t: Extract<Task, { kind: 'trip' }> }[] => present().flatMap(r => (r.task?.kind === 'trip' ? [{ r, t: r.task }] : []));

  const work = (): void => {
    const fixed = new Set<number>();
    for (const r of present()) if (!can(r)) { fixed.add(r.c); for (const e of r.entries) if (e.what === 'cell') fixed.add(e.c); }
    const stands = standingCells();
    const okEmpty = (c: number): boolean => letter[c] !== '#' && !blocked.has(c) && !fixed.has(c);
    const okLoaded = (c: number): boolean => okEmpty(c) && !stands.has(c);
    const toTable = new Map([...tables].map(([id, c]) => [id, far(c, okLoaded)]));
    homeLoaded = far(chargers, c => letter[c] !== '#' && !stands.has(c));
    unhappy = false;

    // robots with a shelf but without a task get the task to finish what they have
    for (const r of present()) {
      if (!can(r)) continue;
      if (loadedAfter(r) && r.shelf !== null && r.task?.kind !== 'trip') r.task = { kind: 'trip', shelf: r.shelf, tidy: false, place: null, wait: null, table: null, charge: null, short: false, not: null };
      if (r.task?.kind === 'trip' && !loadedAfter(r) && r.entries.every(e => e.what === 'cell')) {
        const s = standing.get(r.task.shelf);
        // the shelf is gone, or was put down, or cannot be reached any more
        if (s === undefined || !(wants(r.task.shelf).length > 0 || r.task.tidy) || (r.shelf === null && r.task.place === s)) r.task = null;
        else {
          const d = endOf(r) === s ? 0 : reach(far(s, okEmpty), endOf(r));
          if (d < 0) { r.task = null; unhappy = true; }
          else if (later(r) < 1.2 * d + 2.4 * Math.min(...[...toTable.values()].map(t => { const k = reach(t, s); return k < 0 ? 0 : k; })) + reserve(s, false)) { r.task = null; r.tired = true; }
        }
      }
    }
    for (const [t, id] of owner) {
      const r = byId.get(id)!;
      if (!can(r) || r.task?.kind !== 'trip' || r.task.table !== t) owner.delete(t);
    }

    // where a loaded robot goes: the next table, a waiting cell, or a place
    let homeless = false;
    const taken = new Set<number>();
    for (const { t } of trips()) { if (t.place !== null) taken.add(t.place); if (t.wait !== null) taken.add(t.wait); }
    for (const { r, t } of trips()) {
      if (!can(r) || !loadedAfter(r)) continue;
      const end = endOf(r), open = t.tidy ? [] : wants(t.shelf).filter(o => reach(toTable.get(o.table)!, end) >= 0);
      if (!t.tidy && open.length === 0 && wants(t.shelf).length > 0) unhappy = true;
      const here = open.find(o => tables.get(o.table) === end);
      const want = here?.table ?? open[0]?.table ?? null;
      if (want !== t.table) {
        if (t.table !== null && owner.get(t.table) === r.id) owner.delete(t.table);
        t.table = want;
        if (t.wait !== null) { taken.delete(t.wait); t.wait = null; }
      }
      if (want !== null && t.place !== null) { taken.delete(t.place); t.place = null; }
      if (want === null && (t.place === null || (end !== t.place && (!okLoaded(t.place) || reach(far(t.place, okLoaded), end) < 0)))) {
        const dist = far(end, okLoaded), gap = new Set([...gaps.values()].flatMap(g => [...g]));
        if (t.place !== null) taken.delete(t.place);
        let best = -1, cost = Infinity;
        if (t.place !== null) t.place = null;
        const roomy = places.filter(p => !stands.has(p) && !taken.has(p) && dist[p]! >= 0);
        for (const p of places) {
          const d = p === end ? 0 : dist[p]!;
          if (d < 0 || p === t.not || taken.has(p) || stands.has(p) || blocked.has(p) || gap.has(p)) continue;
          // do not lock another shelf in
          const buries = next[p]!.some(q => stands.has(q) && next[q]!.every(n => n === p || stands.has(n)));
          // and do not close the way to other free places
          let lost = 0;
          if (roomy.length > 1 && next[p]!.some(q => isPlace[q] && !stands.has(q))) {
            const after = far(t.table === null && p === end ? next[p]!.filter(okLoaded) : end, q => q !== p && okLoaded(q));
            lost = roomy.filter(q => q !== p && after[q]! < 0).length;
          }
          const total = d + (buries ? 500 : 0) + 100 * lost;
          if (total < cost) { cost = total; best = p; }
        }
        t.place = best < 0 ? null : best;
        if (best >= 0) taken.add(best);
        else unhappy = homeless = true;
      }
    }
    // who may go to which table
    for (const [id] of tables) {
      if (owner.has(id)) continue;
      const dist = toTable.get(id)!;
      const line = trips().filter(({ r, t }) => t.table === id && t.charge === null && can(r) && loadedAfter(r) && reach(dist, endOf(r)) >= 0);
      const score = ({ r, t }: { r: Robot; t: { shelf: string } }): number => reach(dist, endOf(r)) + 0.15 * (wants(t.shelf)[0]!.due - now);
      const first = line.sort((a, b) => score(a) - score(b))[0];
      if (first) { owner.set(id, first.r.id); if (first.t.wait !== null) { taken.delete(first.t.wait); first.t.wait = null; } }
    }
    for (const { r, t } of trips()) {
      if (t.table === null || owner.get(t.table) === r.id || !can(r) || !loadedAfter(r)) continue;
      if (t.wait !== null && !okLoaded(t.wait) && endOf(r) !== t.wait) { taken.delete(t.wait); t.wait = null; }
      if (t.wait === null) {
        const dist = far(endOf(r), okLoaded), c = waitCells.get(t.table)!.find(c => !taken.has(c) && dist[c]! >= 0 && !next[c]!.some(d => taken.has(d)));
        if (c !== undefined) { t.wait = c; taken.add(c); }
      }
    }

    // a robot with a shelf that would not make it: to a charger first, with the shelf
    /** Send the fullest robot away from a charger. */
    const makeRoom = (r: Robot, dist: Int32Array): number | undefined => {
      const spot = (q: Robot): number | null => (q.task?.kind === 'charge' ? q.task.c : q.task?.kind === 'trip' && q.task.charge ? q.task.charge.c : null);
      const full = present().filter(q => q !== r && can(q) && spot(q) !== null && dist[spot(q)!]! >= 0 && q.battery > Math.max(220, r.battery + 80)).sort((a, b) => b.battery - a.battery)[0];
      if (!full) return undefined;
      const c = spot(full)!;
      if (full.task?.kind === 'trip') full.task.charge = null;
      else full.task = null;
      return c;
    };
    const heldNow = (): Set<number> => new Set(present().flatMap(r => (r.task?.kind === 'charge' ? [r.task.c] : r.task?.kind === 'trip' && r.task.charge ? [r.task.charge.c] : !can(r) ? [r.c] : [])));
    for (const { r, t } of trips()) {
      t.short = false;
      if (!can(r) || !loadedAfter(r)) { t.charge = null; continue; }
      const end = endOf(r);
      if (t.charge && (r.battery >= t.charge.until || (end !== t.charge.c && !okLoaded(t.charge.c)))) t.charge = null;
      const goal = t.table !== null ? tables.get(t.table)! : t.place;
      if (t.charge || goal === null || goal === end) continue;
      const leg = Math.max(0, reach(far(goal, okLoaded), end)), after = reserve(goal, t.table !== null);
      const need = 2.8 * leg + after + 20;
      if (r.battery >= need) continue;
      const dist = far(end, okLoaded), held = heldNow(), until = Math.min(FULL - 20, need + 120);
      const near = (list: number[]): number | undefined => list.filter(c => c === end || dist[c]! >= 0).sort((a, b) => dist[a]! - dist[b]!)[0];
      let c = near(chargers.filter(c => !held.has(c)));
      if (c === undefined) {
        c = makeRoom(r, dist);
      }
      if (c !== undefined) {
        t.charge = { c, until };
        if (t.table !== null && owner.get(t.table) === r.id) owner.delete(t.table);
      } else t.short = unhappy = true;
      // no charger to be had, but it stands on a free place: put the shelf down here, another robot can go on with it
      if (t.short && isPlace[end] && !stands.has(end)) { arms(r, 'put'); if (t.table !== null && owner.get(t.table) === r.id) owner.delete(t.table); r.task = null; }
    }

    // lift, put
    for (const { r, t } of trips()) {
      if (!can(r)) continue;
      const end = endOf(r);
      if (!loadedAfter(r)) { if (standing.get(t.shelf) === end && r.entries.every(e => e.what === 'cell') && t.place === null) arms(r, 'lift'); }
      else if (t.charge === null && t.table === null && t.place === end && !stands.has(end)) { arms(r, 'put'); if (t.tidy) t.tidy = false; }
    }

    // new trips
    const busy = new Set(trips().map(({ t }) => t.shelf));
    for (const r of present()) if (r.shelf !== null) busy.add(r.shelf);
    const perTable = new Map([...tables.keys()].map(id => [id, 0]));
    for (const { t } of trips()) { const id = t.table ?? (loadedAfter(byId.get(trips().find(x => x.t === t)!.r.id)!) ? null : wants(t.shelf)[0]?.table ?? null); if (id !== null) perTable.set(id, perTable.get(id)! + 1); }
    const free = (r: Robot): boolean => can(r) && !loadedAfter(r) && r.entries.every(e => e.what === 'cell') && r.task?.kind !== 'trip';
    const working = present().filter(r => !r.dead).length, most = Math.max(2, Math.ceil(working / tables.size) + 1);
    const loose = [...standing].filter(([s, c]) => !isPlace[c] && !busy.has(s));
    const send = (shelf: string, c: number, need: (d: number) => number, tidy: boolean): boolean => {
      const dist = far(c, okEmpty);
      const able = present().filter(free).map(r => ({ r, d: endOf(r) === c ? 0 : reach(dist, endOf(r)) })).filter(({ r, d }) => d >= 0 && r.battery >= Math.min(need(d) + (r.tired ? 60 : 0), FULL * 0.92));
      const best = able.sort((a, b) => a.d - b.d || b.r.battery - a.r.battery)[0];
      if (!best) return false;
      best.r.tired = false;
      best.r.task = { kind: 'trip', shelf, tidy, place: null, wait: null, table: null, charge: null, short: false, not: null };
      busy.add(shelf);
      return true;
    };
    // a robot finds no place for its shelf, and the free places are behind other shelves: push one of these shelves in
    if (homeless && !trips().some(({ t }) => t.not !== null)) {
      const way = [...standing].flatMap(([shelf, q]) => (!busy.has(shelf) && isPlace[q] && next[q]!.some(okLoaded) && next[q]!.some(f => isPlace[f] && !stands.has(f) && okEmpty(f) && !taken.has(f) && next[f]!.every(d => stands.has(d))) ? [{ shelf, q }] : []))[0];
      if (way && send(way.shelf, way.q, d => 60 + 2 * d, true)) trips().find(({ t }) => t.shelf === way.shelf)!.t.not = way.q;
    }
    for (const [shelf, c] of loose) if (!send(shelf, c, d => 60 + d * 2, true)) unhappy = true;
    const closed = new Set<string>();
    const open = [...orders.values()].filter(o => !busy.has(o.shelf) && standing.has(o.shelf));
    const guess = (o: Order): number => 25 + 2 * Math.max(0, toTable.get(o.table)![standing.get(o.shelf)!]!);
    const key = (o: Order): number => o.due + (now + guess(o) > o.due ? 10000 : 0);
    for (const o of open.sort((a, b) => key(a) - key(b))) {
      if (busy.has(o.shelf)) continue;
      const c = standing.get(o.shelf)!, dist = toTable.get(o.table)!, d2 = reach(dist, c);
      if (d2 < 0) { unhappy = true; closed.add(o.id); dig(o, c, okEmpty, stands, busy, send); continue; }
      if (perTable.get(o.table)! >= most) continue;
      const all = wants(o.shelf).map(w => reach(toTable.get(w.table)!, c)).reduce((a, b) => a + Math.max(0, b), 0);
      if (send(o.shelf, c, d => 40 + 1.4 * (d + 2 * 2 * all) + reserve(c, false), false)) perTable.set(o.table, perTable.get(o.table)! + 1);
      else unhappy = true;
    }
    for (const [shelf] of gaps) if (wants(shelf).length === 0) gaps.delete(shelf);

    // charging
    const held = heldNow();
    const hungry = present().filter(free).filter(r => r.task === null).sort((a, b) => a.battery - b.battery);
    for (const r of present()) if (r.task?.kind === 'charge' && r.battery >= r.task.until && r.entries.length === 0) { r.task = null; held.delete(r.c); }
    for (const r of present()) if (r.task?.kind === 'charge' && !okEmpty(r.task.c) && endOf(r) !== r.task.c) { held.delete(r.task.c); r.task = null; }
    for (const r of hungry) {
      if (r.battery > FULL - 40) continue;
      const dist = far(endOf(r), okEmpty);
      const best = (list: number[]): number | undefined => list.filter(c => c === endOf(r) || dist[c]! >= 0).sort((a, b) => dist[a]! - dist[b]!)[0];
      let c = best(chargers.filter(c => !held.has(c)));
      if (c === undefined && r.battery < 240) c = makeRoom(r, dist);
      if (c !== undefined) { held.add(c); r.task = { kind: 'charge', c, until: FULL }; }
    }

    // orders that nobody will see packed
    for (const o of orders.values()) {
      if (said.has(o.id)) continue;
      const never = !possible(o), stuck = closed.has(o.id) && now >= o.due - 25 && !busy.has(o.shelf), end = now >= start.steps - 4;
      if (never || stuck || end) { said.add(o.id); out.push({ kind: 'cannot', order: o.id, why: never ? 'there is no way from this shelf to this table' : stuck ? 'the way is closed' : 'the day is over' }); }
    }
  };

  /** Is there a way at all, if everything that can be moved is moved? */
  const home = new Map(start.shelves.map(s => [s.id, at(s.x, s.y)]));
  const could = new Map<string, boolean>();
  const possible = (o: Order): boolean => {
    const k = `${o.shelf} ${o.table}`;
    if (!could.has(k)) {
      const dist = far(tables.get(o.table)!, c => letter[c] !== '#'), c = home.get(o.shelf)!;
      could.set(k, dist[c]! >= 0 && robots.some(r => r.away ? false : dist[r.c]! >= 0));
    }
    return could.get(k)!;
  };

  /** The shelf stands behind others: carry the one that is nearest to the way out to another place first. */
  const dig = (o: Order, c: number, ok: (c: number) => boolean, stands: Set<number>, busy: Set<string>, send: (s: string, c: number, need: (d: number) => number, tidy: boolean) => boolean): void => {
    const cost = new Float64Array(SIZE).fill(Infinity), from = new Int32Array(SIZE).fill(-1), todo = new Set([c]);
    cost[c] = 0;
    while (todo.size > 0) {
      const a = [...todo].reduce((x, y) => (cost[y]! < cost[x]! ? y : x));
      todo.delete(a);
      for (const b of next[a]!) {
        if (!ok(b)) continue;
        const k = cost[a]! + (stands.has(b) ? 200 : 1);
        if (k < cost[b]!) { cost[b] = k; from[b] = a; todo.add(b); }
      }
    }
    let b = tables.get(o.table)!;
    if (!Number.isFinite(cost[b]!)) return;
    const path: number[] = [];
    while (b !== -1) { path.push(b); b = from[b]!; }
    const first = path.find(p => stands.has(p) && p !== c);
    if (first === undefined) return;
    gaps.set(o.shelf, new Set(path));
    const shelf = [...standing].find(([, p]) => p === first)?.[0];
    if (shelf !== undefined && !busy.has(shelf)) send(shelf, first, d => 80 + 2 * d, true);
  };

  // ---- the plan for all robots together ----
  const plan = (): void => {
    const fixed = new Set<number>(), stands = standingCells(), agents: Agent[] = [];
    for (const r of present()) {
      const end = endOf(r), t = r.task;
      const packing = t?.kind === 'trip' && t.table !== null && tables.get(t.table) === end && loadedAfter(r);
      // at the end of its battery and not on the way to a charger: it stays where it is, and the others go around it
      const low = can(r) && (loadedAfter(r) ? t?.kind === 'trip' && t.short : t?.kind !== 'charge' && later(r) <= reserve(end, false) + 6);
      if (low) unhappy = true;
      if (!can(r) || packing || low) { fixed.add(end); if (!can(r)) { fixed.add(r.c); for (const e of r.entries) if (e.what === 'cell') fixed.add(e.c); } }
    }
    const okEmpty = (c: number): boolean => letter[c] !== '#' && !blocked.has(c) && !fixed.has(c);
    const okLoaded = (c: number): boolean => okEmpty(c) && !stands.has(c);
    for (const r of present()) {
      const end = endOf(r);
      if (!can(r) || fixed.has(end)) continue;
      const loaded = loadedAfter(r), t = r.task, ok = loaded ? okLoaded : okEmpty;
      let goal = end, hard = false, rank = 1e6 + r.battery;
      if (t?.kind === 'trip') {
        const due = wants(t.shelf)[0]?.due ?? 0;
        if (loaded && t.charge) [goal, hard, rank] = [t.charge.c, true, due - 300];
        else if (!loaded) [goal, hard, rank] = [standing.get(t.shelf) ?? end, true, t.tidy ? -500 : due];
        else if (t.table !== null && owner.get(t.table) === r.id) [goal, hard, rank] = [tables.get(t.table)!, true, due - 200];
        else if (t.table !== null) [goal, hard, rank] = [t.wait ?? end, t.wait !== null, due];
        else if (t.place !== null) [goal, hard, rank] = [t.place, true, tableCells.has(end) ? -1000 : -100 + due / 100];
      } else if (t?.kind === 'charge') [goal, hard, rank] = [t.c, true, r.battery < 150 ? 0 : 2e5 + r.battery];
      let dist = far(goal, ok);
      if (hard && reach(dist, end) < 0 && goal !== end) { hard = false; unhappy = true; dist = far(end, ok); goal = end; }
      r.goal = hard ? { dist, after: loaded && letter[goal] === 'C' ? 4 : reserve(goal, loaded && !isPlace[goal]) } : null;
      agents.push({ r, from: end, loaded, goal, hard, rank, dist });
    }
    agents.sort((a, b) => a.rank - b.rank);
    // whoever has nothing to do and stands in the way of somebody who has moves out of it
    const ways = new Set<number>();
    for (const a of agents) if (a.hard) for (let c = a.from; c !== a.goal; ) {
      const d = next[c]!.filter(d => a.dist[d]! >= 0).sort((x, y) => a.dist[x]! - a.dist[y]!)[0];
      if (d === undefined || (a.dist[c]! >= 0 && a.dist[d]! >= a.dist[c]!)) break;
      ways.add(d);
      c = d;
    }
    for (const a of agents) if (!a.hard) {
      const ok = a.loaded ? okLoaded : okEmpty;
      // under a shelf or on a charger; if there is no such cell, anywhere out of the way
      const quiet = (a.loaded || a.r.battery >= FULL - 60 ? places : [...places, ...chargers]).filter(c => ok(c) && !ways.has(c));
      const aside = letter.flatMap((_, c) => (ok(c) && !ways.has(c) ? [c] : []));
      a.dist = [quiet, aside].filter(list => list.length > 0).map(list => far(list, ok)).find(dist => reach(dist, a.from) >= 0) ?? far(a.from, ok);
    }
    const signature = `${[...stands].sort().join()}|${[...blocked.keys()].sort().join()}|${[...fixed].sort().join()}|${agents.map(a => `${a.r.id}${a.loaded}${a.hard ? a.goal : '-'}`).join()}`;
    const idle = agents.every(a => a.r.pos + a.r.entries.filter(e => e.what === 'cell').length >= a.r.visits.length - 1);
    const waiting = agents.some(a => a.hard && a.goal !== a.from);
    if (signature === planned && !((unhappy || (idle && waiting)) && now >= retry)) return;
    tries = signature === planned ? tries + 1 : 0;
    planned = signature;
    retry = now + Math.min(80, 10 * 2 ** tries);

    let paths: number[][] | null = null;
    for (let hard = agents.filter(a => a.hard).length; ; hard = hard > 3 ? Math.floor(hard / 2) : hard - 1) {
      let k = 0;
      const now_ = agents.map(a => (a.hard && k++ < hard ? a : { ...a, hard: false }));
      paths = search(now_, okEmpty, okLoaded, hard <= 1 ? 6000 : 1500);
      if (paths || hard <= 0) break;
    }
    // the order in which robots go through each cell
    queues = new Map();
    const push = (c: number, r: Robot, i: number): void => { const q = queues.get(c); if (q) q.push({ r, i }); else queues.set(c, [{ r, i }]); };
    for (const r of present()) {
      r.visits = [r.c, ...r.entries.flatMap(e => (e.what === 'cell' ? [e.c] : []))];
      r.pos = 0;
      r.given = r.visits.length;
      r.visits.forEach((c, i) => push(c, r, i));
    }
    if (!paths) return;
    smooth(agents, paths, okEmpty, okLoaded);
    for (let t = 1; t < paths.length; t++) agents.forEach((a, i) => {
      const c = paths[t]![i]!;
      if (c === paths[t - 1]![i]) return;
      push(c, a.r, a.r.visits.length);
      a.r.visits.push(c);
    });
  };

  /** A way for all agents together: a list of floor pictures. Depth first, with a greedy guess for each next picture. */
  const search = (agents: Agent[], okEmpty: (c: number) => boolean, okLoaded: (c: number) => boolean, limit: number): number[][] | null => {
    const n = agents.length;
    if (n === 0) return [[]];
    type Node = { cfg: number[]; parent: Node | null; order: number[]; tree: { who: number[]; where: number[] }[] };
    const enter = agents.map(a => (a.loaded ? okLoaded : okEmpty));
    const value = (i: number, c: number): number => { const d = agents[i]!.dist[c]!; return d < 0 ? 9999 : d; };
    const orderOf = (cfg: number[]): number[] => cfg.map((_, i) => i).sort((a, b) => Number(!agents[a]!.hard || cfg[a] === agents[a]!.goal) - Number(!agents[b]!.hard || cfg[b] === agents[b]!.goal) || a - b);
    const seen = new Map<string, Node>(), first: Node = { cfg: agents.map(a => a.from), parent: null, order: [], tree: [{ who: [], where: [] }] };
    first.order = orderOf(first.cfg);
    const stack = [first];
    seen.set(first.cfg.join(), first);
    let noise = 7;
    const occupied = new Int32Array(SIZE).fill(-1), claimed = new Int32Array(SIZE).fill(-1);

    const step = (node: Node, rule: { who: number[]; where: number[] }): number[] | null => {
      const cfg = node.cfg, to = new Array<number>(n).fill(-1);
      cfg.forEach((c, i) => { occupied[c] = i; });
      let good = true;
      rule.who.forEach((i, k) => {
        const v = rule.where[k]!, o = occupied[v]!;
        if (claimed[v] !== -1 || (o !== -1 && o !== i && to[o] === cfg[i])) good = false;
        else { to[i] = v; claimed[v] = i; }
      });
      const chain: number[] = [];
      const move = (i: number): boolean => {
        const from = cfg[i]!, list = [from, ...next[from]!.filter(enter[i]!)];
        const cost = list.map(c => value(i, c) + (occupied[c] !== -1 && occupied[c] !== i ? 0.3 : 0) + (c === from ? 0.1 : 0) + ((noise = (noise * 1103515245 + 12345) & 0x7fffffff) % 100) / 2000);
        chain.push(from);
        for (const k of list.map((_, k) => k).sort((a, b) => cost[a]! - cost[b]!)) {
          const v = list[k]!, o = occupied[v]!;
          if (claimed[v] !== -1 || (v !== from && chain.includes(v))) continue;
          if (o !== -1 && o !== i && to[o] === from) continue;
          to[i] = v;
          claimed[v] = i;
          if (o !== -1 && o !== i && to[o] === -1 && !move(o)) { if (claimed[v] === i) claimed[v] = -1; continue; }
          chain.pop();
          return true;
        }
        chain.pop();
        to[i] = from;
        claimed[from] = i;
        return false;
      };
      if (good) for (const i of node.order) if (to[i] === -1 && !move(i)) { good = false; break; }
      // two in one cell, a swap, or a ring where everybody waits for the next one
      if (good) {
        const users = new Set(to);
        if (users.size !== n) good = false;
        for (let i = 0; good && i < n; i++) {
          let j = i, hops = 0;
          while (to[j] !== cfg[j] && occupied[to[j]!] !== -1 && hops++ <= n) { j = occupied[to[j]!]!; if (j === i) { good = false; break; } }
        }
      }
      for (const c of cfg) occupied[c] = -1;
      for (const c of to) if (c !== -1) claimed[c] = -1;
      for (const c of cfg) { claimed[c] = -1; for (const d of next[c]!) claimed[d] = -1; }
      return good ? to : null;
    };

    for (let round = 0; round < limit && stack.length > 0; round++) {
      const node = stack[stack.length - 1]!;
      if (agents.every((a, i) => !a.hard || node.cfg[i] === a.goal)) {
        const path: number[][] = [];
        for (let k: Node | null = node; k; k = k.parent) path.unshift(k.cfg);
        return path;
      }
      const rule = node.tree.shift();
      if (!rule) { stack.pop(); continue; }
      if (rule.who.length < n) {
        const i = node.order[rule.who.length]!, from = node.cfg[i]!;
        for (const c of [...next[from]!.filter(enter[i]!), from].sort((a, b) => value(i, a) - value(i, b))) node.tree.push({ who: [...rule.who, i], where: [...rule.where, c] });
      }
      const to = step(node, rule);
      if (!to) continue;
      const k = to.join(), known = seen.get(k);
      if (known) { if (known !== node) stack.push(known); continue; }
      const fresh: Node = { cfg: to, parent: node, order: orderOf(to), tree: [{ who: [], where: [] }] };
      seen.set(k, fresh);
      stack.push(fresh);
    }
    return null;
  };

  /** The search is greedy and sometimes sends a robot to and fro. Give such a robot a better way, with all the others as they are. */
  const smooth = (agents: Agent[], paths: number[][], okEmpty: (c: number) => boolean, okLoaded: (c: number) => boolean): void => {
    const T = paths.length - 1;
    if (T < 2 || T > 400) return;
    for (let pass = 0; pass < 2; pass++) agents.forEach((a, i) => {
      let moves = 0;
      for (let t = 1; t <= T; t++) if (paths[t]![i] !== paths[t - 1]![i]) moves += 1;
      const least = a.hard ? Math.max(0, reach(a.dist, a.from)) : 0;
      if (moves <= least + 1) return;
      const ok = a.loaded ? okLoaded : okEmpty, taken: Set<number>[] = paths.map(cfg => new Set(cfg.filter((_, j) => j !== i)));
      const other = (t: number, c: number): number => paths[t]!.findIndex((d, j) => j !== i && d === c);
      const before: Map<number, number>[] = [new Map([[a.from, -1]])];
      let cost = new Map([[a.from, 0]]);
      for (let t = 1; t <= T; t++) {
        const now_ = new Map<number, number>(), from = new Map<number, number>();
        for (const [c, k] of cost) for (const d of [c, ...next[c]!]) {
          if (taken[t]!.has(d) || (d !== c && (!ok(d) || taken[t - 1]!.has(d)))) continue;
          if (d !== c) { const o = other(t, c); if (o >= 0 && paths[t - 1]![o] === d) continue; }
          const total = k + (d === c ? 0 : 1) + (a.hard && d !== a.goal ? 0.6 : 0);
          if (total < (now_.get(d) ?? Infinity)) { now_.set(d, total); from.set(d, c); }
        }
        before.push(from);
        cost = now_;
      }
      const ends = [...cost].map(([c, k]) => [c, k + (a.hard ? (c === a.goal ? 0 : Infinity) : 0.5 * Math.max(0, a.dist[c]!))] as const).sort((x, y) => x[1] - y[1]);
      if (!ends[0] || ends[0][1] === Infinity) return;
      let c = ends[0][0];
      for (let t = T; t >= 0; t--) { paths[t] = paths[t]!.with(i, c); c = before[t]!.get(c)!; }
    });
  };

  // ---- giving cells ----
  const give = (): void => {
    const held = new Map<number, Robot>(), stands = standingCells();
    for (const r of present()) { held.set(r.c, r); for (const e of r.entries) if (e.what === 'cell') held.set(e.c, r); }
    for (const r of present()) {
      if (!can(r)) continue;
      const cells: number[] = [], loaded = loadedAfter(r);
      // what the battery will be when everything on the list is done
      let battery = later(r), c = r.c, facing = r.facing;
      const home = loaded ? homeLoaded : homeEmpty;
      const pass = (d: number): number => { const side = sideOf(c, d), k = turns(facing, side); [c, facing] = [d, side]; return (1 + k) * (loaded ? 2 : 1); };
      for (const e of r.entries) if (e.what === 'cell') pass(e.c);
      while (r.entries.length + cells.length < LOOKAHEAD && r.given < r.visits.length) {
        const d = r.visits[r.given]!, i = r.given, last = cells[cells.length - 1] ?? endOf(r);
        if (Math.abs((d % W) - (last % W)) + Math.abs(Math.floor(d / W) - Math.floor(last / W)) !== 1) { planned = ''; break; }
        const q = queues.get(d) ?? [];
        let clear = true;
        for (const v of q) { if (v.r === r && v.i === i) break; if (v.r !== r && v.r.pos <= v.i) { clear = false; break; } }
        const h = held.get(d);
        if (!clear || (h !== undefined && h !== r) || blocked.has(d) || (loaded && stands.has(d))) break;
        battery -= pass(d);
        if (battery < 4) break;
        const enough = battery >= reserve(d, loaded) || home[d]! < home[last]! || (r.goal !== null && r.goal.dist[d]! >= 0 && battery >= (loaded ? 2.4 : 1.2) * r.goal.dist[d]! + r.goal.after);
        if (!enough) break;
        cells.push(d);
        held.set(d, r);
        r.given += 1;
      }
      if (cells.length === 0) continue;
      const n = r.nextN++;
      for (const d of cells) r.entries.push({ what: 'cell', c: d, n });
      say(r, { kind: 'go', robot: r.id, n, cells: cells.map(cellOf) });
    }
  };

  return (step, reports) => {
    now = step;
    out = [];
    for (const rep of reports) hear(rep);
    for (const [c, b] of blocked) if (now >= b.until) blocked.delete(c);
    for (const r of present()) {
      if (r.dead) continue;
      const moving = r.left > 0 && r.doing !== 'blocked' && r.sent.length === 0;
      if (now - r.at > (moving ? LATE + 2 : WORD + LATE)) {
        r.dead = true;
        Object.assign(r, { entries: [], sent: [], stop: null });
        if (r.task?.kind === 'charge' || r.shelf === null) r.task = null;
        if (!r.called) { r.called = true; out.push({ kind: 'call', robot: r.id }); }
        continue;
      }
      // a cell on the list that is known to be blocked: forget the list
      const bad = r.entries.find(e => e.what === 'cell' && blocked.has(e.c));
      if (bad?.what === 'cell') {
        halt(r);
        if (r.doing === 'blocked' && !calledCells.has(bad.c) && !blocked.get(bad.c)!.stays) {
          calledCells.set(bad.c, now);
          out.push({ kind: 'call', cell: cellOf(bad.c) });
        }
      }
      // no word three steps after a command: it was not heard
      if (r.sent[0] && now - r.sent[0].at > LATE) for (const s of r.sent) { s.at = now; out.push(s.command); }
    }
    work();
    plan();
    give();
    return out;
  };
};

export default make;
