// The part that decides. Facts and a second go in, what to do comes out. No clock, no disk, no process: the page in the browser uses it, too.
import type { Job, Moment, RunState } from '../world/types.ts';
import { HANGS, NIGHT, QUESTION, pause, policy } from './policy.ts';
import { moment, next, quietUntil, wall } from './when.ts';
import type { Time } from './when.ts';

/** A job of the contract, and what Mags needs beyond it. All of that is in one field, so that nobody else's field can be mistaken for it. */
export type House = Job & { care?: {
  /** For whom. `gone Pepper` stops everything for Pepper. */ animal?: string;
  /** Only for insulin. The shot waits for this bowl, and then as long as on a normal day. */ after?: string;
  /** Only for texts. None between these times. */ quiet?: [string, string];
} };

export type Fact = { at: number } & (
  | { fact: 'added'; job: House }
  /** The same job from here on in another way. `upTo`: the next time is after this one. `keep`: this time of the old way still comes. */
  | { fact: 'changed'; job: number; to: House; upTo: number; keep: Time | null }
  | { fact: 'canceled'; job: number; by: 'cancel' | 'gone' }
  | { fact: 'came'; job: number; for: number; paper: string }
  | { fact: 'begun'; job: number; for: number; until: number; boot: number }
  /** `when`: the moment at which it ended, if that was before we noticed. */
  | { fact: 'ended'; try: number; code: number | 'never' | 'nobody knows'; when?: number }
  | { fact: 'looked'; try: number; did: boolean }
  | { fact: 'answered'; try: number; yes: boolean; who: string }
  | { fact: 'by-hand'; job: number; for: number; who: string; twice: boolean }
  | { fact: 'heard' });

export interface Try { n: number; at: number; until: number; boot: number; ended: number | null; /** When the machine was over, as well as we know it. */ over: number | null; code: number | 'never' | 'nobody knows' | null; /** What we found out later: from the feeder, or from a person. */ later: { did: boolean; at: number; who?: string } | null }
/** One time of one job. `what` is the job as it was when this time came. */
export interface Run { kept: Kept; what: House; for: number; paper: string; seen: number; tries: Try[]; hand: { who: string; at: number; twice: boolean } | null; /** Nothing more to do here, unless a new fact comes. Only to save work. */ settled: boolean }
/** `n` is the number of the fact that added it. It stays the same when the job is changed. */
export interface Kept { n: number; job: House; canceled: { at: number; by: 'cancel' | 'gone' } | null; /** Its times up to here have been written down. */ upTo: number; keep: Time | null; /** The next one. `undefined`: not worked out yet. */ coming: Time | null | undefined; runs: Run[] }

export type Doing =
  | { do: 'write down'; job: number; for: number; paper: string }
  | { do: 'start'; run: Run; until: number }
  | { do: 'stop'; try: Try }
  | { do: 'look'; try: Try; run: Run };

const did = (t: Try): boolean => t.later ? t.later.did : t.code === 0 || t.code === 9;
const didNot = (t: Try): boolean => t.later ? !t.later.did : t.code === 'never' || t.code === 4 || t.code === 2;
const doubtful = (t: Try): boolean => t.ended !== null && !did(t) && !didNot(t);

