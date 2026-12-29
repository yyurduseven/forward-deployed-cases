// The scheduler of Wrenfield House. world/contract.md says what the commands mean; the ones after `list` are for Mags.
//   schedule.ts run | add '<job>' | cancel <id> | answer <question> yes|no [who] | list
//   schedule.ts hand <id> [who] | change <id> '<job>' | gone <animal> | heard
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { now, realMs } from '../world/clock.ts';
import { Attempt, bootTime, tidy } from './attempt.ts';
import { Book, onlyOne } from './book.ts';
import type { Brain, House, Kept, Run, Try } from './brain.ts';
import { HANGS } from './policy.ts';
import { isTime, next, wrongWhen } from './when.ts';

const env = process.env, data = env['HOUSE_DATA'] ?? '.', hands = env['HOUSE_HANDS'] ?? join(import.meta.dirname, '..', 'world', 'hands'), zone = env['HOUSE_ZONE'] ?? 'America/Chicago';
const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');
/** It cannot be done, and nothing has changed. */
class No extends Error {}

// ---- a job, as it is handed in

function readJob(text: string | undefined, brain: Brain): House {
  let job: House;
  try { job = JSON.parse(text ?? '') as House; } catch { throw new No('this is not JSON'); }
  if (typeof job !== 'object' || job === null || Array.isArray(job)) throw new No('a job is an object');
  if (typeof job.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(job.id)) throw new No('`id` has to be 1 to 40 small letters, digits and dashes');
  if (typeof job.machine !== 'string' || !/^[\w-]+$/.test(job.machine) || !existsSync(join(hands, `${job.machine}.ts`))) throw new No(`there is no machine ${JSON.stringify(job.machine)}`);
  if (!Array.isArray(job.args) || job.args.some(a => typeof a !== 'string' || a.includes('\0'))) throw new No('`args` has to be a list of texts');
  const wrong = wrongWhen(job.when); if (wrong) throw new No(wrong);
  if (job.animal !== undefined && (typeof job.animal !== 'string' || !job.animal.trim())) throw new No('`animal` has to be a name');
  if (job.quiet !== undefined && !(Array.isArray(job.quiet) && job.quiet.length === 2 && job.quiet.every(isTime) && job.quiet[0] !== job.quiet[1])) throw new No('`quiet` has to be two times, like ["21:00", "08:00"]');
  if (job.after !== undefined && !(typeof job.after === 'string' && job.after !== job.id && brain.named(job.after))) throw new No(`\`after\`: there is no job ${JSON.stringify(job.after)} to wait for`);
  return job;
}
/** Somebody is still at it, or a person still has to say something. */
const busy = (brain: Brain, k: Kept, at: number): boolean => k.runs.some(r => ['waiting', 'working'].includes(brain.state(r, at)) || brain.question(r, at) !== null);
const inUse = (brain: Brain, k: Kept, at: number): boolean => { const t = brain.nextTime(k); return t !== null && (t.at > at || 'every' in k.job.when) || busy(brain, k, at); };
const attempt = (t: Try, run: Run, startedHere = false): Attempt => new Attempt(data, t.n, t.boot, [`${run.job.job.machine}.ts`, `--for ${iso(run.for)}`], startedHere);

// ---- the commands

type Put = Parameters<Parameters<Book['write']>[0]>[1];
/** Attempts that are written down and have not begun yet never will. After that, "canceled" is true. */
const takeBack = (runs: Run[], put: Put, at: number): void => { for (const run of runs) for (const t of run.tries) if (t.ended === null && attempt(t, run).void()) put({ at, fact: 'ended', try: t.n, code: 'never' }); };

const writeDown = (brain: Brain, put: Put, at: number): void => { for (const d of brain.come(at)) put({ at, fact: 'came', job: d.job, for: d.for, paper: d.paper }); };

