// What a person would stop at. The program divides whatever is typed in, and it always comes out to the cent. So somebody has to ask.
import type { Input } from '../fund/types.ts';
import { dayOf, holiday, longDay, weekday } from './days.ts';
import { dollars } from './money.ts';
import { WHAT, last, pile, planned } from './morning.ts';
import type { Bill } from './morning.ts';

/** The money has moved by a week, twice. If it is more than this, something is the wrong way round. */
const LONG = 45, MANY = 5, SOON = 60;
const times = (a: number, b: number): string => `${Math.round(a / b).toLocaleString('en-US')} times`, money = (x: number): string => dollars(BigInt(Math.abs(x)));

/** Everything that somebody has to look at again. An empty list means that nobody would wonder. `books`: with the price and the day that everybody expects. `settled`: bills of the pile that were ticked. */
export function doubts(books: Input, day: string, arrived: number, bills: readonly Bill[] = [], settled: ReadonlySet<string> = new Set()): string[] {
  const at = dayOf(day)!, closed = ['Saturday', 'Sunday'].includes(weekday(at)) ? `a ${weekday(at)}` : holiday(at);
  return [...(planned(books) ? expected(books, at, arrived) : unexpected(books, at, arrived)), ...(closed ? [`${longDay(at)} is ${closed}, and on that day no bank sends anything.`] : []), ...aboutBills(books, bills),
    // whoever goes down a list ticks what has been checked. Here a tick means something else
    ...pile(books).filter(e => settled.has(e.id)).map(e => `The bill of ${money(e.amount_cents)} for ${WHAT[e.kind]} is not taken off, because you have ticked it. That is right only if it was paid out of money that Corwin had called, before the sale.`)];
}/** There is a price and a day in the books. */
function expected(books: Input, at: number, arrived: number): string[] {
  const out: string[] = [], price = books.distribution.proceeds_cents, plan = dayOf(books.distribution.pay_date)!, off = Math.abs(at - plan), more = arrived - price;
  if (arrived >= MANY * price) out.push(`That is ${times(arrived, price)} the price in the books. Is the point in the right place?`);
  else if (arrived > 0 && price >= MANY * arrived) out.push(`The price in the books is ${times(price, arrived)} as much. Is the point in the right place?`);
  else if (more > 0) out.push(`That is $${money(more)} more than the price in the books. A buyer seldom pays more than the price.`);
  else if (more < 0) out.push(`That is $${money(more)} less than the price in the books. If the buyer has kept it back, it is right. If not, not everything has arrived.`);
  if (off > LONG) out.push(`That is ${off} days ${at > plan ? 'after' : 'before'} ${longDay(plan)}, the day in the books. Is the year right, and are the day and the month the right way round?${at > plan ? ` And if the payment of ${longDay(plan)} has already left, this page does not know it. Then open the books that you have saved.` : ''}`);
  return out;
}
/** Nobody has planned this payment. So there is nothing to compare with, except the ones before it. */
function unexpected(books: Input, at: number, arrived: number): string[] {
  const out: string[] = [], before = dayOf(last(books))!, since = at - before, most = Math.max(...books.ledger.distributions.map(d => d.proceeds_cents)), same = books.ledger.distributions.find(d => d.proceeds_cents === arrived);
  if (same) out.push(`On ${longDay(dayOf(same.pay_date)!)} exactly the same amount was divided. Go on only if this is other money. If it is the same money, take that payment out of the books again, or open the books from before it.`);
  else if (since < SOON) out.push(`The last payment was only ${since} ${since === 1 ? 'day' : 'days'} before, on ${longDay(before)}. Go on only if this is new money.`);
  if (arrived > most) out.push(`That is more than in any payment before. The largest was ${money(most)}. Is the point in the right place?`);
  else if (arrived * 50 < most) out.push(`That is very little next to the largest payment before, ${money(most)}. Is the point in the right place?`);
  if (since > 400) out.push(`That is ${since} days after the last payment. Is the year right?`);
  out.push(`Go on only if nobody has paid money into the fund since ${longDay(before)}. There is no place for that on this page, and without it every amount is wrong.`);
  return out;
}
/** A point is lost in a bill as easily as in the price, and a bill is put on the pile twice. */
function aboutBills(books: Input, bills: readonly Bill[]): string[] {
  return bills.flatMap((b, i) => {
    const twin = [...books.ledger.expenses.filter(e => e.date > last(books)).map(e => ({ cents: e.amount_cents, date: e.date })), ...bills.slice(0, i)].find(x => x.cents === b.cents), alike = books.ledger.expenses.filter(e => e.kind === b.kind), most = Math.max(...(alike.length ? alike : books.ledger.expenses).map(e => e.amount_cents), 1);
    return [...(twin ? [`There are two bills of ${money(b.cents)}: one of ${longDay(dayOf(twin.date)!)} and one of ${longDay(dayOf(b.date)!)}. Are they really two?`] : []), ...(b.cents >= MANY * most ? [`A bill of ${money(b.cents)} for ${WHAT[b.kind]} is ${times(b.cents, most)} the largest one so far. Is the point in the right place?`] : [])];
  });
}
