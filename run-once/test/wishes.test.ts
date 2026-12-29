// What people want from the list, second by second: the places where two wishes, or a wish and a machine, get in each other's way.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Brain } from '../src/brain.ts';
import type { Fact, House } from '../src/brain.ts';
import * as wishes from '../src/wishes.ts';
import type { Pen } from '../src/wishes.ts';
import type { Night } from '../world/types.ts';
import { pretend, withCare } from './pretend.ts';
import { daily } from './real.ts';

const SEVEN = Date.parse('2027-02-16T13:00:00Z'), MIN = 60_000, ms = (at: number): number => SEVEN + Math.round(at * MIN);
/** `at` is in minutes after seven in the morning. Every wish may start with what has come. */
function house(...jobs: House[]) {
  const brain = new Brain('America/Chicago'); let n = 0; const put = (f: Fact): number => { brain.read(++n, f); return n; }, back: number[] = [];
  const pen = (at: number): Pen => ({ brain, at: ms(at), put, machine: () => true, takeBack: t => { back.push(t.n); return true; } }), starts = (at: number): string[] => { wishes.writeDown(pen(at)); return brain.todo(ms(at), () => 0).flatMap(d => (d.do === 'start' ? [`${d.run.what.id} ${d.run.what.args[1]}`] : [])); };
  for (const j of jobs) wishes.add(pen(-24 * 60 + 90), JSON.stringify(j));
  const run = (id: string, at = 0) => brain.runs.find(r => r.what.id === id && r.for === ms(at))!;
  const begin = (id: string, at: number, due = 0): number => { assert.ok(starts(at).some(s => s.startsWith(id)), `${id} may start at ${at}`); return put({ at: ms(at), fact: 'begun', job: run(id, due).kept.n, for: ms(due), until: 0, boot: 0 }); }, end = (t: number, at: number, code: number | 'nobody knows') => put({ at: ms(at), fact: 'ended', try: t, code });
  return { brain, pen, put, starts, begin, end, back, run, list: (at: number, pulse?: number) => brain.list(ms(at), pulse === undefined ? undefined : ms(pulse)), change: (at: number, j: House) => wishes.change(pen(at), j.id, JSON.stringify(j)) };
}
const shot = (units = '3', at = '07:00', care: House['care'] = {}): House => daily('shot', 'dispenser', ['Pepper', units], at, { care: { animal: 'Pepper', ...care } }), BOWL = daily('bowl', 'feeder', ['Pepper', '140'], '06:30', { care: { animal: 'Pepper' } }), no = (what: () => unknown, why: RegExp) => assert.throws(what, (e: Error) => e instanceof wishes.No && why.test(e.message));

