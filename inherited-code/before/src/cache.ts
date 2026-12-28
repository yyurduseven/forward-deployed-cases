import type { Clock } from './clock.ts';
import type { Ms } from './types.ts';

/**
 * Keeps an answer for a while. It keeps the promise, not the value: two
 * callers at the same time share one load, and an answer that was forgotten
 * while it was still loading does not come back.
 */
export class Cache<T> {
  readonly #items = new Map<string, { value: Promise<T>; until: Ms }>();
  readonly #clock: Clock;
  readonly #keepFor: Ms;

  constructor(clock: Clock, keepFor: Ms) {
    this.#clock = clock;
    this.#keepFor = keepFor;
  }

  get(key: string, load: () => Promise<T>): Promise<T> {
    const hit = this.#items.get(key);
    if (hit && hit.until > this.#clock.now()) return hit.value;

    const item = { value: load(), until: this.#clock.now() + this.#keepFor };
    this.#items.set(key, item);
    item.value.catch(() => {
      if (this.#items.get(key) === item) this.#items.delete(key);
    });
    return item.value;
  }

  forget(key: string): void {
    this.#items.delete(key);
  }
}
