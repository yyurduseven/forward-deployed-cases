// Two screens. The old sheet, with its mistakes to be repaired one by one. And Odette's desk: two things from the bank, and everybody's page comes out.
// Nothing is decided in here. What may be shown and printed is in src/desk.ts.
import type { Input } from '../fund/types.ts';
import { read } from '../src/books.ts';
import { dayOf, longDay } from '../src/days.ts';
import { Desk } from '../src/desk.ts';
import type { TypedBill } from '../src/desk.ts';
import type { Block, Letter, Stretches } from '../src/letter.ts';
import { dollars } from '../src/money.ts';
import { KINDS, last, old } from '../src/morning.ts';
import { MISTAKES, withMistakes } from '../src/sheet.ts';
import { LEDGER } from './ledger.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
const value = (e: Event): string => (e.target as HTMLInputElement).value, ticked = (e: Event): boolean => (e.target as HTMLInputElement).checked;
const tick = (key: string, on: boolean, change: (yes: boolean) => void, ...text: Child[]): HTMLElement => h('label', { class: 'wg-fix' }, h('input', { type: 'checkbox', 'data-k': key, checked: on, change: e => change(ticked(e)) }), h('span', {}, ...text));
const button = (key: string, text: string, click: () => void, off = false): HTMLElement => h('button', { type: 'button', 'data-k': key, disabled: off, click }, text);

function was(books: Input): HTMLElement {
  const broken = new Set(MISTAKES.map(m => m.id)), right = withMistakes(books, new Set()), people = [...right.keys()].sort((a, b) => (a === books.fund.manager ? 1 : b === books.fund.manager ? -1 : a < b ? -1 : 1)), name = (code: string) => books.fund.register.find(p => p.code === code)!.name;
  const most = 24_000_00, body = h('tbody'), end = h('p', { class: 'wg-end', 'aria-live': 'polite' });
  const draw = (): void => {
    const now = withMistakes(books, broken), off = new Map(people.map(c => [c, now.get(c)! - right.get(c)!]));
    body.replaceChildren(...people.map(c => {
      const x = off.get(c)!, bar = h('i', { 'data-v': x < 0n ? 'less' : 'more' }); bar.style.width = `${Math.min(50, (Math.abs(Number(x)) / most) * 50)}%`; if (x === 0n) bar.hidden = true;
      return h('tr', {}, h('th', { scope: 'row' }, name(c), c === books.fund.manager && h('small', {}, ' the Manager')), h('td', { class: 'wg-bar' }, h('span', {}, bar)), h('td', { class: 'wg-num' }, x === 0n ? 'right' : `${dollars(x < 0n ? -x : x)} ${x < 0n ? 'too little' : 'too much'}`));
    }));
    end.textContent = broken.size === MISTAKES.length ? 'This is what was paid. The sum was right to the cent, both times, and not one of the eight amounts was.' : broken.size > 0 ? 'The sum is still right to the cent. It always was.' : 'Now everybody has what the agreement says.';
  };
  const fixes = MISTAKES.map(m => tick(`fix-${m.id}`, false, yes => { yes ? broken.delete(m.id) : broken.add(m.id); draw(); }, h('b', {}, m.name), ` ${m.says}`));
  draw(); return h('section', { class: 'wg-was' }, h('h3', {}, 'Repair the old sheet'), h('p', {}, 'Five mistakes. Tick one to repair it, and see whose money it was.'), h('div', { class: 'wg-two' }, h('div', {}, ...fixes), h('div', {}, h('table', { class: 'wg-off' }, h('caption', {}, 'The two old payments together'), body, h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'All together'), h('td', { class: 'wg-bar' }, h('span')), h('td', { class: 'wg-num' }, '0.00')))), end)));
}

