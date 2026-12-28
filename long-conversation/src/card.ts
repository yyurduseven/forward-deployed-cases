// Fits what matters into the space there is. The worst comes first, and nothing is left out in silence.
import { warning, type Reading } from './fetch.ts';
import { fit, join, pieces, unmarked, unread, type Item, type Kind, type Marks, type Piece } from './marks.ts';
import { name, nice, ourSide, role, words, type Message } from './types.ts';

export interface Quote { id: string; n: number; who: string; day: string; text: string }
export interface Line { quote: Quote; /** Earlier messages that belong to it. */ with: Quote[]; /** A newer message that says otherwise, or the one that ended it. */ against: Quote | null; note: string }
export interface Section { title: string; lines: Line[]; /** Named here in a few words of the message, because there was no room; the whole quote stands further down. */ also: Quote[] }
export interface Card {
  warnings: string[]; /** Since one of us last wrote. */ waiting: Quote[]; /** The rest of the last day. One of us wrote in it; whether that was an answer is for a person to say. */ earlier: Quote[]; sections: Section[]; latest: Quote[];
  /** What did not fit, in plain words. */ cut: string[];
  /** Everything a reader of this card has seen. */ shown: string[];
  words: number; /** Words up to the end of the part that is for the open question. */ first: number; /** Longer than asked, because the important things need it. */ over: boolean;
  readUpTo: { n: number; at: string } | null;
}

/** Whole pieces, never reworded. A gap inside the message is shown as a gap. */
const quote = (m: Message, pieces: string[] = [m.text]): Quote => ({ id: m.id, n: m.n, who: name(m), day: nice(m.at), text: pieces.join(' … ') });
const of = (p: Piece) => quote(p.message, p.words);
const TITLES: Record<Kind, string> = { danger: 'Can hurt somebody or break', no: 'We said no', promise: 'Promised and still open', person: 'Cannot sit in the cold', approval: 'Who may say yes to money', access: 'How to get in', tried: 'Already tried' };
export const OVER = 'No longer true', NOW = 'Before you answer this', ALSO = 'More that is dangerous, forbidden or promised, in full further down:', UNREAD = 'Not read by any reader yet', EARLIER = 'Earlier on the same day', LAST_DAY = 'The last day. One of us wrote last. Was it an answer?';
/** A word that was written only once weighs 1. Two fairly rare words in common are enough. */
const NEAR = 1.3;
/** Never cut, whatever the space. */
const MUST: Kind[] = ['danger', 'no', 'promise', 'person', 'approval', 'access'];
const ORDER: Kind[] = [...MUST, 'tried'];

/** Two minutes of reading. What touches the open question has to fit in here. */
export const FIRST = 400;

