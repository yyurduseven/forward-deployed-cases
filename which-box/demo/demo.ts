// Seven sizes and one line. Left of it compact is the better box, right of it roomy.
import { DATA } from './data.ts';

type Child = Node | string | null | false;
const h = (tag: string, attrs: Record<string, string | boolean | ((e: Event) => void)> = {}, ...kids: Child[]): HTMLElement => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) typeof v === 'function' ? el.addEventListener(k, v) : v === true ? el.setAttribute(k, '') : v !== false && el.setAttribute(k, v);
  el.append(...kids.filter((c): c is Node | string => c !== null && c !== false)); return el;
};
type Size = (typeof DATA.sizes)[number];
export interface Shown { value: number; low: number | null; high: number | null; pack: 'compact' | 'roomy' | 'undecided' }
export const STEPS: readonly { name: string; says: string }[] = [
  { name: 'As the spreadsheet did', says: 'Every complaint and every return, whatever is in it. The box is the one on the packing slip.' },
  { name: 'The box that the machine measured', says: "The slip says what somebody wanted to pack. The carrier's machine has seen what went out." },
  { name: 'One hurt bath, once', says: 'We read what was written. Late, wrong color and the lawn mower do not count, and one angry lady is one bath.' },
  { name: 'Only baths that had their 30 days', says: 'A bath that arrived last week looks healthy, because nobody has written yet.' },
  { name: 'The same baths in both boxes', says: 'One workshop hurts more baths than the other, in either box. Now each size is packed twice, in thought: all compact, and all roomy.' },
];
const LAST = STEPS.length - 1, FEWEST = DATA.settings.fewestParcels;
/** What one size is worth with another price for a hurt bath. The range moves with it, because freight has no doubt in it. */
export function shown(s: Size, step: number, cost: number): Shown {
  const base = DATA.settings.hurtCost, move = (x: number): number => (cost * (x + s.freight)) / base - s.freight; if (step < LAST) { const value = move(s.steps[step]!); return { value, low: null, high: null, pack: value > 0 ? 'roomy' : 'compact' }; }
  const low = move(s.roomyWorth.low), high = move(s.roomyWorth.high); return { value: move(s.roomyWorth.value), low, high, pack: Math.min(s.parcels.compact, s.parcels.roomy) < FEWEST ? 'undecided' : low > 0 ? 'roomy' : high < 0 ? 'compact' : 'undecided' };
}
const dollars = (x: number): string => `$${Math.abs(x).toFixed(Math.abs(x) < 10 ? 2 : 0)}`, count = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`, big = (s: string): string => s[0]!.toUpperCase() + s.slice(1), better = (x: number): string => (Math.abs(x) < 0.005 ? 'the two boxes the same' : `the ${x > 0 ? 'roomy' : 'compact'} box better by ${dollars(x)} a bath`);
const long = (m: number): string => (m < 18 ? count(Math.round(m), 'month') : `${Math.round(m / 12)} years`), day = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
/** Why this line says what it says, for somebody who has to sign it. */
export function because(s: Size, cost: number): string[] {
  const v = shown(s, LAST, cost), out: string[] = [], c = Math.round(s.hurtPer100.compact ?? 0), r = Math.round(s.hurtPer100.roomy ?? 0);
  if (Math.min(s.parcels.compact, s.parcels.roomy) < FEWEST) out.push(`Nobody can know this yet: only ${s.parcels.compact} compact and ${s.parcels.roomy} roomy had their 30 days, and we want ${FEWEST} of each.`);
  else out.push(`Of 100 such baths ${c} would arrive hurt in the compact box and ${r} in the roomy one, and the roomy one costs ${dollars(s.freight)} more to send. ${v.pack === 'undecided' ? `That would make ${better(v.value)}, and it could just as well be the other way round.` : `That makes ${better(v.value)}. It could be as little as ${dollars(v.pack === 'roomy' ? v.low! : v.high!)} and as much as ${dollars(v.pack === 'roomy' ? v.high! : v.low!)}.`}`);
  if (s.now.since) out.push(`Since ${day(s.now.since)} almost everything goes out ${s.now.compact > s.now.roomy ? 'compact' : 'roomy'}, and before that it was the other box. Nobody has approved it. Leaving it open means leaving it like that.`);
  if (v.pack === 'undecided') out.push(v.low !== null && Math.max(Math.abs(v.low), Math.abs(v.high!)) < 4 ? `It hardly matters: at most about ${dollars(Math.max(Math.abs(v.low), Math.abs(v.high!)))} a bath, whichever it is. Choose by something else.` : `If the difference is about as large as it looks, every second bath in the other box would show it after ${long(s.months ?? 0)}.`);
  if (s.workshops.length === 2 && Math.sign(s.workshops[0]!.value) !== Math.sign(s.workshops[1]!.value)) out.push(`The two workshops do not agree. ${s.workshops.map(w => `For ${w.name} it is ${better((cost * (w.value + s.freight)) / DATA.settings.hurtCost - s.freight).replace(' better by', ', by')}`).join('. ')}.`);
  if (s.stands !== null && v.pack === s.pack) out.push(s.stands ? 'The garden centers never write. Even if every one of them had got this box, the line would stand.' : 'The garden centers never write. If all of them had got this box, this line would not stand. Open the drawer with the slips before you sign it.');
  if (s.turnsAt !== null && s.turnsAt < 400 && v.pack !== 'undecided') out.push(`This line turns if a hurt bath costs ${s.turnsAt > cost ? 'more' : 'less'} than about $${Math.round(s.turnsAt)}.`);
  return out;
}
const WHY: Record<string, string> = { 'before-rule': 'went out before the rule began', 'no-rule': 'are of a size without a rule', 'two-boxes': 'show two different boxes for one bath', 'no-box': 'have no measures that can be read', 'other-box': 'fit neither of our boxes', 'unknown-size': 'are of a size that we do not have', 'unknown-parcel': 'have a number that we do not know' };

function mount(root: HTMLElement): void {
  root.classList.add('wb'); let step = 0, cost: number = DATA.settings.hurtCost, who: string = 'heron', young = false;
  const list = h('div', { class: 'wb-sizes' }), how = h('div', { class: 'wb-steps' }), says = h('p', { class: 'wb-says', 'aria-live': 'polite' }), detail = h('div', { class: 'wb-detail', 'aria-live': 'polite' }), price = h('b', {}), card = h('div', { class: 'wb-card' });
  const slide = h('input', { type: 'range', min: '20', max: '200', step: '1', value: String(cost), 'data-k': 'cost', 'aria-label': 'What one hurt bath costs', input: e => { cost = Number((e.target as HTMLInputElement).value); draw(); } });
  const SPAN = 20, x = (v: number): number => 50 + (Math.max(-SPAN, Math.min(SPAN, v)) / SPAN) * 50;
  const draw = (): void => {
    price.textContent = `$${cost}`; says.textContent = STEPS[step]!.says;
    how.replaceChildren(...STEPS.map((s, i) => h('button', { type: 'button', 'data-k': `step-${i}`, 'aria-pressed': String(i === step), click: () => { step = i; draw(); } }, `${i + 1}. ${s.name}`)));
    list.replaceChildren(...DATA.sizes.map(s => {
      const v = shown(s, step, cost), bar = h('i', { class: 'wb-range' }), dot = h('i', { class: 'wb-dot' }); if (v.low !== null) { bar.style.left = `${x(v.low)}%`; bar.style.width = `${Math.max(0.6, x(v.high!) - x(v.low))}%`; } else bar.hidden = true; dot.style.left = `${x(v.value)}%`;
      return h('button', { type: 'button', class: 'wb-size', 'data-k': `size-${s.size}`, 'data-v': v.pack, 'aria-pressed': String(who === s.size), click: () => { who = s.size; draw(); } }, h('span', { class: 'wb-name' }, s.size), h('span', { class: 'wb-line' }, bar, dot), h('span', { class: 'wb-pack' }, v.pack === 'undecided' ? 'nobody can know' : v.pack));
    }));
    const s = DATA.sizes.find(z => z.size === who)!, v = shown(s, step, cost);
    detail.replaceChildren(h('h4', {}, `${big(s.size)}: ${v.pack}`), ...(step === LAST ? because(s, cost) : [`Counting like this makes ${better(v.value)}. ${step === 0 ? 'Go on, step by step, and see if it stays there.' : ''}`]).map(t => h('p', {}, t)));
    const w = young ? DATA.monday.newest : DATA.monday.complete;
    card.replaceChildren(h('p', { class: 'wb-buttons' }, h('button', { type: 'button', 'data-k': 'old', 'aria-pressed': String(!young), click: () => { young = false; draw(); } }, 'The last complete week'), h('button', { type: 'button', 'data-k': 'new', 'aria-pressed': String(young), click: () => { young = true; draw(); } }, 'The week that has just ended')),
      h('p', { class: 'wb-big' }, h('b', {}, String(w.hurt)), ` hurt of ${w.parcels} baths`), h('p', {}, `${day(w.from)} to ${day(w.to)}, ${w.to.slice(0, 4)}. `, young ? `This card says nothing yet. At the end of a week only about ${Math.round(DATA.monday.usual)} of 100 reports are there. That is why it does not hang next to the coffee machine.` : 'Everybody had the time to write.'));
  };
  const a = DATA.invoice, asked = a.ask.filter(q => (q.supplier as string) !== 'nobody knows who'), whole = (x: number): string => `$${Math.round(Math.abs(x))}`;
  root.replaceChildren(
    h('section', {}, h('p', { class: 'wb-ends' }, h('span', {}, 'compact is better'), h('span', {}, 'roomy is better')), list, h('div', { class: 'wb-how' }, h('div', {}, how, says), h('div', {}, h('label', { class: 'wb-cost' }, h('span', {}, 'One hurt bath costs ', price), slide), detail))),
    h('section', {}, h('h3', {}, 'An invoice comes in'), h('p', {}, `${a.lines} lines from Dropwell for February. If the rule had begun on February 1: ${a.judged} baths could be judged, and ${a.wrong} went out in the other box. That makes ${count(asked.length, 'question')} and not ${a.wrong} accusations.`),
      h('ul', { class: 'wb-ask' }, ...asked.map(q => h('li', {}, h('b', {}, `${q.supplier}, ${q.size}: `), `${count(q.n, 'bath')} went out ${q.rule === 'roomy' ? 'compact' : 'roomy'}. ${q.slipSaysRule / q.n > 0.4 ? `On ${q.slipSaysRule} slips it says ${q.rule}. Did you run out of boxes?` : 'What happened?'}`, h('small', {}, `Freight ${q.dollars < 0 ? `saved ${whole(q.dollars)}` : `cost ${whole(q.dollars)} more`}${q.hurtDollars !== null && Math.abs(q.hurtDollars) >= 5 ? `, and the hurt baths ${q.hurtDollars > 0 ? `will cost about ${whole(q.hurtDollars)} more` : `about ${whole(q.hurtDollars)} less`}` : ''}.`)))),
      h('p', { class: 'wb-mute' }, `Nobody is asked about the rest: ${Object.entries(a.notJudged).map(([k, n]) => `${n} ${n === 1 ? (WHY[k] ?? k).replace(/^are /, 'is ').replace(/^have /, 'has ').replace(/^fit /, 'fits ').replace(/^show /, 'shows ') : WHY[k] ?? k}`).join(', ')}.`)),
    h('section', {}, h('h3', {}, 'Monday, next to the coffee machine'), card));
  draw();
}
if (typeof document !== 'undefined') for (const el of document.querySelectorAll<HTMLElement>('[data-demo="which-box"]')) mount(el);
