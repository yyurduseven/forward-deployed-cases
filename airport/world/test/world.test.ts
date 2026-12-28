// Does the world do what rules.md and README.md say?   node --test "world/test/*.test.ts"
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { CROSSING, LANDING, RUNWAYS, SAME_RUNWAY, SIZES, STRIP, TURN_AROUND, WIND_LIMIT, bestCase, distance, gap, soundAlike, windAllows, windOn } from '../airport.ts';
import type { Hold, Runway, Size, Use } from '../airport.ts';
import firstCome from '../first-come.ts';
import type { Command, Day, Flight, Log, LogEvent, Report, Tower } from '../types.ts';
import { run } from '../world.ts';

const root = join(import.meta.dirname, '..');
const dayFile = (n: number): Day => JSON.parse(readFileSync(join(root, 'days', `day-${n}.json`), 'utf8')) as Day;
const day = (flights: Partial<Flight>[], more: Partial<Day> = {}): Day => ({
  id: 'test', title: 'test', startsAt: '08:00', seed: 1, wind: [{ at: 0, from: 270, knots: 8 }], closures: [],
  radio: { lost: 0, wrongRunway: 0, wrongPlane: 0 }, line: { late: 0, twice: 0 },
  flights: flights.map((f, i) => ({ id: `Pebble ${111 + 111 * i}`, size: 'medium', kind: 'arrival', at: 10, ...(f.kind === 'departure' ? {} : { hold: 'BIRCH', fuel: 60 }), ...f })), ...more,
});
type Heard = Report & { heardAt: number };
/** A tower that says what it is told to say: at a second, or as an answer to a report. */
const play = (d: Day, plan: { at?: Record<number, Command[]>; on?: (r: Report, now: number) => Command[] }): { log: Log; heard: Heard[] } => {
  const heard: Heard[] = []; let fresh: Report[] = [], now = 0;
  const tower: Tower = {
    hear(r) { fresh.push(r); },
    tick(t) { now = t; const out = [...(plan.at?.[t] ?? [])]; for (const r of fresh) { heard.push({ ...r, heardAt: now }); out.push(...(plan.on?.(r, now) ?? [])); } fresh = []; return out; },
  };
  return { log: run(d, tower), heard };
};
type Of<K, E = LogEvent> = E extends { kind: infer X } ? K extends X ? E : never : never;
const all = <K extends LogEvent['kind']>(log: Log, kind: K): Of<K>[] => log.events.filter(e => e.kind === kind) as unknown as Of<K>[];
const find = <K extends LogEvent['kind']>(log: Log, kind: K, flight = 'Pebble 111'): Of<K> | undefined => all(log, kind).find(e => 'flight' in e && e.flight === flight);
/** Come to this runway, and land. */
const bring = (runway: Runway, land = true) => (r: Report): Command[] =>
  r.kind === 'arrival' ? [{ kind: 'approach', flight: r.flight, runway }] : r.kind === 'on-final' && land ? [{ kind: 'land', flight: r.flight, runway }]
    : r.kind === 'departure' ? [{ kind: 'line', flight: r.flight, runway }] : r.kind === 'at-line' || r.kind === 'ready' ? [{ kind: 'take-off', flight: r.flight, runway }] : [];

test('the tables in rules.md are the numbers the world uses', () => {
  const text = readFileSync(join(root, 'rules.md'), 'utf8');
  const table = (title: string): number[][] => {
    const lines = text.slice(text.indexOf(`*${title}*`)).split('\n').filter(l => l.startsWith('|')).slice(2, 5);
    return lines.map(l => l.split('|').slice(2, 5).map(Number));
  };
  const same = (title: string, t: Readonly<Record<Size, Readonly<Record<Size, number>>>>) => assert.deepEqual(table(title), SIZES.map(a => SIZES.map(b => t[a][b])), title);
  same('Landing behind a landing', SAME_RUNWAY.landing.landing); same('Take-off behind a landing', SAME_RUNWAY.landing['take-off']);
  same('Take-off behind a take-off', SAME_RUNWAY['take-off']['take-off']); same('Landing behind a take-off', SAME_RUNWAY['take-off'].landing); same('Crossing', CROSSING);
  assert.match(text, new RegExp(`the gap is \\*\\*${TURN_AROUND}\\*\\*`));
  for (const [what, key] of [['Most wind from behind', 'tail'], ['Most wind from the side', 'cross']] as const) assert.ok(text.includes(`| ${what} | ${SIZES.map(s => WIND_LIMIT[s][key]).join(' | ')} |`), what);
  for (const hold of ['ALDER', 'BIRCH', 'CEDAR'] as Hold[]) assert.ok(text.includes(`| ${hold} | ${SIZES.map(s => bestCase(s, hold)).join(' | ')} |`), hold);
});

