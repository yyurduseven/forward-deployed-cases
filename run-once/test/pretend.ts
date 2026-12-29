// A pretended house around the real brain: machines with moods, a scheduler that dies, power that goes. Thousands of nights in a minute.
import { Brain } from '../src/brain.ts';
import type { Fact, House, Try } from '../src/brain.ts';
import type { DiaryLine } from '../world/types.ts';
import { next } from '../src/when.ts';
import { judge } from './referee.ts';

export const ZONE = 'America/Chicago';
export const dice = (seed: number): (() => number) => { let x = (seed * 7919 + 13) % 2147483647; return () => (x = (x * 48271) % 2147483647) / 2147483647; };
interface Machine { n: number; from: number; acts: number | null; ends: number | null; code: number; line: DiaryLine; done: boolean }
const NATURE: Record<string, [acts: [number, number], says: [number, number], bad: 'refuses' | 'breaks' | 'hangs', oneIn: number]> = {
  dispenser: [[4, 8], [18, 28], 'refuses', 8], feeder: [[10, 18], [3, 6], 'breaks', 4], pump: [[5, 10], [12, 20], 'hangs', 4], lamp: [[1, 2], [1, 2], 'refuses', 4], door: [[15, 25], [1, 2], 'refuses', 3], text: [[1, 3], [1, 3], 'breaks', 5], invoice: [[2, 5], [1, 4], 'breaks', 4],
};
export interface Trouble { /** How many times the scheduler dies, and how many times the power goes. */ kills: number; cuts: number; /** Whether the person who is asked answers. */ answers: boolean; cancels?: number }

export function pretend(seed: number, jobs: House[], from: number, to: number, trouble: Trouble): string[] {
  const p = dice(seed), facts: Fact[] = [], diary: DiaryLine[] = [], tries = new Map<string, number>(), keys = new Set<string>(), up: [number, number][] = [];
  let brain = new Brain(ZONE), machines: Machine[] = [], alive = true, since = from;
  const codes = new Map<number, number>(), aware = new Map<number, number>(), put = (f: Fact): number => { facts.push(f); brain.read(facts.length, f); return facts.length; }, canceled = new Map<string, number>();
  // Trouble likes the seconds in which something is going on.
  const busy = jobs.flatMap(j => { const t = next(j.when, from, ZONE); return t ? [t.at] : []; }), when = (): number => { const t = busy[Math.floor(p() * busy.length)]!; return p() < 0.8 ? t + Math.floor(p() * 50) * 1000 : from + p() * (to - from); };
  const events = [...Array.from({ length: trouble.kills }, () => ({ at: when(), power: false })), ...Array.from({ length: trouble.cuts }, () => ({ at: when(), power: true }))].sort((a, b) => a.at - b.at), cancels = Array.from({ length: trouble.cancels ?? 0 }, () => ({ at: when(), id: jobs[Math.floor(p() * jobs.length)]!.id }));
  for (const job of jobs) put({ at: from, fact: 'added', job });
  let back = 0;
  for (let now = from; now <= to; now += 1000) {
    // the machines go on, whoever is alive
    for (const m of machines) {
      const age = (now - m.from) / 1000;
      if (m.acts !== null && !m.done && age >= m.acts) { m.done = true; if (m.line.key && keys.has(m.line.key)) { m.code = 9; } else { if (m.line.key) keys.add(m.line.key); diary.push({ ...m.line, at: new Date(now).toISOString() }); } }
      if (m.ends !== null && age >= m.ends) codes.set(m.n, m.code);
    }
    machines = machines.filter(m => !codes.has(m.n));
    if (events[0] && now >= events[0].at) {
      const e = events.shift()!; if (alive) up.push([since, now]); alive = false; if (e.power) machines = [];
      back = Math.max(back, now + (p() < 0.6 ? 2 + Math.floor(p() * 30) : p() < 0.7 ? 60 * Math.floor(1 + p() * 90) : 60 * Math.floor(p() * 400)) * 1000);
    }
    if (!alive) { if (now < back) continue; alive = true; since = now; brain = new Brain(ZONE); facts.forEach((f, i) => brain.read(i + 1, f)); aware.clear(); }
    for (const c of cancels) if (now >= c.at && !canceled.has(c.id)) { const k = brain.named(c.id); if (k) { for (const d of brain.come(now)) put({ at: now, fact: 'came', job: d.job, for: d.for, paper: d.paper }); put({ at: now, fact: 'canceled', job: k.n, by: 'cancel' }); canceled.set(c.id, now); } }
    // what has ended
    for (const { t } of brain.tries.values()) if (t.ended === null) {
      aware.set(t.n, (aware.get(t.n) ?? Math.min(now - t.at, 80_000)) + 1000);
      const code = codes.get(t.n); if (code !== undefined) put({ at: now, fact: 'ended', try: t.n, code });
      else if (!machines.some(m => m.n === t.n)) put({ at: now, fact: 'ended', try: t.n, code: 'nobody knows' });
    }
    if (trouble.answers) for (const r of brain.runs) { const q = brain.question(r, now); if (q && now > q.ended! + 90_000) put({ at: now, fact: 'answered', try: q.n, who: 'Dale', yes: diary.some(d => d.machine === 'dispenser' && d.args[0] === r.job.job.args[0] && Date.parse(d.for!) === r.for) }); }
    for (const d of brain.todo(now, (t: Try) => aware.get(t.n) ?? 0)) {
      if (d.do === 'write down') put({ at: now, fact: 'came', job: d.job, for: d.for, paper: d.paper });
      if (d.do === 'look') put({ at: now, fact: 'looked', try: d.try.n, did: diary.some(l => l.machine === 'feeder' && l.args[0] === d.run.job.job.args[0] && Date.parse(l.for!) === d.run.for) });
      if (d.do === 'stop') { const m = machines.find(m => m.n === d.try.n); if (m) { machines = machines.filter(x => x !== m); codes.set(m.n, 137); } }
      if (d.do === 'start') {
        const { machine, args, id } = d.run.job.job, n = put({ at: now, fact: 'begun', job: d.run.job.n, for: d.run.for, until: d.until, boot: 0 }), key = `${machine} ${args.join()} ${d.run.for}`, before = tries.get(key) ?? 0, [acts, says, bad, oneIn] = NATURE[machine]!;
        tries.set(key, before + 1);
        const mood = before < 3 && p() < 1 / oneIn ? bad : 'fine', act = acts[0] + p() * (acts[1] - acts[0]), say = act + says[0] + p() * (says[1] - says[0]), acted = mood === 'fine' || (mood !== 'refuses' && (machine === 'text' || p() < 0.5));
        machines.push({ n, from: now, acts: acted ? act : null, ends: mood === 'hangs' ? null : say, code: mood === 'fine' ? 0 : mood === 'refuses' ? 4 : 7, done: false, line: { at: '', machine, args, for: new Date(d.run.for).toISOString(), ...(machine === 'invoice' ? { key: `${id} ${d.run.for}` } : {}) } });
      }
    }
  }
  if (alive) up.push([since, to]);
  const times = jobs.flatMap(j => { const out: { job: string; for: number }[] = []; for (let t = next(j.when, from, ZONE); t && t.at <= to && t.at < (canceled.get(j.id) ?? Infinity); t = next(j.when, t.at, ZONE)) out.push({ job: j.id, for: t.at }); return out; });
  return judge({ jobs: jobs.map(job => ({ job, added: from, canceled: canceled.get(job.id) ?? null })), times, diary, list: brain.list(to), now: to, up });
}
