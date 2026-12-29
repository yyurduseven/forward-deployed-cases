// What if the same parcels had gone out in the other box? For one size.
// A parcel is hurt with a chance that depends on the box, the workshop, the carrier, the distance, the month, and on the box in this workshop and with this carrier.
// Every one of these begins at "makes no difference" and is pulled away from there by the parcels. What comes out is a cloud of all combinations that fit.

export interface Cell { roomy: boolean; workshop: string; carrier: string; zone: string; month: string; n: number; hurt: number }
export interface Target { workshop: string; carrier: string; zone: string; month: string; n: number; /** Freight at today's prices, in dollars for one parcel. */ compact: number; roomy: number }
export interface Three { value: number; low: number; high: number }
/** `apart`: so many hurt baths fewer for each bath, if it goes roomy. `freight`: so much more it costs to send. With any price for a hurt bath: price × apart − freight. */
export interface Worth extends Three { per100: { compact: number; roomy: number }; apart: Three; freight: number }
export const worthAt = (hurtCost: number, w: { apart: Three; freight: number }): Three => { const at = (x: number): number => hurtCost * x - w.freight; return { value: at(w.apart.value), low: at(w.apart.low), high: at(w.apart.high) }; };

/** How far from "makes no difference" each thing may reasonably be, in log odds. 1 is about three times as often. */
export type Widths = Record<'start' | 'box' | 'workshop' | 'carrier' | 'zone' | 'month' | 'boxWorkshop' | 'boxCarrier' | 'turn' | 'turnOne', number>;
/** `turn`: a winter is not one bad month but a month from which on everything is worse. `turnOne`: and this can happen in one workshop alone, or with one carrier. Without these two, a box that came in together with the winter gets the blame for it. */
export const WIDTH: Widths = { start: 5, box: 2, workshop: 1, carrier: 1, zone: 0.5, month: 0.7, boxWorkshop: 0.5, boxCarrier: 0.5, turn: 0.5, turnOne: 0.3 };
/** For the one number in the middle, the parcels speak for themselves: 8 of 12 are 67 of 100, and not a little less because that would be more usual. */
const FREE: Widths = { start: 30, box: 30, workshop: 3, carrier: 3, zone: 1, month: 2, boxWorkshop: 0.7, boxCarrier: 0.7, turn: 0.5, turnOne: 0.3 };
const DRAWS = 1500;

/** Fixed points of a normal cloud, always the same ones, each with its mirror image. There is no chance in this program. */
function* cloud(size: number): Generator<Float64Array> {
  let x = 88_172_645; const u = (): number => { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; return ((x >>> 0) + 0.5) / 4_294_967_296; };
  for (let i = 0; i < DRAWS; i++) { const z = new Float64Array(size); for (let k = 0; k < size; k += 2) { const r = Math.sqrt(-2 * Math.log(u())), a = 2 * Math.PI * u(); z[k] = r * Math.cos(a); if (k + 1 < size) z[k + 1] = r * Math.sin(a); } yield z; yield z.map(v => -v); }
}
/** The lower triangle L with L·Lᵀ = A. */
function triangle(A: Float64Array[]): Float64Array[] { const n = A.length, L = A.map(() => new Float64Array(n)); for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) { let s = A[i]![j]!; for (let k = 0; k < j; k++) s -= L[i]![k]! * L[j]![k]!; L[i]![j] = i === j ? Math.sqrt(s) : s / L[j]![j]!; } return L; }
const down = (L: Float64Array[], b: Float64Array): Float64Array => { const y = b.slice(); for (let i = 0; i < y.length; i++) { for (let k = 0; k < i; k++) y[i]! -= L[i]![k]! * y[k]!; y[i]! /= L[i]![i]!; } return y; };
const up = (L: Float64Array[], b: Float64Array): Float64Array => { const y = b.slice(); for (let i = y.length - 1; i >= 0; i--) { for (let k = i + 1; k < y.length; k++) y[i]! -= L[k]![i]! * y[k]!; y[i]! /= L[i]![i]!; } return y; };
const chance = (x: number): number => 1 / (1 + Math.exp(-x));

