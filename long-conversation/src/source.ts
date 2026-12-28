// The message system, seen from our side, and a stand-in for it that can be told to misbehave.
import type { Message } from './types.ts';

export interface Page { messages: unknown; next: string | null }
export interface Source {
  /** The number of the newest message right now. */
  newest(): Promise<number>;
  page(cursor: string | null): Promise<Page>;
  /** A page that begins at this number. */
  from(n: number): Promise<Page>;
}

export interface Faults {
  /** Page number to how often it fails before it works. Infinity: never works. */ fails?: Record<number, number>;
  /** These pages arrive cut in the middle, this many times. */ broken?: Record<number, number>;
  /** These numbers are gone, on pages and when asked for directly. */ gone?: [from: number, to: number][];
  /** These numbers are left out of the pages, but can be asked for directly. */ skipped?: [from: number, to: number][];
  /** Each page repeats the last few messages of the one before. */ overlap?: number;
  /** What happens at the end: a pointer back to an old page, or empty pages for ever. */ end?: 'circle' | 'never';
  /** So many messages are not there yet when reading begins. They arrive after the first pages. */ late?: number;
}

export class StandIn implements Source {
  calls = 0;
  private all: Message[];
  private size: number;
  private faults: Faults;
  private tries = new Map<string, number>();
  private pagesGiven = 0;

  constructor(all: Message[], size = 40, faults: Faults = {}) { this.all = all; this.size = size; this.faults = faults; }

  private there() { return this.faults.late && this.pagesGiven < 4 ? this.all.slice(0, -this.faults.late) : this.all; }
  private out(list: [number, number][] | undefined, m: Message) { return (list ?? []).some(([a, b]) => m.n >= a && m.n <= b); }
  private count(kind: string, page: number, times: number | undefined) {
    const k = `${kind}${page}`, n = this.tries.get(k) ?? 0;
    if (times === undefined || n >= times) return false;
    this.tries.set(k, n + 1);
    return true;
  }

  async newest() { await null; this.calls++; return this.there().at(-1)?.n ?? 0; }

  async page(cursor: string | null): Promise<Page> {
    await null; this.calls++;
    const p = cursor === null ? 1 : Number(cursor.slice(1));
    if (this.count('f', p, this.faults.fails?.[p])) throw new Error(`page ${p}: the message system does not answer`);
    const list = this.there(), start = (p - 1) * this.size, back = p > 1 ? this.faults.overlap ?? 0 : 0;
    const messages = list.slice(Math.max(0, start - back), start + this.size).filter(m => !this.out(this.faults.gone, m) && !this.out(this.faults.skipped, m)).map(m => ({ ...m }));
    this.pagesGiven++;
    if (this.count('b', p, this.faults.broken?.[p])) return { messages: [...messages.slice(0, messages.length >> 1), { n: messages[messages.length >> 1]?.n, te: null }], next: `p${p + 1}` };
    const last = start + this.size >= list.length;
    return { messages, next: !last ? `p${p + 1}` : this.faults.end === 'circle' ? 'p2' : this.faults.end === 'never' ? `p${p + 1}` : null };
  }

  async from(n: number): Promise<Page> {
    await null; this.calls++;
    const list = this.there().filter(m => m.n >= n).slice(0, this.size).filter(m => !this.out(this.faults.gone, m)).map(m => ({ ...m }));
    return { messages: list, next: null };
  }
}
