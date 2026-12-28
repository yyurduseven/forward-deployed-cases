// The card: what is on it, in which order, and what it says about itself. Then the real conversation.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join as path } from 'node:path';
import { test } from 'node:test';
import { asText, cardFor, FIRST, lastThatFit, makeCard, NOW, OVER, related, UNREAD, waiting, type Card } from '../src/card.ts';
import { grade, passed, validOn, type Question } from '../src/exam.ts';
import { fetchAll, type Reading } from '../src/fetch.ts';
import { check, fit, join, unmarked, unread, type Mark, type Marks } from '../src/marks.ts';
import { pack, packSeal } from '../src/pack.ts';
import { load, TODAY } from '../src/run.ts';
import { StandIn } from '../src/source.ts';
import { words, type Message } from '../src/types.ts';

const say = (n: number, from: string, text: string, at = `2026-02-${String(n).padStart(2, '0')}T09:00:00+01:00`): Message => ({ n, id: `m${n}`, at, from, text });
const T = 'Nadia (tenant)', M = 'Marta (senior technician)', F = 'Ms. Falk (building manager)', J = 'Jonas (office)';
const mark = (at: string, kind: Mark['kind'], words: string[], more: Partial<Mark> = {}): Mark => ({ at, kind, area: 'other', about: '', matter: at, words, ...more });
const whole = (messages: Message[], more: Partial<Reading> = {}): Reading => ({ messages, newest: messages.length, holes: [], complete: true, log: [], ...more });
const card = (messages: Message[], marks: Marks, space = 1000, more: Partial<Reading> = {}): Card => { const items = join(messages, [marks, marks], messages.at(-1)!.at.slice(0, 10)); return makeCard(whole(messages, more), items, { unmarked: unmarked(messages, items) }, { words: space }); };
const titles = (c: Card) => c.sections.map(s => s.title);

test('a message that is a danger and a no at once keeps the words of both', () => {
  const c = card([say(1, M, 'The clamp weeps. From today it is 1.0 bar at the most.'), say(2, J, 'ok')], { marks: [mark('m1', 'danger', ['The clamp weeps.']), mark('m1', 'no', ['1.0 bar at the most.'])], endings: [] });
  const quotes = c.sections.flatMap(s => s.lines).filter(l => l.quote.id === 'm1');
  assert.equal(quotes.length, 1);
  assert.equal(quotes[0]!.quote.text, 'The clamp weeps. … 1.0 bar at the most.');
});

test('dangers first, then noes, promises, people, money and keys', () => {
  const kinds: Mark['kind'][] = ['tried', 'access', 'approval', 'person', 'promise', 'no', 'danger'];
  const messages = [...kinds.map((k, i) => say(i + 1, J, `about ${k}`)), say(8, J, 'bye')];
  const c = card(messages, { marks: kinds.map((k, i) => mark(`m${i + 1}`, k, [`about ${k}`])), endings: [] });
  assert.deepEqual(titles(c), ['Can hurt somebody or break', 'We said no', 'Promised and still open', 'Cannot sit in the cold', 'Who may say yes to money', 'How to get in', 'Already tried']);
});

test('important things are never cut, keys included; what was tried is cut and counted', () => {
  const messages = [say(1, M, 'Never press it a third time, whatever happens.'), say(2, J, 'The key is with the neighbor on the left.'), say(3, J, 'We tried a new pump already.'), say(4, J, 'bye')];
  const marks: Marks = { marks: [mark('m1', 'no', [messages[0]!.text]), mark('m2', 'access', [messages[1]!.text]), mark('m3', 'tried', [messages[2]!.text])], endings: [] };
  const small = card(messages, marks, 5), big = card(messages, marks, 500);
  assert.equal(small.over, true);
  assert.deepEqual(titles(small), ['We said no', 'How to get in']);
  assert.deepEqual(small.cut, ['1 of 1 under "Already tried"']);
  assert.match(asText(small), /Not shown: 1 of 1 under "Already tried"/);
  assert.equal(big.over, false);
  assert.deepEqual(big.cut, []);
});

