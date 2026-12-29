// What a person would stop at. The program divides whatever is typed in, and it always comes out to the cent. So somebody has to ask.
import type { Input } from '../fund/types.ts';
import { dayOf, longDay, weekday } from './days.ts';
import { dollars } from './money.ts';

/** The money has moved by a week, twice. If it is more than this, the day and the month are more likely to be the wrong way round. */
const LONG = 45, MANY = 5;
const times = (a: number, b: number): string => `${Math.round(a / b).toLocaleString('en-US')} times`;

/** Questions about the two things from the bank's page. An empty list means that nobody would wonder. `books`: with the price and the day that everybody expects. */
export function doubts(books: Input, day: string, arrived: number): string[] {
  const out: string[] = [], price = books.distribution.proceeds_cents, planned = dayOf(books.distribution.pay_date)!, at = dayOf(day)!, off = Math.abs(at - planned), more = arrived - price, money = (x: number): string => `$${dollars(BigInt(Math.abs(x)))}`;
  if (price > 0 && arrived >= MANY * price) out.push(`That is ${times(arrived, price)} the price in the books. Is the point in the right place?`);
  else if (arrived > 0 && price >= MANY * arrived) out.push(`The price in the books is ${times(price, arrived)} as much. Is the point in the right place?`);
  else if (more > 0) out.push(`That is ${money(more)} more than the price in the books. A buyer seldom pays more than the price.`);
  else if (more < 0) out.push(`That is ${money(more)} less than the price in the books. If the buyer has kept it back, it is right. If not, not everything has arrived.`);
  if (['Saturday', 'Sunday'].includes(weekday(at))) out.push(`${longDay(at)} is a ${weekday(at)}, and on that day no bank sends anything.`);
  if (off > LONG) out.push(`That is ${off} days ${at > planned ? 'after' : 'before'} ${longDay(planned)}, the day in the books. Are the day and the month the right way round?`);
  return out;
}
