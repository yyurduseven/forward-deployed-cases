// One morning, one power cut, three ways to keep a list. Ours is the real brain of the scheduler; only the machines and the disk are played here.
import { Brain } from '../src/brain.ts';
import type { Fact, House } from '../src/brain.ts';
import { AWAY } from '../src/policy.ts';

export const ZONE = 'America/Chicago', SEVEN = Date.parse('2027-02-16T13:00:00Z');
export interface Thing { id: string; name: string; what: string; job: House; /** Seconds after the start: when it really acts, and when it says so. */ acts: number; says: number }
const thing = (id: string, name: string, what: string, machine: string, args: string[], acts: number, says: number): Thing => ({ id, name, what, acts, says, job: { id, machine, args, when: { every: 'day', at: '07:00' }, ...(machine === 'dispenser' ? { care: { animal: args[0]! } } : {}) } });
export const THINGS: readonly Thing[] = [
  thing('insulin', 'Insulin for Biscuit', 'shot', 'dispenser', ['Biscuit', '3'], 6, 30),
  thing('bowl', 'Breakfast for Clover', 'portion', 'feeder', ['Clover', '400'], 14, 19),
  thing('text', 'Text to Odette', 'text', 'text', ['Odette Lindqvist', 'Juniper had a good night.'], 3, 6),
  thing('invoice', 'Invoice for Harlan', 'invoice', 'invoice', ['Harlan Pruitt', '640'], 4, 8),
  thing('lamp', 'Heat lamp off', 'switch', 'lamp', ['pen-2', 'off'], 2, 4),
];

export interface Outcome { /** The seconds after seven at which it really happened. */ acted: number[]; says: string; }
export interface Ours extends Outcome { diary: { at: number; text: string }[]; question: string | null; /** It asks about the paper, and not about the drawer. */ paper: boolean; bell: string | null }
/** `cut` and `back` are seconds after seven. `answer`: what the person says who has looked. */
export interface Power { cut: number; back: number }

/** Ticks it off when the machine has answered. No tick after the cut: do it again. */
export function afterward(t: Thing, { cut, back }: Power): Outcome {
  if (cut >= t.says) return { acted: [t.acts], says: 'done' };
  return { acted: [...(cut > t.acts ? [t.acts] : []), back + t.acts], says: 'done' };
}
/** Ticks it off when it starts the machine. A tick after the cut: nothing to do. */
export function before(t: Thing, { cut, back }: Power): Outcome {
  if (cut <= 0) return { acted: [back + t.acts], says: 'done' };
  return { acted: cut > t.acts ? [t.acts] : [], says: 'done' };
}

export type Answer = 'yes' | 'no' | 'by-hand';
export function ours(t: Thing, { cut, back }: Power, answer: Answer | null): Ours {
  const brain = new Brain(ZONE), acted: number[] = [], diary: Ours['diary'] = []; let n = 0;
  const put = (s: number, fact: Record<string, unknown>, text?: string): number => { brain.read(++n, { at: SEVEN + s * 1000, ...fact } as Fact); if (text) diary.push({ at: s, text }); return n; };
  put(-3600, { fact: 'added', job: t.job });
  const on = (s: number): boolean => s < cut || s >= back;
  let running: { n: number; from: number; lost: boolean } | null = null, asked = false, text: string | null = null, paper = false;
  for (let s = -5; s < back + 400; s++) {
    if (!on(s)) { if (running) running.lost = true; continue; }
    const now = SEVEN + s * 1000;
    if (s === back && (back - cut) * 1000 > AWAY) put(s, { fact: 'back', since: SEVEN + cut * 1000 }, 'the power is back');
    if (running) {
      if (running.lost) { put(s, { fact: 'ended', try: running.n, code: 'nobody knows' }, 'it had begun, and nobody knows how it ended'); running = null; }
      else if (s === running.from + t.says) { put(s, { fact: 'ended', try: running.n, code: known(running.from) ? 9 : 0 }, known(running.from) ? 'the mailer says: I have seen this number before' : 'the machine says: done'); running = null; }
    }
    if (running && s === running.from + t.acts && !known(running.from)) acted.push(s);
    const q = brain.runs[0] ? brain.question(brain.runs[0], now) : null;
    if (q && text === null) { text = brain.questionText(brain.runs[0]!, now); paper = q.t === null; }
    if (q && answer !== null && !asked) {
      asked = true; s += 60; const run = { job: 1, for: brain.runs[0]!.for, who: 'Dale' };
      if (q.t) put(s, { fact: 'answered', try: q.n, yes: answer === 'yes', who: 'Dale' }, `Dale has looked, and says ${answer}`); else if (answer === 'no') put(s, { fact: 'cleared', ...run }, 'Dale says: nobody has given it');
      if (answer === 'by-hand') { acted.push(q.t ? s : Math.max(120, cut + 120)); put(s, { fact: 'by-hand', ...run, twice: false }, q.t ? undefined : 'Dale says: Mags has given it by hand'); }
      continue;
    }
    for (const d of brain.todo(now, () => 0)) {
      if (d.do === 'write down') put(s, { fact: 'came', job: d.job, for: d.for, paper: d.paper }, 'it is time');
      if (d.do === 'look') { const did = acted.length > 0; put(s, { fact: 'looked', try: d.try.n, did }, `the feeder says: ${did ? 'the bowl was filled' : 'the bowl was not filled'}`); }
      if (d.do === 'start' && !running) running = { n: put(s, { fact: 'begun', job: 1, for: d.run.for, until: d.until, boot: '' }, 'we begin'), from: s, lost: false };
    }
  }
  /** The mailer throws away what it has mailed before. */
  function known(from: number): boolean { return t.job.machine === 'invoice' && acted.some(a => a < from); }
  const now = SEVEN + (back + 400) * 1000, run = brain.runs[0];
  return { acted, says: run ? brain.state(run, now) : 'waiting', diary, question: run && brain.question(run, now) ? text : null, paper, bell: brain.bell(now)[0]?.text ?? null };
}
