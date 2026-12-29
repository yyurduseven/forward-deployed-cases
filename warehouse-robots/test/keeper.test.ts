// The doorkeeper alone, against a clever part that is replaced by dice. And our referee against steerings that are bad on purpose.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Cell, Command, Day, DayRecord, MakeSteering, Report } from '../floor/types.ts';
import { judge } from '../src/judge.ts';
import { ENOUGH, Keeper, NEAR } from '../src/keeper.ts';
import { Sight, atTheEnd, cellOf } from '../src/sight.ts';
import { FAR, Ways } from '../src/ways.ts';
import { dice, made, mapOf, run } from './made.ts';

/** Asks for nonsense all day long: any cell next to anywhere, lifts and puts everywhere, stops for no reason. Counts what it was given. */
const madness = (seed: number, given: { cells: number; no: Record<string, number> }): MakeSteering => start => {
  const d = dice(seed), sight = new Sight(start), ways = new Ways(start.map), chargers = Array.from({ length: ways.size }, (_, c) => c).filter(c => start.map.rows[Math.floor(c / start.map.width)]![c % start.map.width] === 'C'), keeper = new Keeper(start.map, sight, (c, f, l) => ways.table(chargers, l, true)[c * 4 + f]!), called = new Set<string>(), heading = new Map<string, number>();
  return (now, reports) => {
    sight.hear(now, reports); for (const r of reports) if (r.kind === 'visit') called.delete(r.robot); keeper.begin();
    for (const t of sight.turtles) {
      if (t.state === 'dead' && !called.has(t.id)) { called.add(t.id); keeper.call({ robot: t.id }); } if (d.yes(1)) keeper.stop(t); if (d.yes(4) || !heading.has(t.id)) heading.set(t.id, d.int(0, 3));
      for (let n = d.int(0, 6); n > 0; n--) {
        const end = atTheEnd(t, start.map.width), w = start.map.width, step = [-w, 1, w, -1][d.yes(80) ? heading.get(t.id)! : d.int(0, 3)]!, no = keeper.ask(t, d.yes(10) ? { what: d.pick(['lift', 'put'] as const) } : { what: 'cell', cell: end.cell + (d.yes(1) ? d.int(-60, 60) : step) });
        if (no) { given.no[no.why] = (given.no[no.why] ?? 0) + 1; heading.set(t.id, d.int(0, 3)); } else given.cells++;
      }
    }
    return keeper.end();
  };
};
test('nonsense all day long, with a bad radio, boxes and dead ones: nobody crashes, and nobody runs flat', () => {
  const given = { cells: 0, no: {} as Record<string, number> }; for (let seed = 1; seed <= 150; seed++) { const v = judge(run(made(seed, { trouble: seed % 4 }), madness(seed, given))); assert.deepEqual(v.broken, [], `day ${seed}`); }
  assert.ok(given.cells > 50_000, `only ${given.cells} cells`); for (const why of ['taken', 'shelf', 'closed', 'battery', 'wall', 'full', 'stopping', 'dead', 'nonsense']) assert.ok((given.no[why] ?? 0) > 20, `it has said no because of "${why}" ${given.no[why] ?? 0} times`);
});

