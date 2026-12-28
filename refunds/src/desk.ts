// The refund desk: takes a request, reserves the units, and moves each payment to an end it can prove.
import { Refused, type PaymentCompany } from './payments.ts';
import { decide, decideNeverCame, SETTINGS, split, type Settings, type Verdict } from './rules.ts';
import type { Store } from './store.ts';
import { euro, type Ask, type Day, type Leg, type Order, type Refund } from './types.ts';

const MINUTE = 60_000;
/** How long "not found" is not believed after a payment was sent. */
export const QUIET = 15 * MINUTE;
/** How long we trust the payment company to remember a key. It promises a day; we use half. */
export const KEY_LIFE = 12 * 60 * MINUTE;
/** A call that has been open this long is treated as one without an answer. */
export const STUCK = 2 * MINUTE;

export interface Person { name: string; maySayYes: boolean }
export interface Line { unit: string; name: string; cents: number; verdict: Verdict; takenBy?: string }
export interface Preview { lines: Line[]; cents: number; card: number; voucher: number; needsYes: boolean }
export interface Outcome { refund: Refund | null; repeated: boolean; preview: Preview }

/** Something the person at the desk can understand and act on. */
export class DeskError extends Error {}

export class Desk {
  private store: Store;
  private pay: Record<Leg['to'], PaymentCompany>;
  private now: () => number;
  private people: Person[];
  private s: Settings;

  constructor(store: Store, pay: Record<Leg['to'], PaymentCompany>, now: () => number, people: Person[], s: Settings = SETTINGS) {
    this.store = store; this.pay = pay; this.now = now; this.people = people; this.s = s;
  }

  private today(): Day { return new Date(this.now()).toISOString().slice(0, 10); }
  private order(id: string): Order {
    const o = this.store.order(id);
    if (!o) throw new DeskError(`There is no order ${id}.`);
    return o;
  }
  private person(name: string): Person {
    const p = this.people.find(x => x.name === name);
    if (!p) throw new DeskError(`${name || 'Nobody'} does not work at this desk.`);
    return p;
  }
  private write(order: string, who: string, text: string) { this.store.write({ at: this.now(), order, who, text }); }

  /** What would be paid, and why, without doing anything. */
  preview(ask: Ask): Preview {
    const o = this.order(ask.order), today = this.today();
    if (ask.reported > today) throw new DeskError('The customer cannot have written tomorrow.');
    const lines: Line[] = [];
    for (const u of o.units) {
      const harm = ask.harms[u.id];
      if (!ask.neverCame && !harm) continue;
      const takenBy = this.store.takenBy(u.id);
      const verdict: Verdict = takenBy
        ? { what: 'no', why: `Already in refund ${takenBy}.` }
        : ask.neverCame ? decideNeverCame(o, today, this.s) : decide(o, u, harm!, ask.reported, today, this.s);
      lines.push({ unit: u.id, name: u.name, cents: u.cents, verdict, ...(takenBy ? { takenBy } : {}) });
    }
    const unknown = Object.keys(ask.harms).find(id => !o.units.some(u => u.id === id));
    if (unknown) throw new DeskError(`${unknown} is not part of order ${o.id}.`);

    const cents = lines.filter(l => l.verdict.what === 'pay').reduce((n, l) => n + l.cents, 0);
    const legs = this.store.legsOf(o.id).filter(l => l.state !== 'dropped');
    const used = (to: Leg['to']) => legs.filter(l => l.to === to).reduce((n, l) => n + l.cents, 0);
    const parts = split(cents, o.card - used('card'), o.voucher - used('voucher'));
    const before = used('card') + used('voucher');
    return { lines, cents, ...parts, needsYes: cents > 0 && before + cents > this.s.yesNeededOver };
  }

