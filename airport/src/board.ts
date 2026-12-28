// The board: every use of a runway, past, on its way or planned. The only place that knows how far apart two of them have to be.
import { LANDING, STRIP, TAKE_OFF, gap } from '../world/airport.ts';
import type { Runway, Size } from '../world/airport.ts';

export interface Slot {
  id: string; kind: 'landing' | 'take-off'; size: Size; runway: Runway;
  /** The moment, at the earliest and at the latest. */ lo: number; hi: number;
}
/** Seconds that we add to every gap. Roz: "The longer line." */
export const SPARE = 4;

/** From when it may stand on the runway, and until when. A departure enters 20 to 35 seconds before it rolls. */
const enters = (s: Slot) => (s.kind === 'landing' ? s.lo : s.lo - 20);
const leaves = (s: Slot) => s.hi + (s.kind === 'landing' ? LANDING[s.size].seconds + 4 : TAKE_OFF[s.size].seconds);

/** How many seconds have to lie between the latest moment of `a` and the earliest moment of `b`. `said`: both are on their way already. */
export function apart(a: Slot, b: Slot, spare = SPARE, said = false): number {
  let need = gap(a, b) + spare;
  if (STRIP[a.runway] === STRIP[b.runway]) need = Math.max(need, leaves(a) - a.hi + (b.lo - enters(b)) + 1);
  // "Take-off" is said 29 seconds before the earliest roll, and only after we have heard that the plane in front has left the runway.
  if (!said && a.kind === 'landing' && b.kind === 'take-off') need = Math.max(need, leaves(a) - a.hi + 1 + 29);
  return need;
}
export const fits = (a: Slot, b: Slot, spare = SPARE): boolean => b.lo - a.hi >= apart(a, b, spare) || a.lo - b.hi >= apart(b, a, spare);
/** By how many seconds two uses are too close, or 0. */
export const short = (a: Slot, b: Slot): number => { const [x, y] = a.lo + a.hi <= b.lo + b.hi ? [a, b] : [b, a]; return Math.max(0, apart(x, y, 0, true) - (y.lo - x.hi)); };

/**
 * The first second from `from` on at which a use of this width has room between all others, and the use that it had to wait for.
 * Every other use forbids one stretch of time; we step over them until nobody objects.
 */
export function firstRoom(want: Omit<Slot, 'lo' | 'hi'>, from: number, width: number, others: readonly Slot[], spare = SPARE): { at: number; after: Slot | null } {
  const probe: Slot = { ...want, lo: 0, hi: width };
  const walls = others.filter(o => o.id !== want.id).map(o => ({ o, from: o.lo - apart(probe, o, spare) - width, to: o.hi + apart(o, probe, spare) })).sort((a, b) => a.from - b.from);
  let at = from, after: Slot | null = null;
  for (let again = true; again;) {
    again = false;
    for (const w of walls) if (at > w.from && at < w.to) { at = w.to; after = w.o; again = true; }
  }
  return { at, after };
}
