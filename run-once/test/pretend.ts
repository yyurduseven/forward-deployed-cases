// A pretended house around the real brain: machines with moods, a scheduler that dies, power that goes. Thousands of nights in a minute.
import { Brain } from '../src/brain.ts';
import type { Fact, House, Try } from '../src/brain.ts';
import type { DiaryLine } from '../world/types.ts';
import { AWAY } from '../src/policy.ts';
import { next, wall } from '../src/when.ts';
import * as wishes from '../src/wishes.ts';
import type { Pen } from '../src/wishes.ts';
import { judge, judgeCare } from './referee.ts';

export const ZONE = 'America/Chicago';
export const dice = (seed: number): (() => number) => { let x = (seed * 7919 + 13) % 2147483647; return () => (x = (x * 48271) % 2147483647) / 2147483647; };
interface Machine { n: number; from: number; acts: number | null; ends: number | null; code: number; line: DiaryLine; done: boolean }
const NATURE: Record<string, [acts: [number, number], says: [number, number], bad: 'refuses' | 'breaks' | 'hangs', oneIn: number]> = {
  dispenser: [[4, 8], [18, 28], 'refuses', 8], feeder: [[10, 18], [3, 6], 'breaks', 4], pump: [[5, 10], [12, 20], 'hangs', 4], lamp: [[1, 2], [1, 2], 'refuses', 4], door: [[15, 25], [1, 2], 'refuses', 3], text: [[1, 3], [1, 3], 'breaks', 5], invoice: [[2, 5], [1, 4], 'breaks', 4],
};
export interface Trouble { /** How many times the scheduler dies, and how many times the power goes. */ kills: number; cuts: number; /** Whether the person who is asked answers. */ answers: boolean; cancels?: number;
  /** People do what Mags has told us: give a shot by hand, change a dose or an hour, say good-bye. */ people?: number }

/** A night of the kind that Mags has, with everything in it that she told us. */
export const withCare = (jobs: House[]): House[] => jobs.map(j => {
  const animal = ['dispenser', 'feeder'].includes(j.machine) ? j.args[0]! : undefined, bowl = jobs.find(b => b.machine === 'feeder' && b.args[0] === j.args[0] && b.id.endsWith(j.id.endsWith('morning') ? 'breakfast' : 'supper'))?.id;
  return j.machine === 'dispenser' ? { ...j, care: { animal: animal!, ...(bowl ? { after: bowl } : {}) } } : j.machine === 'feeder' ? { ...j, care: { animal: animal! } } : j.machine === 'text' ? { ...j, care: { quiet: ['21:00', '08:00'] } } : j;
});

