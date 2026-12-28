// Reads a whole conversation, and proves that it is whole, or says which days are missing.
import type { Page, Source } from './source.ts';
import { nice, type Message } from './types.ts';

export interface Hole { from: number; to: number; /** Written down only if there is a message on that side. */ after: string | null; before: string | null }
export interface Reading {
  messages: Message[];
  /** The newest number the message system knew when we finished, or null if it would not say. */
  newest: number | null;
  holes: Hole[];
  complete: boolean;
  /** What happened on the way, in plain words. */
  log: string[];
}

export interface Options { tries?: number; wait?: (ms: number) => Promise<void>; watch?: (r: { page: number; messages: Message[]; note?: string }) => void }

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

/** A page is good as a whole or not at all. Half a page would look like a page with fewer messages. */
export function readPage(page: Page): Message[] {
  if (!page || !Array.isArray(page.messages)) throw new Error('this is not a page');
  if (page.next !== null && typeof page.next !== 'string') throw new Error('the pointer to the next page makes no sense');
  for (const m of page.messages as Partial<Message>[]) {
    if (!Number.isInteger(m?.n) || m.n! < 1 || typeof m.id !== 'string' || typeof m.text !== 'string' || typeof m.from !== 'string' || Number.isNaN(Date.parse(m.at ?? ''))) throw new Error('the page is broken');
  }
  return page.messages as Message[];
}

export async function fetchAll(source: Source, options: Options = {}): Promise<Reading> {
  const tries = options.tries ?? 5, wait = options.wait ?? sleep, log: string[] = [], got = new Map<number, Message>();
  let double = 0;

  /** Asks again and again, with longer pauses. Null when it stays broken. */
  async function stubborn<T>(what: string, ask: () => Promise<T>): Promise<T | null> {
    for (let i = 1; i <= tries; i++) {
      try { const r = await ask(); if (i > 1) log.push(`${what} worked at try ${i}`); return r; }
      catch (e) { if (i === tries) log.push(`${what} failed ${tries} times: ${(e as Error).message}`); else await wait(200 * 2 ** (i - 1)); }
    }
    return null;
  }
  /** Returns how many messages were new. */
  function keep(messages: Message[]): number {
    let fresh = 0;
    for (const m of messages) {
      const old = got.get(m.n);
      if (!old) { got.set(m.n, m); fresh++; continue; }
      double++;
      if ((m.edited ?? '') > (old.edited ?? '')) got.set(m.n, m);
    }
    return fresh;
  }

  const first = await stubborn('Asking for the newest number', () => source.newest());
  const seen = new Set<string>();
  let cursor: string | null = null, idle = 0, step = 1;
  for (let page = 1; ; page++) {
    const at = cursor, r = await stubborn(`Page ${page}`, async () => { const p = await source.page(at); return { messages: readPage(p), next: p.next }; });
    // The pointer to the next page was on the page we could not read. The numbers take over from here.
    if (!r) { options.watch?.({ page, messages: [], note: 'failed' }); break; }
    if (page === 1) step = Math.max(1, r.messages.length);
    const fresh = keep(r.messages);
    options.watch?.({ page, messages: r.messages });
    idle = fresh ? 0 : idle + 1;
    if (r.next === null) break;
    if (seen.has(r.next)) { log.push('The pages run in a circle, so reading stopped'); break; }
    if (idle >= 3) { log.push('Three pages in a row brought nothing new, so reading stopped'); break; }
    seen.add(r.next); cursor = r.next;
  }

  /** Every number that should be there and is not. */
  const gaps = (upTo: number): [number, number][] => {
    const out: [number, number][] = [];
    for (let n = 1; n <= upTo; n++) if (!got.has(n)) { const last = out.at(-1); if (last && last[1] === n - 1) last[1] = n; else out.push([n, n]); }
    return out;
  };
  let upTo = Math.max(first ?? 0, ...got.keys());
  for (let round = 0; round < 3; round++) {
    const newest = await stubborn('Asking for the newest number again', () => source.newest());
    if (newest !== null && newest > upTo) { log.push(`${newest - upTo} new message${newest - upTo === 1 ? '' : 's'} arrived while reading`); upTo = newest; }
    const open = gaps(upTo);
    if (!open.length) break;
    let fresh = 0;
    for (const [from, to] of open) for (let n = from; n <= to;) {
      const r = await stubborn(`Asking for message ${n}`, async () => readPage(await source.from(n)));
      if (!r) break;
      fresh += keep(r.filter(m => m.n <= to));
      // An empty answer means that one page of numbers is gone. What comes behind it may still be there.
      n = Math.max(n + (r.length ? 1 : step), (r.at(-1)?.n ?? 0) + 1);
    }
    if (fresh) log.push(`${fresh} missing message${fresh === 1 ? '' : 's'} fetched by number`);
    if (!fresh) break;
  }

  if (double) log.push(`${double} message${double === 1 ? '' : 's'} came twice and count once`);
  const messages = [...got.values()].sort((a, b) => a.n - b.n);
  const holes = gaps(upTo).map(([from, to]): Hole => ({ from, to, after: got.get(from - 1)?.at ?? null, before: got.get(to + 1)?.at ?? null }));
  return { messages, newest: first === null && !messages.length ? null : upTo || null, holes, complete: first !== null && holes.length === 0, log };
}

/** The warning for the top of the card. Names the days, because nobody reads "may be incomplete". */
export function warning(r: Reading): string[] {
  const out = r.holes.map(h => {
    const n = h.to - h.from + 1, what = `${n} message${n === 1 ? ' is' : 's are'} missing`;
    return h.after && h.before ? `${what}, between ${nice(h.after)} and ${nice(h.before)}.` : h.after ? `${what} after ${nice(h.after)}, up to now.` : h.before ? `${what}, from the beginning to ${nice(h.before)}.` : `${what}.`;
  });
  if (!r.holes.length && !r.complete) out.push('The message system did not say how many messages there are, so nobody knows if some are missing.');
  return out;
}
