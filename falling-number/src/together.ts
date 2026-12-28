// All suspects in one room. Each is measured while the others are held still, by one rule for all of them.
import type { Row } from './drop.ts';

export interface Suspect<T> { name: string; /** The rows that were touched by the change. */ touched: (r: T) => boolean }
export interface Effect {
  name: string;
  /** Points a touched row loses. */ each: number;
  /** Share of touched rows, before and after. */ share: [number, number]; touched: number;
  /** Points of the whole drop, with a 95% range. Positive means lost. */ points: number; low: number; high: number;
}

/** Solves A x = b for several b at once (Gauss, with the largest pivot). */
function solve(a: number[][], b: number[][]): number[][] {
  const n = a.length, m = a.map((row, i) => [...row, ...b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r]![c]!) > Math.abs(m[p]![c]!)) p = r;
    [m[c], m[p]] = [m[p]!, m[c]!];
    const d = m[c]![c]!;
    if (Math.abs(d) < 1e-9) { m[c]!.fill(0); m[c]![c] = 1; continue; } // a column that says nothing new
    for (let r = 0; r < n; r++) if (r !== c) { const f = m[r]![c]! / d; if (f) for (let k = c; k < m[r]!.length; k++) m[r]![k]! -= f * m[c]![k]!; }
    for (let k = c; k < m[c]!.length; k++) m[c]![k]! /= d;
  }
  return m.map(row => row.slice(n));
}

/**
 * One least-squares fit of "solved" on every suspect and on what kind of row it is.
 * `kinds` are columns such as topic or channel: their own level is taken out, so that a suspect
 * is not blamed for sitting on difficult rows.
 */
export function together<T extends Row>(before: readonly T[], after: readonly T[], suspects: Suspect<T>[], kinds: ((r: T) => string)[]): Effect[] {
  const rows = [...before, ...after], levels: { kind: number; value: string }[] = [];
  kinds.forEach((of, kind) => { const seen = [...new Set(rows.map(of))].sort(); seen.slice(1).forEach(value => levels.push({ kind, value })); });
  const place = new Map(levels.map((l, i) => [`${l.kind}|${l.value}`, 1 + suspects.length + i]));
  const k = 1 + suspects.length + levels.length, xtx = Array.from({ length: k }, () => new Array<number>(k).fill(0)), xty = new Array<number>(k).fill(0);
  const columns = (r: T) => [0, ...suspects.flatMap((s, i) => (s.touched(r) ? [1 + i] : [])), ...kinds.flatMap((of, kind) => { const c = place.get(`${kind}|${of(r)}`); return c === undefined ? [] : [c]; })];
  for (const r of rows) { const on = columns(r), y = Number(r.solved); for (const i of on) { xty[i]! += y; for (const j of on) xtx[i]![j]! += 1; } }

  const inverse = solve(xtx, xtx.map((_, i) => xtx.map((__, j) => Number(i === j)))), beta = inverse.map(row => row.reduce((n, v, j) => n + v * xty[j]!, 0));
  let left = 0;
  for (const r of rows) left += (Number(r.solved) - columns(r).reduce((n, i) => n + beta[i]!, 0)) ** 2;
  const variance = left / (rows.length - k);
  return suspects.map((s, i) => {
    const b = before.filter(s.touched).length / before.length, hits = after.filter(s.touched).length, a = hits / after.length;
    const points = -beta[1 + i]! * (a - b) * 100, half = 1.96 * Math.sqrt(Math.max(0, inverse[1 + i]![1 + i]! * variance)) * Math.abs(a - b) * 100;
    return { name: s.name, each: -beta[1 + i]! * 100, share: [b, a], touched: hits, points, low: points - half, high: points + half };
  });
}
