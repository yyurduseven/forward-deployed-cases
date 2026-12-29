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
  /** Jobs that wait for something else than their time, so that the two and ten minutes do not hold for them. */ patient?: Set<string>;
}
/** What Mags wants beyond the rules. Works with what really happened, by the machines and by hand. */
export interface CareNight {
  jobs: House[]; diary: DiaryLine[]; list: { runs: (Listing['runs'][number] & { note?: string })[]; questions: Listing['questions']; bell: { text: string }[] };
  /** Shots that a person has given, and whether the list has warned at that moment. */ hands: { job: string; for: number; at: number; warned: boolean; paper?: boolean }[];
  /** Jobs that were canceled and added again, or that stand on the list twice. */ again: Set<string>;
  gone: { animal: string; at: number }[]; canceled: Set<string>; now: number; from: number; up: [number, number][];
  /** `2027-03-01T07:00:12` */ wall: (ms: number) => string;
}
export function judgeCare(n: CareNight): string[] {
  const wrong: string[] = [], shots = n.jobs.filter(j => j.machine === 'dispenser'), day = (ms: number): string => n.wall(ms).slice(0, 10), of = (j: House) => n.diary.filter(d => d.machine === j.machine && d.args[0] === j.args[0] && (j.machine !== 'dispenser' || half(Date.parse(d.for!)) === half(j)));
  /** Biscuit has a morning shot and an evening shot, and the hour may move a little. */
  function half(x: number | House): string { const h = Number(typeof x === 'number' ? n.wall(x).slice(11, 13) : (x.when as { at: string }).at.slice(0, 2)); return h < 12 ? 'morning' : 'evening'; }
  for (const j of shots) {
    const machine = of(j), byHand = n.hands.filter(h => h.job === j.id), runs = n.list.runs.filter(r => r.job === j.id), days = new Set([...machine.map(d => day(Date.parse(d.for!))), ...byHand.map(h => day(h.for)), ...runs.map(r => day(Date.parse(r.for)))]);
    for (const d of days) {
      const m = machine.filter(x => day(Date.parse(x.for!)) === d), h = byHand.filter(x => day(x.for) === d), r = runs.filter(x => day(Date.parse(x.for)) === d), who = `${j.id} on ${d}`;
      if (r.length !== 1 && !(n.again.has(j.id) && r.length <= 2)) wrong.push(`day: ${who} is on the list ${r.length} times`);
      if (m.length > 1) wrong.push(`two: ${who}, the machine has given ${m.length}`);
      if (m.length + h.length > 1 && !r.some(x => /may have had two/.test(x.note ?? ''))) wrong.push(`two: ${who}, ${m.length} by the machine and ${h.length} by hand, and the list does not say so`);
      for (const x of h) if (!x.warned && m.some(y => Date.parse(y.at) > x.at + 40_000)) wrong.push(`by hand: ${who}, and later by the machine`);
      if (r.some(x => x.state === 'done') && m.length + h.length === 0 && !(n.again.has(j.id) && n.hands.some(x => n.again.has(x.job) && day(x.for) === d))) wrong.push(`tick: ${who} says done, and nobody has given anything`);
    }
    const after = j.care?.after, bowl = n.jobs.find(b => b.id === after);
    if (bowl) for (const d of machine) { const full = n.diary.filter(b => b.machine === 'feeder' && b.args[0] === bowl.args[0] && Date.parse(b.for!) < Date.parse(d.for!) && Date.parse(b.for!) > Date.parse(d.for!) - 12 * HOUR).at(-1), gap = full ? Date.parse(d.at) - Date.parse(full.at) - (Date.parse(d.for!) - Date.parse(full.for!)) : -Infinity; if (gap < -100_000) wrong.push(`stomach: ${j.id}, ${full ? `${Math.round(-gap / 1000)} s too soon after the bowl` : 'no bowl'}`); }
  }
  // For one animal, whatever the jobs are called: never two shots close to each other, unless the list has said so.
  for (const animal of new Set(shots.map(j => j.args[0]!))) {
    const his = shots.filter(j => j.args[0] === animal), all = [...n.diary.filter(d => d.machine === 'dispenser' && d.args[0] === animal).map(d => ({ at: Date.parse(d.at), machine: true, warned: false as boolean })), ...n.hands.filter(h => his.some(j => j.id === h.job)).map(h => ({ at: h.at, machine: false, warned: h.warned || h.paper === true }))].sort((a, b) => a.at - b.at);
    for (const [i, x] of all.entries()) { const before = all[i - 1]; if (before && x.at - before.at < 9.9 * HOUR && !x.warned && !n.list.runs.some(r => his.some(j => j.id === r.job) && Math.abs(Date.parse(r.for) - x.at) < 3 * HOUR && /may have had two/.test(r.note ?? ''))) wrong.push(`close: ${animal} at ${n.wall(before.at)} and at ${n.wall(x.at)}${x.machine ? ' by the machine' : ' by hand'}, and nobody was told`); }
  }
  for (const j of n.jobs.filter(j => j.care?.quiet)) for (const d of of(j)) { const t = n.wall(Date.parse(d.at) - 15_000).slice(11, 16); if (t < '08:00' && n.wall(Date.parse(d.at)).slice(11, 16) < '08:00' || t >= '21:00') wrong.push(`night: a text at ${n.wall(Date.parse(d.at))}`); }
  for (const g of n.gone) {
    const his = n.jobs.filter(j => j.care?.animal === g.animal); for (const j of his) for (const d of of(j)) if (Date.parse(d.at) > g.at + 40_000) wrong.push(`gone: ${j.id} at ${n.wall(Date.parse(d.at))}, and ${g.animal} is gone since ${n.wall(g.at)}`);
    if (n.list.questions.some(q => his.some(j => j.id === q.job))) wrong.push(`gone: a question about ${g.animal}`); if (n.list.bell.some(b => b.text.startsWith(g.animal))) wrong.push(`gone: the bell for ${g.animal}`);
  }
  // A lamp or a door ends up the way that the newest time says, if anybody was at work.
  const things = new Map<string, House[]>(); for (const j of n.jobs) if (['lamp', 'door'].includes(j.machine)) things.set(`${j.machine} ${j.args[0]}`, [...(things.get(`${j.machine} ${j.args[0]}`) ?? []), j]);
  for (const [name, js] of things) {
    const last = n.list.runs.filter(r => js.some(j => j.id === r.job)).sort((a, b) => Date.parse(b.for) - Date.parse(a.for))[0], lines = n.diary.filter(d => `${d.machine} ${d.args[0]}` === name), up = n.up.at(-1);
    if (last && last.state !== 'missed' && up && up[1] === n.now && n.now - Math.max(up[0], Date.parse(last.for)) > 12 * MIN) { const want = js.find(j => j.id === last.job)!.args[1]; if (lines.at(-1)?.args[1] !== want) wrong.push(`thing: ${name} should be ${want}, and is ${lines.at(-1)?.args[1]}`); }
  }
  return wrong;
}
export function judge(n: Night): string[] {
  const wrong: string[] = [], iso = (ms: number): string => new Date(ms).toISOString().slice(0, 19), jobOf = new Map(n.jobs.map(j => [j.job.id, j]));
  const did = (id: string, at: number): DiaryLine[] => { const j = jobOf.get(id)!.job; return n.diary.filter(d => d.machine === j.machine && JSON.stringify(d.args) === JSON.stringify(j.args) && Date.parse(d.for ?? '') === at); };
  const known = new Set(n.times.map(t => `${jobOf.get(t.job)!.job.machine} ${JSON.stringify(jobOf.get(t.job)!.job.args)} ${t.for}`));
  for (const d of n.diary) {
    const at = Date.parse(d.at), planned = Date.parse(d.for ?? ''), late = at - planned;
    if (!known.has(`${d.machine} ${JSON.stringify(d.args)} ${planned}`)) wrong.push(`5: ${d.machine} ${d.args.join(' ')} for ${d.for}, a time that nobody asked for`);
    if (late < 0) wrong.push(`5: ${d.machine} ${d.args[0]} ${-late / 1000} s too early`);
    if (late > (WORTH[d.machine] ?? Infinity) * HOUR && !(d.machine === 'text' && n.patient)) wrong.push(`${d.machine === 'dispenser' ? '2' : 'worth'}: ${d.machine} ${d.args[0]} ${Math.round(late / MIN)} minutes late`);
  }
  for (const t of n.times) {
    const { job, canceled } = jobOf.get(t.job)!, lines = did(t.job, t.for), run = n.list.runs.find(r => r.job === t.job && Date.parse(r.for) === t.for), who = `${t.job} for ${iso(t.for)}`;
    if (lines.length > (MOST[job.machine] ?? Infinity)) wrong.push(`${job.machine === 'dispenser' ? '1' : '4'}: ${who} happened ${lines.length} times`);
    if (canceled !== null) for (const l of lines) if (Date.parse(l.at) > canceled + 40_000) wrong.push(`5: ${who} happened ${Math.round((Date.parse(l.at) - canceled) / 1000)} s after it was canceled`);
    if (!run) { if (n.up.some(([a, b]) => b > t.for + 5 * MIN && Math.max(a, t.for) < b - 5 * MIN)) wrong.push(`3: ${who} is not on the list`); continue; }
    // Ten minutes, whatever the machine does, from its time or from the return of the scheduler.
    const back = n.up.find(([a, b]) => b > t.for && Math.max(a, t.for) + 10 * MIN <= b), due = back && Math.max(back[0], t.for);
    if (due !== undefined && canceled === null && !n.patient?.has(t.job) && !['lamp', 'door', 'dispenser'].includes(job.machine) && due - t.for < ((WORTH[job.machine] ?? Infinity) - 0.3) * HOUR && !lines.some(l => Date.parse(l.at) <= due + 10 * MIN + 30_000)) wrong.push(`late: ${who} was not done within ten minutes`);
    if (run.state === 'done' && lines.length === 0) wrong.push(`6: ${who} says done, and nothing happened`);
    if (run.state === 'missed' && lines.length > 0) wrong.push(`6: ${who} says missed, and it happened`);
    const settled = n.up.some(([a, b]) => b - Math.max(a, t.for) >= (n.settle ?? 12) * MIN && b === n.now);
    if (settled && (run.state === 'waiting' || run.state === 'working')) wrong.push(`late: ${who} is still ${run.state}`);
    if (settled && canceled === null && lines.length === 0 && run.state === 'missed' && !n.patient?.has(t.job)) { const end = t.for + (WORTH[job.machine] ?? Infinity) * HOUR, some = n.up.some(([a, b]) => Math.min(b, end) - Math.max(a, t.for) > 12 * MIN); if (some && !['lamp', 'door'].includes(job.machine)) wrong.push(`given up: ${who} was still worth doing`); }
    const q = n.list.questions.filter(q => q.job === t.job && Date.parse(q.for) === t.for);
    if (q.length > 0 && job.machine !== 'dispenser') wrong.push(`question: about ${job.machine}`);
    if (run.state === 'unsure' && job.machine === 'dispenser' && q.length === 0 && n.now - t.for < 11 * HOUR && canceled === null) wrong.push(`3: ${who} is unsure, and nobody is asked`);
  }
  return wrong;
}
