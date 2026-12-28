// Counting, and how much a count can be trusted.

/** A group of conversations: how many, and how many of them were solved. */
export interface Count { n: number; solved: number }

export const count = <T extends { solved: boolean }>(rows: readonly T[]): Count => ({ n: rows.length, solved: rows.reduce((k, r) => k + Number(r.solved), 0) });
export const rate = (c: Count) => (c.n ? c.solved / c.n : 0);

/** 95% range of a share (Wilson). Small groups get a wide one. */
export function range(c: Count): [low: number, high: number] {
  if (!c.n) return [0, 1];
  const z = 1.96, p = c.solved / c.n, d = 1 + z * z / c.n;
  const mid = (p + z * z / (2 * c.n)) / d, half = z / d * Math.sqrt(p * (1 - p) / c.n + z * z / (4 * c.n * c.n));
  return [mid - half, mid + half];
}

/** How many standard errors apart two shares are. Under 2 is noise, over 4 is hard to argue with. */
export function gap(a: Count, b: Count): number {
  if (!a.n || !b.n) return 0;
  const p = (a.solved + b.solved) / (a.n + b.n), se = Math.sqrt(p * (1 - p) * (1 / a.n + 1 / b.n));
  return se ? (rate(b) - rate(a)) / se : 0;
}

export function groupBy<T>(rows: readonly T[], key: (r: T) => string): Map<string, T[]> {
  const m = new Map<string, T[]>();
  for (const r of rows) { const k = key(r), g = m.get(k); if (g) g.push(r); else m.set(k, [r]); }
  return m;
}
