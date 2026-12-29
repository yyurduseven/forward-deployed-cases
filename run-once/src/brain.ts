// The part that decides. Facts and a second go in, what to do comes out. No clock, no disk, no process: the page in the browser uses it, too.
import type { Job, Moment, RunState } from '../world/types.ts';
import { HANGS, NIGHT, QUESTION, pause, policy } from './policy.ts';
import { next, quietUntil, wall } from './when.ts';
import type { Time } from './when.ts';

/** A job of the contract, and what Mags needs beyond it. */
export type House = Job & {
  /** For whom. `gone Pepper` stops everything for Pepper. */ animal?: string;
  /** A shot waits for this bowl, and then as long as on a normal day. */ after?: string;
  /** No texts between these times. */ quiet?: [string, string];
};

export type Fact = { at: number } & (
  | { fact: 'added'; job: House }
  | { fact: 'canceled'; job: number; by: 'cancel' | 'change' | 'gone' }
  | { fact: 'came'; job: number; for: number; paper: string }
  | { fact: 'begun'; job: number; for: number; until: number; boot: number }
  | { fact: 'ended'; try: number; code: number | 'never' | 'nobody knows' }
  | { fact: 'looked'; try: number; did: boolean }
  | { fact: 'answered'; try: number; yes: boolean; who: string }
  | { fact: 'by-hand'; job: number; for: number; who: string; twice: boolean }
  | { fact: 'heard' });

export interface Try { n: number; at: number; until: number; boot: number; ended: number | null; code: number | 'never' | 'nobody knows' | null; /** What we found out later: from the feeder, or from a person. */ later: { did: boolean; at: number; who?: string } | null }
export interface Run { job: Kept; for: number; paper: string; seen: number; tries: Try[]; hand: { who: string; at: number; twice: boolean } | null; /** Nothing more to do here, unless a new fact comes. Only to save work. */ settled: boolean }
/** `n` is the number of the fact that added it. A changed job has the same name and another number. */
export interface Kept { n: number; job: House; added: number; canceled: { at: number; by: 'cancel' | 'change' | 'gone' } | null; /** Its times up to here have been written down. */ upTo: number; /** The one after that. `undefined`: not worked out yet. */ coming: Time | null | undefined; runs: Run[] }

export type Doing =
  | { do: 'write down'; job: number; for: number; paper: string }
  | { do: 'start'; run: Run; until: number }
  | { do: 'stop'; try: Try }
  | { do: 'look'; try: Try; run: Run };

const did = (t: Try): boolean => t.later ? t.later.did : t.code === 0 || t.code === 9;
const didNot = (t: Try): boolean => t.later ? !t.later.did : t.code === 'never' || t.code === 4 || t.code === 2;
const doubtful = (t: Try): boolean => t.ended !== null && !did(t) && !didNot(t);

const newer = (a: Run, b: Run): boolean => a.for > b.for || (a.for === b.for && (a.paper > b.paper || (a.paper === b.paper && a.job.n > b.job.n)));

export class Brain {
  readonly jobs = new Map<number, Kept>();
  readonly tries = new Map<number, { t: Try; run: Run }>();
  readonly runs: Run[] = [];
  /** For each lamp and door: the newest time that has come, and the machine that is at it. */ private readonly newest = new Map<string, Run>();
  heard = -Infinity;
  /** The number of the last fact that we have read. */ last = 0;
  readonly zone: string;
  constructor(zone: string) { this.zone = zone; }

  // ---- reading the diary

  read(n: number, f: Fact): void {
    this.last = n;
    switch (f.fact) {
      case 'added': this.jobs.set(n, { n, job: f.job, added: f.at, canceled: null, upTo: f.at, coming: undefined, runs: [] }); break;
      case 'canceled': this.jobs.get(f.job)!.canceled = { at: f.at, by: f.by }; break;
      case 'came': { const k = this.jobs.get(f.job)!, run: Run = { job: k, for: f.for, paper: f.paper, seen: f.at, tries: [], hand: null, settled: false }; k.runs.push(run); k.upTo = Math.max(k.upTo, f.for); k.coming = undefined; this.runs.push(run); const old = this.newest.get(this.thing(run)); if (!old || newer(run, old)) this.newest.set(this.thing(run), run); break; }
      case 'begun': { const run = this.run(f.job, f.for)!, t: Try = { n, at: f.at, until: f.until, boot: f.boot, ended: null, code: null, later: null }; run.tries.push(t); this.tries.set(n, { t, run }); break; }
      case 'ended': { const { t, run } = this.tries.get(f.try)!; if (t.ended === null) { t.ended = f.at; t.code = f.code; run.settled = false; } break; }
      case 'looked': this.tries.get(f.try)!.t.later = { did: f.did, at: f.at }; break;
      case 'answered': { const { t, run } = this.tries.get(f.try)!; t.later = { did: f.yes, at: f.at, who: f.who }; run.settled = false; break; }
      case 'by-hand': { const run = this.run(f.job, f.for)!; run.hand = { who: f.who, at: f.at, twice: f.twice }; run.settled = false; break; }
      case 'heard': this.heard = f.at; break;
    }
  }
  run(job: number, at: number): Run | undefined { return this.jobs.get(job)?.runs.find(r => r.for === at); }
  /** The job that has this name now. */
  named(id: string): Kept | undefined { return [...this.jobs.values()].findLast(k => k.job.id === id && !k.canceled); }
  nextTime(k: Kept): Time | null { return k.canceled ? null : k.coming !== undefined ? k.coming : (k.coming = next(k.job.when, k.upTo, this.zone)); }