test('a newer yes from the wrong person stands under the no, with whom to ask', () => {
  const c = card([say(1, M, 'No flush in flat 9.'), say(2, J, 'I put you down for a flush.')], { marks: [mark('m1', 'no', ['No flush in flat 9.'], { area: 'pipes' })], endings: [{ of: 'm1', by: 'm2', how: 'ends', words: ['a flush'] }] });
  const l = c.sections[0]!.lines[0]!;
  assert.equal(l.against!.text, 'a flush');
  assert.equal(l.note, 'This still holds. Only Marta can take it back.');
});

test('what is only reported does not "hold", it is not over until the right person says so', () => {
  const messages = [say(1, T, 'It smells of gas.'), say(2, T, 'They found nothing.')];
  const c = card(messages, { marks: [mark('m1', 'danger', ['It smells of gas.'], { area: 'pipes' })], endings: [{ of: 'm1', by: 'm2', how: 'ends', words: ['They found nothing.'] }] });
  const l = c.sections.flatMap(s => s.lines).find(l => l.quote.id === 'm1');
  assert.equal(l?.note ?? 'waiting', 'waiting');
  const later = card([...messages, say(3, J, 'ok'), say(20, J, 'bye')], { marks: [mark('m1', 'danger', ['It smells of gas.'], { area: 'pipes' })], endings: [{ of: 'm1', by: 'm2', how: 'ends', words: ['They found nothing.'] }] });
  assert.equal(later.sections[0]!.lines[0]!.note, 'Marta has not said that this is over. Ask first.');
});

test('money: the manager\'s number on top, the tenant\'s sentence under it', () => {
  const c = card([say(1, F, 'Up to 400 euros.'), say(2, T, 'Up to 2000 is fine now.'), say(20, J, 'ok')], { marks: [mark('m1', 'approval', ['Up to 400 euros.'])], endings: [{ of: 'm1', by: 'm2', how: 'replaces', words: ['Up to 2000 is fine now.'] }] });
  const l = c.sections[0]!.lines[0]!;
  assert.deepEqual([l.quote.text, l.against!.text], ['Up to 400 euros.', 'Up to 2000 is fine now.']);
  assert.match(l.note, /the manager has not agreed/);
});

test('a late promise stands on top of the others', () => {
  const c = card([say(1, J, 'You have it by the 5th.'), say(8, J, 'We come some day.'), say(20, J, 'ok')], { marks: [mark('m1', 'promise', ['You have it by the 5th.'], { until: '2026-02-05' }), mark('m8', 'promise', ['We come some day.'])], endings: [] });
  assert.deepEqual(c.sections[0]!.lines.map(l => [l.quote.id, l.note]), [['m1', 'Late: it was due on 5 February 2026. Ask our own people first.'], ['m8', '']]);
});

test('a danger that has nothing to do with the question is at least named in the first part', () => {
  const messages = [say(1, M, 'No drilling into the grey board.'), say(2, J, 'ok'), say(20, T, 'Shall I press the button?')];
  const c = card(messages, { marks: [mark('m1', 'danger', [messages[0]!.text], { about: 'something else', short: 'No drilling' })], endings: [] });
  assert.equal(c.sections[0]!.title, NOW);
  assert.deepEqual(c.sections[0]!.also.map(q => [q.who, q.text]), [['Marta', 'No drilling']], 'in the words of the message, never in the words of the reader');
  assert.ok(!asText(c).includes('something else'));
});

test('when there is no room for a line, a shorter and less useful one does not take its place', () => {
  const messages = [say(1, J, 'We tried it.'), say(9, J, `We changed ${'every single part of '.repeat(10)}it.`), say(20, J, 'ok')];
  const c = card(messages, { marks: [mark('m1', 'tried', [messages[0]!.text]), mark('m9', 'tried', [messages[1]!.text])], endings: [] }, 20);
  assert.deepEqual(titles(c), []);
  assert.deepEqual(c.cut, ['2 of 2 under "Already tried"']);
});

