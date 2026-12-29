// Two screens. The old sheet, with its mistakes to be repaired one by one. And Odette's page: two things from the bank, and everybody's page comes out.
import type { Input } from '../fund/types.ts';
import { read } from '../src/books.ts';
import { readings, refusedBills } from '../src/corwin.ts';
import { dayOf, longDay, weekday } from '../src/days.ts';
import { divide } from '../src/divide.ts';
import { doubts } from '../src/doubts.ts';
import { letter } from '../src/letter.ts';
import type { Block, Letter } from '../src/letter.ts';
import { dollars } from '../src/money.ts';
import { KINDS, after, morning, old, planned } from '../src/morning.ts';
import type { Bill } from '../src/morning.ts';
import { MISTAKES, withMistakes } from '../src/sheet.ts';
import { LEDGER } from './ledger.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
export const cents = (text: string): number | null => { const m = /^\s*\$?\s*(\d{1,3}(?:,?\d{3})*)(?:\.(\d{2}))?\s*$/.exec(text); return m ? Number(m[1]!.replace(/,/g, '') + (m[2] ?? '00')) : null; };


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
  const fixes = MISTAKES.map(m => h('label', { class: 'wg-fix' }, h('input', { type: 'checkbox', 'data-k': `fix-${m.id}`, change: e => { (e.target as HTMLInputElement).checked ? broken.delete(m.id) : broken.add(m.id); draw(); } }), h('span', {}, h('b', {}, m.name), ` ${m.says}`)));
  draw(); return h('section', { class: 'wg-was' }, h('h3', {}, 'Repair the old sheet'), h('p', {}, 'Five mistakes. Tick one, and see whose money it was.'), h('div', { class: 'wg-two' }, h('div', {}, ...fixes), h('div', {}, h('table', { class: 'wg-off' }, h('caption', {}, 'The two old payments together'), body, h('tfoot', {}, h('tr', {}, h('th', { scope: 'row' }, 'All together'), h('td', { class: 'wg-bar' }, h('span')), h('td', { class: 'wg-num' }, '0.00')))), end)));
}

const rows = (b: Block): HTMLElement => h('table', { class: 'wg-rows' }, h('tbody', {}, ...b.rows.map(r => h('tr', { 'data-op': r.op ?? '' }, h('th', { scope: 'row' }, r.text, r.math !== undefined && h('small', {}, r.math)), h('td', { class: 'wg-op' }, r.op === '-' ? '−' : r.op === '=' ? '=' : r.op ?? ''), h('td', { class: 'wg-num' }, r.amount)))));
const stretch = (d: NonNullable<Block['days']>[number]): HTMLElement => h('div', { class: 'wg-days' }, h('table', {}, h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, 'From and to'), h('th', { scope: 'col' }, 'Days'), h('th', { scope: 'col' }, 'On'), h('th', { scope: 'col' }, 'Days × money'))), h('tbody', {}, ...d.rows.map(r => h('tr', {}, h('td', {}, `${r.from} to ${r.to}`), h('td', { class: 'wg-num' }, String(r.days)), h('td', { class: 'wg-num' }, r.on), h('td', { class: 'wg-num' }, r.product))), d.rows.length > 1 && h('tr', { class: 'wg-sum' }, h('td', {}, 'Together'), h('td'), h('td'), h('td', { class: 'wg-num' }, d.sum)))), h('p', {}, `${d.math} = `, h('b', {}, d.earned)));
const block = (b: Block): HTMLElement => h('section', {}, h('h5', {}, b.title), ...(b.days ?? []).map(stretch), rows(b), b.note !== undefined && h('p', { class: 'wg-note' }, b.note));
export const paper = (l: Letter, fund: string): HTMLElement[] => l.sheets.map((s, i) => h('article', { class: 'wg-paper' }, h('header', {}, h('span', {}, fund), h('span', {}, l.name), h('span', {}, `Part ${i + 1} of ${l.sheets.length}`)), h('h4', {}, s.title), ...s.blocks.map(block)));

