// The steering to beat: only one robot is on its way at any time. The others stand at home, where they stood in the morning.
import { NUMBERS, letterAt, placesOf } from './floor.ts';
import type { Cell, Command, MakeSteering, Order, Report } from './types.ts';

/** A command before it has its number and its robot. */
type Say = { kind: 'go'; cells: Cell[] } | { kind: 'lift' | 'put' | 'stop' };
type State = Extract<Report, { kind: 'robot' }>;
type Trip = { robot: string; order: Order; step: 'fetch' | 'bring' | 'pack' | 'back' | 'home' };

/** A blocked cell is tried again after this many steps. */
const FORGET = 100;

const makeSteering: MakeSteering = start => {
  const { map } = start;
  const key = (x: number, y: number): string => `${x},${y}`;
  const home = new Map(start.robots.map(r => [r.id, [r.x, r.y] as Cell]));
  const state = new Map<string, State>(start.robots.map(r => [r.id, { kind: 'robot', at: 0, robot: r.id, x: r.x, y: r.y, facing: r.facing, shelf: null, battery: r.battery, doing: 'stands', heard: 0, left: 0 }]));
  const standing = new Map(start.shelves.map(s => [s.id, [s.x, s.y] as Cell]));
  const orders = new Map<string, Order>();
  const blocked = new Map<string, number>();
  const called = new Set<string>();
  /** The last command to each robot, and when it was sent. */
  const last = new Map<string, { what: Say; n: number; at: number }>();
  let trip: Trip | null = null;

  /** The way from a robot to a cell, or null. All other robots are walls. */
  const way = (robot: string, to: Cell, carries: boolean, now: number): Cell[] | null => {
    const from = state.get(robot)!;
    const wall = new Set([...state.values()].filter(r => r.robot !== robot).map(r => key(r.x, r.y)));
    for (const [cell, until] of blocked) if (until > now) wall.add(cell);
    if (carries) for (const [x, y] of standing.values()) wall.add(key(x, y));
    const before = new Map<string, Cell | null>([[key(from.x, from.y), null]]), line: Cell[] = [[from.x, from.y]];
    for (const at of line) {
      if (at[0] === to[0] && at[1] === to[1]) {
        const cells: Cell[] = [];
        for (let c: Cell | null = at; c; c = before.get(key(...c))!) cells.unshift(c);
        return cells.slice(1);
      }
      for (const next of [[at[0], at[1] - 1], [at[0] + 1, at[1]], [at[0], at[1] + 1], [at[0] - 1, at[1]]] as const) {
        if (before.has(key(...next)) || wall.has(key(...next)) || letterAt(map, ...next) === '#') continue;
        before.set(key(...next), at);
        line.push(next);
      }
    }
    return null;
  };

  /** Where a shelf can be put down: its old place first, then the nearest free one. */
  const place = (robot: string, now: number): Cell[] | null => {
    const ways = placesOf(map).map(p => way(robot, p, true, now)).filter(w => w !== null);
    return ways.sort((a, b) => a.length - b.length)[0] ?? null;
  };

  const choose = (now: number): Trip | null => {
    for (const order of [...orders.values()].sort((a, b) => a.due - b.due)) {
      const shelf = standing.get(order.shelf);
      if (!shelf) continue;
      const able = [...state.values()].filter(r => !called.has(r.robot)).flatMap(r => {
        const path = way(r.robot, shelf, false, now);
        return path && r.battery >= NUMBERS.battery * 0.75 ? [{ robot: r.robot, far: path.length }] : [];
      }).sort((a, b) => a.far - b.far);
      if (able[0]) return { robot: able[0].robot, order, step: 'fetch' };
    }
    return null;
  };

  /** What the robot of the trip does next. It has nothing on its list now. */
  const next = (now: number): Say | null => {
    const t = trip!, r = state.get(t.robot)!;
    const drive = (cells: Cell[] | null): Say | null => (cells && cells.length > 0 ? { kind: 'go', cells: cells.slice(0, NUMBERS.go) } : null);
    if (t.step === 'fetch') {
      const at = standing.get(t.order.shelf);
      if (r.shelf === t.order.shelf) t.step = 'bring';
      else if (!at) t.step = 'home';
      else {
        const path = way(t.robot, at, false, now);
        if (path?.length === 0) return { kind: 'lift' };
        if (path) return drive(path);
        t.step = 'home';
      }
    }
    if (t.step === 'bring') {
      const table = start.tables.find(p => p.id === t.order.table)!, path = way(t.robot, [table.x, table.y], true, now);
      if (path?.length === 0) t.step = 'pack';
      else if (path) return drive(path);
      else t.step = 'back';
    }
    if (t.step === 'pack') {
      if (orders.has(t.order.id)) return null;
      t.step = 'back';
    }
    if (t.step === 'back') {
      if (r.shelf === null) t.step = 'home';
      else {
        const path = place(t.robot, now);
        return path?.length === 0 ? { kind: 'put' } : drive(path);
      }
    }
    const path = way(t.robot, home.get(t.robot)!, false, now);
    if (path?.length === 0) trip = null;
    return drive(path);
  };

  return (now, reports) => {
    const commands: Command[] = [];
    const say = (robot: string, what: Say): void => {
      const n = state.get(robot)!.heard + 1;
      last.set(robot, { what, n, at: now });
      commands.push({ ...what, robot, n });
    };
    for (const report of reports) {
      if (report.kind === 'order') orders.set(report.order.id, report.order);
      if (report.kind === 'packed') orders.delete(report.order);
      if (report.kind === 'closed') for (const c of report.cells) blocked.set(key(...c), now + FORGET);
      if (report.kind === 'free') for (const c of report.cells) blocked.delete(key(...c));
      if (report.kind === 'blocked') blocked.set(key(report.x, report.y), now + FORGET);
      if (report.kind === 'visit') {
        called.delete(report.robot);
        last.delete(report.robot);
        if (report.found === 'taken-away') {
          state.delete(report.robot);
          if (trip?.robot === report.robot) trip = null;
        } else {
          const r = state.get(report.robot)!;
          if (report.found === 'restarted') state.set(report.robot, { ...r, at: now, heard: 0, left: 0, doing: 'stands' });
        }
        if (report.shelf) standing.set(report.shelf, [report.x, report.y]);
      }
      if (report.kind === 'robot') {
        const before = state.get(report.robot);
        if (!before || before.at > report.at) continue;
        state.set(report.robot, report);
        if (report.shelf) standing.delete(report.shelf);
        else if (before.shelf) standing.set(before.shelf, [report.x, report.y]);
      }
    }

    // a robot that has said nothing for longer than it can be silent is broken
    for (const r of state.values()) {
      if (now - r.at <= NUMBERS.word + 2 || called.has(r.robot)) continue;
      called.add(r.robot);
      commands.push({ kind: 'call', robot: r.robot });
    }

    trip ??= choose(now);
    if (!trip || called.has(trip.robot)) return commands;
    const r = state.get(trip.robot)!, sent = last.get(trip.robot);
    if (sent && sent.n > r.heard) {
      // no answer after three steps: it was not heard
      if (now - sent.at > 3) say(trip.robot, sent.what);
      return commands;
    }
    if (r.left > 0) {
      const ahead = [...blocked.values()].some(until => until > now);
      if (r.doing === 'blocked' || (ahead && r.doing === 'stands')) say(trip.robot, { kind: 'stop' });
      return commands;
    }
    const what = next(now);
    if (what) say(trip.robot, what);
    return commands;
  };
};

export default makeSteering;