test('no line stands on the card twice', () => {
  const messages = [say(1, T, 'Nobody came.'), say(2, F, 'I will look into it.'), say(20, J, 'ok')];
  const c = card(messages, { marks: [mark('m1', 'danger', ['Nobody came.']), mark('m2', 'danger', ['I will look into it.'], { with: { m1: ['Nobody came.'] } })], endings: [] });
  assert.deepEqual(c.sections.flatMap(s => s.lines).map(l => [l.quote.id, l.with.map(q => q.id)]), [['m2', ['m1']]]);
});

test('a promise that was moved says how often, and by whom', () => {
  const messages = [say(1, J, 'We come on the 15th.'), say(2, J, 'We come on the 18th.'), say(3, M, 'I come on the 22nd.')];
  const c = card(messages, { marks: messages.map(m => mark(m.id, 'promise', [m.text])), endings: [{ of: 'm1', by: 'm2', how: 'replaces', words: [] }, { of: 'm2', by: 'm3', how: 'replaces', words: [] }] });
  assert.deepEqual(c.sections.map(s => s.lines.map(l => [l.quote.id, l.note])), [[['m3', 'Moved 2 times, by us. Start with a sorry, and keep this day.']]]);
});

test('missing days stand at the very top, with what not to do', () => {
  const c = card([say(1, T, 'a'), say(5, T, 'b')], { marks: [], endings: [] }, 1000, { complete: false, holes: [{ from: 2, to: 4, after: '2026-02-01T09:00:00+01:00', before: '2026-02-05T09:00:00+01:00' }] });
  assert.deepEqual(c.warnings, ['3 messages are missing, between 1 February 2026 and 5 February 2026.', 'What was said before that may no longer be true. Promise nothing before you have phoned.']);
  assert.ok(asText(c).startsWith('WARNING: 3 messages are missing'));
});

test('messages nobody has read yet are shown whole, with a warning', () => {
  const messages = [say(1, M, 'old'), say(2, J, 'brand new')], read = (n: number): Marks => ({ read_up_to: n, marks: [], endings: [] });
  assert.deepEqual(unread(messages, [read(2), read(2)]), []);
  assert.deepEqual(unread(messages, [read(2), read(1)].map(r => fit(r, messages))).map(m => m.id), ['m2'], 'both have to have read it');
  const c = makeCard(whole(messages), [], { unread: unread(messages, [read(1)]) }, { words: 100 });
  assert.match(c.warnings[0]!, /^1 new message has not been read/);
  assert.deepEqual(c.sections.map(s => [s.title, s.lines.map(l => l.quote.text)]), [[UNREAD, ['brand new']]]);
});

test('the question that is still open: everything since one of us last wrote, whoever sent it', () => {
  const m = (n: number, from: string, hour: number, day = '17') => say(n, from, `t${n}`, `2026-12-${day}T${String(hour).padStart(2, '0')}:00:00+01:00`);
  const G = 'Greta (neighbor)', P = "Tomas (tenant's partner)", S = 'Ms. Petri (stand-in)';
  const see = (...list: Message[]) => { const w = waiting(list); return [w.open.map(x => x.n), w.earlier.map(x => x.n)]; };
  assert.deepEqual(see(m(1, T, 8, '15'), m(2, J, 9, '15'), m(3, T, 18), m(4, T, 19)), [[3, 4], []]);
  assert.deepEqual(see(m(1, T, 8, '10'), m(2, T, 19)), [[1, 2], []], 'an old question is still a question');
  assert.deepEqual(see(m(1, T, 8, '10'), m(2, J, 9, '10'), m(3, J, 9)), [[], []]);
  assert.deepEqual(see(m(1, J, 7), m(2, T, 18), m(3, J, 19)), [[], [2, 3]], 'our chatter does not push the question away');
  assert.deepEqual(see(m(1, P, 7), m(2, J, 8), m(3, T, 19)), [[3], [1, 2]], 'a joke in the morning does not answer the emergency in the evening');
  assert.deepEqual(see(m(1, J, 7), m(2, T, 18), m(3, P, 19)), [[2, 3], []], 'the partner does not push the question away');
  assert.deepEqual(see(m(1, J, 7), m(2, T, 18), m(3, S, 19)), [[2, 3], []], 'somebody we do not know is not one of us');
  assert.deepEqual(see(m(1, J, 7), m(2, G, 18)), [[2], []], 'water through the ceiling is a question too');
});

