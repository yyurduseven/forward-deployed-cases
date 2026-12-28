import type { Booking, LedgerEntry, Member, Ms } from './types.ts';

/** Everything that is kept. All of it is async because the real one is far away. */
export interface Store {
  getBooking(id: string): Promise<Booking | null>;
  putBooking(booking: Booking): Promise<void>;
  /** Bookings of any status that touch the time between from and to. */
  bookingsInRoom(roomId: string, from: Ms, to: Ms): Promise<Booking[]>;
  bookingsWith(status: Booking['status']): Promise<Booking[]>;
  bookingsByCode(houseId: string, code: string): Promise<Booking[]>;

  getMember(id: string): Promise<Member | null>;
  putMember(member: Member): Promise<void>;

  addToLedger(entry: LedgerEntry): Promise<void>;
  ledgerBetween(from: Ms, to: Ms): Promise<LedgerEntry[]>;

  wasSeen(key: string): Promise<boolean>;
  markSeen(key: string): Promise<void>;
}

export interface StoreData {
  bookings: Record<string, Booking>;
  members: Record<string, Member>;
  ledger: LedgerEntry[];
  seen: Record<string, true>;
}

export function emptyData(): StoreData {
  return { bookings: {}, members: {}, ledger: [], seen: {} };
}

/** 'b-3f9c02d1' and the like. */
export function newId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(4));
  return `${prefix}-${Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
}

/** Hands out copies, so nobody can change a booking without putting it back. */
export class MemoryStore implements Store {
  protected data: StoreData;

  constructor(data: StoreData = emptyData()) {
    this.data = data;
  }

  /** Called after every change. The file store saves here. */
  protected async changed(): Promise<void> {}

  async getBooking(id: string): Promise<Booking | null> {
    const booking = this.data.bookings[id];
    return booking ? structuredClone(booking) : null;
  }

  async putBooking(booking: Booking): Promise<void> {
    this.data.bookings[booking.id] = structuredClone(booking);
    await this.changed();
  }

  async bookingsInRoom(roomId: string, from: Ms, to: Ms): Promise<Booking[]> {
    return this.#bookings((b) => b.roomId === roomId && b.start < to && b.end > from);
  }

  async bookingsWith(status: Booking['status']): Promise<Booking[]> {
    return this.#bookings((b) => b.status === status);
  }

  async bookingsByCode(houseId: string, code: string): Promise<Booking[]> {
    return this.#bookings((b) => b.houseId === houseId && b.doorCode === code);
  }

  async getMember(id: string): Promise<Member | null> {
    const member = this.data.members[id];
    return member ? structuredClone(member) : null;
  }

  async putMember(member: Member): Promise<void> {
    this.data.members[member.id] = structuredClone(member);
    await this.changed();
  }

  async addToLedger(entry: LedgerEntry): Promise<void> {
    this.data.ledger.push(structuredClone(entry));
    await this.changed();
  }

  async ledgerBetween(from: Ms, to: Ms): Promise<LedgerEntry[]> {
    return structuredClone(this.data.ledger.filter((e) => e.at >= from && e.at < to));
  }

  async wasSeen(key: string): Promise<boolean> {
    return this.data.seen[key] === true;
  }

  async markSeen(key: string): Promise<void> {
    this.data.seen[key] = true;
    await this.changed();
  }

  #bookings(wanted: (booking: Booking) => boolean): Booking[] {
    return Object.values(this.data.bookings)
      .filter(wanted)
      .sort((a, b) => a.start - b.start)
      .map((booking) => structuredClone(booking));
  }
}
