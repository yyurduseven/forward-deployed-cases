// Three tools for a rate that moved. The fourth is in together.ts. They know nothing about the company or its columns.
import { count, gap, groupBy, rate, type Count } from './rates.ts';

export interface Row { solved: boolean; at: number }

/** Points are percentage points of the whole rate, so the parts of one split add up to the change. */
export interface Part { key: string; before: Count; after: Count; mix: number; worse: number; gap: number }
export interface Split { change: number; mix: number; worse: number; parts: Part[] }

const HUNDRED = 100;

/**
 * Cuts the change of a rate by a column. For each group:
 *   mix    its share of all conversations moved, and it sits above or below the average
 *   worse  its own rate moved
 */
export function split<T extends Row>(before: readonly T[], after: readonly T[], key: (r: T) => string): Split {
  const b = groupBy(before, key), a = groupBy(after, key), middle = (rate(count(before)) + rate(count(after))) / 2;
  const parts: Part[] = [];
  for (const k of new Set([...b.keys(), ...a.keys()])) {
    const cb = count(b.get(k) ?? []), ca = count(a.get(k) ?? []);
    const wb = before.length ? cb.n / before.length : 0, wa = after.length ? ca.n / after.length : 0;
    // A group that exists on one side only has no rate of its own on the other: all of it is mix.
    const rb = cb.n ? rate(cb) : rate(ca), ra = ca.n ? rate(ca) : rate(cb);
    parts.push({ key: k, before: cb, after: ca, mix: (wa - wb) * ((ra + rb) / 2 - middle) * HUNDRED, worse: (wa + wb) / 2 * (ra - rb) * HUNDRED, gap: gap(cb, ca) });
  }
  parts.sort((x, y) => (x.mix + x.worse) - (y.mix + y.worse));
  const mix = parts.reduce((n, p) => n + p.mix, 0), worse = parts.reduce((n, p) => n + p.worse, 0);
  return { change: (rate(count(after)) - rate(count(before))) * HUNDRED, mix, worse, parts };
}

export interface Slice { column: string; part: Part; /** Points lost beyond what the whole drop would give a group of this size. */ extra: number }

/** The same split for every column. Returns the slices that fell harder than the average, worst first. */
export function scan<T extends Row>(before: readonly T[], after: readonly T[], columns: Record<string, (r: T) => string>, least = 100): Slice[] {
  const out: Slice[] = [], whole = (rate(count(after)) - rate(count(before))) * HUNDRED;
  for (const [column, key] of Object.entries(columns)) {
    for (const part of split(before, after, key).parts) {
      if (part.before.n < least || part.after.n < least) continue;
      const weight = (part.before.n / before.length + part.after.n / after.length) / 2;
      out.push({ column, part, extra: part.worse - weight * whole });
    }
  }
  return out.sort((x, y) => x.extra - y.extra);
}

/** Every pair of two different columns as one column. */
export function pairs<T>(columns: Record<string, (r: T) => string>): Record<string, (r: T) => string> {
  const names = Object.keys(columns), out: Record<string, (r: T) => string> = {};
  names.forEach((a, i) => names.slice(i + 1).forEach(b => { out[`${a} + ${b}`] = r => `${columns[a]!(r)}, ${columns[b]!(r)}`; }));
  return out;
}

export interface Onset { at: number; /** Log-likelihood won by assuming a step. */ strength: number; before: Count; after: Count; /** The step lies somewhere in here: the last row before the earliest good place, to the latest one. */ from: number; to: number }

const ll = (c: Count) => (c.n && c.solved && c.solved < c.n ? c.solved * Math.log(c.solved / c.n) + (c.n - c.solved) * Math.log(1 - c.solved / c.n) : 0);

/** The moment that best divides the rows into "before" and "after". */
export function onset<T extends Row>(rows: readonly T[], least = 50): Onset | null {
  const s = [...rows].sort((a, b) => a.at - b.at), all = count(s), flat = ll(all);
  let solved = 0, best: Onset | null = null;
  const tried: { at: number; after: number; strength: number }[] = [];
  s.forEach((r, i) => {
    if (i >= least && i <= s.length - least && r.at !== s[i - 1]!.at) {
      const before = { n: i, solved }, after = { n: all.n - i, solved: all.solved - solved }, strength = ll(before) + ll(after) - flat;
      tried.push({ at: r.at, after: s[i - 1]!.at, strength });
      if (!best || strength > best.strength) best = { at: r.at, strength, before, after, from: r.at, to: r.at };
    }
    solved += Number(r.solved);
  });
  if (!best) return null;
  const found: Onset = best, close = tried.filter(t => t.strength > found.strength - 3);
  return { ...found, from: Math.min(...close.map(t => t.after)), to: Math.max(...close.map(t => t.at)) };
}