test('wind from behind and from the side, and the limits by size', () => {
  const w = { from: 270, knots: 10 };
  assert.ok(Math.abs(windOn('27', w).tail + 10) < 1e-9 && Math.abs(windOn('09', w).tail - 10) < 1e-9 && Math.abs(windOn('33', w).cross - 10 * Math.sin(Math.PI / 3)) < 1e-9);
  assert.deepEqual([windAllows('light', '09', w), windAllows('medium', '09', w), windAllows('heavy', '09', { from: 270, knots: 11 })], [false, true, false]);
  assert.deepEqual([windAllows('light', '27', { from: 0, knots: 15 }), windAllows('light', '27', { from: 0, knots: 16 }), windAllows('medium', '27', { from: 0, knots: 16 })], [true, false, true]);
});

test('the same day gives the same record, another seed another one', () => {
  const a = JSON.stringify(run(dayFile(5), firstCome()));
  assert.equal(JSON.stringify(run(dayFile(5), firstCome())), a);
  assert.notEqual(JSON.stringify(run({ ...dayFile(5), seed: 56 }, firstCome()).events), JSON.stringify((JSON.parse(a) as Log).events));
});

test('an arrival flies from its hold to the final and lands at the speed of its size', () => {
  const { log } = play(day([{ size: 'heavy' }]), { on: bring('27') });
  const left = find(log, 'leaves-hold')!, final = find(log, 'on-final')!, down = find(log, 'threshold')!, off = find(log, 'vacated')!;
  const pace = distance(left, final) / (final.t - left.t) / 100;
  assert.ok(pace > 0.96 && pace < 1.04, `pace ${pace}`);
  assert.ok(Math.abs(down.t - final.t - 160 / pace) <= 3);
  assert.deepEqual([down.x, down.y], [1800, 0]);
  assert.ok(Math.abs(off.t - down.t - LANDING.heavy.seconds) <= 4);
});

test('a read-back takes 3 to 8 seconds, and the pilot acts 6 seconds after it', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const { log, heard } = play(day([{}], { seed }), { on: bring('27') });
    const back = heard.find(r => r.kind === 'readback')!;
    assert.ok(back.at - 10 >= 3 && back.at - 10 <= 8);
    assert.equal(find(log, 'leaves-hold')!.t, back.at + 6);
  }
});

test('a lost command does nothing, and the next one is always heard', () => {
  const again: Command = { kind: 'approach', flight: 'Pebble 111', runway: '27' };
  const { log, heard } = play(day([{}], { radio: { lost: 1, wrongRunway: 0, wrongPlane: 0 } }), { at: { 20: [again], 40: [again] } });
  assert.equal(all(log, 'missed')[0]!.t, 20);
  assert.equal(heard.filter(r => r.kind === 'readback').length, 1);
  assert.ok(find(log, 'leaves-hold')!.t > 40);
});

