import { BookingError } from './types.ts';
import type { Ms } from './types.ts';

/**
 * Runs something without holding a session, and takes one again afterwards. Coming
 * back never fails: something has already happened outside, and it has to be written down.
 */
export type Outside = <T>(wait: () => Promise<T>) => Promise<T>;

/**
 * One at a time per key, in the order they came. Always take them in this
 * order: booking, then room, then codes. Not reentrant.
 *
 * Whoever waits for a turn does it `outside`, without a database session.
 * Otherwise a few impatient clicks on the same booking hold all of them.
 */
export class Locks {
  readonly #last = new Map<string, Promise<void>>();

  async run<T>(key: string, work: () => Promise<T>, outside: Outside = (wait) => wait()): Promise<T> {
    const before = this.#last.get(key);
    const mine = (before ? outside(() => before) : Promise.resolve()).then(work);
    const ignore = () => {};
    const done = mine.then(ignore, ignore);
    this.#last.set(key, done);
    try {
      return await mine;
    } finally {
      if (this.#last.get(key) === done) this.#last.delete(key);
    }
  }
}

/** Who goes first when all sessions are taken: a band at a door, then whoever has already begun, then the rest. */
export const RANK = { door: 0, back: 1, other: 2 } as const;
type Rank = (typeof RANK)[keyof typeof RANK];
type Waiting = { rank: Rank; start: () => void; timer?: ReturnType<typeof setTimeout> };

/**
 * The database gives us a fixed number of sessions. Whoever comes when all
 * are taken waits in line, and gets a 'store-busy' error if it takes too long.
 */
export class Sessions {
  readonly #max: number;
  readonly #waitFor: Ms;
  #used = 0;
  #line: Waiting[] = [];

  constructor(max: number, waitFor: Ms) {
    this.#max = max;
    this.#waitFor = waitFor;
  }

  count(): { sessionsUsed: number; sessionsWaiting: number } {
    return { sessionsUsed: this.#used, sessionsWaiting: this.#line.length };
  }

  async use<T>(work: (outside: Outside) => Promise<T>, rank: Rank = RANK.other): Promise<T> {
    await this.#enter(rank, this.#waitFor);
    const outside: Outside = async (wait) => {
      this.#leave();
      try {
        return await wait();
      } finally {
        await this.#enter(RANK.back, null);
      }
    };
    try {
      return await work(outside);
    } finally {
      this.#leave();
    }
  }

  #enter(rank: Rank, patience: Ms | null): Promise<void> {
    if (this.#used < this.#max) {
      this.#used += 1;
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      const me: Waiting = { rank, start: resolve };
      if (patience !== null) {
        me.timer = setTimeout(() => {
          this.#line = this.#line.filter((other) => other !== me);
          reject(new BookingError('store-busy', 'store busy, no free session'));
        }, patience);
      }
      const behind = this.#line.findIndex((other) => other.rank > rank);
      this.#line.splice(behind < 0 ? this.#line.length : behind, 0, me);
    });
  }

  #leave(): void {
    const next = this.#line.shift();
    if (!next) {
      this.#used -= 1;
      return;
    }
    // the session goes straight to the next one in line
    clearTimeout(next.timer);
    next.start();
  }
}
