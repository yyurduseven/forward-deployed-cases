// The reminder job, and the evening of November 20.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import { MemoryStore, createApp, type LogLine } from '../src/index.ts';
import * as now from '../src/index.ts';
import { evening } from '../demo/evening.ts';
import type { Lib } from '../demo/scenes.ts';
import { holders, held, lost, minutes, readLog, red, rounds } from '../tools/friday.ts';
import { at, setup, withCode } from './helper.ts';

const never = () => new Promise<never>(() => {}), soon = (ms = 5) => new Promise<void>(r => setTimeout(r, ms));
/** Bookings for the same hour tomorrow, all paid, and an app whose gateway does what we want. */
async function tomorrow(bands: number, send: (phone: string, text: string) => Promise<void>, settings = {}) {
  const store = new MemoryStore(), first = setup('2026-11-10T09:00', { store }), ids: string[] = [];
  for (let i = 0; i < bands; i++) ids.push((await first.paid('2026-11-21T19:00', { roomId: ['canal-1', 'canal-2', 'canal-3', 'canal-4', 'canal-5'][i]!, band: `Band ${i + 1}` })).id);
  const lines: LogLine[] = [], s = setup('2026-11-20T19:00', { store, log: l => lines.push(l), messages: { send }, settings: { messageTimeout: 20, sessionWait: 30, ...settings } });
  return { ...s, store, ids, lines };
}

test('the evening in small: the old code goes dark, ours does not', async () => {
  const o = { minutes: 12, due: 8, slowFrom: 0, slowTo: 99 };
  const [old, ours] = await Promise.all([evening(before, o), evening(now as unknown as Lib, o)]);
  assert.ok(old.red > 5, `${old.red} of ${old.doors} red`);
  assert.equal(Math.max(...old.ticks.map(t => t.used)), 4);
  assert.ok(Math.max(...old.texts.values()) >= 5, 'the nephew');
  assert.equal(ours.red, 0);
  assert.ok(Math.max(...ours.ticks.map(t => t.used)) <= 1);
  assert.equal(Math.max(...ours.texts.values()), 1);
  assert.ok(old.longest > 200 && ours.longest < 20, `${old.longest} and ${ours.longest} seconds`);
});

test('a refused text is tried again on the next round', async () => {
  let refuse = true; const got: string[] = [];
  const { app, lines } = await tomorrow(1, async (_, text) => { if (refuse) throw new Error('no'); got.push(text); });
  assert.deepEqual(await app.runReminders(), { due: 1, sent: 0 });
  assert.equal(lines.find(l => l.op === 'text')?.['answer'], 'refused');
  refuse = false;
  assert.deepEqual(await app.runReminders(), { due: 1, sent: 1 });
  assert.equal(got.length, 1);
  assert.deepEqual(await app.unsureTexts(), []);
});

test('a text without an answer is never sent twice, and the band is on a list', async () => {
  let tried = 0;
  const { app, ids, lines } = await tomorrow(2, async () => { tried++; return never(); });
  assert.deepEqual(await app.runReminders(), { due: 2, sent: 0 });
  assert.deepEqual(await app.runReminders(), { due: 0, sent: 0 });
  assert.equal(tried, 2);
  const list = await app.unsureTexts();
  assert.deepEqual(list.map(b => b.id).sort(), [...ids].sort());
  assert.deepEqual(list.map(b => [b.band, b.why]).sort(), [['Band 1', 'no-answer'], ['Band 2', 'no-answer']]);
  assert.ok(!JSON.stringify(list).includes('doorCode'));
  assert.ok(!JSON.stringify([list, lines]).includes('555-'), 'no phone numbers in lists or in the log');
  assert.equal(lines.filter(l => l.level === 'warn' && l['answer'] === 'no-answer').length, 2);
});

test('the gateway delivers, and then its own client runs out of time: that is no "no"', async () => {
  for (const err of [Object.assign(new Error('x'), { code: 'ETIMEDOUT' }), Object.assign(new Error('x'), { name: 'TimeoutError' }), Object.assign(new Error('x'), { status: 504 }), Object.assign(new Error('x'), { code: 'ECONNRESET' })]) {
    let got = 0;
    const { app, clock } = await tomorrow(1, async () => { got++; throw err; });
    for (let i = 0; i < 30; i++) { await app.runReminders(); clock.advance(30 * 60_000); }
    assert.equal(got, 1, 'the nephew');
  }
  const { app } = await tomorrow(1, async () => { throw Object.assign(new Error('x'), { status: 504 }); });
  await app.runReminders();
  assert.deepEqual((await app.unsureTexts()).map(t => t.why), ['no-answer']);
});

