// The refund desk: takes a request, reserves the units, and moves each payment to an end it can prove.
import { DeskError, readAsk } from './ask.ts';
import { Refused, type Payment, type PaymentCompany } from './payments.ts';
import { decide, decideNeverCame, SETTINGS, split, type Settings, type Verdict } from './rules.ts';
import type { Store } from './store.ts';
import { euro, type Ask, type Day, type Leg, type Order, type Refund } from './types.ts';

const MINUTE = 60_000;
/** How long "not found" is not believed after a payment was sent. A guess, until a real company's list has been watched for a week. */
export const QUIET = 15 * MINUTE;
/** How long we trust the payment company to remember a key. The stand-in keeps it for a day; we use half. A guess too. */
export const KEY_LIFE = 12 * 60 * MINUTE;
/** A payment that has been "sending" this long belongs to a program that stopped. */
export const STUCK = 2 * MINUTE;

export interface Person { name: string; maySayYes: boolean }
export interface Line { unit: string; name: string; cents: number; verdict: Verdict; takenBy?: string }
export interface Preview { lines: Line[]; cents: number; card: number; voucher: number; needsYes: boolean }
export interface Outcome { refund: Refund | null; repeated: boolean; preview: Preview }
/** What a person can say about a payment that is stuck. */
export type Settlement = 'again' | 'another-way' | { payment: string };
export interface Difference { order: string; text: string }

/** Real time, unlike every other clock here: how long we hold the line before we call it "no answer". */
function limited<T>(work: Promise<T>, ms: number): Promise<T> {
  return new Promise((ok, no) => {
    const t = setTimeout(() => no(new Error('no answer in time')), ms) as unknown as { unref?: () => void } & number;
    t.unref?.();
    work.then(v => { clearTimeout(t); ok(v); }, (e: unknown) => { clearTimeout(t); no(e as Error); });
  });
}

export class Desk {
  private store: Store;
  private pay: Record<Leg['to'], PaymentCompany>;
  private now: () => number;
  private people: Person[];
  private s: Settings;
  private limit: number;
  private sweeping = false;

