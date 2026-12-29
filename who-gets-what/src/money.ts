// Whole cents in BigInt. There is no decimal number anywhere.

export interface Weight { code: string; weight: bigint; /** The Manager gets none of the cents that are left over. */ investor: boolean }

/** Splits an amount by weights: 7.2, 7.6(c) and Schedule C, 3 and 4. */
export function split(amount: bigint, weights: readonly Weight[]): Map<string, { cents: bigint; /** One of the cents that were left over is in it. */ extra: boolean }> {
  const all = weights.reduce((sum, w) => sum + w.weight, 0n), out = new Map(weights.map(w => [w.code, { cents: all === 0n ? 0n : (amount * w.weight) / all, extra: false }]));
  let left = all === 0n ? 0n : amount - [...out.values()].reduce((sum, x) => sum + x.cents, 0n);
  // One cent each, from the largest down. Between equals, the alphabet decides.
  for (const w of weights.filter(w => w.investor).sort((a, b) => (a.weight === b.weight ? (a.code < b.code ? -1 : 1) : a.weight > b.weight ? -1 : 1))) { if (left === 0n) break; const x = out.get(w.code)!; x.cents += 1n; x.extra = true; left -= 1n; }
  return out;
}
export const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);
export const sum = (all: Iterable<bigint>): bigint => { let s = 0n; for (const x of all) s += x; return s; };
/** 123456n is 1,234.56 */
export function dollars(cents: bigint): string { const s = String(cents < 0n ? -cents : cents).padStart(3, '0'); return `${cents < 0n ? '-' : ''}${s.slice(0, -2).replace(/\B(?=(\d{3})+$)/g, ',')}.${s.slice(-2)}`; }
