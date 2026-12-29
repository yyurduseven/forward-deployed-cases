// The floor: moves the robots, closes and opens cells, breaks things, packs orders, and writes everything down.
// It needs nothing but the language. The same day with the same commands always gives the same record.
import type { Blockage, Breakdown, Cell, Command, Day, DayRecord, Doing, Facing, FloorMap, MakeSteering, Order, Refusal, Report, RobotCommand, Shelf, Start, Table, When } from './types.ts';

/** The numbers of rules.md. All times are in steps, all battery numbers in units. */
export const NUMBERS = {
  /** Seconds in a step. */
  second: 2,
  /** Cells in one `go`. */
  go: 8,
  /** Things on a robot's list. */
  list: 12,
  lift: 2,
  put: 2,
  /** Packing one order. */
  pack: 8,
  battery: 500,
  charge: 5,
  /** A step of driving or turning. */
  empty: 1,
  loaded: 2,
  /** A step of lifting or putting down. */
  arms: 1,
  /** A robot says something at least this often. */
  word: 10,
  /** From a call until the person is there. */
  visit: 60,
} as const;

// ---- the map ----

const LETTERS = '#.SsPC';

/** Reads a map file. Lines that begin with ; are notes. */
export const readMap = (name: string, text: string): FloorMap => {
  const rows = text.split('\n').map(row => row.trimEnd()).filter(row => row !== '' && !row.startsWith(';'));
  const width = rows[0]?.length ?? 0;
  for (const [y, row] of rows.entries()) {
    if (row.length !== width) throw new Error(`${name}: row ${y} has ${row.length} cells, not ${width}`);
    for (const letter of row) if (!LETTERS.includes(letter)) throw new Error(`${name}: row ${y} has an unknown letter: ${letter}`);
  }
  return { name, width, height: rows.length, rows };
};

/** The letter of a cell. Outside of the map everything is wall. */
export const letterAt = (map: FloorMap, x: number, y: number): string => map.rows[y]?.[x] ?? '#';

const cellsWith = (map: FloorMap, letters: string): { x: number; y: number }[] =>
  map.rows.flatMap((row, y) => [...row].flatMap((letter, x) => (letters.includes(letter) ? [{ x, y }] : [])));

/** The shelves where they stand in the morning: S1, S2, ... row by row, from the left. */
export const shelvesOf = (map: FloorMap): Shelf[] => cellsWith(map, 'S').map((c, i) => ({ id: `S${i + 1}`, ...c }));
/** The packing tables: P1, P2, ... row by row, from the left. */
export const tablesOf = (map: FloorMap): Table[] => cellsWith(map, 'P').map((c, i) => ({ id: `P${i + 1}`, ...c }));
export const placesOf = (map: FloorMap): Cell[] => cellsWith(map, 'Ss').map(c => [c.x, c.y] as const);
export const chargersOf = (map: FloorMap): Cell[] => cellsWith(map, 'C').map(c => [c.x, c.y] as const);

const SIDES: readonly Facing[] = ['N', 'E', 'S', 'W'];
const STEP: Record<Facing, Cell> = { N: [0, -1], E: [1, 0], S: [0, 1], W: [-1, 0] };

// ---- dice that depend only on the seed and on what is asked ----

const mix = (h: number, v: number): number => {
  h = Math.imul(h ^ v, 0x9e3779b1);
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  return (h ^ (h >>> 13)) >>> 0;
};
/** A number from 0 up to 100. */
const dice = (...numbers: number[]): number => (mix(numbers.reduce(mix, 0x51ed270b), 0x2f0b) / 2 ** 32) * 100;

// ---- the floor ----

type Item = { what: 'cell'; x: number; y: number } | { what: 'lift' | 'put'; n: number };
type Robot = {
  id: string; index: number; x: number; y: number; facing: Facing; battery: number; shelf: string | null;
  list: Item[]; heard: number; doing: Doing;
  works: boolean; away: boolean; help: Breakdown['help'];
  /** Steps left of the lift or put that has begun. */
  arms: number;
  toldBlocked: boolean; lastWord: number;
  commands: number; lostInARow: number; words: number;
};
type OpenBlockage = { b: Blockage; since: number | null; over: boolean; told: boolean; waiting: Cell[]; closed: Cell[] };
type Pack = { shelf: string; order: string | null; left: number };

