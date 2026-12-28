// The web page and the door system cannot change at the same time as we do. So this walks through every
// public call on the old code and on ours, writes down each answer and each error, and compares.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import * as now from '../src/index.ts';
import type { Lib } from '../demo/scenes.ts';
import { at } from './helper.ts';

/** Every answer in order. Random ids and codes are replaced by their place in the story. */
async function walk(lib: Lib): Promise<string[]> {
  const clock = lib.settableClock(at('2026-11-10T09:00')), said: string[] = [], names = new Map<string, string>(), lines: Record<string, unknown>[] = [];
  let down = false;
  const app = lib.createApp({
    clock, store: new lib.MemoryStore(), log: l => lines.push({ ...l }),
    provider: { createPayment: async o => { if (down) throw new Error('503'); return { payUrl: `https://pay.example/${o.reference}` }; }, refund: async () => {} },
    messages: { send: async () => {} },
  });
  const plain = (x: unknown) => JSON.stringify(x, (k, v: unknown) => {
    if (typeof v !== 'string') return v;
    if (k === 'doorCode') { assert.match(v, /^[1-46-9]{5}$/); return 'CODE'; }
    return v.replace(/\b(web|door|card|job|b|m)-[0-9a-f]{8}\b/g, id => names.get(id) ?? (names.set(id, `${id.split('-')[0]}#${names.size}`), names.get(id)!));
  }) ?? 'nothing';
  const say = async (what: string, call: () => unknown) => {
    try { const a = await call(); said.push(`${what}: ${plain(a)}`); return a; }
    catch (e) { said.push(`${what}: ERROR ${(e as { code?: string }).code} ${(e as Error).message}`); return null; }
  };
  const book = (roomId: string, start: string, more = {}) => app.book({ roomId, start, minutes: 120, band: 'The Late Trams', phone: '555-0142', ...more });
  let n = 0;
  const pay = (b: { id: string; priceCents: number }, type: 'payment.succeeded' | 'payment.failed' | 'refund.succeeded' = 'payment.succeeded') => app.cardEvent({ id: `e${++n}`, delivery: `d${n}`, type, reference: b.id, amountCents: b.priceCents, at: clock.now() });
  type B = Awaited<ReturnType<typeof book>>;

  await say('houses', () => app.listHouses());
  await say('settings', () => { const { doorEarly: _, ...rest } = app.settings; delete (rest as { cardTimeout?: number }).cardTimeout; return rest; });
  await say('health', () => app.health());
  for (const [room, day] of [['canal-2', '2026-11-18'], ['depot-1', '2026-11-16'], ['depot-1', '2026-11-17'], ['mill-1', '2026-11-20'], ['canal-1', '2026-11-22'], ['nowhere', '2026-11-18'], ['canal-2', 'someday']] as const) await say(`free ${room} ${day}`, () => app.freeSlots(room, day));
  const member = await say('member', () => app.addMember({ name: ' Ada ', plan: 'resident', validUntil: '2026-11-20' })) as { id: string };
  await say('member without a name', () => app.addMember({ name: ' ', plan: 'regular', validUntil: '2026-11-20' }));
  await say('member with a strange plan', () => app.addMember({ name: 'Bo', plan: 'gold' as 'regular', validUntil: '2026-11-20' }));
  for (const [roomId, start, minutes, memberId] of [['canal-1', '2026-11-18T12:00', 90], ['canal-5', '2026-11-21T19:00', 330], ['depot-4', '2026-11-22T14:30', 60], ['canal-3', '2026-11-20T17:30', 210, member.id], ['canal-3', '2026-11-21T17:30', 210, member.id], ['canal-3', '2026-11-20T18:00', 45], ['canal-3', '2026-11-20T18:00', 510], ['canal-3', '2026-02-30T18:00', 60], ['canal-3', '2026-11-20T18:00', 60, 'm-nobody']] as const)
    await say(`quote ${roomId} ${start} ${minutes}`, () => app.quote({ roomId, start, minutes, ...(memberId ? { memberId } : {}) }));

  const a = await say('book', () => book('canal-2', '2026-11-18T19:00')) as B;
  await say('taken', () => book('canal-2', '2026-11-18T20:30'));
  await say('closed', () => book('canal-2', '2026-11-18T22:30'));
  await say('in the past', () => book('canal-2', '2026-11-09T19:00'));
  await say('at ten past', () => book('canal-2', '2026-11-19T19:10'));
  await say('no band', () => book('canal-2', '2026-11-19T19:00', { band: ' ' }));
  await say('move before paying', () => app.moveBooking(a.id, { roomId: 'canal-3', start: '2026-11-18T19:00' }));
  await say('card declined', () => pay(a, 'payment.failed'));
  await say('paid', () => pay(a));
  await say('look', () => app.getBooking(a.id));
  await say('look for nothing', () => app.getBooking('b-00000000'));
  await say('money for nothing', () => app.cardEvent({ id: 'x', delivery: 'x', type: 'payment.succeeded', reference: 'b-00000000', amountCents: 1, at: clock.now() }));
  await say('move to another house', () => app.moveBooking(a.id, { roomId: 'mill-1', start: '2026-11-18T19:00' }));
  await say('move', () => app.moveBooking(a.id, { roomId: 'canal-3', start: '2026-11-19T19:00' }));
  const code = (await app.getBooking(a.id))!.doorCode!;
  await say('unknown door', () => app.checkDoor({ houseId: 'canal', door: 'cellar', code }));
  for (const [time, door, c] of [['2026-11-19T18:00', 'front', code], ['2026-11-19T19:00', 'front', code], ['2026-11-19T19:00', 'canal-3', code], ['2026-11-19T19:00', 'canal-2', code], ['2026-11-19T21:15', 'front', code], ['2026-11-19T21:16', 'front', code], ['2026-11-19T19:00', 'front', '00000']] as const) { clock.set(at(time)); await say(`door ${time} ${door}`, () => app.checkDoor({ houseId: 'canal', door, code: c })); }
  await say('cancel when it is over', () => app.cancelBooking(a.id, 'band'));

  clock.set(at('2026-11-23T09:00'));
  const c = await say('book again', () => book('canal-4', '2026-11-25T12:00')) as B; await pay(c);
  await say('reminders', () => app.runReminders());
  clock.set(at('2026-11-24T12:00')); await say('reminders, a day before', () => app.runReminders()); await say('reminders, once more', () => app.runReminders());
  await say('cancel exactly a day before', () => app.cancelBooking(c.id, 'band'));
  await say('cancel twice', () => app.cancelBooking(c.id, 'band'));
  await say('refund is back', () => pay(c, 'refund.succeeded'));
  await say('look at the refund', () => app.getBooking(c.id));
  const d = await say('a hold', () => book('canal-4', '2026-11-25T18:00')) as B;
  await say('holds', () => app.releaseHolds()); clock.advance(15 * 60_000); await say('holds, later', () => app.releaseHolds());
  await say('late money', () => pay(d)); await say('look at it', () => app.getBooking(d.id));
  down = true; await say('no cards today', () => book('canal-4', '2026-11-28T12:00')); await say('refunds to retry', () => app.retryRefunds());
  await say('report', () => app.monthReport('2026-11')); await say('no such month', () => app.monthReport('someday'));
  // The log is read by people and by the metrics, so its words count too.
  said.push(...lines.map(({ t: _, ...l }) => 'log ' + plain(l)));
  return said;
}

test('every public call answers as before, word for word', async () => {
  const old = await walk(before), ours = await walk(now as unknown as Lib);
  assert.ok(old.length > 120, String(old.length));
  assert.deepEqual(ours, old);
});