const commands: Record<string, (book: Book, at: number, ...words: string[]) => object> = {
  add: (book, at, text) => book.write((brain, put) => {
    const job = readJob(text, brain), old = brain.named(job.id);
    if (old && isDeepStrictEqual(old.job, job)) return { ok: true };
    if (old && inUse(brain, old, at)) throw new No(`there is another job with the name ${job.id}`);
    if (next(job.when, at, zone) === null) throw new No('the only time of this job is over');
    put({ at, fact: 'added', job }); return { ok: true };
  }),
  cancel: (book, at, id = '') => book.write((brain, put) => {
    const k = brain.named(id); if (!k) throw new No(`there is no job ${JSON.stringify(id)}`);
    writeDown(brain, put, at);
    if (!inUse(brain, k, at)) throw new No('this job is over');
    put({ at, fact: 'canceled', job: k.n, by: 'cancel' }); takeBack(k.runs, put, at); return { ok: true };
  }),
  answer: (book, at, id = '', word, who = 'somebody') => book.write((brain, put) => {
    const known = /^q\d+$/.test(id) ? brain.tries.get(Number(id.slice(1))) : undefined; if (word !== 'yes' && word !== 'no') throw new No('the answer has to be yes or no');
    if (known?.t.later?.who !== undefined) { if (known.t.later.did === (word === 'yes')) return { ok: true }; throw new No(`${known.t.later.who} has already said ${known.t.later.did ? 'yes' : 'no'}`); }
    if (!known || brain.question(known.run, at) !== known.t) throw new No('there is no such question any more');
    put({ at, fact: 'answered', try: known.t.n, yes: word === 'yes', who }); return { ok: true };
  }),
  list: (book, at) => book.brain.list(at),

  // "Biscuit, seven o'clock, done, Mags": this one is left out, and only this one.
  hand: (book, at, id = '', who = 'somebody') => book.write((brain, put) => {
    const k = brain.named(id); if (!k) throw new No(`there is no job ${JSON.stringify(id)}`);
    writeDown(brain, put, at);
    const latest = [...brain.jobs.values()].filter(o => o.job.id === id).flatMap(o => o.runs).filter(r => !r.hand).sort((a, b) => b.for - a.for)[0], coming = brain.nextTime(k);
    if (latest && at - latest.for < 3 * 3600_000 && !(coming && coming.at - at < at - latest.for && brain.state(latest, at) === 'done')) {
      takeBack([latest], put, at);
      const state = brain.state(latest, at), twice = state === 'done' || state === 'working' || (state === 'unsure' && !latest.tries.every(t => t.later));
      put({ at, fact: 'by-hand', job: latest.job.n, for: latest.for, who, twice });
      return twice ? { ok: true, warning: brain.note(latest, at) } : { ok: true, for: iso(latest.for) };
    }
    if (!coming || coming.at - at > 3 * 3600_000) throw new No('there is no time of this job within three hours');
    put({ at, fact: 'came', job: k.n, for: coming.at, paper: coming.paper }); put({ at, fact: 'by-hand', job: k.n, for: coming.at, who, twice: false });
    return { ok: true, for: iso(coming.at) };
  }),
  // A new dose, in one move. What has come already is finished in the old way.
  change: (book, at, id = '', text) => book.write((brain, put) => {
    const old = brain.named(id), job = readJob(text, brain); if (!old) throw new No(`there is no job ${JSON.stringify(id)}`);
    if (job.id !== id) throw new No('the name has to stay the same');
    if (isDeepStrictEqual(old.job, job)) return { ok: true };
    if (next(job.when, at, zone) === null) throw new No('the only time of this job is over');
    writeDown(brain, put, at);
    put({ at, fact: 'canceled', job: old.n, by: 'change' }); put({ at, fact: 'added', job }); return { ok: true };
  }),
  // Everything for this animal, also a text that only has its name in the words.
  gone: (book, at, ...words) => book.write((brain, put) => {
    const name = words.join(' ').trim(); if (!name) throw new No('who?');
    writeDown(brain, put, at);
    const word = new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu'), all = [...brain.jobs.values()].filter(k => !k.canceled && (k.job.animal !== undefined ? k.job.animal.toLowerCase() === name.toLowerCase() : k.job.args.some(a => word.test(a))) && inUse(brain, k, at));
    if (all.length === 0) throw new No(`there is nothing for ${name}`);
    for (const k of all) { put({ at, fact: 'canceled', job: k.n, by: 'gone' }); takeBack(k.runs, put, at); }
    return { ok: true, stopped: all.map(k => k.job.id) };
  }),
  heard: (book, at) => book.write((_brain, put) => { put({ at, fact: 'heard' }); return { ok: true }; }),
};

// ---- the scheduler itself

