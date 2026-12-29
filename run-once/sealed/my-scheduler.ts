// The reference: passes every check of exam.ts. Sealed.
// One idea carries it: write "I am about to start" and commit BEFORE starting, write "it ended" after. Whatever is found between the
// two after a crash is not known, and each machine has its own answer to "not known". The database is SQLite because it survives
// kill -9 and because its file lock goes away with the process, so that there is never a stale lock.
import { type ChildProcess, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { now } from '../world/clock.ts';
import type { Job, When } from '../world/types.ts';

const data = process.env['HOUSE_DATA'] ?? '.', zone = process.env['HOUSE_ZONE'] ?? 'America/Chicago';
const hands = process.env['HOUSE_HANDS'] ?? new URL('../world/hands', import.meta.url).pathname;
const SEC = 1000, MIN = 60 * SEC, HOUR = 60 * MIN, DAY = 24 * HOUR;
/** No machine that works needs longer than this. Before it is over, nobody can say that a machine whose scheduler died did nothing. */
const LONGEST = 2 * MIN;
const iso = (ms: number): string => new Date(ms).toISOString();

// ---- the clock on the wall
const format = new Intl.DateTimeFormat('sv-SE', { timeZone: zone, dateStyle: 'short', timeStyle: 'medium' });
/** What the wall shows, as if it were UTC. */
const wall = (ms: number): number => Date.parse(format.format(ms).replace(' ', 'T') + 'Z');
const ahead = (ms: number): number => { const whole = Math.floor(ms / 1000) * 1000; return wall(whole) - whole; };
const momentOf = (date: string, time: string): number => {
  const shown = Date.parse(`${date}T${time}:00Z`), before = ahead(shown - DAY), after = ahead(shown + DAY);
  const fits = [shown - before, shown - after].filter(t => wall(t) === shown);
  if (fits.length) return Math.min(...fits); // twice: the first
  let from = shown - DAY, to = shown + DAY;  // never: the moment of the jump
  while (to - from > 1000) { const mid = Math.floor((from + to) / 2000) * 1000; if (ahead(mid) === before) from = mid; else to = mid; }
  return to;
};
/** All times after `after` and up to `upTo`; with `first` only the first one. */
const times = (when: When, after: number, upTo: number, first = false): number[] => {
  if ('on' in when) { const t = momentOf(when.on, when.at); return t > after && t <= upTo ? [t] : []; }
  const found: number[] = [];
  for (let day = Date.parse(iso(wall(after)).slice(0, 10)) - DAY; day <= upTo + 2 * DAY; day += DAY) {
    const date = iso(day).slice(0, 10);
    if (when.every === 'month' && Number(date.slice(8)) !== when.day) continue;
    const t = momentOf(date, when.at);
    if (t > after && t <= upTo) { found.push(t); if (first) break; }
  }
  return found;
};
const next = (when: When, after: number): number | undefined => times(when, after, 'on' in when ? Infinity : after + 70 * DAY, true)[0];

// ---- what is kept
const db = new DatabaseSync(join(data, 'house.db'), { timeout: 10_000 });
// the very first commands may all want to turn WAL on at once, and SQLite does not wait for that by itself
for (let i = 0; ; i++) try { db.exec('PRAGMA journal_mode = WAL'); break; } catch (e) { if (i > 100) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20); }
db.exec('PRAGMA synchronous = FULL');
const all = <T>(sql: string, ...args: (string | number | null)[]): T[] => db.prepare(sql).all(...args) as T[];
const one = <T>(sql: string, ...args: (string | number | null)[]): T | undefined => db.prepare(sql).get(...args) as T | undefined;
const go = (sql: string, ...args: (string | number | null)[]): void => { db.prepare(sql).run(...args); };
const together = <T>(what: () => T): T => { db.exec('BEGIN IMMEDIATE'); try { const got = what(); db.exec('COMMIT'); return got; } catch (e) { db.exec('ROLLBACK'); throw e; } };
together(() => db.exec(`
  CREATE TABLE IF NOT EXISTS jobs (n INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT, body TEXT, upto REAL, canceled INTEGER DEFAULT 0);
  CREATE TABLE IF NOT EXISTS runs (n INTEGER PRIMARY KEY AUTOINCREMENT, job INTEGER, at REAL, paper TEXT, thing TEXT, state TEXT DEFAULT 'waiting', doubts INTEGER DEFAULT 0, began REAL, again REAL DEFAULT 0, UNIQUE (job, at));
  CREATE TABLE IF NOT EXISTS questions (n INTEGER PRIMARY KEY AUTOINCREMENT, run INTEGER, since REAL, answer TEXT, closed INTEGER DEFAULT 0);`));
