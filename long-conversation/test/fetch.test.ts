// Reading a conversation from a message system that misbehaves.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchAll, readPage, warning } from '../src/fetch.ts';
import { StandIn, type Faults, type Source } from '../src/source.ts';
import type { Message } from '../src/types.ts';

const talk = (n: number): Message[] => Array.from({ length: n }, (_, i) => ({ n: i + 1, id: `m${i + 1}`, at: new Date(Date.UTC(2026, 0, 1 + i, 9)).toISOString(), from: 'Nadia (tenant)', text: `message ${i + 1}` }));
const waits: number[] = [], wait = async (ms: number) => { waits.push(ms); };
const read = (n: number, faults: Faults = {}, size = 10) => { const s = new StandIn(talk(n), size, faults); return fetchAll(s, { wait }).then(r => ({ ...r, calls: s.calls })); };
const numbers = (r: { messages: Message[] }) => r.messages.map(m => m.n);
const all = (n: number) => Array.from({ length: n }, (_, i) => i + 1);

test('everything arrives, in order, and the numbers prove it', async () => {
  const r = await read(95);
  assert.deepEqual(numbers(r), all(95));
  assert.equal(r.complete, true);
  assert.deepEqual(warning(r), []);
});

test('a page that fails is asked for again, with longer and longer pauses', async () => {
  waits.length = 0;
  const r = await read(95, { fails: { 3: 3 } });
  assert.equal(r.complete, true);
  assert.deepEqual(waits, [200, 400, 800]);
  assert.match(r.log.join(), /Page 3 worked at try 4/);
});

test('after five tries a page is given up, and its messages are fetched by number', async () => {
  const r = await read(95, { fails: { 3: Infinity } });
  assert.deepEqual(numbers(r), all(95));
  assert.match(r.log.join(), /Page 3 failed 5 times/);
  assert.match(r.log.join(), /75 missing messages fetched by number/);
});

test('half a page is not used', async () => {
  const r = await read(95, { broken: { 2: 1 } });
  assert.deepEqual(numbers(r), all(95));
  assert.throws(() => readPage({ messages: [{ n: 1, id: 'm1', at: '2026-01-01T09:00:00Z', from: 'x' }], next: null }), /broken/);
  assert.throws(() => readPage({ messages: 'no', next: null }), /not a page/);
  assert.throws(() => readPage({ messages: [], next: 7 as unknown as string }), /pointer/);
  assert.throws(() => readPage({ messages: [{ n: 0, id: 'm1', at: '2026-01-01T09:00:00Z', from: 'x', text: '' }], next: null }), /broken/);
  assert.throws(() => readPage({ messages: [{ n: 1, id: 'm1', at: 'yesterday', from: 'x', text: '' }], next: null }), /broken/);
});

test('pages that run in a circle, or never end, are left', async () => {
  const circle = await read(95, { end: 'circle' }), never = await read(95, { end: 'never' });
  assert.deepEqual(numbers(circle), all(95));
  assert.match(circle.log.join(), /circle/);
  assert.deepEqual(numbers(never), all(95));
  assert.match(never.log.join(), /nothing new/);
  assert.ok(circle.calls < 20 && never.calls < 20, `${circle.calls} and ${never.calls} calls`);
});

test('a message that comes twice counts once, and the newer text wins', async () => {
  const r = await read(95, { overlap: 4 });
  assert.deepEqual(numbers(r), all(95));
  assert.match(r.log.join(), /36 messages came twice/);
  const old = talk(3), edited = { ...old[1]!, text: 'edited', edited: '2026-02-01T00:00:00Z' };
  const pages: Record<string, { messages: Message[]; next: string | null }> = { '': { messages: old, next: 'b' }, b: { messages: [edited], next: 'c' }, c: { messages: [old[1]!], next: null } };
  const source: Source = { newest: async () => 3, page: async c => pages[c ?? '']!, from: async () => ({ messages: [], next: null }) };
  assert.equal((await fetchAll(source, { wait })).messages[1]!.text, 'edited');
});

test('messages missing in the middle are named by day, though the first and the last are right', async () => {
  const r = await read(95, { gone: [[31, 40]] });
  assert.equal(r.messages[0]!.n, 1);
  assert.equal(r.messages.at(-1)!.n, 95);
  assert.equal(r.complete, false);
  assert.deepEqual(warning(r), ['10 messages are missing, between 30 January 2026 and 10 February 2026.']);
});

test('messages missing at the end or at the beginning are named too', async () => {
  assert.deepEqual(warning(await read(95, { gone: [[95, 95]] })), ['1 message is missing after 4 April 2026, up to now.']);
  assert.deepEqual(warning(await read(95, { gone: [[1, 2]] })), ['2 messages are missing, from the beginning to 3 January 2026.']);
});

test('what the pages leave out is asked for by number', async () => {
  const r = await read(95, { skipped: [[12, 14], [50, 71]] });
  assert.deepEqual(numbers(r), all(95));
  assert.match(r.log.join(), /25 missing messages fetched by number/);
});

