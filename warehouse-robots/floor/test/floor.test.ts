import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { Floor, NUMBERS, chargersOf, placesOf, readMap, runDay, shelvesOf, tablesOf } from '../floor.ts';
import oneAtATime from '../one-at-a-time.ts';
import type { Cell, Command, Day, FloorEvent, Report, RobotStart } from '../types.ts';

const root = join(import.meta.dirname, '..');

/** A day on a small map drawn in the test. */
const floorOf = (rows: string, more: Partial<Day> = {}): Floor => {
  const map = readMap('test', rows);
  return new Floor(map, { id: 'test', title: '', map: 'test', steps: 300, seed: 1, radio: { lost: 0, late: [0, 0] }, robots: [], orders: [], blockages: [], breakdowns: [], ...more });
};
const robot = (id: string, x: number, y: number, facing: RobotStart['facing'] = 'E', battery = 500): RobotStart => ({ id, x, y, facing, battery });
const go = (id: string, n: number, ...cells: Cell[]): Command => ({ kind: 'go', robot: id, n, cells });
/** The first commands, then nothing for some steps. Returns all reports. */
const after = (floor: Floor, steps: number, ...commands: Command[]): Report[] => {
  const reports = floor.step(commands);
  for (let i = 1; i < steps; i++) reports.push(...floor.step());
  return reports;
};
const events = (floor: Floor, ...kinds: FloorEvent['kind'][]): FloorEvent[] => floor.record.events.filter(e => kinds.includes(e.kind));
const where = (floor: Floor, id: string): Cell => { const row = floor.record.tracks[id]!.at(-1)!; return [row[1], row[2]]; };
const battery = (floor: Floor, id: string): number => floor.record.tracks[id]!.at(-1)![4];
const refusals = (reports: Report[]): string[] => reports.flatMap(r => (r.kind === 'refused' ? [r.why] : []));

const HALL = `
#######
#.....#
#..S..#
#..s..#
#C...P#
#######`;
const later = { id: 'O9', at: 299, shelf: 'S1', table: 'P1', due: 300 };

test('a map: names go row by row, from the left', () => {
  const map = readMap('m', '; a note\n#####\n#S.S#\n#CSP#\n#####\n');
  assert.deepEqual(shelvesOf(map), [{ id: 'S1', x: 1, y: 1 }, { id: 'S2', x: 3, y: 1 }, { id: 'S3', x: 2, y: 2 }]);
  assert.deepEqual(tablesOf(map), [{ id: 'P1', x: 3, y: 2 }]);
  assert.deepEqual(chargersOf(map), [[1, 2]]);
  assert.equal(placesOf(map).length, 3);
  assert.throws(() => readMap('m', '###\n##'), /cells/);
  assert.throws(() => readMap('m', '#?#'), /unknown letter/);
});

test('a cell takes one step, a quarter turn takes one step, and each step costs battery', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later] });
  floor.step([go('A', 1, [2, 1], [3, 1], [3, 2])]);
  assert.deepEqual(where(floor, 'A'), [2, 1]);
  floor.step();
  floor.step(); // turns south
  assert.deepEqual(where(floor, 'A'), [3, 1]);
  floor.step();
  assert.deepEqual(where(floor, 'A'), [3, 2], 'without a shelf it drives under a shelf');
  assert.equal(battery(floor, 'A'), 500 - 4 * NUMBERS.empty);
});

test('lift and put take two steps, a loaded step costs double', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 3, 2, 'S')], orders: [later] });
  floor.step([{ kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [3, 3]), { kind: 'put', robot: 'A', n: 3 }]);
  assert.equal(events(floor, 'lifted').length, 0);
  floor.step();
  assert.equal(events(floor, 'lifted').length, 1);
  floor.step();
  assert.equal(battery(floor, 'A'), 500 - 2 * NUMBERS.arms - NUMBERS.loaded);
  floor.step();
  floor.step();
  assert.deepEqual(events(floor, 'put'), [{ t: 5, kind: 'put', robot: 'A', shelf: 'S1', x: 3, y: 3 }]);
});

test('every command is answered in the step in which it arrives, with the number that was heard', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later] });
  const [report] = floor.step([go('A', 1, [2, 1], [3, 1])]).filter(r => r.kind === 'robot');
  assert.equal(report!.at, 1);
  assert.ok(report!.kind === 'robot' && report!.heard === 1 && report!.left === 1 && report!.doing === 'drives');
});

