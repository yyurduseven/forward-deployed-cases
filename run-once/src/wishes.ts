// What people want from the list: add, cancel, answer, by hand, change, gone. Each wish is decided with the pen in the hand: it sees the newest facts, and either writes or says why not.
// No process, no disk, no clock of its own, so that thousands of pretended nights can use it, too.
import type { Brain, Fact, House, Kept, Run, Try } from './brain.ts';
import { HOUR } from './policy.ts';
import { isTime, next, wrongWhen } from './when.ts';

/** It cannot be done, and nothing has changed. */
export class No extends Error {}
export interface Pen {
  brain: Brain; at: number; put: (fact: Fact) => number;
  /** Whether there is such a machine. */ machine: (name: string) => boolean;
  /** Takes back an attempt that is written down and has not begun. False if it is too late. */ takeBack: (t: Try, run: Run) => boolean;
}
type Reply = { ok: true } & Record<string, unknown>;

export function readJob({ brain, machine }: Pen, text: string | undefined): House {
  let job: House;
  try { job = JSON.parse(text ?? '') as House; } catch { throw new No('this is not JSON'); }
  if (typeof job !== 'object' || job === null || Array.isArray(job)) throw new No('a job is an object');
  if (typeof job.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(job.id)) throw new No('`id` has to be 1 to 40 small letters, digits and dashes');
  if (typeof job.machine !== 'string' || !/^[\w-]+$/.test(job.machine) || !machine(job.machine)) throw new No(`there is no machine ${JSON.stringify(job.machine)}`);
  if (!Array.isArray(job.args) || job.args.some(a => typeof a !== 'string' || a.includes('\0'))) throw new No('`args` has to be a list of texts');
  const wrong = wrongWhen(job.when); if (wrong) throw new No(wrong);
  // Any other field is kept and means nothing to us. `care` is ours, and there we are strict: a wish that is misunderstood is worse than one that is refused.
  const care: unknown = job.care; if (care === undefined) return job;
  if (typeof care !== 'object' || care === null || Array.isArray(care) || Object.keys(care).some(k => !['animal', 'after', 'quiet'].includes(k))) throw new No('`care` may have `animal`, `after` and `quiet`');
  const { animal, after, quiet } = care as Record<string, unknown>;
  if (animal !== undefined && (typeof animal !== 'string' || !animal.trim())) throw new No('`animal` has to be a name');
  if (after !== undefined && (job.machine !== 'dispenser' || typeof after !== 'string' || brain.named(after)?.job.machine !== 'feeder')) throw new No('`after` is for insulin, and names the job that fills the bowl');
  if (quiet !== undefined && (job.machine !== 'text' || !(Array.isArray(quiet) && quiet.length === 2 && quiet.every(isTime) && quiet[0] !== quiet[1]))) throw new No('`quiet` is for texts, and has two times, like ["21:00", "08:00"]');
  return job;
}
/** Times that have come and that nobody has written down: they belong to the list as it was then. */
export const writeDown = ({ brain, put, at }: Pen): void => { for (const d of brain.come(at)) put({ at, fact: 'came', job: d.job, for: d.for, paper: d.paper }); };
/** Attempts that are written down and have not begun yet never will. After that, "canceled" is true. */
const stop = ({ put, at, takeBack }: Pen, runs: Run[]): void => { for (const run of runs) for (const t of run.tries) if (t.ended === null && takeBack(t, run)) put({ at, fact: 'ended', try: t.n, code: 'never' }); };
/** Somebody is still at it, or a person still has to say something. */
const busy = ({ brain, at }: Pen, k: Kept): boolean => k.runs.some(r => ['waiting', 'working'].includes(brain.state(r, at)) || brain.question(r, at) !== null);
const inUse = (pen: Pen, k: Kept): boolean => pen.brain.nextTime(k) !== null || busy(pen, k);
const named = ({ brain }: Pen, id: string): Kept => { const k = brain.named(id); if (!k) throw new No(`there is no job ${JSON.stringify(id)}`); return k; };
/** Whether two jobs say the same, in whatever order. */
const same = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Array.isArray(a) === Array.isArray(b) && Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => Object.hasOwn(b, k) && same(v, (b as Record<string, unknown>)[k])));