type Place = { workshop: string; carrier: string; zone: string; month: string };
type Fit = { b: Float64Array; L: Float64Array[]; line: (t: Place, roomy: boolean) => [number, number][]; /** Everything that belongs to the month, in one number for each workshop and carrier, behind the other numbers. */ short: (t: Place, roomy: boolean) => [number, number][]; long: (b: Float64Array) => Float64Array };
const dot = (x: [number, number][], b: Float64Array): number => { let s = 0; for (let i = 0; i < x.length; i++) { const t = x[i]!; s += t[1] * b[t[0]]!; } return s; };
/** The middle of the cloud, and its shape. */
function fit(cells: readonly Cell[], targets: readonly Target[], width: Widths): Fit {
  // One column for each thing. The sorting makes the answer the same in whatever order the parcels came.
  const columns = new Map<string, { at: number; width: number }>(), col = (name: string, width: number): number => (columns.get(name) ?? columns.set(name, { at: columns.size, width }).get(name)!).at;
  col('start', width.start); col('box', width.box); const all = [...cells, ...targets], levels = (k: 'workshop' | 'carrier' | 'zone' | 'month'): string[] => [...new Set(all.map(c => c[k]))].sort();
  for (const w of levels('workshop')) { col(`workshop ${w}`, width.workshop); col(`box in ${w}`, width.boxWorkshop); } for (const c of levels('carrier')) { col(`carrier ${c}`, width.carrier); col(`box with ${c}`, width.boxCarrier); } for (const z of levels('zone')) col(`zone ${z}`, width.zone); const months = levels('month'), shops = levels('workshop'), roads = levels('carrier'); for (const m of months) col(`month ${m}`, width.month); for (const m of months.slice(1)) { col(`from ${m}`, width.turn); for (const w of shops) col(`${w} from ${m}`, width.turnOne); for (const c of roads) col(`with ${c} from ${m}`, width.turnOne); }
  const size = columns.size, at = (name: string): number => columns.get(name)!.at, narrow = Float64Array.from([...columns.values()], c => 1 / c.width ** 2);
  const time = (w: string, c: string, m: string): [number, number][] => [[at(`month ${m}`), 1], ...months.slice(1).filter(x => x <= m).flatMap((x): [number, number][] => [[at(`from ${x}`), 1], [at(`${w} from ${x}`), 1], [at(`with ${c} from ${x}`), 1]])];
  /** The columns that are not zero, and their values. */
  const line = (t: Place, roomy: boolean): [number, number][] => { const b = roomy ? 0.5 : -0.5; return [[at('start'), 1], [at('box'), b], [at(`workshop ${t.workshop}`), 1], [at(`box in ${t.workshop}`), b], [at(`carrier ${t.carrier}`), 1], [at(`box with ${t.carrier}`), b], [at(`zone ${t.zone}`), 1], ...time(t.workshop, t.carrier, t.month)]; };
  const extra = new Map(shops.flatMap(w => roads.flatMap(c => months.map(m => [`${w} ${c} ${m}`, time(w, c, m)] as const))).map(([k, x], i) => [k, { at: size + i, x }] as const)), short = (t: Place, roomy: boolean): [number, number][] => { const x = line(t, roomy).slice(0, 7); x.push([extra.get(`${t.workshop} ${t.carrier} ${t.month}`)!.at, 1]); return x; }, long = (b: Float64Array): Float64Array => { const q = new Float64Array(size + extra.size); q.set(b); for (const e of extra.values()) q[e.at] = dot(e.x, b); return q; };
  const data = cells.map(c => ({ x: line(c, c.roomy), y: short(c, c.roomy), n: c.n, hurt: c.hurt }));
  // Newton's way, and if a step makes it worse, half of it. With 0 hurt of 12 the best answer is infinitely far away; the width of the start holds it back.
  let b = new Float64Array(size), L: Float64Array[] = []; b[0] = -2;
  const score = (q: Float64Array): number => { let s = 0; for (let k = 0; k < size; k++) s -= 0.5 * narrow[k]! * (k === 0 ? q[0]! + 2 : q[k]!) ** 2; const all = long(q); for (const d of data) { const e = dot(d.y, all); s += d.hurt * e - d.n * (e > 30 ? e : Math.log1p(Math.exp(e))); } return s; };
  for (let step = 0, now = score(b); step < 100; step++) {
    const g = new Float64Array(size), H = Array.from({ length: size }, () => new Float64Array(size)); for (let k = 0; k < size; k++) { g[k] = -narrow[k]! * (k === 0 ? b[0]! + 2 : b[k]!); H[k]![k] = narrow[k]!; }
    for (const d of data) { const p = chance(dot(d.x, b)), w = d.n * p * (1 - p), r = d.hurt - d.n * p; for (const [i, v] of d.x) { g[i]! += v * r; for (const [j, u] of d.x) H[i]![j]! += v * u * w; } }
    L = triangle(H); const move = up(L, down(L, g)); let part = 1, next = b, better = now; for (; part > 1e-6; part /= 2) { next = b.map((v, k) => v + part * move[k]!); better = score(next); if (better >= now) break; } const gain = better - now; b = next; now = better; if (gain < 1e-10) break;
  }
  return { b, L, line, short, long };
}