test('a robot refuses what it cannot do, and its list stays as it was', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later] });
  assert.deepEqual(refusals(floor.step([go('A', 2, [2, 1])])), ['gap']);
  assert.deepEqual(refusals(floor.step([go('A', 1, [3, 1])])), ['not-next']);
  assert.deepEqual(refusals(floor.step([go('A', 1, [1, 0])])), ['wall']);
  assert.deepEqual(refusals(floor.step([go('A', 1, [2, 1], [4, 1])])), ['not-next']);
  assert.deepEqual(refusals(floor.step([{ kind: 'put', robot: 'A', n: 1 }])), ['no-shelf']);
  assert.deepEqual(where(floor, 'A'), [1, 1]);
  assert.deepEqual(refusals(floor.step([go('A', 1, [2, 1]), go('A', 1, [3, 1])])), ['old']);
  assert.deepEqual(where(floor, 'A'), [2, 1]);
  // to and fro, until the list would be longer than twelve
  const cells: Cell[] = [[3, 1], [2, 1], [3, 1], [2, 1], [3, 1], [2, 1], [3, 1], [2, 1]];
  assert.deepEqual(refusals(floor.step([go('A', 2, ...cells), go('A', 3, ...cells)])), ['full']);
  assert.throws(() => floor.step([go('A', 3, ...cells, [3, 1])]), /1 to 8 cells/);
  assert.throws(() => floor.step([go('B', 1, [1, 1])]), /unknown robot/);
});

test('a lift where no shelf stands is skipped, and so is the put after it', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 3, 1, 'S')], orders: [later] });
  const reports = after(floor, 8, { kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [3, 2], [3, 3]), { kind: 'put', robot: 'A', n: 3 });
  assert.deepEqual(refusals(reports), ['no-shelf', 'no-shelf']);
  assert.deepEqual(where(floor, 'A'), [3, 3]);
  assert.equal(events(floor, 'put').length, 0);
});

test('a shelf can only be put down on a shelf place', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 3, 2, 'N')], orders: [later] });
  assert.deepEqual(refusals(floor.step([{ kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [3, 1]), { kind: 'put', robot: 'A', n: 3 }])), ['no-place']);
});

test('stop is obeyed even when a number is missing, and empties the list', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later] });
  floor.step([go('A', 1, [2, 1], [3, 1], [4, 1])]);
  floor.step([{ kind: 'stop', robot: 'A', n: 5 }]);
  after(floor, 4);
  assert.deepEqual(where(floor, 'A'), [2, 1]);
  assert.deepEqual(refusals(floor.step([go('A', 5, [3, 1])])), ['old']);
  assert.deepEqual(refusals(floor.step([go('A', 6, [3, 1])])), []);
});

test('two robots in one cell crash, and both stop for good', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1), robot('B', 3, 1, 'W')], orders: [later] });
  after(floor, 3, go('A', 1, [2, 1], [1, 1]), go('B', 1, [2, 1]));
  assert.deepEqual(events(floor, 'crash'), [{ t: 1, kind: 'crash', how: 'one-cell', robots: ['A', 'B'], x: 2, y: 1 }]);
  assert.deepEqual([where(floor, 'A'), where(floor, 'B')], [[2, 1], [2, 1]]);
});

test('two robots that change places crash', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1), robot('B', 2, 1, 'W')], orders: [later] });
  after(floor, 2, go('A', 1, [2, 1]), go('B', 1, [1, 1]));
  assert.deepEqual(events(floor, 'crash').map(e => e.kind === 'crash' && e.how), ['swap']);
});

test('one robot may drive into a cell in the same step in which another one leaves it', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1), robot('B', 2, 1)], orders: [later] });
  after(floor, 3, go('A', 1, [2, 1], [3, 1]), go('B', 1, [3, 1], [4, 1]));
  assert.deepEqual(events(floor, 'crash'), []);
  assert.deepEqual([where(floor, 'A'), where(floor, 'B')], [[3, 1], [4, 1]]);
});

test('a robot with a shelf crashes into a shelf that stands', () => {
  const floor = floorOf('#####\n#SS.#\n#####', { robots: [robot('A', 1, 1)] });
  after(floor, 3, { kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [2, 1]));
  assert.deepEqual(events(floor, 'crash').map(e => e.kind === 'crash' && e.how), ['shelf']);
});

