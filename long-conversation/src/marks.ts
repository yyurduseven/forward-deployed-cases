// Joins what the two readers marked, and applies the rules of the house. A reader points; the code decides.
import { coldDays, inTheFlat, name, nights, ourSide, role, type Message, type Role } from './types.ts';

export type Kind = 'danger' | 'no' | 'promise' | 'person' | 'approval' | 'access' | 'tried';
export const KINDS: Kind[] = ['danger', 'no', 'promise', 'person', 'approval', 'access', 'tried'];
export interface Mark {
  at: string; kind: Kind; about: string; matter: string; area: 'pipes' | 'people' | 'other';
  /** The pieces of the message that matter, letter by letter. */ words: string[];
  /** Earlier messages without which this one cannot be understood, and their pieces. */ with?: Record<string, string[]>;
  /** At most ten words out of `words`, for the places where the quote has no room. */ short?: string;
  until?: string;
  /** The message was changed after it was read, so it is quoted whole. */ edited?: boolean;
}
export interface Ending {
  of: string; by: string; how: 'ends' | 'replaces' | 'sounds'; words: string[]; /** The message in which the work was reported as done. */ done?: string;
  /** A later message that takes `by` back: "it went off again". */ undone?: string; undone_words?: string[];
}
export interface Marks { /** The number of the last message this reader has seen. */ read_up_to?: number; marks: Mark[]; endings: Ending[] }

/**
 * stands     nobody ended it
 * contested  somebody wrote that it is over, but that does not settle it. `why` says what is missing
 * over       ended by somebody who may
 * replaced   a newer fact took its place
 * expired    its last day has passed
 */
export type Status = 'stands' | 'contested' | 'over' | 'replaced' | 'expired';
export interface Piece { message: Message; words: string[] }
export interface Item {
  mark: Mark; readers: number; message: Message; words: string[]; with: Piece[];
  status: Status; /** The message that ended or contradicts it. */ by: Piece | null;
  why: '' | 'right' | 'reader'; /** Who can settle it. */ ask: string;
  /** How often a promise was moved before it got this day, and how often that was us. */ moved: { times: number; byUs: number };
  /** A promise whose day has passed. A day going by does not mean that we did it. */ late: string | null;
}

export class MarksError extends Error {}

/** Pieces of a message, in order, with overlaps joined. A piece that is not in the message is refused. */
export function pieces(message: Message, lists: string[]): string[] {
  const spans = lists.map(p => {
    const i = p.trim() ? message.text.indexOf(p) : -1;
    if (i < 0) throw new MarksError(`"${p}" is not in ${message.id}`);
    return [i, i + p.length] as [number, number];
  }).sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [a, b] of spans) { const last = out.at(-1); if (last && !message.text.slice(last[1], a).trim()) last[1] = Math.max(last[1], b); else out.push([a, b]); }
  return out.map(([a, b]) => message.text.slice(a, b).trim());
}

/** Refuses a file that points to messages that do not exist, quotes what was never written, or ends something before it was said. */
export function check(marks: Marks, messages: Message[]): Marks {
  const at = new Map(messages.map(m => [m.id, m]));
  const known = (id: string, what: string) => { const m = at.get(id); if (!m) throw new MarksError(`${what} points to ${id}, which does not exist`); return m; };
  for (const m of marks.marks) {
    const message = known(m.at, 'A mark');
    if (!KINDS.includes(m.kind)) throw new MarksError(`${m.at} is marked as "${m.kind}", which is not a kind`);
    if (!m.words?.length) throw new MarksError(`The mark at ${m.at} quotes nothing`);
    pieces(message, m.words);
    if (m.short !== undefined && !m.words.some(w => w.includes(m.short!))) throw new MarksError(`"${m.short}" is not in the words of the mark at ${m.at}`);
    for (const [id, words] of Object.entries(m.with ?? {})) { const w = known(id, `The mark at ${m.at}`); if (w.n >= message.n) throw new MarksError(`${id} does not come before ${m.at}`); pieces(w, words); }
    if (m.until !== undefined && !/^\d{4}-\d\d-\d\d$/.test(m.until)) throw new MarksError(`${m.at} is valid until "${m.until}", which is not a day`);
  }
  for (const e of marks.endings) {
    const of = known(e.of, 'An ending'), by = known(e.by, 'An ending');
    if (e.done) known(e.done, 'An ending');
    if (e.undone) { const u = known(e.undone, 'An ending'); if (u.n <= by.n) throw new MarksError(`${e.undone} cannot take back ${e.by}: it came before it`); pieces(u, e.undone_words ?? []); }
    if (by.n <= of.n) throw new MarksError(`${e.by} cannot end ${e.of}: it came before it`);
    pieces(by, e.words ?? []);
  }
  return marks;
}