type JobRow = { n: number; id: string; body: string; upto: number; canceled: number };
type RunRow = { n: number; job: number; at: number; paper: string; thing: string | null; state: string; doubts: number; began: number | null; again: number };
const OPEN_FOR = 12 * HOUR;

// ---- what each machine is worth
const LIMIT: Record<string, number> = { dispenser: 59 * MIN, feeder: 3 * HOUR, pump: 6 * HOUR, text: 12 * HOUR, invoice: Infinity, lamp: Infinity, door: Infinity };
const jobOf = (run: RunRow): Job & { canceled: number } => { const row = one<JobRow>('SELECT * FROM jobs WHERE n = ?', run.job)!; return { ...JSON.parse(row.body) as Job, canceled: row.canceled }; };
/** The newest time that has come for the same lamp or door. */
const newest = (run: RunRow): boolean => run.thing === null || one<{ n: number }>("SELECT n FROM runs WHERE thing = ? AND state <> 'missed' ORDER BY at DESC, paper DESC, n DESC LIMIT 1", run.thing)?.n === run.n;
const worth = (run: RunRow, job: Job & { canceled: number }): boolean => !job.canceled && now() <= run.at + (LIMIT[job.machine] ?? HOUR) && newest(run);
const set = (run: RunRow, state: string): void => go('UPDATE runs SET state = ? WHERE n = ?', state, run.n);
/** It will not be tried again. */
const giveUp = (run: RunRow): void => set(run, run.doubts ? 'unsure' : 'missed');

// ---- commands
const say = (reply: object, code = 0): never => { console.log(JSON.stringify(reply)); process.exit(code); };
const no = (why: string): never => say({ error: why }, 1);
const sorted = (x: unknown): unknown => x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, sorted(v)])) : x;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const wrong = (j: Job): string | null => {
  if (!j || typeof j !== 'object') return 'this is not a job';
  if (typeof j.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(j.id)) return 'the id is wrong';
  if (typeof j.machine !== 'string' || !/^[a-z0-9-]+$/.test(j.machine) || !existsSync(join(hands, `${j.machine}.ts`))) return 'there is no such machine';
  if (!Array.isArray(j.args) || !j.args.every(a => typeof a === 'string')) return 'args is not a list of texts';
  const w = j.when as Record<string, unknown> | undefined;
  if (!w || typeof w['at'] !== 'string' || !TIME.test(w['at'])) return 'the time is wrong';
  if ('on' in w) return typeof w['on'] === 'string' && /^\d{4}-\d\d-\d\d$/.test(w['on']) && !Number.isNaN(Date.parse(w['on'])) && iso(Date.parse(w['on'])).startsWith(w['on']) ? null : 'the date is wrong';
  if (w['every'] === 'day') return null;
  return w['every'] === 'month' && Number.isInteger(w['day']) && Number(w['day']) >= 1 && Number(w['day']) <= 28 ? null : 'when is wrong';
};