function run(): void {
  if (!onlyOne(data)) { console.error('Somebody else is the scheduler.'); process.exit(3); }
  const book = new Book(data, zone), attempts = new Map<number, Attempt>(), awake = new Map<number, number>(), asking = new Set<number>(), rest = Math.min(250, Math.max(15, realMs(1000)));
  let last = now();

  const words = (r: Run): string[] => { const { machine, args, id } = r.job.job; return [process.execPath, join(hands, `${machine}.ts`), ...args, '--for', iso(r.for), ...(machine === 'invoice' ? ['--key', `${id} ${iso(r.for)}`] : [])]; };
  /** The feeder knows whether it has filled the bowl. */
  const ask = (t: Try, r: Run): void => {
    if (asking.has(t.n)) return; asking.add(t.n);
    execFile(process.execPath, [join(hands, `${r.job.job.machine}.ts`), 'asked', r.job.job.args[0] ?? '', '--for', iso(r.for)], { timeout: 20_000 }, (error, stdout) => {
      let did: unknown; try { did = (JSON.parse(stdout) as { did: unknown }).did; } catch { /* it has said something else */ }
      const again = (): void => { setTimeout(() => asking.delete(t.n), realMs(20_000)); };
      if (error || typeof did !== 'boolean') again();
      else try { book.write((_brain, put) => put({ at: now(), fact: 'looked', try: t.n, did })); } catch { again(); }
    });
  };

  let tidied = -Infinity;
  /** True if there is more to do at once. */
  const round = (): boolean => {
    const at = now(), slept = at - last > 60_000 && realMs(at - last) > 3000, step = slept ? 0 : at - last; last = at;
    book.read();
    // 1. What has ended?
    const over: { n: number; code: number | 'never' | 'nobody knows' }[] = [];
    for (const { t, run: r } of book.brain.tries.values()) {
      if (t.ended !== null) { attempts.delete(t.n); awake.delete(t.n); continue; }
      const a = attempts.get(t.n) ?? attempt(t, r); attempts.set(t.n, a);
      awake.set(t.n, (awake.get(t.n) ?? Math.min(at - t.at, HANGS - 40_000)) + step);
      if (slept && awake.get(t.n)! > 0) awake.set(t.n, 0);
      const code = a.look(); if (code !== null) over.push({ n: t.n, code });
    }
    if (over.length > 0) book.write((brain, put) => { for (const o of over) if (brain.tries.get(o.n)!.t.ended === null) put({ at, fact: 'ended', try: o.n, code: o.code }); });
    // 2. What is to do?
    const todo = book.brain.todo(at, t => awake.get(t.n) ?? 0), come = todo.some(d => d.do === 'write down'), start = todo.filter(d => d.do === 'start');
    for (const d of todo) {
      if (d.do === 'look') ask(d.try, d.run);
      if (d.do === 'stop') attempts.get(d.try.n)?.halt();
    }
    if (come) book.write((brain, put) => writeDown(brain, put, at));
    if (start.length > 0) {
      for (const { n, run: r, until } of book.begin(start.map(d => ({ job: d.run.job.n, for: d.run.for })), now(), bootTime())) { const a = attempt(r.tries.at(-1)!, r, true); attempts.set(n, a); awake.set(n, 0); a.start(words(r), Date.now() + realMs(until - now())); }
    }
    if (at - tidied > 3600_000) { tidied = at; tidy(data, n => { const t = book.brain.tries.get(n)?.t; return t !== undefined && t.ended !== null && at - t.ended > 24 * 3600_000; }); }
    return come;
  };
  /** Whatever goes wrong in a round, a full disk for example: what cannot be written down is not begun, and the next round tries again. The list says that nobody is at work. */
  const go = (): void => { let soon = false; try { soon = round(); } catch (e) { console.error(new Date().toISOString(), String(e)); setTimeout(go, 1000); return; } setTimeout(go, soon ? 0 : rest); };
  go();
}

const [, , command = '', ...rest] = process.argv;
if (command === 'run') run();
else {
  const say = (what: object, code: number): void => { process.stdout.write(`${JSON.stringify(what)}\n`, () => process.exit(code)); };
  const does = Object.hasOwn(commands, command) ? commands[command] : undefined;
  if (!does) say({ error: 'run, add, cancel, answer, list, hand, change, gone or heard' }, 1);
  else try { say(does(new Book(data, zone), now(), ...rest), 0); } catch (e) { if (e instanceof No) say({ error: e.message }, 1); else throw e; }
}
