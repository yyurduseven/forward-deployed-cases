import assert from 'node:assert/strict';
import { test } from 'node:test';
import { at, setup } from './helper.ts';

test('a band gets one text with place, time and code', async () => {
  const { app, clock, paid, texts } = setup();
  const booking = await paid('2026-11-18T19:00');
  await app.runReminders();
  assert.equal(texts.length, 0);
  clock.set(at('2026-11-18T10:00'));
  await app.runReminders();
  await app.runReminders();
  assert.equal(texts.length, 1);
  assert.equal(texts[0]?.phone, '555-0142');
  assert.match(texts[0]?.text ?? '', /Canal Street, Room 2, 2026-11-18 at 19:00/);
  assert.ok(texts[0]?.text.includes(booking.doorCode));
});

test('a text that does not go out is tried again', async () => {
  let down = true;
  let sent = 0;
  const { app, clock, paid } = setup('2026-11-10T09:00', {
    messages: {
      send: async () => {
        if (down) throw new Error('gateway');
        sent += 1;
      },
    },
  });
  await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T18:00'));
  assert.deepEqual(await app.runReminders(), { due: 1, sent: 0 });
  down = false;
  assert.deepEqual(await app.runReminders(), { due: 1, sent: 1 });
  assert.equal(sent, 1);
});

test('no names, phone numbers or codes in the log', async () => {
  const { app, clock, lines, paid } = setup();
  const booking = await paid('2026-11-18T19:00');
  clock.set(at('2026-11-18T18:00'));
  await app.runReminders();
  const all = JSON.stringify(lines);
  assert.ok(lines.length > 0);
  assert.ok(!all.includes('555-0142') && !all.includes('Late Trams'));
  assert.ok(!all.includes(booking.doorCode));
});
