// One attempt with one machine: the moments in which two programs want the same thing.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { Attempt, thisBoot, tidy } from '../src/attempt.ts';
import { Book, onlyOne } from '../src/book.ts';
import { daily, nap } from './real.ts';

const folder = (): string => mkdtempSync(join(tmpdir(), 'wrenfield-test-')), later = (): number => Date.now() + 60_000;
/** A machine that leaves a trace, after so many milliseconds, and ends with this code. */
const machine = (dir: string, ms = 0, code = 0): [string[], () => boolean] => { const trace = join(dir, 'trace'), file = join(dir, 'thing.ts'); writeFileSync(file, `sleep ${ms / 1000}; echo x >> "$1"; exit ${code}`); return [['/bin/sh', file, trace, '--for', 'now'], () => existsSync(trace)]; };
const end = async (a: Attempt): Promise<number | 'never' | 'nobody knows'> => { for (let i = 0; i < 1500; i++) { const r = a.look(); if (r !== null) return r; await nap(10); } throw new Error('it does not end'); };
const MARKS = ['thing.ts', '--for now'];

test('it begins, it ends, and the exit code is known, also to somebody who was not there', async () => { const d = folder(), [words, acted] = machine(d, 50, 7), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(words, later()); assert.equal(await end(new Attempt(d, 1, thisBoot(), MARKS, true)), 7); assert.equal(acted(), true); });
test('taken back before it begins: the shell comes, sees the claim, and leaves', async () => { const d = folder(), [words, acted] = machine(d), a = new Attempt(d, 1, thisBoot(), MARKS, true); assert.equal(a.void(), true); a.start(words, later()); await nap(600); assert.equal(acted(), false); assert.equal(a.look(), 'never'); });
test('taken back in the very moment in which it begins, forty times: it is taken back and never happens, or it happens and is not taken back', async () => {
  const all = await Promise.all(Array.from({ length: 40 }, async (_, i) => { const d = folder(), [words, acted] = machine(d), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(words, later()); if (i >= 10) await nap(3 * i); const back = a.void(); const r = await end(a); await nap(300); assert.equal(acted(), !back, `number ${i}`); assert.equal(r, back ? 'never' : 0); return back; }));
  assert.ok(all.includes(true) && all.includes(false), 'both did happen');
});
test('no trace at all: it never began. But not if the computer was started again since then', () => { assert.equal(new Attempt(folder(), 1, thisBoot(), MARKS).look(), 'never'); assert.equal(new Attempt(folder(), 1, 'another start', MARKS).look(), 'nobody knows'); assert.equal(thisBoot(), thisBoot()); assert.ok(thisBoot().length > 8); });
test('the shell looks at the clock itself: too late is too late', async () => { const d = folder(), [words, acted] = machine(d), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(words, Date.now() - 3000); assert.equal(await end(a), 'never'); assert.equal(acted(), false); });
test('the number of our shell belongs to a stranger now: nobody waits for it, and nobody kills it', async () => {
  const stranger = spawn('sleep', ['30'], { stdio: 'ignore' }); let gone = false; stranger.on('exit', () => { gone = true; }); await nap(100);
  const d = folder(), dir = join(d, 'attempts', '1'); mkdirSync(dir, { recursive: true }); symlinkSync(`shell ${stranger.pid}`, join(dir, 'claim')); writeFileSync(join(dir, 'pid'), String(stranger.pid));
  const a = new Attempt(d, 1, thisBoot(), MARKS); assert.equal(a.look(), 'nobody knows'); a.halt(); await nap(200); assert.equal(gone, false); stranger.kill();
});
test('an exit code that is half written is no exit code', () => { for (const text of ['', ' ', 'x', '1.5', '-1']) { const d = folder(), dir = join(d, 'attempts', '1'); mkdirSync(dir, { recursive: true }); symlinkSync('shell 999999', join(dir, 'claim')); writeFileSync(join(dir, 'code'), text); assert.equal(new Attempt(d, 1, thisBoot(), MARKS).look(), 'nobody knows', JSON.stringify(text)); } });
test('a machine that takes its time to start is not taken for dead', async () => { const d = folder(), [words] = machine(d, 1200), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(words, later()); await nap(200); for (let i = 0; i < 40; i++) { assert.equal(a.look(), null); await nap(20); } assert.equal(await end(a), 0); });

