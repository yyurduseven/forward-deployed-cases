// What happens at the door: bad requests, through the real server.
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { join } from 'node:path';
import { isDay } from '../src/ask.ts';

let server: ChildProcess, url = '';
before(async () => {
  server = spawn('node', [join(import.meta.dirname, '..', 'src', 'server.ts')], { env: { ...process.env, PORT: '0', DB: ':memory:' } });
  url = await new Promise((ok, no) => {
    server.stdout!.on('data', (d: Buffer) => { const m = /http:\/\/localhost:\d+/.exec(String(d)); if (m) ok(m[0]); });
    server.on('exit', () => no(new Error('the server stopped')));
  });
});
after(() => { server.kill(); });

const post = async (method: string, body: string, type = 'application/json') => {
  const r = await fetch(`${url}/api/${method}`, { method: 'POST', body, headers: { 'content-type': type } });
  return { status: r.status, body: await r.json() as { error?: string; sent?: number; refund?: unknown } };
};
const today = new Date().toISOString().slice(0, 10);
const good = { request: 'q', order: '4101', by: 'Lea', reported: today, neverCame: false, harms: { '4101-1': 'died' } };
const ask = (o: object) => JSON.stringify([{ ...good, request: 'q' + Math.random(), ...o }]);
const sent = async () => (await post('company', '["4101"]')).body.sent;

test('nothing that is not a clear request gets money', async () => {
  const bad: [string, string][] = [
    ['an unknown harm', ask({ harms: { '4101-1': 'exploded' } })],
    ['a harm that is a list', ask({ harms: { '4101-1': ['died'] } })],
    ['a day with a letter behind it', ask({ reported: `${today}x` })],
    ['a day that does not exist', ask({ reported: '2026-02-30' })],
    ['no day', ask({ reported: '' })],
    ['no harms', ask({ harms: null })],
    ['no request number', ask({ request: undefined })],
    ['a number as request', ask({ request: 7 })],
    ['a unit of another order', ask({ harms: { '4102-1': 'died' } })],
  ];
  for (const [what, body] of bad) {
    const r = await post('refund', body);
    assert.equal(r.status, 409, what);
    assert.ok(r.body.error && !/Something went wrong/.test(r.body.error), `${what} is explained`);
  }
  assert.equal((await post('refund', '')).status, 400);
  assert.equal((await post('refund', '{')).status, 400);
  assert.equal(await sent(), 0);
});

test('another website cannot press the button', async () => {
  assert.equal((await post('refund', ask({}), 'text/plain')).status, 415);
  assert.equal(await sent(), 0);
});

test('only the listed methods can be called', async () => {
  for (const m of ['constructor', 'desk', 'card', '__proto__']) assert.equal((await post(m, '[]')).status, 404, m);
});

test('a good request still works', async () => {
  assert.equal((await post('refund', JSON.stringify([good]))).status, 200);
  assert.equal(await sent(), 1900);
});

test('a day is a real day', () => {
  assert.ok(isDay('2028-02-29'));
  for (const x of ['2026', '2026-12', '2026-02-29', '2026-3-5', '2026-13-01', 'yesterday', null, 20260306]) assert.ok(!isDay(x), String(x));
});
