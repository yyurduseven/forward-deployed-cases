// The payment company, seen from our side, and a stand-in for it that can be told to fail.
import { euro } from './types.ts';

export interface Payment { id: string; key: string | null; order: string; cents: number; at: number }

export interface PaymentCompany {
  /** Resolves only when the money has left. */
  refund(p: { key: string; order: string; cents: number }): Promise<void>;
  /** Everything it has refunded on this order, whoever asked for it. */
  list(order: string): Promise<Payment[]>;
}

/** A clear no. The money has not left and will not leave. Anything else that goes wrong proves nothing. */
export class Refused extends Error {}

/**
 * up      works
 * down    does not answer, and does nothing
 * lost    takes the money, then the answer gets lost
 * slow    the same, and its list shows the refund only ten minutes later
 * refuse  says no
 */
export type Mode = 'up' | 'down' | 'lost' | 'slow' | 'refuse';

const KEY_MEMORY = 24 * 3600_000;
const SLOW = 10 * 60_000;

export class StandIn implements PaymentCompany {
  mode: Mode = 'up';
  /** What really happened to the money. The desk never reads this, only the tests and the screen do. */
  readonly truth: (Payment & { visible: number })[] = [];
  private now: () => number;
  private paidIn: (order: string) => number;
  private prefix: string;

  constructor(now: () => number, paidIn: (order: string) => number, prefix = 'pay') {
    this.now = now; this.paidIn = paidIn; this.prefix = prefix;
  }

  async refund(p: { key: string | null; order: string; cents: number }): Promise<void> {
    await null;
    if (this.mode === 'down') throw new Error('no answer');
    const t = this.now();
    const same = p.key && this.truth.find(x => x.key === p.key && t - x.at < KEY_MEMORY);
    if (same) return;
    if (this.mode === 'refuse') throw new Refused('the card is closed');
    const before = this.truth.filter(x => x.order === p.order).reduce((n, x) => n + x.cents, 0);
    if (before + p.cents > this.paidIn(p.order)) throw new Refused(`only ${euro(this.paidIn(p.order) - before)} is left on this order`);
    this.truth.push({
      id: `${this.prefix}-${this.truth.length + 1}`, key: p.key, order: p.order, cents: p.cents, at: t,
      visible: this.mode === 'slow' ? t + SLOW : t,
    });
    if (this.mode !== 'up') throw new Error('no answer');
  }

  async list(order: string): Promise<Payment[]> {
    await null;
    if (this.mode === 'down') throw new Error('no answer');
    const t = this.now();
    return this.truth.filter(x => x.order === order && x.visible <= t).map(({ visible: _, ...x }) => x);
  }
}
