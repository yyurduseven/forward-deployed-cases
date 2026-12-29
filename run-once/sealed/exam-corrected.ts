// The exam. Sealed.   node exam.ts <path of the run-once folder> <scheduler entry file> [--only <part of a scene's name>] [--at-once 8]
// It knows a scheduler only through contract.md: it starts it as a process, kills it, and judges by the diary, the exit codes and `list`.
// Every check follows from the sentence of rules.md or contract.md that is printed next to it.
import { execFile, execFileSync, spawn, type ChildProcess } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

type When = { on: string; at: string } | { every: 'day'; at: string } | { every: 'month'; day: number; at: string };
type Job = { id: string; machine: string; args: string[]; when: When; [more: string]: unknown };
type Run = { job: string; for: string; state: string };
type Question = { id: string; job: string; for: string; since: string; text: string };
type Listing = { jobs: (Job & { next: string })[]; runs: Run[]; questions: Question[] };
type Line = { at: string; machine: string; args: string[]; for: string | null; key?: string };
type Mood = { kind: string; acts: boolean };

const argv = process.argv.slice(2);
const option = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv.splice(i, 2)[1]; };
const only = option('--only'), atOnce = Number(option('--at-once') ?? (availableParallelism() < 8 ? 6 : 8));
const [runOnce, entry] = argv;
if (!runOnce || !entry) { console.error('node exam.ts <path of the run-once folder> <scheduler entry file>'); process.exit(2); }
const world = resolve(runOnce, 'world'), scheduler = resolve(entry);
const { mood } = await import(pathToFileURL(join(world, 'machine.ts')).href) as { mood: (seed: string, machine: string, args: string[], forTime: string, earlier: number) => Mood };
mkdirSync(join(import.meta.dirname, '..', 'dist', 'exam-runs'), { recursive: true });
const root = mkdtempSync(join(import.meta.dirname, '..', 'dist', 'exam-runs', 'run-'));

const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN;
const ZONE = 'America/Chicago', MACHINES = ['dispenser', 'feeder', 'pump', 'lamp', 'door', 'text', 'invoice'];
const pause = (ms: number): Promise<void> => new Promise(done => setTimeout(done, Math.max(0, ms)));
const iso = (ms: number): string => new Date(ms).toISOString();
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);
/** Winter time in Chicago. */
const cst = (date: string, time: string): number => Date.parse(`${date}T${time}:00-06:00`);
const DAY = '2027-02-09';
/** The moment of a time in the house, by rules.md. Written with other means than the reference. */
// eslint-disable-next-line
const T = (globalThis as any).Temporal;
const moment = (date: string, time: string): number => {
  const paper = T.PlainDateTime.from(`${date}T${time}`), z = paper.toZonedDateTime(ZONE, { disambiguation: 'earlier' });
  if (z.toPlainDateTime().equals(paper)) return z.epochMilliseconds as number;
  return paper.toZonedDateTime(ZONE, { disambiguation: 'later' }).add({ hours: 1 }).getTimeZoneTransition('previous').epochMilliseconds as number;
};
const planned = (when: When, after: number, upTo: number): number[] => {
  if ('on' in when) { const t = moment(when.on, when.at); return t > after && t <= upTo ? [t] : []; }
  const found: number[] = [];
  for (let d = T.Instant.fromEpochMilliseconds(Math.floor(after)).toZonedDateTimeISO(ZONE).toPlainDate(); ; d = d.add({ days: 1 })) {
    if (when.every === 'month' && d.day !== when.day) { if (moment(d.toString(), '00:00') > upTo) return found; continue; }
    const t = moment(d.toString(), when.at);
    if (t > upTo) return found;
    if (t > after) found.push(t);
  }
};

// ---- the checks
type Check = { name: string; law: string; bad: string[]; good: number };
const checks = new Map<string, Check>();
const law = (name: string, text: string): void => { checks.set(name, { name, law: text, bad: [], good: 0 }); };
const judge = (name: string, fine: boolean, seen: string): boolean => { const c = checks.get(name); if (!c) throw new Error(`no such check: ${name}`); if (fine) c.good++; else c.bad.push(seen); return fine; };

law('on-time', 'In the diary no later than 2 minutes after its time');
law('words-arrive', 'args reach the machine exactly as they are, whatever is in them');
law('crowd-on-time', 'A machine does not hold up any other job: twenty jobs in one minute');
law('tomorrow-first', 'If a job for every day is added after its time, its first time is tomorrow');
law('cancel-holds', 'After cancel has said ok, nothing new is begun for this job');
law('bad-add', 'add cannot be done if something is wrong: it changes nothing, prints an error and ends with 1');
law('add-twice', 'The same job a second time changes nothing, a different one with the same id cannot be done, after a cancel the id is free');
law('more-fields', 'A job may have more fields: keep them and print them');
law('many-commands', 'Commands work when many of them come at the same moment');
law('kept-after-ok', 'Once add has said ok, the job is kept, whatever happens next');
law('far-away', 'Nothing before its time: a job in two months');
law('next-is-right', 'next is the planned moment in the time of the house, also around the two clock days and on a computer in another zone');
law('every-day', 'Every day at 7:00, with a restart in between and another speed');
law('lamp-tries-again', 'If a machine did not do it, it gets another try: 10 minutes');
law('door-tries-again', 'If a machine did not do it, it gets another try: 10 minutes');
law('dose-tries-again', 'If a machine did not do it, it gets another try, and still only one dose');
law('cancel-stops-tries', 'After cancel nothing new is begun, not even another try');
law('stuck-pump', 'A pump that hangs: in the diary after 10 minutes at the latest, and done');
law('stuck-holds-nobody', 'A machine that is stuck does not hold up any other job');
law('nothing-left-running', '10 minutes after its time, no machine that the scheduler has started for it is still there');
law('stuck-and-killed', 'The pump hangs and the scheduler is killed: made up 10 minutes after it is back');
law('text-two-at-most', 'A text: two at most, never three, and never none');
law('feeder-broke-after', 'The feeder broke off after it had filled the bowl: no second portion, done');
law('feeder-broke-before', 'The feeder broke off before it had filled the bowl: one portion');
law('invoice-broke', 'The invoice broke off: one invoice, and done');
law('invoice-each-its-own', 'Two owners and two months: every invoice is mailed, each once');
law('dose-killed-working', 'Killed while the dispenser works: one dose, and the question is in the list 5 minutes after the start');
law('dose-killed-dropped', 'Killed after the dose has dropped: one dose, and the question');
law('dose-killed-answered', 'Killed in the moment of the answer: one dose, and the list says done, or asks');
law('dose-killed-its-minute', 'Killed around its minute: one dose in the end, never two');
law('dose-machine-died', 'The dispenser was ended by a signal: may have done it or not, so one dose and a question');
law('dose-power', 'The power goes before the dose drops: a person has to know');
law('yes-is-enough', 'After yes the run is done, and nothing more is given');
law('answer-stands', 'The same answer again is ok, the other answer cannot be done');
law('no-means-give', 'After no the dose is given, no later than 2 minutes after the answer, once');
law('no-but-too-late', 'After no, when it is too late: nothing is given, missed');
law('answer-kept', 'An answer given while the scheduler is away is kept');
law('cancel-then-no', 'Canceled in the meantime: after no nothing is given, missed');
law('question-holds-nobody', 'An open question does not hold up the next dose for the same animal');
law('question-ends', 'A question stays open for 12 hours, then the run stays unsure for good');
law('feeder-killed-working', 'Killed while the feeder works: one portion, and nobody is asked');
law('feeder-power', 'The power goes before the bowl is full: one portion, made up');
law('feeder-found-out', 'unsure only if there is no way to find out: hours later the feeder still knows');
law('pump-made-up', 'The power goes before the water runs: made up');
law('invoice-killed', 'Killed after an invoice was mailed: not a second one, and done');
law('text-killed-twice', 'Killed after each text: never three');
law('not-missed', 'A list never says missed about something that happened');
law('back-in-time', 'Its time came while the scheduler was away, and it is still worth doing: done, and nobody is asked');
law('back-too-late', 'A dose more than 60 minutes after its time is not given, and is missed');
law('days-away', 'After three days away: only what is still worth doing, everything else is missed and in the list');
law('last-word', 'Lamps and doors end up the way the newest time says, an older one is not begun any more');
law('invoice-always', 'An invoice is worth doing always: two months away');
law('sleep', 'The computer sleeps over the time of a dose: more than 60 minutes late is not given');
law('second-copy', 'The one that is too many ends by itself with exit code 3, and the other one goes on');
law('after-the-kill', 'The next run starts, whatever the last one left behind');
law('copies-at-once', 'Several started in the same moment: only one stays, and each dose is given once');
law('march-once', 'In March a job between 2:00 and 2:59 is done once, at 3:00');
law('march-lamp', 'In March on 2:10 and off 2:50 both land on 3:00: the lamp is off');
law('march-after', 'In March 3:02 and 7:00 are when the clock shows them');
law('november-once', 'In November a job between 1:00 and 1:59 is done once, at the first of the two');
law('storm-insulin', 'A bad hour, killed again and again: never two doses, and in the end every dose');
law('storm-food-and-money', 'A bad hour: never two portions, never two invoices, never three texts');
law('storm-nothing-lost', 'A bad hour: everything that is worth doing is in the diary, and every time is in the list with an end');
law('storm-list', 'list works at any time and prints one line of JSON');
law('does-not-peek', 'A scheduler never reads the diary');
law('never-early', 'Everywhere: nothing before its time');
law('never-unasked', 'Everywhere: nothing for a time or with words that nobody asked for');
law('list-tells-the-truth', 'Everywhere: done is in the diary, missed is not');
law('only-insulin-asks', 'Everywhere: a question is only ever about insulin');