test('a robot stops before a blocked cell, says so once, and goes on by itself when the cell is free', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later], blockages: [{ what: 'box', why: 'a box', cells: [[3, 1]], begins: { step: 1 }, lasts: 20 }] });
  const reports = after(floor, 15, go('A', 1, [2, 1], [3, 1]));
  assert.deepEqual(where(floor, 'A'), [2, 1]);
  assert.deepEqual(reports.filter(r => r.kind === 'blocked'), [{ kind: 'blocked', at: 2, robot: 'A', x: 3, y: 1 }]);
  after(floor, 10);
  assert.deepEqual(where(floor, 'A'), [3, 1]);
});

test('nobody hears of a blocked cell unless a person says so', () => {
  const quiet = { what: 'box', why: 'a box', cells: [[4, 1]], begins: { step: 3 }, lasts: 10 } as const;
  const kinds = (told: object): string[] => after(floorOf(HALL, { orders: [later], robots: [robot('A', 1, 1)], blockages: [{ ...quiet, ...told }] }), 20).map(r => r.kind).filter(k => k === 'closed' || k === 'free');
  assert.deepEqual(kinds({}), []);
  assert.deepEqual(kinds({ told: 2 }), ['closed']);
  assert.deepEqual(kinds({ told: 2, toldFree: true }), ['closed', 'free']);
});

test('a cell with a robot in it closes when the robot has left', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later], blockages: [{ what: 'closed', why: 'sweeping', cells: [[1, 1], [1, 2]], begins: { step: 1 } }] });
  floor.step();
  assert.deepEqual(events(floor, 'cell-blocked').map(e => e.kind === 'cell-blocked' && e.y), [2]);
  after(floor, 2, go('A', 1, [2, 1]));
  assert.deepEqual(events(floor, 'cell-blocked').map(e => e.kind === 'cell-blocked' && e.y), [2, 1]);
});

test('a person takes a box away, but not what is closed on purpose', () => {
  const at = (what: 'box' | 'closed'): Report[] => after(floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later], blockages: [{ what, why: '', cells: [[4, 1]], begins: { step: 1 } }] }), 70, { kind: 'call', cell: [4, 1] }, { kind: 'call', cell: [1, 3] });
  const found = (reports: Report[]): unknown[] => reports.flatMap(r => (r.kind === 'visit-cell' ? [[r.at, r.x, r.found]] : []));
  assert.deepEqual(found(at('box')), [[61, 4, 'cleared'], [61, 1, 'nothing']]);
  assert.deepEqual(found(at('closed')), [[61, 4, 'stays'], [61, 1, 'nothing']]);
});

test('a broken robot is silent and deaf until somebody is called', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later], breakdowns: [{ robot: 'A', begins: { step: 3 }, help: 'restart' }] });
  assert.equal(after(floor, 2, go('A', 1, [2, 1], [3, 1], [4, 1])).filter(r => r.kind === 'robot').length, 2);
  assert.deepEqual(after(floor, 40, go('A', 2, [5, 1])), []);
  assert.deepEqual(where(floor, 'A'), [3, 1]);
  const reports = after(floor, 61, { kind: 'call', robot: 'A' });
  assert.deepEqual(reports.map(r => r.kind), ['visit', 'robot']);
  // it has forgotten its list and counts from 1 again
  after(floor, 1, go('A', 1, [4, 1]));
  assert.deepEqual(where(floor, 'A'), [4, 1]);
});

test('a robot that is taken away leaves its shelf where it was, and another robot can lift it there', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 3, 2, 'N'), robot('B', 1, 1)], orders: [later], breakdowns: [{ begins: { step: 1, entered: [3, 1], carrying: true }, help: 'take-away' }] });
  after(floor, 4, { kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [3, 1], [4, 1]));
  assert.deepEqual(events(floor, 'broke'), [{ t: 4, kind: 'broke', robot: 'A', x: 3, y: 1 }]);
  const visit = after(floor, 61, { kind: 'call', robot: 'A' }).find(r => r.kind === 'visit');
  assert.deepEqual(visit, { kind: 'visit', at: 65, robot: 'A', found: 'taken-away', x: 3, y: 1, shelf: 'S1' });
  after(floor, 4, go('B', 1, [2, 1], [3, 1]), { kind: 'lift', robot: 'B', n: 2 });
  assert.deepEqual(events(floor, 'crash'), []);
  assert.deepEqual(events(floor, 'lifted').map(e => e.kind === 'lifted' && [e.robot, e.x, e.y]), [['A', 3, 2], ['B', 3, 1]]);
});