function corwin(books: Input): HTMLElement {
  const a = divide(books), now = a.all.at(-1)!, money = (x: bigint) => (x === 0n ? '0.00' : `${x < 0n ? '−' : '+'}${dollars(x < 0n ? -x : x)}`), pmm = books.fund.manager, travel = refusedBills(books);
  return h('article', { class: 'wg-paper' }, h('header', {}, h('span', {}, books.fund.name), h('span', {}, 'For Corwin Pell, to sign')), h('h4', {}, `Who gets what on ${longDay(now.day)}`),
    h('table', { class: 'wg-rows' }, h('tbody', {}, ...a.output.lines.map(l => h('tr', {}, h('th', { scope: 'row' }, books.fund.register.find(p => p.code === l.code)!.name, l.correction_cents !== 0 && h('small', {}, `with ${money(BigInt(l.correction_cents))} for ${old(books)}`)), h('td', { class: 'wg-op' }), h('td', { class: 'wg-num' }, dollars(BigInt(l.total_cents))))), h('tr', { 'data-op': '=' }, h('th', { scope: 'row' }, 'All together'), h('td', { class: 'wg-op' }, '='), h('td', { class: 'wg-num' }, dollars(now.amount))))),
    block({ title: 'The money', rows: [{ text: 'What has arrived', amount: dollars(now.proceeds), op: '+' }, ...now.deducted.map(e => ({ text: `Bill of ${longDay(dayOf(e.date)!)}, ${e.kind}`, amount: dollars(BigInt(e.amount_cents)), op: '-' as const })), { text: 'To be divided', amount: dollars(now.amount), op: '=' }] }),
    h('section', {}, h('h5', {}, 'What you have to know before you sign'), ...travel.map(e => h('p', {}, h('b', {}, `The bill of ${dollars(BigInt(e.amount_cents))} for travel is yours. `), 'By Article 1 the Manager pays for its own travel, so it is not taken from the sale.')),
      ...readings(books).map(({ reading: r, change }) => h('div', { class: 'wg-reading' }, h('p', {}, h('b', {}, `${r.rule}. `), `"${r.sentence}"`), h('p', {}, `We read: ${r.ours} It could be read: ${r.other}`), h('p', {}, 'With the other reading, your own payment changes by ', h('b', {}, money(change.get(pmm)!)), r.also ? `. ${r.also}` : '.')))),
    h('p', { class: 'wg-sign' }, 'Signed'));
}

