// The rules of the house, each with a small conversation of its own.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { check, join, pieces, unmarked, type Ending, type Item, type Kind, type Mark, type Marks } from '../src/marks.ts';
import type { Message } from '../src/types.ts';

const WHO = { nadia: 'Nadia (tenant)', tomas: "Tomas (tenant's partner)", marta: 'Marta (senior technician)', deniz: 'Deniz (technician)', jonas: 'Jonas (office)', ruben: 'Ruben (owner)', falk: 'Ms. Falk (building manager)', dorn: 'Mr. Dorn (building manager)' };
type Row = [who: keyof typeof WHO, at: string, text?: string];
const talk = (...rows: Row[]): Message[] => rows.map(([who, at, text], i) => ({ n: i + 1, id: `m${i + 1}`, at: `${at}T09:00:00+01:00`, from: WHO[who], text: text ?? `text ${i + 1}` }));
const mark = (at: string, kind: Kind, area: Mark['area'] = 'other', more: Partial<Mark> = {}): Mark => ({ at, kind, area, about: '', matter: 'x', words: [`text ${at.slice(1)}`], ...more });
const end = (of: string, by: string, how: Ending['how'] = 'ends', done?: string): Ending => ({ of, by, how, words: [], ...(done ? { done } : {}) });
/** Both readers think the same, unless a second one is given. */
const run = (messages: Message[], a: Marks, b: Marks = a, today = '2026-12-17') => join(messages, [a, b], today);
const one = (messages: Message[], m: Mark, e: Ending[], today?: string): Item => run(messages, { marks: [m], endings: e }, undefined, today)[0]!;

test('a no about pipes, pressure or gas: only Marta can take it back', () => {
  for (const who of ['falk', 'dorn', 'jonas', 'deniz', 'nadia', 'ruben'] as const) {
    const i = one(talk(['marta', '2026-01-01'], [who, '2026-05-01']), mark('m1', 'no', 'pipes'), [end('m1', 'm2')]);
    assert.equal(i.status, 'contested', who);
    assert.equal(i.why, 'right');
    assert.equal(i.ask, 'Marta');
    assert.equal(i.by!.message.id, 'm2');
  }
  assert.equal(one(talk(['falk', '2026-01-01'], ['marta', '2026-05-01']), mark('m1', 'no', 'pipes'), [end('m1', 'm2')]).status, 'over');
});

test('another no can be taken back by the same person, or the same role: the new manager for the old one', () => {
  const by = (who: keyof typeof WHO) => one(talk(['falk', '2026-01-01'], [who, '2026-05-01']), mark('m1', 'no'), [end('m1', 'm2')]);
  assert.equal(by('falk').status, 'over');
  assert.equal(by('dorn').status, 'over');
  assert.equal(by('jonas').status, 'contested');
  assert.equal(by('jonas').ask, 'Ms. Falk');
  assert.equal(by('marta').status, 'contested');
});

test('a danger that is not ours is closed by the manager; one with gas is not', () => {
  const i = (area: Mark['area'], who: keyof typeof WHO) => one(talk(['nadia', '2026-01-08'], [who, '2026-03-11']), mark('m1', 'danger', area), [end('m1', 'm2')]).status;
  assert.equal(i('other', 'falk'), 'over');
  assert.equal(i('other', 'marta'), 'over');
  assert.equal(i('other', 'tomas'), 'over');
  assert.equal(i('other', 'jonas'), 'contested');
  assert.equal(i('pipes', 'falk'), 'contested');
  assert.equal(i('pipes', 'tomas'), 'contested');
});

test('a sick person or a baby: only the people in the flat can end it', () => {
  const i = (who: keyof typeof WHO) => one(talk(['nadia', '2026-01-08'], [who, '2026-03-11']), mark('m1', 'person', 'people'), [end('m1', 'm2')]);
  assert.equal(i('tomas').status, 'over');
  for (const who of ['marta', 'jonas', 'falk', 'ruben'] as const) assert.equal(i(who).status, 'contested', who);
  assert.equal(i('jonas').ask, 'the people in the flat');
});

test('"it was warm this morning" is not fixed; two warm nights are', () => {
  const i = (warm: string, who: keyof typeof WHO = 'nadia') => one(talk(['marta', '2026-11-20'], ['deniz', '2026-11-24'], [who, warm]), mark('m1', 'promise', 'pipes'), [end('m1', 'm3', 'ends', 'm2')], '2026-11-28').status;
  assert.equal(i('2026-11-25'), 'contested');
  assert.equal(i('2026-11-26'), 'over');
  assert.equal(i('2026-11-26', 'jonas'), 'contested');
});