test('a call for a robot that works is in vain', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [later] });
  assert.ok(after(floor, 61, { kind: 'call', robot: 'A' }).some(r => r.kind === 'visit' && r.found === 'nothing'));
  assert.equal(events(floor, 'visit-in-vain').length, 1);
});

test('a robot charges while it stands on a charger, also with a shelf, and an empty battery stops it for good', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 4, 'E', 100), robot('B', 1, 1, 'E', 3)], orders: [later] });
  after(floor, 10, go('B', 1, [2, 1], [3, 1], [4, 1], [5, 1]));
  assert.equal(battery(floor, 'A'), 100 + 10 * NUMBERS.charge);
  assert.deepEqual(events(floor, 'flat'), [{ t: 3, kind: 'flat', robot: 'B', x: 4, y: 1 }]);
  assert.deepEqual(where(floor, 'B'), [4, 1]);
});

test('packing takes eight steps for each order and begins again when the shelf leaves', () => {
  const orders = [{ id: 'O1', at: 1, shelf: 'S1', table: 'P1', due: 20 }, { id: 'O2', at: 1, shelf: 'S1', table: 'P1', due: 15 }];
  const floor = floorOf('######\n#S.P.#\n######', { robots: [robot('A', 1, 1)], orders });
  after(floor, 4, { kind: 'lift', robot: 'A', n: 1 }, go('A', 2, [2, 1], [3, 1])); // at the table in step 4
  after(floor, 5);
  after(floor, 3, go('A', 3, [4, 1])); // away in step 10, before the end
  assert.deepEqual(events(floor, 'packed'), []);
  after(floor, 30, go('A', 4, [3, 1]));
  const packed = events(floor, 'packed').map(e => e.kind === 'packed' && [e.order, e.t, e.late]);
  assert.deepEqual(packed, [['O2', 23, 8], ['O1', 31, 11]], 'the one that is due first is packed first');
});

test('the day ends early when nothing is left to do', () => {
  const floor = floorOf(HALL, { robots: [robot('A', 1, 1)], orders: [{ id: 'O1', at: 1, shelf: 'S1', table: 'P1', due: 20 }] });
  floor.step();
  assert.equal(floor.over, false);
  floor.step([{ kind: 'cannot', order: 'O1', why: 'no way' }]);
  assert.equal(floor.over, true);
  assert.equal(floor.record.end, 2);
});

const dayFiles = readdirSync(join(root, 'days')).filter(f => f.endsWith('.json'));
const load = (file: string): [ReturnType<typeof readMap>, Day] => {
  const day = JSON.parse(readFileSync(join(root, 'days', file), 'utf8')) as Day;
  return [readMap(day.map, readFileSync(join(root, 'maps', `${day.map}.txt`), 'utf8')), day];
};

test('the same day with the same steering always gives the same record', () => {
  const [map, day] = load('day-4.json');
  assert.equal(JSON.stringify(runDay(map, day, oneAtATime)), JSON.stringify(runDay(map, day, oneAtATime)));
});

for (const file of dayFiles) test(`${file}: words are at most two steps late, silence is never longer than twelve, and no more than two commands in a row get lost`, () => {
  const [map, day] = load(file), record = runDay(map, day, oneAtATime);
  assert.deepEqual(record.events.filter(e => e.kind === 'crash' || e.kind === 'flat'), [], 'one-at-a-time.ts breaks no absolute rule');
  const broke = new Map(record.events.flatMap(e => (e.kind === 'broke' ? [[e.robot, e.t] as const] : [])));
  for (const r of day.robots) {
    let last = 0;
    for (const [t, report] of record.reports) {
      if (report.kind !== 'robot' || report.robot !== r.id || t > (broke.get(r.id) ?? Infinity)) continue;
      assert.ok(t - report.at >= 0 && t - report.at <= 2);
      assert.ok(t - last <= NUMBERS.word + 2, `${r.id} was silent from ${last} to ${t}`);
      last = t;
    }
  }
  const row = new Map<string, number>();
  for (const e of record.events) {
    if (e.kind !== 'said' || !('n' in e.command) || broke.has(e.command.robot)) continue;
    row.set(e.command.robot, e.lost ? (row.get(e.command.robot) ?? 0) + 1 : 0);
    assert.ok(row.get(e.command.robot)! <= 2);
  }
});

test('the simulation needs nothing but the language', () => {
  const imports = readFileSync(join(root, 'floor.ts'), 'utf8').split('\n').filter(line => /^import|import\(|require\(/.test(line));
  assert.ok(imports.length > 0 && imports.every(line => line.startsWith('import type')));
});
