// The words on the command line: the contract of the house, and the four commands for Mags. Real processes.
import assert from 'node:assert/strict';
import { readFileSync, readlinkSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { ending } from '../demo/demo.ts';
import { THINGS, afterward, before, ours } from '../demo/morning.ts';
import { bootTime } from '../src/attempt.ts';
import { Book } from '../src/book.ts';
import { RealHouse, daily, nap } from './real.ts';

const quiet = (from = '2027-02-16T12:00:00Z', speed = 1) => new RealHouse(from, speed), ok = { code: 0, says: { ok: true } };
const refused = async (h: RealHouse, ...words: string[]) => { const before = await h.list(), r = await h.tell(...words); assert.equal(r.code, 1, words.join(' ')); assert.equal(typeof r.says['error'], 'string'); assert.deepEqual(await h.list(), before, 'and it changes nothing'); return String(r.says['error']); };

test('add: kept as it is, with every extra field; the same again is fine, another one with this name is not', async () => {
  const h = quiet(), job = { ...daily('shot', 'dispenser', ['Biscuit', '3']), color: 'red', deep: { a: [1, null] } }; assert.deepEqual(await h.tell('add', JSON.stringify(job)), ok); assert.deepEqual(await h.tell('add', JSON.stringify({ when: job.when, deep: job.deep, color: 'red', args: job.args, machine: 'dispenser', id: 'shot' })), ok);
  assert.deepEqual((await h.list()).jobs, [{ ...job, next: '2027-02-16T13:00:00Z' }]); await refused(h, 'add', JSON.stringify({ ...job, args: ['Biscuit', '4'] }));
});
test('add: what makes no sense is refused with a reason', async () => {
  const h = quiet(), good = daily('ok', 'lamp', ['p', 'on']);
  await Promise.all(['', 'no json', '[]', 'null', '"x"', ...[{ id: 'Big' }, { id: '' }, { id: 'a'.repeat(41) }, { id: 'a b' }, { machine: 'nothing' }, { machine: '../clock' }, { args: 'p' }, { args: [1] }, { args: undefined }, { when: { every: 'day' } }, { when: { on: '2027-02-15', at: '07:00' } }, { when: { on: '2027-02-16', at: '06:00' } }, { care: { animal: 3 } }, { care: { quiet: ['21:00', '08:00'] } }, { care: { after: 'nobody' } }, { care: { colour: 'red' } }, { care: 'much' }].map(x => JSON.stringify({ ...good, ...x }))].map(async text => { const r = await h.tell('add', text); assert.equal(r.code, 1, text); assert.equal(typeof r.says['error'], 'string'); }));
  assert.deepEqual((await h.list()).jobs, []); assert.equal((await h.tell('dance')).code, 1); assert.equal((await h.tell()).code, 1);
});
test('cancel: gone at once, the name is free, and there is nothing to cancel twice', async () => { const h = quiet(); await h.tell('add', JSON.stringify(daily('a', 'lamp', ['p', 'on']))); assert.deepEqual(await h.tell('cancel', 'a'), ok); assert.deepEqual((await h.list()).jobs, []); await refused(h, 'cancel', 'a'); await refused(h, 'cancel', 'never-seen'); assert.deepEqual(await h.tell('add', JSON.stringify(daily('a', 'lamp', ['p', 'off']))), ok); });
test('every argument reaches the machine as it is, whatever is in it', async () => {
  const h = quiet('2027-02-16T12:59:50Z', 60), words = ['O\'Brien "the vet" $HOME `date` $(x) \\', 'two\nlines, ünïcode 🐈, --for tomorrow; rm -r nothing\t*  '];
  try { await h.add(daily('text', 'text', words)); h.start(); await h.until(() => h.diary().length > 0); assert.deepEqual(h.diary()[0]!.args, words); await h.settled(); assert.equal((await h.list()).runs[0]!.state, 'done'); } finally { h.end(); }
});
test('answer: the first one counts, the same one again is fine, the other one is told who was first', async () => {
  const h = quiet('2027-02-16T12:59:40Z', 60);
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.diary().length > 0); h.cut(); await nap(300); h.start();
    const q = await h.asks(); assert.ok(q); assert.equal(q.job, 'shot'); await refused(h, 'answer', q.id, 'maybe'); await refused(h, 'answer', 'q9999', 'yes');
    // Mags and Dale in the same tenth of a second
    const both = await Promise.all([h.tell('answer', q.id, 'yes', 'Mags'), h.tell('answer', q.id, 'no', 'Dale')]); assert.equal(both.filter(r => r.code === 0).length, 1); const yes = both[0]!.code === 0, late = both.find(r => r.code === 1)!; assert.match(String(late.says['error']), yes ? /Mags has already said yes/ : /Dale has already said no/);
    assert.deepEqual(await h.tell('answer', q.id, yes ? 'yes' : 'no', 'Mrs. Abernathy'), ok); assert.deepEqual((await h.list()).questions, []); assert.match(String((((await h.list()).runs[0]) as unknown as { note: string }).note), yes ? /Mags says yes/ : /Dale says no/);
  } finally { h.end(); }
});
test('hand: the shot that Mags gives at quarter to seven is left out, and the machine gives none', async () => {
  const h = quiet('2027-02-16T12:58:30Z', 60);
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); await h.add(daily('evening', 'dispenser', ['Biscuit', '2'], '19:00')); await refused(h, 'hand', 'evening', 'Mags'); const r = await h.tell('hand', 'shot', 'Mags'); assert.equal(r.code, 0); h.start(); await nap(3500);
    assert.deepEqual(h.diary(), []); const run = (await h.list()).runs[0]!; assert.equal(run.state, 'done'); assert.equal((run as unknown as { note: string }).note, 'Mags has done it by hand'); assert.equal((await h.list()).jobs.find(j => j.id === 'shot')!.next, '2027-02-17T13:00:00Z');
  } finally { h.end(); }
});
test('hand, a minute too late: no green tick, the bell, and what to do', async () => {
  const h = quiet('2027-02-16T12:59:40Z', 60);
  try {
    await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.start(); await h.until(() => h.diary().length > 0); await h.settled(); const r = await h.tell('hand', 'shot', 'Mags'); assert.match(String(r.says['warning']), /may have had two/);
    const list = await h.list(); assert.equal(list.runs[0]!.state, 'unsure'); assert.deepEqual(list.questions, []); assert.match(list.bell[0]!.text, /syrup/i); assert.deepEqual(await h.tell('heard'), ok); assert.deepEqual((await h.list()).bell, []);
  } finally { h.end(); }
});
test('change: another dose in one move, and gone: everything for Pepper, also the text that only has his name in it', async () => {
  const h = quiet(); for (const j of [daily('shot', 'dispenser', ['Pepper', '3'], '07:00', { care: { animal: 'Pepper' } }), daily('text', 'text', ['Odette', 'Pepper had a good night.'], '09:00'), daily('peppermint', 'text', ['Teddy', 'Peppermint is fine'], '09:00'), daily('biscuit', 'dispenser', ['Biscuit', '1'])]) await h.tell('add', JSON.stringify(j));
  assert.deepEqual(await h.tell('change', 'shot', JSON.stringify(daily('shot', 'dispenser', ['Pepper', '4'], '07:00', { care: { animal: 'Pepper' } }))), { code: 0, says: { ok: true, next: '2027-02-16T13:00:00Z' } }); assert.deepEqual((await h.list()).jobs.find(j => j.id === 'shot')!.args, ['Pepper', '4']); await refused(h, 'change', 'shot', JSON.stringify(daily('other', 'dispenser', ['Pepper', '4']))); await refused(h, 'change', 'nobody', JSON.stringify(daily('nobody', 'dispenser', ['Pepper', '4'])));
  assert.deepEqual(await h.tell('gone', 'pepper'), { code: 0, says: { ok: true, stopped: ['shot', 'text'] } }); assert.deepEqual((await h.list()).jobs.map(j => j.id), ['peppermint', 'biscuit']); await refused(h, 'gone', 'Pepper');
});
test('canceled while nobody was running: what had come by then is on the list as missed', async () => {
  const h = quiet('2027-02-16T12:59:00Z', 1); await h.tell('add', JSON.stringify(daily('shot', 'dispenser', ['Biscuit', '3']))); h.skip(3600_000); assert.deepEqual(await h.tell('cancel', 'shot'), ok); assert.deepEqual((await h.list()).runs, [{ job: 'shot', for: '2027-02-16T13:00:00Z', state: 'missed' }]);
});
test('nothing is written anywhere but into the folder of the house, and the diary of the house is never read', () => {
  for (const f of ['schedule', 'book', 'attempt', 'brain', 'when', 'policy']) assert.ok(!/HOUSE_DIARY|\.memory/.test(readFileSync(join(import.meta.dirname, '..', 'src', `${f}.ts`), 'utf8')), f);
});