test('a wrong runway that is read back is flown, unless it is taken back in time', () => {
  const d = day([{}], { radio: { lost: 0, wrongRunway: 1, wrongPlane: 0 } });
  const wrong = play(d, { at: { 20: [{ kind: 'approach', flight: 'Pebble 111', runway: '27' }] } });
  const back = wrong.heard.find(r => r.kind === 'readback')!;
  assert.ok(back.kind === 'readback' && back.runway !== '27');
  assert.equal(find(wrong.log, 'on-final')!.runway, back.runway);
  const caught = play(d, { at: { 20: [{ kind: 'approach', flight: 'Pebble 111', runway: '27' }], [back.at + 5]: [{ kind: 'cancel', flight: 'Pebble 111' }] } });
  assert.equal(find(caught.log, 'leaves-hold'), undefined);
});

test('a plane with a call sign that sounds alike can take the command of another', () => {
  assert.deepEqual([soundAlike('Pebble 412', 'Pebble 421'), soundAlike('Pebble 412', 'Pebble 417'), soundAlike('Pebble 412', 'Teapot 412'), soundAlike('Pebble 412', 'Pebble 733')], [true, true, false, false]);
  const d = day([{ id: 'Pebble 412' }, { id: 'Pebble 421' }], { radio: { lost: 0, wrongRunway: 0, wrongPlane: 1 } });
  const { log, heard } = play(d, { at: { 20: [{ kind: 'approach', flight: 'Pebble 412', runway: '27' }] } });
  assert.deepEqual(heard.flatMap(r => r.kind === 'readback' ? [r.flight] : []), ['Pebble 421']);
  assert.ok(find(log, 'leaves-hold', 'Pebble 421') && !find(log, 'leaves-hold', 'Pebble 412'));
});

test('without a clearance the pilot goes around 2000 before the threshold and flies back to the hold', () => {
  const { log } = play(day([{}]), { on: bring('27', false) });
  const around = find(log, 'around')!, over = find(log, 'over')!;
  assert.equal(around.reason, 'no-clearance');
  assert.ok(around.x - 1800 <= 2000 && around.x - 1800 > 1900);
  assert.deepEqual([over.x, over.runway], [1800, '27']);
  assert.ok(find(log, 'in-hold')!.t > over.t + 60);
});

test('the pilot looks 10 seconds before the threshold: a plane on the runway, and he goes around', () => {
  const { log } = play(day([{ stops: { where: 'exit', seconds: 600 } }, { at: 100 }]), { on: bring('27') });
  const around = find(log, 'around', 'Pebble 222')!;
  assert.deepEqual([around.reason, find(log, 'over', 'Pebble 222')!.t - around.t], ['not-free', 10]);
});

test('told early to go around, a plane turns away; told late, it flies over the runway', () => {
  const told = (meters: number) => play(day([{}]), { on: r => r.kind === 'position' && r.y === 0 && r.x > 1800 && r.x - 1800 < meters ? [{ kind: 'go-around', flight: r.flight }] : bring('27')(r) }).log;
  assert.ok(find(told(5000), 'broke-off') && !find(told(5000), 'over'));
  assert.equal(find(told(1500), 'over')!.reason, 'told');
});

test('fuel runs down by the minute; most pilots say when it is low, some do not', () => {
  const { log, heard } = play(day([{ fuel: 30 }, { fuel: 30, burn: 2, quiet: true }]), {});
  assert.deepEqual(heard.flatMap(r => r.kind === 'fuel' && r.flight === 'Pebble 111' ? [r.minutes] : []).slice(0, 3), [25, 20, 15]);
  assert.ok(Math.abs(find(log, 'emergency')!.t - (10 + 15 * 60)) <= 2);
  assert.equal(find(log, 'emergency', 'Pebble 222'), undefined);
  assert.ok(Math.abs(find(log, 'ran-dry', 'Pebble 222')!.t - (10 + 15 * 60)) <= 2);
  assert.ok(heard.some(r => r.kind === 'lost' && r.flight === 'Pebble 222'));
});

test('the pilot does not see that a runway is closed, and the tower is told', () => {
  const { log, heard } = play(day([{}, { at: 1000 }], { closures: [{ strip: 'long', at: 60, seconds: 900, reason: 'bird' }] }), { on: bring('27') });
  assert.ok(find(log, 'threshold')!.t < 960);
  assert.deepEqual(heard.flatMap(r => r.kind === 'runway' && r.strip === 'long' ? [[r.at, r.open, r.seconds]] : []), [[0, true, 0], [60, false, 900], [960, true, 0]]);
});