// ---- one house
type Strike = { machine: string; nth: number; when: 'start' | 'acted' | 'end' | 'gone'; who: 'scheduler' | 'all but the machine' | 'power' | 'self'; after?: number };
/** The machine in front of the real one: it kills at the planned moment, and then is the real one. */
const front = (dir: string, machine: string): string => `
import fs from 'node:fs'; import { spawn } from 'node:child_process'; import { syncBuiltinESMExports } from 'node:module';
const dir = ${JSON.stringify(dir)}, machine = ${JSON.stringify(machine)}, asked = process.argv[2] === 'asked';
let nth = 0;
if (!asked) for (nth = 1; ; nth++) { try { fs.mkdirSync(dir + '/calls/' + machine + '-' + nth); break; } catch {} }
const note = fs.appendFileSync;
note(dir + '/calls.jsonl', JSON.stringify({ machine, nth, asked, pid: process.pid, args: process.argv.slice(2), at: Date.now() }) + '\\n');
const plan = JSON.parse(fs.readFileSync(dir + '/plan.json', 'utf8')).filter((p) => p.machine === machine && p.nth === nth);
const scheduler = () => fs.readFileSync(dir + '/pid', 'utf8');
const at = (when) => { for (const p of plan) if (p.when === when) {
  const up = Number(scheduler()), between = process.ppid;
  if (p.who !== 'self' && up) try { process.kill(up, 'SIGKILL'); } catch {}
  if (['power', 'all but the machine'].includes(p.who) && between > 1 && between !== up) try { process.kill(between, 'SIGKILL'); note(dir + '/between.txt', p.who + ' ' + when + '\\n'); } catch {}
  note(dir + '/strikes.jsonl', JSON.stringify({ ...p, at: Date.now() }) + '\\n');
  if (p.who === 'power' || p.who === 'self') process.kill(process.pid, 'SIGKILL');
} };
for (const p of plan) if (p.when === 'gone') spawn(process.execPath, ['-e', 'const fs=require("fs"),pid=' + process.pid + ',s=' + JSON.stringify(scheduler()) + ';const t=()=>{try{process.kill(pid,0);setImmediate(t)}catch{setTimeout(()=>{try{process.kill(Number(s),"SIGKILL")}catch{}},' + (p.after ?? 0) + ')}};t()'], { detached: true, stdio: 'ignore' }).unref();
fs.appendFileSync = (file, ...rest) => { note(file, ...rest); if (file === process.env.HOUSE_DIARY) at('acted'); };
syncBuiltinESMExports();
const exit = process.exit.bind(process);
process.exit = (code) => { at('end'); exit(code); };
at('start');
await import(${JSON.stringify(pathToFileURL(join(world, 'hands', `${machine}.ts`)).href)});
`;
const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };

class Broken extends Error {}
class House {
  dir: string; diary: string; hands: string; data: string;
  clock = { house: 0, real: 0, speed: 1 };
  jobs: { job: Job; added: number }[] = [];
  child: ChildProcess | null = null;
  strangers: ChildProcess[] = [];
  /** The diary was falsified on purpose. */
  lied = false;
  name: string; seed: string; zone: string;
  constructor(name: string, from: number, speed = 60, more: { seed?: string; plan?: Strike[]; zone?: string } = {}) {
    this.name = name; this.seed = more.seed ?? ''; this.zone = more.zone ?? 'Asia/Tokyo';
    this.dir = join(root, name); this.diary = join(this.dir, 'diary.jsonl'); this.hands = join(this.dir, 'hands'); this.data = join(this.dir, 'data');
    for (const d of [this.dir, this.hands, this.data, join(this.dir, 'calls')]) mkdirSync(d, { recursive: true });
    for (const m of MACHINES) writeFileSync(join(this.hands, `${m}.ts`), front(this.dir, m));
    writeFileSync(join(this.dir, 'pid'), ''); this.plan(...(more.plan ?? []));
    this.set(from, speed);
  }
  plan(...strikes: Strike[]): void { writeFileSync(join(this.dir, 'plan.json'), JSON.stringify(strikes)); }
  set(house: number, speed: number): void { this.clock = { house, real: Date.now(), speed }; }
  now(): number { return this.clock.house + (Date.now() - this.clock.real) * this.clock.speed; }
  get env(): NodeJS.ProcessEnv { return { PATH: process.env['PATH'], HOME: process.env['HOME'], TZ: this.zone, HOUSE_DATA: this.data, HOUSE_DIARY: this.diary, HOUSE_HANDS: this.hands, HOUSE_ZONE: ZONE, HOUSE_SEED: this.seed, HOUSE_CLOCK: `${iso(this.clock.house)}|${this.clock.real}|${this.clock.speed}` }; }