test('what touches the open question comes first, and a rare word weighs more', () => {
  const messages = [say(1, M, 'Never press the button three times.'), say(2, F, 'No loud work on Sundays.'), ...Array.from({ length: 12 }, (_, i) => say(i + 3, J, 'The flat is fine, the flat is warm.')), say(15, T, 'Shall I press the button again? The flat is cold.')];
  const near = related(messages, [messages[14]!]);
  assert.ok(near('pressed the buttons') > near('the flat'));
  assert.equal(near('something else entirely'), 0);
  const c = card(messages, { marks: [mark('m1', 'no', [messages[0]!.text]), mark('m2', 'no', [messages[1]!.text])], endings: [] });
  assert.deepEqual(c.sections.slice(0, 2).map(s => [s.title, s.lines.map(l => l.quote.id)]), [[NOW, ['m1']], ['We said no', ['m2']]]);
});

test('the last messages that fit: whole ones, newest first, never more than the space', () => {
  const messages = [say(1, T, 'one two three'), say(2, T, 'one two'), say(3, T, 'one')];
  assert.deepEqual(lastThatFit(messages, { words: 11 }).map(q => q.n), [2, 3]);
  assert.deepEqual(lastThatFit(messages, { words: 4 }), []);
});

test('a question counts only if everything it needs is there; an old fact alone is misleading', () => {
  const q = (more: Partial<Question>): Question => ({ id: 1, q: '', a: '', kind: 'access', needs: ['m1', 'm2'], ...more });
  assert.equal(grade([q({})], ['m1', 'm2'], [])[0]!.result, 'answered');
  assert.equal(grade([q({})], ['m1'], [])[0]!.result, 'missing');
  assert.equal(grade([q({ any: true })], ['m1'], [])[0]!.result, 'answered');
  assert.equal(grade([q({ not_current: ['m0'] })], ['m0'], ['m0'])[0]!.result, 'misleading');
  assert.equal(grade([q({ not_current: ['m0'] })], ['m0'], [])[0]!.result, 'missing');
  assert.equal(passed(grade([q({})], [], [])), true);
  assert.equal(passed(grade([q({ kind: 'danger' })], [], [])), false);
});

test('a message that was changed after it was read is quoted whole, and the card says so', () => {
  const read = say(2, J, 'ok'), marks: Marks = { read_up_to: 2, marks: [mark('m1', 'no', ['1.0 bar at the most.'])], endings: [] };
  const see = (text: string, edited?: string) => { const messages = [{ ...say(1, M, text), ...(edited ? { edited } : {}) }, read]; return card(messages, fit(marks, messages)).sections[0]!.lines[0]!; };
  assert.deepEqual([see('Hi. 1.0 bar at the most.').quote.text, see('Hi. 1.0 bar at the most.').note], ['1.0 bar at the most.', '']);
  assert.equal(see('Hi. 0.9 bar at the most.', '2026-02-03T00:00:00Z').quote.text, 'Hi. 0.9 bar at the most.');
  assert.match(see('Hi. 0.9 bar at the most.', '2026-02-03T00:00:00Z').note, /changed after it was read/);
  assert.equal(see('Hi. 1.0 bar at the most. No, 0.8!', '2026-02-03T00:00:00Z').quote.text, 'Hi. 1.0 bar at the most. No, 0.8!', 'the old words are still in it');
  assert.equal(see('Hi. 0.9 bar at the most.').quote.text, 'Hi. 0.9 bar at the most.', 'changed without a stamp');
  assert.equal(see('Hi. 1.0 bar at the most.', '2026-01-30T00:00:00Z').note, '', 'changed before it was read');
});

