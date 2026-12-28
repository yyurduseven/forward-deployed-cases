/** A plain day, such as "2026-03-06". No time zone, because a promised day has none. */
export type Day = string;

export type UnitKind = 'plant' | 'other' | 'fee';

/** One single thing that was paid for. Two ferns are two units. `cents` is what the customer paid for it. */
export interface Unit { id: string; name: string; kind: UnitKind; cents: number }

export interface Order {
  id: string; customer: string; email: string;
  promised: Day;
  /** Held back for frost, first and last day. Only the working days in between move the promise. */
  frostFrom: Day | null; frostTo: Day | null;
  handed: Day; lastSeen: Day | null; arrived: Day | null;
  /** The last day somebody read the courier's tracking. Old tracking proves nothing. */
  checked: Day;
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
  /** "Yes, this is a second plant of the same name, not the one we already paid." */
  second: boolean;
}

export type RefundStatus = 'waiting' | 'going' | 'declined';
export interface Refund {
  id: string; request: string; order: string; cents: number;
  by: string; at: number; status: RefundStatus; decidedBy: string | null;
  what: string; body: string;
}

export type LegState = 'held' | 'ready' | 'sending' | 'checking' | 'paid' | 'person' | 'dropped';

/** Why we believe that a payment is done: our own is on their list, an outside one is, or somebody said so. */
export type Proof = 'ours' | 'outside' | 'word';

/** One payment, to the card or to the voucher. */
export interface Leg {
  id: string; refund: string; order: string; to: 'card' | 'voucher'; cents: number;
  /** What the payment company knows it by. It never changes, and it is never used for anything else. */
  key: string;
  state: LegState; version: number;
  firstSent: number | null; lastSent: number | null; next: number; doneAt: number | null;
  /** True once a call has gone out whose answer we never got: the money may have left. */
  maybe: boolean;
  proof: Proof | null;
  why: string;
}

/** A payment from outside the desk that a person has explained: it was for this leg, or (null) for something else. */
export interface Link { payment: string; order: string; leg: string | null; by: string }

export interface Entry { at: number; order: string; who: string; text: string }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** "2026-03-06" or a timestamp, as "6 March". */
export const nice = (d: Day | number) => { const x = new Date(d); return `${x.getUTCDate()} ${MONTHS[x.getUTCMonth()]}`; };
export const euro = (cents: number) => `€${Math.trunc(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
