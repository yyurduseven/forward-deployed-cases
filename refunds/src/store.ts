// What the desk needs from storage, and a version that lives in memory (tests, and the demo in the browser).
import type { Entry, Leg, LegState, Link, Order, Refund } from './types.ts';

/** Thrown when a unit already belongs to a refund. */
export class Taken extends Error {}

export interface Store {
  /** All or nothing. */
  tx<T>(work: () => T): T;
  addOrder(o: Order): void;
  orders(): Order[];
  /** By number, name or email. */
  find(q: string, limit: number): Order[];
  order(id: string): Order | undefined;
  /** Refuses a request number or a unit that is already in use. */
  addRefund(r: Refund, units: string[], legs: Leg[]): void;
  refund(id: string): Refund | undefined;
  refundByRequest(request: string): Refund | undefined;
  refundsOf(order: string): Refund[];
  setRefund(r: Refund): void;
  /** Gives the units back, for a refund that was declined. */
  release(refund: string): void;
  takenBy(unit: string): string | undefined;
  unitsOf(refund: string): string[];
  leg(id: string): Leg | undefined;
  legsOf(order: string): Leg[];
  legsIn(...states: LegState[]): Leg[];
  /** Saves the leg only if nobody changed it since it was read. */
  move(before: Leg, change: Partial<Leg>): Leg | null;
  /** Refunds made outside the desk that a person has explained. Each can be used once. */
  links(order: string): Link[];
  addLink(l: Link): void;
  write(e: Entry): void;
  journal(order: string): Entry[];
}

interface Tables {
  orders: Map<string, Order>; refunds: Map<string, Refund>; taken: Map<string, string>;
  legs: Map<string, Leg>; links: Map<string, Link>; journal: Entry[];
}

export class MemoryStore implements Store {
  private t: Tables = { orders: new Map(), refunds: new Map(), taken: new Map(), legs: new Map(), links: new Map(), journal: [] };

  tx<T>(work: () => T): T {
    const before = structuredClone(this.t);
    try { return work(); } catch (e) { this.t = before; throw e; }
  }
  addOrder(o: Order) { this.t.orders.set(o.id, structuredClone(o)); }
  orders() { return structuredClone([...this.t.orders.values()]); }
  find(q: string, limit: number) {
    const s = q.trim().toLowerCase();
    return structuredClone([...this.t.orders.values()].filter(o => [o.id, o.customer, o.email].some(x => x.toLowerCase().includes(s))).slice(0, limit));
  }
  order(id: string) { return structuredClone(this.t.orders.get(id)); }
  addRefund(r: Refund, units: string[], legs: Leg[]) {
    if (this.refundByRequest(r.request)) throw new Taken(`request ${r.request} is already used`);
    for (const u of units) {
      if (this.t.taken.has(u)) throw new Taken(`${u} already has a refund`);
      this.t.taken.set(u, r.id);
    }
    this.t.refunds.set(r.id, { ...r });
    for (const l of legs) this.t.legs.set(l.id, { ...l });
  }
  refund(id: string) { return structuredClone(this.t.refunds.get(id)); }
  refundByRequest(q: string) { return structuredClone([...this.t.refunds.values()].find(r => r.request === q)); }
  refundsOf(order: string) { return structuredClone([...this.t.refunds.values()].filter(r => r.order === order)); }
  setRefund(r: Refund) { this.t.refunds.set(r.id, { ...r }); }
  release(refund: string) { for (const [u, r] of this.t.taken) if (r === refund) this.t.taken.delete(u); }
  takenBy(unit: string) { return this.t.taken.get(unit); }
  unitsOf(refund: string) { return [...this.t.taken].filter(([, r]) => r === refund).map(([u]) => u); }
  leg(id: string) { return structuredClone(this.t.legs.get(id)); }
  legsOf(order: string) { return structuredClone([...this.t.legs.values()].filter(l => l.order === order)); }
  legsIn(...states: LegState[]) { return structuredClone([...this.t.legs.values()].filter(l => states.includes(l.state))); }
  move(before: Leg, change: Partial<Leg>) {
    if (this.t.legs.get(before.id)?.version !== before.version) return null;
    const after = { ...before, ...change, version: before.version + 1 };
    this.t.legs.set(before.id, after);
    return { ...after };
  }
  links(order: string) { return structuredClone([...this.t.links.values()].filter(l => l.order === order)); }
  addLink(l: Link) {
    if (this.t.links.has(l.payment)) throw new Taken(`${l.payment} is already explained`);
    this.t.links.set(l.payment, { ...l });
  }
  write(e: Entry) { this.t.journal.push({ ...e }); }
  journal(order: string) { return structuredClone(this.t.journal.filter(e => e.order === order)); }
}