/**
 * The marks were made once, the messages are fetched again and again. In between, somebody may have changed a message,
 * and a part may be missing this time. What points into the missing part is left out; a changed message is quoted whole.
 */
export function fit(marks: Marks, messages: Message[]): Marks {
  const at = new Map(messages.map(m => [m.id, m])), here = (id: string) => at.has(id), readAt = messages.findLast(m => m.n <= (marks.read_up_to ?? Infinity))?.at ?? '';
  const now = (id: string, words: string[]) => { const m = at.get(id)!; return (m.edited && Date.parse(m.edited) > Date.parse(readAt)) || words.some(w => !m.text.includes(w)) ? [m.text] : words; };
  return {
    ...marks,
    marks: marks.marks.filter(m => here(m.at)).map(m => {
      const words = now(m.at, m.words), { short, ...rest } = m;
      return { ...rest, words, ...(short !== undefined && words.some(w => w.includes(short)) ? { short } : {}), with: Object.fromEntries(Object.entries(m.with ?? {}).filter(([id]) => here(id)).map(([id, w]) => [id, now(id, w)])), ...(words !== m.words ? { edited: true } : {}) };
    }),
    // If the message that took an ending back is missing, the ending goes too. Better too much on the card than too little.
    endings: marks.endings.filter(e => here(e.of) && here(e.by) && (!e.undone || here(e.undone))).map(({ done, undone, undone_words, ...e }) => ({
      ...e, words: now(e.by, e.words), ...(done && here(done) ? { done } : {}), ...(undone ? { undone, undone_words: now(undone, undone_words ?? []) } : {}),
    })),
  };
}

const same = (a: Role, b: Role) => a === b || (inTheFlat(a) && inTheFlat(b));

/** When a repair counts as fixed: the flat wrote it after two nights, or wrote it earlier and then said nothing for three weeks of cold. */
export const WARM_NIGHTS = 2, QUIET_COLD_DAYS = 21;
export interface Since { /** The day work was done, if known. */ done: Message | null; today: string; /** The flat wrote about the same matter again later, or may have: messages are missing. */ again: boolean }

/** May the writer of `by` end this? The answers come from the owner of the firm, not from the reader. */
export function mayEnd(mark: Mark, said: Message, by: Message, since: Since): boolean {
  const who = role(by), author = role(said);
  if ((mark.kind === 'no' || mark.kind === 'danger') && mark.area === 'pipes') return who === 'senior';
  if (mark.kind === 'person') return inTheFlat(who);
  if (mark.kind === 'no') return same(who, author);
  // What is not our trade, such as a socket, is closed when the building manager says so.
  if (mark.kind === 'danger') return same(who, author) || who === 'senior' || who === 'manager';
  if (mark.kind === 'promise') {
    // Bringing something is done when one of us writes that it is done. "Fixed" is not ours to say.
    if (mark.area !== 'pipes') return ourSide(who) || inTheFlat(who) || who === 'manager';
    // "Nobody sits in the cold for months and keeps quiet about it."
    if (!since.again && coldDays(by.at, since.today) >= QUIET_COLD_DAYS && (inTheFlat(who) || ourSide(who))) return true;
    return inTheFlat(who) && nights((since.done ?? said).at, by.at) >= WARM_NIGHTS;
  }
  // The tenant cannot give away the manager's money.
  if (mark.kind === 'approval') return who === 'manager';
  return true;
}