  // ---- what follows from the facts

  /** Something new may still be begun for a time that has come. A changed job finishes what has come; the new one begins with the next time. */
  private wanted(run: Run): boolean { return run.job.canceled === null || run.job.canceled.by === 'change'; }
  private open(run: Run): Try | undefined { return run.tries.find(t => t.ended === null); }
  /** For the same lamp or door, a newer time has come. */
  private older(run: Run): boolean { return this.newest.get(this.thing(run)) !== run; }
  private thing(run: Run): string { return JSON.stringify([run.job.job.machine, run.job.job.args[0]]); }

  /** The last second at which a machine may be started for it. */
  private lastStart(run: Run): number {
    const p = policy(run.job.job.machine), quiet = run.job.job.quiet; let worth = p.worth;
    if (quiet && worth !== Infinity) for (let t = run.for, left = worth; ; ) { // quiet hours do not count
      const end = quietUntil(t, quiet, this.zone); if (end !== null) { worth += end - t; t = end; continue; }
      const step = Math.min(left, 15 * 60_000); t += step; left -= step; if (left <= 0) break;
    }
    return run.for + worth - p.margin;
  }
  /** A shot waits for the newest bowl before it. From when on it may be given, or why it may not. */
  private bowl(run: Run): number | string {
    const after = run.job.job.after; if (!after) return -Infinity;
    const bowls = this.runs.filter(r => r.job.job.id === after && r.for <= run.for && r.for > run.for - 12 * 3600_000), last = bowls.sort((a, b) => b.for - a.for)[0];
    if (!last) return 'no bowl was planned before it';
    const full = last.hand ? last.hand.at : last.tries.filter(did).map(t => t.later?.at ?? t.ended!)[0];
    return full === undefined ? 'the bowl has not gone down' : full + (run.for - last.for) - 60_000; // the bowl itself takes a moment on a good day, too
  }

  state(run: Run, now: number): RunState {
    if (run.hand) return run.hand.twice ? 'unsure' : 'done';
    if (run.tries.some(did)) return 'done';
    if (this.open(run)) return 'working';
    const p = policy(run.job.job.machine), doubts = run.tries.filter(doubtful), worth = this.wanted(run) && now <= this.lastStart(run) && !(p.newest && this.older(run));
    if (doubts.length === 0) return worth ? 'waiting' : 'missed';
    if (p.doubt === 'ask the machine') return 'working'; // it is being asked right now
    if (p.doubt === 'ask a person' || p.doubt === 'nothing' || (p.doubt === 'again once' && doubts.length >= 2)) return 'unsure';
    return worth ? 'waiting' : 'unsure';
  }
  /** The attempt that a person has to say something about. */
  question(run: Run, now: number): Try | null {
    if (run.hand || policy(run.job.job.machine).doubt !== 'ask a person' || run.job.canceled?.by === 'gone' || run.tries.some(did)) return null;
    const t = run.tries.find(doubtful); return t && now < t.ended! + QUESTION ? t : null;
  }

  // ---- what to do

  /** Whether a machine may be started for it in this second, and until when. */
  startable(run: Run, now: number): number | null {
    const { machine, quiet } = run.job.job, p = policy(machine), until = this.lastStart(run);
    if (this.state(run, now) !== 'waiting' || now < run.for || now > until) return null;
    if (quiet && quietUntil(now, quiet, this.zone) !== null) return null;
    const bowl = this.bowl(run); if (typeof bowl === 'string' || now < bowl) return null;
    if (p.newest && this.runs.some(o => !o.settled && o !== run && this.thing(o) === this.thing(run) && this.open(o))) return null; // the old one has to be dead first
    const last = run.tries.at(-1); if (last?.ended && now < last.ended + pause(run.tries.filter(t => didNot(t) && t.code !== 'never').length)) return null;
    return until;
  }
  /** Times that have come and are not written down yet. Has to be done before a job is canceled, too: what came while we were away has to be on the list. */
  come(now: number): Extract<Doing, { do: 'write down' }>[] {
    const out: Extract<Doing, { do: 'write down' }>[] = [];
    for (const k of this.jobs.values()) for (let t = this.nextTime(k); t && t.at <= now; t = next(k.job.when, t.at, this.zone)) out.push({ do: 'write down', job: k.n, for: t.at, paper: t.paper });
    return out;
  }
  /** `awake`: for how long this attempt has been running while we were awake. */
  todo(now: number, awake: (t: Try) => number): Doing[] {
    const out: Doing[] = this.come(now);
    for (const run of this.runs) {
      if (run.settled) continue;
      const p = policy(run.job.job.machine), t = this.open(run);
      if (t) { if (awake(t) > HANGS || run.hand || (p.newest && this.older(run))) out.push({ do: 'stop', try: t }); continue; }
      if (p.doubt === 'ask the machine' && !run.hand) { const d = run.tries.find(doubtful); if (d) out.push({ do: 'look', try: d, run }); }
      const until = this.startable(run, now); if (until !== null) { out.push({ do: 'start', run, until }); continue; }
      const state = this.state(run, now); if (state === 'done' || state === 'missed' || (state === 'unsure' && !this.question(run, now))) run.settled = true;
    }
    return out;
  }