export function pretend(seed: number, given: House[], from: number, to: number, trouble: Trouble): string[] {
  const p = dice(seed), insulin = given.filter(j => j.machine === 'dispenser'), double = trouble.people && p() < 0.2 ? insulin[Math.floor(p() * insulin.length)]! : null;
  /** A slip: the same shot stands on the list twice, under two names. */ const jobs = double ? [...given, { ...double, id: `${double.id}-again` }] : given;
  const facts: Fact[] = [], diary: DiaryLine[] = [], tries = new Map<string, number>(), keys = new Set<string>(), up: [number, number][] = [];
  let brain = new Brain(ZONE), machines: Machine[] = [], alive = true, since = from;
  const codes = new Map<number, number>(), aware = new Map<number, number>(), put = (f: Fact): number => { facts.push(f); brain.read(facts.length, f); return facts.length; }, canceled = new Map<string, number>();
  // Trouble likes the seconds in which something is going on.
  const busy = jobs.flatMap(j => { const t = next(j.when, from, ZONE); return t ? [t.at] : []; }), when = (): number => { const t = busy[Math.floor(p() * busy.length)]!; return p() < 0.8 ? t + Math.floor(p() * 50) * 1000 : from + p() * (to - from); };
  const people = Array.from({ length: trouble.people ?? 0 }, () => ({ at: when() + (p() < 0.6 ? -Math.floor(p() * 25 * 60) * 1000 : 0), what: p() })).sort((a, b) => a.at - b.at), hands: { job: string; for: number; at: number; warned: boolean; /** Given while the computer was dark, and only ticked on the paper. */ paper?: boolean }[] = [], gone: { animal: string; at: number }[] = [], again = new Set<string>(double ? [double.id, `${double.id}-again`] : []);
  const current = new Map(jobs.map(j => [j.id, j])), shots = jobs.filter(j => j.machine === 'dispenser');
  const events = [...Array.from({ length: trouble.kills }, () => ({ at: when(), power: false })), ...Array.from({ length: trouble.cuts }, () => ({ at: when(), power: true }))].sort((a, b) => a.at - b.at), cancels = Array.from({ length: trouble.cancels ?? 0 }, () => ({ at: when(), id: jobs[Math.floor(p() * jobs.length)]!.id }));
  for (const job of jobs) put({ at: from, fact: 'added', job });
  let back = 0; const late: { at: number; id: string }[] = [];
  const pen = (now: number): Pen => ({ brain, at: now, put, machine: () => true, takeBack: () => false });
  const cap = (r: { what: House; for: number }): boolean => diary.some(d => d.machine === 'dispenser' && d.args[0] === r.what.args[0] && Date.parse(d.for!) === r.for);
  /** Somebody gives a shot, and says so. If the list warns him, he has given it all the same. If the same person says it again, that is the same shot. */
  const byHand = (id: string, who: string, now: number): void => { try { const r = wishes.hand(pen(now), id, who), planned = Date.parse(r['for'] as string), warned = r['warning'] !== undefined; if (warned || !hands.some(h => h.job === id && h.for === planned)) hands.push({ job: id, for: planned, at: now, warned }); } catch (e) { if (!(e instanceof wishes.No)) throw e; } };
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
    if (!alive) { if (now < back) continue; alive = true; since = now; brain = new Brain(ZONE); facts.forEach((f, i) => brain.read(i + 1, f)); aware.clear(); const dead = up.at(-1)![1];
      if (now - dead > AWAY) {
        // Nobody was at work. People have heard the bell, taken the paper, looked into the drawer, and some have given the shot. The list knows nothing of it.
        if (trouble.people) for (const j of shots) { const now_ = current.get(j.id)!, t = canceled.has(j.id) ? null : next(now_.when, dead - 15 * 60_000, ZONE), at = t && Math.max(dead, t.at - 15 * 60_000) + p() * 600_000; if (t && at! < now && p() < 0.5 && !hands.some(h => h.job.replace('-again', '') === j.id.replace('-again', '') && Math.abs(h.at - at!) < 6 * 3600_000) && !diary.some(d => d.machine === 'dispenser' && d.args[0] === j.args[0] && Math.abs(Date.parse(d.at) - at!) < 6 * 3600_000)) hands.push({ job: j.id, for: t.at, at: at!, warned: false, paper: true }); }
        put({ at: now, fact: 'back', since: dead });
      }
    }
    for (const c of cancels) if (now >= c.at && !canceled.has(c.id)) { try { wishes.cancel(pen(now), c.id); canceled.set(c.id, now); } catch (e) { if (!(e instanceof wishes.No)) throw e; } }
    while (people[0] && now >= people[0].at) {
      const { what } = people.shift()!, j = shots[Math.floor(p() * shots.length)]!, id = j.id;
      if (what < 0.5) { byHand(id, 'Mags', now); if (p() < 0.2) byHand(id, 'Dale', now); }
      else if (what < 0.6 && !canceled.has(id) && !gone.some(g => g.animal === j.care?.animal)) { // canceled, and added again with another dose
        const to: House = { ...current.get(id)!, args: [j.args[0]!, String(Number(current.get(id)!.args[1]) + 1)] }; try { wishes.cancel(pen(now), id); wishes.add(pen(now), JSON.stringify(to)); current.set(id, to); again.add(id); } catch (e) { if (!(e instanceof wishes.No)) throw e; canceled.set(id, now); }
      }
      else if (what < 0.9) { const old = current.get(id)!, at = (old.when as { at: string }).at, m = Number(at.slice(0, 2)) * 60 + Number(at.slice(3)) + (p() < 0.5 ? 0 : [-40, -20, 15, 35][Math.floor(p() * 4)]!), to: House = { ...old, args: [old.args[0]!, String(Number(old.args[1]) + 1)], when: { every: 'day', at: `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}` } }; try { wishes.change(pen(now), id, JSON.stringify(to)); current.set(id, to); } catch (e) { if (!(e instanceof wishes.No)) throw e; } }
      else { const animal = j.care?.animal; if (animal && !gone.some(g => g.animal === animal)) { try { wishes.gone(pen(now), animal); gone.push({ animal, at: now }); for (const x of jobs) if (x.care?.animal === animal) canceled.set(x.id, Math.min(now, canceled.get(x.id) ?? Infinity)); } catch (e) { if (!(e instanceof wishes.No)) throw e; } } }
    }
    // what has ended
    for (const { t } of brain.tries.values()) if (t.ended === null) {
      aware.set(t.n, (aware.get(t.n) ?? Math.min(now - t.at, 80_000)) + 1000);
      const code = codes.get(t.n); if (code !== undefined) put({ at: now, fact: 'ended', try: t.n, code });
      else if (!machines.some(m => m.n === t.n)) put({ at: now, fact: 'ended', try: t.n, code: 'nobody knows' });
    }
    if (trouble.answers) for (const r of brain.runs) {
      const q = brain.question(r, now); if (!q || now <= q.since + 90_000) continue; const id = `q${q.n}`, paper = hands.find(h => h.job.replace('-again', '') === r.what.id.replace('-again', '') && h.for === r.for || (h.job.replace('-again', '') === r.what.id.replace('-again', '') && Math.abs(h.at - now) < 3 * 3600_000));
      if (paper) { if (wishes.answer(pen(now), id, 'by-hand', 'Mags')['warning'] !== undefined) paper.warned = true; continue; }
      // No cap, no tick on the paper: Dale gives it himself, or he says no. And sometimes Mags has been faster than he, and says so a moment later.
      if (trouble.people && !cap(r) && p() < 0.4) { wishes.answer(pen(now), id, 'by-hand', 'Dale'); hands.push({ job: r.what.id, for: r.for, at: now, warned: false }); continue; }
      wishes.answer(pen(now), id, cap(r) ? 'yes' : 'no', 'Dale');
      if (trouble.people && !cap(r) && p() < 0.3) { hands.push({ job: r.what.id, for: r.for, at: now, warned: false }); late.push({ at: now + 5000, id }); }
    }
    for (const l of late.splice(0)) if (now < l.at) late.push(l); else wishes.answer(pen(now), l.id, 'by-hand', 'Mags');
    for (const d of brain.todo(now, (t: Try) => aware.get(t.n) ?? 0)) {
      if (d.do === 'write down') put({ at: now, fact: 'came', job: d.job, for: d.for, paper: d.paper });
      if (d.do === 'look') put({ at: now, fact: 'looked', try: d.try.n, did: diary.some(l => l.machine === 'feeder' && l.args[0] === d.run.what.args[0] && Date.parse(l.for!) === d.run.for) });
      if (d.do === 'stop') { const m = machines.find(m => m.n === d.try.n); if (m) { machines = machines.filter(x => x !== m); codes.set(m.n, 137); } }
      if (d.do === 'start' && brain.startable(d.run, now) !== null) { // looked at again with the pen in the hand, as `Book.begin` does
        const { machine, args, id } = d.run.what, n = put({ at: now, fact: 'begun', job: d.run.kept.n, for: d.run.for, until: d.until, boot: '' }), key = `${machine} ${args.join()} ${d.run.for}`, before = tries.get(key) ?? 0, [acts, says, bad, oneIn] = NATURE[machine]!;
        tries.set(key, before + 1);
        const mood = before < 3 && p() < 1 / oneIn ? bad : 'fine', act = acts[0] + p() * (acts[1] - acts[0]), say = act + says[0] + p() * (says[1] - says[0]), acted = mood === 'fine' || (mood !== 'refuses' && (machine === 'text' || p() < 0.5));
        machines.push({ n, from: now, acts: acted ? act : null, ends: mood === 'hangs' ? null : say, code: mood === 'fine' ? 0 : mood === 'refuses' ? 4 : 7, done: false, line: { at: '', machine, args, for: new Date(d.run.for).toISOString(), ...(machine === 'invoice' ? { key: `${id} ${d.run.for}` } : {}) } });
      }
    }
  }
  if (alive) up.push([since, to]);
  if (process.env['SHOW']) { const t = (x: number) => wall(x, ZONE).slice(5, 19); console.log('hands', hands.map(h => `${h.job} for ${t(h.for)} at ${t(h.at)} ${h.warned}`)); console.log('up', up.map(u => u.map(t).join(' - '))); for (const [i, f] of facts.entries()) { const w = JSON.stringify(f); if (new RegExp(process.env['SHOW']!).test(w) || ['back'].includes(f.fact) || ('job' in f && typeof f.job === 'number' && new RegExp(process.env['SHOW']!).test(JSON.stringify(facts[f.job - 1])))) console.log(i + 1, t(f.at), w.slice(0, 200)); } }
  const special = new Set([...again, ...hands.map(h => h.job), ...shots.filter(j => current.get(j.id) !== j).map(j => j.id)]), plain = jobs.filter(j => !special.has(j.id)), list = brain.list(to);
  const times = plain.flatMap(j => { const out: { job: string; for: number }[] = []; for (let t = next(j.when, from, ZONE); t && t.at <= to && t.at < (canceled.get(j.id) ?? Infinity); t = next(j.when, t.at, ZONE)) out.push({ job: j.id, for: t.at }); return out; });
  const mine = (d: DiaryLine): boolean => plain.some(j => j.machine === d.machine && JSON.stringify(j.args) === JSON.stringify(d.args) && next(j.when, Date.parse(d.for!) - 1000, ZONE)?.at === Date.parse(d.for!)), silent = new Set(gone.flatMap(g => jobs.filter(j => j.care?.animal === g.animal).map(j => j.id)));
  const rules = judge({ jobs: plain.map(job => ({ job, added: from, canceled: canceled.get(job.id) ?? null })), times, diary: diary.filter(mine), list: { ...list, runs: list.runs.filter(r => !(silent.has(r.job) && r.state === 'unsure')) }, now: to, up, patient: new Set(jobs.filter(j => j.care?.after || j.care?.quiet).map(j => j.id)) });
  return [...rules.filter(w => !(gone.length > 0 && /is not on the list/.test(w))), ...judgeCare({ jobs, diary, list, hands, again, gone, canceled: new Set(canceled.keys()), now: to, from, up, wall: ms => wall(ms, ZONE) })];
}
