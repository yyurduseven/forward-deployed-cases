// The command line for the office: two new lists. It reads a file and never changes it.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { emptyData } from '../src/store.ts';

const folder = mkdtempSync(join(tmpdir(), 'rooms-')), file = join(folder, 'rooms.json');
after(() => rmSync(folder, { recursive: true, force: true }));
const run = (what: string, path = file, ...more: string[]) => spawnSync('node', [join(import.meta.dirname, '..', 'src', 'cli.ts'), what, ...more], { encoding: 'utf8', env: { ...process.env, ROOMS_DATA: path } });

test('both lists, from a file, without a phone number, and the file stays as it was', () => {
  const start = Date.now() + 3 * 864e5, data = emptyData();
  data.bookings['b-1'] = { id: 'b-1', houseId: 'canal', roomId: 'canal-2', start, end: start + 36e5, firstStart: start, band: 'Paper Lions', phone: '555-0133', memberId: null, status: 'paid', priceCents: 1, paidCents: 1, createdAt: 0, holdUntil: 0, doorCode: '12346', remindedAt: 1, textUnsure: true, refund: null };
  data.bookings['b-2'] = { ...data.bookings['b-1'], id: 'b-2', roomId: 'canal-3', status: 'canceled', textUnsure: false, refund: { cents: 1, state: 'sent' } };
  writeFileSync(file, JSON.stringify(data)); const before = readFileSync(file, 'utf8');
  const texts = run('texts'), wronged = run('wronged'), day = new Date(start).toLocaleDateString('en-CA', { timeZone: 'America/Chicago' });
  assert.match(run('day', file, 'canal', day).stdout, /canal-2 +code 12346 {2}Paper Lions/);
  assert.match(run('booking', file, 'b-2').stdout, /b-2 {2}canceled .*back, sent/);
  assert.match(texts.stdout, /canal-2 +Paper Lions {2}\(no-answer\)/);
  assert.match(wronged.stdout, /^refund-lost +b-2 canal +\$0\.01/m);
  assert.ok(!`${texts.stdout}${wronged.stdout}`.match(/555-|12346/));
  assert.equal(readFileSync(file, 'utf8'), before);
});

test('no file: a sentence, not a crash', () => {
  for (const what of ['texts', 'wronged']) { const r = run(what, join(folder, 'nothing.json')); assert.equal(r.status, 0, r.stderr); assert.ok(r.stdout.length > 10); }
});
