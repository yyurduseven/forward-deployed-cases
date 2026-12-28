// This one week: reading the files, the clocks, and that the documents say what the data says.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { cut, diagnose, looked, read } from '../src/diagnose.ts';
import { csv, load, toUtc, wall } from '../src/load.ts';
import { pack, packSeal } from '../src/pack.ts';
import { rate } from '../src/rates.ts';

const root = join(import.meta.dirname, '..'), file = (...p: string[]) => readFileSync(join(root, ...p), 'utf8');
const { talks, doubles } = read(), d = diagnose(talks);

describe('reading', () => {
  test('commas and quotes inside quotes', () => assert.deepEqual(csv('a,b\n"x, ""y""",2\n'), [{ a: 'x, "y"', b: '2' }]));
  test('summer time, winter time, and the way back', () => {
    assert.equal(new Date(toUtc('2026-10-24 12:00:00')).toISOString(), '2026-10-24T10:00:00.000Z');
    assert.equal(new Date(toUtc('2026-10-26 12:00:00')).toISOString(), '2026-10-26T11:00:00.000Z');
    for (const t of ['2026-10-24 23:59:00', '2026-10-25 12:00:00', '2026-11-09 00:01:00']) assert.equal(wall(toUtc(t)).toISOString().slice(0, 19).replace('T', ' '), t);
  });
  test('any other year too', () => {
    assert.equal(new Date(toUtc('2027-07-01 12:00:00')).toISOString(), '2027-07-01T10:00:00.000Z');
    assert.equal(new Date(toUtc('2027-01-15 12:00:00')).toISOString(), '2027-01-15T11:00:00.000Z');
  });
  test('a conversation that is in the file twice counts once', () => {
    const head = 'conversation_id,started_at,channel,language,region,topic,customer_type,agent_release,messages,minutes,handed_over,handover_reason,came_back_3d,rating\n', row = 'C1,2026-11-09 10:00:00,app,en,west,refund,new,3.8,4,3,no,,no,\n';
    const l = load(head + row + row, 'conversation_id,called_at,tool,status,latency_ms,response_chars\nC9,2026-11-09T09:00:00Z,order_lookup,ok,1,8000\n');
    assert.deepEqual([l.talks.length, l.doubles, l.lostCalls], [1, 1, 1]);
  });
  test('the real file: no double id is left', () => { assert.equal(new Set(talks.map(t => t.id)).size, talks.length); assert.equal(doubles, 43); });
});

test('both files are on one clock, except messenger before 3 November', () => {
  for (const channel of ['app', 'web', 'messenger']) for (const [from, to] of [['2026-10-12', '2026-10-25'], ['2026-10-26', '2026-11-03'], ['2026-11-04', '2026-11-16']] as const) {
    const gaps = talks.filter(t => t.channel === channel && t.day >= from && t.day < to && t.calls.length).map(t => (t.calls[0]!.at - t.at) / 60000).sort((a, b) => a - b), middle = gaps[gaps.length >> 1]!;
    if (channel === 'messenger' && from === '2026-10-26') assert.ok(middle < -55, 'the known fault');
    else assert.ok(middle >= 0 && middle < 5, `${channel} from ${from}: ${middle}`);
  }
});

describe('the diagnosis', () => {
  test('answers were cut from Sunday evening on', () => { assert.ok(d.cutAt.from >= '2026-11-08T18:00' && d.cutAt.to <= '2026-11-08T20:00' && d.cutAt.from < d.cutAt.to); });
  test('nothing is ever longer than the limit, and many are exactly that long', () => {
    const lengths = talks.filter(looked).flatMap(t => t.calls.filter(c => c.tool === 'order_lookup').map(c => c.chars));
    assert.equal(Math.max(...lengths), 8000);
    assert.ok(lengths.filter(n => n === 8000).length > 100 * lengths.filter(n => n === 7999).length);
  });
  test('a cut answer was as bad before as it is now, on both releases', () => {
    const [before, after] = d.cutSolved.map(rate) as [number, number];
    assert.ok(Math.abs(before - after) < .06);
    assert.ok(Math.abs(rate(d.byRelease['3.7']!.cut) - rate(d.byRelease['3.8']!.cut)) < .08);
  });
  test('without cut answers there was no drop', () => assert.ok(Math.abs(rate(d.wholeSolved[0]) - rate(d.wholeSolved[1])) < .015));
  test('a failed call is not a successful lookup, even if it has a length', () => {
    const failed = talks.flatMap(t => t.calls).filter(c => c.tool === 'order_lookup' && c.status !== 'ok' && c.chars > 0);
    assert.ok(failed.length > 50, 'there are such calls');
    const t = talks.find(x => cut(x) && x.calls.filter(c => c.tool === 'order_lookup').length === 1)!, copy = { ...t, solved: true, calls: [...t.calls, { ...t.calls.find(c => c.tool === 'order_lookup')!, status: 'error', chars: 60 }] };
    assert.equal(diagnose(talks.map(x => (x === t ? copy : x))).rescue.oneOrder.n, d.rescue.oneOrder.n);
  });
  test('only the cut lists and the refund limit cost something', () => assert.deepEqual(Object.values(d.effects).filter(e => e!.low > 0).map(e => e!.name), ['cut lists', 'refund limit']));
  test('what should end and what stays are the extra handovers', () => assert.ok(Math.abs(d.queue.before + d.ends + d.stays - d.queue.after) < 1));
  test('the parts of the queue add up', () => assert.ok(Math.abs(d.queue.before + d.queue.more + d.queue.higher - d.queue.after) < 1));
});