test('a band at a door goes before everybody who waits, also before those who come back', async () => {
  const store = new MemoryStore(), order: string[] = [], slow = store.bookingsByCode.bind(store), gate: (() => void)[] = [];
  store.getMember = () => new Promise(r => gate.push(() => { order.push('page'); r(null); }));
  store.bookingsByCode = async (h, c) => { order.push('door'); return slow(h, c); };
  const refunds: (() => void)[] = [], s = setup('2026-11-10T09:00', { store, settings: { sessions: 1, sessionWait: 500 }, provider: { createPayment: async () => ({ payUrl: '' }), refund: () => new Promise<void>(r => refunds.push(r)) } });
  const b = await s.paid('2026-11-18T19:00'), put = store.putBooking.bind(store);
  const cancel = s.app.cancelBooking(b.id, 'band'); await soon();
  store.putBooking = async x => { order.push('refund'); return put(x); };
  const ask = () => s.app.quote({ roomId: 'canal-2', start: '2026-11-18T12:00', minutes: 60, memberId: 'm' }).catch(() => {});
  const first = ask(); await soon(); const second = ask();
  refunds[0]!(); await soon();
  const door = s.app.checkDoor({ houseId: 'canal', door: 'front', code: '11111' }); await soon();
  gate[0]!(); await soon(); gate[1]?.();
  await Promise.all([first, second, cancel, door]);
  assert.deepEqual(order, ['page', 'door', 'refund', 'page']);
});

test('a number that is always refused: less and less often, and on the list after three times', async () => {
  let tried = 0;
  const { app, clock, ids } = await tomorrow(1, async () => { tried++; throw new Error('no such number'); });
  await app.runReminders(); await app.runReminders();
  assert.equal(tried, 2, 'the second try comes at once');
  assert.deepEqual(await app.unsureTexts(), []);
  await app.runReminders(); assert.equal(tried, 2);
  clock.advance(60_000); await app.runReminders(); assert.equal(tried, 3);
  assert.deepEqual((await app.unsureTexts()).map(t => [t.id, t.band, t.why]), [[ids[0], 'Band 1', 'refused']]);
  for (let i = 0; i < 22 * 60; i++) { clock.advance(60_000); await app.runReminders(); }
  assert.ok(tried > 20 && tried < 40, `${tried} tries in a day, not 1,440`);
});

test('a gateway that breaks in a new way for one band does not take the text from the others', async () => {
  const got: string[] = [];
  const { app } = await tomorrow(3, ((_: string, text: string) => { if (text.startsWith('Band 1')) throw new Error('at once, not as an answer'); got.push(text); return Promise.resolve(); }));
  assert.deepEqual(await app.runReminders(), { due: 3, sent: 2 });
  assert.equal(got.length, 2);
});

test('another room while the text was under way: the new room gets its own text', async () => {
  const got: string[] = []; let hold: (() => void) | null = null;
  const { app, ids } = await tomorrow(1, (_, text) => new Promise<void>(r => { got.push(text); if (got.length === 1) hold = r; else r(); }), { messageTimeout: 1500 });
  const round = app.runReminders(); await soon();
  await app.moveBooking(ids[0]!, { roomId: 'canal-3', start: '2026-11-21T19:00' });
  hold!(); await round; await app.runReminders();
  assert.match(got.at(-1)!, /Room 3/);
  assert.deepEqual(await app.unsureTexts(), []);
});

test('the log tells the time without a connection from the time with one', async () => {
  const wait = 40, s = setup('2026-11-10T09:00', { clock: now.systemClock, provider: { createPayment: async () => { await soon(wait); return { payUrl: '' }; }, refund: async () => {} } });
  const lines: LogLine[] = [], app = createApp({ log: l => lines.push(l), provider: { createPayment: async () => { await soon(wait); return { payUrl: '' }; }, refund: async () => {} }, messages: { send: async () => {} } });
  const day = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10), slot = (await app.freeSlots('canal-2', day))[0]!;
  await app.book({ roomId: 'canal-2', start: slot, minutes: 60, band: 'x', phone: '555-0142' });
  const l = lines.find(x => x.op === 'book')!;
  assert.ok(Number(l['out']) >= wait - 2 && Number(l['ms']) >= Number(l['out']));
  const h = held(l as unknown as Parameters<typeof held>[0]);
  assert.ok(h.to - h.from < wait / 2, 'the reading of the log does not blame it');
  assert.equal(s.app.health().sessionsUsed, 0);
});