test('the screen: drag the cut through every second. Ours never gives two shots, and never says "done" about something that did not happen', () => {
  const [shot, bowl, text, bill] = THINGS as [typeof THINGS[0], typeof THINGS[0], typeof THINGS[0], typeof THINGS[0]]; let twice = 0, lies = 0;
  for (let cut = -10; cut <= 40; cut++) for (const back of [60, 240, 1800, 3300, 3900, 10800]) for (const t of THINGS) {
    const o = ours(t!, { cut, back: cut + back }, null), n = o.acted.length, at = `${t!.id}, cut ${cut}, back after ${back}`;
    assert.ok(o.says !== 'done' || n > 0, at); assert.ok(o.says !== 'missed' || n === 0, at); if (t === shot || t === bowl || t === bill) assert.ok(n <= 1, at); if (t === text) assert.ok(n <= 2, at);
    if (t === shot) { assert.ok(o.acted.every(a => a <= 3600), at); if (afterward(t!, { cut, back: cut + back }).acted.length > 1) twice++; const b = before(t!, { cut, back: cut + back }); if (b.says === 'done' && b.acted.length === 0) lies++; }
  }
  assert.ok(twice > 0 && lies > 0, 'and the other two ways do both');
});
test('the screen, with an answer: what it says at the end is what the table shows', () => {
  const t = THINGS[0]!; let seen = 0;
  for (let cut = -10; cut <= 40; cut++) for (const back of [60, 240, 1800, 3300, 3900, 10800]) for (const answer of ['yes', 'no', 'by-hand'] as const) {
    const power = { cut, back: cut + back }, asked = ours(t, power, null); if (!asked.question) continue; seen++;
    const o = ours(t, power, answer), cap = asked.acted.length > 0, words = ending(answer, cap, o.acted), at = `cut ${cut}, back ${back}, ${answer}: ${words}`; if (answer === 'no') assert.equal(/gives it right away/.test(asked.question), o.acted.length > asked.acted.length, `the question says what a no does: ${at}`); assert.ok(!/NaN/.test(words), at);
    if (/One shot/.test(words)) assert.equal(o.acted.length, 1, at); if (/makes two/.test(words)) assert.equal(o.acted.length, 2, at); if (/Nothing is given now/.test(words)) { assert.equal(o.acted.length, 0, at); assert.equal(o.says, 'missed', at); assert.ok(o.bell, at); }
  }
  assert.ok(seen > 100);
});
test('written down, not begun, and canceled: the program itself takes the claim', async () => {
  for (const words of [['cancel', 'shot'], ['hand', 'shot', 'Mags'], ['gone', 'Biscuit']]) {
    const h = quiet('2027-02-16T12:59:00Z'), data = join(h.folder, 'data'); await h.add(daily('shot', 'dispenser', ['Biscuit', '3'])); h.skip(2 * 60_000);
    const book = new Book(data, 'America/Chicago', () => h.now()); book.write((brain, put, at) => { for (const c of brain.come(at)) put({ at, fact: 'came', job: c.job, for: c.for, paper: c.paper }); }); const [b] = book.begin([{ job: 1, for: Date.parse('2027-02-16T13:00:00Z') }], bootTime()); assert.ok(b);
    assert.equal((await h.tell(...words)).code, 0); assert.equal(readlinkSync(join(data, 'attempts', String(b.n), 'claim')), 'void', words[0]);
  }
});
