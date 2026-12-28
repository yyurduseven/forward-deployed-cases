// Every test here runs twice: once on the memory store, once on SQLite.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { App } from '../src/app.ts';
import { MemoryStore, Taken, type Store } from '../src/store.ts';
import { SqliteStore } from '../src/sqlite.ts';
import { PEOPLE } from '../src/orders.ts';
import type { Ask, Harm, Order } from '../src/types.ts';

const TODAY = '2026-03-06';
const START = Date.parse(TODAY + 'T09:00:00Z');
const base = { email: 'a@example.com', promised: '2026-03-02', frostFrom: null, frostTo: null, handed: '2026-02-27', lastSeen: '2026-03-05', arrived: '2026-03-05', checked: TODAY };
const orders: Order[] = [
  { ...base, id: 'A', customer: 'Two Ferns', card: 6100, voucher: 0, units: [
    { id: 'A1', name: 'Fern', kind: 'plant', cents: 1900 }, { id: 'A2', name: 'Fern', kind: 'plant', cents: 1900 },
    { id: 'A3', name: 'Pot', kind: 'other', cents: 1810 }, { id: 'A4', name: 'Delivery', kind: 'fee', cents: 490 }] },
  { ...base, id: 'B', customer: 'Card And Voucher', card: 2500, voucher: 2000, units: [
    { id: 'B1', name: 'Large fern', kind: 'plant', cents: 3800 }, { id: 'B2', name: 'Delivery', kind: 'fee', cents: 700 }] },
  { ...base, id: 'C', customer: 'Lost Parcel', arrived: null, lastSeen: '2026-02-20', card: 9490, voucher: 0, units: [
    { id: 'C1', name: 'Calathea', kind: 'plant', cents: 3000 }, { id: 'C2', name: 'Calathea', kind: 'plant', cents: 3000 },
    { id: 'C3', name: 'Monstera', kind: 'plant', cents: 3000 }, { id: 'C4', name: 'Delivery', kind: 'fee', cents: 490 }] },
  { ...base, id: 'D', customer: 'Four Plants', card: 8490, voucher: 0, units: [
    { id: 'D1', name: 'Ivy', kind: 'plant', cents: 3000 }, { id: 'D2', name: 'Ivy', kind: 'plant', cents: 3000 },
    { id: 'D3', name: 'Moss', kind: 'plant', cents: 2000 }, { id: 'D4', name: 'Delivery', kind: 'fee', cents: 490 }] },
];

let n = 0;
const ask = (order: string, harms: Record<string, Harm>, more: Partial<Ask> = {}): Ask =>
  ({ request: `q${++n}`, order, by: 'Lea', reported: TODAY, neverCame: false, harms, second: false, ...more });
const TOM = 'Tom (senior support)', INES = 'Ines (owner)';