test('if the server stops while a text is under way, the next one does not send it again', async () => {
  let tried = 0;
  const { app, store, ids } = await tomorrow(1, async () => { tried++; return never(); }, { messageTimeout: 1500 });
  void app.runReminders(); await soon();
  const next = setup('2026-11-20T19:05', { store, messages: { send: async () => { tried++; } } });
  assert.deepEqual(await next.app.runReminders(), { due: 0, sent: 0 });
  assert.equal(tried, 1);
  assert.deepEqual((await next.app.unsureTexts()).map(b => b.id), ids);
});

test('a job never meets itself: ten calls are one round', async () => {
  let tried = 0;
  const { app } = await tomorrow(3, async () => { tried++; await soon(); });
  const all = await Promise.all(Array.from({ length: 10 }, () => app.runReminders()));
  assert.equal(tried, 3);
  assert.deepEqual(all, Array(10).fill({ due: 3, sent: 3 }));
  assert.deepEqual(await app.runReminders(), { due: 0, sent: 0 });
});

test('moved while the text was under way: the new time gets its own text', async () => {
  const got: string[] = []; let hold: (() => void) | null = null;
  const { app, ids, clock } = await tomorrow(1, (_, text) => new Promise<void>(r => { got.push(text); if (got.length === 1) hold = r; else r(); }), { messageTimeout: 5000 });
  const round = app.runReminders(); await soon();
  await app.moveBooking(ids[0]!, { roomId: 'canal-1', start: '2026-11-25T19:00' });
  hold!(); await round;
  clock.set(at('2026-11-24T19:00')); await app.runReminders();
  assert.equal(got.length, 2);
  assert.match(got[1]!, /2026-11-25 at 19:00/);
  assert.deepEqual(await app.unsureTexts(), []);
});

test('nobody holds a connection while waiting for a text', async () => {
  const { app } = await tomorrow(1, never, { messageTimeout: 200 }), round = app.runReminders(); await soon();
  assert.equal(app.health().sessionsUsed, 0);
  await round;
});

test('the list of bands to call ends with the rehearsal', async () => {
  const { app, clock } = await tomorrow(1, never); await app.runReminders();
  assert.equal((await app.unsureTexts()).length, 1);
  clock.set(at('2026-11-21T19:01'));
  assert.deepEqual(await app.unsureTexts(), []);
});

test('nobody holds a connection while a refund is under way', async () => {
  const s = setup('2026-11-10T09:00', { settings: { cardTimeout: 300 }, provider: { createPayment: async () => ({ payUrl: '' }), refund: never } }), b = await s.paid('2026-11-18T19:00');
  void s.app.cancelBooking(b.id, 'band'); await soon();
  assert.equal(s.app.health().sessionsUsed, 0);
});

test('nobody holds a connection while waiting for the card company', async () => {
  const s = setup('2026-11-10T09:00', { settings: { sessionWait: 30, cardTimeout: 300 }, provider: { createPayment: () => never(), refund: () => never() } });
  for (let i = 0; i < 6; i++) void s.app.book(s.request(`2026-11-${11 + i}T19:00`)).catch(() => {});
  await soon();
  assert.equal(s.app.health().sessionsUsed, 0);
  assert.equal((await s.app.freeSlots('canal-2', '2026-11-18')).length > 0, true);
});

test('six clicks on "cancel" while the card company is slow: the doors do not notice', async () => {
  const go: (() => void)[] = [], s = setup('2026-11-10T09:00', { settings: { sessionWait: 30 }, provider: { createPayment: async () => ({ payUrl: '' }), refund: () => new Promise<void>(r => go.push(r)) } });
  const b = await s.paid('2026-11-18T19:00'), clicks = Array.from({ length: 6 }, () => s.app.cancelBooking(b.id, 'band'));
  await soon();
  assert.deepEqual(s.app.health(), { sessionsUsed: 0, sessionsWaiting: 0 });
  assert.equal((await s.app.checkDoor({ houseId: 'canal', door: 'front', code: '11111' })).open, false);
  go[0]!();
  assert.deepEqual((await Promise.all(clicks)).map(c => c.refund?.state), Array(6).fill('sent'));
  assert.equal(go.length, 1, 'one refund, not six');
});