test('given by hand at 6:45, then a new dose at 6:49: the machine gives nothing at 7:00, and the list has one line', () => {
  const h = house(shot()); wishes.hand(h.pen(-15), 'shot', 'Mags'); assert.equal(h.change(-11, shot('4'))['next'], '2027-02-17T13:00:00Z'); for (const at of [0, 1, 30]) assert.deepEqual(h.starts(at), []); assert.equal(h.list(1).runs.filter(r => r.for === '2027-02-16T13:00:00Z').length, 1); assert.deepEqual(h.starts(24 * 60), ['shot 4']);
});
test('a changed job is still the same job: cancel and gone reach what has come before', () => {
  const h = house(BOWL, shot('3', '07:00', { after: 'bowl' })); h.starts(1); h.change(2, shot('4', '07:00', { after: 'bowl' })); wishes.cancel(h.pen(3), 'shot'); h.end(h.begin('bowl', 4, -30), 4.5, 0); for (let at = 5; at < 60; at++) assert.deepEqual(h.starts(at), []);
  const g = house(shot()); g.end(g.begin('shot', 0), 1, 'nobody knows'); g.change(2, shot('4')); wishes.gone(g.pen(3), 'Pepper'); assert.deepEqual(g.list(4).questions, []); assert.deepEqual(g.list(4).bell, []); no(() => wishes.answer(g.pen(5), 'q3', 'no', 'Dale'), /no such question/);
});
test('canceled first and gone later: the question about him is closed, too', () => { const h = house(shot()); h.end(h.begin('shot', 0), 1, 'nobody knows'); wishes.cancel(h.pen(2), 'shot'); assert.equal(h.list(3).questions.length, 1); assert.deepEqual(wishes.gone(h.pen(4), 'pepper')['stopped'], ['shot']); assert.deepEqual(h.list(5).questions, []); });
test('a job for one day came while nobody was at work: its name is not free, and cancel stops it', () => {
  const once = (units: string, on: string): House => ({ id: 'once', machine: 'dispenser', args: ['Pepper', units], when: { on, at: '07:00' } }), h = house(once('3', '2027-02-16')); no(() => wishes.add(h.pen(5), JSON.stringify(once('4', '2027-02-17'))), /another job/); wishes.cancel(h.pen(6), 'once'); assert.deepEqual(h.starts(7), []);
});
test('the hour moves later on a day on which he has had his shot: the next one is tomorrow', () => { const h = house(shot()); h.end(h.begin('shot', 0), 1, 0); assert.equal(h.change(10, shot('3', '07:30'))['next'], '2027-02-17T13:30:00Z'); assert.deepEqual(h.starts(31), []); });
test('the hour moves to one that is over today: the old one still comes, with the new dose, and tomorrow the new hour', () => {
  const h = house(shot('3', '07:30')); assert.equal(h.change(10, shot('4', '07:00'))['next'], '2027-02-16T13:30:00Z'); assert.deepEqual(h.starts(20), []); assert.deepEqual(h.starts(30), ['shot 4']); h.end(h.begin('shot', 30, 30), 31, 0); assert.equal(h.list(32).jobs[0]!.next, '2027-02-17T13:00:00Z');
});
test('one shot a day, wherever the hour moves and whenever, also around midnight and on the first of a month', () => {
  for (const from of ['07:00', '00:10', '23:50']) for (const to of ['06:20', '07:40', '00:30', '23:30']) for (let at = -420; at < 1100; at += 45) {
    const h = house(shot('3', from)), done = new Map<string, number>(); for (let t = -24 * 60 + 90, changed = false; t < 3 * 1440; t += 5) { if (!changed && t >= at) { h.change(t, shot('4', to)); changed = true; } for (const s of h.starts(t)) { assert.ok(s); const r = h.brain.runs.find(r => h.brain.startable(r, ms(t)) !== null)!, d = r.paper.slice(0, 10); done.set(d, (done.get(d) ?? 0) + 1); h.end(h.put({ at: ms(t), fact: 'begun', job: r.kept.n, for: r.for, until: 0, boot: 0 }), t + 1, 0); } }
    const days = [...done.keys()].sort(); assert.ok([...done.values()].every(x => x === 1), `${from} to ${to} at ${at}: ${JSON.stringify([...done])}`); for (let i = 1; i < days.length; i++) assert.equal(Date.parse(days[i]!) - Date.parse(days[i - 1]!), 86400_000, `${from} to ${to} at ${at}: ${days}`);
  }
});
test('two people have given it, and both say so: "may have had two", and the bell', () => { const h = house(shot()); wishes.hand(h.pen(-15), 'shot', 'Mags'); assert.equal(wishes.hand(h.pen(-14), 'shot', 'Mags')['warning'], undefined, 'the same person twice is the same shot'); assert.match(String(wishes.hand(h.pen(-10), 'shot', 'Dale')['warning']), /may have had two: Mags and Dale by hand/); assert.equal(h.list(1).runs.at(-1)!.state, 'unsure'); assert.match(h.list(1).bell[0]!.text, /Syrup/); });
test('no cap in the drawer, so Dale gives it himself and says by-hand: the machine gives nothing', () => { const h = house(shot()), t = h.begin('shot', 0); h.end(t, 1, 'nobody knows'); assert.match(h.list(2).questions[0]!.text, /If you say no, the machine gives it right away.*say by-hand/); assert.deepEqual(wishes.answer(h.pen(3), `q${t}`, 'by-hand', 'Dale'), { ok: true }); assert.deepEqual(h.starts(3), []); assert.equal(h.list(4).runs.at(-1)!.state, 'done'); assert.deepEqual(h.list(4).bell, []); no(() => wishes.answer(h.pen(5), `q${t}`, 'no', 'Mags'), /Dale has already said by-hand/); });
test('too late or canceled: the question does not promise a shot that nobody will give', () => { const h = house(shot()), t = h.begin('shot', 0); h.end(t, 1, 'nobody knows'); const text = (at: number) => h.list(at).questions[0]!.text; assert.match(text(59), /gives it right away/); assert.match(text(60), /nothing any more: it is too late/); assert.deepEqual((wishes.answer(h.pen(60), `q${t}`, 'no', 'Dale'), h.starts(60)), []); const g = house(shot()); g.end(g.begin('shot', 0), 1, 'nobody knows'); wishes.cancel(g.pen(2), 'shot'); assert.match(g.list(3).questions[0]!.text, /nothing any more: the job is canceled/); });
test('whatever is written down and has not begun is taken back by cancel, gone and hand', () => { for (const wish of [(p: Pen) => wishes.cancel(p, 'shot'), (p: Pen) => wishes.gone(p, 'Pepper'), (p: Pen) => wishes.hand(p, 'shot', 'Mags')]) { const h = house(shot()), t = h.begin('shot', 0); wish(h.pen(0.01)); assert.deepEqual(h.back, [t]); assert.equal(h.brain.tries.get(t)!.t.code, 'never'); } });
test('what came while nobody was at work stays on the list, whatever the first wish is', () => { for (const wish of [(p: Pen) => wishes.cancel(p, 'shot'), (p: Pen) => wishes.gone(p, 'Pepper'), (p: Pen) => wishes.change(p, 'shot', JSON.stringify(shot('9')))]) { const h = house(shot()); wish(h.pen(90)); assert.equal(h.list(91).runs.find(r => r.for === '2027-02-16T13:00:00Z')?.state, 'missed'); } });
test('the fields of other people mean nothing to us, also if they are called quiet or after, and are kept', () => { const j = { ...shot(), quiet: ['21:00', '08:00'], after: 'lunch', animal: 7 } as House, h = house(j); assert.deepEqual(h.starts(0), ['shot 3']); assert.deepEqual((h.list(0).jobs[0] as unknown as { quiet: unknown }).quiet, ['21:00', '08:00']); });
test('no quiet hours for insulin, and no bowl that nobody fills', () => { const h = house(BOWL); for (const care of [{ quiet: ['21:00', '08:00'] }, { after: 'nobody' }, { after: 'shot' }]) no(() => wishes.add(h.pen(-60), JSON.stringify({ ...shot(), care })), /./); no(() => wishes.add(h.pen(-60), JSON.stringify(daily('text', 'text', ['a', 'b'], '07:00', { care: { after: 'bowl' } }))), /insulin/); });
test('before the first night, the list says what is missing', () => assert.deepEqual(house(shot(), daily('text', 'text', ['Odette', 'x']), daily('lamp', 'lamp', ['p', 'on'])).list(-60).hints, ['shot: no bowl is named, so this insulin is given on an empty stomach, too', 'text: no quiet hours, so a late text goes out at night, too']));