test('the loop decides, somebody cancels, the loop writes: with the pen in the hand it looks again, and starts nothing', () => {
  const d = folder(), zone = 'America/Chicago', at = Date.parse('2027-02-16T12:00:00Z'), seven = at + 3600_000; let now = at; const loop = new Book(d, zone, () => now), mags = new Book(d, zone, () => now);
  loop.write((_b, put) => { put({ at, fact: 'added', job: daily('shot', 'dispenser', ['Biscuit', '3']) }); put({ at, fact: 'added', job: daily('bowl', 'feeder', ['Clover', '1']) }); }); now = seven; loop.write((b, put) => { for (const c of b.come(seven)) put({ at: seven, fact: 'came', job: c.job, for: c.for, paper: c.paper }); });
  const wanted = loop.brain.todo(seven, () => 0).flatMap(x => (x.do === 'start' ? [{ job: x.run.kept.n, for: x.run.for }] : [])); assert.equal(wanted.length, 2);
  mags.write((b, put) => put({ at: seven, fact: 'canceled', job: b.named('shot')!.n, by: 'cancel' })); assert.deepEqual(loop.begin(wanted, '').map(x => x.run.what.id), ['bowl']); assert.deepEqual(loop.begin(wanted, ''), [], 'and nothing twice');
});
test('if the writing fails, nothing is written, and we do not believe that it was', () => { const d = folder(), book = new Book(d, 'America/Chicago', () => 0); assert.throws(() => book.write((_b, put) => { put({ at: 0, fact: 'added', job: daily('a', 'lamp', ['p', 'on']) }); throw new Error('no'); }), /no/); assert.equal(book.brain.jobs.size, 0); assert.equal(new Book(d, 'America/Chicago', () => 0).brain.jobs.size, 0); });
test('only one has the lock', () => { const d = folder(); assert.equal(onlyOne(d), true); });
test('the machine is not there: nothing was done, and nobody has to look into a drawer', async () => { const d = folder(), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start([process.execPath, join(d, 'thing.ts'), '--for', 'now'], later()); assert.equal(await end(a), 4); });
test('folders of attempts are thrown away when they are over since long ago, and only those', () => { const d = folder(); for (const n of [1, 2, 3]) new Attempt(d, n, thisBoot(), MARKS).void(); tidy(d, n => n < 3); assert.deepEqual(readdirSync(join(d, 'attempts')), ['3']); });
test('Node itself is not there: nothing was done, and nobody has to look into a drawer', async () => { const d = folder(), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(['/nowhere/node', process.argv[1]!], Infinity); for (let i = 0; i < 300 && a.look() === null; i++) await nap(20); assert.equal(a.look(), 4); });
test('whoever comes too late to take it back waits until the machine has really begun', async () => { const d = folder(), [words] = machine(d, 600), a = new Attempt(d, 1, thisBoot(), MARKS, true); a.start(words, Infinity); for (let i = 0; i < 3000 && !readdirSync(join(d, 'attempts', '1')).includes('claim'); i++) await nap(1); assert.equal(a.void(), false); a.begun(); assert.ok(existsSync(join(d, 'attempts', '1', 'pid'))); while (a.look() === null) await nap(20); });
test('a folder with the same number from a diary that was lost: its exit code is not ours', () => {
  const d = folder(), old = join(d, 'attempts', '3'); mkdirSync(old, { recursive: true }); writeFileSync(join(old, 'code'), '0'); let now = Date.parse('2027-02-16T12:00:00Z'); const book = new Book(d, 'America/Chicago', () => now);
  book.write((_b, put, at) => { put({ at, fact: 'added', job: { id: 'shot', machine: 'dispenser', args: ['Biscuit', '3'], when: { every: 'day', at: '07:00' } } }); }); now += 3600_000; book.write((b, put, at) => { for (const c of b.come(at)) put({ at, fact: 'came', job: c.job, for: c.for, paper: c.paper }); });
  const [x] = book.begin([{ job: 1, for: now }], thisBoot()); assert.equal(x!.n, 3); assert.equal(existsSync(join(old, 'code')), false); assert.equal(new Attempt(d, 3, thisBoot(), MARKS).look(), 'never');
});
