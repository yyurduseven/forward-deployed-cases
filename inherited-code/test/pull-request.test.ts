// The change by Ilias, applied to the code he wrote it for. Each test shows one remark of the review.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { rm } from 'node:fs/promises';
import type * as before from '../before/src/index.ts';

interface Pass { id: string; minutesLeft: number; validUntil: number }
type Order = { roomId: string; band: string; phone: string };
type App = ReturnType<typeof before.createApp> & {
  sellPass(o: Order): Promise<Pass>; getPass(id: string): Promise<Pass>;
  bookWithPass(o: Order & { start: string; minutes: number; passId: string }): Promise<{ id: string; status: string; priceCents: number; doorCode: string | null }>;
};

const root = join(import.meta.dirname, '..'), work = mkdtempSync(join(tmpdir(), 'passes-'));
cpSync(join(root, 'before'), work, { recursive: true });
const applied = spawnSync('git', ['apply', join(root, 'pull-request', 'change.diff')], { cwd: work, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() } });
after(() => rm(work, { recursive: true, force: true }));
const lib = await import(join(work, 'src', 'index.ts')) as typeof before;

const at = (local: string) => Date.parse(`${local}:00-06:00`), band = { band: 'Paper Lions', phone: '555-0133' }, order = { roomId: 'canal-2', ...band };
function open(now = '2026-11-10T09:00') {
  const clock = lib.settableClock(at(now)), lines: unknown[] = [], store = new lib.MemoryStore();
  const app = lib.createApp({ clock, store, log: l => lines.push(l), provider: { createPayment: async () => ({ payUrl: '' }), refund: async () => {} }, messages: { send: async () => {} } }) as App;
  return { app, clock, lines, store };
}

test('it applies, and its own tests pass', () => {
  assert.equal(applied.status, 0, applied.stderr);
  const run = spawnSync('node', ['--test', 'test/*.test.ts'], { cwd: work, encoding: 'utf8', shell: false });
  assert.equal(run.status, 0, run.stdout.slice(-500));
});

test('1. a sold pass is taken off the income of the month', async () => {
  const { app } = open();
  await app.sellPass(order);
  assert.equal((await app.monthReport('2026-11')).netCents, -22000, 'it should be +22000');
});

test('2. half an hour before the start all hours still go back', async () => {
  const { app, clock } = open(), pass = await app.sellPass(order), b = await app.bookWithPass({ ...order, start: '2026-11-18T19:00', minutes: 180, passId: pass.id });
  clock.set(at('2026-11-18T18:30')); await app.cancelBooking(b.id, 'band');
  assert.equal((await app.getPass(pass.id)).minutesLeft, 660, 'it should be 480');
});

test('3. two bookings in the same moment, and one of them is free', async () => {
  const { app } = open(), pass = await app.sellPass(order), one = (start: string) => app.bookWithPass({ ...order, start, minutes: 360, passId: pass.id });
  const both = await Promise.allSettled([one('2026-11-18T12:00'), one('2026-11-19T12:00')]);
  assert.equal(both.filter(x => x.status === 'fulfilled').length, 2, 'twelve hours booked on a pass of eleven');
  assert.equal((await app.getPass(pass.id)).minutesLeft, 300);
});

test('4. the phone number is in the log, and `getPass` hands it to the page', async () => {
  const { app, lines } = open(), pass = await app.sellPass(order);
  assert.ok(JSON.stringify(lines).includes('555-0133'));
  assert.ok(JSON.stringify(await app.getPass(pass.id)).includes('555-0133'));
});

test('5. if the server stops half way, the hours are gone and the room is not booked', async () => {
  const { app, clock, store } = open(), pass = await app.sellPass(order), all = store.bookingsWith.bind(store);
  store.bookingsWith = async s => { if (s === 'paid') throw new Error('stopped'); return all(s); };
  await assert.rejects(app.bookWithPass({ ...order, start: '2026-11-18T19:00', minutes: 120, passId: pass.id }));
  store.bookingsWith = all; clock.advance(16 * 60_000); await app.releaseHolds();
  assert.equal((await app.getPass(pass.id)).minutesLeft, 540, 'it should be 660');
});

test('6. a store that does not know passes yet breaks on the first sale', async () => {
  const { app, store } = open(); (store as unknown as { putPass: undefined }).putPass = undefined;
  await assert.rejects(app.sellPass(order), TypeError);
});

test('7. `book` answers with another error than before', async () => {
  const old = await import('../before/src/index.ts'), ask = { roomId: 'canal-2', start: '2026-11-18T23:00', minutes: 60, ...band, memberId: 'm-nobody' };
  const first = old.createApp({ clock: old.settableClock(at('2026-11-10T09:00')), provider: { createPayment: async () => ({ payUrl: '' }), refund: async () => {} }, messages: { send: async () => {} } });
  await assert.rejects(first.book(ask), { code: 'closed' });
  await assert.rejects(open().app.book(ask), { code: 'unknown-member' });
});

test('8. the year of the pass begins by the clock of the computer', async () => {
  const { app, clock } = open('2020-01-10T09:00'), pass = await app.sellPass(order);
  assert.ok(pass.validUntil - clock.now() > 5 * 365 * 24 * 3600_000);
});

test('9. `validUntil` is a number', async () => assert.equal(typeof (await open().app.sellPass(order)).validUntil, 'number'));

test('question: a pass booking can be moved to a dearer room, and past the end of the pass', async () => {
  const { app, clock } = open('2026-11-10T09:00'), pass = await app.sellPass(order), b = await app.bookWithPass({ ...order, start: '2026-11-18T19:00', minutes: 60, passId: pass.id });
  clock.advance(1000);
  assert.equal((await app.moveBooking(b.id, { roomId: 'canal-5', start: '2028-12-04T19:00' })).roomId, 'canal-5');
});

test('looks wrong and is fine: 660 minutes, the price of zero, the id of a pass in the ledger', async () => {
  const { app } = open(), pass = await app.sellPass(order), b = await app.bookWithPass({ ...order, start: '2026-11-18T19:00', minutes: 60, passId: pass.id });
  assert.deepEqual([pass.minutesLeft, b.priceCents, b.status], [660, 0, 'paid']);
  assert.match(readFileSync(join(root, 'docs', '01-ask.md'), 'utf8'), /Eleven hours for ten/);
});