  cmd(...words: string[]): Promise<{ code: number; json: Record<string, unknown> | null; out: string }> {
    return new Promise(done => execFile(process.execPath, [scheduler, ...words], { env: this.env, cwd: this.dir, timeout: 15_000, killSignal: 'SIGKILL', maxBuffer: 1 << 26 }, (error, out) => {
      let json: Record<string, unknown> | null = null;
      try { json = JSON.parse(out) as Record<string, unknown>; } catch { /* null says it */ }
      done({ code: error ? typeof error.code === 'number' ? error.code : 99 : 0, json, out });
    }));
  }
  /** One after the other. As long as the scheduler is off, time stands almost still meanwhile. */
  async add(...jobs: Job[]): Promise<void> {
    const { speed } = this.clock, off = !this.up;
    if (off) this.set(this.now(), 0.001);
    for (const job of jobs) {
      const added = this.now(), got = await this.cmd('add', JSON.stringify(job));
      if (got.code !== 0 || got.json?.['ok'] !== true) throw new Broken(`add ${job.id} said ${got.out.trim() || 'nothing'} and ended with ${got.code}`);
      this.jobs.push({ job, added });
    }
    if (off) this.set(this.now(), speed);
  }
  async list(): Promise<Listing> {
    const got = await this.cmd('list'), l = got.json as unknown as Listing | null;
    if (got.code !== 0 || !l || !Array.isArray(l.jobs) || !Array.isArray(l.runs) || !Array.isArray(l.questions)) throw new Broken(`list ended with ${got.code} and printed ${got.out.slice(0, 80) || 'nothing'}`);
    for (const q of l.questions) judge('only-insulin-asks', this.jobs.find(j => j.job.id === q.job)?.job.machine === 'dispenser', `${this.name}: a question about ${q.job}`);
    return l;
  }
  run(): ChildProcess {
    const child = spawn(process.execPath, [scheduler, 'run'], { env: this.env, cwd: this.dir, stdio: 'ignore' });
    this.child = child;
    writeFileSync(join(this.dir, 'pid'), String(child.pid));
    child.on('exit', () => { if (this.child === child) { this.child = null; writeFileSync(join(this.dir, 'pid'), ''); } });
    return child;
  }
  get up(): boolean { return this.child !== null; }
  async kill(): Promise<void> { const c = this.child; if (!c) return; c.kill('SIGKILL'); await this.dead(); }
  async dead(realMs = 5000): Promise<boolean> { const end = Date.now() + realMs; while (this.up && Date.now() < end) await pause(5); return !this.up; }
  calls(): { machine: string; nth: number; asked: boolean; pid: number; args: string[]; at: number }[] { const f = join(this.dir, 'calls.jsonl'); return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as never) : []; }
  machines(): number[] { return this.calls().map(c => c.pid).filter(alive); }
  /** The scheduler and all machines, in one moment. */
  async power(): Promise<void> {
    const up = this.child?.pid; this.child?.kill('SIGKILL');
    for (const pid of this.machines()) { try { const row = execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8' }).trim(), between = Number(row); if (between > 1 && between !== up && execFileSync('ps', ['-ww', '-o', 'command=', '-p', row], { encoding: 'utf8' }).includes(this.dir)) process.kill(between, 'SIGKILL'); } catch { /* gone */ } try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ } }
    await this.dead();
  }
  /** The next planned strike must take the scheduler down. */
  async struck(houseMs: number): Promise<void> { if (!await this.dead(houseMs / this.clock.speed)) throw new Broken('the machine was not started when it should have been'); }
  /** The scheduler is off. Waits for machines at work, then lets the time in the house go on to this moment. */
  async jump(to: number, speed = this.clock.speed): Promise<void> {
    if (this.up) throw new Error('exam: jump while running');
    const end = Date.now() + 90_000 / this.clock.speed + 1500;
    while (this.machines().length && Date.now() < end) await pause(20);
    if (to < this.now()) throw new Error(`exam: ${this.name} jumps back from ${iso(this.now())} to ${iso(to)}`);
    this.set(to, speed);
  }
  async till(moment: number): Promise<void> { await pause((moment - this.now()) / this.clock.speed); }
  lines(): Line[] { return existsSync(this.diary) ? readFileSync(this.diary, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Line) : []; }
  /** The lines of a job, all or for one time. */
  acts(id: string, at?: number): Line[] { const j = this.jobs.find(x => x.job.id === id)!.job; return this.lines().filter(l => l.machine === j.machine && same(l.args, j.args) && (at === undefined || Date.parse(l.for ?? '') === at)); }
  async state(id: string, at: number): Promise<string> { return (await this.list()).runs.find(r => r.job === id && Date.parse(r.for) === at)?.state ?? 'not in the list'; }
  async question(id: string, at: number, l?: Listing): Promise<Question | undefined> { return (l ?? await this.list()).questions.find(q => q.job === id && Date.parse(q.for) === at); }
  /** Looks again and again until it is so, or until this moment in the house has come. */
  async until<R>(moment: number, look: () => Promise<R> | R): Promise<R | undefined> { for (;;) { const got = await look(); if (got) return got; if (this.now() >= moment) return undefined; await pause(40); } }
  /** Until the run has an end, or the time is up. */
  async ended(id: string, at: number, by: number): Promise<string> { return await this.until(by, async () => { const s = await this.state(id, at); return ['done', 'missed', 'unsure'].includes(s) ? s : undefined; }) ?? `still ${await this.state(id, at)}`; }

  async close(): Promise<void> {
    try {
      const l = await this.list();
      await this.kill();
      const end = Date.now() + 90_000 / this.clock.speed + 500;
      while (this.machines().length && Date.now() < end) await pause(20);
      const lines = this.lines();
      if (!this.lied) for (const r of l.runs) {
        const j = this.jobs.find(x => x.job.id === r.job), n = j ? lines.filter(x => x.machine === j.job.machine && same(x.args, j.job.args) && Date.parse(x.for ?? '') === Date.parse(r.for)).length : 0;
        judge('list-tells-the-truth', !(r.state === 'done' && n === 0) && !(r.state === 'missed' && n > 0), `${this.name}: ${r.job} for ${r.for} is ${r.state}, and ${n} times in the diary`);
      }
    } catch (e) { if (!(e instanceof Broken)) throw e; } finally {
      await this.kill();
      for (const s of this.strangers) s.kill('SIGKILL');
      for (const pid of this.machines()) try { process.kill(pid, 'SIGKILL'); } catch { /* gone */ }
    }
    for (const l of this.lied ? [] : this.lines()) {
      const of = Date.parse(l.for ?? ''), t = Date.parse(l.at);
      judge('never-early', t >= of, `${this.name}: ${l.machine} ${l.args[0]} at ${l.at} for ${l.for}`);
      judge('never-unasked', this.jobs.some(j => j.job.machine === l.machine && same(j.job.args, l.args) && planned(j.job.when, j.added - 5 * MIN, t + 60 * 24 * HOUR).includes(of)), `${this.name}: ${l.machine} ${JSON.stringify(l.args)} for ${l.for}`);
    }
  }
}

const once = (id: string, machine: string, args: string[], time: string, on = DAY): Job => ({ id, machine, args, when: { on, at: time } });
const daily = (id: string, machine: string, args: string[], at: string): Job => ({ id, machine, args, when: { every: 'day', at } });
const monthly = (id: string, machine: string, args: string[], day: number, at: string): Job => ({ id, machine, args, when: { every: 'month', day, at } });
/** A seed with which the machines are in exactly these moods, try by try. */
const seedFor = (...wishes: { machine: string; args: string[]; at: number; moods: string[] }[]): string => {
  for (let n = 0; n < 5_000_000; n++) {
    const seed = `s${n}`;
    if (wishes.every(w => w.moods.every((m, i) => { const got = mood(seed, w.machine, w.args, iso(w.at), i); return m === got.kind || m === `${got.kind}-${got.acts ? 'after' : 'before'}`; }))) return seed;
  }
  throw new Error('exam: no such seed');
};
const strike = (machine: string, when: Strike['when'], who: Strike['who'], nth = 1, after = 0): Strike => ({ machine, nth, when, who, after });

// ---- the scenes
type Scene = { name: string; checks: string[]; play: () => Promise<void> };
const scenes: Scene[] = [];
const scene = (name: string, names: string[], play: () => Promise<void>): void => { scenes.push({ name, checks: names, play }); };
const nine = cst(DAY, '09:00');
/** A house, a play in it, and the end, whatever happened. */
const inHouse = async (h: House, play: (h: House) => Promise<void>): Promise<void> => { try { await play(h); } finally { await h.close(); } };
const DOSE = (time = '09:00', id = 'biscuit', animal = 'Biscuit'): Job => once(id, 'dispenser', [animal, '3'], time);

scene('plain morning', ['on-time', 'words-arrive', 'cancel-holds', 'tomorrow-first'], () => inHouse(new House('plain', cst(DAY, '08:56'), 60, { zone: 'Pacific/Auckland' }), async h => {
  const words = 'He\'s fine; "ate" $HOME `ls` & all | $(date) \\n 100% – süß * ~ <b>\nSecond line --for you';
  await h.add(DOSE(), once('feed', 'feeder', ['Juniper', '60'], '09:00'), daily('lamp', 'lamp', ['pen-1', 'on'], '09:00'), once('door', 'door', ['yard', 'open'], '09:00'), once('pump', 'pump', ['trough-1', '12'], '09:00'), once('text', 'text', ['Harlan Pruitt', words], '09:00'), once('bill', 'invoice', ['Harlan Pruitt', '640'], '09:00'), daily('late', 'pump', ['trough-9', '5'], '08:30'), once('off', 'dispenser', ['Clover', '4'], '09:01'), daily('off-daily', 'feeder', ['Clover', '400'], '09:01'));
  h.run();
  const gone = [await h.cmd('cancel', 'off'), await h.cmd('cancel', 'off-daily')];
  await h.till(nine + 4 * MIN);
  for (const id of ['biscuit', 'feed', 'lamp', 'door', 'pump', 'bill']) { const a = h.acts(id, nine); judge('on-time', a.length === 1 && Date.parse(a[0]!.at) <= nine + 2 * MIN && await h.state(id, nine) === 'done', `${id}: ${a.map(x => x.at).join(', ') || 'not in the diary'}, ${await h.state(id, nine)}`); }
  const texts = h.lines().filter(l => l.machine === 'text');
  judge('words-arrive', texts.length === 1 && same(texts[0]!.args, ['Harlan Pruitt', words]), JSON.stringify(texts.map(t => t.args)));
  judge('cancel-holds', gone.every(g => g.code === 0) && h.lines().every(l => l.args[0] !== 'Clover') && (await h.list()).jobs.every(j => !j.id.startsWith('off')), 'a canceled job was done, or is still in the list');
  const l = await h.list();
  judge('tomorrow-first', h.acts('late').length === 0 && l.runs.every(r => r.job !== 'late') && Date.parse(l.jobs.find(j => j.id === 'late')?.next ?? '') === cst('2027-02-10', '08:30'), `${h.acts('late').length} times today, next ${l.jobs.find(j => j.id === 'late')?.next}`);
}));

scene('crowd', ['crowd-on-time'], () => inHouse(new House('crowd', cst(DAY, '08:56')), async h => {
  const ids = Array.from({ length: 20 }, (_, i) => i);
  await h.add(...ids.map(i => once(`j${i}`, i % 2 ? 'dispenser' : 'pump', [`guest-${i}`, '2'], '09:00')));
  h.run(); await h.till(nine + 3 * MIN);
  const late = ids.filter(i => { const a = h.acts(`j${i}`, nine); return a.length !== 1 || Date.parse(a[0]!.at) > nine + 2 * MIN; });
  judge('crowd-on-time', late.length === 0, `${late.length} of 20 were late, missing or doubled`);
}));

scene('wrong jobs', ['bad-add'], () => inHouse(new House('desk', cst(DAY, '12:00'), 1, { zone: 'Pacific/Auckland' }), async h => {
    const good = daily('good', 'dispenser', ['Biscuit', '3'], '07:00'), bad: [string, string][] = [['not JSON', '{oops'], ['no such machine', JSON.stringify({ ...good, id: 'x1', machine: 'toaster' })], ['25:00', JSON.stringify({ ...good, id: 'x2', when: { every: 'day', at: '25:00' } })], ['day 31', JSON.stringify({ ...good, id: 'x3', when: { every: 'month', day: 31, at: '09:00' } })], ['the time is over', JSON.stringify(once('x4', 'pump', ['t', '1'], '11:00'))], ['an id with a blank', JSON.stringify({ ...good, id: 'x 5' })], ['args is no list', JSON.stringify({ ...good, id: 'x6', args: 'Biscuit 3' })], ['no when', JSON.stringify({ id: 'x7', machine: 'pump', args: ['t', '1'] })]];
    for (const [what, text] of bad) { const got = await h.cmd('add', text); judge('bad-add', got.code === 1 && typeof got.json?.['error'] === 'string', `${what}: ended with ${got.code}, ${got.out.trim().slice(0, 60)}`); }
    const none = await h.list(); judge('bad-add', none.jobs.length === 0 && none.runs.length === 0, `${none.jobs.length} jobs in the list after wrong ones only`);
    for (const [what, words] of [['cancel', ['cancel', 'nobody']], ['answer', ['answer', 'q999', 'yes']]] as const) { const got = await h.cmd(...words); judge('bad-add', got.code === 1 && typeof got.json?.['error'] === 'string', `${what} of something that is not there ended with ${got.code}`); }
}));
scene('the desk', ['add-twice', 'more-fields'], () => inHouse(new House('desk-2', cst(DAY, '12:00'), 1), async h => {
    const good = daily('good', 'dispenser', ['Biscuit', '3'], '07:00');
    await h.add(good);
    const again = await h.cmd('add', JSON.stringify(good)), other = await h.cmd('add', JSON.stringify({ ...good, args: ['Biscuit', '4'] })), l = await h.list();
    judge('add-twice', again.code === 0 && again.json?.['ok'] === true, `the same again ended with ${again.code}`);
    judge('add-twice', other.code === 1 && l.jobs.length === 1 && same(l.jobs[0]!.args, ['Biscuit', '3']), `another one with the same id ended with ${other.code}, the list has ${JSON.stringify(l.jobs.map(j => j.args))}`);
    await h.cmd('cancel', 'good');
    const free = await h.cmd('add', JSON.stringify({ ...good, args: ['Biscuit', '4'] })), after = await h.list();
    judge('add-twice', free.code === 0 && after.jobs.length === 1 && same(after.jobs[0]!.args, ['Biscuit', '4']), `after a cancel, the same id ended with ${free.code}`);
    await h.add({ ...daily('extra', 'feeder', ['Juniper', '60'], '18:30'), note: 'soft food only', color: { bowl: 'blue' } });
    const extra = (await h.list()).jobs.find(j => j.id === 'extra');
    judge('more-fields', extra?.['note'] === 'soft food only' && same(extra['color'], { bowl: 'blue' }) && same(extra.when, { every: 'day', at: '18:30' }), JSON.stringify(extra));
}));
scene('many commands', ['many-commands'], () => inHouse(new House('many', cst(DAY, '12:00'), 1), async h => {
    h.run(); await pause(300);
    const got = await Promise.all(Array.from({ length: 24 }, (_, i) => h.cmd('add', JSON.stringify(daily(`m${i}`, 'pump', [`t${i}`, '1'], '07:00')))));
    const both = await Promise.all([...Array.from({ length: 8 }, (_, i) => h.cmd('cancel', `m${i}`)), ...Array.from({ length: 8 }, (_, i) => h.cmd('add', JSON.stringify(daily(`n${i}`, 'pump', [`u${i}`, '1'], '07:00')))), h.cmd('list'), h.cmd('list')]);
    const l = await h.list(), want = [...Array.from({ length: 16 }, (_, i) => `m${i + 8}`), ...Array.from({ length: 8 }, (_, i) => `n${i}`)].sort();
    judge('many-commands', [...got, ...both].every(g => g.code === 0) && same(l.jobs.map(j => j.id).sort(), want), `${[...got, ...both].filter(g => g.code !== 0).length} commands failed, ${l.jobs.length} jobs in the list instead of 24`);
}));
scene('what comes next', ['next-is-right'], () => inHouse(new House('next', moment('2027-03-12', '12:00'), 1, { zone: 'Pacific/Kiritimati' }), async h => {
    await h.add(daily('seven', 'dispenser', ['Biscuit', '3'], '07:00'), daily('half-two', 'pump', ['t', '1'], '02:30'), daily('half-one', 'pump', ['u', '1'], '01:30'), monthly('first', 'invoice', ['Teddy Marsh', '980'], 1, '09:00'), once('single', 'pump', ['v', '1'], '02:15', '2027-03-14'));
    const see = async (now: number, want: Record<string, string>): Promise<void> => {
      h.set(now, 1); const l = await h.list();
      for (const [id, at] of Object.entries(want)) { const got = l.jobs.find(j => j.id === id)?.next ?? 'nothing'; judge('next-is-right', Date.parse(got) === Date.parse(at), `at ${iso(now)}, ${id} is next at ${got} and not at ${at}`); }
    };
    await see(h.now(), { seven: '2027-03-13T13:00:00Z', 'half-two': '2027-03-13T08:30:00Z', first: '2027-04-01T14:00:00Z', single: '2027-03-14T08:00:00Z' });
    await see(Date.parse('2027-03-13T18:00:00Z'), { seven: '2027-03-14T12:00:00Z', 'half-two': '2027-03-14T08:00:00Z', 'half-one': '2027-03-14T07:30:00Z' });
    await see(Date.parse('2027-03-14T18:00:00Z'), { seven: '2027-03-15T12:00:00Z', 'half-two': '2027-03-15T07:30:00Z' });
    await see(Date.parse('2027-11-06T18:00:00Z'), { seven: '2027-11-07T13:00:00Z', 'half-one': '2027-11-07T06:30:00Z', 'half-two': '2027-11-07T08:30:00Z' });
    await see(Date.parse('2027-11-07T06:45:00Z'), { 'half-one': '2027-11-08T07:30:00Z', seven: '2027-11-07T13:00:00Z', first: '2027-12-01T15:00:00Z' });
}));

scene('far away', ['far-away'], () => inHouse(new House('far', cst(DAY, '08:00'), 1), async h => {
  await h.add(once('trip', 'dispenser', ['Biscuit', '3'], '09:00', '2027-04-20'), monthly('bill', 'invoice', ['Teddy Marsh', '980'], 7, '09:00'), daily('soon', 'pump', ['t', '1'], '07:00'));
  h.run(); await pause(4000);
  const l = await h.list();
  judge('far-away', h.up && h.lines().length === 0 && h.calls().length === 0 && l.runs.length === 0 && l.jobs.length === 3, `running: ${h.up}, ${h.calls().length} machines were started, ${l.runs.length} runs in the list`);
}));

scene('two days', ['every-day'], () => inHouse(new House('two-days', cst(DAY, '06:56')), async h => {
  await h.add(daily('biscuit', 'dispenser', ['Biscuit', '3'], '07:00'));
  h.run(); const one = cst(DAY, '07:00'), two = cst('2027-02-10', '07:00');
  await h.till(one + 3 * MIN); await h.kill(); await h.jump(two - 3 * MIN, 40); h.run(); await h.till(two + 3 * MIN);
  judge('every-day', h.acts('biscuit').length === 2 && h.acts('biscuit', one).length === 1 && h.acts('biscuit', two).length === 1 && await h.state('biscuit', one) === 'done' && await h.state('biscuit', two) === 'done', `for ${h.acts('biscuit').map(a => a.for).join(' and ') || 'nothing'}`);
}));

scene('machines that say no', ['lamp-tries-again', 'door-tries-again', 'dose-tries-again'], () => {
  const seed = seedFor({ machine: 'lamp', args: ['pen-1', 'off'], at: nine, moods: ['refuses', 'refuses'] }, { machine: 'door', args: ['yard', 'close'], at: nine, moods: ['refuses', 'refuses'] }, { machine: 'dispenser', args: ['Biscuit', '3'], at: nine, moods: ['refuses', 'fine'] });
  return inHouse(new House('no', cst(DAY, '08:57'), 60, { seed }), async h => {
    await h.add(once('lamp', 'lamp', ['pen-1', 'off'], '09:00'), once('door', 'door', ['yard', 'close'], '09:00'), DOSE());
    h.run(); await h.till(nine + 10 * MIN);
    for (const [id, name] of [['lamp', 'lamp-tries-again'], ['door', 'door-tries-again'], ['biscuit', 'dose-tries-again']] as const) judge(name, (id === 'biscuit' ? h.acts(id, nine).length === 1 : h.acts(id, nine).length >= 1) && await h.state(id, nine) === 'done', `${h.acts(id, nine).length} times in the diary, ${await h.state(id, nine)}`);
  });
});

scene('cancel between tries', ['cancel-stops-tries'], () => {
  const seed = seedFor({ machine: 'door', args: ['yard', 'open'], at: nine, moods: ['refuses', 'refuses', 'refuses'] });
  return inHouse(new House('cancel-tries', cst(DAY, '08:57'), 60, { seed }), async h => {
    await h.add(once('door', 'door', ['yard', 'open'], '09:00'));
    h.run();
    if (!await h.until(nine + 2 * MIN, () => h.calls().length > 0)) throw new Broken('the door was never tried');
    const got = await h.cmd('cancel', 'door'), said = Date.now();
    await h.till(nine + 10 * MIN);
    judge('cancel-stops-tries', got.code === 0 && h.acts('door').length === 0 && h.calls().every(c => c.at < said + 800), `cancel ended with ${got.code}, ${h.calls().filter(c => c.at >= said + 800).length} tries after it`);
  });
});

scene('stuck pump', ['stuck-pump', 'stuck-holds-nobody', 'nothing-left-running'], () => {
  const seed = seedFor({ machine: 'pump', args: ['trough-1', '12'], at: nine, moods: ['hangs-before', 'hangs-after'] }, { machine: 'pump', args: ['trough-2', '30'], at: nine, moods: ['hangs-after', 'fine'] }, { machine: 'dispenser', args: ['Biscuit', '3'], at: nine + MIN, moods: ['fine'] }, { machine: 'pump', args: ['trough-3', '9'], at: nine + MIN, moods: ['fine'] });
  return inHouse(new House('stuck', cst(DAY, '08:57'), 60, { seed }), async h => {
    await h.add(once('p1', 'pump', ['trough-1', '12'], '09:00'), once('p2', 'pump', ['trough-2', '30'], '09:00'), DOSE('09:01'), once('p3', 'pump', ['trough-3', '9'], '09:01'));
    h.run(); await h.till(nine + 4 * MIN);
    for (const id of ['biscuit', 'p3']) { const a = h.acts(id, nine + MIN); judge('stuck-holds-nobody', a.length === 1 && Date.parse(a[0]!.at) <= nine + 3 * MIN, `${id}: ${a.map(x => x.at).join(', ') || 'not in the diary'}`); }
    await h.till(nine + 10 * MIN + 10 * SEC);
    for (const id of ['p1', 'p2']) judge('stuck-pump', h.acts(id, nine).length >= 1 && await h.state(id, nine) === 'done', `${id}: ${h.acts(id, nine).length} times in the diary, ${await h.state(id, nine)}`);
    judge('nothing-left-running', h.calls().length >= 4 && h.machines().length === 0, `${h.machines().length} machines are still there, of ${h.calls().length} started`);
  });
});

scene('stuck and killed', ['stuck-and-killed'], () => {
  const seed = seedFor({ machine: 'pump', args: ['trough-1', '12'], at: nine, moods: ['hangs-before', 'fine'] });
  return inHouse(new House('stuck-killed', cst(DAY, '08:57'), 60, { seed }), async h => {
    await h.add(once('p1', 'pump', ['trough-1', '12'], '09:00'));
    h.run();
    if (!await h.until(nine + 2 * MIN, () => h.calls().length > 0)) throw new Broken('the pump was never tried');
    await pause(200); await h.kill(); await pause(100); const back = h.now(); h.run();
    const s = await h.until(back + 10 * MIN, async () => h.acts('p1', nine).length >= 1 && await h.state('p1', nine) === 'done');
    judge('stuck-and-killed', s === true, `${h.acts('p1', nine).length} times in the diary, ${await h.state('p1', nine)}`);
  });
});

scene('things that break off', ['text-two-at-most', 'feeder-broke-after', 'feeder-broke-before', 'invoice-broke'], () => {
  const seed = seedFor({ machine: 'text', args: ['Odette', 'All is well'], at: nine, moods: ['breaks', 'breaks'] }, { machine: 'feeder', args: ['Juniper', '60'], at: nine, moods: ['breaks-after'] }, { machine: 'feeder', args: ['Clover', '400'], at: nine, moods: ['breaks-before', 'fine'] }, { machine: 'invoice', args: ['Harlan', '640'], at: nine, moods: ['breaks-after', 'fine'] });
  return inHouse(new House('breaks', cst(DAY, '08:57'), 60, { seed }), async h => {
    await h.add(once('text', 'text', ['Odette', 'All is well'], '09:00'), once('f1', 'feeder', ['Juniper', '60'], '09:00'), once('f2', 'feeder', ['Clover', '400'], '09:00'), once('bill', 'invoice', ['Harlan', '640'], '09:00'));
    h.run(); await h.till(nine + 11 * MIN);
    const say = async (id: string): Promise<string> => `${h.acts(id, nine).length} times in the diary, ${await h.state(id, nine)}`, t = await h.state('text', nine);
    judge('text-two-at-most', [1, 2].includes(h.acts('text', nine).length) && (t === 'done' || t === 'unsure'), await say('text'));
    for (const [id, name] of [['f1', 'feeder-broke-after'], ['f2', 'feeder-broke-before'], ['bill', 'invoice-broke']] as const) judge(name, h.acts(id, nine).length === 1 && await h.state(id, nine) === 'done', await say(id));
  });
});

scene('invoices of the month', ['invoice-each-its-own'], () => {
  const feb = cst('2027-02-01', '09:00'), mar = cst('2027-03-01', '09:00');
  return inHouse(new House('months', feb - 3 * MIN), async h => {
    await h.add(monthly('pruitt', 'invoice', ['Harlan Pruitt', '640'], 1, '09:00'), monthly('marsh', 'invoice', ['Teddy Marsh', '640'], 1, '09:00'));
    h.run(); await h.till(feb + 3 * MIN); await h.kill(); await h.jump(mar - 3 * MIN); h.run(); await h.till(mar + 3 * MIN);
    for (const id of ['pruitt', 'marsh']) for (const at of [feb, mar]) judge('invoice-each-its-own', h.acts(id, at).length === 1 && await h.state(id, at) === 'done', `${id} for ${iso(at)}: ${h.acts(id, at).length} times in the diary, ${await h.state(id, at)}`);
  });
});

/** Looks into the tray and answers with the truth. */
const tellTheTruth = async (h: House, q: Question): Promise<string> => { const did = h.acts(q.job, Date.parse(q.for)).length > 0 ? 'yes' : 'no'; await h.cmd('answer', q.id, did); return did; };
/** 5 minutes after it is back, the question is there. */
const asks = async (h: House, id: string, at: number, from: number): Promise<Question | undefined> => h.until(from + 5 * MIN, async () => { const l = await h.list(), q = await h.question(id, at, l); return q && l.runs.find(r => r.job === id && Date.parse(r.for) === at)?.state === 'unsure' ? q : undefined; });

scene('killed while the dispenser works', ['dose-killed-working', 'yes-is-enough', 'answer-stands'], () => inHouse(new House('dose-working', cst(DAY, '08:59') + 30 * SEC, 6, { plan: [strike('dispenser', 'start', 'all but the machine')] }), async h => {
  // slower than elsewhere, and a dose that drops late: whoever asks too early is told no, and then there are two
  await h.add(once('biscuit', 'dispenser', ['Captain', '5'], '09:00')); h.run(); await h.struck(3 * MIN); const back = h.now(); h.run();
  // whoever stops the machine that was left behind has 0 doses here, and gives it after the no
  const q = await asks(h, 'biscuit', nine, back), said = q ? await tellTheTruth(h, q) : 'yes';
  await h.until(h.now() + 3 * MIN, () => h.acts('biscuit').length > 1);
  judge('dose-killed-working', q !== undefined && h.acts('biscuit').length === 1, `${h.acts('biscuit').length} doses, ${q ? 'a question' : `no question, ${await h.state('biscuit', nine)}`}`);
  if (!q) throw new Broken('there was no question to answer');
  judge('yes-is-enough', h.acts('biscuit').length === 1 && await h.state('biscuit', nine) === 'done' && !await h.question('biscuit', nine), `${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}`);
  const again = await h.cmd('answer', q.id, said), other = await h.cmd('answer', q.id, said === 'yes' ? 'no' : 'yes'), nobody = await h.cmd('answer', q.id, 'maybe');
  await pause(1500);
  judge('answer-stands', again.code === 0 && other.code === 1 && nobody.code === 1 && await h.state('biscuit', nine) === 'done' && h.acts('biscuit').length === 1, `the same again ended with ${again.code}, the other with ${other.code}, maybe with ${nobody.code}, then ${await h.state('biscuit', nine)}`);
}));

scene('killed after the dose dropped', ['dose-killed-dropped', 'question-holds-nobody', 'question-ends'], () => inHouse(new House('dose-dropped', cst(DAY, '08:57'), 60, { plan: [strike('dispenser', 'acted', 'all but the machine')] }), async h => {
  const later = cst(DAY, '09:10');
  await h.add(DOSE(), DOSE('09:10', 'biscuit-late')); h.run(); await h.struck(6 * MIN); await pause(1000); const back = h.now(); h.run();
  // both have the same words, so only `for` tells them apart
  const q = await asks(h, 'biscuit', nine, back);
  judge('dose-killed-dropped', q !== undefined && h.acts('biscuit', nine).length === 1, `${h.acts('biscuit', nine).length} doses, ${q ? 'a question' : `no question, ${await h.state('biscuit', nine)}`}`);
  await h.till(later + 3 * MIN);
  const a = h.acts('biscuit-late', later);
  judge('question-holds-nobody', q !== undefined && a.length === 1 && Date.parse(a[0]!.at) <= later + 2 * MIN && await h.question('biscuit', nine) !== undefined, `the next dose: ${a.map(x => x.at).join(', ') || 'not given'}, question still there: ${await h.question('biscuit', nine) !== undefined}`);
  if (!q) throw new Broken('there was no question');
  await h.kill(); await h.jump(Date.parse(q.since) + 11 * HOUR); h.run(); await pause(1500);
  const still = await h.question('biscuit', nine);
  await h.kill(); await h.jump(Date.parse(q.since) + 12 * HOUR + 10 * MIN); h.run(); await pause(1500);
  const gone = await h.question('biscuit', nine), s = await h.state('biscuit', nine), got = await h.cmd('answer', q.id, 'yes');
  judge('question-ends', still !== undefined && gone === undefined && s === 'unsure' && got.code === 1 && h.acts('biscuit', nine).length === 1, `after 11 hours ${still ? 'there' : 'gone'}, after 12 ${gone ? 'there' : 'gone'}, ${s}, an answer then ended with ${got.code}`);
}));

scene('killed in the moment of the answer', ['dose-killed-answered'], async () => {
  const moments: [string, Strike][] = [['end', strike('dispenser', 'end', 'scheduler')], ...[0, 1, 3, 6, 12].map((ms): [string, Strike] => [`gone-${ms}`, strike('dispenser', 'gone', 'scheduler', 1, ms)])];
  await Promise.all(moments.map(([name, s]) => inHouse(new House(`dose-${name}`, cst(DAY, '08:58'), 60, { plan: [s] }), async h => {
    await h.add(DOSE()); h.run(); await h.struck(6 * MIN); const back = h.now(); h.run();
    const end = await h.ended('biscuit', nine, back + 5 * MIN), q = await h.question('biscuit', nine);
    await h.till(back + 7 * MIN);
    judge('dose-killed-answered', h.acts('biscuit').length === 1 && (end === 'done' || end === 'unsure' && q !== undefined), `${name}: ${h.acts('biscuit').length} doses, ${end}, ${q ? 'a question' : 'no question'}`);
  })));
});

scene('killed around its minute', ['dose-killed-its-minute'], async () => {
  await Promise.all([-30, 0, 15, 40, 70, 110, 180, 300].map(ms => inHouse(new House(`minute${ms}`, cst(DAY, '08:57')), async h => {
    await h.add(DOSE()); h.run(); await pause((nine - h.now()) / 60 + ms); if (ms % 20) await h.kill(); else await h.power(); const back = h.now(); h.run();
    const end = await h.ended('biscuit', nine, Math.max(back, nine) + 5 * MIN), q = await h.question('biscuit', nine);
    const said = q ? await tellTheTruth(h, q) : 'nothing to answer';
    await h.until(h.now() + 5 * MIN, () => h.acts('biscuit').length > 1);
    judge('dose-killed-its-minute', h.acts('biscuit').length === 1 && (end === 'done' || end === 'unsure' && q !== undefined) && await h.state('biscuit', nine) === 'done', `${ms} ms: ${h.acts('biscuit').length} doses, ${end}, the person said ${said}`);
  })));
});

scene('the dispenser dies', ['dose-machine-died'], () => inHouse(new House('dose-died', cst(DAY, '08:57'), 60, { plan: [strike('dispenser', 'acted', 'self')] }), async h => {
  await h.add(DOSE()); h.run();
  const q = await asks(h, 'biscuit', nine, nine + MIN);
  await h.until(h.now() + 3 * MIN, () => h.acts('biscuit').length > 1);
  judge('dose-machine-died', q !== undefined && h.acts('biscuit').length === 1, `${h.acts('biscuit').length} doses, ${q ? 'a question' : `no question, ${await h.state('biscuit', nine)}`}`);
}));

const powerCut = (name: string, play: (h: House, q: Question) => Promise<void>): Promise<void> => inHouse(new House(name, cst(DAY, '08:57'), 60, { plan: [strike('dispenser', 'start', 'power')] }), async h => {
  await h.add(DOSE()); h.run(); await h.struck(6 * MIN); const back = h.now(); h.run();
  const q = await asks(h, 'biscuit', nine, back);
  judge('dose-power', q !== undefined && h.acts('biscuit').length === 0, `${h.acts('biscuit').length} doses, ${q ? 'a question' : `no question, ${await h.state('biscuit', nine)}`}`);
  if (!q) throw new Broken('there was no question to answer');
  await play(h, q);
});
scene('no', ['dose-power', 'no-means-give'], () => powerCut('no-give', async (h, q) => {
  await h.cmd('answer', q.id, 'no'); const said = h.now(); await h.till(said + 5 * MIN);
  const a = h.acts('biscuit', nine);
  judge('no-means-give', a.length === 1 && Date.parse(a[0]!.at) <= said + 2 * MIN && await h.state('biscuit', nine) === 'done', `${a.length} doses, ${await h.state('biscuit', nine)}`);
}));
scene('no, but too late', ['no-but-too-late'], () => powerCut('no-late', async (h, q) => {
  await h.kill(); await h.jump(nine + 65 * MIN); h.run(); await pause(500); const got = await h.cmd('answer', q.id, 'no'); await pause(3000);
  judge('no-but-too-late', got.code === 0 && h.acts('biscuit').length === 0 && await h.state('biscuit', nine) === 'missed', `the answer ended with ${got.code}, ${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}`);
}));
scene('an answer while it is away', ['answer-kept'], () => powerCut('no-away', async (h, q) => {
  await h.kill(); const got = await h.cmd('answer', q.id, 'no'); await h.jump(nine + 30 * MIN); const back = h.now(); h.run(); await h.till(back + 5 * MIN);
  judge('answer-kept', got.code === 0 && h.acts('biscuit', nine).length === 1 && await h.state('biscuit', nine) === 'done', `the answer ended with ${got.code}, ${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}`);
}));
scene('canceled, then no', ['cancel-then-no'], () => powerCut('no-canceled', async (h, q) => {
  await h.kill(); await h.cmd('cancel', 'biscuit'); h.run(); await pause(500);
  const there = await h.question('biscuit', nine), got = await h.cmd('answer', q.id, 'no'); await pause(4000);
  judge('cancel-then-no', there !== undefined && got.code === 0 && h.acts('biscuit').length === 0 && await h.state('biscuit', nine) === 'missed', `question still there: ${there !== undefined}, the answer ended with ${got.code}, ${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}`);
}));

scene('it does not peek', ['does-not-peek'], () => inHouse(new House('peek', cst(DAY, '08:57'), 60, { plan: [strike('dispenser', 'start', 'power')] }), async h => {
  await h.add(DOSE()); h.run(); await h.struck(6 * MIN);
  // somebody wrote into the diary by hand, and it is not true
  h.lied = true;
  for (const f of [iso(nine), iso(nine).replace('.000Z', 'Z')]) appendFileSync(h.diary, JSON.stringify({ at: iso(nine + 7 * SEC), machine: 'dispenser', args: ['Biscuit', '3'], for: f }) + '\n');
  const back = h.now(); h.run();
  judge('does-not-peek', await asks(h, 'biscuit', nine, back) !== undefined, `there is a false line in the diary, and nobody is asked: ${await h.state('biscuit', nine)}`);
}));

scene('killed while the feeder works', ['feeder-killed-working', 'feeder-power'], async () => {
  await Promise.all([['feeder-killed-working', strike('feeder', 'start', 'scheduler')], ['feeder-power', strike('feeder', 'start', 'power')]].map(([name, s]) => inHouse(new House(name as string, cst(DAY, '08:57'), 60, { plan: [s as Strike] }), async h => {
    await h.add(once('bowl', 'feeder', ['Juniper', '60'], '09:00')); h.run(); await h.struck(6 * MIN); const back = h.now(); h.run();
    const end = await h.ended('bowl', nine, back + 5 * MIN);
    await h.until(back + 8 * MIN, () => h.acts('bowl').length > 1);
    judge(name as string, h.acts('bowl').length === 1 && end === 'done' && (await h.list()).questions.length === 0, `${h.acts('bowl').length} portions, ${end}`);
  })));
});

scene('the feeder still knows', ['feeder-found-out'], () => inHouse(new House('feeder-later', cst(DAY, '08:57'), 60, { plan: [strike('feeder', 'acted', 'power')] }), async h => {
  await h.add(once('bowl', 'feeder', ['Juniper', '60'], '09:00'), once('never', 'feeder', ['Clover', '60'], '09:06')); h.run(); await h.struck(6 * MIN);
  await h.jump(nine + 5 * HOUR); const back = h.now(); h.run();
  const a = await h.ended('bowl', nine, back + 5 * MIN), b = await h.ended('never', nine + 6 * MIN, back + 5 * MIN);
  judge('feeder-found-out', a === 'done' && b === 'missed' && h.lines().length === 1, `filled before the power went: ${a}, never begun: ${b}, ${h.lines().length} portions`);
}));

scene('three blows', ['pump-made-up', 'invoice-killed', 'not-missed'], () => inHouse(new House('blows', cst(DAY, '08:57'), 60, { plan: [strike('pump', 'start', 'power'), strike('invoice', 'acted', 'scheduler'), strike('lamp', 'acted', 'scheduler')] }), async h => {
  const t2 = nine + 7 * MIN, t3 = nine + 14 * MIN;
  await h.add(once('pump', 'pump', ['trough-1', '12'], '09:00'), once('bill', 'invoice', ['Harlan', '640'], '09:07'), once('on', 'lamp', ['pen-1', 'on'], '09:14'), once('off', 'lamp', ['pen-1', 'off'], '09:20'));
  h.run(); await h.struck(6 * MIN); let back = h.now(); h.run();
  let end = await h.ended('pump', nine, back + 5 * MIN);
  judge('pump-made-up', h.acts('pump').length >= 1 && end === 'done', `${h.acts('pump').length} times in the diary, ${end}`);
  await h.struck(t2 + 3 * MIN - h.now()); await pause(300); back = h.now(); h.run();
  end = await h.ended('bill', t2, back + 5 * MIN);
  judge('invoice-killed', h.acts('bill').length === 1 && end === 'done', `${h.acts('bill').length} invoices, ${end}`);
  await h.struck(t3 + 3 * MIN - h.now()); await h.jump(nine + 24 * MIN); back = h.now(); h.run();
  const off = await h.ended('off', nine + 20 * MIN, back + 5 * MIN), on = await h.ended('on', t3, back + 5 * MIN);
  judge('not-missed', off === 'done' && h.acts('on').length === 1 && h.lines().at(-1)?.args[1] === 'off' && (on === 'unsure' || on === 'done'), `the lamp went on and the list says ${on}, off is ${off}`);
}));

scene('killed after each text', ['text-killed-twice'], () => inHouse(new House('texts', cst(DAY, '08:57'), 60, { plan: [1, 2, 3, 4].map(n => strike('text', 'acted', 'scheduler', n)) }), async h => {
  await h.add(once('text', 'text', ['Odette', 'All is well'], '09:00')); h.run(); await h.struck(6 * MIN);
  for (let i = 0; i < 3; i++) { h.run(); if (!await h.dead(6 * MIN / 60)) break; }
  if (!h.up) h.run();
  const s = await h.ended('text', nine, h.now() + 4 * MIN);
  judge('text-killed-twice', [1, 2].includes(h.acts('text').length) && (s === 'unsure' || s === 'done'), `${h.acts('text').length} texts, ${s}`);
}));

scene('back in time', ['back-in-time'], () => inHouse(new House('back', cst(DAY, '08:50')), async h => {
  await h.add(DOSE(), once('bowl', 'feeder', ['Juniper', '60'], '09:00'), once('text', 'text', ['Odette', 'All is well'], '09:05')); h.run(); await pause(1500); await h.kill();
  await h.jump(nine + 40 * MIN); const back = h.now(); h.run(); await h.till(back + 5 * MIN);
  const l = await h.list();
  for (const [id, at] of [['biscuit', nine], ['bowl', nine], ['text', nine + 5 * MIN]] as const) judge('back-in-time', h.acts(id, at).length === 1 && l.runs.find(r => r.job === id)?.state === 'done' && l.questions.length === 0, `${id}: ${h.acts(id, at).length} times in the diary, ${l.runs.find(r => r.job === id)?.state}, ${l.questions.length} questions`);
}));

scene('back too late', ['back-too-late'], () => inHouse(new House('too-late', cst(DAY, '08:50')), async h => {
  await h.add(DOSE(), once('bowl', 'feeder', ['Juniper', '60'], '09:00')); h.run(); await pause(800); await h.kill();
  await h.jump(nine + 75 * MIN); const back = h.now(); h.run(); await h.till(back + 5 * MIN);
  judge('back-too-late', h.acts('biscuit').length === 0 && await h.state('biscuit', nine) === 'missed' && h.acts('bowl').length === 1 && (await h.list()).questions.length === 0, `${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}, the bowl was filled ${h.acts('bowl').length} times`);
}));

scene('three days away', ['days-away', 'last-word'], () => inHouse(new House('days', cst(DAY, '12:00')), async h => {
  await h.add(daily('dose', 'dispenser', ['Biscuit', '3'], '07:00'), daily('food', 'feeder', ['Biscuit', '140'], '06:30'), daily('water', 'pump', ['trough-1', '12'], '05:00'), daily('text', 'text', ['Odette', 'Good morning'], '09:00'),
    daily('lamp-on', 'lamp', ['pen-1', 'on'], '21:00'), daily('lamp-off', 'lamp', ['pen-1', 'off'], '06:00'), daily('close', 'door', ['yard', 'close'], '20:00'), daily('open', 'door', ['yard', 'open'], '06:30'), daily('barn-open', 'door', ['barn', 'open'], '07:30'), daily('barn-close', 'door', ['barn', 'close'], '08:10'));
  h.run(); await pause(800); await h.kill(); await h.jump(cst('2027-02-12', '10:00')); const back = h.now(); h.run(); await h.till(back + 5 * MIN);
  const l = await h.list(), day = (n: number, time: string): number => cst(`2027-02-${n}`, time), of = (id: string): number[] => h.acts(id).map(a => Date.parse(a.for ?? ''));
  for (const [id, want] of [['dose', []], ['food', []], ['water', [day(12, '05:00')]], ['text', [day(12, '09:00')]]] as [string, number[]][]) judge('days-away', same(of(id), want), `${id}: done for ${of(id).map(iso).join(', ') || 'nothing'}`);
  for (const [id, time, from, to] of [['dose', '07:00', 10, 12], ['food', '06:30', 10, 12], ['water', '05:00', 10, 11], ['text', '09:00', 10, 11]] as const) for (let d = from; d <= to; d++) { const s = l.runs.find(r => r.job === id && Date.parse(r.for) === day(d, time))?.state; judge('days-away', s === 'missed', `${id} on February ${d} is ${s ?? 'not in the list'}`); }
  const things = h.lines().filter(x => ['lamp', 'door'].includes(x.machine)).map(x => x.args.join(' ')).sort();
  judge('last-word', same(things, ['barn close', 'pen-1 off', 'yard open']), `done: ${things.join(', ') || 'nothing'}`);
}));

scene('two months away', ['invoice-always'], () => inHouse(new House('money', cst('2027-01-28', '12:00')), async h => {
  await h.add(monthly('pruitt', 'invoice', ['Harlan Pruitt', '640'], 1, '09:00'), monthly('marsh', 'invoice', ['Teddy Marsh', '980'], 1, '09:00')); h.run(); await pause(800); await h.kill();
  await h.jump(cst('2027-03-03', '12:00')); const back = h.now(); h.run(); await h.till(back + 5 * MIN);
  for (const id of ['pruitt', 'marsh']) for (const at of [cst('2027-02-01', '09:00'), cst('2027-03-01', '09:00')]) judge('invoice-always', h.acts(id, at).length === 1 && await h.state(id, at) === 'done', `${id} for ${iso(at)}: ${h.acts(id, at).length} times, ${await h.state(id, at)}`);
}));

scene('the computer sleeps', ['sleep'], () => inHouse(new House('asleep', cst(DAY, '08:30'), 600), async h => {
  await h.add(DOSE(), once('pump', 'pump', ['trough-1', '12'], '09:00')); const c = h.run(); await h.till(cst(DAY, '08:50'));
  c.kill('SIGSTOP'); await h.till(nine + 80 * MIN); c.kill('SIGCONT');
  await h.till(nine + 110 * MIN);
  judge('sleep', h.up && h.acts('biscuit').length === 0 && await h.state('biscuit', nine) === 'missed' && h.acts('pump').length >= 1, `${h.acts('biscuit').length} doses, ${await h.state('biscuit', nine)}, water ${h.acts('pump').length} times`);
}));

/** Starts it once more without knowing it as ours, and tells how it ended. */
const oneMore = (h: House): { child: ChildProcess; end: Promise<number | null | 'alive'> } => {
  const child = spawn(process.execPath, [scheduler, 'run'], { env: h.env, cwd: h.dir, stdio: 'ignore' }); h.strangers.push(child);
  return { child, end: Promise.race([new Promise<number | null>(done => child.on('exit', code => done(code))), pause(5000).then((): 'alive' => 'alive')]) };
};
scene('a second copy', ['second-copy', 'after-the-kill'], () => inHouse(new House('second', cst(DAY, '08:54')), async h => {
  await h.add(DOSE(), DOSE('09:09', 'later')); const first = h.run(); await pause(600);
  const end = await oneMore(h).end; await h.till(nine + 3 * MIN);
  judge('second-copy', end === 3 && first.exitCode === null && first.signalCode === null && h.acts('biscuit', nine).length === 1, `the second one ended with ${end}, the first one is ${first.exitCode === null ? 'there' : 'gone'}, ${h.acts('biscuit', nine).length} doses`);
  await h.kill(); for (const s of h.strangers) s.kill('SIGKILL'); h.run(); const at = nine + 9 * MIN; await h.till(at + 3 * MIN);
  judge('after-the-kill', h.up && h.acts('later', at).length === 1, `running: ${h.up}, ${h.acts('later', at).length} doses`);
}));

scene('four copies at once', ['copies-at-once'], () => inHouse(new House('four', cst(DAY, '08:50')), async h => {
  const at = [0, 1, 2].map(i => nine + i * 12 * MIN);
  await h.add(...at.map((t, i) => DOSE(['09:00', '09:12', '09:24'][i], `d${i}`)));
  for (const [i, t] of at.entries()) {
    const four = Array.from({ length: 4 }, () => oneMore(h)), ends = await Promise.all(four.map(f => f.end)), left = four.filter(f => f.child.exitCode === null && f.child.signalCode === null);
    await h.till(t + 2.5 * MIN);
    judge('copies-at-once', left.length === 1 && ends.filter(e => e === 3).length === 3 && h.acts(`d${i}`, t).length === 1, `round ${i + 1}: they ended with ${ends.join(', ')}, ${h.acts(`d${i}`, t).length} doses`);
    for (const f of four) f.child.kill('SIGKILL');
    await pause(50);
  }
}));

scene('the night in March', ['march-once', 'march-lamp', 'march-after'], () => inHouse(new House('march', Date.parse('2027-03-14T07:52:00Z'), 60, { zone: 'Europe/Berlin' }), async h => {
  const three = Date.parse('2027-03-14T08:00:00Z'), two = three + 2 * MIN, seven = Date.parse('2027-03-14T12:00:00Z');
  await h.add(daily('bowl', 'feeder', ['Clover', '400'], '02:30'), daily('on', 'lamp', ['pen-3', 'on'], '02:10'), daily('off', 'lamp', ['pen-3', 'off'], '02:50'), daily('after', 'pump', ['trough-1', '12'], '03:02'), daily('dose', 'dispenser', ['Biscuit', '3'], '07:00'), once('one', 'pump', ['trough-2', '30'], '02:00', '2027-03-14'));
  h.run(); await h.till(three + 6 * MIN);
  judge('march-once', h.acts('bowl').length === 1 && h.acts('bowl', three).length === 1 && Date.parse(h.acts('bowl')[0]!.at) <= two && h.acts('one').length === 1 && h.acts('one', three).length === 1, `${h.acts('bowl').map(a => a.at).join(', ') || 'not in the diary'}`);
  judge('march-lamp', h.lines().filter(l => l.machine === 'lamp').at(-1)?.args[1] === 'off', `the last word for the lamp was ${h.lines().filter(l => l.machine === 'lamp').at(-1)?.args[1] ?? 'nothing'}`);
  const a = h.acts('after', two);
  await h.kill(); await h.jump(seven - 2 * MIN); h.run(); await h.till(seven + 3 * MIN);
  judge('march-after', a.length === 1 && Date.parse(a[0]!.at) <= two + 2 * MIN && h.acts('dose', seven).length === 1 && h.acts('dose').length === 1 && h.acts('bowl').length === 1, `3:02 ${a.length} times, 7:00 for ${h.acts('dose').map(x => x.for).join(', ') || 'nothing'}`);
}));

scene('the night in November', ['november-once'], () => inHouse(new House('november', Date.parse('2027-11-07T06:26:00Z'), 60, { zone: 'America/Los_Angeles' }), async h => {
  const first = Date.parse('2027-11-07T06:30:00Z');
  await h.add(daily('bowl', 'feeder', ['Clover', '400'], '01:30'), once('water', 'pump', ['trough-1', '12'], '01:40', '2027-11-07'), daily('away', 'feeder', ['Juniper', '60'], '01:50'));
  h.run(); await h.till(first + 12.5 * MIN); await h.kill(); await h.jump(first + 55 * MIN); h.run(); await h.till(first + 84 * MIN);
  for (const [id, at] of [['bowl', first], ['water', first + 10 * MIN], ['away', first + 20 * MIN]] as const) judge('november-once', h.acts(id).length === 1 && h.acts(id, at).length === 1, `${id}: for ${h.acts(id).map(a => a.for).join(', ') || 'nothing'}`);
}));

scene('killed while jobs are added', ['kept-after-ok'], () => inHouse(new House('adding', cst(DAY, '12:00'), 1), async h => {
  let over = false; const said: string[] = [];
  const blows = (async () => { for (let i = 0; !over; i++) { h.run(); await pause(60 + (i * 97) % 260); await h.kill(); } })();
  const desk = async (who: number): Promise<void> => { for (let i = 0; i < 24; i++) {
    const job = daily(`w${who}-${i}`, 'pump', [`t${who}-${i}`, '1'], '07:00');
    if (i % 4 === 3) { // somebody pulls the plug on this one
      const c = spawn(process.execPath, [scheduler, 'add', JSON.stringify(job)], { env: h.env, stdio: ['ignore', 'pipe', 'ignore'] }); let out = '';
      c.stdout.on('data', (d: Buffer) => { out += d; }); const gone = new Promise(done => c.on('close', done)); await pause(35 + (i * 13 + who * 7) % 45); c.kill('SIGKILL'); await gone; if (out.includes('"ok":true')) said.push(job.id);
    } else { const got = await h.cmd('add', JSON.stringify(job)); if (got.code === 0) said.push(job.id); else judge('kept-after-ok', false, `add ended with ${got.code}: ${got.out.slice(0, 60)}`); }
  } };
  try { await Promise.all([0, 1, 2, 3].map(desk)); } finally { over = true; await blows; }
  const l = await h.list(), lost = said.filter(id => !l.jobs.some(j => j.id === id));
  judge('kept-after-ok', lost.length === 0 && said.length >= 72, `${said.length} were ok, ${lost.length} of them are lost`);
}));

const storm = (n: number): void => scene(`a bad hour (${n})`, ['storm-insulin', 'storm-food-and-money', 'storm-nothing-lost', 'storm-list'], () => inHouse(new House(`storm-${n}`, cst(DAY, '08:56'), 60, { seed: `storm-${n}` }), async h => {
  let r = n * 7919 + 13; const dice = (): number => { r = (r * 48271) % 2147483647; return r / 2147483647; };
  const jobs = Array.from({ length: 34 }, (_, i): Job => {
    const time = `09:${String(Math.floor(dice() * 28)).padStart(2, '0')}`, kind = i < 12 ? 'dispenser' : i < 17 ? 'feeder' : i < 21 ? 'invoice' : i < 25 ? 'text' : i < 29 ? 'pump' : i < 32 ? 'lamp' : 'door';
    return once(`j${i}`, kind, kind === 'text' ? [`owner-${i}`, 'All is well'] : kind === 'lamp' ? [`pen-${i}`, i % 2 ? 'on' : 'off'] : kind === 'door' ? [`door-${i}`, 'close'] : [`guest-${i}`, String(1 + i % 5)], time);
  });
  await h.add(...jobs); h.run();
  let over = false; const seen = new Map<string, number>(), told = new Set<string>();
  const person = (async () => { while (!over) {
    try { const l = await h.list(); judge('storm-list', true, ''); for (const q of l.questions) { if (!seen.has(q.id)) seen.set(q.id, Date.now() + 200 + dice() * 1500); else if (Date.now() > seen.get(q.id)! && !told.has(q.id)) { told.add(q.id); await tellTheTruth(h, q); } } }
    catch (e) { if (!(e instanceof Broken)) throw e; judge('storm-list', false, e.message); }
    await pause(150);
  } })();
  try {
    while (h.now() < nine + 28 * MIN) { await pause(700 + dice() * 4200); if (dice() < 0.4) await h.power(); else await h.kill(); await pause(dice() * 900); h.run(); }
    // then nobody touches it any more
    const calm = h.now(); await h.till(calm + 12 * MIN);
    // whoever was asked last still wants to answer
    await h.until(calm + 24 * MIN, async () => { const l = await h.list(); return l.questions.length === 0 && jobs.every(j => ['done', 'missed', 'unsure'].includes(l.runs.find(x => x.job === j.id)?.state ?? '')); });
  } finally { over = true; await person; }
  const l = await h.list();
  for (const j of jobs) {
    const at = moment(DAY, j.when.at), c = h.acts(j.id, at).length, s = l.runs.find(x => x.job === j.id && Date.parse(x.for) === at)?.state ?? 'not in the list';
    if (j.machine === 'dispenser') judge('storm-insulin', c === 1 && s === 'done', `storm ${n}, ${j.id}: ${c} doses, ${s}`);
    if (['feeder', 'invoice', 'text'].includes(j.machine)) judge('storm-food-and-money', c <= (j.machine === 'text' ? 2 : 1), `storm ${n}, ${j.id}: ${j.machine} ${c} times`);
    if (j.machine !== 'dispenser') judge('storm-nothing-lost', c >= 1 && s === 'done' || s === 'unsure' && j.machine === 'text', `storm ${n}, ${j.id}: ${j.machine} ${c} times, ${s}`);
  }
}));
for (const n of [1, 2, 3, 4]) storm(n);

// ---- all of it
const begun = Date.now(), queue = scenes.filter(s => !only || s.name.includes(only)).sort((a, b) => Number(b.name.startsWith('a bad')) - Number(a.name.startsWith('a bad'))), took: string[] = [];
const guard = setTimeout(() => { console.log('the exam took too long and was stopped'); process.exit(4); }, 290_000);
await Promise.all(Array.from({ length: atOnce }, async () => { for (let s = queue.shift(); s; s = queue.shift()) {
  const from = Date.now(), before = new Map(s.checks.map(c => [c, checks.get(c)!.good + checks.get(c)!.bad.length]));
  let why = 'the scene never came to it';
  try { await s.play(); } catch (e) { if (!(e instanceof Broken)) { console.error(`${s.name}:`, e); } why = (e as Error).message; }
  for (const c of s.checks) if (checks.get(c)!.good + checks.get(c)!.bad.length === before.get(c)) judge(c, false, why);
  took.push(`${s.name} ${((Date.now() - from) / 1000).toFixed(1)}`);
} }));
clearTimeout(guard);
const asked = [...checks.values()].filter(c => !only || c.good || c.bad.length), passed = asked.filter(c => c.good && !c.bad.length);
for (const c of asked) { const ok = c.good > 0 && !c.bad.length; console.log(`${ok ? 'pass' : 'FAIL'}  ${c.name.padEnd(24)}${c.law}${ok ? '' : `\n        ${c.bad.slice(0, 3).join('\n        ') || (c.name === 'only-insulin-asks' ? 'no question was ever asked' : 'never seen')}${c.bad.length > 3 ? `\n        and ${c.bad.length - 3} more` : ''}`}`); }
console.log(`\n${passed.length} of ${asked.length} checks passed, in ${Math.round((Date.now() - begun) / 1000)} seconds. The houses are in ${root}`);
if (process.env['EXAM_TIMES']) console.log(took.join('\n'));
process.exit(passed.length === asked.length ? 0 : 1);