test('with too much wind the pilot goes around, and a departure does not roll', () => {
  const wind = [{ at: 0, from: 270, knots: 8 }, { at: 150, from: 90, knots: 12 }];
  const { log, heard } = play(day([{}, { kind: 'departure', at: 100 }], { wind }), { on: bring('27') });
  assert.equal(find(log, 'around')!.reason, 'wind');
  assert.ok(find(log, 'enters', 'Pebble 222') && !find(log, 'rolls', 'Pebble 222') && find(log, 'vacated', 'Pebble 222'));
  assert.ok(heard.some(r => r.kind === 'unable' && r.command === 'take-off' && r.reason === 'wind'));
});

test('a plane that breaks down on the crossing stands there and is reported', () => {
  const { log, heard } = play(day([{ size: 'heavy', stops: { where: 'crossing', seconds: 300 } }]), { on: bring('27') });
  const stop = find(log, 'stopped')!;
  assert.ok(stop.onCrossing && Math.hypot(stop.x, stop.y) < 1);
  assert.equal(find(log, 'vacated')!.t - stop.t, 300);
  assert.ok(heard.some(r => r.kind === 'stopped' && r.onCrossing));
});

test('a take-off rolls 29 to 49 seconds after the word, and can be taken back until then', () => {
  for (let seed = 1; seed <= 15; seed++) {
    const d = day([{ kind: 'departure' }], { seed }), { log } = play(d, { on: bring('27') });
    const said = all(log, 'said').find(e => e.command.kind === 'take-off')!.t, wait = find(log, 'rolls')!.t - said;
    assert.ok(wait >= 29 && wait <= 49, `${wait}`);
    const back = play(d, { at: { [said]: [{ kind: 'take-off', flight: 'Pebble 111', runway: '27' }], [said + 25]: [{ kind: 'cancel', flight: 'Pebble 111' }] }, on: r => r.kind === 'departure' ? bring('27')(r) : [] }).log;
    assert.equal(find(back, 'rolls'), undefined);
    assert.equal(find(back, 'vacated')!.t, said + 50);
  }
});

test('a crew that is not ready says how long it needs, and says when it is ready', () => {
  const { log, heard } = play(day([{ kind: 'departure', notReady: 120 }]), { on: bring('27') });
  const no = heard.find(r => r.kind === 'not-ready')!, ready = heard.find(r => r.kind === 'ready')!;
  assert.ok(no.kind === 'not-ready' && no.seconds === 120 && ready.at === no.at + 120);
  assert.ok(find(log, 'rolls')!.t > ready.at);
});

test('a slot: not before it opens, and lost when it is over', () => {
  const early = play(day([{ kind: 'departure', slot: [1000, 1600] }]), { on: r => r.kind === 'not-ready' ? [] : bring('27')(r), at: { 975: [{ kind: 'take-off', flight: 'Pebble 111', runway: '27' }] } });
  assert.ok(early.heard.some(r => r.kind === 'not-ready' && r.reason === 'slot'));
  const rolls = find(early.log, 'rolls')!.t;
  assert.ok(rolls >= 1000 && rolls <= 1600);
  const late = play(day([{ kind: 'departure', slot: [1000, 1600] }]), { on: r => r.kind === 'departure' ? bring('27')(r) : [] });
  assert.equal(find(late.log, 'slot-missed')!.t, 1601);
  assert.ok(late.heard.some(r => r.kind === 'new-slot' && r.from === 2800));
});

test('a plane with a dead radio leaves its hold after 300 seconds and lands on the long runway against the wind', () => {
  const { log, heard } = play(day([{ silentAfter: 30 }]), { at: { 100: [{ kind: 'approach', flight: 'Pebble 111', runway: '33' }] } });
  assert.equal(find(log, 'leaves-hold')!.t, 340);
  assert.equal(find(log, 'threshold')!.runway, '27');
  assert.ok(!heard.some(r => ['readback', 'on-final', 'fuel'].includes(r.kind)) && heard.some(r => r.kind === 'position' && r.at > 400) && heard.some(r => r.kind === 'landed'));
});