export const compare = (cells: readonly Cell[], targets: readonly Target[], hurtCost: number, sureness: number, width: Widths = WIDTH): Worth => compareParts(cells, targets, hurtCost, sureness, [() => true], width)[0]!;
/** The answer for each part of the parcels, for example for each workshop. The cloud is the same for all of them. */
export function compareParts(cells: readonly Cell[], targets: readonly Target[], hurtCost: number, sureness: number, parts: readonly ((t: Target) => boolean)[], width: Widths = WIDTH): Worth[] {
  const free = fit(cells, targets, FREE), wide = fit(cells, targets, width), points = [...cloud(wide.b.length)].map(z => wide.long(up(wide.L, z).map((v, k) => v + wide.b[k]!))); return parts.map(only => part(targets.filter(only), free, wide, points, hurtCost, sureness));
}
function part(mine: readonly Target[], free: Fit, wide: Fit, points: readonly Float64Array[], hurtCost: number, sureness: number): Worth {
  const n = mine.reduce((s, t) => s + t.n, 0), freight = mine.reduce((s, t) => s + t.n * (t.roomy - t.compact), 0) / n, per100 = (f: Fit): { compact: number; roomy: number } => { let c = 0, r = 0; for (const t of mine) { c += t.n * chance(dot(f.line(t, false), f.b)); r += t.n * chance(dot(f.line(t, true), f.b)); } return { compact: (100 * c) / n, roomy: (100 * r) / n }; }, middle = per100(free);
  // Each point of the cloud packs all parcels compact, and then all roomy.
  const lines = mine.map(t => ({ n: t.n, c: wide.short(t, false), r: wide.short(t, true) })), apart: number[] = [];
  for (const q of points) { let c = 0, r = 0; for (const l of lines) { c += l.n * chance(dot(l.c, q)); r += l.n * chance(dot(l.r, q)); } apart.push((c - r) / n); }
  apart.sort((x, y) => x - y); const edge = (1 - sureness) / 2, pick = (f: number): number => { const i = f * (apart.length - 1), lo = Math.floor(i); return apart[lo]! + (i - lo) * ((apart[lo + 1] ?? apart[lo]!) - apart[lo]!); };
  const out = { apart: { value: (middle.compact - middle.roomy) / 100, low: pick(edge), high: pick(1 - edge) }, freight }; return { ...worthAt(hurtCost, out), ...out, per100: middle };
}
