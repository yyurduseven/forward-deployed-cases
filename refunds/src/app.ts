// Everything the screen may ask for. The browser demo calls it directly, the server exposes the same methods.
import { answer, type Answer } from './answer.ts';
import { DeskError } from './ask.ts';
import { Desk, type Difference, type Outcome, type Person, type Preview, type Settlement } from './desk.ts';
import { Refused, StandIn, type Mode, type Payment } from './payments.ts';
import { parcel, type Parcel } from './rules.ts';
import type { Store } from './store.ts';
import type { Ask, Entry, Leg, Order, Refund } from './types.ts';

export interface OrderView { order: Order; parcel: Parcel; taken: Record<string, string>; refunds: Refund[]; legs: Leg[]; answer: Answer; outside: Payment[] | null; journal: Entry[] }
export interface Money { paidOut: number; open: { order: string; customer: string; cents: number; state: Leg['state']; why: string }[] }
export interface Company { mode: Mode; list: Payment[]; sent: number; now: number }

export class App {
  readonly desk: Desk;
  readonly card: StandIn;
  readonly voucher: StandIn;
  private store: Store;
  private people_: Person[];
  private skipped = 0;
  private clock: () => number;

  constructor(store: Store, people: Person[], clock: () => number = Date.now, limit?: number) {
    this.store = store; this.people_ = people; this.clock = clock;
    const now = () => this.now();
    this.card = new StandIn(now, id => store.order(id)?.card ?? 0, 'card');
    this.voucher = new StandIn(now, id => store.order(id)?.voucher ?? 0, 'voucher');
    this.desk = new Desk(store, { card: this.card, voucher: this.voucher }, now, people, limit ? { limit } : {});
  }
  private now() { return this.clock() + this.skipped; }

  async people(): Promise<Person[]> { return this.people_; }
  async find(q: string): Promise<Order[]> { return this.store.find(String(q), 20); }
  async view(id: string): Promise<OrderView> {
    const order = this.store.order(id);
    if (!order) throw new DeskError(`There is no order ${id}.`);
    const outside = await this.desk.outside(id); // first, so that everything below is read in one go
    const refunds = this.store.refundsOf(id), legs = this.store.legsOf(id), taken: Record<string, string> = {};
    for (const u of order.units) { const r = this.store.takenBy(u.id); if (r) taken[u.id] = r; }
    const today = new Date(this.now()).toISOString().slice(0, 10);
    return { order, parcel: parcel(order, today), taken, refunds, legs, answer: answer(refunds, legs, outside), outside, journal: this.store.journal(id) };
  }
  async preview(ask: Ask): Promise<Preview> { return this.desk.preview(ask); }
  async refund(ask: Ask): Promise<Outcome> { return this.desk.refund(ask); }
  async approve(refund: string, by: string) { await this.desk.approve(refund, by); }
  async decline(refund: string, by: string) { this.desk.decline(refund, by); }
  async settle(leg: string, by: string, how: Settlement) { await this.desk.settle(leg, by, how); }
  async sweep() { await this.desk.sweep(); }
  async compare(): Promise<Difference[]> { return this.desk.compare(); }
  async money(): Promise<Money> {
    const week = this.now() - 7 * 86400_000;
    const paidOut = this.store.legsIn('paid').filter(l => l.proof !== 'word' && l.doneAt! >= week).reduce((n, l) => n + l.cents, 0);
    const open = this.store.legsIn('held', 'ready', 'sending', 'checking', 'person').map(l => ({
      order: l.order, customer: this.store.order(l.order)!.customer, cents: l.cents, state: l.state, why: l.why,
    }));
    return { paidOut, open };
  }

  // ---- the stand-in's own switches: these exist only because no real payment company is connected
  async company(order: string): Promise<Company> {
    const list = this.card.truth.filter(p => p.order === order).map(({ visible: _, ...p }) => p);
    return { mode: this.card.mode, list, sent: list.reduce((n, p) => n + p.cents, 0), now: this.now() };
  }
  async setMode(mode: Mode) { this.card.mode = mode; }
  /** Lets time pass, one minute at a time, as the real program would live through it. */
  async skip(minutes: number) {
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 7 * 24 * 60) throw new DeskError('Between one minute and a week, please.');
    for (let i = 0; i < minutes; i++) { this.skipped += 60_000; await this.desk.sweep(); }
  }
  /** Somebody uses the payment company's own page, past the desk. */
  async outside(order: string, cents: number) {
    await this.card.refund({ key: null, order, cents }).catch((e: Error) => { if (e instanceof Refused) throw new DeskError(`The payment company said no: ${e.message}.`); });
  }
}

export type Api = Pick<App, 'people' | 'find' | 'view' | 'preview' | 'refund' | 'approve' | 'decline' | 'settle' | 'sweep' | 'compare' | 'money' | 'company' | 'setMode' | 'skip' | 'outside'>;
export const METHODS = ['people', 'find', 'view', 'preview', 'refund', 'approve', 'decline', 'settle', 'sweep', 'compare', 'money', 'company', 'setMode', 'skip', 'outside'] as const satisfies readonly (keyof Api)[];
