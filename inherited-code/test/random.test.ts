// Random days at the desk: up to four things at once, a card company that fails, events that come late, twice and in
// the wrong order, and the weekend on which the clocks change. At the end four promises have to hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as before from '../before/src/index.ts';
import * as now from '../src/index.ts';
import type { Lib } from '../demo/scenes.ts';
import { at } from './helper.ts';

type Event = Parameters<ReturnType<Lib['createApp']>['cardEvent']>[0];
interface Found { twoBands: number; paperAndBank: number; wrongOnThePage: number; refundsMissing: number; stuck: number }

async function days(lib: Lib, seed: number): Promise<Found> {
  let s = seed * 7919;
  const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = (n: number) => Math.floor(rnd() * n), pick = <T>(a: T[]) => a[int(a.length)]!, later = () => new Promise<void>(r => setTimeout(r, 0));
  const clock = lib.settableClock(at('2026-10-28T09:00') + int(48) * 1800_000), store = new lib.MemoryStore(), queue: Event[] = [], keys = new Set<string>(), found: Found = { twoBands: 0, paperAndBank: 0, wrongOnThePage: 0, refundsMissing: 0, stuck: 0 };
  let bank = 0, n = 0;
  const money = (type: Event['type'], reference: string, amountCents: number) => { bank += type === 'refund.succeeded' ? -amountCents : amountCents; const id = `e${++n}`; for (let k = 0; k <= int(3); k++) queue.push({ id, delivery: `${id}-${k}`, type, reference, amountCents, at: clock.now() }); };
  const app = lib.createApp({
    clock, store, messages: { send: async () => { await later(); if (rnd() < .2) throw new Error('no'); } },
    provider: { createPayment: async () => { await later(); if (rnd() < .05) throw new Error('503'); return { payUrl: 'x' }; }, refund: async o => { await later(); if (rnd() < .3) throw new Error('503'); if (!keys.has(o.key)) { keys.add(o.key); money('refund.succeeded', o.reference, o.amountCents); } } },
  });
  const ids: string[] = [], when = ['2026-10-31', '2026-11-01', '2026-11-02'], rooms = ['canal-1', 'mill-1'];
  const act = async () => {
    const r = rnd();
    try {
      if (r < .35) { const b = await app.book({ roomId: pick(rooms), start: `${pick(when)}T${10 + int(12)}:${pick(['00', '30'])}`, minutes: 60 + 30 * int(6), band: 'x', phone: '555-0142' }); ids.push(b.id); if (rnd() < .8) money('payment.succeeded', b.id, b.priceCents); }
      else if (r < .5 && ids.length) await app.moveBooking(pick(ids), { roomId: pick(rooms), start: `${pick(when)}T${10 + int(12)}:00` });
      else if (r < .6 && ids.length) await app.cancelBooking(pick(ids), pick(['band', 'house']));
      else if (r < .85 && queue.length) await app.cardEvent(queue.splice(int(queue.length), 1)[0]!);
      else if (r < .9) await app.releaseHolds(); else if (r < .95) await app.runReminders(); else await app.retryRefunds();
    } catch (e) { assert.ok(e instanceof lib.BookingError && e.code !== 'store-busy', String(e)); }
  };
  const all = async () => (await Promise.all((['held', 'paid', 'expired', 'canceled'] as const).map(x => store.bookingsWith(x)))).flat();
  for (let i = 0; i < 40; i++) {
    await Promise.all(Array.from({ length: 1 + int(4) }, act));
    clock.advance(int(50) * 60_000);
    if (i % 8 !== 7) continue;
    const live = (await all()).filter(b => b.status === 'held' || b.status === 'paid');
    for (const roomId of rooms) for (const day of when) {
      const page = new Set(await app.freeSlots(roomId, day));
      for (let m = 600; m <= 21 * 60; m += 30) {
        const local = `${day}T${String(m / 60 | 0).padStart(2, '0')}:${m % 60 ? '30' : '00'}`, t = Date.parse(`${local}:00${day === '2026-10-31' ? '-05:00' : '-06:00'}`);
        if (page.has(local) !== (t >= clock.now() && !live.some(b => b.roomId === roomId && b.start < t + 3600_000 && b.end > t))) found.wrongOnThePage++;
      }
    }
  }
  for (let i = 0; i < 30; i++) { await app.retryRefunds(); while (queue.length) await app.cardEvent(queue.shift()!); }
  const end = await all(), live = end.filter(b => b.status === 'held' || b.status === 'paid');
  for (const a of live) for (const b of live) if (a.id < b.id && a.roomId === b.roomId && a.start < b.end && b.start < a.end) found.twoBands++;
  if ((await app.monthReport('2026-10')).netCents + (await app.monthReport('2026-11')).netCents !== bank) found.paperAndBank++;
  found.refundsMissing = end.filter(b => b.refund && b.refund.state !== 'done').length;
  found.stuck = app.health().sessionsUsed;
  return found;
}
const total = async (lib: Lib, runs: number) => { const all = []; for (let i = 1; i <= runs; i++) all.push(await days(lib, i)); return all.reduce((a, b) => ({ twoBands: a.twoBands + b.twoBands, paperAndBank: a.paperAndBank + b.paperAndBank, wrongOnThePage: a.wrongOnThePage + b.wrongOnThePage, refundsMissing: a.refundsMissing + b.refundsMissing, stuck: a.stuck + b.stuck })); };

test('forty random weekends: no two bands in one room, the paper is the bank, the page is right, every refund arrives', async () => {
  assert.deepEqual(await total({ ...now, BookingError: now.BookingError } as unknown as Lib, 40), { twoBands: 0, paperAndBank: 0, wrongOnThePage: 0, refundsMissing: 0, stuck: 0 });
});

test('the same weekends on the old code, so that we know that this test can see something', async () => {
  const old = await total(before, 15);
  assert.ok(old.paperAndBank === 15 && old.wrongOnThePage > 100 && old.refundsMissing > 5, JSON.stringify(old));
});