test('what lies behind a gap is fetched, even if the page after the gap never arrives', async () => {
  const r = await read(95, { gone: [[31, 55]], fails: { 6: Infinity } }, 10);
  assert.deepEqual(r.holes.map(h => [h.from, h.to]), [[31, 55]]);
  assert.equal(r.messages.length, 70);
});

test('five hundred random mixtures of faults: nothing that exists is missing, and "complete" is always true', async () => {
  let seed = 11;
  const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff, int = (n: number) => Math.floor(rnd() * n);
  for (let k = 0; k < 500; k++) {
    const n = 1 + int(200), size = 1 + int(40), pages = Math.ceil(n / size), f: Faults = {};
    if (rnd() < .5) f.fails = { [1 + int(pages)]: rnd() < .5 ? Infinity : 1 + int(6) };
    if (rnd() < .5) f.broken = { [1 + int(pages)]: rnd() < .3 ? Infinity : 1 + int(6) };
    if (rnd() < .5) { const a = 1 + int(n); f.gone = [[a, a + int(30)]]; }
    if (rnd() < .5) { const a = 1 + int(n); f.skipped = [[a, a + int(90)]]; }
    if (rnd() < .5) f.overlap = int(size);
    if (rnd() < .5) f.end = rnd() < .5 ? 'circle' : 'never';
    const r = await read(n, f, size), there = all(n).filter(x => !(f.gone ?? []).some(([a, b]) => x >= a && x <= b));
    assert.deepEqual(numbers(r), there, JSON.stringify({ n, size, f }));
    assert.equal(r.complete, there.length === n);
  }
});

test('messages that arrive while we read are read too', async () => {
  const r = await read(65, { late: 6 });
  assert.deepEqual(numbers(r), all(65));
  const full = talk(12);
  let asked = 0;
  const source: Source = { newest: async () => (asked++ ? 12 : 10), page: async () => ({ messages: full.slice(0, 10), next: null }), from: async n => ({ messages: full.slice(n - 1), next: null }) };
  const late = await fetchAll(source, { wait });
  assert.deepEqual(numbers(late), all(12));
  assert.match(late.log.join(), /2 new messages arrived/);
});

test('if the system never says how many there are, nothing is called complete', async () => {
  const source: Source = { newest: async () => { throw new Error('no'); }, page: async () => ({ messages: talk(5), next: null }), from: async () => ({ messages: [], next: null }) };
  const r = await fetchAll(source, { wait });
  assert.equal(r.messages.length, 5);
  assert.equal(r.complete, false);
  assert.match(warning(r)[0]!, /nobody knows/);
});

test('a newest number that makes no sense proves nothing', async () => {
  for (const answer of [undefined, NaN, 0, -1, 4.5, '95'] as unknown as number[]) {
    const source: Source = { newest: async () => answer, page: async () => ({ messages: talk(12), next: null }), from: async () => ({ messages: [], next: null }) };
    const r = await fetchAll(source, { wait });
    assert.equal(r.messages.length, 12);
    assert.equal(r.complete, false, String(answer));
  }
});

test('the newest number has to be known at the end, not only at the beginning', async () => {
  let asked = 0;
  const source: Source = { newest: async () => { if (asked++) throw new Error('down'); return 5; }, page: async () => ({ messages: talk(5), next: null }), from: async () => ({ messages: [], next: null }) };
  assert.equal((await fetchAll(source, { wait })).complete, false);
});

test('no answer at all is a failure too', async () => {
  const never = () => new Promise<never>(() => {}), full = new StandIn(talk(30), 10);
  let hung = 0;
  const source: Source = { newest: () => full.newest(), page: c => (hung++ < 2 ? never() : full.page(c)), from: n => full.from(n) };
  const r = await fetchAll(source, { wait, patience: 5 });
  assert.equal(r.complete, true);
  assert.match(r.log.join(), /Page 1 worked at try 3/);
});

test('it never asks for ever: a wild newest number, or a system that answers no question by number', async () => {
  let calls = 0;
  const full = talk(30), base = { page: async () => { calls++; return { messages: full.filter(m => m.n % 2), next: null }; } };
  const wild = await fetchAll({ ...base, newest: async () => 1_000_000, from: async () => { calls++; return { messages: [], next: null }; } }, { wait, most: 200 });
  assert.ok(calls <= 200, String(calls));
  assert.equal(wild.complete, false);
  assert.match(wild.log.join(), /stopped after 200 requests/);
  calls = 0; waits.length = 0;
  const deaf = await fetchAll({ ...base, newest: async () => 30, from: async () => { calls++; throw new Error('no'); } }, { wait });
  assert.ok(calls <= 16, String(calls));
  assert.equal(deaf.holes.length, 15);
  assert.match(deaf.log.join(), /stopped asking/);
});

test('if nothing works at all, the result is empty and says so', async () => {
  const no = async () => { throw new Error('down'); };
  const r = await fetchAll({ newest: no, page: no, from: no }, { wait });
  assert.equal(r.messages.length, 0);
  assert.equal(r.complete, false);
  assert.equal(r.newest, null);
  assert.equal(warning(r).length, 1);
});