test('every number in the answer for Helen comes from the data', () => {
  const text = file('docs', '05-build.md'), p = (x: number, n = 1) => (x * 100).toFixed(n);
  for (const said of [
    `${p(d.cutShare[0])}% of all conversations had a list that was cut off. In the bad week it was ${p(d.cutShare[1])}%`,
    `about ${p(rate(d.cutSolved[1]), 0)}%. When it is not, about ${p(rate(d.wholeSolved[1]), 0)}%`,
    `It began on Sunday, between ${d.cutAt.from.slice(11)} and ${d.cutAt.to.slice(11)}`,
    `cost about ${d.effects['cut lists']!.points.toFixed(1)} of the ${Math.abs(d.change).toFixed(1)} lost points, likely between ${d.effects['cut lists']!.low.toFixed(1)} and ${d.effects['cut lists']!.high.toFixed(1)}`,
    `between a gain of ${(-d.effects['release 3.8']!.low).toFixed(1)} and a loss of ${d.effects['release 3.8']!.high.toFixed(1)} points`,
    `${p(rate(d.newCustomers[0]))}% solved, now ${p(rate(d.newCustomers[1]))}%`,
    `about ${(d.queue.after - d.queue.before).toFixed(0)} more conversations than usual, and ${d.queue.more.toFixed(0)} of those came from more customers writing at all, ${d.queue.newMore.toFixed(0)} of them new`,
    `the old release solves ${p(rate(d.byRelease['3.7']!.cut))}% and the new one ${p(rate(d.byRelease['3.8']!.cut))}%`,
    `Before, ${p(rate(d.fifths[0][2]!.solved))}% of their conversations were solved and no list was cut. Now every list is cut, and ${p(rate(d.fifths[1][2]!.solved))}% are solved`,
    `nearly doubled, from ${d.newList[0]} to ${d.newList[1]} characters`,
    `in ${d.reason[0]!.k} of ${d.reason[0]!.n} such conversations before, in ${d.reason[1]!.k} of ${d.reason[1]!.n} on Monday, and in ${d.reason[2]!.k} of ${d.reason[2]!.n} from Tuesday on`,
    `costs about ${d.effects['refund limit']!.points.toFixed(1)} points, likely between ${d.effects['refund limit']!.low.toFixed(1)} and ${d.effects['refund limit']!.high.toFixed(1)}`,
    `worked ${d.rescue.oneOrder.solved} times out of ${d.rescue.oneOrder.n}`, `worked ${d.rescue.again.solved} times out of ${d.rescue.again.n}`, `Do not expect ${p(rate(d.rescue.oneOrder), 0)}% for everyone`,
    `it fell from ${p(rate(d.stayed[0]))}% to ${p(rate(d.stayed[1]))}% on the days we can check`,
    `about ${Math.round(d.stays / 10) * 10} extra conversations a week`, `About ${d.ends.toFixed(0)} of the ${(d.queue.after - d.queue.before).toFixed(0)} should end`,
    `cost about ${(d.cutShare[0] * (rate(d.wholeSolved[0]) - rate(d.cutSolved[0])) * 100).toFixed(1)} points every week`,
  ]) assert.ok(text.includes(said), said);
});

test('the browser gets the same data, and the seal is the published one', () => {
  assert.equal(file('demo', 'data.ts'), pack(root), 'run "npm run pack"');
  assert.equal(file('demo', 'seal.ts'), packSeal(root), 'run "npm run pack"');
  assert.equal(talks.filter(cut).length, 251 + 19 + 682);
});

describe('the seal', () => {
  const seal = JSON.parse(file('data', 'seal.json')) as { cause_sha256: string; make_sha256: string }, print = (text: string) => createHash('sha256').update(text).digest('hex');
  test('the opened text and the program are the ones that were sealed', () => assert.deepEqual([print(file('sealed', 'cause.md')), print(file('sealed', 'make.ts'))], [seal.cause_sha256, seal.make_sha256]));
  test('the program makes exactly the files that were diagnosed', () => {
    const dir = mkdtempSync(join(tmpdir(), 'falling-'));
    const run = spawnSync('node', [join(root, 'sealed', 'make.ts'), dir], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    for (const f of ['conversations.csv', 'tool_calls.csv', 'changes.csv', 'transcripts.jsonl', 'dictionary.md']) assert.equal(print(readFileSync(join(dir, f), 'utf8')), print(file('data', f)), f);
  });
  test('the size in the answer covers the sealed one', () => { const e = d.effects['cut lists']!, truth = Number(/61\.28%[^|]*\| ([\d.]+) \|/.exec(file('sealed', 'cause.md'))![1]); assert.equal(truth, 9.65); assert.ok(e.low < truth && truth < e.high); });
});