export function add(pen: Pen, text: string | undefined): Reply {
  const { brain, put, at } = pen; writeDown(pen);
  const job = readJob(pen, text), old = brain.named(job.id);
  if (old && same(old.job, job)) return { ok: true };
  if (old && inUse(pen, old)) throw new No(`there is another job with the name ${job.id}`);
  if (next(job.when, at, brain.zone) === null) throw new No('the only time of this job is over');
  put({ at, fact: 'added', job }); const ours = ['animal', 'after', 'quiet'].filter(k => Object.hasOwn(job, k)); return { ok: true, ...(ours.length ? { note: `${ours.join(', ')}: this means nothing to us here. It has to be inside "care"` } : {}) };
}
export function cancel(pen: Pen, id: string): Reply {
  const k = named(pen, id); writeDown(pen);
  if (!inUse(pen, k)) throw new No('this job is over');
  pen.put({ at: pen.at, fact: 'canceled', job: k.n, by: 'cancel' }); stop(pen, k.runs); return { ok: true };
}
export function answer(pen: Pen, id: string, word: string | undefined, who: string): Reply {
  const { brain, put, at } = pen, n = /^q\d+$/.test(id) ? Number(id.slice(1)) : NaN, t = brain.tries.get(n)?.t ?? null, run = brain.tries.get(n)?.run ?? brain.numbered.get(n), q = run && brain.question(run, at);
  if (word !== 'yes' && word !== 'no' && word !== 'by-hand') throw new No('the answer has to be yes, no or by-hand');
  if (!run) throw new No('there is no such question');
  // "By hand" is not an opinion about the question, it is a shot. It counts, also if somebody else was faster with a word.
  if (word === 'by-hand') { if (!who.trim() || who === 'somebody') throw new No('who has given it? answer <question> by-hand <name>'); if (q?.n === n && q.t) put({ at, fact: 'answered', try: n, yes: false, who }); return given(pen, run, who); }
  const before = t ? t.later : run.cleared && { did: false, who: run.cleared.who };
  if (before?.who !== undefined && q?.n !== n) { if (before.did === (word === 'yes')) return { ok: true }; throw new No(`${before.who} has already said ${before.did ? 'yes' : 'no'}`); }
  if (q?.n !== n) throw new No('there is no such question any more');
  if (q.t) put({ at, fact: 'answered', try: n, yes: word === 'yes', who }); else if (word === 'no') put({ at, fact: 'cleared', job: run.kept.n, for: run.for, who }); else put({ at, fact: 'by-hand', job: run.kept.n, for: run.for, who, twice: false });
  return { ok: true };
}
const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');
/** A person has given it. If anybody else has, or the machine, or perhaps: then there may have been two. */
function given(pen: Pen, run: Run, who: string): Reply {
  const { brain, put, at } = pen, about = { for: iso(run.for), ...(run.what.care?.animal ? { animal: run.what.care.animal } : {}) };
  if (run.hand && run.hand.who.split(' and ').includes(who)) return { ok: true, ...about };
  stop(pen, [run]);
  const maybe = (t: Try): boolean => (t.later ? t.later.did : t.code !== 'never' && t.code !== 2 && t.code !== 4), asked = brain.question(run, at)?.t != null, twice = run.hand !== null || run.tries.some(maybe) || brain.another(run, at) !== null; // too close to another shot for this animal
  put({ at, fact: 'by-hand', job: run.kept.n, for: run.for, who: run.hand ? `${run.hand.who} and ${who}` : who, twice });
  return { ok: true, ...about, ...(twice ? { warning: `${brain.note(run, at)}${asked ? '. If somebody has looked first and there was no cap, answer the question with by-hand instead, next time' : ''}` } : {}) };
}
/** The time of this job that a person means: the nearest one within three hours, and rather one that is still open. */
function meant({ brain, at }: Pen, id: string): { k: Kept; run: Run | null } {
  const all = [...brain.jobs.values()].filter(k => k.job.id === id), k = brain.named(id) ?? all.at(-1); if (!k) throw new No(`there is no job ${JSON.stringify(id)}`);
  const near = (t: number): number => Math.abs(t - at), open = (r: Run): boolean => ['waiting', 'working', 'unsure'].includes(brain.state(r, at)), coming = brain.nextTime(k);
  const run = all.flatMap(o => o.runs).filter(r => near(r.for) < 3 * HOUR).sort((a, b) => Number(open(b)) - Number(open(a)) || near(a.for) - near(b.for))[0];
  if (run && (open(run) || !coming || near(run.for) <= near(coming.at))) return { k, run };
  if (!coming || near(coming.at) > 3 * HOUR) throw new No('there is no time of this job within three hours');
  return { k, run: null };
}
/** "Biscuit, seven o'clock, done, Mags": this one is left out, and only this one. */
export function hand(pen: Pen, id: string, who: string): Reply {
  if (!who.trim()) throw new No('who has given it? If two people have done it, their names are how we know'); writeDown(pen);
  const { k, run } = meant(pen, id); if (run) return given(pen, run, who);
  const coming = pen.brain.nextTime(k)!; pen.put({ at: pen.at, fact: 'came', job: k.n, for: coming.at, paper: coming.paper }); return given(pen, pen.brain.run(k.n, coming.at)!, who);
}
/** "It was Juniper, not Biscuit." Takes back what this person has said, and the shot is open again. */
export function mistake(pen: Pen, id: string, who: string): Reply {
  writeDown(pen); const { run } = meant(pen, id); if (!run?.hand || run.hand.who !== who) throw new No(`${who || 'nobody'} has not said that ${id} was given by hand`);
  pen.put({ at: pen.at, fact: 'not-by-hand', job: run.kept.n, for: run.for, who }); return { ok: true, for: iso(run.for), now: pen.brain.state(run, pen.at) };
}
/** A new dose or a new hour, in one move. It says when it is due next. */
export function change(pen: Pen, id: string, text: string | undefined): Reply {
  const { brain, put, at } = pen, k = named(pen, id); writeDown(pen);
  const job = readJob(pen, text); if (job.id !== id) throw new No('the name has to stay the same');
  if (next(job.when, at, brain.zone) === null) throw new No('the only time of this job is over');
  if (same(k.job, job)) { const t = brain.nextTime(k); return { ok: true, ...(t ? { next: iso(t.at) } : {}) }; }
  stop(pen, k.runs); put({ at, fact: 'changed', job: k.n, to: job, ...brain.change(k, job, at) });
  // What has come and has not begun is done in the new way. What is under way is not, and somebody has to know.
  const open = k.runs.filter(r => brain.state(r, at) === 'waiting').at(-1), under = k.runs.filter(r => brain.state(r, at) === 'working').at(-1);
  const t = brain.nextTime(k); return { ok: true, ...(open ? { now: `${iso(open.for)} is still open, and is done in the new way` } : under ? { warning: `${iso(under.for)} is under way, in the old way` } : {}), ...(t ? { next: iso(t.at) } : {}) };
}
/** Everything for this animal, also a text that only has its name in the words, and a question about a job that was canceled before. */
export function gone(pen: Pen, name: string): Reply {
  const { brain, put, at } = pen; if (!name) throw new No('who?');
  writeDown(pen);
  const word = new RegExp(`(?<![\\p{L}\\d])${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'iu'), about = (j: House): boolean => (j.care?.animal !== undefined ? j.care.animal.toLowerCase() === name.toLowerCase() : j.args.some(a => word.test(a)));
  const all = [...brain.jobs.values()].filter(k => k.canceled?.by !== 'gone' && about(k.job) && (k.canceled ? busy(pen, k) : inUse(pen, k)));
  if (all.length === 0) throw new No(`there is nothing for ${name}`);
  for (const k of all) { put({ at, fact: 'canceled', job: k.n, by: 'gone' }); stop(pen, k.runs); }
  return { ok: true, stopped: all.map(k => k.job.id) };
}
