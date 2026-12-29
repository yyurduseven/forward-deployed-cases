// The paper list on the fridge and the phone alarm, as a program: timers in memory, and a file that is written now and then.
// It follows the words of contract.md. It is here to be beaten.
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { now, realMs } from './clock.ts';
import type { Job, Listing, Reply, Run, When } from './types.ts';

const data = process.env['HOUSE_DATA'] ?? '.', hands = process.env['HOUSE_HANDS'] ?? join(import.meta.dirname, 'hands'), zone = process.env['HOUSE_ZONE'] ?? 'America/Chicago';
const DAY = 24 * 3600_000;

const read = <T>(file: string, otherwise: T): T => existsSync(join(data, file)) ? JSON.parse(readFileSync(join(data, file), 'utf8')) as T : otherwise;
const write = (file: string, what: unknown): void => writeFileSync(join(data, file), JSON.stringify(what, null, 1));
const say = (reply: Reply | Listing, code = 0): never => { console.log(JSON.stringify(reply)); process.exit(code); };
const iso = (ms: number): string => new Date(ms).toISOString();

/** How far the clock in the house is ahead of UTC at this moment. */
const ahead = (ms: number): number => Date.parse(new Date(ms).toLocaleString('sv-SE', { timeZone: zone }).replace(' ', 'T') + 'Z') - Math.floor(ms / 1000) * 1000;
/** The next time of this job, or null. */
const next = (when: When, from: number): number | null => {
  const here = from + ahead(from), today = iso(here).slice(0, 10);
  const at = (date: string): number => Date.parse(`${date}T${when.at}:00Z`) - ahead(from);
  if ('on' in when) return at(when.on) > from ? at(when.on) : null;
  if (when.every === 'day') return at(today) > from ? at(today) : at(today) + DAY;
  for (let ms = here; ; ms += DAY) { const date = iso(ms).slice(0, 10); if (Number(date.slice(8)) === when.day && at(date) > from) return at(date); }
};

type Kept = Job & { added: number };
const [, , command = '', ...rest] = process.argv;
if (command === 'add') {
  const jobs = read<Kept[]>('jobs.json', []);
  let job: Job | null = null;
  try { job = JSON.parse(rest[0] ?? '') as Job; } catch { /* said below */ }
  if (!job?.id || !job.when?.at || !existsSync(join(hands, `${job.machine}.ts`))) say({ error: 'I do not understand this job' }, 1);
  const old = jobs.find(j => j.id === job!.id), kept: Kept = { ...job!, added: old?.added ?? now() };
  if (old && JSON.stringify(old) === JSON.stringify(kept)) say({ ok: true });
  if (old) say({ error: 'there is another job with this id' }, 1);
  if (next(job!.when, now()) === null) say({ error: 'this time is over' }, 1);
  write('jobs.json', [...jobs, kept]);
  say({ ok: true });
} else if (command === 'cancel') {
  const jobs = read<Kept[]>('jobs.json', []);
  if (!jobs.some(j => j.id === rest[0])) say({ error: 'no such job' }, 1);
  write('jobs.json', jobs.filter(j => j.id !== rest[0]));
  say({ ok: true });
} else if (command === 'answer') {
  say({ error: 'I never ask' }, 1);
} else if (command === 'list') {
  const jobs = read<Kept[]>('jobs.json', []).flatMap(job => { const at = next(job.when, now()); return at === null ? [] : [{ ...job, next: iso(at) }]; });
  say({ jobs, runs: read<Run[]>('runs.json', []), questions: [] });
} else if (command === 'run') {
  const runs = read<Run[]>('runs.json', []), known = new Set<string>();
  const start = (job: Job, at: number): void => {
    const run: Run = { job: job.id, for: iso(at), state: 'working' };
    runs.push(run);
    spawn(process.execPath, [join(hands, `${job.machine}.ts`), ...job.args, '--for', iso(at)], { stdio: 'ignore' }).on('exit', code => {
      if (code === 0) run.state = 'done'; else { runs.splice(runs.indexOf(run), 1); start(job, at); }
    });
  };
  const plan = (job: Kept, from: number): void => {
    const at = next(job.when, from);
    if (at !== null) setTimeout(() => { if (read<Kept[]>('jobs.json', []).some(j => j.id === job.id)) { start(job, at); plan(job, at); } }, realMs(at - now()));
  };
  const look = (first: boolean): void => {
    for (const job of read<Kept[]>('jobs.json', [])) {
      if (known.has(job.id)) continue;
      known.add(job.id);
      plan(job, now());
      // the alarm may have rung while we were away: if there is no tick for the last time, do it now
      const last = first ? next(job.when, now() - DAY) : null;
      if (last !== null && last <= now() && last > job.added && !runs.some(r => r.job === job.id && r.for === iso(last))) start(job, last);
    }
  };
  look(true);
  setInterval(() => look(false), 500);
  setInterval(() => write('runs.json', runs), 3000);
} else {
  console.error('fridge.ts run | add <job> | list | cancel <id> | answer <question> yes|no');
  process.exit(2);
}
