// The part that decides: the rules of the house, and what Mags told us. Facts go in by hand, second by second.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Brain } from '../src/brain.ts';
import type { Doing, Fact, House } from '../src/brain.ts';
import type { Night } from '../world/types.ts';
import { pretend } from './pretend.ts';
import { daily } from './real.ts';

const Z = 'America/Chicago', SEVEN = Date.parse('2027-02-16T13:00:00Z'), MIN = 60_000;
/** `at` is in minutes after seven in the morning. */
function house(...jobs: House[]) {
  const b = new Brain(Z); let n = 0; const ms = (at: number) => SEVEN + Math.round(at * MIN);
  const put = (at: number, f: object): number => { b.read(++n, { at: ms(at), ...f } as Fact); return n; };
  for (const job of jobs) put(-24 * 60 + 30, { fact: 'added', job });
  /** Writes down what has come, and says what else is to do. */
  const todo = (at: number, awake = 0): Exclude<Doing, { do: 'write down' }>[] => { for (const d of b.come(ms(at))) put(at, { fact: 'came', job: d.job, for: d.for, paper: d.paper }); return b.todo(ms(at), () => awake * MIN).filter(d => d.do !== 'write down'); };
  const starts = (at: number): string[] => todo(at).flatMap(d => (d.do === 'start' ? [d.run.what.id] : []));
  const run = (id: string, at = 0) => b.runs.find(r => r.what.id === id && r.for === ms(at))!;
  const begin = (id: string, at: number, due = 0): number => { assert.ok(starts(at).includes(id), `${id} may start at ${at}`); const r = run(id, due); return put(at, { fact: 'begun', job: r.kept.n, for: r.for, until: 0, boot: '' }); };
  const end = (t: number, at: number, code: number | 'never' | 'nobody knows') => put(at, { fact: 'ended', try: t, code });
  const state = (id: string, at: number, due = 0) => b.state(run(id, due), ms(at));
  return { b, put, todo, starts, run, begin, end, state, ms, bell: (at: number) => b.bell(ms(at)).map(x => x.text), question: (id: string, at: number) => b.question(run(id), ms(at)) };
}
const shot = (more: Partial<House> = {}) => daily('shot', 'dispenser', ['Biscuit', '3'], '07:00', more);