  /** Reserves the units and sends the money. Pressing twice returns the first refund. */
  async refund(ask: Ask): Promise<Outcome> {
    this.person(ask.by);
    const body = JSON.stringify([ask.order, ask.neverCame, ask.reported, Object.entries(ask.harms).sort()]);
    const out = this.store.tx((): Outcome => {
      const same = this.store.refundByRequest(ask.request);
      if (same) {
        if (same.body !== body) throw new DeskError('This request was already sent with different contents. Open the order again.');
        return { refund: same, repeated: true, preview: { lines: [], cents: 0, card: 0, voucher: 0, needsYes: false } };
      }
      const p = this.preview(ask);
      if (p.cents === 0) return { refund: null, repeated: false, preview: p };
      const paid = p.lines.filter(l => l.verdict.what === 'pay');
      const id = `${ask.order}-R${this.store.refundsOf(ask.order).length + 1}`;
      const refund: Refund = {
        id, request: ask.request, order: ask.order, cents: p.cents, by: ask.by, at: this.now(),
        status: p.needsYes ? 'waiting' : 'going', decidedBy: null,
        what: ask.neverCame ? 'The parcel never came' : paid.map(l => `${l.name} ${ask.harms[l.unit]}`).join(', '), body,
      };
      const legs = (['card', 'voucher'] as const).filter(to => p[to] > 0).map((to): Leg => ({
        id: `${id}-${to}`, refund: id, order: ask.order, to, cents: p[to],
        state: p.needsYes ? 'held' : 'ready', version: 0,
        firstSent: null, lastSent: null, next: this.now(), doneAt: null, maybe: false, why: '',
      }));
      this.store.addRefund(refund, paid.map(l => l.unit), legs);
      this.write(ask.order, ask.by, `asked for ${euro(p.cents)}: ${refund.what}${p.needsYes ? '. It needs a yes' : ''}`);
      return { refund, repeated: false, preview: p };
    });
    if (out.refund?.status === 'going' && !out.repeated) await this.forwardAll(out.refund.id);
    return out;
  }

  async approve(refund: string, by: string): Promise<void> {
    this.store.tx(() => {
      const r = this.toDecide(refund, by);
      this.store.setRefund({ ...r, status: 'going', decidedBy: by });
      for (const l of this.legsOf(r)) this.store.move(l, { state: 'ready', next: this.now() });
      this.write(r.order, by, `said yes to ${euro(r.cents)}`);
    });
    await this.forwardAll(refund);
  }

  decline(refund: string, by: string): void {
    this.store.tx(() => {
      const r = this.toDecide(refund, by);
      this.store.setRefund({ ...r, status: 'declined', decidedBy: by });
      for (const l of this.legsOf(r)) this.store.move(l, { state: 'dropped' });
      this.store.release(r.id);
      this.write(r.order, by, `said no to ${euro(r.cents)}`);
    });
  }

  private toDecide(refund: string, by: string): Refund {
    const r = this.store.refund(refund);
    if (!r || r.status !== 'waiting') throw new DeskError('This refund is not waiting for a yes.');
    if (!this.person(by).maySayYes) throw new DeskError(`${by} cannot say yes to refunds.`);
    if (r.by === by) throw new DeskError('Somebody else has to say yes to your own request.');
    return r;
  }

  private legsOf(r: Refund) { return this.store.legsOf(r.order).filter(l => l.refund === r.id); }
  private async forwardAll(refund: string) {
    const r = this.store.refund(refund)!;
    for (const l of this.legsOf(r)) await this.forward(l.id);
  }