for (const [name, make] of [['memory', () => new MemoryStore()], ['sqlite', () => new SqliteStore(':memory:')]] as [string, () => Store][]) {
  const open = (limit?: number) => {
    const store = make();
    for (const o of orders) store.addOrder(o);
    let t = START;
    const app = new App(store, PEOPLE, () => t, limit);
    const sent = async (o: string) => (await app.company(o)).sent;
    const state = (id: string) => store.leg(id)?.state;
    return { store, app, sent, state, head: async (o: string) => (await app.view(o)).answer.head, back: (ms: number) => { t += ms; } };
  };

  describe(`desk on ${name}`, () => {
    test('pays one dead fern out of two', async () => {
      const { app, sent, head } = open();
      const out = await app.refund(ask('A', { A1: 'died' }));
      assert.equal(out.refund?.cents, 1900);
      assert.equal(await sent('A'), 1900);
      assert.equal(await head('A'), 'Yes');
    });

    test('the same request twice is one refund', async () => {
      const { app, sent } = open();
      const a = ask('A', { A1: 'died' });
      const first = await app.refund(a), second = await app.refund(a);
      assert.equal(second.repeated, true);
      assert.equal(second.refund?.id, first.refund?.id);
      assert.equal(await sent('A'), 1900);
    });

    test('the same request number with other contents is refused', async () => {
      const { app, sent } = open();
      const a = ask('A', { A1: 'died' });
      await app.refund(a);
      await assert.rejects(app.refund({ ...a, harms: { A2: 'died' } }), /different contents/);
      assert.equal(await sent('A'), 1900);
    });

    test('two different requests for the same fern pay once, and the second is told which refund', async () => {
      const { app, sent } = open();
      await app.refund(ask('A', { A1: 'died' }));
      const second = await app.refund(ask('A', { A1: 'died' }, { by: 'Kofi' }));
      assert.equal(second.refund, null);
      assert.match(second.preview.lines[0]!.verdict.why, /A-R1/);
      assert.equal(await sent('A'), 1900);
    });

    test('the second fern can still be refunded later', async () => {
      const { app, sent } = open();
      await app.refund(ask('A', { A1: 'died' }));
      await app.refund(ask('A', { A1: 'died', A2: 'died' }, { second: true }));
      assert.equal(await sent('A'), 3800);
    });

    test('two people pressing at the same moment pay once', async () => {
      const { app, sent } = open();
      const outs = await Promise.all([app.refund(ask('A', { A1: 'died' })), app.refund(ask('A', { A1: 'died' }, { by: 'Kofi' }))]);
      assert.equal(outs.filter(o => o.refund).length, 1);
      assert.equal(await sent('A'), 1900);
    });

    test('the storage itself refuses a unit that is taken', async () => {
      const { app, store } = open();
      const { refund } = await app.refund(ask('A', { A1: 'died' }));
      assert.throws(() => store.addRefund({ ...refund!, id: 'other', request: 'other' }, ['A1'], []), Taken);
      assert.equal(store.refund('other'), undefined);
    });

    test('card first, then voucher', async () => {
      const { app, store } = open();
      await app.refund(ask('B', { B1: 'died' }));
      assert.deepEqual(store.legsOf('B').map(l => [l.to, l.cents, l.state]), [['card', 2500, 'paid'], ['voucher', 1300, 'paid']]);
    });

    test('company down: nothing leaves, and it goes out by itself later', async () => {
      const { app, sent, head } = open();
      await app.setMode('down');
      await app.refund(ask('A', { A1: 'died' }));
      assert.equal(await sent('A'), 0);
      assert.equal(await head('A'), 'Not yet');
      await app.setMode('up');
      await app.skip(5);
      assert.equal(await sent('A'), 1900);
      assert.equal(await head('A'), 'Yes');
    });

    test('answer lost: says so, then finds the payment, and pays once', async () => {
      const { app, sent, head } = open();
      await app.setMode('lost');
      await app.refund(ask('A', { A1: 'died' }));
      assert.equal(await head('A'), 'We are finding out');
      await app.skip(30);
      assert.equal(await head('A'), 'Yes');
      assert.equal(await sent('A'), 1900);
    });

    test('slow list: "not found" is not believed for 15 minutes', async () => {
      const { app, sent, head, state, store } = open();
      await app.setMode('slow');
      await app.refund(ask('A', { A1: 'died' }));
      await app.skip(5);
      assert.equal(state('A-R1-card'), 'checking');
      const sentAt = store.leg('A-R1-card')!.lastSent;
      await app.skip(8);
      assert.equal(await head('A'), 'Yes');
      assert.equal(store.leg('A-R1-card')!.lastSent, sentAt, 'it was sent only once');
      assert.equal(await sent('A'), 1900);
    });

    test('never on the list: sent again with the same key after 15 minutes', async () => {
      const { app, sent, store } = open();
      const real = app.card.refund.bind(app.card);
      const keys: (string | null)[] = [];
      let drop = true;
      app.card.refund = async p => { keys.push(p.key); if (drop) throw new Error('no answer'); return real(p); };
      await app.refund(ask('A', { A1: 'died' }));
      await app.skip(14);
      assert.equal(keys.length, 1);
      drop = false;
      await app.skip(2);
      assert.deepEqual(keys, [store.leg('A-R1-card')!.key, store.leg('A-R1-card')!.key]);
      assert.equal(store.leg('A-R1-card')!.state, 'paid');
      assert.equal(await sent('A'), 1900);
    });

    test('no proof after 12 hours: a person has to look, nothing is sent again', async () => {
      const { app, head, state } = open();
      let calls = 0;
      app.card.refund = async () => { calls++; throw new Error('no answer'); };
      await app.refund(ask('A', { A1: 'died' }));
      await app.skip(13 * 60);
      assert.equal(state('A-R1-card'), 'person');
      assert.equal(await head('A'), 'We are finding out');
      const before = calls;
      await app.skip(60);
      assert.equal(calls, before);
    });

    test('a plain no goes to a person, and the voucher part still says partly', async () => {
      const { app, head, state } = open();
      await app.setMode('refuse');
      await app.refund(ask('B', { B1: 'died' }));
      assert.equal(state('B-R1-card'), 'person');
      assert.equal(state('B-R1-voucher'), 'paid');
      assert.equal(await head('B'), 'Partly');
    });

    test('a refund made outside the desk stops the payment, and the owner decides', async () => {
      const { app, sent, state } = open();
      await app.outside('A', 1900);
      await app.refund(ask('A', { A1: 'died' }));
      assert.equal(state('A-R1-card'), 'person');
      assert.equal(await sent('A'), 1900);
      await assert.rejects(app.settle('A-R1-card', 'Lea', 'again'), /cannot settle/);
      await app.settle('A-R1-card', INES, 'again');
      assert.equal(state('A-R1-card'), 'paid');
      assert.equal(await sent('A'), 3800);
    });

    test('an outside payment that was for this fern settles it, and does not stop the next one', async () => {
      const { app, sent, head } = open();
      await app.outside('A', 1900);
      await app.refund(ask('A', { A1: 'died' }));
      await app.settle('A-R1-card', INES, { payment: 'card-1' });
      assert.equal(await sent('A'), 1900);
      assert.equal(await head('A'), 'Yes');
      await app.refund(ask('A', { A2: 'died' }, { second: true }));
      assert.equal(await sent('A'), 3800, 'the same outside refund does not stop the second fern');
    });

    test('a person can only settle with a payment that exists, fits, and is not used yet', async () => {
      const { app, state, sent } = open();
      await app.outside('A', 500);
      await app.refund(ask('A', { A1: 'died' }));
      await assert.rejects(app.settle('A-R1-card', INES, { payment: 'card-9' }), /not on the list/);
      await assert.rejects(app.settle('A-R1-card', INES, { payment: 'card-1' }), /do not match/);
      await assert.rejects(app.settle('A-R1-card', INES, 'another-way'), /Say first what it was for/);
      assert.equal(state('A-R1-card'), 'person');
      await app.settle('A-R1-card', INES, 'again');
      assert.equal(await sent('A'), 2400);
    });

    test('one outside payment cannot settle two refunds', async () => {
      const { app, store } = open();
      await app.setMode('refuse');
      await app.refund(ask('A', { A1: 'died', A2: 'died' }));
      await app.setMode('up');
      await app.outside('A', 3800);
      await app.settle('A-R1-card', INES, { payment: 'card-1' });
      assert.throws(() => store.addLink({ payment: 'card-1', order: 'A', leg: null, by: INES }), Taken);
    });

    test('paid another way is repeated as somebody\'s word, and is not counted as money', async () => {
      const { app } = open();
      await app.setMode('refuse');
      await app.refund(ask('A', { A1: 'died' }));
      await app.settle('A-R1-card', INES, 'another-way');
      assert.match((await app.view('A')).answer.text, /says Ines \(owner\)\. The payment company has no record/);
      assert.equal((await app.money()).paidOut, 0);
    });

    test('settling finds our own payment first, whatever the person says', async () => {
      const { app, state, sent } = open();
      await app.setMode('slow');
      await app.refund(ask('A', { A1: 'died' }));
      await app.setMode('up');
      await app.outside('A', 1900);
      await app.skip(1);
      assert.equal(state('A-R1-card'), 'person');
      for (let i = 0; i < 12; i++) await app.skip(1);
      await assert.rejects(app.settle('A-R1-card', INES, { payment: 'card-2' }), /did go out/);
      assert.equal(state('A-R1-card'), 'paid');
      assert.match((await app.view('A')).answer.text, /On top of that, €19.00/);
      assert.equal(await sent('A'), 3800);
    });

    test('two people settling at once: one of them is told', async () => {
      const { app, sent } = open();
      await app.setMode('refuse');
      await app.refund(ask('A', { A1: 'died' }));
      await app.setMode('up');
      const both = await Promise.allSettled([app.settle('A-R1-card', INES, 'again'), app.settle('A-R1-card', TOM, 'another-way')]);
      assert.equal(both.filter(x => x.status === 'rejected').length, 1);
      assert.equal(await sent('A'), 1900);
    });

    test('a refund made outside shows in the answer before anybody asks for one', async () => {
      const { app } = open();
      await app.outside('A', 1900);
      const { answer } = await app.view('A');
      assert.equal(answer.head, 'Paid outside');
      assert.match(answer.text, /€19.00 was refunded outside this desk/);
    });

    test('when the company does not answer, the desk does not say no', async () => {
      const { app, head } = open();
      await app.setMode('down');
      assert.equal(await head('A'), 'Not sure');
    });

    test('the daily comparison finds a second payment for something already paid', async () => {
      const { app } = open();
      await app.refund(ask('A', { A1: 'died' }));
      assert.deepEqual(await app.compare(), []);
      await app.outside('A', 1900);
      assert.match((await app.compare())[0]!.text, /€19.00 was refunded outside the desk/);
      app.card.truth.splice(0, 1);
      assert.match((await app.compare()).map(d => d.text).join(' '), /the payment company does not/);
    });

    test('one dead fern in two messages, marked on two rows: the desk asks first', async () => {
      const { app, sent } = open();
      await app.refund(ask('A', { A1: 'died' }));
      const second = await app.refund(ask('A', { A2: 'died' }, { by: 'Kofi' }));
      assert.equal(second.refund, null);
      assert.equal(second.preview.lines[0]!.verdict.what, 'ask');
      assert.match(second.preview.lines[0]!.verdict.why, /A-R1.*second one/);
      assert.equal(await sent('A'), 1900);
    });

    test('our key on the list with another amount is not proof', async () => {
      const { app, store, state } = open();
      app.card.refund = async () => { throw new Error('no answer'); };
      await app.refund(ask('A', { A1: 'died' }));
      app.card.truth.push({ id: 'x', key: store.leg('A-R1-card')!.key, order: 'A', cents: 1810, at: START, visible: START });
      await app.skip(1);
      assert.equal(state('A-R1-card'), 'person');
    });

    test('a key is never used twice, not even after an old copy of the data is restored', async () => {
      const keys = await Promise.all([1, 2].map(async () => { const { app, store } = open(); await app.refund(ask('A', { A1: 'died' })); return store.leg('A-R1-card')!.key; }));
      assert.notEqual(keys[0], keys[1]);
    });

    test('a payment company that hangs on one order does not hold up the others', async () => {
      const { app, sent, state } = open(); // the full 20 seconds: the other order must not wait for them
      await app.setMode('down');
      await app.refund(ask('A', { A1: 'died' }));
      await app.refund(ask('D', { D1: 'died' }));
      await app.setMode('up');
      const real = app.card.list.bind(app.card);
      app.card.list = o => (o === 'A' ? new Promise(() => {}) : real(o));
      void app.skip(1);
      await new Promise(r => setTimeout(r, 20));
      assert.equal(await sent('D'), 3000);
      assert.equal(state('A-R1-card'), 'ready');
    });

    test('a refund call that hangs comes back to the person as "we are finding out"', async () => {
      const { app, head } = open(20);
      app.card.refund = () => new Promise(() => {});
      await app.refund(ask('A', { A1: 'died' }));
      assert.equal(await head('A'), 'We are finding out');
    });

    test('search finds by number, name or email, and stays quick with 5,000 orders', async () => {
      const { app, store } = open();
      store.tx(() => { for (let i = 0; i < 5000; i++) store.addOrder({ ...orders[0]!, id: `X${i}`, customer: `Nr ${i}`, email: `n${i}@example.com`, units: orders[0]!.units.map(u => ({ ...u, id: `X${i}-${u.id}` })) }); });
      const t = performance.now();
      assert.deepEqual((await app.find('n4321@')).map(o => o.id), ['X4321']);
      assert.deepEqual((await app.find('two ferns')).map(o => o.id), ['A']);
      assert.equal((await app.find('%')).length, 0);
      assert.equal((await app.find('')).length, 20);
      assert.ok(performance.now() - t < 1000);
    });

    test('a lost parcel pays everything with the delivery fee, after a yes', async () => {
      const { app, sent, head } = open();
      const out = await app.refund(ask('C', {}, { neverCame: true }));
      assert.equal(out.refund?.status, 'waiting');
      assert.equal(await sent('C'), 0);
      assert.equal(await head('C'), 'Not yet');
      await app.approve('C-R1', INES);
      assert.equal(await sent('C'), 9490);
    });

    test('small refunds add up to the €60 limit', async () => {
      const { app } = open();
      assert.equal((await app.refund(ask('D', { D1: 'died' }))).refund?.status, 'going');
      assert.equal((await app.refund(ask('D', { D2: 'died' }, { second: true }))).refund?.status, 'going'); // exactly €60
      assert.equal((await app.refund(ask('D', { D3: 'died' }))).refund?.status, 'waiting');
    });

    test('only the owner or the senior can say yes, and never to their own request', async () => {
      const { app, sent } = open();
      await app.refund(ask('C', {}, { neverCame: true, by: TOM }));
      await assert.rejects(app.approve('C-R1', 'Lea'), /cannot say yes/);
      await assert.rejects(app.approve('C-R1', TOM), /your own request/);
      await app.approve('C-R1', INES);
      await assert.rejects(app.approve('C-R1', INES), /not waiting/);
      assert.equal(await sent('C'), 9490);
    });

    test('a declined refund frees the plants', async () => {
      const { app, sent, head } = open();
      await app.refund(ask('C', {}, { neverCame: true }));
      await app.decline('C-R1', INES);
      assert.equal(await head('C'), 'No');
      const again = await app.refund(ask('C', {}, { neverCame: true }));
      assert.equal(again.refund?.id, 'C-R2');
      await app.approve('C-R2', INES);
      assert.equal(await sent('C'), 9490);
    });

    test('a payment that was being sent when the program stopped is checked, not repeated', async () => {
      const { app, store, sent, state } = open();
      const real = app.card.refund.bind(app.card);
      app.card.refund = p => { void real(p); return new Promise(() => {}); }; // the money leaves, the program never hears
      void app.refund(ask('A', { A1: 'died' }));
      await new Promise(r => setTimeout(r, 5));
      assert.equal(state('A-R1-card'), 'sending');
      app.card.refund = real;
      app.desk.recover();
      assert.equal(store.leg('A-R1-card')!.maybe, true);
      await app.skip(1);
      assert.equal(state('A-R1-card'), 'paid');
      assert.equal(await sent('A'), 1900);
    });

    test('a call that never comes back is checked after two minutes, not sooner', async () => {
      const { app, state, sent } = open();
      const real = app.card.refund.bind(app.card);
      app.card.refund = p => { void real(p); return new Promise(() => {}); };
      void app.refund(ask('A', { A1: 'died' }));
      await new Promise(r => setTimeout(r, 5));
      app.card.refund = real;
      await app.skip(1);
      assert.equal(state('A-R1-card'), 'sending');
      await app.skip(1);
      assert.equal(state('A-R1-card'), 'paid');
      assert.equal(await sent('A'), 1900);
    });

    test('a payment that somebody else moved cannot be saved from an old copy', async () => {
      const { app, store } = open();
      await app.setMode('down');
      await app.refund(ask('A', { A1: 'died' }));
      const old = store.leg('A-R1-card')!;
      assert.ok(store.move(old, { why: 'first' }));
      assert.equal(store.move(old, { state: 'sending' }), null);
      assert.equal(store.leg('A-R1-card')!.state, 'ready');
    });

    test('a transaction that fails half way leaves nothing behind', () => {
      const { store } = open();
      assert.throws(() => store.tx(() => { store.write({ at: 1, order: 'A', who: 'x', text: 'half' }); throw new Error('stop'); }), /stop/);
      assert.equal(store.journal('A').length, 0);
    });

    test('nobody outside the team can ask for a refund, and nobody writes tomorrow', async () => {
      const { app } = open();
      await assert.rejects(app.refund(ask('A', { A1: 'died' }, { by: 'Mallory' })), /does not work/);
      await assert.rejects(app.refund(ask('A', { A1: 'died' }, { reported: '2026-03-07' })), /tomorrow/);
      await assert.rejects(app.refund(ask('A', { B1: 'died' })), /not part of order/);
    });

    test('the list of open and paid money adds up', async () => {
      const { app } = open();
      await app.refund(ask('A', { A1: 'died' }));
      await app.refund(ask('C', {}, { neverCame: true }));
      const m = await app.money();
      assert.equal(m.paidOut, 1900);
      assert.deepEqual(m.open.map(o => [o.order, o.cents, o.state]), [['C', 9490, 'held']]);
    });
  });
}
