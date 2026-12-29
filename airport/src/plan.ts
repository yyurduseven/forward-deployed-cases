// The order. Puts everybody who waits on the board, one after the other, each at the first moment that is free.
// It keeps its order from one second to the next: "Tell somebody you are next and then no, not you, and he turns the screen off."
import type { Runway } from '../world/airport.ts';
import { firstRoom } from './board.ts';
import type { Slot } from './board.ts';
import type { Plane } from './sight.ts';

/** One way in which a plane could use a runway: not before `from`, and then somewhere inside `width` seconds. */
export interface Wish { runway: Runway; from: number; width: number; /** If it were told now. */ now: number; /** Why it cannot be right now. */ no: string | null; /** Seconds that we take off this runway because nobody knows when it is free. */ doubt: number }
export interface Seat { plane: Plane; wish: Wish; at: number; after: Slot | null }
export interface Waiting { plane: Plane; rank: number; wishes: Wish[]; /** The last second at which its tanks let it land. */ by: number }

const slotOf = (p: Plane, w: Wish, at: number): Slot => ({ id: p.id, kind: p.arrival ? 'landing' : 'take-off', size: p.size, runway: w.runway, lo: at, hi: at + w.width });

/** The seats of the last second, by plane. */
export type Kept = ReadonlyMap<string, { runway: Runway; at: number }>;
const NOBODY: Kept = new Map();

/** The best seat for one plane on this board. A plane that had a seat keeps it as long as it still fits with two seconds to spare instead of four,
 *  and changes the runway only for half a minute or more: a hole that is there in one second and gone in the next must not move the whole list. */
export function seat(w: Waiting, board: readonly Slot[], kept: Kept = NOBODY): Seat | null {
  const had = w.rank < 3 ? undefined : kept.get(w.plane.id); // low on fuel: only the earliest seat counts
  let best: Seat | null = null;
  for (const wish of w.wishes) {
    const use = { id: w.plane.id, kind: w.plane.arrival ? 'landing' : 'take-off', size: w.plane.size, runway: wish.runway } as const;
    let room = firstRoom(use, wish.from, wish.width, board);
    if (had?.runway === wish.runway && room.at > had.at) { const again = firstRoom(use, Math.max(wish.from, had.at - 2), wish.width, board, 2); if (again.at <= Math.max(wish.from, had.at) + 3) room = again; }
    const better = had && best && had.runway !== wish.runway ? 30 : had?.runway === wish.runway ? -30 : 5;
    if (!best || room.at + wish.doubt < best.at + best.wish.doubt - better) best = { plane: w.plane, wish, at: room.at, after: room.after };
  }
  return best;
}
export function seatAll(order: readonly Waiting[], taken: readonly Slot[], kept: Kept = NOBODY): Map<string, Seat> {
  const board = [...taken], out = new Map<string, Seat>();
  for (const w of order) { const s = seat(w, board, kept); if (s) { out.set(w.plane.id, s); board.push(slotOf(w.plane, s.wish, s.at)); } }
  return out;
}

const WALL = 30 * 60, NEW_SLOT = 20 * 60;
/** So many planes get a seat, the others are told how many are before them. And so many orders are tried in one second. A list that comes too late is worse than a list that is not the best. */
export const SEATS = 60;
const TRIES = 60;
/** It has a slot, and this seat is after the end of it. */
const late = (w: Waiting, s: Seat): boolean => !!w.plane.slot && !w.plane.lostSlot && s.at + s.wish.width / 2 > w.plane.slot[1];
/** Seconds of waiting of everybody. After half an hour each second counts ten times: "in my head forever is half an hour". A lost slot costs the twenty minutes until the next one.
 *  And no wait of anybody is worth a plane that lands with too little fuel. Squared: two planes that are a bit late are better than one that is very late. */
const cost = (order: readonly Waiting[], seats: Map<string, Seat>): number => order.reduce((sum, w) => { const s = seats.get(w.plane.id); if (!s) return sum; const wait = s.at - w.plane.asked + (late(w, s) ? NEW_SLOT : 0); return sum + wait + 9 * Math.max(0, wait - WALL) + (s.at > w.by ? 3000 + (s.at - w.by) ** 2 : 0); }, 0);

export class Order {
  private last: string[] = [];
  private next = 0;
  private kept: Kept = new Map();

  seats(order: readonly Waiting[], taken: readonly Slot[]): Map<string, Seat> {
    const seats = seatAll(order.slice(0, SEATS), taken, this.kept);
    this.kept = new Map([...seats].map(([id, s]) => [id, { runway: s.wish.runway, at: s.at }]));
    return seats;
  }

  /** By rank, and inside a rank as it was before; who is new comes last. Every ten seconds we look if a swap saves a minute. */
  arrange(waiting: Waiting[], taken: readonly Slot[], now: number): Waiting[] {
    let tries = TRIES;
    const place = new Map(this.last.map((id, i) => [id, i]));
    const order = [...waiting].sort((a, b) => a.rank - b.rank || (place.get(a.plane.id) ?? 1e6) - (place.get(b.plane.id) ?? 1e6) || a.plane.asked - b.plane.asked);
    // The order of the rules is a goal, the ten minutes in the tanks are not. Who would not make it in his place goes as far ahead as he has to,
    // also past a sick passenger with an hour of fuel.
    const rest = order.splice(SEATS), thirsty = order.filter(w => w.rank <= 2);
    if (thirsty.length > 0 && order.length > 1) {
      const seats = seatAll(order, taken, this.kept);
      for (const w of thirsty.filter(w => (seats.get(w.plane.id)?.at ?? 0) > w.by)) {
        let best = cost(order, seatAll(order, taken, this.kept)); const others = order.filter(o => o !== w), from = order.indexOf(w);
        for (let to = from - 1; to >= 0 && tries-- > 0; to--) { const next = [...others.slice(0, to), w, ...others.slice(to)], c = cost(next, seatAll(next, taken, this.kept)); if (c < best - 60) { best = c; order.splice(0, order.length, ...next); } }
      }
    }
    if (now >= this.next && order.length > 1) {
      this.next = now + 10;
      let best = cost(order, seatAll(order, taken, this.kept));
      const consider = (next: Waiting[]): void => { if (tries-- <= 0) return; const c = cost(next, seatAll(next, taken, this.kept)); if (c < best - 60) { best = c; order.splice(0, order.length, ...next); } };
      // Who would lose his slot moves up, as far as it helps everybody together. Nobody passes a plane that is low on fuel.
      const seats = seatAll(order, taken, this.kept);
      for (const w of order.filter(w => { const s = seats.get(w.plane.id); return s && late(w, s); }).slice(0, 4)) {
        const from = order.indexOf(w), top = order.findIndex(o => o.rank >= 3), rest = order.filter(o => o !== w);
        for (let to = top; to < from; to++) consider([...rest.slice(0, to), w, ...rest.slice(to)]);
      }
      for (let i = 0; i + 1 < order.length && i < 14; i++) if (order[i]!.rank >= 3 && order[i]!.rank === order[i + 1]!.rank) consider([...order.slice(0, i), order[i + 1]!, order[i]!, ...order.slice(i + 2)]);
    }
    order.push(...rest);
    this.last = order.map(w => w.plane.id);
    return order;
  }
}
export { slotOf };
