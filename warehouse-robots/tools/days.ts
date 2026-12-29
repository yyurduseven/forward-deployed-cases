// Many made-up days at once, and the worst of them:   node tools/days.ts <from> <to> [trouble 0-3] [map] [the simple steering: simple]
import simple from '../floor/one-at-a-time.ts';
import { judge } from '../src/judge.ts';
import type { Verdict } from '../src/judge.ts';
import ours from '../src/steering.ts';
import { made, run } from '../test/made.ts';

const [from = 1, to = 100, trouble = 1] = process.argv.slice(2, 5).map(Number), map = process.argv[5] && process.argv[5] !== 'all' ? process.argv[5] : undefined, make = process.argv.includes('simple') ? simple : ours;
const all: { seed: number; v: Verdict; ms: number }[] = [];
for (let seed = from; seed <= to; seed++) { const t = performance.now(); try { all.push({ seed, v: judge(run(made(seed, { trouble, ...(map ? { map } : {}) }), make)), ms: performance.now() - t }); } catch (e) { console.log(`day ${seed} ends with an error: ${(e as Error).message}`); } }
const sum = (f: (v: Verdict) => number): number => all.reduce((s, x) => s + f(x.v), 0), orders = sum(v => v.orders), notice = all.flatMap(x => x.v.notice).sort((a, b) => a - b), part = (n: number): string => `${n} (${((100 * n) / orders).toFixed(1)}%)`;
console.log(`${all.length} days, ${orders} orders
bad days         ${all.filter(x => x.v.broken.length > 0).length}   ${all.filter(x => x.v.broken.length > 0).slice(0, 5).map(x => `${x.seed}: ${x.v.broken[0]}`).join('; ')}
in time          ${part(sum(v => v.inTime))}
late             ${part(sum(v => v.late))}, by ${sum(v => v.lateSteps)} steps in all
said before      ${part(sum(v => v.said))}   said too late ${sum(v => v.saidTooLate)}   never said ${sum(v => v.never.length)} ${all.filter(x => x.v.never.length).slice(0, 6).map(x => x.seed).join(' ')}
said for nothing ${part(sum(v => v.saidForNothing))}
five minutes     ${notice.filter(n => n >= 150).length} of ${notice.length} for which it was possible, half of them at least ${notice[Math.floor(notice.length / 2)] ?? '-'} steps before; ${sum(v => v.tooShort)} came too late for that
longest stand    ${all.map(x => ({ seed: x.seed, l: x.v.longest })).filter(x => x.l).sort((a, b) => b.l!.steps - a.l!.steps).slice(0, 8).map(x => `${x.seed}: ${x.l!.robot} ${x.l!.steps} from ${x.l!.from}`).join('; ')}
shelves out      ${sum(v => v.shelvesOut)} on ${all.filter(x => x.v.shelvesOut).length} days
calls            ${sum(v => v.calls)}, in vain ${sum(v => v.inVain)}
driven           ${sum(v => v.empty + v.loaded)}, standing in aisles ${sum(v => v.standing)}
slowest day      ${Math.round(Math.max(...all.map(x => x.ms)))} ms`);
