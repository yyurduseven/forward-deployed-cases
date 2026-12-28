import type { Ms } from './types.ts';

// Nobody else asks the computer for the time. Pass a clock around instead,
// so that tests can live on any day they like.

export interface Clock {
  now(): Ms;
}

export interface SettableClock extends Clock {
  set(at: Ms): void;
  advance(by: Ms): void;
}

export const systemClock: Clock = { now: () => Date.now() };

export function settableClock(at: Ms): SettableClock {
  let current = at;
  return {
    now: () => current,
    set: (next) => void (current = next),
    advance: (by) => void (current += by),
  };
}