test('three quiet weeks of cold count as fixed', () => {
  const i = (warm: string, today: string) => one(talk(['marta', '2026-01-01'], ['nadia', warm]), mark('m1', 'promise', 'pipes'), [end('m1', 'm2')], today).status;
  assert.equal(i('2026-01-02', '2026-01-22'), 'contested');
  assert.equal(i('2026-01-02', '2026-01-23'), 'over');
});

test('silence from April to October proves nothing', () => {
  const messages = talk(['marta', '2026-04-20'], ['nadia', '2026-04-21']), a = { marks: [mark('m1', 'promise', 'pipes')], endings: [end('m1', 'm2')] };
  assert.equal(run(messages, a, a, '2026-09-30')[0]!.status, 'contested');
  assert.equal(run(messages, a, a, '2026-10-20')[0]!.status, 'over');
});

test('if the flat wrote about it again, silence does not count', () => {
  const messages = talk(['marta', '2026-11-01'], ['nadia', '2026-11-02'], ['nadia', '2026-11-20']);
  const a: Marks = { marks: [mark('m1', 'promise', 'pipes'), mark('m3', 'tried')], endings: [end('m1', 'm2')] };
  assert.equal(run(messages, a, a, '2026-12-17')[0]!.status, 'contested');
  const other: Marks = { ...a, marks: [a.marks[0]!, { ...a.marks[1]!, matter: 'y' }] };
  assert.equal(run(messages, other, other, '2026-12-17')[0]!.status, 'over');
});

test('silence does not count if messages are missing after it', () => {
  const messages = talk(['marta', '2026-11-01'], ['nadia', '2026-11-02'], ['jonas', '2026-12-17']), a: Marks = { marks: [mark('m1', 'promise', 'pipes')], endings: [end('m1', 'm2')] };
  const status = (holes: { from: number }[]) => join(messages, [a, a], '2026-12-17', holes)[0]!.status;
  assert.equal(status([]), 'over');
  assert.equal(status([{ from: 3 }]), 'contested');
  assert.equal(status([{ from: 1 }]), 'over');
});

test('another promise ends with the one who made it, the one it was made to, or the owner', () => {
  const i = (who: keyof typeof WHO) => one(talk(['jonas', '2026-03-05'], [who, '2026-03-18']), mark('m1', 'promise'), [end('m1', 'm2')], '2026-03-20').status;
  for (const who of ['jonas', 'nadia', 'tomas', 'falk', 'ruben'] as const) assert.equal(i(who), 'over', who);
  assert.equal(i('deniz'), 'contested');
});

test('"delivered", written by us, counts after three quiet weeks of cold', () => {
  const i = (today: string) => one(talk(['jonas', '2025-12-15'], ['deniz', '2025-12-16']), mark('m1', 'promise'), [end('m1', 'm2')], today).status;
  assert.equal(i('2026-01-05'), 'contested');
  assert.equal(i('2026-01-06'), 'over');
});

test('a no that was said because of a danger ends with the danger, by the same message', () => {
  const messages = talk(['nadia', '2026-01-08'], ['jonas', '2026-01-08'], ['falk', '2026-03-11']), endings = [end('m1', 'm3'), end('m2', 'm3')];
  const of = (matter: string, area: Mark['area'] = 'other') => run(messages, { marks: [mark('m1', 'danger'), mark('m2', 'no', area, { matter })], endings })[1]!.status;
  assert.equal(of('x'), 'over');
  assert.equal(of('something else'), 'contested');
  assert.equal(of('x', 'pipes'), 'contested');
});

test('a new date replaces the old one only if it is marked itself, and the moves are counted', () => {
  const messages = talk(['jonas', '2026-12-03'], ['jonas', '2026-12-09'], ['marta', '2026-12-11']);
  const marks = ['m1', 'm2', 'm3'].map(id => mark(id, 'promise', 'pipes')), endings = [end('m1', 'm2', 'replaces'), end('m2', 'm3', 'replaces')];
  const items = run(messages, { marks, endings });
  assert.deepEqual(items.map(i => i.status), ['replaced', 'replaced', 'stands']);
  assert.deepEqual(items[2]!.moved, { times: 2, byUs: 2 });
  assert.equal(run(messages, { marks: marks.slice(0, 2), endings })[1]!.status, 'contested');
});