/** Everybody drives to the first shelf of an order and on to a table, straight, without looking. */
const blind = (much: boolean): MakeSteering => start => {
  const w = start.map.width, ways = new Ways(start.map), state = new Map(start.robots.map(r => [r.id, { cell: r.y * w + r.x, n: 1, left: 0, shelf: null as string | null }])), goals = new Map<string, number>(), shelf = new Map(start.shelves.map(s => [s.id, s.y * w + s.x])), open: string[] = [];
  return (_, reports: readonly Report[]) => {
    const out: Command[] = []; for (const r of reports) { if (r.kind === 'order') open.push(r.order.shelf); if (r.kind === 'robot') Object.assign(state.get(r.robot)!, { cell: r.y * w + r.x, n: r.heard + 1, left: r.left, shelf: r.shelf }); }
    for (const [id, s] of state) {
      if (s.left > 0) continue; const goal = goals.get(id); if (goal === undefined || goal === s.cell) { if (goal === s.cell && s.shelf === null && [...shelf.values()].includes(goal)) { out.push({ kind: 'lift', robot: id, n: s.n }); } const next = s.shelf || !much ? start.tables[s.n % start.tables.length]! : null; goals.set(id, next ? next.y * w + next.x : shelf.get(open.shift() ?? start.shelves[s.n % start.shelves.length]!.id)!); continue; }
      const far = ways.table([goal], false, true), best = [-w, 1, w, -1].map(d => s.cell + d).filter(c => ways.kind[c]).sort((a, b) => Math.min(...[0, 1, 2, 3].map(f => far[a * 4 + f]!)) - Math.min(...[0, 1, 2, 3].map(f => far[b * 4 + f]!)))[0]; if (best !== undefined) out.push({ kind: 'go', robot: id, n: s.n, cells: [cellOf(best, w) as unknown as Cell] });
    } return out;
  };
};
const floorSays = (r: DayRecord): string[] => r.events.flatMap(e => (e.kind === 'crash' ? [`${e.t} ${e.how}`] : e.kind === 'flat' ? [`${e.t} flat`] : []));
test('our referee and the floor find the same bad days, and the first thing in each of them in the same step', () => {
  let bad = 0; const how = new Set<string>(); for (let seed = 1; seed <= 120; seed++) { const r = run(made(seed, { trouble: 0 }), blind(seed % 2 === 0)), theirs = floorSays(r), ours = judge(r).broken; assert.equal(ours.length > 0, theirs.length > 0, `day ${seed}: ${ours[0]} and ${theirs[0]}`); if (theirs.length) { bad++; how.add(theirs[0]!.split(' ')[1]!); assert.equal(ours[0]!.match(/^step (\d+)/)![1], theirs[0]!.split(' ')[0], `day ${seed}`); } }
  assert.ok(bad > 60, `only ${bad} bad days`); assert.deepEqual([...how].sort(), ['one-cell', 'shelf']);
});
test('two that change places, and one that runs flat: the referee sees both, and each of them once', () => {
  const go = (robot: string, ...cells: Cell[]): Command => ({ kind: 'go', robot, n: 1, cells }), r = run(small([{ id: 'R1', x: 5, y: 5, facing: 'E', battery: 500 }, { id: 'R2', x: 6, y: 5, facing: 'W', battery: 500 }, { id: 'R3', x: 1, y: 9, facing: 'E', battery: 3 }]), () => now => (now === 1 ? [go('R1', [6, 5]), go('R2', [5, 5]), go('R3', [2, 9], [3, 9], [4, 9], [5, 9])] : []));
  assert.deepEqual(judge(r).broken, ['step 2: R1 and R2 change places', 'step 4: R3 has run flat']); assert.deepEqual(floorSays(r), ['2 swap', '4 flat']);
});
test('a record that cannot be: the referee sees a robot in a wall, and one that has jumped', () => {
  const r = run(small([{ id: 'R1', x: 2, y: 5, facing: 'W', battery: 500 }]), () => () => []), track = r.tracks['R1']!, last = track.at(-1)!, moved = (x: number): DayRecord => ({ ...r, tracks: { R1: [...track, [last[0] + 1, x, 5, ...last.slice(3)] as unknown as typeof last] }, end: last[0] + 2 }); assert.deepEqual(judge(moved(1)).broken, []); const t = last[0] + 1;
  assert.deepEqual(judge(moved(4)).broken, [`step ${t}: R1 has jumped`]); assert.deepEqual(judge(moved(0)).broken, [`step ${t}: R1 has jumped`, `step ${t}: R1 is in a wall`, `step ${t + 1}: R1 is in a wall`]);
});
test('a day by hand: what the referee counts', () => {
  const day: Day = { id: 'hand', title: '', map: 'potting-shed', steps: 300, seed: 1, radio: { lost: 0, late: [0, 0] }, robots: [{ id: 'R1', x: 4, y: 4, facing: 'S', battery: 500 }], orders: [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 60 }, { id: 'O2', shelf: 'S2', table: 'P1', at: 1, due: 200 }, { id: 'O3', shelf: 'S3', table: 'P1', at: 60, due: 150 }, { id: 'O4', shelf: 'S4', table: 'P1', at: 1, due: 290 }], blockages: [], breakdowns: [] };
  const said: Record<number, Command[]> = { 1: [{ kind: 'go', robot: 'R1', n: 1, cells: [[4, 3]] }, { kind: 'lift', robot: 'R1', n: 2 }], 20: [{ kind: 'go', robot: 'R1', n: 3, cells: [[4, 4]] }, { kind: 'go', robot: 'R1', n: 4, cells: [[4, 5]] }], 40: [{ kind: 'cannot', order: 'O1', why: '' }, { kind: 'call', robot: 'R1' }], 100: [{ kind: 'cannot', order: 'O4', why: '' }], 199: [{ kind: 'cannot', order: 'O2', why: '' }] };
  const r = run(day, () => now => said[now] ?? []), v = judge(r); assert.equal(r.events.filter(e => e.kind === 'lifted').map(e => (e as { shelf: string }).shelf).join(), 'S4'); const packed = r.events.filter(e => e.kind === 'packed') as { order: string }[]; assert.deepEqual(packed.map(p => p.order), ['O4']);
  assert.deepEqual({ ...v, longest: null }, { broken: [], orders: 4, inTime: 1, late: 0, lateSteps: 0, said: 1, saidTooLate: 1, never: ['O3'], saidForNothing: 1, notice: [0], tooShort: 2, standing: 1, longest: null, shelvesOut: 1, calls: 1, inVain: 1, empty: 1, loaded: 2 });
});

