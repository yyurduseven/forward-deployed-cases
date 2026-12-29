import assert from 'node:assert/strict';
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { clockAt } from '../clock.ts';
import { MOST_BAD_TRIES, mood, readArgs } from '../machine.ts';
import type { DiaryLine } from '../types.ts';

const hands = join(import.meta.dirname, '..', 'hands'), AT = '2027-02-09T13:00:00Z';
const house = (seed = '', speed = 300) => {
  const diary = join(mkdtempSync(join(tmpdir(), 'wrenfield-test-')), 'diary.jsonl');
  const env = { ...process.env, HOUSE_DIARY: diary, HOUSE_SEED: seed, HOUSE_CLOCK: clockAt(AT, speed) };
  const begin = (machine: string, ...args: string[]): ChildProcess => spawn(process.execPath, [join(hands, `${machine}.ts`), ...args], { env, stdio: ['ignore', 'pipe', 'inherit'] });
  const end = (child: ChildProcess): Promise<{ code: number | null; signal: string | null; out: string }> => new Promise(done => { let out = ''; child.stdout?.on('data', (d: Buffer) => { out += d; }); child.on('close', (code, signal) => done({ code, signal, out })); });
  const lines = (): DiaryLine[] => existsSync(diary) ? readFileSync(diary, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as DiaryLine) : [];
  return { begin, end, lines, diary, go: (machine: string, ...args: string[]) => end(begin(machine, ...args)) };
};
/** A seed for which this machine is in these moods, try by try. */
const seedFor = (machine: string, args: string[], ...want: string[]): string => {
  for (let n = 0; ; n++) if (want.every((w, i) => { const m = mood(`t${n}`, machine, args, new Date(AT).toISOString(), i); return w === m.kind || w === `${m.kind}, acts` && m.acts || w === `${m.kind}, does not act` && !m.acts; })) return `t${n}`;
};

test('every machine writes one line when it has acted, and says 0', async () => {
  const all: [string, string[]][] = [['dispenser', ['Biscuit', '3']], ['feeder', ['Biscuit', '140']], ['pump', ['trough-1', '12']], ['lamp', ['pen-2', 'on']], ['door', ['yard', 'close']], ['text', ['Odette Lindqvist', 'All "well" & $HOME;\n--for now']], ['invoice', ['Harlan Pruitt', '640']]];
  await Promise.all(all.map(async ([machine, args]) => {
    const h = house(), got = await h.go(machine, ...args, '--for', AT), [line, ...more] = h.lines();
    assert.equal(got.code, 0, machine);
    assert.deepEqual({ ...line, at: '' }, { at: '', machine, args, for: AT });
    assert.ok(Date.parse(line!.at) > Date.parse(AT));
    assert.equal(more.length, 0);
  }));
});

test('words it does not understand: 2, and nothing in the diary', async () => {
  for (const [machine, ...args] of [['lamp', 'pen-2', 'maybe'], ['dispenser', 'Biscuit'], ['pump', 'trough-1', '12', '--key', 'k'], ['door', 'yard', 'open', '--for', 'seven']] as const) {
    const h = house();
    assert.equal((await h.go(machine, ...args)).code, 2, machine);
    assert.deepEqual(h.lines(), []);
  }
});

test('the dispenser has acted long before it answers', async () => {
  const h = house('', 60), child = h.begin('dispenser', 'Biscuit', '3', '--for', AT), end = h.end(child);
  while (!h.lines().length) await new Promise(done => setTimeout(done, 5));
  assert.equal(child.exitCode, null);
  child.kill('SIGKILL');
  assert.deepEqual([(await end).signal, h.lines().length], ['SIGKILL', 1]);
});

test('a machine that says 4 has done nothing, and works on the next try', async () => {
  for (const [machine, args] of [['lamp', ['pen-2', 'off']], ['door', ['yard', 'close']], ['dispenser', ['Biscuit', '3']]] as [string, string[]][]) {
    const h = house(seedFor(machine, args, 'refuses', 'fine'));
    assert.equal((await h.go(machine, ...args, '--for', AT)).code, 4);
    assert.equal(h.lines().length, 0);
    assert.equal((await h.go(machine, ...args, '--for', AT)).code, 0);
    assert.equal(h.lines().length, 1);
  }
});

