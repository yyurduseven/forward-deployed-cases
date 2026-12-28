// Fits what matters into the space there is. The worst comes first, and nothing is left out in silence.
import { warning, type Reading } from './fetch.ts';
import { pieces, type Item, type Kind, type Piece } from './marks.ts';
import { name, nice, ourSide, role, words, type Message } from './types.ts';

export interface Quote { id: string; n: number; who: string; day: string; text: string }
export interface Line { quote: Quote; /** Earlier messages that belong to it. */ with: Quote[]; /** A newer message that says otherwise, or the one that ended it. */ against: Quote | null; note: string }
export interface Section { title: string; lines: Line[] }
export interface Card {
  warnings: string[]; waiting: Quote[]; sections: Section[]; latest: Quote[];
  /** What did not fit, in plain words. */ cut: string[];
  /** Everything a reader of this card has seen. */ shown: string[];
  words: number; /** Longer than asked, because the important things need it. */ over: boolean;
  readUpTo: { n: number; at: string } | null;
}

/** Whole pieces, never reworded. A gap inside the message is shown as a gap. */
const quote = (m: Message, pieces: string[] = [m.text]): Quote => ({ id: m.id, n: m.n, who: name(m), day: nice(m.at), text: pieces.join(' … ') });
const of = (p: Piece) => quote(p.message, p.words);
const TITLES: Record<Kind, string> = { danger: 'Can hurt somebody or break', no: 'We said no', promise: 'Promised and still open', person: 'Cannot sit in the cold', approval: 'Who may say yes to money', access: 'How to get in', tried: 'Already tried' };
export const OVER = 'No longer true', NOW = 'Before you answer this';
/** A word that was written only once weighs 1. Two fairly rare words in common are enough. */
const NEAR = 1.3;
/** Never cut, whatever the space. */
const MUST: Kind[] = ['danger', 'no', 'promise', 'person'];
const ORDER: Kind[] = [...MUST, 'approval', 'access', 'tried'];

/** Two minutes of reading. What touches the open question has to fit in here. */
export const FIRST = 400;

/** One message with everything that was marked in it. A message can be a danger and a no at the same time. */
interface Entry { message: Message; kind: Kind; words: string[]; with: Piece[]; by: Piece | null; why: Item['why']; ask: string; readers: number; moved: Item['moved']; about: string; edited: boolean }
function group(items: Item[]): Entry[] {
  const by = new Map<string, Item[]>();
  for (const i of items) by.set(i.message.id, [...(by.get(i.message.id) ?? []), i]);
  return [...by.values()].map(list => {
    const worst = [...list].sort((a, b) => ORDER.indexOf(a.mark.kind) - ORDER.indexOf(b.mark.kind))[0]!, open = list.find(i => i.why === 'right') ?? list.find(i => i.why === 'reader');
    return {
      message: worst.message, kind: worst.mark.kind, words: pieces(worst.message, list.flatMap(i => i.mark.words)),
      with: [...new Map(list.flatMap(i => i.with).map(p => [p.message.id, p])).values()].sort((a, b) => a.message.n - b.message.n),
      by: open?.by ?? list.find(i => i.by)?.by ?? null, why: open?.why ?? '', ask: open?.ask ?? worst.ask, readers: Math.max(...list.map(i => i.readers)),
      moved: list.find(i => i.moved.times)?.moved ?? { times: 0, byUs: 0 }, about: list.map(i => `${i.mark.about} ${i.mark.matter}`).join(' '), edited: list.some(i => i.mark.edited),
    };
  });
}

const stems = (text: string) => new Set(text.toLowerCase().match(/[a-z]{4,}/g)?.map(w => w.replace(/(ing|ed|es|s)$/, '').slice(0, 7)) ?? []);
/** How much a mark has to do with the open question: the words they share. A word written once weighs 1, a word written everywhere 0. */
export function related(messages: Message[], question: Message[]): (text: string) => number {
  const every = messages.map(m => stems(m.text)), asked = stems(question.map(m => m.text).join(' '));
  const weight = new Map([...asked].map(w => [w, Math.log(messages.length / every.filter(s => s.has(w)).length) / Math.log(messages.length)]));
  return text => { let sum = 0; for (const w of stems(text)) sum += weight.get(w) ?? 0; return sum; };
}

/** Everything that came in since one of us last wrote, whoever sent it, as far as it belongs to the last day. */
export function waiting(messages: Message[]): Message[] {
  const since = messages.slice(messages.findLastIndex(m => ourSide(role(m))) + 1), last = since.at(-1);
  return last ? since.filter(m => Date.parse(last.at) - Date.parse(m.at) < 24 * 3600_000) : [];
}

function line(i: Entry, seen: Set<string>, gap: number): Line {
  const notes = [
    i.edited ? 'This message was edited after it was read.' : '',
    i.message.n < gap ? 'Said before the gap.' : '',
    i.why === 'right' ? `Not settled. Ask ${i.ask}, promise nothing before that.` : i.why === 'reader' ? 'Only one of the two readers thinks this is over.' : i.readers === 1 && MUST.includes(i.kind) ? 'Only one of the two readers marked this.' : '',
    i.moved.times ? `Moved ${i.moved.times === 1 ? 'once' : `${i.moved.times} times`}${i.moved.byUs === i.moved.times ? ', by us. Start with a sorry, and keep this day.' : '.'}` : '',
  ];
  return { quote: quote(i.message, i.words), with: i.with.filter(p => !seen.has(p.message.id)).map(of), against: i.by ? of(i.by) : null, note: notes.filter(Boolean).join(' ') };
}
const cost = (q: Quote) => words(q.text) + 4;
const size = (l: Line) => cost(l.quote) + l.with.reduce((n, q) => n + cost(q), 0) + (l.against ? cost(l.against) : 0) + words(l.note);

