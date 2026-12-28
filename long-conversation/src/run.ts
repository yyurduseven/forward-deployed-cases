// npm start: reads the conversation through a message system that misbehaves, and prints the card.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { asText, lastThatFit, makeCard } from './card.ts';
import { grade, passed, SERIOUS, validOn, type Question } from './exam.ts';
import { fetchAll } from './fetch.ts';
import { fit, join as joinMarks, today, unmarked, unread, type Marks } from './marks.ts';
import { StandIn } from './source.ts';
import type { Message } from './types.ts';

const root = join(import.meta.dirname, '..'), json = <T>(...p: string[]) => JSON.parse(readFileSync(join(root, ...p), 'utf8')) as T;
export const load = () => ({ messages: json<Message[]>('data', 'conversation.json'), readers: ['a', 'b'].map(x => json<Marks>('data', `marks-${x}.json`)) });
export const exam = () => (existsSync(join(root, 'sealed', 'exam.json')) ? json<{ questions: Question[] }>('sealed', 'exam.json').questions : null);

if (import.meta.main) {
  const { messages, readers } = load(), space = { words: Number(process.argv[2] ?? 1500) };
  const reading = await fetchAll(new StandIn(messages, 40, { fails: { 4: 2 }, broken: { 7: 1 }, overlap: 6, end: 'circle' }), { wait: async () => {} });
  console.log(`${reading.messages.length} messages, ${reading.complete ? 'complete' : 'not complete'}. ${reading.log.join('. ')}.\n`);
  const items = joinMarks(reading.messages, readers.map(r => fit(r, reading.messages)), today(reading.messages), reading.holes), card = makeCard(reading, items, { unmarked: unmarked(reading.messages, items), unread: unread(reading.messages, readers) }, space);
  console.log(asText(card));
  console.log(`\n${card.words} words, ${space.words} were asked for.`);
  const questions = exam();
  if (questions) {
    const last = lastThatFit(messages, space).map(q => q.id), ours = grade(questions, card.shown, validOn(card)), usual = grade(questions, last, last), right = (g: typeof ours) => g.filter(x => x.result === 'answered').length;
    console.log(`\nSealed questions: ${right(ours)} of ${questions.length} from the card, ${right(usual)} from the last messages that fit.`);
    for (const g of ours) if (g.result !== 'answered') console.log(`  ${g.result}${SERIOUS.includes(g.question.kind) ? ' (serious)' : ''}: ${g.question.q}`);
    console.log(passed(ours) ? 'Passed: nothing serious is missing.' : 'Failed: something serious is missing.');
  }
}