// ---- the challenger's first objection, and the five questions one by one

const small = (robots: Day['robots'], more: Partial<Day> = {}): Day => ({ id: 'small', title: '', map: 'seed-room', steps: 200, seed: 3, radio: { lost: 0, late: [0, 0] }, robots, orders: [{ id: 'O1', shelf: 'S1', table: 'P1', at: 190, due: 199 }], blockages: [], breakdowns: [], ...more });
const at = (x: number, y: number): number => y * 16 + x;
/** Runs a day with a keeper and lets a test talk to it. */
const talk = (day: Day, act: (now: number, k: Keeper, s: Sight) => void): DayRecord => run(day, start => { const s = new Sight(start), ways = new Ways(start.map), k = new Keeper(start.map, s, (c, f, l) => ways.table([at(1, 1), at(3, 1), at(10, 1), at(13, 1)], l, true)[c * 4 + f]!); return (now, reports) => { s.hear(now, reports); k.begin(); act(now, k, s); return k.end(); }; });
test('a cell that is twice on a list belongs to the robot until it has passed it for the second time', () => {
  const seen: (string | null)[] = []; const r = talk(small([{ id: 'R1', x: 2, y: 5, facing: 'E', battery: 500 }, { id: 'R2', x: 12, y: 5, facing: 'W', battery: 500 }]), (now, k, s) => {
    const [a, b] = s.turtles as [typeof s.turtles[0], typeof s.turtles[0]]; if (now === 1) { for (const c of [at(3, 5), at(4, 5), at(4, 4)]) assert.equal(k.ask(a, { what: 'cell', cell: c }), null); assert.equal(k.ask(a, { what: 'lift' }), null); for (const c of [at(4, 5), at(3, 5)]) assert.equal(k.ask(a, { what: 'cell', cell: c }), null); }
    const end = atTheEnd(b, 16); if (b.list.length < 3) k.ask(b, { what: 'cell', cell: end.cell - 1 }); seen.push(k.owner(at(4, 5))?.id ?? null);
  });
  assert.deepEqual(judge(r).broken, []); assert.deepEqual([...new Set(seen.slice(0, 14))].slice(0, 2), ['R1', 'R2'], 'first the one, and only when it is through for the second time the other');
});
test('the five questions, and a no says who or what', () => {
  const said: unknown[] = []; talk(small([{ id: 'R1', x: 2, y: 5, facing: 'E', battery: 500 }, { id: 'R2', x: 3, y: 5, facing: 'E', battery: 500 }, { id: 'R3', x: 3, y: 3, facing: 'E', battery: 500 }, { id: 'R4', x: 14, y: 8, facing: 'N', battery: 20 }], { blockages: [{ what: 'closed', why: 'sweeping', cells: [[1, 5]], begins: { step: 1 }, told: 0 }] }), (now, k, s) => {
    const [a, , c, d] = s.turtles; if (now === 3) said.push(k.ask(a!, { what: 'cell', cell: at(3, 5) }), k.ask(a!, { what: 'cell', cell: at(1, 5) }), k.ask(a!, { what: 'cell', cell: at(9, 9) }), k.ask(a!, { what: 'put' }), k.ask(c!, { what: 'lift' }), k.ask(c!, { what: 'cell', cell: at(4, 3) }), k.ask(d!, { what: 'cell', cell: at(15, 8) }), k.ask(d!, { what: 'cell', cell: at(14, 9) }), k.ask(d!, { what: 'cell', cell: at(14, 7) }));
  });
  assert.deepEqual(said, [{ why: 'taken', who: 'R2' }, { why: 'closed' }, { why: 'nonsense' }, { why: 'nonsense' }, null, { why: 'shelf' }, { why: 'wall' }, { why: 'battery' }, null], 'with 20 units it may only come nearer to a charger');
  assert.ok(ENOUGH(10, true) > ENOUGH(10, false) && ENOUGH(10, false) > 13);
});
test('with a shelf on the back a cell costs twice as much, and the place from which it is lifted is no wall for it any more', () => {
  const said: unknown[] = []; for (const battery of [500, 60]) talk(small([{ id: 'R1', x: 3, y: 3, facing: 'N', battery }]), (now, k, s) => { const t = s.turtles[0]!; if (now === 1) said.push(k.ask(t, { what: 'lift' }), k.ask(t, { what: 'cell', cell: at(3, 2) }), k.ask(t, { what: 'cell', cell: at(3, 3) }), k.ask(t, { what: 'put' })); });
  assert.deepEqual(said.slice(0, 4), [null, null, null, null], 'out and in again, before anybody has heard of the lift'); const costs = (loaded: boolean): number => { let n = 0; talk(small([{ id: 'R1', x: 3, y: 3, facing: 'N', battery: 500 }]), (now, k, s) => { const t = s.turtles[0]!; if (now === 1) { if (loaded) k.ask(t, { what: 'lift' }); k.ask(t, { what: 'cell', cell: at(3, 2) }); n = 500 - atTheEnd(t, 16).battery; } }); return n; }; assert.deepEqual([costs(false), costs(true)], [1, 4]);
  // two cells away from every charger, with a shelf. The lift costs two units and each cell two: with exactly so much it may go there, and with one unit less it may not
  const w = new Ways(mapOf('seed-room')), home = w.table([at(1, 1), at(3, 1), at(10, 1), at(13, 1)], true)[at(4, 9) * 4 + 2]!, least = 6 + ENOUGH(home, true), last = (battery: number): string | null => { let no: string | null = 'never asked'; talk(small([{ id: 'R1', x: 4, y: 7, facing: 'S', battery }]), (now, k, s) => { const t = s.turtles[0]!; if (now === 1) { assert.equal(k.ask(t, { what: 'lift' }), null); assert.equal(k.ask(t, { what: 'cell', cell: at(4, 8) }), null); no = k.ask(t, { what: 'cell', cell: at(4, 9) })?.why ?? null; } }); return no; };
  assert.deepEqual([last(least), last(least - 1)], [null, 'battery']);
});
test('a stop that is lost twice: the cells come back when it was heard, and not when it was said', () => {
  let free = 0, heard = 0; const r = talk(small([{ id: 'R1', x: 2, y: 5, facing: 'E', battery: 500 }], { radio: { lost: 100, late: [0, 0] } }), (now, k, s) => { const t = s.turtles[0]!; if (now === 1) for (let x = 3; x < 9; x++) k.ask(t, { what: 'cell', cell: at(x, 5) }); if (now === 5) k.stop(t); if (now > 5 && !heard && t.stopping === null) heard = now; if (now > 5 && !free && k.owner(at(8, 5)) === null) free = now; });
  assert.equal(free, heard); assert.ok(heard >= 8, `heard in step ${heard}`); assert.deepEqual(judge(r).broken, []);
});
test('"I have pushed R1": it stops, everybody within three cells stops, and nobody gets a cell there until it is back', () => {
  const log: string[] = []; const r = talk(small([{ id: 'R1', x: 6, y: 5, facing: 'E', battery: 500 }, { id: 'R2', x: 4, y: 8, facing: 'E', battery: 500 }, { id: 'R3', x: 13, y: 9, facing: 'W', battery: 500 }]), (now, k, s) => {
    const [a, b, c] = s.turtles; if (now === 1) { for (let x = 7; x < 13; x++) k.ask(a!, { what: 'cell', cell: at(x, 5) }); for (let x = 5; x < 13; x++) k.ask(b!, { what: 'cell', cell: at(x, 8) }); } if (now === 2) k.push('R1');
    if (now === 12) log.push(`${a!.list.length} ${b!.list.length}`, JSON.stringify(k.ask(b!, { what: 'cell', cell: at(cellOf(b!.cell, 16)[0] + 1, 8) })), JSON.stringify(k.ask(a!, { what: 'cell', cell: a!.cell + 16 })), String(k.ask(c!, { what: 'cell', cell: at(12, 9) }))); if (now === 13) k.back('R1'); if (now === 14) log.push(String(k.ask(a!, { what: 'cell', cell: a!.cell + 1 })));
  });
  assert.deepEqual(log, ['0 0', '{"why":"pushed","who":"R1"}', '{"why":"pushed","who":"R1"}', 'null', 'null']); assert.equal(NEAR, 3); for (const id of ['R1', 'R2']) assert.ok(r.tracks[id]!.every(row => row[0] < 4 || row[0] > 13 || row[5] !== 'drives'), `${id} does not move from the step after the button until the robot is back`);
});
test('the tables: with a shelf nobody passes a shelf place, and nobody drives into a closed cell, but everybody gets out of one', () => {
  const w = new Ways(mapOf('seed-room')), up = at(4, 2) * 4 + 2, down = at(4, 5); assert.ok(w.table([down], true)[up]! > w.table([down], false)[up]!, 'under the shelves it is shorter'); assert.equal(w.table([down], false)[up], 3); w.close([down]); assert.equal(w.table([down], false)[at(4, 2) * 4 + 2], FAR); assert.equal(w.table([at(4, 2)], false)[down * 4], 3, 'out of it'); assert.equal(w.table([down], false, true)[up], 3); w.close([], [at(5, 9)]); assert.equal(w.table([at(4, 10)], true)[at(5, 9) * 4 + 3], 3, 'whoever stands under a lone shelf gets out'); assert.ok(w.table([at(4, 9)], true)[at(6, 9) * 4 + 3]! > 2, 'and with a shelf nobody passes it'); assert.equal(w.table([at(4, 9)], false)[at(6, 9) * 4 + 3], 2);
});