  // ---- what people see

  private hour(ms: number): string { const t = wall(ms, this.zone).slice(11, 16), h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'in the morning' : h < 18 ? 'in the afternoon' : 'in the evening'}`; }
  private who(run: Run): string { return run.job.job.animal ?? run.job.job.args[0] ?? run.job.job.id; }
  note(run: Run, now: number): string | null {
    if (run.hand) return run.hand.twice ? `${this.who(run)} may have had two. ${run.hand.who} has given it by hand, and the machine was at it as well` : `${run.hand.who} has done it by hand`;
    const later = run.tries.findLast(t => t.later?.who); if (later) return `${later.later!.who} says ${later.later!.did ? 'yes' : 'no'}`;
    if (run.job.job.after && !run.tries.some(did)) { const b = this.bowl(run); if (typeof b === 'string') return b; if (b > now) return `waits until ${this.hour(b)}, because the bowl came late`; }
    return null;
  }
  /** Since when nobody has looked after the list. A scheduler that is dead looks just like one that has nothing to do, so the list has to say it. */
  alone(now: number): number | null { const first = Math.min(...this.come(now).map(c => c.for)); return now - first > 3 * 60_000 ? first : null; }
  /** Why the bell rings now. Insulin, and a door that is open at night. Nothing else, ever, but this: that nobody is at work. */
  bell(now: number): { since: number; text: string }[] {
    const out: { since: number; text: string }[] = [], night = quietUntil(now, NIGHT, this.zone) !== null, alone = this.alone(now);
    if (alone !== null) return [{ since: alone, text: `Nobody is at work since ${this.hour(alone)}. Take the paper, and start the scheduler again` }]; // this one does not stop because somebody has heard it
    for (const run of this.runs) {
      const { machine, args, after } = run.job.job, state = this.state(run, now), at = `${this.who(run)}, ${this.hour(run.for)}`;
      if (run.job.canceled?.by === 'gone') continue;
      if (run.hand?.twice) out.push({ since: run.hand.at, text: `${at}: may have had two. Syrup on the gums, and call the vet` });
      if (machine === 'dispenser' && now - run.for < QUESTION) {
        const q = this.question(run, now); if (q) out.push({ since: q.ended!, text: `${at}: nobody knows if the insulin was given` });
        else if (state === 'missed') out.push({ since: Math.min(now, this.lastStart(run)), text: `${at}: no insulin was given` });
        else if (state === 'waiting' && after && now > run.for + 60_000 && typeof this.bowl(run) === 'string') out.push({ since: run.for, text: `${at}: the insulin is held back, the bowl has not gone down` });
      }
      if (machine === 'door' && args[1] === 'close' && night && (state === 'waiting' || state === 'working') && now > run.for + 10 * 60_000) out.push({ since: run.for, text: `The ${args[0]} door is still open` });
    }
    return out.filter(b => b.since > this.heard);
  }
  questionText(run: Run): string {
    const h = this.hour(run.for);
    return `${this.who(run)}, ${h}: did the insulin go in? Look in the drawer under the dispenser for a cap with a ${h.split(':')[0]} on it. If you cannot tell, leave this open: then nothing is given.`;
  }
  list(now: number) {
    const iso = (ms: number): Moment => new Date(ms).toISOString().replace('.000Z', 'Z'), runs = [...this.runs].sort((a, b) => a.for - b.for);
    return {
      jobs: [...this.jobs.values()].flatMap(k => { let t = this.nextTime(k); while (t && t.at <= now) t = next(k.job.when, t.at, this.zone); return t ? [{ ...k.job, next: iso(t.at) }] : []; }),
      runs: runs.map(r => { const note = this.note(r, now); return { job: r.job.job.id, for: iso(r.for), state: this.state(r, now), ...(note ? { note } : {}) }; }),
      questions: runs.flatMap(r => { const q = this.question(r, now); return q ? [{ id: `q${q.n}`, job: r.job.job.id, for: iso(r.for), since: iso(q.ended!), text: this.questionText(r) }] : []; }),
      bell: this.bell(now).map(b => ({ since: iso(b.since), text: b.text })),
    };
  }
}