export interface Space { words: number }

export function makeCard(reading: Reading, items: Item[], extra: { unread?: Message[]; unmarked?: Message[] }, space: Space): Card {
  const { messages } = reading, live = items.filter(i => i.status === 'stands' || i.status === 'contested');
  const warnings = warning(reading), fresh = extra.unread ?? [];
  if (warnings.length) warnings.push('What was said before that may no longer be true. Promise nothing before you have phoned.');
  if (fresh.length) warnings.push(`${fresh.length} new message${fresh.length === 1 ? ' has' : 's have'} not been read for this card. ${fresh.length === 1 ? 'It is' : 'They are'} shown as they are.`);
  /** Whatever was said before a gap may have been changed in it. */
  const gap = Math.max(0, ...reading.holes.map(h => h.from));
  const cut: string[] = [], shown = new Set<string>(), sections: Section[] = [];
  let used = warnings.reduce((n, w) => n + words(w), 0);
  const see = (q: Quote) => { shown.add(q.id); used += cost(q); return q; };
  const asked = [...new Map([...fresh, ...waiting(messages)].map(m => [m.id, m])).values()].sort((a, b) => a.n - b.n), open = asked.map(m => see(quote(m)));

  /** Contested ones first, then the newest: what somebody is about to get wrong stands on top. */
  const entries = group(live), order = (k: Kind) => entries.filter(i => i.kind === k).sort((a, b) => Number(b.why === 'right') - Number(a.why === 'right') || b.message.n - a.message.n);
  // What stands on the card as somebody's answer or as a reason is not repeated on a line of its own.
  const quoted = new Set(open.map(q => q.id));
  /** Adds a section line by line. `fits` may refuse a line; how many it refused is written on the card. */
  function add(title: string, list: Entry[], fits: (l: Line) => boolean) {
    const lines: Line[] = [], left = list.filter(i => !quoted.has(i.message.id));
    for (const i of left) {
      const l = line(i, shown, gap);
      if (!fits(l)) continue;
      used += size(l); lines.push(l);
      for (const q of [l.quote, ...l.with, ...(l.against ? [l.against] : [])]) { shown.add(q.id); quoted.add(q.id); }
    }
    if (lines.length) sections.push({ title, lines });
    if (lines.length < left.length && title !== NOW) cut.push(`${left.length - lines.length} of ${left.length} under "${title}"`);
  }
  if (open.length) {
    const near = related(messages, asked), score = new Map(entries.map(e => [e, near(`${e.words.join(' ')} ${e.about}`)]));
    // People first, always. Then what could go wrong tonight, then the rest, as far as two minutes reach.
    const rank = (e: Entry) => (e.kind === 'person' ? 0 : MUST.includes(e.kind) ? 1 : 2);
    add(NOW, entries.filter(e => e.kind === 'person' || score.get(e)! >= NEAR).sort((a, b) => rank(a) - rank(b) || score.get(b)! - score.get(a)! || b.message.n - a.message.n), l => FIRST - used >= size(l));
  }
  for (const k of MUST) add(TITLES[k], order(k), () => true);
  if (extra.unmarked?.length) sections.push({ title: 'Sounds like a no, and no reader marked it', lines: extra.unmarked.map(m => ({ quote: see(quote(m)), with: [], against: null, note: '' })) });
  const over = used > space.words;
  const room = (l: Line) => space.words - used >= size(l);
  for (const k of ['approval', 'access', 'tried'] as Kind[]) add(TITLES[k], order(k), room);
  add(OVER, group(items.filter(i => i.status === 'over' && (i.mark.kind === 'danger' || i.mark.kind === 'no' || i.mark.kind === 'person'))).reverse(), room);

  const latest: Quote[] = [];
  for (const m of [...messages].reverse()) { if (shown.has(m.id)) continue; const q = quote(m); if (space.words - used < cost(q) || latest.length === 8) break; latest.unshift(see(q)); }
  const last = messages.at(-1);
  return { warnings, waiting: open, sections, latest, cut, shown: [...shown], words: used, over, readUpTo: last ? { n: last.n, at: last.at } : null };
}

/** What most tools do: the last messages that fit. */
export function lastThatFit(messages: Message[], space: Space): Quote[] {
  const out: Quote[] = [];
  let used = 0;
  for (const m of [...messages].reverse()) { const q = quote(m); used += cost(q); if (used > space.words) break; out.unshift(q); }
  return out;
}

/** The same card as plain text, for the AI helper. */
export function asText(c: Card): string {
  const q = (x: Quote) => `${x.who}, ${x.day}: "${x.text}"`, out: string[] = [];
  for (const w of c.warnings) out.push(`WARNING: ${w}`);
  if (c.waiting.length) out.push('WAITING FOR AN ANSWER', ...c.waiting.map(q));
  for (const s of c.sections) { out.push('', s.title.toUpperCase()); for (const l of s.lines) { for (const w of l.with) out.push(`  before: ${q(w)}`); out.push(`- ${q(l.quote)}`); if (l.against) out.push(`  later: ${q(l.against)}`); if (l.note) out.push(`  ${l.note}`); } }
  if (c.latest.length) out.push('', 'LATEST', ...c.latest.map(q));
  if (c.cut.length) out.push('', `Not shown: ${c.cut.join(', ')}.`);
  if (c.readUpTo) out.push('', `Read up to message ${c.readUpTo.n}, ${nice(c.readUpTo.at)}.`);
  return out.join('\n');
}