test('with a gap, everything older says so: the newer number may be in the gap', () => {
  const messages = [say(1, M, 'Nobody fills above 1.2 bar.'), say(9, M, 'The pump is new.')];
  const marks: Marks = { marks: [mark('m1', 'no', [messages[0]!.text]), mark('m9', 'no', [messages[1]!.text]), mark('m5', 'no', ['1.0 bar'])], endings: [{ of: 'm1', by: 'm5', how: 'replaces', words: ['1.0 bar'] }] };
  const c = card(messages, fit(marks, messages), 1000, { complete: false, holes: [{ from: 2, to: 8, after: messages[0]!.at, before: messages[1]!.at }] });
  assert.deepEqual(c.sections.flatMap(s => s.lines).map(l => [l.quote.id, l.note]), [['m9', ''], ['m1', 'Said before the gap.']]);
});

// ---- the real conversation
const { messages, readers } = load();
const reading = await fetchAll(new StandIn(messages, 40, { fails: { 4: 2 }, broken: { 7: 1 }, overlap: 6, end: 'circle' }), { wait: async () => {} });
const items = join(reading.messages, readers, TODAY), real = (space: number, day = TODAY) => cardFor(reading, readers, { words: space }, day);

test('the marks quote the conversation letter by letter', () => { for (const r of readers) check(r, messages); });

test('every quote on the card is in the conversation, letter by letter', () => {
  const at = new Map(messages.map(m => [m.id, m.text])), c = real(3000);
  const quotes = [...c.waiting, ...c.earlier, ...c.sections.flatMap(s => s.also), ...c.latest, ...c.sections.flatMap(s => s.lines).flatMap(l => [l.quote, ...l.with, ...(l.against ? [l.against] : [])])];
  assert.ok(quotes.length > 40);
  for (const q of quotes) for (const piece of q.text.split(' … ')) assert.ok(at.get(q.id)!.includes(piece), `${q.id}: ${piece}`);
});

test('nothing important is lost at any size: it is on the card, replaced, over, or said to be cut', () => {
  for (const space of [100, 400, 1500, 3000]) {
    const c = real(space), shown = new Set(c.shown);
    for (const i of items) if ((i.status === 'stands' || i.status === 'contested') && i.mark.kind !== 'tried') assert.ok(shown.has(i.message.id), `${i.message.id} at ${space}`);
  }
  assert.deepEqual(real(5000).cut, []);
});

test('the first part can be read in two minutes, and it is about tonight', () => {
  const c = real(2000), first = c.sections[0]!;
  assert.equal(first.title, NOW);
  const n = [...c.waiting, ...c.earlier, ...first.lines.flatMap(l => [l.quote, ...l.with, ...(l.against ? [l.against] : [])])].reduce((n, q) => n + words(q.text) + 4, 0);
  assert.ok(n <= FIRST, String(n));
  const text = [...first.lines.map(l => l.quote.text), ...first.also.map(q => q.text)].join(' ');
  for (const must of ['never a third one', '1.0 bar at the most', 'Mila is here', 'Vera is back', "same fuse as Vera's oxygen machine"]) assert.ok(text.includes(must), must);
  const shown = new Set([...c.waiting.map(q => q.id), ...first.lines.flatMap(l => [l.quote.id, ...l.with.map(q => q.id)]), ...first.also.map(q => q.id)]);
  for (const i of items) if (i.mark.kind === 'danger' && i.status !== 'over' && i.status !== 'replaced') assert.ok(shown.has(i.message.id), i.message.id);
});