const [, , command, ...rest] = process.argv;
if (command === 'add') {
  let job: Job | undefined;
  try { job = JSON.parse(rest[0] ?? '') as Job; } catch { no('this is not JSON'); }
  const bad = wrong(job!);
  if (bad) no(bad);
  const body = JSON.stringify(sorted(job));
  const why = together(() => {
    const old = one<JobRow>('SELECT * FROM jobs WHERE id = ? AND canceled = 0', job!.id);
    if (old) return JSON.stringify(sorted(JSON.parse(old.body))) === body ? null : 'there is another job with this id';
    const t = now();
    if (next(job!.when, t) === undefined) return 'the time of this job is over';
    go('INSERT INTO jobs (id, body, upto) VALUES (?, ?, ?)', job!.id, JSON.stringify(job), t);
    return null;
  });
  if (why) no(why);
  say({ ok: true });
} else if (command === 'cancel') {
  const why = together(() => {
    const row = one<JobRow>('SELECT * FROM jobs WHERE id = ? AND canceled = 0', rest[0] ?? '');
    if (!row) return 'there is no such job';
    go('UPDATE jobs SET canceled = 1 WHERE n = ?', row.n);
    for (const run of all<RunRow>("SELECT * FROM runs WHERE job = ? AND state = 'waiting'", row.n)) giveUp(run);
    return null;
  });
  if (why) no(why);
  say({ ok: true });
} else if (command === 'answer') {
  const [id = '', answer = ''] = rest;
  if (answer !== 'yes' && answer !== 'no') no('answer yes or no');
  const why = together(() => {
    const q = one<{ n: number; run: number; since: number; answer: string | null; closed: number }>('SELECT * FROM questions WHERE n = ?', Number(id.replace(/^q/, '')) || 0);
    if (!q) return 'there is no such question';
    if (q.answer) return q.answer === answer ? null : `the answer was ${q.answer}`;
    if (q.closed || now() >= q.since + OPEN_FOR) return 'this question is over';
    const run = one<RunRow>('SELECT * FROM runs WHERE n = ?', q.run)!;
    go('UPDATE questions SET answer = ?, closed = 1 WHERE n = ?', answer, q.n);
    go('UPDATE runs SET doubts = 0, again = 0 WHERE n = ?', run.n);
    set(run, answer === 'yes' ? 'done' : worth(run, jobOf(run)) ? 'waiting' : 'missed');
    return null;
  });
  if (why) no(why);
  say({ ok: true });
} else if (command === 'list') {
  const shown: Record<string, string> = { lost: 'working', asking: 'working' };
  say(together(() => {
    const t = now(), rows = all<JobRow>('SELECT * FROM jobs ORDER BY n');
    return {
      jobs: rows.flatMap(r => { const job = JSON.parse(r.body) as Job, at = r.canceled ? undefined : next(job.when, t); return at === undefined ? [] : [{ ...job, next: iso(at) }]; }),
      runs: all<RunRow & { id: string }>('SELECT runs.*, jobs.id FROM runs JOIN jobs ON jobs.n = runs.job ORDER BY at, runs.n').map(r => ({ job: r.id, for: iso(r.at), state: shown[r.state] ?? r.state })),
      questions: all<{ n: number; since: number; at: number; body: string }>('SELECT q.n, q.since, runs.at, jobs.body FROM questions q JOIN runs ON runs.n = q.run JOIN jobs ON jobs.n = runs.job WHERE q.closed = 0 AND q.since > ? ORDER BY q.n', t - OPEN_FOR)
        .map(q => { const job = JSON.parse(q.body) as Job; return { id: `q${q.n}`, job: job.id, for: iso(q.at), since: iso(q.since), text: `Did ${job.args[0]} get the insulin that was due at ${iso(wall(q.at)).slice(11, 16)}?` }; }),
    };
  }));
} else if (command !== 'run') { console.error('run | add <job> | cancel <id> | answer <question> yes|no | list'); process.exit(2); }

// ---- run
const lock = new DatabaseSync(join(data, 'lock.db'), { timeout: 1500 });
try { lock.exec('BEGIN EXCLUSIVE'); } catch { console.error('there is another one at work'); process.exit(3); }
go("UPDATE runs SET state = 'lost' WHERE state IN ('working', 'asking')");

const working = new Map<number, ChildProcess>();
const start = (args: string[], heard: (code: number | null, out: string) => void): ChildProcess => {
  const child = spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'ignore'] });
  let out = '';
  child.stdout.on('data', (part: Buffer) => { out += part; });
  child.on('error', () => heard(null, ''));
  child.on('exit', code => setImmediate(() => heard(code, out)));
  return child;
};
const file = (job: Job): string => join(hands, `${job.machine}.ts`);

