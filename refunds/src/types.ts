/** A plain day, such as "2026-03-06". No time zone, because a promised day has none. */
export type Day = string;

export type UnitKind = 'plant' | 'other' | 'fee';

/** One single thing that was paid for. Two ferns are two units. `cents` is what the customer paid for it. */
export interface Unit { id: string; name: string; kind: UnitKind; cents: number }

export interface Order {
  id: string; customer: string; email: string;
  promised: Day; frostDays: number;
  handed: Day; lastSeen: Day | null; arrived: Day | null;
  card: number; voucher: number;
  units: Unit[];
}

export type Harm = 'died' | 'broken' | 'sad';

/** What a support person sends. `request` is made once, when the form opens, so a second press repeats it. */
export interface Ask {
  request: string; order: string; by: string;
  reported: Day;
  neverCame: boolean;
  harms: Record<string, Harm>;
}

export type RefundStatus = 'waiting' | 'going' | 'declined';
export interface Refund {
  id: string; request: string; order: string; cents: number;
  by: string; at: number; status: RefundStatus; decidedBy: string | null;
  what: string; body: string;
}

export type LegState = 'held' | 'ready' | 'sending' | 'checking' | 'paid' | 'person' | 'dropped';

/** One payment. Its id is the key we give the payment company, and it never changes. */
export interface Leg {
  id: string; refund: string; order: string; to: 'card' | 'voucher'; cents: number;
  state: LegState; version: number;
  firstSent: number | null; lastSent: number | null; next: number; doneAt: number | null;
  /** True once a call has gone out whose answer we never got: the money may have left. */
  maybe: boolean;
  why: string;
}

export interface Entry { at: number; order: string; who: string; text: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-03-06" or a timestamp, as "6 March". */
export const nice = (d: Day | number) => { const x = new Date(d); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`; };
export const euro = (cents: number) => `€${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