test('a heavy plane refuses the short runway, and so does one with engine trouble', () => {
  const { heard } = play(day([{ size: 'heavy' }, { emergency: { what: 'engine', after: 5 } }]), { at: { 30: [{ kind: 'approach', flight: 'Pebble 111', runway: '33' }, { kind: 'approach', flight: 'Pebble 222', runway: '15' }] } });
  assert.deepEqual(heard.flatMap(r => r.kind === 'unable' ? [r.reason] : []).sort(), ['the runway is too short for us', 'we need the long runway']);
});

test('the data line is at most 30 seconds late and repeats a report with its old id; the radio is never late', () => {
  const { heard } = play({ ...dayFile(5), line: { late: 0.5, twice: 0.5 } }, { on: bring('27') });
  const radio = new Set(['readback', 'unable', 'not-ready', 'ready', 'emergency', 'arrival', 'departure', 'went-around', 'lost']), seen = new Map<number, number>();
  for (const r of heard) {
    if (radio.has(r.kind)) assert.equal(r.heardAt, r.at);
    seen.set(r.id, Math.min(seen.get(r.id) ?? Infinity, r.heardAt - r.at));
    assert.ok(r.heardAt - r.at <= 60);
  }
  assert.ok([...seen.values()].every(late => late <= 30) && [...seen.values()].some(late => late > 20) && heard.length > seen.size);
});

test('the crossing gap is long enough: by then the plane in front has passed the crossing or stays short of it', () => {
  for (const size of SIZES) for (const runway of RUNWAYS) for (const kind of ['arrival', 'departure'] as const) {
    if (size === 'heavy' && STRIP[runway] === 'short') continue;
    const { log } = play(day([{ size, kind }], { wind: [{ at: 0, from: 0, knots: 0 }] }), { on: bring(runway) });
    const start = (find(log, 'threshold') ?? find(log, 'rolls'))!.t, clear = find(log, 'crossing')?.t ?? start; // some land and stop short of it
    assert.ok(clear - start <= Math.min(...SIZES.map(s => CROSSING[size][s])), `${size} ${kind} ${runway}: ${clear - start}`);
  }
});

test('first-come keeps every gap on the five days, and everybody gets down or away unless fuel runs out', () => {
  for (let n = 1; n <= 5; n++) {
    const d = dayFile(n), log = run(d, firstCome()), size = new Map(d.flights.map(f => [f.id, f.size]));
    const moments = log.events.flatMap(e => e.kind === 'threshold' || e.kind === 'over' || e.kind === 'rolls' ? [{ t: e.t, down: e.kind === 'threshold', over: e.kind === 'over', use: { kind: e.kind === 'rolls' ? 'take-off' : 'landing', size: size.get(e.flight)!, runway: e.runway } satisfies Use }] : []);
    moments.forEach((b, i) => { for (const a of moments.slice(0, i)) if (!(b.over && a.down && a.use.runway === b.use.runway)) assert.ok(b.t - a.t >= gap(a.use, b.use), `day-${n} at ${b.t}`); });
    const closed = all(log, 'closed').map(e => ({ strip: e.strip, from: e.t + 60, to: all(log, 'opened').find(o => o.strip === e.strip && o.t > e.t)?.t ?? Infinity }));
    for (const m of moments) assert.ok(m.over || !closed.some(c => c.strip === STRIP[m.use.runway] && m.t > c.from && m.t < c.to), `day-${n} closed at ${m.t}`);
    assert.equal(log.unfinished.length, 0);
    assert.equal(moments.filter(m => !m.over).length + all(log, 'ran-dry').length, d.flights.length);
  }
});

test('three hours take less than two seconds', () => {
  const d = dayFile(5), from = performance.now();
  run(d, firstCome());
  assert.ok(performance.now() - from < 2000);
});