/** One message with everything that was marked in it. A message can be a danger and a no at the same time. */
interface Entry { message: Message; kind: Kind; words: string[]; with: Piece[]; by: Piece | null; why: Item['why']; ask: string; readers: number; moved: Item['moved']; about: string; label: string; edited: boolean; late: string | null; /** Both readers say that this is about somebody who needs care. */ care: boolean; /** Something is forbidden here, not only reported. */ no: boolean }
function group(items: Item[]): Entry[] {
  const by = new Map<string, Item[]>();
  for (const i of items) by.set(i.message.id, [...(by.get(i.message.id) ?? []), i]);
  return [...by.values()].map(list => {
    const worst = [...list].sort((a, b) => ORDER.indexOf(a.mark.kind) - ORDER.indexOf(b.mark.kind))[0]!, open = list.find(i => i.why === 'right') ?? list.find(i => i.why === 'reader');
    return {
      message: worst.message, kind: worst.mark.kind, words: pieces(worst.message, list.flatMap(i => i.mark.words)),
      with: [...new Map(list.flatMap(i => i.with).map(p => [p.message.id, p])).values()].sort((a, b) => a.message.n - b.message.n),
      by: open?.by ?? list.find(i => i.by)?.by ?? null, why: open?.why ?? '', ask: open?.ask ?? worst.ask, readers: Math.max(...list.map(i => i.readers)),
      moved: list.find(i => i.moved.times)?.moved ?? { times: 0, byUs: 0 }, about: list.map(i => `${i.mark.about} ${i.mark.matter}`).join(' '), label: (list.find(i => i.mark.kind === 'no' && i.mark.short) ?? list.find(i => i.mark.short))?.mark.short ?? '', care: list.some(i => i.mark.kind === 'person' && i.readers > 1), edited: list.some(i => i.mark.edited), late: list.find(i => i.late)?.late ?? null, no: list.some(i => i.mark.kind === 'no' || (i.mark.kind === 'danger' && role(i.message) === 'senior')),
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

/**
 * What waits for an answer: everything since one of us last wrote. And the rest of the last day, from its first question on:
 * something of ours came after it, but that may have been chatter.
 */
export function waiting(messages: Message[]): { open: Message[]; earlier: Message[] } {
  const last = messages.at(-1), ours = (m: Message) => ourSide(role(m));
  if (!last) return { open: [], earlier: [] };
  const from = messages.findLastIndex(ours) + 1, lately = messages.findIndex(m => !ours(m) && Date.parse(last.at) - Date.parse(m.at) < 24 * 3600_000);
  return { open: messages.slice(from), earlier: lately < 0 ? [] : messages.slice(lately, from) };
}

function note(i: Entry): string {
  if (i.why === 'reader') return 'Only one of the two readers thinks this is over.';
  if (i.why === 'right') {
    if (i.kind === 'approval') return `This still holds, the manager has not agreed to anything newer. Ask ${i.ask}.`;
    if (i.kind === 'promise') return 'Not proven yet. "Fixed" counts after two warm nights, written by the flat.';
    if (i.kind === 'access') return `Two different answers. Ask ${i.ask}.`;
    if (i.no) return `This still holds. Only ${i.ask} can take it back.`;
    return `${i.ask[0]!.toUpperCase()}${i.ask.slice(1)} has not said that this is over. Ask first.`;
  }
  return i.readers === 1 && MUST.includes(i.kind) && i.kind !== 'access' ? 'Only one of the two readers marked this.' : '';
}
function line(i: Entry, seen: Set<string>, gap: number): Line {
  const notes = [
    i.edited ? 'This message was changed after it was read.' : '',
    i.message.n < gap ? 'Said before the gap.' : '',
    i.late ? `Late: it was due on ${nice(i.late)}. Ask our own people first.` : '',
    note(i),
    i.moved.times ? `Moved ${i.moved.times === 1 ? 'once' : `${i.moved.times} times`}${i.moved.byUs === i.moved.times ? ', by us. Start with a sorry, and keep this day.' : '.'}` : '',
  ];
  return { quote: quote(i.message, i.words), with: i.with.filter(p => !seen.has(p.message.id)).map(of), against: i.by ? of(i.by) : null, note: notes.filter(Boolean).join(' ') };
}
const cost = (q: Quote) => words(q.text) + 4;
const size = (l: Line) => cost(l.quote) + l.with.reduce((n, q) => n + cost(q), 0) + (l.against ? cost(l.against) : 0) + words(l.note);

export interface Space { words: number }

export function makeCard(reading: Reading, items: Item[], extra: { unread?: Message[]; unmarked?: Piece[] }, space: Space): Card {
  const { messages } = reading, live = items.filter(i => i.status === 'stands' || i.status === 'contested');
  const warnings = warning(reading), fresh = extra.unread ?? [];
  if (warnings.length) warnings.push('What was said before that may no longer be true. Promise nothing before you have phoned.');
  if (fresh.length) warnings.push(`${fresh.length} new message${fresh.length === 1 ? ' has' : 's have'} not been read for this card. ${fresh.length === 1 ? 'It is' : 'They are'} shown as they are.`);
  /** Whatever was said before a gap may have been changed in it. */
  const gap = Math.max(0, ...reading.holes.map(h => h.from));
  const cut: string[] = [], shown = new Set<string>(), sections: Section[] = [];
  let used = warnings.reduce((n, w) => n + words(w), 0);
  const see = (q: Quote) => { shown.add(q.id); used += cost(q); return q; };
  const day = waiting(messages), asked = [...day.open, ...day.earlier], open = day.open.map(m => see(quote(m))), earlier = day.earlier.map(m => see(quote(m)));

  const entries = group(live), near = related(messages, asked.filter(m => !ourSide(role(m)))), score = new Map(entries.map(e => [e, near(`${e.words.join(' ')} ${e.about}`)]));
  /** Late and contested ones first, then the newest: what somebody is about to get wrong stands on top. */
  const urgent = (e: Entry) => (e.late || e.why === 'right' ? 1 : 0);
  const order = (k: Kind) => entries.filter(i => i.kind === k).sort((a, b) => (k === 'tried' ? score.get(b)! - score.get(a)! : urgent(b) - urgent(a)) || b.message.n - a.message.n);
  // What stands on the card as somebody's answer or as a reason is not repeated on a line of its own.
  const quoted = new Set(asked.map(m => m.id));
  const put = (l: Line) => { used += size(l); for (const q of [l.quote, ...l.with, ...(l.against ? [l.against] : [])]) { shown.add(q.id); quoted.add(q.id); } return l; };
  /** Adds a section line by line and stops at the first line for which there is no room. The rest is counted on the card. */
  function add(title: string, list: Entry[], fits: (l: Line) => boolean) {
    const lines: Line[] = [];
    let rest = 0;
    for (const e of list) {
      if (quoted.has(e.message.id)) continue;
      const l = line(e, shown, gap);
      if (rest || !fits(l)) rest++; else lines.push(put(l));
    }
    if (lines.length) sections.push({ title, lines, also: [] });
    if (rest) cut.push(`${rest} of ${lines.length + rest} under "${title}"`);
  }
  if (asked.length) {
    // People who need care first, always. Then the owner's order: dangers, noes, promises, the rest, as far as two minutes reach.
    const rank = (e: Entry) => (e.care ? -1 : ORDER.indexOf(e.kind));
    const list = entries.filter(e => !quoted.has(e.message.id) && (e.care || score.get(e)! >= NEAR)).sort((a, b) => rank(a) - rank(b) || score.get(b)! - score.get(a)! || b.message.n - a.message.n);
    // Every danger, and whatever touches the question, is at least named here, on top of the two minutes.
    const named = new Set([...order('danger').filter(e => !quoted.has(e.message.id)), ...list.filter(e => rank(e) < ORDER.indexOf('person'))]), lines: Line[] = [];
    for (const e of list) {
      if (quoted.has(e.message.id)) continue;
      const l = line(e, shown, gap);
      if (used + size(l) <= FIRST) lines.push(put(l));
    }
    const also = [...named].filter(e => !quoted.has(e.message.id)).map(e => quote(e.message, e.label ? [e.label] : e.words));
    used += also.reduce((n, q) => n + words(q.text) + 1, 0);
    if (lines.length || also.length) sections.push({ title: NOW, lines, also });
  }
  const first = used;
  // New messages take no room from the first part: there may be twenty of them, and what the readers found is still true.
  const later = fresh.filter(m => !quoted.has(m.id));
  if (later.length) sections.push({ title: UNREAD, lines: later.map(m => { quoted.add(m.id); return { quote: see(quote(m)), with: [], against: null, note: '' }; }), also: [] });
  for (const k of MUST) add(TITLES[k], order(k), () => true);
  if (extra.unmarked?.length) sections.push({ title: 'Sounds like a no, and no reader marked it', lines: extra.unmarked.map(p => ({ quote: see(of(p)), with: [], against: null, note: '' })), also: [] });
  const over = used > space.words, room = (l: Line) => space.words - used >= size(l);
  add(TITLES.tried, order('tried'), room);
  add(OVER, group(items.filter(i => i.status === 'over' && i.mark.kind !== 'tried' && i.mark.kind !== 'access')).reverse(), room);

  const latest: Quote[] = [];
  for (const m of [...messages].reverse()) { if (shown.has(m.id)) continue; const q = quote(m); if (space.words - used < cost(q) || latest.length === 8) break; latest.unshift(see(q)); }
  const last = messages.at(-1);
  return { warnings, waiting: open, earlier, sections, latest, cut, shown: [...shown], words: used, first, over, readUpTo: last ? { n: last.n, at: last.at } : null };
}

/** From what was fetched and what the readers marked to the card. The program and the screen both go this way. */
export function cardFor(reading: Reading, readers: Marks[], space: Space, /** The day on which the card is read, not the day of the last message: a promise can be late while everybody is silent. */ today: string): Card {
  const { messages, holes } = reading, items = join(messages, readers.map(r => fit(r, messages)), today, holes);
  return makeCard(reading, items, { unmarked: unmarked(messages, items), unread: unread(messages, readers) }, space);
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
  if (c.earlier.length) out.push('', (c.waiting.length ? EARLIER : LAST_DAY).toUpperCase(), ...c.earlier.map(q));
  for (const s of c.sections) { out.push('', s.title.toUpperCase()); for (const l of s.lines) { for (const w of l.with) out.push(`  before: ${q(w)}`); out.push(`- ${q(l.quote)}`); if (l.against) out.push(`  later: ${q(l.against)}`); if (l.note) out.push(`  ${l.note}`); } if (s.also.length) out.push(ALSO, ...s.also.map(q)); }
  if (c.latest.length) out.push('', 'LATEST', ...c.latest.map(q));
  if (c.cut.length) out.push('', `Not shown: ${c.cut.join(', ')}.`);
  if (c.readUpTo) out.push('', `Read up to message ${c.readUpTo.n}, ${nice(c.readUpTo.at)}.`);
  return out.join('\n');
}
