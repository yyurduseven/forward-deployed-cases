// The stopwatch. It appends what happened to <case>/zaman.jsonl ("zaman" is Turkish for time).
//
//   npm run clock -- refunds start 5            open step 5
//   npm run clock -- refunds wait reviewer "…"  the clock keeps running, but as waiting
//   npm run clock -- refunds resume             back to work
//   npm run clock -- refunds note "…"           a decision worth its timestamp
//   npm run clock -- refunds end                close the open step
//   npm run clock -- refunds report             minutes per step
//
// There is no way to pass a time in: every timestamp is the system clock at the moment of the call.
// A step can be opened again later; that counts as another round and stays visible.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export type Kind = 'start' | 'wait' | 'resume' | 'note' | 'end';
export interface Entry { at: string; step: number; event: Kind; on?: string; note?: string }
export interface StepTime { step: number; rounds: number; workMs: number; waitMs: number }
export interface Report { steps: StepTime[]; workMs: number; waitMs: number; elapsedMs: number; from: string; to: string; open: number | null }

export const LOG = 'zaman.jsonl';

export function parse(text: string): Entry[] {
  return text.split('\n').filter(l => l.trim()).map(l => JSON.parse(l) as Entry);
}

/** What the log says is going on right now. */
export function state(log: Entry[]): { step: number | null; waiting: boolean } {
  let step: number | null = null, waiting = false;
  for (const e of log) {
    if (e.event === 'start') { step = e.step; waiting = false; }
    if (e.event === 'wait') waiting = true;
    if (e.event === 'resume') waiting = false;
    if (e.event === 'end') { step = null; waiting = false; }
  }
  return { step, waiting };
}

/** The next entry, or an error if it would make the log lie (two open steps, an end without a start). */
export function next(log: Entry[], event: Kind, at: Date, arg: { step?: number; on?: string; note?: string } = {}): Entry {
  const s = state(log);
  const last = log.at(-1);
  if (last && Date.parse(last.at) > at.getTime()) throw new Error('the clock went backwards');
  if (event === 'start') {
    if (s.step !== null) throw new Error(`step ${s.step} is still open`);
    if (!arg.step || arg.step < 1 || arg.step > 10) throw new Error('step must be 1 to 10');
  } else if (s.step === null) throw new Error('no step is open');
  if (event === 'wait' && s.waiting) throw new Error('already waiting');
  if (event === 'resume' && !s.waiting) throw new Error('not waiting');
  return {
    at: at.toISOString(), step: arg.step ?? s.step!, event,
    ...(arg.on ? { on: arg.on } : {}), ...(arg.note ? { note: arg.note } : {}),
  };
}

export function report(log: Entry[]): Report {
  const steps = new Map<number, StepTime>();
  let since = 0, waiting = false;
  for (const e of log) {
    const t = Date.parse(e.at);
    const s = steps.get(e.step) ?? { step: e.step, rounds: 0, workMs: 0, waitMs: 0 };
    steps.set(e.step, s);
    if (e.event === 'start') { s.rounds++; since = t; waiting = false; continue; }
    if (e.event === 'note') continue;
    if (waiting) s.waitMs += t - since; else s.workMs += t - since;
    since = t;
    waiting = e.event === 'wait';
  }
  const all = [...steps.values()].sort((a, b) => a.step - b.step);
  const from = log[0]?.at ?? '', to = log.at(-1)?.at ?? '';
  return {
    steps: all, from, to, open: state(log).step,
    workMs: all.reduce((n, s) => n + s.workMs, 0),
    waitMs: all.reduce((n, s) => n + s.waitMs, 0),
    elapsedMs: from ? Date.parse(to) - Date.parse(from) : 0,
  };
}

export interface Span { step: number; kind: 'work' | 'wait'; on?: string; ms: number }

/** The log as one line of stretches, in the order they happened. The time between two steps is not in it. */
export function spans(log: Entry[]): Span[] {
  const out: Span[] = [];
  let since = 0, waiting: string | null = null;
  const close = (step: number, t: number) => {
    if (t > since) out.push({ step, kind: waiting === null ? 'work' : 'wait', ...(waiting ? { on: waiting } : {}), ms: t - since });
    since = t;
  };
  for (const e of log) {
    const t = Date.parse(e.at);
    if (e.event === 'start') { since = t; waiting = null; }
    if (e.event === 'wait') { close(e.step, t); waiting = e.on ?? ''; }
    if (e.event === 'resume' || e.event === 'end') { close(e.step, t); waiting = null; }
  }
  return out;
}

export const min = (ms: number) => (ms / 60000).toFixed(1);

if (import.meta.main) {
  const [folder, cmd, ...rest] = process.argv.slice(2);
  const file = join(import.meta.dirname, '..', folder ?? '', LOG);
  const log = folder && existsSync(file) ? parse(readFileSync(file, 'utf8')) : [];
  try {
    if (!folder || !cmd) throw new Error('usage: clock <case> start <step> | wait <who> [note] | resume | note <text> | end | report');
    if (cmd === 'report') {
      const r = report(log);
      for (const s of r.steps) console.log(`step ${String(s.step).padStart(2)}  work ${min(s.workMs).padStart(6)}  wait ${min(s.waitMs).padStart(6)}  rounds ${s.rounds}`);
      console.log(`total    work ${min(r.workMs).padStart(6)}  wait ${min(r.waitMs).padStart(6)}  first to last ${min(r.elapsedMs)} min${r.open ? `  (step ${r.open} is open)` : ''}`);
    } else {
      const arg = cmd === 'start' ? { step: Number(rest[0]), note: rest.slice(1).join(' ') }
        : cmd === 'wait' ? { on: rest[0] ?? '', note: rest.slice(1).join(' ') }
        : { note: rest.join(' ') };
      if (!['start', 'wait', 'resume', 'note', 'end'].includes(cmd)) throw new Error(`unknown command: ${cmd}`);
      const entry = next(log, cmd as Kind, new Date(), arg);
      appendFileSync(file, JSON.stringify(entry) + '\n');
      console.log(`${entry.at}  step ${entry.step} ${entry.event}${entry.on ? ' on ' + entry.on : ''}`);
    }
  } catch (err) {
    console.error((err as Error).message);
    process.exitCode = 1;
  }
}