const newer = (a: Run, b: Run): boolean => a.for > b.for || (a.for === b.for && (a.paper > b.paper || (a.paper === b.paper && a.kept.n > b.kept.n)));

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
      case 'added': this.jobs.set(n, { n, job: f.job, canceled: null, upTo: f.at, keep: null, coming: undefined, runs: [] }); break;
      case 'changed': { const k = this.jobs.get(f.job)!; k.job = f.to; k.upTo = f.upTo; k.keep = f.keep; k.coming = undefined; break; }
      case 'canceled': { const k = this.jobs.get(f.job)!; k.canceled = { at: f.at, by: f.by }; for (const r of k.runs) r.settled = false; break; }
      case 'came': { const k = this.jobs.get(f.job)!, run: Run = { kept: k, what: k.job, for: f.for, paper: f.paper, seen: f.at, tries: [], hand: null, settled: false }; k.runs.push(run); k.upTo = Math.max(k.upTo, f.for); k.coming = undefined; this.runs.push(run); const old = this.newest.get(this.thing(run)); if (!old || newer(run, old)) this.newest.set(this.thing(run), run); break; }
      case 'begun': { const run = this.run(f.job, f.for)!, t: Try = { n, at: f.at, until: f.until, boot: f.boot, ended: null, over: null, code: null, later: null }; run.tries.push(t); this.tries.set(n, { t, run }); break; }
      case 'ended': { const { t, run } = this.tries.get(f.try)!; if (t.ended === null) { t.ended = f.at; t.over = f.when ?? f.at; t.code = f.code; run.settled = false; } break; }
      case 'looked': this.tries.get(f.try)!.t.later = { did: f.did, at: f.at }; break;
      case 'answered': { const { t, run } = this.tries.get(f.try)!; t.later = { did: f.yes, at: f.at, who: f.who }; run.settled = false; break; }
      case 'by-hand': { const run = this.run(f.job, f.for)!; run.hand = { who: f.who, at: f.at, twice: f.twice }; run.settled = false; break; }
      case 'heard': this.heard = f.at; break;
    }
  }
  run(job: number, at: number): Run | undefined { return this.jobs.get(job)?.runs.find(r => r.for === at); }
  /** The job that has this name now. */
  named(id: string): Kept | undefined { return [...this.jobs.values()].findLast(k => k.job.id === id && !k.canceled); }
  private timeAfter(k: Kept, after: number): Time | null { const t = next(k.job.when, after, this.zone); return k.keep && k.keep.at > after && (!t || k.keep.at < t.at) ? k.keep : t; }
  nextTime(k: Kept): Time | null { return k.canceled ? null : k.coming !== undefined ? k.coming : (k.coming = this.timeAfter(k, k.upTo)); }

  // ---- what follows from the facts

  /** Something new may still be begun for a time that has come. */
  private wanted(run: Run): boolean { return run.kept.canceled === null; }
  private open(run: Run): Try | undefined { return run.tries.find(t => t.ended === null); }
  /** For the same lamp or door, a newer time has come. */
  private older(run: Run): boolean { return this.newest.get(this.thing(run)) !== run; }
  private thing(run: Run): string { return JSON.stringify([run.what.machine, run.what.args[0]]); }

  private readonly lasts = new WeakMap<Run, number>();
  /** The last second at which a machine may be started for it. It never changes, so it is worked out once. */
  private lastStart(run: Run): number { let last = this.lasts.get(run); if (last === undefined) this.lasts.set(run, last = this.workOutLast(run)); return last; }
  private workOutLast(run: Run): number {
    const p = policy(run.what.machine), quiet = run.what.care?.quiet; let worth = p.worth;
    if (quiet && worth !== Infinity) for (let t = run.for, left = worth; ; ) { // quiet hours do not count
      const end = quietUntil(t, quiet, this.zone); if (end !== null) { worth += end - t; t = end; continue; }
      const step = Math.min(left, 15 * 60_000); t += step; left -= step; if (left <= 0) break;
    }
    return run.for + worth - p.margin;
  }
  /** A shot waits for the newest bowl before it. From when on it may be given, or why it may not. */
  private bowl(run: Run): number | string {
    const after = run.what.care?.after; if (!after) return -Infinity;
    const bowls = this.runs.filter(r => r.what.id === after && r.for <= run.for && r.for > run.for - 12 * 3600_000), last = bowls.sort((a, b) => b.for - a.for)[0];
    if (!last) return 'no bowl was planned before it';
    const full = last.hand ? last.hand.at : last.tries.filter(did).map(t => t.later?.at ?? t.over!)[0];
    return full === undefined ? 'the bowl has not gone down' : full + (run.for - last.for) - 60_000; // the bowl itself takes a moment on a good day, too
  }

  state(run: Run, now: number): RunState {
    if (run.hand) return run.hand.twice ? 'unsure' : 'done';
    if (run.tries.some(did)) return 'done';
    if (this.open(run)) return 'working';
    const p = policy(run.what.machine), doubts = run.tries.filter(doubtful), worth = this.wanted(run) && now <= this.lastStart(run) && !(p.newest && this.older(run));
    if (doubts.length === 0) return worth ? 'waiting' : 'missed';
    if (p.doubt === 'ask the machine') return 'working'; // it is being asked right now
    if (p.doubt === 'ask a person' || p.doubt === 'nothing' || (p.doubt === 'again once' && doubts.length >= 2)) return 'unsure';
    return worth ? 'waiting' : 'unsure';
  }
  /** The attempt that a person has to say something about. */
  question(run: Run, now: number): Try | null {
    if (run.hand || policy(run.what.machine).doubt !== 'ask a person' || run.kept.canceled?.by === 'gone' || run.tries.some(did)) return null;
    const t = run.tries.find(doubtful); return t && now < t.ended! + QUESTION ? t : null;
  }

  // ---- a new dose, or a new hour

  /** What changes when a job is done in another way from now on. The dose counts from the next shot, and no day gets two shots or none because the hour has moved. */
  change(k: Kept, to: House, now: number): { upTo: number; keep: Time | null } {
    const period = (paper: string): string => paper.slice(0, 'every' in to.when && to.when.every === 'month' ? 7 : 10), today = period(wall(now, this.zone)), after = Math.max(now, k.upTo);
    const old = this.nextTime(k), fresh = next(to.when, after, this.zone), had = k.runs.some(r => period(r.paper) === (fresh ? period(fresh.paper) : ''));
    if (fresh && had && 'every' in to.when) return { upTo: fresh.at, keep: null }; // today's has come already, in the old way
    const left = old && period(old.paper) === today && (!fresh || period(fresh.paper) !== today); // today's would be lost
    return { upTo: after, keep: left && 'every' in to.when ? old : null };
  }

  // ---- what to do

  /** Whether a machine may be started for it in this second, and until when. */
  startable(run: Run, now: number): number | null {
    const { machine, care } = run.what, quiet = care?.quiet, p = policy(machine), until = this.lastStart(run);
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
    for (const k of this.jobs.values()) for (let t = this.nextTime(k); t && t.at <= now; t = this.timeAfter(k, t.at)) out.push({ do: 'write down', job: k.n, for: t.at, paper: t.paper });
    return out;
  }
  /** `awake`: for how long this attempt has been running while we were awake. */
  todo(now: number, awake: (t: Try) => number): Doing[] {
    const out: Doing[] = this.come(now);
    for (const run of this.runs) {
      if (run.settled) continue;
      const p = policy(run.what.machine), t = this.open(run);
      if (t) { if (awake(t) > HANGS || run.hand || (p.newest && this.older(run))) out.push({ do: 'stop', try: t }); continue; }
      if (p.doubt === 'ask the machine' && !run.hand) { const d = run.tries.find(doubtful); if (d) out.push({ do: 'look', try: d, run }); }
      const until = this.startable(run, now); if (until !== null) { out.push({ do: 'start', run, until }); continue; }
      const state = this.state(run, now); if (state === 'done' || state === 'missed' || (state === 'unsure' && !this.question(run, now))) run.settled = true;
    }
    return out;
  }

  // ---- what people see

  private hour(ms: number): string { const t = wall(ms, this.zone).slice(11, 16), h = Number(t.slice(0, 2)); return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'in the morning' : h < 18 ? 'in the afternoon' : 'in the evening'}`; }
  private who(run: Run): string { return run.what.care?.animal ?? run.what.args[0] ?? run.what.id; }
  note(run: Run, now: number): string | null {
    if (run.hand) return run.hand.twice ? (run.what.machine === 'dispenser' ? `${this.who(run)} may have had two` : 'it may have happened twice') + `: ${run.hand.who} by hand${run.tries.some(t => !didNot(t)) ? ', and the machine was at it as well' : ''}` : `${run.hand.who} has done it by hand`;
    const later = run.tries.findLast(t => t.later?.who); if (later) return `${later.later!.who} says ${later.later!.did ? 'yes' : 'no'}`;
    if (run.what.care?.after && !run.tries.some(did)) { const b = this.bowl(run); if (typeof b === 'string') return b; if (b > now) return `waits until ${this.hour(b)}, because the bowl came late`; }
    return null;
  }
  /** Why the bell rings now, and since when it does. Insulin, and a door that is open at night. Nothing else, but this: that nobody is at work.
   *  `pulse`: when the scheduler has last said that it is alive. A dead one looks just like one that has nothing to do. */
  bell(now: number, pulse?: number | null): { since: number; text: string }[] {
    const out: { since: number; text: string }[] = [], night = quietUntil(now, NIGHT, this.zone);
    for (const run of this.runs) {
      const { machine, args, care } = run.what, state = this.state(run, now), at = `${this.who(run)}, ${this.hour(run.for)}`;
      if (run.kept.canceled?.by === 'gone') continue;
      if (machine === 'dispenser' && now - run.for < QUESTION) {
        const q = this.question(run, now), held = care?.after ? this.bowl(run) : -Infinity;
        if (run.hand?.twice) out.push({ since: run.hand.at, text: `${at}: may have had two. Syrup on the gums, and call the vet` });
        else if (q) out.push({ since: q.ended!, text: `${at}: nobody knows if the insulin was given` });
        else if (state === 'missed' && !run.kept.canceled) out.push({ since: Math.max(this.lastStart(run), run.seen, run.tries.at(-1)?.later?.at ?? 0), text: `${at}: no insulin was given` });
        else if (state === 'waiting' && now > run.for + 60_000 && (typeof held === 'string' || held > now)) out.push({ since: Math.max(run.for + 60_000, run.seen), text: `${at}: the insulin is held back, ${typeof held === 'string' ? held : 'the bowl came late'}` });
      }
      // It rings from eleven on, not from eight. Who has heard something else at nine has not heard this.
      if (machine === 'door' && args[1] === 'close' && night !== null && (state === 'waiting' || state === 'working') && now > run.for + 10 * 60_000) out.push({ since: Math.max(run.for + 10 * 60_000, moment(wall(night - 8 * 3600_000, this.zone).slice(0, 10), NIGHT[0], this.zone)), text: `The ${args[0]} door is still open` });
    }
    const ringing = out.filter(b => b.since > this.heard), alone = this.alone(now, pulse);
    return alone === null ? ringing : [{ since: alone, text: `Nobody is at work since ${this.hour(alone)}. Take the paper, and start the scheduler again` }, ...ringing]; // this one does not stop because somebody has heard it
  }
  private alone(now: number, pulse?: number | null): number | null {
    if (pulse === undefined || ![...this.jobs.values()].some(k => !k.canceled)) return null;
    const since = pulse ?? Math.min(...this.come(now).map(c => c.for)); return now - since > 3 * 60_000 && since !== Infinity ? since : null;
  }
  questionText(run: Run, now: number): string {
    const h = this.hour(run.for), again = this.wanted(run) && now <= this.lastStart(run); // what a "no" would do
    return `${this.who(run)}, ${h}: did the insulin go in? Look in the drawer under the dispenser for a cap with a ${h.split(':')[0]} on it. Say yes if it is there. ${again ? 'If you say no, the machine gives it right away. If you have given it yourself, say by-hand. If you cannot tell, leave this open: then nothing is given.' : `If not, say no, or by-hand if you have given it yourself. The machine gives nothing any more: ${run.kept.canceled ? 'the job is canceled' : 'it is too late'}.`}`;
  }
  /** What a careful person would ask before the first night. */
  private hints(): string[] {
    return [...this.jobs.values()].filter(k => !k.canceled).flatMap(({ job }) => job.machine === 'dispenser' && !job.care?.after ? [`${job.id}: no bowl is named, so this insulin is given on an empty stomach, too`] : job.machine === 'text' && !job.care?.quiet ? [`${job.id}: no quiet hours, so a late text goes out at night, too`] : []);
  }
  list(now: number, pulse?: number | null) {
    const iso = (ms: number): Moment => new Date(ms).toISOString().replace('.000Z', 'Z'), runs = [...this.runs].sort((a, b) => a.for - b.for), hints = this.hints();
    return {
      jobs: [...this.jobs.values()].flatMap(k => { let t = this.nextTime(k); while (t && t.at <= now) t = this.timeAfter(k, t.at); return t ? [{ ...k.job, next: iso(t.at) }] : []; }),
      runs: runs.map(r => { const note = this.note(r, now); return { job: r.what.id, for: iso(r.for), state: this.state(r, now), ...(note ? { note } : {}) }; }),
      questions: runs.flatMap(r => { const q = this.question(r, now); return q ? [{ id: `q${q.n}`, job: r.what.id, for: iso(r.for), since: iso(q.ended!), text: this.questionText(r, now) }] : []; }),
      bell: this.bell(now, pulse).map(b => ({ since: iso(b.since), text: b.text })),
      ...(hints.length ? { hints } : {}),
    };
  }
}