const rows = (b: Block): HTMLElement => h('table', { class: 'wg-rows' }, h('tbody', {}, ...b.rows.map(r => h('tr', { 'data-op': r.op ?? '' }, h('th', { scope: 'row' }, r.text, r.math !== undefined && h('small', {}, r.math)), h('td', { class: 'wg-op' }, r.op === '-' ? '−' : r.op ?? ''), h('td', { class: 'wg-num' }, r.amount)))));
const stretch = (d: Stretches): HTMLElement => h('div', { class: 'wg-days' }, d.old !== undefined && h('p', { class: 'wg-note' }, `Return owing from closed years: ${d.old.math} = ${d.old.amount}.${d.old.note ? ` ${d.old.note}` : ''}`), h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'From and to'), h('th', { scope: 'col' }, 'Days'), h('th', { scope: 'col' }, 'On'), h('th', { scope: 'col' }, 'Days × money'))), h('tbody', {}, ...d.rows.map(r => h('tr', {}, h('td', {}, `${r.from} to ${r.to}`), h('td', { class: 'wg-num' }, String(r.days)), h('td', { class: 'wg-num' }, r.on), h('td', { class: 'wg-num' }, r.product))), d.rows.length > 1 && h('tr', { class: 'wg-sum' }, h('td', {}, 'Together'), h('td'), h('td'), h('td', { class: 'wg-num' }, d.sum)))), h('p', {}, `${d.math} = `, h('b', {}, d.earned)));
const block = (b: Block): HTMLElement => h('section', {}, h('h5', {}, b.title), ...(b.says ?? []).map(s => h('p', { class: 'wg-reading' }, s.lead !== undefined && h('b', {}, s.lead), s.text)), ...(b.days ?? []).map(stretch), b.rows.length > 0 && rows(b), b.note !== undefined && h('p', { class: 'wg-note' }, b.note));
/** What stands on top of every sheet of paper, so that fifty of them can be sorted into eight envelopes. */
const head = (l: Letter, part: number, fund: string): Child[] => [h('span', {}, l.name), h('span', {}, `${fund}, ${l.day}`), l.sheets.length > 1 && h('span', {}, `Part ${part + 1} of ${l.sheets.length}`)];
const paper = (l: Letter, part: number, fund: string, printed: boolean): HTMLElement => { const s = l.sheets[part]!, body: Child[] = [h('h4', {}, s.title), ...s.blocks.map(block), s.sign !== undefined && h('p', { class: 'wg-sign' }, s.sign)];
  // a browser prints the head of a table again on every sheet
  return printed ? h('table', { class: 'wg-paper', 'data-who': l.code }, h('thead', {}, h('tr', {}, h('th', {}, h('header', {}, ...head(l, part, fund))))), h('tbody', {}, h('tr', {}, h('td', {}, ...body)))) : h('article', { class: 'wg-paper', 'data-who': l.code }, h('header', {}, ...head(l, part, fund)), ...body); };
export const sheets = (letters: readonly Letter[], fund: string): HTMLElement[] => letters.flatMap(l => l.sheets.map((_, i) => paper(l, i, fund, true)));

