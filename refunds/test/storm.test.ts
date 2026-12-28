// Random weeks at the desk: people press, companies fail, programs crash, days pass. After every step the promises must hold.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { App } from '../src/app.ts';
import { DeskError } from '../src/ask.ts';
import { madeUpOrders, PEOPLE } from '../src/orders.ts';
import type { Mode, StandIn } from '../src/payments.ts';
import { MemoryStore, type Store } from '../src/store.ts';
import { SqliteStore } from '../src/sqlite.ts';
import type { Ask, Harm } from '../src/types.ts';

/** Small seeded generator, so a failure can be replayed. */
function dice(seed: number) {
  let s = seed >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
  return { chance: (p: number) => next() < p, pick: <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!, upTo: (n: number) => Math.floor(next() * (n + 1)) };
}

async function storm(store: Store, seed: number): Promise<string[]> {
  const d = dice(seed), log: string[] = [];
  let t = Date.parse('2026-03-06T09:00:00Z');
  const orders = madeUpOrders('2026-03-06');
  for (const o of orders) store.addOrder(o);
  const app = new App(store, PEOPLE, () => t);
  const asks: Ask[] = [];
  const say = async (what: string, work: () => Promise<unknown>) => {
    log.push(what);
    try { await work(); } catch (e) { if (!(e instanceof DeskError)) throw e; log.push('  ' + e.message); }
    check();
  };
  const hang = (c: StandIn) => { const real = c.refund; c.refund = p => { void real.call(c, p).catch(() => {}); return new Promise<void>(() => {}); }; return () => { c.refund = real; }; };

  const check = () => {
    for (const [to, company] of [['card', app.card], ['voucher', app.voucher]] as const) {
      const keys = company.truth.filter(p => p.key).map(p => p.key!);
      assert.equal(new Set(keys).size, keys.length, 'no payment is made twice');
      for (const o of orders) for (const l of store.legsOf(o.id).filter(x => x.to === to)) {
        const real = company.truth.find(p => p.key === l.id);
        if (l.state === 'paid' && !l.why) assert.equal(real?.cents, l.cents, `${l.id} says paid, so it is paid`);
        if (l.state === 'held' || l.state === 'dropped') assert.equal(real, undefined, `${l.id} was never allowed out`);
        if ((l.state === 'ready' || l.state === 'person') && !l.maybe) assert.equal(real, undefined, `${l.id} says nothing has left, so nothing has`);
      }
    }
  };

  for (let i = 0; i < 40; i++) {
    const o = d.pick(orders);
    const act = d.upTo(9);
    if (act <= 3) {
      const ask: Ask = asks.length && d.chance(.35) ? d.pick(asks) : {
        request: `s${i}`, order: o.id, by: d.pick(PEOPLE).name, reported: '2026-03-06', neverCame: d.chance(.3),
        harms: Object.fromEntries(o.units.filter(() => d.chance(.5)).map(u => [u.id, d.pick<Harm>(['died', 'broken', 'sad'])])),
      };
      asks.push(ask);
      await say(`refund ${ask.request} on ${ask.order}`, () => app.refund(ask));
    } else if (act === 4) {
      const mode = d.pick<Mode>(['up', 'up', 'down', 'lost', 'slow', 'refuse']);
      await say(`company: ${mode}`, async () => { app.card.mode = mode; if (d.chance(.3)) app.voucher.mode = mode; });
    } else if (act === 5) {
      const waiting = orders.flatMap(x => store.refundsOf(x.id)).filter(r => r.status === 'waiting');
      if (waiting.length) { const r = d.pick(waiting), yes = d.chance(.6), by = d.pick(PEOPLE).name; await say(`${by} says ${yes ? 'yes' : 'no'} to ${r.id}`, async () => (yes ? app.approve(r.id, by) : app.decline(r.id, by))); }
    } else if (act === 6) {
      const stuck = store.legsIn('person');
      if (stuck.length) { const l = d.pick(stuck), how = d.pick(['again', 'again', 'paid-outside'] as const); await say(`settle ${l.id}: ${how}`, () => app.settle(l.id, PEOPLE[3]!.name, how)); }
    } else if (act === 7) {
      await say(`outside refund on ${o.id}`, () => app.outside(o.id, 500));
    } else if (act === 8) {
      const undo = hang(app.card);
      const ask: Ask = { request: `c${i}`, order: o.id, by: 'Lea', reported: '2026-03-06', neverCame: true, harms: {} };
      await say(`crash during ${ask.request} on ${o.id}`, async () => { await Promise.race([app.refund(ask), new Promise(r => setTimeout(r, 1))]); undo(); app.desk.recover(); });
      undo();
    } else {
      const m = d.pick([1, 5, 16, 90, 800]);
      await say(`${m} minutes pass`, () => app.skip(m));
    }
  }
  app.card.mode = app.voucher.mode = 'up';
  await say('two calm days', () => app.skip(2 * 24 * 60));
  assert.deepEqual(store.legsIn('ready', 'sending', 'checking').map(l => l.id), [], 'after calm days nothing is left hanging');
  return log;
}

for (const [name, make, runs] of [['memory', () => new MemoryStore(), 300], ['sqlite', () => new SqliteStore(':memory:'), 40]] as [string, () => Store, number][]) {
  test(`${runs} random weeks on ${name}`, async () => {
    for (let seed = 1; seed <= runs; seed++) {
      try { await storm(make(), seed); } catch (e) { throw new Error(`seed ${seed}: ${(e as Error).message}`, { cause: e }); }
    }
  });
}