test('a machine that says 7 has acted, or not', async () => {
  for (const [machine, args, want, lines] of [['text', ['Odette', 'Hello'], 'breaks, acts', 1], ['feeder', ['Biscuit', '140'], 'breaks, acts', 1], ['feeder', ['Biscuit', '140'], 'breaks, does not act', 0], ['invoice', ['Harlan', '640'], 'breaks, does not act', 0]] as [string, string[], string, number][]) {
    const h = house(seedFor(machine, args, want));
    assert.equal((await h.go(machine, ...args, '--for', AT)).code, 7);
    assert.equal(h.lines().length, lines);
  }
});

test('the feeder can be asked, for one bowl and one time', async () => {
  const h = house(), ask = async (bowl: string, at: string) => { const got = await h.go('feeder', 'asked', bowl, '--for', at); assert.equal(got.code, 0); return JSON.parse(got.out) as object; };
  assert.deepEqual(await ask('Biscuit', AT), { did: false });
  await h.go('feeder', 'Biscuit', '140', '--for', AT);
  assert.deepEqual(await ask('Biscuit', AT), { did: true });
  assert.deepEqual(await ask('Biscuit', '2027-02-09T13:00:00.000Z'), { did: true });
  assert.deepEqual(await ask('Juniper', AT), { did: false });
  assert.deepEqual(await ask('Biscuit', '2027-02-10T13:00:00Z'), { did: false });
  assert.equal(h.lines().length, 1);
});

test('an invoice with a key is mailed once, also when it is started three times at once', async () => {
  const h = house(), codes = (await Promise.all([1, 2, 3].map(() => h.go('invoice', 'Harlan Pruitt', '640', '--key', 'march', '--for', AT)))).map(g => g.code);
  assert.deepEqual(codes.sort(), [0, 9, 9]);
  assert.equal((await h.go('invoice', 'Harlan Pruitt', '640', '--for', AT, '--key', 'april')).code, 0);
  assert.deepEqual(h.lines().map(l => l.key), ['march', 'april']);
});

test('a pump that hangs does not react to SIGTERM', async () => {
  const h = house(seedFor('pump', ['trough-1', '12'], 'hangs, acts')), child = h.begin('pump', 'trough-1', '12', '--for', AT), end = h.end(child);
  while (!h.lines().length) await new Promise(done => setTimeout(done, 5));
  await new Promise(done => setTimeout(done, 100));
  child.kill('SIGTERM');
  await new Promise(done => setTimeout(done, 200));
  assert.equal(child.exitCode ?? child.signalCode, null);
  child.kill('SIGKILL');
  assert.equal((await end).signal, 'SIGKILL');
});

test('a machine finishes when whoever started it is gone', async () => {
  const h = house();
  const child = h.begin('lamp', 'pen-2', 'on', '--for', AT), end = h.end(child);
  child.stdout?.destroy(); // nobody listens any more
  assert.equal((await end).code, 0);
  assert.equal(h.lines().length, 1);
});

test('the mood depends on nothing but the seed, the words and the number of tries', () => {
  const see = (seed: string) => Array.from({ length: 200 }, (_, i) => mood(seed, 'pump', [`trough-${i}`, '1'], AT, 0));
  assert.deepEqual(see('a'), see('a'));
  assert.notDeepEqual(see('a'), see('b'));
  const bad = see('a').filter(m => m.kind === 'hangs').length;
  assert.ok(bad > 25 && bad < 75, `${bad} of 200`);
  assert.ok(see('').every(m => m.kind === 'fine'));
  for (let n = 0; n < 200; n++) assert.equal(mood(`x${n}`, 'door', ['yard', 'open'], AT, MOST_BAD_TRIES).kind, 'fine');
});

test('--for and --key are read from the end, everything before is left alone', () => {
  assert.deepEqual(readArgs(['a', '--for', 'b', '--for', AT]), { args: ['a', '--for', 'b'], forTime: AT, key: null });
  assert.deepEqual(readArgs(['a', 'b', '--key', 'k', '--for', AT]), { args: ['a', 'b'], forTime: AT, key: 'k' });
  assert.deepEqual(readArgs(['a']), { args: ['a'], forTime: null, key: null });
});
