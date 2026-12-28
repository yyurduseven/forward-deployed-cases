// "Has she had her money?" One sentence that anyone on the team can read out loud.
import { euro, nice, type Leg, type Refund } from './types.ts';

export type Head = 'Yes' | 'Partly' | 'Not yet' | 'We are finding out' | 'No';
export interface Answer { head: Head; text: string }

function legText(l: Leg): string {
  const amount = `${euro(l.cents)} to the ${l.to}`;
  if (l.state === 'paid') return `${amount} on ${nice(l.doneAt!)}.${l.why ? ' ' + l.why : ''}`;
  if (l.state === 'held') return `${amount} is waiting for a yes.`;
  if (l.maybe) return `${amount} may already have left. Do not pay again.${l.state === 'person' ? ' ' + l.why : ''}`;
  if (l.state === 'person') return `${amount} has not left. ${l.why}`;
  if (l.state === 'sending') return `${amount} is on its way out. Do not pay again.`;
  return `${amount} has not left yet, and goes out by itself.${l.why ? ' ' + l.why : ''}`;
}

export function answer(refunds: Refund[], legs: Leg[]): Answer {
  const live = legs.filter(l => l.state !== 'dropped');
  if (!live.length) return { head: 'No', text: refunds.length ? 'The refund was declined.' : 'No refund has been asked for on this order.' };
  const paid = live.filter(l => l.state === 'paid');
  const unsure = live.some(l => l.maybe || l.state === 'sending');
  const head: Head = paid.length === live.length ? 'Yes' : paid.length ? 'Partly' : unsure ? 'We are finding out' : 'Not yet';
  const text = [...live].sort((a, b) => Number(b.state === 'paid') - Number(a.state === 'paid')).map(legText).join(' ');
  const slow = paid.some(l => l.to === 'card') ? ' The card can take a few days to show it.' : '';
  return { head, text: text + slow };
}