// ---- the bell

const heard = (h: ReturnType<typeof house>, at: number) => h.put({ at: ms(at), fact: 'heard' }), bell = (h: ReturnType<typeof house>, at: number, pulse?: number) => h.list(at, pulse).bell.map(b => b.text);
test('"heard" is about what has rung, not about what will ring', () => {
  const h = house(daily('close', 'door', ['yard', 'close'], '20:00')), eight = 13 * 60; h.starts(eight); heard(h, eight + 60); assert.deepEqual(bell(h, eight + 170), []); assert.deepEqual(bell(h, eight + 190), ['The yard door is still open']); heard(h, eight + 191); assert.deepEqual(bell(h, eight + 192), []);
  const g = house(shot()); g.put({ at: ms(90), fact: 'heard' }); g.starts(120); assert.match(bell(g, 121).join(), /no insulin was given/, 'it was missed at eight, and nobody could know before nine');
});
test('"nobody is at work" does not hide the other bells, and nobody can switch it off', () => { const h = house(shot()); wishes.hand(h.pen(-15), 'shot', 'Mags'); wishes.hand(h.pen(-14), 'shot', 'Dale'); assert.equal(bell(h, 40, 1).length, 2); heard(h, 41); assert.match(bell(h, 42, 1).join(), /^Nobody is at work since 7:01/); assert.deepEqual(bell(h, 42, 41), []); });
test('a machine at work, and nobody who looks after it: the bell, not "working" for ever', () => { const h = house(shot()); h.begin('shot', 0); assert.deepEqual(bell(h, 2, 0), []); assert.match(bell(h, 4, 0).join(), /Nobody is at work since 7:00/); });
test('twice by hand and by the machine is a bell for insulin, and only a note for a lamp or an invoice', () => { for (const [machine, args] of [['lamp', ['p', 'on']], ['invoice', ['Harlan', '640']]] as const) { const h = house(daily('x', machine, [...args])); h.end(h.begin('x', 0), 1, 0); wishes.hand(h.pen(2), 'x', 'Mags'); assert.deepEqual(bell(h, 3), []); assert.match(String((h.list(3).runs.at(-1) as { note?: string }).note), /may have happened twice/); } });
test('the bowl went down on time and nobody was there to see it: the shot does not wait for the return of the scheduler', () => { const h = house(BOWL, shot('3', '07:00', { after: 'bowl' })), t = h.begin('bowl', -29.9, -30); h.put({ at: ms(32), fact: 'ended', try: t, code: 0, when: ms(-29.6) }); assert.deepEqual(h.starts(32), ['shot 3']); });
test('the bowl comes late: the bell rings while the shot is held back', () => { const h = house(BOWL, shot('3', '07:00', { after: 'bowl' })); h.end(h.begin('bowl', 10, -30), 10.5, 0); assert.match(bell(h, 11).join(), /held back, the bowl came late/); });

test('a hundred and fifty nights with everything that Mags has told us: by hand, new doses, new hours, good-byes, kills and cuts', () => {
  const night = JSON.parse(readFileSync(new URL('../world/jobs/busy-night.json', import.meta.url), 'utf8')) as Night, jobs = withCare(night.jobs);
  for (let seed = 1; seed <= 150; seed++) assert.deepEqual(pretend(seed, jobs, Date.parse(night.from), Date.parse(night.to) + (seed % 3 === 0 ? 24 : 0) * 3600_000, { kills: seed % 4, cuts: seed % 3, answers: seed % 4 !== 0, cancels: seed % 7 === 0 ? 3 : 0, people: 1 + (seed % 6) }), [], `night ${seed}`);
});