  /** Moves one payment as far as it can go. The first try, a retry and the minute after a crash all come through here. */
  async forward(id: string): Promise<void> {
    const leg = this.store.leg(id);
    if (!leg || (leg.state !== 'ready' && leg.state !== 'checking')) return;
    const company = this.pay[leg.to];

    let list;
    try { list = await company.list(leg.order); } catch {
      const wait = Math.min(60, 2 ** Math.min(leg.version, 6)) * MINUTE;
      this.store.move(leg, { next: this.now() + wait, why: 'The payment company does not answer.' });
      return;
    }
    if (list.some(p => p.key === leg.id)) return this.done(leg, 'found on the payment company\'s own list');

    const ours = new Set(this.store.legsOf(leg.order).map(l => l.id)), known = new Set(this.store.known(leg.order));
    const strange = list.find(p => !(p.key && ours.has(p.key)) && !known.has(p.id));
    if (strange) return this.toPerson(leg, `Somebody already refunded ${euro(strange.cents)} on this order outside the desk (${strange.id}).`);

    const t = this.now();
    if (leg.lastSent !== null && t - leg.lastSent < QUIET) {
      this.store.move(leg, { next: Math.min(t + MINUTE, leg.lastSent + QUIET), why: 'Not on the payment company\'s list yet.' });
      return;
    }
    if (leg.firstSent !== null && t - leg.firstSent > KEY_LIFE) {
      return this.toPerson(leg, 'No proof after 12 hours. Ask the payment company before paying again.');
    }

    const sent = this.store.move(leg, { state: 'sending', firstSent: leg.firstSent ?? t, lastSent: t, why: '' });
    if (!sent) return; // somebody else moved it since we read it
    try {
      await company.refund({ key: leg.id, order: leg.order, cents: leg.cents });
      this.done(sent, 'confirmed by the payment company');
    } catch (e) {
      if (e instanceof Refused) return this.toPerson({ ...sent, maybe: false }, `The payment company said no: ${e.message}.`);
      this.store.move(sent, { state: 'checking', maybe: true, next: this.now() + MINUTE, why: 'The answer got lost.' });
      this.write(leg.order, 'desk', `no answer for ${euro(leg.cents)} to the ${leg.to}, checking`);
    }
  }

  private done(leg: Leg, how: string) {
    if (this.store.move(leg, { state: 'paid', doneAt: this.now(), maybe: false, why: '' })) {
      this.write(leg.order, 'desk', `${euro(leg.cents)} to the ${leg.to}, ${how}`);
    }
  }
  private toPerson(leg: Leg, why: string) {
    if (this.store.move(leg, { state: 'person', maybe: leg.maybe, why })) this.write(leg.order, 'desk', `needs a person: ${why}`);
  }

  /** Runs every minute. Picks up everything that is due, and calls that never came back. */
  async sweep(): Promise<void> {
    this.recover(STUCK);
    for (const l of this.store.legsIn('ready', 'checking')) if (l.next <= this.now()) await this.forward(l.id);
  }

  /** After a crash we do not know what a "sending" payment did, so it becomes "checking". */
  recover(olderThan = 0): void {
    for (const l of this.store.legsIn('sending')) {
      if (this.now() - l.lastSent! >= olderThan) {
        this.store.move(l, { state: 'checking', maybe: true, next: this.now(), why: 'The program stopped before the answer came.' });
      }
    }
  }

  /** A person has looked. Either it was paid another way, or the desk should try again. */
  async settle(id: string, by: string, how: 'paid-outside' | 'again'): Promise<void> {
    const leg = this.store.leg(id);
    if (!leg || leg.state !== 'person') throw new DeskError('This payment is not waiting for a person.');
    if (!this.person(by).maySayYes) throw new DeskError(`${by} cannot settle this.`);
    if (how === 'paid-outside') {
      this.store.move(leg, { state: 'paid', doneAt: this.now(), maybe: false, why: `Paid outside the desk, says ${by}.` });
      this.write(leg.order, by, `marked ${euro(leg.cents)} to the ${leg.to} as paid outside the desk`);
      return;
    }
    const list = await this.pay[leg.to].list(leg.order).catch(() => { throw new DeskError('The payment company does not answer. Try again later.'); });
    for (const p of list) if (p.key !== leg.id) this.store.addKnown(leg.order, p.id);
    this.store.move(leg, { state: 'ready', firstSent: null, lastSent: null, next: this.now(), why: '' });
    this.write(leg.order, by, `looked at it and told the desk to pay ${euro(leg.cents)} to the ${leg.to}`);
    await this.forward(id);
  }
}
