// Small, nasty, made-up funds: many things on the same day, days on the edge, round sums and crooked ones, mistakes of the past.
import type { Input } from '../fund/types.ts';
import { Refused } from '../src/books.ts';
import { dayOf, textOf } from '../src/days.ts';
import { history } from '../src/divide.ts';

export function dice(seed: number): () => number { let x = (seed * 2_654_435_761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4_294_967_296; }; }
/** Days that hurt, and some ordinary ones. */
const EDGES = ['2023-12-31', '2024-01-01', '2024-02-28', '2024-02-29', '2024-03-01', '2024-12-31', '2025-01-01', '2024-12-26', '2024-12-27', '2023-01-01', '2022-12-31'].map(d => dayOf(d)!);

export function fund(seed: number): Input {
  const r = dice(seed), up = (n: number) => Math.floor(r() * n), pick = <T>(xs: readonly T[]): T => xs[up(xs.length)]!, from = dayOf('2022-06-01')!, day = (): number => (r() < 0.45 ? pick(EDGES) + up(3) - 1 : from + up(1500)), big = r() < 0.05;
  const money = (): number => (big ? 1_000_000_000_000 - up(3) : r() < 0.15 ? up(4) : r() < 0.5 ? (1 + up(40)) * 100_000 : up(5_000_000)), n = 1 + up(6), codes = ['ANN', 'BOB', 'CY', 'DEB', 'EDWINA', 'FAY'].slice(0, n), all = [...codes, 'MGR'];
  const register = all.map(code => ({ code, name: code, commitment_cents: money(), ...(code !== 'MGR' && r() < 0.3 ? { side_letter: { carry_bps: pick([0, 1, 1250, 1999, 2000, 333]), from: textOf(day()) } } : {}) }));
  const calls = Array.from({ length: 1 + up(4) }, (_, i) => ({ id: `C${i}`, due: textOf(i === 0 && r() < 0.8 ? from + up(200) : day()) })), days = [...new Set(Array.from({ length: 1 + up(5) }, day))].sort((a, b) => a - b), same = r() < 0.3 ? money() : null;
  const payments = calls.flatMap(c => all.flatMap(person => (r() < 0.12 ? [] : Array.from({ length: r() < 0.15 ? 2 : 1 }, () => { const amount = same ?? money(); return { call: c.id, person, received: textOf(dayOf(c.due)! + pick([-9, 0, 0, 0, 1, 4, 5, 5, 6, 6, 7, 40, 300])), amount_cents: amount, late_charge_cents: r() < 0.15 ? Math.min(amount, up(5000)) : 0 }; }))));
  const expenses = Array.from({ length: up(9) }, (_, i) => ({ id: `E${i}`, date: textOf(r() < 0.5 ? pick(days) + up(3) - 1 : day()), kind: pick(['sale', 'audit', 'legal', 'tax', 'bank', 'management_fee', 'office', 'travel'] as const), amount_cents: up(300_000), paid_from: r() < 0.7 ? ('proceeds' as const) : ('contributions' as const) }));
  const distributions = days.map((d, i) => ({ id: `D${i}`, notice_date: textOf(d - up(20)), pay_date: textOf(d), proceeds_cents: r() < 0.1 ? up(3) : money() * (1 + up(4)) % 1_000_000_000_001 })), now = distributions.pop()!;
  const input: Input = { fund: { name: 'A fund', manager: 'MGR', register }, ledger: { calls, payments, expenses, distributions: distributions.map(d => ({ ...d, paid: {} })) }, distribution: now };
  // What was really paid: right, or a little wrong, or all of it to the wrong person. The sum is always right.
  let past; try { past = history(input).slice(0, -1); } catch (e) { if (e instanceof Refused) return input; throw e; }
  for (const [i, d] of past.entries()) { const paid = Object.fromEntries([...d.parts.values()].map(p => [p.code, Number(p.total)])), a = pick(all), b = pick(all), how = r(); if (how < 0.7 && a !== b) { const move = how < 0.2 ? paid[a]! : Math.min(paid[a]!, up(200_000)); paid[a]! -= move; paid[b]! += move; } for (const c of all) if (paid[c] === 0 && r() < 0.5) delete paid[c]; input.ledger.distributions[i]!.paid = paid; }
  return input;
}
export const shuffled = <T>(xs: readonly T[], r: () => number): T[] => xs.map(x => [r(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
