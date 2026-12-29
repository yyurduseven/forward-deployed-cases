// Worlds of our own, in which we know what the box does. The question is not if the answer is right. It is if the range is honest.
import { compare } from '../src/compare.ts';
import type { Cell, Target, Widths, Worth } from '../src/compare.ts';

export const dice = (seed: number): (() => number) => { let x = (seed * 2_654_435_761) >>> 0 || 1; return () => { x ^= x << 13; x >>>= 0; x ^= x >>> 17; x ^= x << 5; x >>>= 0; return x / 4_294_967_296; }; };
export interface World { name: string; n: number; /** Of 100 compact parcels at a good workshop in summer. */ base: number; /** The roomy box takes so much of the risk: 0.4 leaves 40 percent. */ box: (workshop: string, carrier: string) => number; roomy: (workshop: string, month: number, carrier: string) => number; slow?: number; perhaps?: number; winter?: number; extra?: number; /** So many times as much from a month on. */ later?: (workshop: string, month: number, carrier: string) => number }
const MONTHS = ['2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12', '2027-01'], cold = (m: number): boolean => m >= 8;
export const WORLDS: World[] = [
  { name: 'both boxes everywhere', n: 1000, base: 8, box: () => 0.45, roomy: () => 0.5 },
  { name: 'one workshop packs compact, the other roomy', n: 1500, base: 7, box: () => 0.4, roomy: w => (w === 'g' ? 0.88 : 0.12) },
  { name: 'the box does nothing', n: 900, base: 9, box: () => 1, roomy: w => (w === 'g' ? 0.7 : 0.3) },
  { name: 'the box helps one workshop and not the other', n: 1000, base: 6, box: w => (w === 'g' ? 1 : 0.35), roomy: () => 0.5 },
  { name: 'the box helps with one carrier and not with the other', n: 1000, base: 6, box: (_, c) => (c === 'd' ? 1 : 0.35), roomy: () => 0.5 },
  { name: 'one workshop switches to roomy when it gets cold', n: 1100, base: 9, box: () => 0.5, roomy: (w, m) => (w === 's' && cold(m) ? 0.95 : 0.35) },
  { name: 'both switch in December, and before that hardly any', n: 800, base: 6, box: () => 0.6, roomy: (_, m) => (m >= 9 ? 0.08 : 0.97) },
  { name: 'fifty of one, and seven hundred of the other', n: 750, base: 7, box: () => 0.5, roomy: () => 0.93 },
  { name: 'geese', n: 125, base: 12, box: () => 0.5, roomy: () => 0.5 },
  { name: 'hardly anything breaks', n: 900, base: 1.2, box: () => 0.6, roomy: w => (w === 'g' ? 0.6 : 0.4) },
  { name: 'almost everything breaks', n: 700, base: 25, box: () => 0.5, roomy: w => (w === 'g' ? 0.65 : 0.35), extra: 9 },
  // From the reviewer. Here the box and something else begin in the same month, and only two baths in a hundred can tell the two apart.
  { name: 'compact until October, roomy from November, and a hard winter', n: 1200, base: 6, box: () => 0.4, roomy: (_, m) => (cold(m) ? 0.98 : 0.02), winter: 2.3, extra: 3 },
  { name: 'the same the other way round', n: 1200, base: 6, box: () => 0.4, roomy: (_, m) => (cold(m) ? 0.02 : 0.98), winter: 2.3, extra: 3 },
  { name: 'one workshop becomes much worse in the month in which it changes its box', n: 2000, base: 8, box: () => 0.5, roomy: (w, m) => (w === 's' ? (cold(m) ? 0.97 : 0.4) : 0.25), slow: 1, perhaps: 1, winter: 1, extra: 3, later: (w, m) => (w === 's' && cold(m) ? 2.5 : 1) },
  { name: 'one carrier becomes much worse, and everybody gives it roomy boxes', n: 2000, base: 6, box: () => 0.5, roomy: (_, m, c) => (c === 'p' && cold(m) ? 0.95 : 0.3), perhaps: 1, winter: 1, extra: 3, later: (_, m, c) => (c === 'p' && cold(m) ? 2.5 : 1) },
];
/** Where nine of ten do not hold: three times as many hurt baths from one month to the next, in the month in which the box changes. */
export const TOO_MUCH: World = { name: 'compact until October, roomy from November, and the worst winter', n: 1200, base: 6, box: () => 0.4, roomy: (_, m) => (cold(m) ? 0.98 : 0.02), winter: 3, extra: 3 };
export function play(world: World, seed: number, widths?: Widths): { truth: number; found: Worth } {
  const r = dice(seed), { slow = 2, perhaps = 1.5, winter = 1.6, extra = 4 } = world, cells = new Map<string, Cell>(), targets = new Map<string, Target>(); let truth = 0, all = 0;
  for (let i = 0; i < world.n; i++) {
    const w = r() < 0.5 ? 'g' : 's', c = r() < 0.6 ? 'd' : 'p', zone = String(1 + Math.floor(r() * 3)), m = Math.floor(r() * MONTHS.length), roomy = r() < world.roomy(w, m, c);
    const risk = (box: boolean): number => Math.min(0.95, (world.base / 100) * (w === 's' ? slow : 1) * (c === 'p' ? perhaps : 1) * (cold(m) ? winter : 1) * (world.later?.(w, m, c) ?? 1) * (0.9 + Number(zone) * 0.05) * (box ? world.box(w, c) : 1)), more = extra * (0.8 + Number(zone) * 0.1);
    truth += 78 * (risk(false) - risk(true)) - more; all++; const hurt = r() < risk(roomy) ? 1 : 0, place = { workshop: w, carrier: c, zone, month: MONTHS[m]! }, a = JSON.stringify([place, roomy]), b = JSON.stringify(place), cell = cells.get(a), target = targets.get(b);
    if (cell) { cell.n++; cell.hurt += hurt; } else cells.set(a, { roomy, ...place, n: 1, hurt }); if (target) target.n++; else targets.set(b, { ...place, n: 1, compact: 10, roomy: 10 + more });
  }
  return { truth: truth / all, found: compare([...cells.values()], [...targets.values()], 78, 0.9, widths) };
}
/** How often the truth lies in the range, and on which side it lies if it does not. */
export function honest(world: World, times: number, from = 1, widths?: Widths): { inside: number; below: number; above: number; wide: number; off: number; wrong: number } {
  let inside = 0, below = 0, above = 0, wide = 0, off = 0, wrong = 0; for (let i = 0; i < times; i++) { const { truth, found: f } = play(world, from + i, widths); if (truth < f.low) below++; else if (truth > f.high) above++; else inside++; wide += f.high - f.low; off += f.value - truth; if ((f.low > 0 && truth < 0) || (f.high < 0 && truth > 0)) wrong++; }
  return { inside: (100 * inside) / times, below: (100 * below) / times, above: (100 * above) / times, wide: wide / times, off: off / times, wrong: (100 * wrong) / times };
}
