// Runs many made-up days with our tower and shows the worst, not the average.
//   node tools/days.ts [from] [to] [seconds until the yes]
import { judge } from '../src/judge.ts';
import type { Verdict } from '../src/judge.ts';
import { withPerson } from '../src/person.ts';
import type { Day, Log, Tower } from '../world/types.ts';
import { run } from '../world/world.ts';
import { makeDay } from './make-days.ts';

export interface Result { n: number; title: string; planes: number; v: Verdict; error?: string }
export function many(numbers: readonly number[], tower: () => Tower, day: (n: number) => Day = makeDay, keep?: (n: number, log: Log) => void): Result[] {
  const verdict = (n: number, log: Log): Verdict => { keep?.(n, log); return judge(log); };
  return numbers.map(n => {
    const d = day(n);
    try { return { n, title: d.title, planes: d.flights.length, v: verdict(n, run(d, tower())) }; }
    catch (e) { return { n, title: d.title, planes: d.flights.length, v: null as unknown as Verdict, error: (e as Error).stack ?? String(e) }; }
  });
}
export const range = (from: number, to: number): number[] => Array.from({ length: to - from + 1 }, (_, i) => from + i);
export function summary(all: Result[]) {
  const ok = all.filter(r => !r.error), rules: Record<string, number> = {}, sum = (f: (v: Verdict) => number) => ok.reduce((a, r) => a + f(r.v), 0);
  for (const r of ok) for (const b of r.v.broken) rules[b.rule] = (rules[b.rule] ?? 0) + 1;
  const worst = [...ok].sort((a, b) => b.v.longest.minutes - a.v.longest.minutes)[0];
  return {
    days: all.length, errors: all.length - ok.length, daysWithABrokenRule: ok.filter(r => r.v.broken.length).length, rules, longest: worst ? `${worst.v.longest.minutes.toFixed(1)} min, ${worst.v.longest.flight}, day ${worst.n}` : '', daysOverHalfAnHour: ok.filter(r => r.v.longest.minutes > 30).length,
    averageWait: +(sum(v => v.average) / ok.length).toFixed(2), around: sum(v => v.around.length), slots: sum(v => v.slots.length), slow: sum(v => v.slow.length), wrongTurns: sum(v => v.wrongTurns.length), unfinished: sum(v => v.unfinished.length), points: Math.round(sum(v => v.points) / ok.length),
  };
}

if (import.meta.main) {
  const [from = 1, to = 200, yes = 2] = process.argv.slice(2).map(Number), all = many(range(from, to), () => withPerson({ yes }));
  for (const r of all) if (r.error) console.log(`day ${r.n}: ${r.error.split('\n').slice(0, 3).join(' ')}`); else if (r.v.broken.length) { console.log(`day ${r.n}, ${r.title}`); for (const b of r.v.broken.slice(0, 5)) console.log(`   ${b.rule} at ${b.at}: ${b.flights.join(' + ')}: ${b.what}`); }
  console.log(summary(all));
}
