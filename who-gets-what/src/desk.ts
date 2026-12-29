// Odette's desk: what she has typed, what it means, and what she may do now. The screen only draws this, so all of it can be tested without one.
import type { Input } from '../fund/types.ts';
import { read } from './books.ts';
import { toSign } from './corwin.ts';
import { dayOf, longDay, weekday } from './days.ts';
import { divide } from './divide.ts';
import type { Answer } from './divide.ts';
import { doubts } from './doubts.ts';
import { letter } from './letter.ts';
import type { Letter } from './letter.ts';
import { dollars } from './money.ts';
import { after, last, morning, pile, planned } from './morning.ts';
import type { Bill } from './morning.ts';

/** 1,486,202.91 as a person means it, or null. */
export const cents = (text: string): number | null => { const m = /^\s*\$?\s*(\d{1,3}(?:,?\d{3})*)(?:\.(\d{2}))?\s*$/.exec(text); return m ? Number(m[1]!.replace(/,/g, '') + (m[2] ?? '00')) : null; };

export interface TypedBill { date: string; kind: Bill['kind']; typed: string }
export interface Typed { day: string; arrived: string; bills: TypedBill[]; /** Bills of the pile that the account has already paid. */ settled: string[] }
export interface Seen {
  /** Which payments this page knows, and which one is open. */ known: string;
  says: string; /** There is no answer, and `says` tells why. */ stuck: boolean;
  doubts: string[]; /** Nothing is open: it can be printed. */ ready: boolean;
  input?: Input; answer?: Answer;
}
const ORDER = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth'];

export class Desk {
  books: Input;
  typed: Typed;
  /** What was on the desk when somebody said "I have looked again". With anything else, they have to look again. */
  #looked = '';
  /** What was on the desk when somebody said "it has left". */
  #left = '';
  #before: { books: Input; typed: Typed } | null = null;
  #wrong: string | null = null;

  /** `known`: the day and the amount that everybody expects are filled in. Odette's own page begins empty: she has to read them from the bank's page. */
  constructor(books: Input, known: boolean) { this.books = books; this.typed = known && planned(books) ? { ...EMPTY(), day: books.distribution.pay_date, arrived: dollars(BigInt(books.distribution.proceeds_cents)) } : EMPTY(); }

  get #key(): string { return JSON.stringify(this.typed); }
  get looked(): boolean { return this.#looked === this.#key; }
  set looked(yes: boolean) { this.#looked = yes ? this.#key : ''; }
  get left(): boolean { return this.#left === this.#key; }
  set left(yes: boolean) { this.#left = yes ? this.#key : ''; }
  get canUndo(): boolean { return this.#before !== null; }

  see(): Seen {
    const { books, typed } = this, n = books.ledger.distributions.length, days = books.ledger.distributions.map(d => longDay(dayOf(d.pay_date)!)), nth = ORDER[n] ?? `${n + 1}th`;
    const known = `In these books: ${n === 0 ? 'no payment yet' : `the ${n === 1 ? 'payment' : 'payments'} of ${days.length > 1 ? `${days.slice(0, -1).join(', ')} and ${days.at(-1)}` : days[0]}`}. This is the ${nth} one${planned(books) ? `, planned for ${longDay(dayOf(books.distribution.pay_date)!)}` : ''}.`;
    const stop = (says: string): Seen => ({ known, says, stuck: true, doubts: [], ready: false });
    if (this.#wrong !== null) return { ...stop(`These are not the books: ${this.#wrong} Nothing is shown until you open the right ones.`), known: '' };
    const at = dayOf(typed.day), money = cents(typed.arrived), before = last(books);
    if (at === null || money === null) return stop(typed.day === '' && typed.arrived === '' ? "Type in the two things from the bank's page." : at === null ? 'Which day does the money leave?' : 'Type the amount like this: 1,486,202.91');
    if (typed.day <= before) return stop(`The last payment went out on ${longDay(dayOf(before)!)}. This one has to be later.`);
    const bills: Bill[] = []; for (const b of typed.bills) { const c = cents(b.typed); if (c === null) return stop('Type the amount of the bill like this: 1,210.00'); bills.push({ date: b.date, kind: b.kind, cents: c }); }
    try {
      const input = read(JSON.stringify(morning(books, typed.day, money, bills, new Set(typed.settled)))), answer = divide(input), open = doubts(books, typed.day, money, bills);
      return { known, says: `${weekday(at)}, ${longDay(at)}: ${dollars(BigInt(answer.output.distributable_cents))} to be divided${open.length ? '.' : ', and it comes out to the cent.'}`, stuck: false, doubts: open, ready: open.length === 0 || this.looked, input, answer };
    } catch (e) { return stop((e as Error).message); }
  }
  /** Everything that goes on paper, Corwin's page first. Empty as long as something is open. */
  papers(): Letter[] { const s = this.see(); return s.ready ? [toSign(s.input!, s.answer!), ...s.answer!.output.lines.map(l => letter(s.input!, s.answer!, l.code))] : []; }

  /** The money has left. This payment is one of the old ones now, and the next one is open. */
  keep(): { file: string; text: string } {
    const s = this.see(); if (!s.ready || !this.left) throw new Error('First the money has to leave.');
    const { day } = this.typed; this.#before = { books: this.books, typed: this.typed }; this.books = after(s.input!, s.answer!); this.typed = EMPTY();
    return { file: `books after ${day}.json`, text: JSON.stringify(this.books, null, 1) };
  }
  /** It has not left after all: the books and everything that was typed, as they were. */
  undo(): void { if (this.#before) { ({ books: this.books, typed: this.typed } = this.#before); this.#before = null; this.#left = ''; } }
  open(text: string): void {
    try { this.books = read(text); this.#wrong = null; this.typed = EMPTY(); this.#before = null; } catch (e) { this.#wrong = `${(e as Error).message}.`.replace(/\.\.$/, '.'); }
  }
  /** The bills that are already in the books and wait for this payment. */
  pile(): { id: string; text: string; amount: string; settled: boolean }[] { return pile(this.books).map(e => ({ id: e.id, text: `${(e as { note?: string }).note ?? e.kind}, ${longDay(dayOf(e.date)!)}`, amount: dollars(BigInt(e.amount_cents)), settled: this.typed.settled.includes(e.id) })); }
}
const EMPTY = (): Typed => ({ day: '', arrived: '', bills: [], settled: [] });