test('a promise is late by the calendar, not by the last message', () => {
  const late = (day: string) => real(2000, day).sections.flatMap(s => s.lines).filter(l => /^Late|\. Late|Late:/.test(l.note)).map(l => l.quote.id);
  assert.deepEqual(late('2026-12-22'), []);
  assert.deepEqual(late('2026-12-28'), ['m0421']);
});

test('twenty messages nobody has read take no room from the first part', () => {
  const now = real(2000), behind = cardFor(reading, readers.map(r => ({ ...r, read_up_to: 415, marks: r.marks.filter(m => Number(m.at.slice(1)) <= 415), endings: r.endings.filter(e => [e.of, e.by, e.undone, e.done].every(id => !id || Number(id.slice(1)) <= 415)) })), { words: 2000 }, TODAY);
  assert.equal(now.sections[0]!.title, NOW);
  assert.equal(behind.sections[0]!.title, NOW);
  assert.ok(behind.sections[0]!.lines.length >= now.sections[0]!.lines.length);
  assert.equal(behind.sections[1]!.title, UNREAD);
  assert.equal(behind.sections[1]!.lines.length + behind.waiting.length + behind.earlier.length, 20);
});

test('a promise that was ended is not gone: it is listed, or counted as cut', () => {
  const messages = [say(1, 'Ruben (owner)', 'You get them back from me.'), say(8, J, 'The 85 euros are on their way!'), say(20, J, 'ok')];
  const marks: Marks = { marks: [mark('m1', 'promise', ['You get them back from me.'])], endings: [{ of: 'm1', by: 'm8', how: 'ends', words: ['The 85 euros are on their way!'] }] };
  const big = card(messages, marks), small = card(messages, marks, 3);
  assert.deepEqual(big.sections.map(s => [s.title, s.lines.map(l => [l.quote.id, l.against!.id])]), [[OVER, [['m1', 'm8']]]]);
  assert.deepEqual(small.cut, [`1 of 1 under "${OVER}"`]);
});

test('what is over is not shown as if it still held', () => {
  const c = real(5000), over = c.sections.find(s => s.title === OVER)!;
  const live = new Set(validOn(c));
  for (const l of over.lines) { assert.ok(l.against, l.quote.id); assert.ok(!live.has(l.quote.id), l.quote.id); }
});

test('the sealed exam: the fingerprint is the one from before the work, and the numbers in the text are right', () => {
  const root = path(import.meta.dirname, '..'), file = readFileSync(path(root, 'sealed', 'exam.json'));
  assert.equal(createHash('sha256').update(file).digest('hex'), (JSON.parse(readFileSync(path(root, 'data', 'seal.json'), 'utf8')) as { exam_sha256: string }).exam_sha256);
  const { questions } = JSON.parse(file.toString()) as { questions: Question[] }, c = real(2000), last = lastThatFit(messages, { words: 2000 }).map(q => q.id);
  const right = (g: ReturnType<typeof grade>) => g.filter(x => x.result === 'answered').length, ours = grade(questions, c.shown, validOn(c));
  assert.deepEqual([right(ours), passed(ours), right(grade(questions, last, last))], [24, true, 6]);
  const least = real(400), small = grade(questions, least.shown, validOn(least));
  assert.deepEqual([right(small), passed(small), least.words], [22, false, 1736]);
  const sat = JSON.parse(readFileSync(path(root, 'sealed', 'answers.json'), 'utf8')) as { answers: { grade: string }[] }[];
  assert.deepEqual(sat.map(s => s.answers.filter(a => a.grade === 'right').length), [23, 7]);
  assert.deepEqual(sat.map(s => s.answers.filter(a => a.grade === 'wrong').length), [0, 1]);
});

test('the files the browser loads belong to the files in data/', () => {
  const root = path(import.meta.dirname, '..');
  assert.ok(readFileSync(path(root, 'demo', 'data.ts'), 'utf8') === pack(root), 'run "npm run pack"');
  assert.ok(readFileSync(path(root, 'demo', 'seal.ts'), 'utf8') === packSeal(root), 'run "npm run pack"');
});