test('insulin: worth it for an hour, and the hour is for the act', () => {
  const h = house(shot()); assert.deepEqual(h.starts(0), ['shot']); assert.deepEqual(h.starts(59.4), ['shot']); assert.deepEqual(h.starts(59.6), []); assert.equal(h.state('shot', 59.6), 'missed'); assert.match(h.bell(60)[0]!, /no insulin was given/);
});
test('insulin: nobody knows, so nothing is given and a person is asked, with name, hour and place', () => {
  const h = house(shot()), t = h.begin('shot', 0); h.end(t, 4, 'nobody knows'); assert.deepEqual(h.todo(5), []); assert.equal(h.state('shot', 5), 'unsure');
  const text = h.b.list(h.ms(5)).questions[0]!.text; assert.match(text, /^Biscuit, 7:00 in the morning/); assert.match(text, /drawer under the dispenser for a cap with a 7/); assert.equal(h.bell(5).length, 1);
});
test('insulin: "yes" ends it, "no" gives it, and "no" after the hour gives nothing', () => {
  for (const [yes, at, state, starts] of [[true, 5, 'done', []], [false, 5, 'waiting', ['shot']], [false, 61, 'missed', []]] as const) { const h = house(shot()), t = h.begin('shot', 0); h.end(t, 4, 137); h.put(at, { fact: 'answered', try: t, yes, who: 'Dale' }); assert.equal(h.state('shot', at), state); assert.deepEqual(h.starts(at), starts); assert.equal(h.question('shot', at), null); }
});
test('a question is open for twelve hours, and then the list still says that nobody knows', () => {
  const h = house(shot()), t = h.begin('shot', 0); h.end(t, 4, 'nobody knows'); assert.ok(h.question('shot', 4 + 719)); assert.equal(h.question('shot', 4 + 721), null); assert.equal(h.state('shot', 4 + 721), 'unsure'); assert.deepEqual(h.todo(4 + 725), []);
});
test('an attempt that never began is no reason to ask anybody', () => { const h = house(shot()), t = h.begin('shot', 0); h.end(t, 4, 'never'); assert.equal(h.question('shot', 4), null); assert.deepEqual(h.starts(4), ['shot']); });
test('food: the feeder is asked, and believed', () => {
  for (const did of [true, false]) { const h = house(daily('bowl', 'feeder', ['Clover', '400'])), t = h.begin('bowl', 0); h.end(t, 1, 7); assert.deepEqual(h.todo(1).map(d => d.do), ['look']); h.put(1, { fact: 'looked', try: t, did }); assert.equal(h.state('bowl', 2), did ? 'done' : 'waiting'); assert.deepEqual(h.starts(2), did ? [] : ['bowl']); }
});
test('a text: once more, and never a third time', () => {
  const h = house(daily('text', 'text', ['Odette', 'fine'])); h.end(h.begin('text', 0), 1, 7); h.end(h.begin('text', 1.2), 2, 7); assert.deepEqual(h.todo(3), []); assert.equal(h.state('text', 3), 'unsure'); assert.deepEqual(h.b.list(h.ms(3)).questions, []); assert.deepEqual(h.bell(3), []);
  const again = house(daily('text', 'text', ['Odette', 'fine'])); again.end(again.begin('text', 0), 1, 7); again.end(again.begin('text', 1.2), 2, 4); assert.deepEqual(again.starts(3), ['text'], 'the second one did not go out for certain');
});
test('an invoice: again with the same key, and "seen before" means that it is done', () => { const h = house(daily('bill', 'invoice', ['Harlan', '640'])); h.end(h.begin('bill', 0), 1, 7); h.end(h.begin('bill', 1.2), 2, 9); assert.equal(h.state('bill', 3), 'done'); assert.deepEqual(house(daily('bill', 'invoice', ['Harlan', '640'])).starts(60 * 24 * 40).length > 30, true, 'never too late'); });
test('water again and again, for six hours', () => { const h = house(daily('water', 'pump', ['trough', '12'])); let at = 0; for (let i = 0; i < 4; i++) { h.end(h.begin('water', at), at + 2, 137); at += 2.2; } assert.equal(h.state('water', at), 'waiting'); assert.equal(h.state('water', 361), 'unsure'); });
test('a machine that we do not know: rather not at all than twice', () => { const h = house(daily('x', 'thing', ['a'])); h.end(h.begin('x', 0), 1, 7); assert.deepEqual(h.todo(2), []); assert.equal(h.state('x', 2), 'unsure'); });
test('a machine says "I did not do it": another try after ten seconds, later more slowly', () => {
  const h = house(shot()); h.end(h.begin('shot', 0), 0.5, 4); assert.deepEqual(h.starts(0.55), []); assert.deepEqual(h.starts(0.7), ['shot']); let at = 0.7; for (let i = 0; i < 4; i++) { h.end(h.begin('shot', at), at + 0.5, 4); at += 1.6; } h.end(h.begin('shot', at), at + 0.5, 4); assert.deepEqual(h.starts(at + 1), []); assert.deepEqual(h.starts(at + 1.6), ['shot']);
});
test('a lamp: only the newest time counts, whichever job it belongs to, and on paper 2:50 is after 2:10', () => {
  const h = house(daily('on', 'lamp', ['pen-2', 'on'], '05:00'), daily('off', 'lamp', ['pen-2', 'off'], '06:00'), daily('other', 'lamp', ['pen-3', 'on'], '05:30')); assert.deepEqual(h.starts(0).sort(), ['off', 'other']); assert.equal(h.b.state(h.run('on', -120), h.ms(0)), 'missed');
  const b = new Brain(Z), jobs = [daily('off', 'lamp', ['p', 'off'], '02:50'), daily('on', 'lamp', ['p', 'on'], '02:10')], at = Date.parse('2027-03-14T08:00:30Z'); jobs.forEach((job, i) => b.read(i + 1, { at: at - 3600_000, fact: 'added', job })); b.come(at).forEach((d, i) => b.read(i + 3, { at, fact: 'came', job: d.job, for: d.for, paper: d.paper }));
  assert.deepEqual(b.todo(at, () => 0).flatMap(d => (d.do === 'start' ? [d.run.what.id] : [])), ['off']);
});
test('a door: the old machine is stopped first, and only then the new one starts', () => {
  const h = house(daily('open', 'door', ['yard', 'open'], '06:59'), daily('close', 'door', ['yard', 'close'])), t = h.begin('open', -1, -1); assert.deepEqual(h.todo(0).map(d => d.do), ['stop']); h.end(t, 0.1, 137); assert.deepEqual(h.starts(0.1), ['close']); assert.equal(h.b.state(h.run('open', -1), h.ms(1)), 'unsure');
});
test('a machine that has not answered for two minutes is stopped, but only if we were awake in these minutes', () => { const h = house(shot()); h.begin('shot', 0); assert.deepEqual(h.todo(100, 1.9), []); assert.deepEqual(h.todo(100, 2.1).map(d => d.do), ['stop']); });
test('canceled: nothing new begins, what came stays on the list', () => {
  const h = house(shot()); h.todo(0); h.put(0.1, { fact: 'canceled', job: 1, by: 'cancel' }); assert.deepEqual(h.todo(0.2), []); assert.equal(h.state('shot', 1), 'missed'); assert.deepEqual(h.b.list(h.ms(1)).jobs, []);
  const g = house(shot()), t = g.begin('shot', 0); g.put(0.1, { fact: 'canceled', job: 1, by: 'cancel' }); g.end(t, 1, 'nobody knows'); assert.ok(g.question('shot', 2), 'he may have had it, so somebody has to look'); g.put(3, { fact: 'answered', try: t, yes: false, who: 'Dale' }); assert.equal(g.state('shot', 3), 'missed'); assert.deepEqual(g.todo(3), []);
});

