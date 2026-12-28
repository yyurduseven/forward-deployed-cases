// "Has she had her money?" One sentence that anyone on the team can read out loud.
import type { Payment } from './payments.ts';
import { euro, nice, type Leg, type Refund } from './types.ts';

export type Head = 'Yes' | 'Partly' | 'Not yet' | 'We are finding out' | 'Paid outside' | 'Not sure' | 'No';
export interface Answer { head: Head; text: string }

function legText(l: Leg): string {
  const amount = `${euro(l.cents)} to the ${l.to}`;
  if (l.state === 'paid') {
    if (l.proof === 'word') return `${euro(l.cents)} was paid another way, says ${l.why}. The payment company has no record of it.`;
    return `${amount} on ${nice(l.doneAt!)}${l.proof === 'outside' ? ', paid outside the desk' : ''}.`;
  }
  if (l.state === 'held') return `${amount} is waiting for a yes.`;
  if (l.maybe) return `${amount} may already have left. Do not pay again.${l.state === 'person' ? ' ' + l.why : ''}`;
  if (l.state === 'person') return `${amount} has not left. ${l.why}`;
  if (l.state === 'sending') return `${amount} is on its way out. Do not pay again.`;
  return `${amount} has not left yet, and goes out by itself.${l.why ? ' ' + l.why : ''}`;
}

/** `outside`: unexplained refunds from the payment company's own list, or null if it could not be read. */
export function answer(refunds: Refund[], legs: Leg[], outside: Payment[] | null): Answer {
  const live = legs.filter(l => l.state !== 'dropped');
  const strange = outside?.reduce((n, p) => n + p.cents, 0) ?? 0;
  const blind = 'The payment company does not answer, so a refund made outside the desk would not show here.';
  if (!live.length) {
    if (!outside) return { head: 'Not sure', text: `Nothing was refunded at this desk. ${blind}` };
    if (strange) return { head: 'Paid outside', text: `${euro(strange)} was refunded outside this desk on ${nice(outside[0]!.at)}. Find out what it was for before paying anything.` };
    return { head: 'No', text: refunds.length ? 'The refund was declined.' : 'No refund has been asked for on this order.' };
  }
  const paid = live.filter(l => l.state === 'paid');
  const unsure = live.some(l => l.maybe || l.state === 'sending');
  const head: Head = paid.length === live.length ? 'Yes' : paid.length ? 'Partly' : unsure ? 'We are finding out' : 'Not yet';
  const text = [...live].sort((a, b) => Number(b.state === 'paid') - Number(a.state === 'paid')).map(legText).join(' ');
  const slow = paid.some(l => l.to === 'card' && l.proof !== 'word') ? ' The card can take a few days to show it.' : '';
  // A stuck payment already names the outside refund that stopped it.
  const more = strange && head === 'Yes' ? ` On top of that, ${euro(strange)} was refunded outside this desk. Somebody has to look at that.` : '';
  return { head, text: text + slow + more };
}