const ask = (mark: Mark, said: Message) =>
  (mark.kind === 'no' || mark.kind === 'danger') && mark.area === 'pipes' ? 'Marta' : mark.kind === 'person' ? 'the people in the flat'
    : mark.kind === 'promise' ? 'our own people' : mark.kind === 'approval' ? 'the building manager' : name(said);

export function join(messages: Message[], readers: Marks[], today: string, holes: { from: number }[] = []): Item[] {
  const at = new Map(messages.map(m => [m.id, m])), items = new Map<string, { mark: Mark; readers: Set<number> }>();
  readers.forEach((r, i) => {
    for (const m of check(r, messages).marks) {
      const key = `${m.at} ${m.kind}`, old = items.get(key);
      if (!old) { items.set(key, { mark: { ...m, words: [...m.words], with: { ...m.with } }, readers: new Set([i]) }); continue; }
      old.readers.add(i);
      old.mark.words.push(...m.words);
      for (const [id, words] of Object.entries(m.with ?? {})) old.mark.with![id] = [...(old.mark.with![id] ?? []), ...words];
      // The stricter view wins: "pipes" has the tighter rule, and a last day counts only if both saw the same one.
      if (m.area === 'pipes') old.mark.area = 'pipes';
      if (m.edited) old.mark.edited = true;
      if (m.short !== undefined) old.mark.short ??= m.short;
      if (old.mark.until !== m.until) delete old.mark.until;
    }
  });
  const marked = new Set([...items.values()].map(i => i.mark.at));
  /** The flat wrote about this matter again after `by`. Each reader has its own words for a matter, so each is asked on its own. */
  const again = (mark: Mark, by: Message) => holes.some(h => h.from > by.n) || readers.some(r => {
    const matter = r.marks.find(m => m.at === mark.at)?.matter;
    return matter !== undefined && r.marks.some(m => m.matter === matter && at.get(m.at)!.n > by.n && inTheFlat(role(at.get(m.at)!)));
  });

  const out = [...items.values()].map(({ mark, readers: by }): Item => {
    const message = at.get(mark.at)!, every = readers.map(r => r.endings.filter(e => e.of === mark.at)), taken = every.flat().filter(e => e.undone), back = new Set(taken.map(e => e.by));
    // What was taken back ends nothing and contradicts nothing, even if only one reader noticed.
    const claims = every.map(list => list.filter(e => !back.has(e.by))), all = claims.flat().sort((a, b) => at.get(b.by)!.n - at.get(a.by)!.n);
    const late = mark.kind === 'promise' && mark.until && mark.until < today ? mark.until : null;
    const base = {
      mark, readers: by.size, message, words: pieces(message, mark.words), ask: ask(mark, message), why: '' as const, moved: { times: 0, byUs: 0 }, late,
      with: Object.entries(mark.with!).map(([id, words]) => ({ message: at.get(id)!, words: pieces(at.get(id)!, words) })).sort((a, b) => a.message.n - b.message.n),
    };
    const piece = (id: string): Piece => ({ message: at.get(id)!, words: pieces(at.get(id)!, all.filter(e => e.by === id).flatMap(e => e.words)) });
    const settles = (e: Ending) => {
      const by = at.get(e.by)!;
      if (e.how === 'sounds') return false;
      // A new date takes the place of an old one only if the new one is on the card itself. Otherwise a promise would vanish.
      if (e.how === 'replaces' && mark.kind === 'promise' && marked.has(e.by) && ourSide(role(by))) return true;
      return mayEnd(mark, message, by, { done: e.done ? at.get(e.done)! : null, today, again: again(mark, by) });
    };
    const valid = all.find(settles);
    // Over only if every reader who marked it thinks so.
    const agreed = readers.every((r, i) => !r.marks.some(m => m.at === mark.at && m.kind === mark.kind) || claims[i]!.some(e => e.how !== 'sounds'));
    if (valid && agreed) return { ...base, status: valid.how === 'replaces' ? 'replaced' : 'over', by: piece(valid.by) };
    if (all.length) return { ...base, status: 'contested', by: piece((valid ?? all[0]!).by), why: valid ? 'reader' : 'right' };
    if (taken.length) { const id = taken.map(e => e.undone!).sort((a, b) => at.get(b)!.n - at.get(a)!.n)[0]!; return { ...base, status: 'stands', by: { message: at.get(id)!, words: pieces(at.get(id)!, taken.filter(e => e.undone === id).flatMap(e => e.undone_words ?? [])) } }; }
    if (mark.until && mark.until < today && !late) return { ...base, status: 'expired', by: null };
    return { ...base, status: 'stands', by: null };
  }).sort((a, b) => a.message.n - b.message.n);

  // "Do not use that socket" was said because of a danger. It ends when the danger ends, by the same message.
  const matters = (i: Item) => readers.map((r, k) => { const m = r.marks.find(m => m.at === i.mark.at); return m ? `${k} ${m.matter}` : ''; }).filter(Boolean);
  for (const i of out) if (i.mark.kind === 'no' && i.mark.area !== 'pipes' && i.status === 'contested' && i.why === 'right') {
    const danger = out.find(d => d.mark.kind === 'danger' && d.status === 'over' && d.by!.message.id === i.by!.message.id && matters(d).some(m => matters(i).includes(m)));
    if (danger) { i.status = 'over'; i.why = ''; }
  }
  // Old days are not shown, but how often a promise was moved is: the next sentence to the tenant depends on it.
  for (const i of out) if (i.status === 'replaced' && i.mark.kind === 'promise') {
    const next = out.find(x => x.mark.kind === 'promise' && x.message.id === i.by!.message.id);
    if (next) next.moved = { times: next.moved.times + i.moved.times + 1, byUs: next.moved.byUs + i.moved.byUs + (ourSide(role(i.by!.message)) ? 1 : 0) };
  }
  return out;
}