// ---- what is in no rule of the house, only in what Mags said

const bowl = daily('bowl', 'feeder', ['Biscuit', '140'], '06:30'), fed = () => house(bowl, shot({ care: { after: 'bowl' } }));
test('no shot on an empty stomach, and the bell rings', () => { const h = fed(); h.end(h.begin('bowl', -30, -30), -29, 4); assert.ok(!h.starts(2).includes('shot')); assert.match(h.bell(2).join(), /held back/); assert.equal(h.state('shot', 60), 'missed'); });
test('a good day: bowl at 6:30, shot at 7:00', () => { const h = fed(); h.end(h.begin('bowl', -30, -30), -29.6, 0); assert.deepEqual(h.starts(0), ['shot']); assert.deepEqual(h.bell(2), []); });
test('the bowl comes at 7:25: the shot waits until it has settled, 7:54. The bowl comes at 7:45: too late', () => {
  const h = fed(), t = h.begin('bowl', 24.8, -30); h.end(t, 25, 0); assert.deepEqual(h.starts(26), []); assert.deepEqual(h.starts(53.5), []); assert.deepEqual(h.starts(54), ['shot']); assert.match(h.b.note(h.run('shot'), h.ms(30))!, /7:54/);
  const g = fed(), u = g.begin('bowl', 44.8, -30); g.end(u, 45, 0); for (let at = 45; at < 80; at++) assert.deepEqual(g.starts(at), []); assert.equal(g.state('shot', 60), 'missed');
});
test('the bowl of yesterday does not count, and a bowl that somebody filled by hand does', () => {
  const h = house(daily('bowl', 'feeder', ['Biscuit', '140'], '18:30'), shot({ care: { after: 'bowl' } })); h.todo(-12 * 60 - 29); const r = h.b.runs[0]; if (r) h.put(-12 * 60 - 28, { fact: 'by-hand', job: r.kept.n, for: r.for, who: 'Mags', twice: false }); for (const at of [0, 5, 30]) assert.deepEqual(h.starts(at), []);
  const g = fed(); g.todo(-30); g.put(-28, { fact: 'by-hand', job: 1, for: g.ms(-30), who: 'Mags', twice: false }); assert.deepEqual(g.starts(2), ['shot']);
});
test('given by hand: this one is left out, and only this one', () => { const h = house(shot()); h.put(-15, { fact: 'came', job: 1, for: h.ms(0), paper: '2027-02-16T07:00' }); h.put(-15, { fact: 'by-hand', job: 1, for: h.ms(0), who: 'Mags', twice: false }); assert.deepEqual(h.todo(0), []); assert.equal(h.state('shot', 1), 'done'); assert.deepEqual(h.starts(24 * 60), ['shot']); });
test('given by hand while the machine is at it: it is stopped, "may have had two", the bell, and no question', () => {
  const h = house(shot()), t = h.begin('shot', 0); h.put(0.05, { fact: 'by-hand', job: 1, for: h.ms(0), who: 'Mags', twice: true }); assert.deepEqual(h.todo(0.06).map(d => d.do), ['stop']); h.end(t, 0.1, 137);
  assert.equal(h.state('shot', 1), 'unsure'); assert.equal(h.question('shot', 1), null); assert.match(h.b.note(h.run('shot'), h.ms(1))!, /may have had two/); assert.match(h.bell(1)[0]!, /syrup/i); assert.deepEqual(h.todo(2), []);
});
test('no text at night: it waits until eight, and the quiet hours do not count', () => {
  const h = house(daily('text', 'text', ['Odette', 'ate all her supper'], '19:30', { care: { quiet: ['21:00', '08:00'] } })), due = 12.5 * 60 - 24 * 60; assert.deepEqual(h.starts(due), ['text']); assert.deepEqual(h.starts(-5 * 60), [], 'two in the morning'); assert.deepEqual(h.starts(59), []); assert.deepEqual(h.starts(60), ['text']); assert.deepEqual(h.starts(11 * 60), ['text']); assert.deepEqual(h.starts(12 * 60), []);
});
test('good-bye: everything stops, no bell, and an open question is closed without a tick', () => { const h = house(shot()), t = h.begin('shot', 0); h.end(t, 4, 'nobody knows'); h.put(5, { fact: 'canceled', job: 1, by: 'gone' }); assert.equal(h.question('shot', 5), null); assert.deepEqual(h.bell(5), []); assert.equal(h.state('shot', 5), 'unsure'); });
test('a new dose: a shot that has not begun is given in the new way, and one that is under way is not', () => {
  const to = { ...shot(), args: ['Biscuit', '4'] }, change = (h: ReturnType<typeof house>, at: number) => h.put(at, { fact: 'changed', job: 1, to, upTo: h.ms(at), keep: null }), doses = (h: ReturnType<typeof house>, at: number) => h.todo(at).flatMap(d => (d.do === 'start' ? [d.run.what.args[1]] : []));
  const a = house(shot()); a.todo(0); change(a, 0.01); assert.deepEqual(doses(a, 0.02), ['4']);
  const b = house(shot()), t = b.begin('shot', 0); change(b, 0.1); b.end(t, 1, 'nobody knows'); assert.deepEqual(doses(b, 2), []); b.put(3, { fact: 'answered', try: t, yes: false, who: 'Dale' }); assert.deepEqual(doses(b, 3.01), ['4'], 'the old one has not gone in, so the new one counts');
  const c = house(shot()), u = c.begin('shot', 0); change(c, 0.1); c.end(u, 1, 0); assert.equal(c.run('shot').what.args[1], '3', 'what was given was given'); assert.deepEqual(doses(c, 2), []); assert.deepEqual(doses(c, 24 * 60), ['4']);
});
test('the bell: for a door that is open at eleven at night, not at nine, not for food, not for a lamp, and not after somebody has heard it', () => {
  const h = house(daily('close', 'door', ['yard', 'close'], '20:00'), daily('bowl', 'feeder', ['Clover', '1'], '20:00'), daily('lamp', 'lamp', ['pen', 'on'], '20:00')); const eight = 13 * 60 - 24 * 60; h.todo(eight);
  assert.deepEqual(h.bell(eight + 60), []); assert.deepEqual(h.bell(eight + 181), ['The yard door is still open']); h.put(eight + 182, { fact: 'heard' }); assert.deepEqual(h.bell(eight + 183), []);
});

test('three hundred nights in which the scheduler dies, the power goes and jobs are canceled: the referee finds nothing', () => {
  const night = JSON.parse(readFileSync(new URL('../world/jobs/busy-night.json', import.meta.url), 'utf8')) as Night;
  for (let seed = 1; seed <= 300; seed++) assert.deepEqual(pretend(seed, night.jobs, Date.parse(night.from), Date.parse(night.to), { kills: seed % 4, cuts: seed % 3, answers: seed % 2 === 0, cancels: seed % 5 === 0 ? 3 : 0 }), [], `night ${seed}`);
});
