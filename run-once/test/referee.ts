// Judges a night by the diary of the house, the way world/rules.md does. It does not know how the scheduler works.
import type { DiaryLine, Listing } from '../world/types.ts';
import type { House } from '../src/brain.ts';

const MIN = 60_000, HOUR = 60 * MIN;
const MOST: Record<string, number> = { dispenser: 1, feeder: 1, invoice: 1, text: 2 }, WORTH: Record<string, number> = { dispenser: 1, feeder: 3, pump: 6, text: 12 };
export interface Night {
  jobs: { job: House; added: number; canceled: number | null }[];
  /** The times that should have come, worked out by the test and not by the scheduler. */ times: { job: string; for: number }[];
  diary: DiaryLine[]; list: Pick<Listing, 'runs' | 'questions'>; now: number;
  /** When the scheduler was running, from and to. */ up: [number, number][];
  /** After so many minutes without a break in the scheduler, everything has to be settled. */ settle?: number;
}
export function judge(n: Night): string[] {
  const wrong: string[] = [], iso = (ms: number): string => new Date(ms).toISOString().slice(0, 19), jobOf = new Map(n.jobs.map(j => [j.job.id, j]));
  const did = (id: string, at: number): DiaryLine[] => { const j = jobOf.get(id)!.job; return n.diary.filter(d => d.machine === j.machine && JSON.stringify(d.args) === JSON.stringify(j.args) && Date.parse(d.for ?? '') === at); };
  const known = new Set(n.times.map(t => `${jobOf.get(t.job)!.job.machine} ${JSON.stringify(jobOf.get(t.job)!.job.args)} ${t.for}`));
  for (const d of n.diary) {
    const at = Date.parse(d.at), planned = Date.parse(d.for ?? ''), late = at - planned;
    if (!known.has(`${d.machine} ${JSON.stringify(d.args)} ${planned}`)) wrong.push(`5: ${d.machine} ${d.args.join(' ')} for ${d.for}, a time that nobody asked for`);
    if (late < 0) wrong.push(`5: ${d.machine} ${d.args[0]} ${-late / 1000} s too early`);
    if (late > (WORTH[d.machine] ?? Infinity) * HOUR) wrong.push(`${d.machine === 'dispenser' ? '2' : 'worth'}: ${d.machine} ${d.args[0]} ${Math.round(late / MIN)} minutes late`);
  }
  for (const t of n.times) {
    const { job, canceled } = jobOf.get(t.job)!, lines = did(t.job, t.for), run = n.list.runs.find(r => r.job === t.job && Date.parse(r.for) === t.for), who = `${t.job} for ${iso(t.for)}`;
    if (lines.length > (MOST[job.machine] ?? Infinity)) wrong.push(`${job.machine === 'dispenser' ? '1' : '4'}: ${who} happened ${lines.length} times`);
    if (canceled !== null) for (const l of lines) if (Date.parse(l.at) > canceled + 40_000) wrong.push(`5: ${who} happened ${Math.round((Date.parse(l.at) - canceled) / 1000)} s after it was canceled`);
    if (!run) { if (n.up.some(([a, b]) => b > t.for + 5 * MIN && Math.max(a, t.for) < b - 5 * MIN)) wrong.push(`3: ${who} is not on the list`); continue; }
    if (run.state === 'done' && lines.length === 0) wrong.push(`6: ${who} says done, and nothing happened`);
    if (run.state === 'missed' && lines.length > 0) wrong.push(`6: ${who} says missed, and it happened`);
    const settled = n.up.some(([a, b]) => b - Math.max(a, t.for) >= (n.settle ?? 12) * MIN && b === n.now);
    if (settled && (run.state === 'waiting' || run.state === 'working')) wrong.push(`late: ${who} is still ${run.state}`);
    if (settled && canceled === null && lines.length === 0 && run.state === 'missed') { const end = t.for + (WORTH[job.machine] ?? Infinity) * HOUR, some = n.up.some(([a, b]) => Math.min(b, end) - Math.max(a, t.for) > 12 * MIN); if (some && !['lamp', 'door'].includes(job.machine)) wrong.push(`given up: ${who} was still worth doing`); }
    const q = n.list.questions.filter(q => q.job === t.job && Date.parse(q.for) === t.for);
    if (q.length > 0 && job.machine !== 'dispenser') wrong.push(`question: about ${job.machine}`);
    if (run.state === 'unsure' && job.machine === 'dispenser' && q.length === 0 && n.now - t.for < 11 * HOUR && canceled === null) wrong.push(`3: ${who} is unsure, and nobody is asked`);
  }
  return wrong;
}