test('the newest approval, key and phone number counts, whoever wrote it', () => {
  for (const kind of ['approval', 'access', 'tried'] as const) assert.equal(one(talk(['falk', '2026-01-01'], ['nadia', '2026-05-01']), mark('m1', kind), [end('m1', 'm2', 'replaces')]).status, 'replaced');
});

test('what only sounds like a yes never ends anything', () => {
  const i = one(talk(['falk', '2026-01-01'], ['falk', '2026-05-01']), mark('m1', 'no'), [end('m1', 'm2', 'sounds')]);
  assert.equal(i.status, 'contested');
  assert.equal(i.why, 'right');
});

test('if only one reader thinks it is over, it stays, and says why', () => {
  const messages = talk(['falk', '2026-01-01'], ['falk', '2026-05-01']), m = [mark('m1', 'no')];
  const i = run(messages, { marks: m, endings: [end('m1', 'm2')] }, { marks: m, endings: [] })[0]!;
  assert.equal(i.status, 'contested');
  assert.equal(i.why, 'reader');
  assert.equal(run(messages, { marks: m, endings: [end('m1', 'm2')] }, { marks: [], endings: [] })[0]!.status, 'over');
});

test('two readers: everything either of them saw is kept, and the stricter view wins', () => {
  const messages = talk(['falk', '2026-01-01', 'first part. second part. third part.'], ['falk', '2026-02-01']);
  const [a, b] = run(messages, { marks: [mark('m1', 'no', 'other', { words: ['first part.'], until: '2026-03-01' })], endings: [] }, { marks: [mark('m1', 'no', 'pipes', { words: ['second part.'] }), mark('m2', 'access')], endings: [] });
  assert.deepEqual(a!.words, ['first part. second part.']);
  assert.equal(a!.mark.area, 'pipes');
  assert.equal(a!.readers, 2);
  assert.equal(a!.status, 'stands');
  assert.equal(b!.readers, 1);
});

test('a last day ends a thing by itself', () => {
  const m = mark('m1', 'access', 'other', { until: '2026-12-16' });
  assert.equal(one(talk(['nadia', '2026-01-01']), m, []).status, 'expired');
  assert.equal(one(talk(['nadia', '2026-01-01']), { ...m, until: '2026-12-17' }, []).status, 'stands');
});

test('quotes are pieces of the message, letter by letter, in its own order', () => {
  const m = talk(['marta', '2026-01-01', 'Two presses are ok, never a third one. Bye.'])[0]!;
  assert.deepEqual(pieces(m, ['never a third one.', 'Two presses']), ['Two presses', 'never a third one.']);
  assert.deepEqual(pieces(m, ['Two presses are ok,', 'are ok, never']), ['Two presses are ok, never']);
  assert.throws(() => pieces(m, ['Never a third one.']), /is not in m1/);
  assert.throws(() => pieces(m, [' ']), /is not in m1/);
});

test('a file of marks with a mistake in it is refused as a whole', () => {
  const messages = talk(['marta', '2026-01-01'], ['nadia', '2026-01-02']), bad = (m: Partial<Marks>) => () => check({ marks: [], endings: [], ...m }, messages);
  assert.throws(bad({ marks: [mark('m9', 'no')] }), /does not exist/);
  assert.throws(bad({ marks: [mark('m1', 'maybe' as Kind)] }), /not a kind/);
  assert.throws(bad({ marks: [mark('m1', 'no', 'other', { words: [] })] }), /quotes nothing/);
  assert.throws(bad({ marks: [mark('m1', 'no', 'other', { until: 'soon' })] }), /not a day/);
  assert.throws(bad({ marks: [mark('m1', 'no', 'other', { with: { m2: ['text 2'] } })] }), /does not come before/);
  assert.throws(bad({ endings: [end('m2', 'm1')] }), /came before it/);
  assert.throws(bad({ endings: [end('m1', 'm2', 'ends', 'm7')] }), /does not exist/);
  assert.throws(bad({ endings: [{ ...end('m1', 'm2'), words: ['never said'] }] }), /is not in m2/);
});

test('plain words that sound like a no are caught if nobody marked them', () => {
  const messages = talk(['falk', '2026-01-01', 'Nobody touches the valve without calling me.'], ['nadia', '2026-01-02', 'I never drink tea'], ['marta', '2026-01-03', 'All good.']);
  assert.deepEqual(unmarked(messages, []).map(m => m.id), ['m1']);
  const items = run(messages, { marks: [mark('m1', 'no', 'other', { words: ['Nobody touches the valve'] })], endings: [] });
  assert.deepEqual(unmarked(messages, items), []);
});
