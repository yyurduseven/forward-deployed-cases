// Shared types. Times inside the code are milliseconds since 1970 (Ms).
// Strings like '2026-11-20T19:00' are house time and only live at the edges:
// they come in through index.ts and go out in a BookingView.
import type { Cache } from './cache.ts';
import type { Clock } from './clock.ts';
import type { Locks, Outside } from './locks.ts';
import type { Settings } from './settings.ts';
import type { Store } from './store.ts';

export type Ms = number;
export type Cents = number;

export type Hours = { open: string; close: string };

export interface Room {
  id: string;
  name: string;
  people: number;
  centsPerHour: Cents;
}

export interface House {
  id: string;
  name: string;
  /** Sunday first. null means closed all day. */
  hours: readonly (Hours | null)[];
  /** Only set where a house differs from the usual evening surcharge. */
  eveningPercent?: number;
  rooms: readonly Room[];
}

export type Plan = 'regular' | 'resident';

export interface Member {
  id: string;
  name: string;
  plan: Plan;
  /** Last day on which the member price counts, like '2026-12-31'. */
  validUntil: string;
}

export interface Refund {
  cents: Cents;
  /** open: the provider does not have it yet. sent: it took the order. done: money is back. */
  state: 'open' | 'sent' | 'done';
}

/** What the web page gets to see. */
export interface BookingView {
  id: string;
  houseId: string;
  roomId: string;
  start: string;
  end: string;
  status: 'held' | 'paid' | 'expired' | 'canceled';
  priceCents: Cents;
  doorCode: string | null;
  refund: Refund | null;
}

export interface Booking extends Omit<BookingView, 'start' | 'end'> {
  start: Ms;
  end: Ms;
  /** The earliest start this booking ever had. NOTES.md says why we keep it. */
  firstStart: Ms;
  band: string;
  phone: string;
  memberId: string | null;
  paidCents: Cents;
  createdAt: Ms;
  holdUntil: Ms;
  remindedAt: Ms | null;
  /** We asked the gateway to send the text and never heard back. */
  textUnsure?: boolean;
  /** How often the gateway said no, and when it did so last. */
  textRefused?: number;
  textRefusedAt?: Ms;
}

export interface QuoteRequest {
  roomId: string;
  start: string;
  minutes: number;
  memberId?: string;
}

export type BookRequest = QuoteRequest & { band: string; phone: string };

export type Quote = { lines: { label: string; cents: Cents }[]; totalCents: Cents };

export interface CardEvent {
  id: string;
  delivery: string;
  type: 'payment.succeeded' | 'payment.failed' | 'refund.succeeded';
  /** Our booking id. We hand it over when the payment is made. */
  reference: string;
  amountCents: Cents;
  /** When it happened at the provider, not when we heard of it. */
  at: Ms;
}

export interface CardProvider {
  createPayment(order: { reference: string; amountCents: Cents }): Promise<{ payUrl: string }>;
  /** Two calls with the same key move the money only once. */
  refund(order: { reference: string; amountCents: Cents; key: string }): Promise<void>;
}

export type MessageGateway = { send(phone: string, text: string): Promise<void> };

/** A band that somebody should call. */
export interface UnsureText {
  id: string;
  band: string;
  houseId: string;
  roomId: string;
  start: string;
  why: 'no-answer' | 'refused';
}

export interface LedgerEntry {
  id: string;
  kind: 'payment' | 'refund';
  bookingId: string;
  houseId: string;
  cents: Cents;
  at: Ms;
}

/** `door` is 'front' or a room id. */
export type DoorRequest = { houseId: string; door: string; code: string };

export type DoorAnswer =
  | { open: true; bookingId: string }
  | { open: false; reason: 'unknown-code' | 'too-early' | 'too-late' | 'wrong-room' };

export type Level = 'debug' | 'info' | 'warn' | 'error';
export type Fields = Record<string, string | number | boolean | null>;
/** One line of the log. No names, no phone numbers, no door codes in here. */
export type LogLine = Fields & { t: string; level: Level; req: string; op: string };

/** What every part of the code gets handed for one request. */
export interface Ctx {
  store: Store;
  clock: Clock;
  provider: CardProvider;
  messages: MessageGateway;
  settings: Settings;
  locks: Pick<Locks, 'run'>;
  /** Everything that waits for the card provider or the text gateway goes in here. */
  outside: Outside;
  /** Bookings per room and day, for the free slots. */
  days: Cache<Booking[]>;
  log(level: Level, op: string, fields?: Fields): void;
}

export type ErrorCode =
  | ('bad-request' | 'unknown-room' | 'unknown-booking' | 'unknown-member' | 'wrong-house')
  | ('closed' | 'in-past' | 'taken' | 'too-late' | 'wrong-state')
  | ('card-provider' | 'store-busy');

export class BookingError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}