test('a card company that never answers: the refund stays open, and the job is free for the next round', async () => {
  let hang = true; const sent: string[] = [];
  const s = setup('2026-11-10T09:00', { settings: { cardTimeout: 15 }, provider: { createPayment: async () => ({ payUrl: '' }), refund: o => { sent.push(o.key); return hang ? never() : Promise.resolve(); } } }), b = await s.paid('2026-11-18T19:00');
  assert.equal((await s.app.cancelBooking(b.id, 'band')).refund?.state, 'open');
  assert.equal(await s.app.retryRefunds(), 0);
  hang = false;
  assert.equal(await s.app.retryRefunds(), 1);
  assert.deepEqual(new Set(sent).size, 1, 'always the same key');
});

test('no payment page within the time: nothing is booked, and the room is free', async () => {
  const s = setup('2026-11-10T09:00', { settings: { cardTimeout: 15 }, provider: { createPayment: () => never(), refund: async () => {} } });
  await assert.rejects(s.app.book(s.request('2026-11-18T19:00')), withCode('card-provider'));
  assert.ok((await s.app.freeSlots('canal-2', '2026-11-18')).includes('2026-11-18T19:00'));
});

test('coming back from outside waits as long as it has to, because something has already happened out there', async () => {
  const gate: (() => void)[] = [];
  let free: (() => void) | null = null;
  const slow = new MemoryStore(); slow.getMember = () => new Promise(r => { free = () => r(null); });
  const one = setup('2026-11-10T09:00', { store: slow, settings: { sessions: 1, sessionWait: 10 }, provider: { createPayment: () => new Promise(r => gate.push(() => r({ payUrl: 'x' }))), refund: async () => {} } });
  const booking = one.app.book(one.request('2026-11-18T19:00')); await soon();
  const blocker = one.app.quote({ roomId: 'canal-2', start: '2026-11-18T19:00', minutes: 60, memberId: 'm' }); await soon();
  gate[0]!(); await soon(40);
  free!(); await assert.rejects(blocker);
  assert.equal((await booking).payUrl, 'x');
  assert.deepEqual(one.app.health(), { sessionsUsed: 0, sessionsWaiting: 0 });
});

// ---- what the log says
const log = readLog();

test('the reminder job held the connections, the card events did not', () => {
  const h = holders(log), all = Object.values(h).reduce((n, x) => n + x.seconds, 0);
  assert.ok(h['runReminders']!.seconds / all > .999);
  assert.ok(h['cardEvent']!.longest < .1);
  assert.equal(Math.round(h['runReminders']!.seconds), 31438);
});

test('every light that was red because of the connections falls into a time with seven or more texts', () => {
  const r = rounds(log), busy = red(log).filter(d => d.why === 'busy' && minutes(d) >= 1);
  assert.equal(busy.length, 13);
  // A call writes its line when it is over, so the rounds that the restart cut off are not in the log.
  const stop = Date.parse(log.find(l => l.op === 'stop')!.t), cutOff = (d: { from: number; to: number }) => d.from > stop - 5 * 60_000 && d.from < stop;
  for (const d of busy) assert.ok(r.some(x => x.due >= 7 && x.from <= d.to && x.to >= d.from) || cutOff(d), `${d.house} ${d.door}`);
  assert.ok(Math.min(...r.filter(x => x.to - x.from > 20_000).map(x => x.from)) < Date.parse('2026-11-21T00:50:00Z'), 'it began before the card company had its problem');
});

test('what the page for the owner says about the evening', () => {
  assert.equal(log.filter(l => l.reason === 'too-early').length, 38);
  assert.ok(Math.max(...red(log).map(minutes)) < 7, 'no light was red for ten minutes without a break');
  assert.deepEqual(lost(log).filter(l => l.op === 'cancelBooking').map(l => l.booking), ['b-208d8e8f']);
  const last = log.filter(l => l.msg?.startsWith('store busy')).map(l => l.t).filter(t => t < '2026-11-21T03:00');
  assert.equal(last.at(-1)!.slice(0, 19), '2026-11-21T02:46:41', 'the errors stopped before the events were turned away at 20:50');
});