/** Plain words that usually mean a no or a danger. A net under the two readers, not a third one. */
const NET = /\b(never|must not|mustn't|not allowed|forbidden|dangerous|nobody (turns|touches|fills|drills|presses|opens)|(do not|don't) (touch|turn|switch|press|open|fill|drill|use|order|run|heat|start|move|close)|stop (it|using|heating)|(call|ask|phone) me first|without (asking|calling))\b/i;
/** Sentence by sentence: a message can be marked for its first sentence and forbid something in its second. */
export function unmarked(messages: Message[], items: Item[]): Piece[] {
  const seen = new Map<string, string[]>(), add = (p: Piece) => seen.set(p.message.id, [...(seen.get(p.message.id) ?? []), ...p.words]);
  for (const i of items) { add(i); i.with.forEach(add); if (i.by) add(i.by); }
  return messages.filter(m => ourSide(role(m)) || role(m) === 'manager').map(message => ({
    message, words: (message.text.match(/[^.!?]+[.!?]*/g) ?? []).map(s => s.trim()).filter(s => NET.test(s) && !(seen.get(message.id) ?? []).some(w => w.includes(s) || s.includes(w))),
  })).filter(p => p.words.length);
}

/** Messages that came after the marks were made. Nobody has judged them, so the card shows them whole. */
export const unread = (messages: Message[], readers: Marks[]) => { const upTo = Math.min(...readers.map(r => r.read_up_to ?? Infinity)); return messages.filter(m => m.n > upTo); };