export function office(books: Input, live: boolean): HTMLElement {
  const desk = new Desk(books, !live), fund = books.fund.name; let who = live ? 'SIGN' : books.fund.register.find(p => p.code !== books.fund.manager)!.code, second = false, kept = '';
  const name = (code: string): string => (code === 'SIGN' ? 'the page that Corwin signs' : books.fund.register.find(p => p.code === code)!.name), fee = h('div');
  const known = h('p', { class: 'wg-known' }), fields = h('div', { class: 'wg-in' }), bills = h('div', { class: 'wg-pile' }), says = h('p', { class: 'wg-says', role: 'status' }), wonder = h('div', { class: 'wg-wonder', 'aria-live': 'polite' }), acts = h('div'), done = h('p', { class: 'wg-kept', role: 'status' }), list = h('div', { class: 'wg-list' }), sheet = h('div', { class: 'wg-sheet' });
  const type = (what: Partial<Desk['typed']>, again = false): void => { desk.typed = { ...desk.typed, ...what }; kept = ''; if (again) form(); draw(); };
  const change = (i: number, what: Partial<TypedBill>): void => type({ bills: desk.typed.bills.map((b, j) => (j === i ? { ...b, ...what } : b)) });
  const field = (label: string, el: HTMLElement): HTMLElement => h('label', {}, label, el);
  /** The fields are only made again when something else than typing has changed them. Otherwise the cursor would jump. */
  const form = (): void => {
    const t = desk.typed, pile = desk.pile();
    fields.replaceChildren(field('The money leaves on', h('input', { type: 'date', 'data-k': 'day', value: t.day, input: e => type({ day: value(e) }) })), field('This has arrived', h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-k': 'arrived', value: t.arrived, input: e => type({ arrived: value(e) }) })));
    bills.replaceChildren(
      pile.length > 0 && h('fieldset', {}, h('legend', {}, 'These bills are taken off. Tick one only if it was paid out of money that Corwin had called, before the sale. Then it is not taken off.'), ...pile.map(b => tick(`settled-${b.id}`, b.settled, yes => type({ settled: yes ? [...desk.typed.settled, b.id] : desk.typed.settled.filter(x => x !== b.id) }), h('b', {}, b.amount), ` ${b.text}`))) || '',
      ...t.bills.map((b, i) => h('div', { class: 'wg-bill' }, h('span', {}, 'A bill for '), h('select', { 'aria-label': 'What the bill is for', 'data-k': `kind-${i}`, change: e => change(i, { kind: value(e) as TypedBill['kind'] }) }, ...KINDS.map(([k, name]) => h('option', { value: k, selected: k === b.kind }, name))), h('span', {}, ' of '), h('input', { type: 'date', 'aria-label': 'The day on the bill', 'data-k': `date-${i}`, value: b.date, input: e => change(i, { date: value(e) }) }), h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'The amount of the bill', placeholder: '1,210.00', 'data-k': `bill-${i}`, value: b.typed, input: e => change(i, { typed: value(e) }) }), button(`drop-${i}`, 'Take it away', () => type({ bills: desk.typed.bills.filter((_, j) => j !== i) }, true)))),
      fee, button('more', 'Another bill has come', () => type({ bills: [...desk.typed.bills, { date: desk.typed.day, kind: 'bank', typed: '' }] }, true)));
  };
  const draw = (): void => {
    const focus = (document.activeElement as HTMLElement | null)?.dataset?.['k'], s = desk.see(); known.textContent = s.known; says.textContent = s.says; s.stuck ? (says.dataset['v'] = 'no') : delete says.dataset['v'];
    wonder.replaceChildren(...s.doubts.map(t => h('p', {}, t)), ...(s.doubts.length ? [tick('looked', desk.looked, yes => { desk.looked = yes; draw(); }, "I have looked at the bank's page and at the bills again, and all of this is right.")] : []));
    done.textContent = kept; const again = desk.fee(), sent = desk.people.filter(p => desk.printed(p)).length;
    fee.replaceChildren(...(again ? [h('p', { class: 'wg-note' }, `On the day of the last payment the bank charged ${dollars(BigInt(again.cents))}. Has it charged for this one, too? Afterward there is no place for that bill.`), button('fee', `Yes, it has charged ${dollars(BigInt(again.cents))}`, () => type({ bills: [...desk.typed.bills, { date: again.date, kind: again.kind, typed: dollars(BigInt(again.cents)) }] }, true))] : []));
    acts.replaceChildren(...(live ? [h('p', { class: 'wg-turn wg-do' }, button('print', `Print ${name(who)}`, () => window.print(), !s.ready), h('span', { class: 'wg-note', role: 'status' }, sent === desk.people.length ? `All ${sent} have gone to the printer.` : sent ? `${sent} of ${desk.people.length} have gone to the printer. This is the next one.` : 'One person after the other, so that nobody has the page of somebody else on the back.'))] : []),
      ...(s.ready ? [tick('left', desk.left, yes => { desk.left = yes; draw(); }, "The money has left on this day, and the bank's page shows all eight amounts exactly as they stand in the list. (If one is different, do not keep the payment. These books would say that the right amount was paid. Call us.)")] : []),
      h('p', { class: 'wg-turn wg-do' }, button('keep', 'Keep this payment in the books', keep, !s.ready || !desk.left), desk.canUndo && button('undo', `The money of ${longDay(dayOf(last(desk.books))!)} has not left: take it out of the books again`, () => { desk.undo(); kept = live ? 'The payment is out of the books again. Throw away the file that you have saved.' : 'The payment is out of the books again.'; form(); draw(); })));
    if (s.stuck) { list.replaceChildren(); sheet.replaceChildren(); } else {
      const { input, answer } = s, line = (code: string, amount: string): HTMLElement => h('button', { type: 'button', 'data-k': `who-${code}`, 'aria-pressed': String(who === code), click: () => { who = code; second = false; draw(); if (sheet.getBoundingClientRect().top > window.innerHeight * 0.8) sheet.scrollIntoView({ block: 'start' }); } }, h('span', {}, code === 'SIGN' ? 'The page that Corwin signs' : name(code), desk.printed(code) && h('small', {}, ' printed')), h('b', {}, amount));
      list.replaceChildren(...answer!.output.lines.map(l => line(l.code, dollars(BigInt(l.total_cents)))), line('SIGN', ''));
      const l = desk.page(who)!, part = second && l.sheets.length > 1 ? 1 : 0;
      sheet.replaceChildren(paper(l, part, fund, false), ...(l.sheets.length > 1 ? [h('p', { class: 'wg-turn' }, button('turn', part ? 'Back to part 1' : `Part 2: ${old(input!)}`, () => { second = !second; draw(); sheet.scrollIntoView({ block: 'start' }); }))] : []));
    }
    if (focus) box.querySelector<HTMLElement>(`[data-k="${focus}"]`)?.focus();
  };
  const keep = (): void => {
    const { day } = desk.see().answer!.all.at(-1)!, { file, text } = desk.keep(), now = desk.books.ledger.distributions.length;
    kept = `The payment of ${longDay(day)} is in the books, and the page is empty again. ${live ? 'The books are in your downloads. Next time you open that file here first.' : `You can try number ${now + 1} now: in December the buyer pays the 200,000.00 that he has kept back.`}`;
    second = false; if (live) who = 'SIGN'; form(); draw();
    if (live) (h('a', { download: file, href: URL.createObjectURL(new Blob([text], { type: 'application/json' })) }) as HTMLAnchorElement).click();
  };
  const box = h('section', { class: 'wg-office' }, h('h3', {}, 'The morning on which the money leaves'), h('p', {}, "Two things from the bank's page go in. Everybody's page comes out, and every amount of this payment can be worked out again with a pencil."),
    known, live && h('p', {}, h('label', { class: 'wg-open' }, 'Open the books that you have saved ', h('input', { type: 'file', accept: '.json', 'data-k': 'open', change: e => { const file = (e.target as HTMLInputElement).files?.[0]; void file?.text().then(t => { desk.open(t); kept = ''; form(); draw(); }); } }))),
    fields, bills, says, wonder, acts, done, h('div', { class: 'wg-desk' }, list, sheet));
  // However somebody prints, with our button or with the keyboard: it is the page on the desk as it is now, and nothing if a question is open.
  if (live) {
    const out = document.getElementById('print')!; let given = false;
    window.addEventListener('beforeprint', () => { const l = desk.paper(who); given = l !== null; out.replaceChildren(...(l ? sheets([l], fund) : [h('p', {}, 'Nothing is printed as long as a question is open.')])); });
    window.addEventListener('afterprint', () => { out.replaceChildren(); if (given) { who = desk.next(who) ?? who; second = false; draw(); } });
  }
  form(); draw(); return box;
}

if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="who-gets-what"]')) { const books = read(LEDGER), live = el.hasAttribute('data-live'); el.classList.add('wg'); el.replaceChildren(...(live ? [office(books, true)] : [was(books), office(books, false)])); }