export class Floor {
  readonly map: FloorMap;
  readonly day: Day;
  readonly start: Start;
  readonly record: DayRecord;
  /** The number of steps that have passed. */
  now = 0;
  /** True when the day is over. */
  over = false;

  #robots: Robot[];
  #byId: Map<string, Robot>;
  /** Shelves that stand somewhere, by cell. A shelf on a robot is not here. */
  #standing = new Map<string, string>();
  #tables: Table[];
  #packs = new Map<string, Pack>();
  #open = new Map<string, Order>();
  #toCome: (Order & { at: number })[];
  #given = new Set<string>();
  #blockages: OpenBlockage[];
  #breakdowns: { b: Breakdown; done: boolean }[];
  #blocked = new Map<string, number>();
  #visits: { at: number; robot?: string; cell?: Cell }[] = [];
  /** Which robots drove into which cell in the last step. */
  #entered: { robot: Robot; x: number; y: number }[] = [];
  #late: { at: number; report: Report }[] = [];

  constructor(map: FloorMap, day: Day) {
    this.map = map;
    this.day = day;
    this.#tables = tablesOf(map);
    const shelves = shelvesOf(map);
    for (const s of shelves) this.#standing.set(`${s.x},${s.y}`, s.id);
    this.#robots = day.robots.map((r, index) => ({
      ...r, index, shelf: null, list: [], heard: 0, doing: 'stands', works: true, away: false, help: 'take-away',
      arms: 0, toldBlocked: false, lastWord: -Infinity, commands: 0, lostInARow: 0, words: 0,
    }));
    this.#byId = new Map(this.#robots.map(r => [r.id, r]));
    this.#toCome = [...day.orders].sort((a, b) => a.at - b.at);
    this.#blockages = day.blockages.map(b => ({ b, since: null, over: false, told: false, waiting: [...b.cells], closed: [] }));
    this.#breakdowns = day.breakdowns.map(b => ({ b, done: false }));
    this.#check(shelves);
    this.start = { map, robots: day.robots.map(r => ({ ...r })), shelves, tables: this.#tables, steps: day.steps };
    this.record = { day, map, end: 0, events: [], tracks: {}, reports: [] };
    for (const r of this.#robots) this.record.tracks[r.id] = [[0, r.x, r.y, r.facing, r.battery, 'stands', null]];
  }

  #check(shelves: Shelf[]): void {
    const wrong = (text: string): never => { throw new Error(`${this.day.id}: ${text}`); };
    const taken = new Set<string>();
    if (this.#byId.size !== this.#robots.length) wrong('two robots with one name');
    for (const r of this.#robots) {
      if (letterAt(this.map, r.x, r.y) === '#') wrong(`${r.id} stands in a wall`);
      if (taken.has(`${r.x},${r.y}`)) wrong(`${r.id} stands where another robot stands`);
      if (!(r.battery > 0 && r.battery <= NUMBERS.battery)) wrong(`${r.id} has a strange battery`);
      taken.add(`${r.x},${r.y}`);
    }
    const names = new Set(this.day.orders.map(o => o.id));
    if (names.size !== this.day.orders.length) wrong('two orders with one name');
    for (const o of this.day.orders) {
      if (!shelves.some(s => s.id === o.shelf)) wrong(`${o.id} wants the unknown shelf ${o.shelf}`);
      if (!this.#tables.some(t => t.id === o.table)) wrong(`${o.id} wants the unknown table ${o.table}`);
    }
    for (const b of this.day.blockages) for (const [x, y] of b.cells) if (letterAt(this.map, x, y) === '#') wrong(`a blockage in the wall at ${x},${y}`);
  }

  /** One step. The commands given here reach the robots now. Returns the reports that arrive now. */
  step(commands: readonly Command[] = []): Report[] {
    if (this.over) return [];
    this.now += 1;
    const t = this.now, news: Report[] = [];
    this.#people(t, news);
    const talked = new Set<Robot>();
    for (const command of commands) this.#hear(t, command, talked);
    const acted = this.#act(t);
    this.#crashes(t);
    this.#batteries(t, acted);
    this.#packing(t, news);
    this.#words(t, talked, acted);
    this.#tracks(t);

    const arrived = this.#late.filter(l => l.at <= t).map(l => l.report);
    this.#late = this.#late.filter(l => l.at > t);
    const reports = [...news, ...arrived];
    for (const report of reports) this.record.reports.push([t, report]);
    this.record.end = t;
    this.over = t >= this.day.steps || this.#nothingLeft();
    return reports;
  }

  // ---- 1. people and things ----

  #begins(when: When, t: number): Robot | true | null {
    if (t < when.step) return null;
    if (!when.entered) return true;
    const [x, y] = when.entered;
    return this.#entered.find(e => e.x === x && e.y === y && t > when.step && (!when.carrying || e.robot.shelf !== null))?.robot ?? null;
  }

  #people(t: number, news: Report[]): void {
    while (this.#toCome[0] && this.#toCome[0].at <= t) {
      const { at: _, ...order } = this.#toCome.shift()!;
      this.#open.set(order.id, order);
      this.record.events.push({ t, kind: 'order', order });
      news.push({ kind: 'order', at: t, order });
    }

    for (const d of this.#breakdowns) {
      if (d.done) continue;
      const begins = this.#begins(d.b.begins, t);
      if (!begins) continue;
      const robot = begins === true ? this.#byId.get(d.b.robot ?? '') : begins;
      if (robot === undefined) throw new Error(`${this.day.id}: a breakdown without a robot`);
      if (begins !== true && d.b.robot !== undefined && d.b.robot !== robot.id) continue;
      d.done = true;
      if (!robot.works || robot.away) continue;
      this.#breaks(robot, d.b.help);
      this.record.events.push({ t, kind: 'broke', robot: robot.id, x: robot.x, y: robot.y });
    }

    for (const o of this.#blockages) {
      if (o.over) continue;
      if (o.since === null) {
        if (!this.#begins(o.b.begins, t)) continue;
        o.since = t;
      }
      if (o.b.lasts !== undefined && t >= o.since + o.b.lasts) {
        this.#open_(o, t);
        if (o.told && o.b.toldFree) news.push({ kind: 'free', at: t, cells: o.b.cells });
        continue;
      }
      // a cell with a robot in it closes as soon as the robot has left
      for (const cell of o.waiting.filter(([x, y]) => !this.#robotIn(x, y))) {
        o.waiting = o.waiting.filter(c => c !== cell);
        o.closed.push(cell);
        const key = `${cell[0]},${cell[1]}`, before = this.#blocked.get(key) ?? 0;
        this.#blocked.set(key, before + 1);
        if (before === 0) this.record.events.push({ t, kind: 'cell-blocked', x: cell[0], y: cell[1], why: o.b.why });
      }
      if (!o.told && o.b.told !== undefined && t >= o.since + o.b.told) {
        o.told = true;
        news.push({ kind: 'closed', at: t, cells: o.b.cells, why: o.b.why });
      }
    }

    for (const v of this.#visits.filter(v => v.at <= t)) {
      if (v.robot !== undefined) this.#visitRobot(t, this.#byId.get(v.robot)!, news);
      else if (v.cell) this.#visitCell(t, v.cell, news);
    }
    this.#visits = this.#visits.filter(v => v.at > t);
  }

  #breaks(r: Robot, help: Breakdown['help']): void {
    r.works = false;
    r.help = help;
    r.doing = 'broken';
    r.list = [];
    r.arms = 0;
  }

  /** The cells of a blockage are free again. */
  #open_(o: OpenBlockage, t: number): void {
    o.over = true;
    for (const [x, y] of o.closed) {
      const key = `${x},${y}`, left = this.#blocked.get(key)! - 1;
      if (left > 0) this.#blocked.set(key, left);
      else {
        this.#blocked.delete(key);
        this.record.events.push({ t, kind: 'cell-free', x, y, why: o.b.why });
      }
    }
  }

  #visitRobot(t: number, r: Robot, news: Report[]): void {
    const { x, y } = r;
    if (r.works || r.away) {
      this.record.events.push({ t, kind: 'visit-in-vain', robot: r.id });
      news.push({ kind: 'visit', at: t, robot: r.id, found: 'nothing', x, y, shelf: null });
    } else if (r.help === 'restart') {
      r.works = true;
      r.doing = 'stands';
      r.heard = 0;
      r.lastWord = -Infinity;
      this.record.events.push({ t, kind: 'restarted', robot: r.id, shelf: r.shelf, x, y });
      news.push({ kind: 'visit', at: t, robot: r.id, found: 'restarted', x, y, shelf: null });
    } else {
      r.away = true;
      // two robots that crashed can have left two shelves in one cell; the second one goes to the back room
      const shelf = r.shelf !== null && !this.#standing.has(`${x},${y}`) ? r.shelf : null;
      if (shelf !== null) this.#standing.set(`${x},${y}`, shelf);
      r.shelf = null;
      this.record.events.push({ t, kind: 'taken-away', robot: r.id, shelf, x, y });
      news.push({ kind: 'visit', at: t, robot: r.id, found: 'taken-away', x, y, shelf });
    }
  }

  #visitCell(t: number, [x, y]: Cell, news: Report[]): void {
    const here = this.#blockages.filter(o => !o.over && o.closed.some(c => c[0] === x && c[1] === y));
    for (const o of here) if (o.b.what === 'box') this.#open_(o, t);
    const found = here.length === 0 ? 'nothing' : here.some(o => o.b.what === 'closed') ? 'stays' : 'cleared';
    if (found === 'nothing') this.record.events.push({ t, kind: 'visit-in-vain', cell: [x, y] });
    news.push({ kind: 'visit-cell', at: t, x, y, found });
  }

  // ---- 2. commands arrive ----

  #hear(t: number, command: Command, talked: Set<Robot>): void {
    if (command.kind === 'cannot') {
      if (!this.day.orders.some(o => o.id === command.order)) throw new Error(`cannot: unknown order ${command.order}`);
      this.#given.add(command.order);
      this.record.events.push({ t, kind: 'said', command, lost: false });
      return;
    }
    if (command.kind === 'call') {
      this.record.events.push({ t, kind: 'said', command, lost: false });
      if ('robot' in command) {
        if (!this.#byId.has(command.robot)) throw new Error(`call: unknown robot ${command.robot}`);
        if (!this.#visits.some(v => v.robot === command.robot)) this.#visits.push({ at: t + NUMBERS.visit, robot: command.robot });
      } else {
        const [x, y] = command.cell;
        if (!this.#visits.some(v => v.cell?.[0] === x && v.cell[1] === y)) this.#visits.push({ at: t + NUMBERS.visit, cell: [x, y] });
      }
      return;
    }
    const r = this.#byId.get(command.robot);
    if (!r) throw new Error(`${command.kind}: unknown robot ${command.robot}`);
    if (!Number.isInteger(command.n) || command.n < 1) throw new Error(`${command.kind} to ${r.id}: n must be 1, 2, 3, ...`);
    if (command.kind === 'go' && (command.cells.length < 1 || command.cells.length > NUMBERS.go)) throw new Error(`go to ${r.id}: 1 to ${NUMBERS.go} cells`);
    // never more than two commands in a row to one robot get lost
    r.commands += 1;
    const lost = !r.works || r.away || (r.lostInARow < 2 && dice(this.day.seed, 1, r.index, r.commands) < this.day.radio.lost);
    r.lostInARow = lost ? r.lostInARow + 1 : 0;
    this.record.events.push({ t, kind: 'said', command, lost });
    if (lost) return;
    const why = this.#take(r, command);
    if (why === null) talked.add(r);
    else this.#refuse(t, r, command.n, why);
  }

  /** The robot takes a command or says why not. */
  #take(r: Robot, c: RobotCommand): Refusal | null {
    if (c.n <= r.heard) return 'old';
    if (c.kind === 'stop') {
      r.heard = c.n;
      r.list = r.arms > 0 ? r.list.slice(0, 1) : [];
      r.toldBlocked = false;
      return null;
    }
    if (c.n > r.heard + 1) return 'gap';
    if (r.list.length + (c.kind === 'go' ? c.cells.length : 1) > NUMBERS.list) return 'full';
    let { x, y } = r, carries = r.shelf !== null;
    for (const item of r.list) {
      if (item.what === 'cell') ({ x, y } = item);
      else carries = item.what === 'lift';
    }
    if (c.kind === 'go') {
      const items: Item[] = [];
      for (const [cx, cy] of c.cells) {
        if (Math.abs(cx - x) + Math.abs(cy - y) !== 1) return 'not-next';
        if (letterAt(this.map, cx, cy) === '#') return 'wall';
        items.push({ what: 'cell', x: cx, y: cy });
        [x, y] = [cx, cy];
      }
      r.list.push(...items);
    } else {
      if (c.kind === 'lift' ? carries : !carries) return 'no-shelf';
      if (c.kind === 'put' && !'Ss'.includes(letterAt(this.map, x, y))) return 'no-place';
      r.list.push({ what: c.kind, n: c.n });
    }
    r.heard = c.n;
    return null;
  }

  #refuse(t: number, r: Robot, n: number, why: Refusal): void {
    this.record.events.push({ t, kind: 'refused', robot: r.id, n, why });
    this.#says(t, r, { kind: 'refused', at: t, robot: r.id, n, why, heard: r.heard });
  }

  // ---- 3. the robots act, all at the same time ----

  #act(t: number): Set<Robot> {
    const acted = new Set<Robot>(), blockedNow: Robot[] = [];
    this.#entered = [];
    for (const r of this.#robots) {
      if (!r.works || r.away) continue;
      r.doing = 'stands';
      // a lift without a shelf, or a put without one on the back, is skipped
      while (r.arms === 0 && r.list[0] && r.list[0].what !== 'cell') {
        const item = r.list[0], stands = this.#standing.has(`${r.x},${r.y}`);
        if (item.what === 'lift' ? r.shelf === null && stands : r.shelf !== null && !stands) break;
        r.list.shift();
        this.#refuse(t, r, item.n, 'no-shelf');
      }
      const item = r.list[0];
      if (!item) continue;
      if (item.what === 'cell') {
        const side = SIDES.find(s => r.x + STEP[s][0] === item.x && r.y + STEP[s][1] === item.y)!;
        const quarter = (SIDES.indexOf(side) - SIDES.indexOf(r.facing) + 4) % 4;
        if (quarter !== 0) {
          r.facing = SIDES[(SIDES.indexOf(r.facing) + (quarter === 3 ? 3 : 1)) % 4]!;
          r.doing = 'turns';
          acted.add(r);
        } else if (this.#blocked.has(`${item.x},${item.y}`)) {
          r.doing = 'blocked';
          if (!r.toldBlocked) blockedNow.push(r);
          r.toldBlocked = true;
        } else {
          this.#entered.push({ robot: r, x: item.x, y: item.y });
          r.doing = 'drives';
          r.toldBlocked = false;
          r.list.shift();
          acted.add(r);
        }
        continue;
      }
      if (r.arms === 0) r.arms = NUMBERS[item.what];
      r.arms -= 1;
      r.doing = item.what === 'lift' ? 'lifts' : 'puts';
      acted.add(r);
      if (r.arms > 0) continue;
      const key = `${r.x},${r.y}`, shelf = item.what === 'lift' ? this.#standing.get(key)! : r.shelf!;
      if (item.what === 'lift') this.#standing.delete(key);
      else this.#standing.set(key, shelf);
      r.shelf = item.what === 'lift' ? shelf : null;
      r.list.shift();
      this.record.events.push({ t, kind: item.what === 'lift' ? 'lifted' : 'put', robot: r.id, shelf, x: r.x, y: r.y });
    }
    for (const r of blockedNow) {
      const item = r.list[0]!;
      if (item.what === 'cell') this.#says(t, r, { kind: 'blocked', at: t, robot: r.id, x: item.x, y: item.y });
    }
    return acted;
  }

  /** The moves are done here, so that swaps can be seen. Robots that crash stop for good. */
  #crashes(t: number): void {
    const from = new Map(this.#entered.map(e => [e.robot, { x: e.robot.x, y: e.robot.y }]));
    for (const e of this.#entered) ({ x: e.robot.x, y: e.robot.y } = e);
    const crash = (how: 'one-cell' | 'swap' | 'shelf', robots: Robot[], x: number, y: number): void => {
      this.record.events.push({ t, kind: 'crash', how, robots: robots.map(r => r.id), x, y });
      for (const r of robots) this.#breaks(r, 'take-away');
    };
    const seen = new Set<string>();
    for (const { robot, x, y } of this.#entered) {
      const key = `${x},${y}`;
      if (robot.shelf !== null && this.#standing.has(key)) crash('shelf', [robot], x, y);
      const here = this.#robots.filter(r => !r.away && r.x === x && r.y === y);
      if (here.length > 1 && !seen.has(key)) crash('one-cell', here, x, y);
      seen.add(key);
      const was = from.get(robot)!;
      for (const other of this.#entered) {
        if (other.robot.index <= robot.index) continue;
        const otherWas = from.get(other.robot)!;
        if (other.x === was.x && other.y === was.y && otherWas.x === x && otherWas.y === y) crash('swap', [robot, other.robot], x, y);
      }
    }
  }

  // ---- 4. batteries and packing ----

  #batteries(t: number, acted: Set<Robot>): void {
    for (const r of this.#robots) {
      if (r.away) continue;
      if (acted.has(r)) {
        const arms = r.doing === 'lifts' || r.doing === 'puts';
        r.battery = Math.max(0, r.battery - (arms ? NUMBERS.arms : r.shelf !== null ? NUMBERS.loaded : NUMBERS.empty));
        if (r.battery === 0 && r.works) {
          this.#breaks(r, 'take-away');
          this.record.events.push({ t, kind: 'flat', robot: r.id, x: r.x, y: r.y });
        }
      } else if (r.works && r.doing === 'stands' && r.battery < NUMBERS.battery && letterAt(this.map, r.x, r.y) === 'C') {
        r.battery = Math.min(NUMBERS.battery, r.battery + NUMBERS.charge);
        r.doing = 'charges';
      }
    }
  }

  #packing(t: number, news: Report[]): void {
    for (const table of this.#tables) {
      const shelf = this.#standing.get(`${table.x},${table.y}`) ?? this.#robots.find(r => !r.away && r.x === table.x && r.y === table.y && r.shelf !== null)?.shelf ?? null;
      const pack = this.#packs.get(table.id);
      if (shelf === null) {
        this.#packs.delete(table.id);
        continue;
      }
      // the shelf has just come: the packer begins in the next step
      if (pack?.shelf !== shelf) {
        this.#packs.set(table.id, { shelf, order: null, left: 0 });
        continue;
      }
      if (pack.order === null) {
        const next = [...this.#open.values()].filter(o => o.shelf === shelf && o.table === table.id).sort((a, b) => a.due - b.due)[0];
        if (!next) continue;
        pack.order = next.id;
        pack.left = NUMBERS.pack;
      }
      pack.left -= 1;
      if (pack.left > 0) continue;
      const order = this.#open.get(pack.order)!;
      this.#open.delete(order.id);
      pack.order = null;
      this.record.events.push({ t, kind: 'packed', order: order.id, table: table.id, shelf, late: Math.max(0, t - order.due) });
      news.push({ kind: 'packed', at: t, order: order.id, table: table.id });
    }
  }

  // ---- 5. reports ----

  #says(t: number, r: Robot, report: Report): void {
    r.words += 1;
    const [one, two] = this.day.radio.late, d = dice(this.day.seed, 2, r.index, r.words);
    this.#late.push({ at: t + (d < two ? 2 : d < two + one ? 1 : 0), report });
  }

  #words(t: number, talked: Set<Robot>, acted: Set<Robot>): void {
    for (const r of this.#robots) {
      // a robot that broke down in this step says nothing any more
      if (r.away || !r.works) continue;
      if (!talked.has(r) && !acted.has(r) && t - r.lastWord < NUMBERS.word) continue;
      r.lastWord = t;
      this.#says(t, r, {
        kind: 'robot', at: t, robot: r.id, x: r.x, y: r.y, facing: r.facing, shelf: r.shelf,
        battery: r.battery, doing: r.doing, heard: r.heard, left: r.list.length,
      });
    }
  }

  #tracks(t: number): void {
    for (const r of this.#robots) {
      if (r.away) continue;
      const rows = this.record.tracks[r.id]!, last = rows[rows.length - 1]!;
      if (last[1] === r.x && last[2] === r.y && last[3] === r.facing && last[4] === r.battery && last[5] === r.doing && last[6] === r.shelf) continue;
      rows.push([t, r.x, r.y, r.facing, r.battery, r.doing, r.shelf]);
    }
  }

  #robotIn(x: number, y: number): boolean {
    return this.#robots.some(r => !r.away && r.x === x && r.y === y);
  }

  /** Every order is packed or given up, every shelf is back on a place, and nobody has anything on his list. */
  #nothingLeft(): boolean {
    if (this.#toCome.length > 0 || [...this.#open.keys()].some(id => !this.#given.has(id))) return false;
    if (this.#robots.some(r => !r.away && (r.shelf !== null || r.list.length > 0))) return false;
    return [...this.#standing.keys()].every(key => {
      const [x, y] = key.split(',').map(Number);
      return 'Ss'.includes(letterAt(this.map, x!, y!));
    });
  }
}

/** Runs a whole day with one steering. */
export const runDay = (map: FloorMap, day: Day, make: MakeSteering): DayRecord => {
  const floor = new Floor(map, day), steer = make(floor.start);
  let commands: readonly Command[] = [];
  while (!floor.over) {
    const reports = floor.step(commands);
    commands = steer(floor.now, reports);
  }
  return floor.record;
};
