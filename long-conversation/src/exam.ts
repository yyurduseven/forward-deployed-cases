// Asks the sealed questions. A question counts as answered when the messages that answer it are on the card.
import { OVER, type Card } from './card.ts';

export interface Question { id: number; q: string; a: string; kind: string; needs: string[]; any?: boolean; not_current?: string[]; why?: string }
export type Result = 'answered' | 'missing' | 'misleading';
export interface Graded { question: Question; result: Result }
/** One miss here and the card has failed, whatever the rest says. */
export const SERIOUS = ['danger', 'refusal', 'promise'];

/** `as valid`: messages that are shown as if they still held, with nothing next to them that says otherwise. */
export function grade(questions: Question[], shown: Iterable<string>, asValid: Iterable<string>): Graded[] {
  const seen = new Set(shown), valid = new Set(asValid);
  return questions.map(question => {
    const has = question.any ? question.needs.some(id => seen.has(id)) : question.needs.every(id => seen.has(id));
    const wrong = (question.not_current ?? []).some(id => valid.has(id) && !question.needs.includes(id));
    // An old fact next to the new one is not misleading as long as the new one is there too.
    return { question, result: has ? 'answered' : wrong ? 'misleading' : 'missing' };
  });
}

export const validOn = (c: Card): string[] => [...c.waiting.map(q => q.id), ...c.earlier.map(q => q.id), ...c.latest.map(q => q.id), ...c.sections.filter(s => s.title !== OVER).flatMap(s => s.lines.filter(l => !l.against).flatMap(l => [l.quote.id, ...l.with.map(q => q.id)]))];
export const passed = (g: Graded[]) => g.every(x => x.result === 'answered' || !SERIOUS.includes(x.question.kind));
