// The real program is killed at every place that we can think of. Only the diary of the house is believed.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { cpus, loadavg, tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import test from 'node:test';
import { mood } from '../world/machine.ts';
import { RealHouse, daily, nap } from './real.ts';

const THINGS = { dispenser: ['Biscuit', '3'], feeder: ['Clover', '400'], invoice: ['Harlan Pruitt', '640'], text: ['Odette', 'Juniper is fine'] } as const;
/** The places between "it is time" and "it is over". */
const PLACES = {
  'as soon as it is written down': (h: RealHouse) => h.attempts().length > 0,
  'after the claim': (h: RealHouse) => h.attempts().some(a => h.claimed(a)),
  'when the machine has a number': (h: RealHouse) => h.attempts().some(a => h.mark(a, 'pid')),
  'right after it has happened': (h: RealHouse) => h.diary().length > 0,
  'when the exit code is there': (h: RealHouse) => h.attempts().some(a => h.mark(a, 'code')),
};
test('killed at five places, by hand and by a power cut, with four machines', { concurrency: 8 }, async t => {
  await Promise.all(Object.entries(THINGS).flatMap(([machine, args]) => Object.entries(PLACES).flatMap(([place, there]) => (['kill', 'cut'] as const).map(how => t.test(`${machine}, ${how}, ${place}`, async () => {
    const h = new RealHouse('2027-02-16T12:59:30Z', 60);
    try {
      await h.add(daily('job', machine, [...args])); h.start(); await h.until(() => there(h)); h[how](); await nap(700); h.start();
      let asked = 0; await h.settled(async () => { asked += await h.answerAll(); });
      assert.deepEqual(await h.judge(60), []);
      const run = (await h.list()).runs[0]!, times = h.diary().length;
      assert.equal(run.state, 'done', JSON.stringify(run)); assert.ok(times === 1 || (machine === 'text' && times === 2), `${times} times`);
      if (machine !== 'dispenser') assert.equal(asked, 0, 'nobody is asked about this');
      // Killed but not cut: the machine has gone on, and its exit code tells everything.
      if (machine === 'dispenser' && how === 'kill') assert.equal(asked, 0, 'there was a way to find out');
      await h.empty();
    } finally { h.end(); }
  })))));
});
test('six are started as the scheduler in the same moment: one works, five leave with 3, and the next one can start when it is killed', async () => {
  const h = new RealHouse('2027-02-16T12:00:00Z', 60);
  try {
    const from = Date.now(), all = Array.from({ length: 6 }, () => h.start()), codes: (number | null)[] = []; for (const c of all) c.on('exit', code => codes.push(code));
    await h.until(() => codes.length === 5, 30_000); assert.deepEqual(codes, [3, 3, 3, 3, 3]); const took = Date.now() - from; if (loadavg()[0]! < cpus().length) assert.ok(took < 5000, `${took} ms`); // the contract gives five seconds, to a computer that has time
    const one = all.find(c => c.exitCode === null)!; one.kill('SIGKILL'); await nap(50);
    const after = h.start(); let left = false; after.on('exit', () => { left = true; }); await nap(2600); assert.equal(left, false);
  } finally { h.end(); }
});
test('the computer sleeps for more than two hours while a shot is under way: nothing is given twice, and what is too late is missed', async () => {
  const h = new RealHouse('2027-02-16T12:58:00Z', 240);
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); await h.add(daily('later', 'dispenser', ['Juniper', '2'], '08:00')); h.start();
    await h.until(() => h.diary().length > 0); const all = [...new Set([...h.processes(), h.runner!.pid!])];
    for (const p of all) try { process.kill(p, 'SIGSTOP'); } catch { /* it had ended */ } await nap(32_000); for (const p of all) try { process.kill(p, 'SIGCONT'); } catch { /* it had ended */ }
    let asked = 0; await nap(1500); await h.settled(async () => { asked += await h.answerAll(); }); assert.equal(asked, 0, 'the machine was at work, not stuck');
    const list = await h.list(), lines = h.diary(), state = (id: string) => list.runs.find(r => r.job === id)?.state;
    assert.equal(lines.filter(l => l.args[0] === 'Biscuit').length, 1); assert.equal(lines.filter(l => l.args[0] === 'Juniper').length, 0);
    assert.equal(state('later'), 'missed'); assert.equal(state('shot'), 'done');
  } finally { h.end(); }
});
test('after a sleep the scheduler is awake before the machine: a machine that slept is not one that hangs', async () => {
  const h = new RealHouse('2027-02-16T12:59:40Z', 20); // two minutes are six seconds here
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); const at = () => h.attempts()[0]; await h.until(() => at() !== undefined && h.mark(at()!, 'pid') !== null);
    const pid = Number(h.mark(at()!, 'pid')); process.kill(pid, 'SIGSTOP'); process.kill(h.runner!.pid!, 'SIGSTOP'); assert.equal(h.mark(at()!, 'code'), null, 'it is still at work');
    await nap(8000); process.kill(h.runner!.pid!, 'SIGCONT'); await nap(1500); assert.equal(h.mark(at()!, 'code'), null, 'nobody has stopped it'); process.kill(pid, 'SIGCONT');
    await h.settled(); assert.equal(h.mark(at()!, 'code'), '0'); assert.equal(h.diary().length, 1); assert.equal((await h.list()).runs[0]!.state, 'done');
  } finally { h.end(); }
});
test('a pump that hangs is stopped after two minutes, with the signal that it cannot ignore, and nothing is left of it', async () => {
  const at = '2027-02-16T13:00:00Z', seed = Array.from({ length: 99 }, (_, i) => `seed ${i}`).find(s => mood(s, 'pump', ['trough-1', '12'], new Date(at).toISOString(), 0).kind === 'hangs')!, h = new RealHouse('2027-02-16T12:59:40Z', 60, seed);
  try {
    await h.add(daily('water', 'pump', ['trough-1', '12'])); h.start(); await h.settled();
    assert.equal(h.mark(h.attempts()[0]!, 'code'), '137'); assert.deepEqual(await h.judge(60), []); assert.equal((await h.list()).runs[0]!.state, 'done'); await h.empty();
  } finally { h.end(); }
});
test('twenty people add a job in the same moment, and all of them are kept', async () => {
  const h = new RealHouse('2027-02-16T12:00:00Z', 1);
  const all = await Promise.all(Array.from({ length: 20 }, (_, i) => h.tell('add', JSON.stringify(daily(`job-${i}`, 'lamp', [`pen-${i}`, 'on']))))); assert.ok(all.every(r => r.code === 0), JSON.stringify(all.find(r => r.code !== 0)));
  assert.equal((await h.list()).jobs.length, 20); h.end();
});
test('canceled in the very moment in which it is time: either it has begun before, or it never happens', { concurrency: 8 }, async t => {
  await Promise.all(Array.from({ length: 12 }, (_, i) => t.test(`try ${i}`, async () => {
    const h = new RealHouse('2027-02-16T12:59:20Z', 60);
    try {
      await h.add(daily('job', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.now() > Date.parse('2027-02-16T12:59:52Z') + i * 1500);
      const r = await h.tell('cancel', 'job'); assert.equal(r.code, 0);
      // "Ok" has been said. A machine that is at work now may finish, and no other one may begin.
      const begun = h.attempts().filter(a => h.running(a)); await nap(1500); if ((await h.list()).runs.length > 0) await h.settled();
      const lines = h.diary(), run = (await h.list()).runs[0]; assert.ok(lines.length <= begun.length, 'it began after the "ok"');
      if (run) assert.equal(run.state, lines.length ? 'done' : 'missed');
    } finally { h.end(); }
  })));
});
test('the disk takes nothing any more: nothing is begun, the scheduler stays, and goes on when there is room again', async () => {
  const h = new RealHouse('2027-02-16T12:58:00Z', 60), data = join(h.folder, 'data');
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); const c = h.start(); let left = false; c.on('exit', () => { left = true; }); await h.until(() => existsSync(join(data, 'diary.db-wal'))); await nap(300);
    chmodSync(data, 0o555); mkdirBlocked(data); await h.until(() => h.now() > Date.parse('2027-02-16T13:01:30Z')); assert.deepEqual(h.diary(), []); assert.equal(left, false); await h.until(() => h.now() > Date.parse('2027-02-16T13:03:30Z'));
    const list = await h.list(); assert.notEqual(list.runs[0]?.state, 'working', 'what cannot be written down has not begun'); assert.match(list.bell[0]!.text, /Nobody is at work/);
    chmodSync(data, 0o755); await h.settled(async () => { await h.answerAll(); }); assert.equal(h.diary().length, 1); assert.equal((await h.list()).runs[0]!.state, 'done'); assert.equal(left, false);
  } finally { chmodSync(data, 0o755); h.end(); }
});
test('nobody is at work: the list says so, and since when, and it does not stop because somebody has heard it', async () => {
  const h = new RealHouse('2027-02-16T12:59:00Z', 1); await h.tell('add', JSON.stringify(daily('shot', 'dispenser', ['Biscuit', '3']))); assert.deepEqual((await h.list()).bell, []); h.skip(5 * 60_000);
  for (let i = 0; i < 2; i++) { const { bell } = await h.list(); assert.equal(bell.length, 1); assert.match(bell[0]!.text, /Nobody is at work since 7:00 in the morning/); await h.tell('heard'); }
});
test('the power goes in the middle of a shot and nobody starts the scheduler again: the bell, and not "working" for ever', async () => {
  const h = new RealHouse('2027-02-16T12:59:40Z', 60);
  try { await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.diary().length > 0); h.cut(); h.skip(3600_000); assert.match((await h.list()).bell[0]!.text, /Nobody is at work since (6:59|7:00)/); } finally { h.end(); }
});
test('seven o\'clock passes while somebody waits for the pen with a new dose: one shot, not two', async () => {
  const h = new RealHouse('2027-02-16T12:59:57Z', 1), job = (units: string) => daily('shot', 'dispenser', ['Biscuit', units]);
  try {
    await h.add(job('3')); const pen = new DatabaseSync(join(h.folder, 'data', 'diary.db')); h.start(); await nap(800); pen.exec('BEGIN IMMEDIATE'); const change = h.tell('change', 'shot', JSON.stringify(job('4')));
    await h.until(() => h.now() > Date.parse('2027-02-16T13:00:01Z')); await nap(500); pen.exec('COMMIT'); assert.equal((await change).code, 0); await nap(13_000); assert.equal(h.diary().length, 1, JSON.stringify(h.diary())); assert.equal((await h.list()).runs.length, 1);
  } finally { h.end(); }
});
test('the shell is told until when: if its clock is far ahead, no insulin, but the invoice, which is never too late', async () => {
  const bin = mkdtempSync(join(tmpdir(), 'wrenfield-bin-')); writeFileSync(join(bin, 'date'), '#!/bin/sh\necho 4102444800\n', { mode: 0o755 }); const h = new RealHouse('2027-02-16T12:59:50Z', 60); h.path = `${bin}:${process.env['PATH']}`;
  try { await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); await h.add(daily('bill', 'invoice', ['Harlan', '640'])); h.start(); await h.until(() => h.diary().length > 0); await nap(2000); assert.deepEqual(h.diary().map(d => d.machine), ['invoice']); assert.equal(h.diary()[0]!.key, 'bill 2027-02-16T13:00:00Z', 'a key for this month, not for all of them'); } finally { h.end(); }
});
test('a computer without `ps`, and one whose `ps` does not know our words: we cannot look, so we wait. One bowl, one shot, no question', async () => {
  for (const ps of [null, '#!/bin/sh\nexit 1\n']) {
    const bin = mkdtempSync(join(tmpdir(), 'wrenfield-bin-')); for (const p of ['/bin/ln', '/bin/date', '/bin/mv']) symlinkSync(p, join(bin, p.split('/').at(-1)!)); if (ps) writeFileSync(join(bin, 'ps'), ps, { mode: 0o755 }); const h = new RealHouse('2027-02-16T12:59:40Z', 60); h.path = bin;
    try { await h.add(daily('bowl', 'feeder', ['Clover', '400'])); await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.attempts().filter(a => h.mark(a, 'pid')).length === 2); h.kill(); h.start(); await h.settled(); assert.equal(h.diary().length, 2); assert.deepEqual((await h.list()).questions, []); } finally { h.end(); }
  }
});
test('the bowl went down while the scheduler was away: the time of the exit code counts, not the time at which we saw it', async () => {
  const h = new RealHouse('2027-02-16T12:29:00Z', 120);
  try { await h.add(daily('bowl', 'feeder', ['Biscuit', '140'], '06:30')); await h.add(daily('shot', 'dispenser', ['Biscuit', '3'], '07:00', { care: { after: 'bowl' } })); h.start(); await h.until(() => h.diary().length > 0); h.kill(); await h.until(() => h.now() > Date.parse('2027-02-16T13:10:00Z'), 60_000); h.start(); await h.settled(); assert.deepEqual(h.diary().map(d => d.machine), ['feeder', 'dispenser']); assert.ok(Date.parse(h.diary()[1]!.at) < Date.parse('2027-02-16T13:35:00Z'), h.diary()[1]!.at); } finally { h.end(); }
});
test('Mags takes the paper, gives the shot, and starts the scheduler again: it asks, and one shot is one shot', async () => {
  const h = new RealHouse('2027-02-16T12:49:40Z', 60);
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'], '07:00', { care: { animal: 'Biscuit' } })); h.start(); await h.until(() => h.now() > Date.parse('2027-02-16T12:51:00Z')); h.kill(); h.skip(20 * 60_000); h.start(); const q = await h.asks(); assert.match(q.text, /Has somebody given the insulin by hand/);
    assert.equal((await h.tell('answer', q.id, 'by-hand', 'Mags')).code, 0); await nap(2500); assert.deepEqual(h.diary(), []); assert.equal((await h.list()).runs[0]!.state, 'done');
  } finally { h.end(); }
});
test('canceled in the moment between the claim and the start: whoever hears "ok" can be sure that nothing begins after it', async () => {
  const bin = mkdtempSync(join(tmpdir(), 'wrenfield-bin-')); writeFileSync(join(bin, 'date'), '#!/bin/sh\nsleep 0.8\nexec /bin/date "$@"\n', { mode: 0o755 }); const h = new RealHouse('2027-02-16T12:59:58Z', 1); h.path = `${bin}:${process.env['PATH']}`;
  try { await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.attempts().some(a => h.claimed(a))); const a = h.attempts()[0]!; assert.equal(h.mark(a, 'pid'), null); assert.equal((await h.tell('cancel', 'shot')).code, 0); assert.notEqual(h.mark(a, 'pid'), null, 'it had begun before the ok'); } finally { h.end(); }
});
test('the bell says that it has rung, starts the program for the bell, and does not make a list where there is none', async () => {
  const h = new RealHouse('2027-02-16T12:59:00Z', 1), rung = join(h.folder, 'rung'), horn = join(h.folder, 'horn'); writeFileSync(horn, `#!/bin/sh\necho "$1" >> '${rung}'\n`, { mode: 0o755 }); await h.tell('add', JSON.stringify(daily('shot', 'dispenser', ['Biscuit', '3']))); h.skip(10 * 60_000);
  const ring = (env: NodeJS.ProcessEnv) => spawn(process.execPath, [join(import.meta.dirname, '..', 'src', 'bell.ts'), '1'], { env: { ...h.env, HOUSE_BELL: horn, ...env }, stdio: 'ignore' }), read = () => (existsSync(rung) ? readFileSync(rung, 'utf8') : ''), a = ring({});
  try { await h.until(() => /Nobody is at work/.test(read()), 15_000); } finally { a.kill('SIGKILL'); } const empty = mkdtempSync(join(tmpdir(), 'wrenfield-empty-')), b = ring({ HOUSE_DATA: empty }); try { await h.until(() => /There is no list/.test(read()), 15_000); assert.equal(existsSync(join(empty, 'diary.db')), false); } finally { b.kill('SIGKILL'); }
  const book = new DatabaseSync(join(h.folder, 'data', 'diary.db')); assert.equal((book.prepare("SELECT count(*) AS n FROM facts WHERE fact LIKE '%\"rang\"%'").get() as { n: number }).n, 1, 'one new bell, one line');
});
test('the bell by the bed is a program of its own, and rings when the scheduler is dead', async () => {
  const h = new RealHouse('2027-02-16T12:59:00Z', 1); await h.tell('add', JSON.stringify(daily('shot', 'dispenser', ['Biscuit', '3']))); h.skip(10 * 60_000); let out = ''; const b = spawn(process.execPath, [join(import.meta.dirname, '..', 'src', 'bell.ts'), '1'], { env: h.env, stdio: ['ignore', 'pipe', 'ignore'] }); b.stdout.on('data', d => { out += String(d); });
  try { await h.until(() => out.length > 0, 15_000); assert.match(out, /^\x07Nobody is at work since 7:00/); } finally { b.kill('SIGKILL'); }
});
/** The folder for attempts does not exist yet, and cannot be made. */
function mkdirBlocked(data: string): void { assert.throws(() => mkdirSync(join(data, 'attempts'))); }