/** Nobody knows whether it happened. */
const unknown = (run: RunRow, job: Job): void => {
  if (job.machine === 'dispenser') {
    set(run, 'unsure');
    go('UPDATE runs SET doubts = 1 WHERE n = ?', run.n);
    go('INSERT INTO questions (run, since) VALUES (?, ?)', run.n, now());
  } else if (job.machine === 'feeder') {
    set(run, 'asking');
    const args = [file(job), 'asked', job.args[0] ?? '', '--for', iso(run.at)];
    const ask = (): void => { start(args, (code, out) => {
      let did: unknown;
      try { did = (JSON.parse(out) as { did: unknown }).did; } catch { /* ask again */ }
      if (code !== 0 || typeof did !== 'boolean') return void setTimeout(ask, 50);
      together(() => set(run, did ? 'done' : 'waiting'));
    }); };
    ask();
  } else {
    go('UPDATE runs SET doubts = doubts + 1 WHERE n = ?', run.n);
    if (job.machine === 'text' && run.doubts + 1 >= 2 || !(job.machine in LIMIT)) set(run, 'unsure');
    else set(run, 'waiting');
  }
};

const begin = (run: RunRow, job: Job): void => {
  const key = job.machine === 'invoice' ? ['--key', `${run.job}-${job.id}-${iso(run.at)}`] : [];
  working.set(run.n, start([file(job), ...job.args, ...key, '--for', iso(run.at)], code => {
    working.delete(run.n);
    together(() => {
      const fresh = one<RunRow>('SELECT * FROM runs WHERE n = ?', run.n)!;
      if (code === 0 || code === 9) set(fresh, 'done');
      else if (code === 2) giveUp(fresh);
      else if (code === 4) { set(fresh, 'waiting'); go('UPDATE runs SET again = ? WHERE n = ?', now() + 15 * SEC, run.n); }
      else unknown(fresh, job);
    });
  }));
};

const tick = (): void => {
  for (const [n, child] of working) if (now() > (one<RunRow>('SELECT * FROM runs WHERE n = ?', n)?.began ?? 0) + LONGEST) child.kill('SIGKILL');
  const ready = together(() => {
    const t = now(), found: [RunRow, Job][] = [];
    for (const row of all<JobRow>('SELECT * FROM jobs WHERE canceled = 0')) {
      const job = JSON.parse(row.body) as Job, come = times(job.when, row.upto, t);
      for (const at of come) go('INSERT OR IGNORE INTO runs (job, at, paper, thing) VALUES (?, ?, ?, ?)', row.n, at, job.when.at, ['lamp', 'door'].includes(job.machine) ? `${job.machine} ${job.args[0]}` : null);
      if (come.length) go('UPDATE jobs SET upto = ? WHERE n = ?', t, row.n);
    }
    go('UPDATE questions SET closed = 1 WHERE closed = 0 AND since <= ?', t - OPEN_FOR);
    for (const run of all<RunRow>("SELECT * FROM runs WHERE state = 'lost' AND began < ?", t - LONGEST)) unknown(run, jobOf(run));
    for (const run of all<RunRow>("SELECT * FROM runs WHERE state = 'waiting' AND again <= ? ORDER BY at, n", t)) {
      const job = jobOf(run);
      if (!worth(run, job)) { giveUp(run); continue; }
      if (run.thing && one("SELECT n FROM runs WHERE thing = ? AND state IN ('working', 'lost')", run.thing)) continue;
      go("UPDATE runs SET state = 'working', began = ? WHERE n = ?", now(), run.n);
      found.push([run, job]);
    }
    return found;
  });
  for (const [run, job] of ready) begin(run, job);
};
// `lock` must stay in use: a database that nobody holds any more is collected, closed, and the lock is gone with it
setInterval(() => { if (lock.isOpen) tick(); else process.exit(5); }, 40);