function office(books: Input, live: boolean): HTMLElement {
  const start = (b: Input): void => { books = b; const known = !live && planned(b); day = known ? b.distribution.pay_date : ''; arrived = known ? dollars(BigInt(b.distribution.proceeds_cents)) : ''; bills = []; fee = false; second = false; last = Math.max(...b.ledger.distributions.map(d => dayOf(d.pay_date)!)); };
  /** `bills`: as somebody types them, so an amount can still be half a number. */ let day = '', arrived = '', fee = false, bills: { date: string; kind: Bill['kind']; typed: string }[] = [], who = books.fund.register.find(p => p.code !== books.fund.manager)!.code, second = false, last = 0; start(books);
  const mine = (): Input => { const list = bills.map(b => { const c = cents(b.typed); if (c === null) throw new Error('Type the amount of the bill like this: 1,210.00'); return { date: b.date, kind: b.kind, cents: c }; }); return read(JSON.stringify(morning(books, day, cents(arrived)!, [...(fee ? [{ date: day, kind: 'bank' as const, cents: 4550 }] : []), ...list]))); };
  const pile = h('div', { class: 'wg-pile' }), keep = h('button', { type: 'button', 'data-k': 'keep' }, 'Keep this payment in the books') as HTMLButtonElement, dayField = h('input', { type: 'date', 'data-k': 'day', input: e => { day = (e.target as HTMLInputElement).value; draw(); } }) as HTMLInputElement, moneyField = h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'data-k': 'arrived', input: e => { arrived = (e.target as HTMLInputElement).value; draw(); } }) as HTMLInputElement, feeField = h('input', { type: 'checkbox', 'data-k': 'fee', change: e => { fee = (e.target as HTMLInputElement).checked; draw(); } }) as HTMLInputElement;
  const fields = (): void => {
    dayField.value = day; moneyField.value = arrived; feeField.checked = fee;
    pile.replaceChildren(...bills.map((b, i) => h('div', { class: 'wg-bill' }, h('span', {}, 'A bill for '), h('select', { 'aria-label': 'What the bill is for', 'data-k': `kind-${i}`, change: e => { b.kind = (e.target as HTMLSelectElement).value as Bill['kind']; draw(); } }, ...KINDS.map(([k, name]) => h('option', { value: k, selected: k === b.kind }, name))), h('span', {}, ' of '), h('input', { type: 'date', 'aria-label': 'The day on the bill', 'data-k': `date-${i}`, value: b.date, input: e => { b.date = (e.target as HTMLInputElement).value; draw(); } }), h('input', { type: 'text', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'The amount of the bill', placeholder: '1,210.00', 'data-k': `bill-${i}`, value: b.typed, input: e => { b.typed = (e.target as HTMLInputElement).value; draw(); } }), h('button', { type: 'button', 'data-k': `drop-${i}`, click: () => { bills.splice(i, 1); fields(); draw(); } }, 'Take it away'))),
      h('button', { type: 'button', 'data-k': 'more', click: () => { bills.push({ date: day, kind: 'legal', typed: '' }); fields(); draw(); } }, 'Another bill has come'));
  };
  const says = h('p', { class: 'wg-says', role: 'status' }), wonder = h('div', { class: 'wg-wonder', 'aria-live': 'polite' }), printer = h('button', { type: 'button', 'data-k': 'print' }, 'Print everything') as HTMLButtonElement, list = h('div', { class: 'wg-list' }), sheet = h('div', { class: 'wg-sheet' }); /** What was on the screen when somebody said that they have looked again. With other numbers they have to look again. */ let looked = '';
  const draw = (): void => {
    const at = dayOf(day), money = cents(arrived); let input: Input, answer; wonder.replaceChildren(); printer.disabled = keep.disabled = true;
    try {
      if (at !== null && at <= last) throw new Error(`The last payment went out on ${longDay(last)}. This one has to be later.`); if (at === null || money === null) throw new Error(day === '' && arrived === '' ? "Type in the two things from the bank's page." : at === null ? 'Which day does the money leave?' : 'Type the amount like this: 1,486,202.91');
      input = mine(); answer = divide(input);
    } catch (e) { says.textContent = (e as Error).message; says.dataset['v'] = 'no'; list.replaceChildren(); sheet.replaceChildren(); return; }
    delete says.dataset['v']; const open = doubts(books, day, money), now = `${day} ${money}`; says.textContent = `${weekday(at)}, ${longDay(at)}: ${dollars(BigInt(answer.output.distributable_cents))} to be divided${open.length ? '.' : ', and it comes out to the cent.'}`;
    if (open.length) wonder.replaceChildren(...open.map(t => h('p', {}, t)), h('label', { class: 'wg-fix' }, h('input', { type: 'checkbox', 'data-k': 'looked', checked: looked === now, change: e => { looked = (e.target as HTMLInputElement).checked ? now : ''; draw(); } }), h('span', {}, "I have looked at the bank's page again, and it is right."))); printer.disabled = keep.disabled = open.length > 0 && looked !== now;
    const line = (code: string, name: string, amount: string) => h('button', { type: 'button', 'data-k': `who-${code}`, 'aria-pressed': String(who === code), click: () => { who = code; second = false; draw(); } }, h('span', {}, name), h('b', {}, amount));
    list.replaceChildren(...answer.output.lines.map(l => line(l.code, books.fund.register.find(p => p.code === l.code)!.name, dollars(BigInt(l.total_cents)))), line('SIGN', 'The page that Corwin signs', ''));
    if (who === 'SIGN') { sheet.replaceChildren(corwin(input)); return; }
    const pages = paper(letter(input, answer, who), books.fund.name);
    sheet.replaceChildren(pages[second ? 1 : 0]!, h('p', { class: 'wg-turn' }, h('button', { type: 'button', 'data-k': 'turn', click: () => { second = !second; draw(); sheet.scrollIntoView({ block: 'start' }); } }, second ? 'Back to part 1' : `Part 2: ${old(input)}`)));
  };
  const field = (label: string, el: HTMLElement) => h('label', {}, label, el), kept = h('p', { class: 'wg-kept', role: 'status' });
  const print = (): void => { const input = mine(), answer = divide(input); document.getElementById('print')!.replaceChildren(corwin(input), ...answer.output.lines.flatMap(l => paper(letter(input, answer, l.code), books.fund.name))); window.print(); };
  const box = h('section', { class: 'wg-office' }, h('h3', {}, 'The morning on which the money leaves'), h('p', {}, "Two things from the bank's page go in. Everybody's page comes out, and each line on it can be done again with a pencil."),
    h('div', { class: 'wg-in' }, field('The money leaves on', dayField), field('This has arrived', moneyField), h('label', { class: 'wg-fix' }, feeField, h('span', {}, 'The bank has charged 45.50 for the transfers'))), pile,
    says, wonder, h('p', { class: 'wg-turn wg-do' }, live && printer, keep, live && h('label', { class: 'wg-open' }, 'Open the books of last time ', h('input', { type: 'file', accept: '.json', 'data-k': 'open', change: e => { const file = (e.target as HTMLInputElement).files?.[0]; void file?.text().then(t => { try { start(read(t)); fields(); draw(); } catch (x) { says.textContent = `These are not the books: ${(x as Error).message}`; says.dataset['v'] = 'no'; } }); } }))), kept, h('div', { class: 'wg-desk' }, list, sheet));
  printer.addEventListener('click', print);
  keep.addEventListener('click', () => {
    const input = mine(), next = after(input, divide(input)), day_ = input.distribution.pay_date; start(next); fields(); draw();
    kept.textContent = `The payment of ${longDay(dayOf(day_)!)} is in the books. ${live ? 'They are in your downloads. Open them here next time.' : 'This page is ready for the next one: the two hundred thousand that the buyer has kept back, for example.'}`;
    if (live) { const a = h('a', { download: `books after ${day_}.json`, href: URL.createObjectURL(new Blob([JSON.stringify(next, null, 1)], { type: 'application/json' })) }) as HTMLAnchorElement; a.click(); }
  }); fields();
  draw(); return box;
}

if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="who-gets-what"]')) { const books = read(LEDGER), live = el.hasAttribute('data-live'); el.classList.add('wg'); el.replaceChildren(...(live ? [office(books, true)] : [was(books), office(books, false)])); }