  constructor(store: Store, pay: Record<Leg['to'], PaymentCompany>, now: () => number, people: Person[], options: { settings?: Settings; limit?: number } = {}) {
    this.store = store; this.pay = pay; this.now = now; this.people = people;
    this.s = options.settings ?? SETTINGS; this.limit = options.limit ?? 20_000;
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
  private list(to: Leg['to'], order: string) { return limited(this.pay[to].list(order), this.limit); }

  /** What would be paid, and why, without doing anything. */
  preview(raw: Ask): Preview {
    const ask = readAsk(raw), o = this.order(ask.order), today = this.today();
    if (ask.reported > today) throw new DeskError('The customer cannot have written tomorrow.');
    const unknown = Object.keys(ask.harms).find(id => !o.units.some(u => u.id === id));
    if (unknown) throw new DeskError(`${unknown} is not part of order ${o.id}.`);

    const lines: Line[] = [];
    for (const u of o.units) {
      const harm = ask.harms[u.id];
      if (!ask.neverCame && !harm) continue;
      const takenBy = this.store.takenBy(u.id);
      let verdict: Verdict = takenBy
        ? { what: 'no', why: `Already in refund ${takenBy}.` }
        : ask.neverCame ? decideNeverCame(o, today, this.s) : decide(o, u, harm!, ask.reported, today, this.s);
      if (verdict.what === 'pay' && !ask.neverCame && !ask.second) {
        // Two messages about one dead fern can name two different rows. Only a person can tell.
        const paid = o.units.map(t => (t.id !== u.id && t.name === u.name ? this.store.takenBy(t.id) : undefined)).find(Boolean);
        if (paid) verdict = { what: 'ask', why: `One ${u.name} of this order is already in refund ${paid}. Is this a second one?` };
      }
      lines.push({ unit: u.id, name: u.name, cents: u.cents, verdict, ...(takenBy ? { takenBy } : {}) });
    }

    const cents = lines.filter(l => l.verdict.what === 'pay').reduce((n, l) => n + l.cents, 0);
    const legs = this.store.legsOf(o.id).filter(l => l.state !== 'dropped');
    const used = (to: Leg['to']) => legs.filter(l => l.to === to).reduce((n, l) => n + l.cents, 0);
    const parts = split(cents, o.card - used('card'), o.voucher - used('voucher'));
    const before = used('card') + used('voucher');
    return { lines, cents, ...parts, needsYes: cents > 0 && before + cents > this.s.yesNeededOver };
  }

  /** Reserves the units and sends the money. Pressing twice returns the first refund. */
  async refund(raw: Ask): Promise<Outcome> {
    const ask = readAsk(raw);
    this.person(ask.by);
    const body = JSON.stringify([ask.order, ask.neverCame, ask.reported, ask.second, Object.entries(ask.harms).sort()]);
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
        id: `${id}-${to}`, refund: id, order: ask.order, to, cents: p[to], key: `${id}-${to}-${crypto.randomUUID()}`,
        state: p.needsYes ? 'held' : 'ready', version: 0,
        firstSent: null, lastSent: null, next: this.now(), doneAt: null, maybe: false, proof: null, why: '',
      }));
      this.store.addRefund(refund, paid.map(l => l.unit), legs);
      this.write(ask.order, ask.by, `asked for ${euro(p.cents)}: ${refund.what}${ask.second ? ', and confirmed that it is a second one' : ''}${p.needsYes ? '. It needs a yes' : ''}`);
      return { refund, repeated: false, preview: p };
    });
    if (out.refund?.status === 'going' && !out.repeated) await this.forwardAll(out.refund.id);
    return out;
  }

  async approve(refund: string, by: string): Promise<void> {
    this.store.tx(() => {
      const r = this.toDecide(refund, by);
      this.store.setRefund({ ...r, status: 'going', decidedBy: by });
      for (const l of this.legsOf(r)) this.change(l, { state: 'ready', next: this.now() });
      this.write(r.order, by, `said yes to ${euro(r.cents)}`);
    });
    await this.forwardAll(refund);
  }

  decline(refund: string, by: string): void {
    this.store.tx(() => {
      const r = this.toDecide(refund, by);
      this.store.setRefund({ ...r, status: 'declined', decidedBy: by });
      for (const l of this.legsOf(r)) this.change(l, { state: 'dropped' });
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
    await Promise.all(this.legsOf(r).map(l => this.forward(l.id)));
  }

  /** For a person: a change that did not go through is an error they have to see. */
  private change(leg: Leg, to: Partial<Leg>): Leg {
    const l = this.store.move(leg, to);
    if (!l) throw new DeskError('Somebody else just changed this payment. Look at it again.');
    return l;
  }

  /** Payments on this list that the desk did not make and nobody has explained. */
  private strange(order: string, list: Payment[]): Payment[] {
    const ours = new Set(this.store.legsOf(order).map(l => l.key)), explained = new Set(this.store.links(order).map(l => l.payment));
    return list.filter(p => !(p.key && ours.has(p.key)) && !explained.has(p.id));
  }

  /** Refunds somebody made past the desk. `null` when the payment company does not answer: then we do not know. */
  async outside(order: string): Promise<Payment[] | null> {
    try {
      const lists = await Promise.all((['card', 'voucher'] as const).map(to => this.list(to, order)));
      return this.strange(order, lists.flat());
    } catch { return null; }
  }

  /** Holds every order against the payment company's list, also the ones we think are finished. Runs once a day. */
  async compare(): Promise<Difference[]> {
    const out: Difference[] = [];
    for (const o of this.store.orders()) {
      const lists = await Promise.all((['card', 'voucher'] as const).map(to => this.list(to, o.id))).catch(() => null);
      if (!lists) { out.push({ order: o.id, text: 'The payment company does not answer, so this order was not compared.' }); continue; }
      const all = lists.flat();
      for (const p of this.strange(o.id, all)) out.push({ order: o.id, text: `${euro(p.cents)} was refunded outside the desk (${p.id}), and nobody has said what it was for.` });
      for (const l of this.store.legsOf(o.id)) {
        if (l.proof === 'ours' && all.find(p => p.key === l.key)?.cents !== l.cents) out.push({ order: o.id, text: `The desk says ${euro(l.cents)} went to the ${l.to}, the payment company does not.` });
      }
    }
    return out;
  }

  /** Moves one payment as far as it can go. The first try, a retry and the minute after a crash all come through here. */
  async forward(id: string): Promise<void> {
    const leg = this.store.leg(id);
    if (!leg || (leg.state !== 'ready' && leg.state !== 'checking')) return;

    let list;
    try { list = await this.list(leg.to, leg.order); } catch {
      const wait = Math.min(60, 2 ** Math.min(leg.version, 6)) * MINUTE;
      this.store.move(leg, { next: this.now() + wait, why: 'The payment company does not answer.' });
      return;
    }
    if (this.foundOurs(leg, list)) return;
    const strange = this.strange(leg.order, list)[0];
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
      await limited(this.pay[leg.to].refund({ key: leg.key, order: leg.order, cents: leg.cents }), this.limit);
      this.done(sent, 'confirmed by the payment company');
    } catch (e) {
      if (e instanceof Refused) return this.toPerson({ ...sent, maybe: false }, `The payment company said no: ${e.message}.`);
      this.store.move(sent, { state: 'checking', maybe: true, next: this.now() + MINUTE, why: 'The answer got lost.' });
      this.write(leg.order, 'desk', `no answer for ${euro(leg.cents)} to the ${leg.to}, checking`);
    }
  }

  /** Our key on their list is proof, but only together with the right amount. */
  private foundOurs(leg: Leg, list: Payment[]): boolean {
    const own = list.find(p => p.key === leg.key);
    if (!own) return false;
    if (own.cents === leg.cents) this.done(leg, 'found on the payment company\'s own list');
    else this.toPerson(leg, `The payment company lists ${euro(own.cents)} for it, not ${euro(leg.cents)}.`);
    return true;
  }
  private done(leg: Leg, how: string) {
    if (this.store.move(leg, { state: 'paid', doneAt: this.now(), maybe: false, proof: 'ours', why: '' })) {
      this.write(leg.order, 'desk', `${euro(leg.cents)} to the ${leg.to}, ${how}`);
    }
  }
  private toPerson(leg: Leg, why: string) {
    if (this.store.move(leg, { state: 'person', maybe: leg.maybe, why })) this.write(leg.order, 'desk', `needs a person: ${why}`);
  }

  /** Runs every minute. One payment that hangs must not hold up the others, so they go side by side. */
  async sweep(): Promise<void> {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      this.recover(STUCK);
      await Promise.all(this.store.legsIn('ready', 'checking').filter(l => l.next <= this.now()).map(l => this.forward(l.id)));
    } finally { this.sweeping = false; }
  }

  /** After a crash we do not know what a "sending" payment did, so it becomes "checking". */
  recover(olderThan = 0): void {
    for (const l of this.store.legsIn('sending')) {
      if (this.now() - l.lastSent! >= olderThan) {
        this.store.move(l, { state: 'checking', maybe: true, next: this.now(), why: 'The program stopped before the answer came.' });
      }
    }
  }

  /**
   * A person has looked at a stuck payment and says one of three things:
   * "again"        what was paid outside was for something else, send ours
   * { payment }    this outside payment was for it; it must be on the list, have the same amount, and be used once
   * "another-way"  it was paid in a way the payment company cannot see; the desk repeats their word, not more
   */
  async settle(id: string, by: string, how: Settlement): Promise<void> {
    const leg = this.store.leg(id);
    if (!leg || leg.state !== 'person') throw new DeskError('This payment is not waiting for a person.');
    if (!this.person(by).maySayYes) throw new DeskError(`${by} cannot settle this.`);
    const list = await this.list(leg.to, leg.order).catch(() => { throw new DeskError('The payment company does not answer. Try again later.'); });
    if (list.some(p => p.key === leg.key && p.cents === leg.cents)) {
      this.done(leg, 'found on the payment company\'s own list');
      throw new DeskError('Our own payment did go out, it is on the payment company\'s list. It is marked as paid now.');
    }
    const strange = this.strange(leg.order, list);

    if (how === 'again') {
      this.store.tx(() => {
        for (const p of strange) this.store.addLink({ payment: p.id, order: leg.order, leg: null, by });
        this.change(leg, { state: 'ready', firstSent: null, lastSent: null, next: this.now(), why: '' });
        this.write(leg.order, by, `looked at it and told the desk to pay ${euro(leg.cents)} to the ${leg.to}`);
      });
      return this.forward(id);
    }
    if (how === 'another-way') {
      if (strange.length) throw new DeskError('There is a refund from outside the desk on this order. Say first what it was for.');
      this.store.tx(() => {
        this.change(leg, { state: 'paid', doneAt: this.now(), maybe: false, proof: 'word', why: by });
        this.write(leg.order, by, `says ${euro(leg.cents)} was paid another way`);
      });
      return;
    }
    const p = strange.find(x => x.id === how.payment);
    if (!p) throw new DeskError('That payment is not on the list, or it was already used for something else.');
    if (p.cents !== leg.cents) throw new DeskError(`That payment was ${euro(p.cents)}, this one is ${euro(leg.cents)}. They do not match.`);
    this.store.tx(() => {
      this.store.addLink({ payment: p.id, order: leg.order, leg: leg.id, by });
      this.change(leg, { state: 'paid', doneAt: p.at, maybe: false, proof: 'outside', why: '' });
      this.write(leg.order, by, `said that ${p.id} was the refund for this, so the desk sends nothing`);
    });
  }
}
