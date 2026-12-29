// What the people of the house have decided in advance, for each machine. world/rules.md, and Mags.
const MIN = 60_000;
export const HOUR = 60 * MIN;

export interface Policy {
  /** Worth doing for so long after its time. The limit is for the act, `margin` is what the machine needs until then. */
  worth: number; margin: number;
  /** Nobody knows whether it happened. What now? */
  doubt: 'ask a person' | 'ask the machine' | 'again' | 'again once' | 'again with the key' | 'nothing';
  /** Only the newest time for the same first argument counts, and only one machine at a time is at it. */
  newest?: boolean;
}
const POLICIES: Record<string, Policy> = {
  dispenser: { worth: HOUR, margin: 30_000, doubt: 'ask a person' },
  feeder: { worth: 3 * HOUR, margin: 30_000, doubt: 'ask the machine' },
  pump: { worth: 6 * HOUR, margin: 30_000, doubt: 'again' },
  lamp: { worth: Infinity, margin: 0, doubt: 'again', newest: true },
  door: { worth: Infinity, margin: 0, doubt: 'again', newest: true },
  text: { worth: 12 * HOUR, margin: 10_000, doubt: 'again once' },
  invoice: { worth: Infinity, margin: 0, doubt: 'again with the key' },
};
/** A machine that nobody has told us about: rather not at all than twice. */
const UNKNOWN: Policy = { worth: 12 * HOUR, margin: MIN, doubt: 'nothing' };
export const policy = (machine: string): Policy => POLICIES[machine] ?? UNKNOWN;

/** A machine that has not answered after two minutes hangs. */
export const HANGS = 2 * MIN;
/** A question is open for twelve hours. */
export const QUESTION = 12 * HOUR;
/** If the scheduler was away for so long, the bell has rung, and people have done things by hand. */
export const AWAY = 3 * MIN;
/** Whoever is up early gives a shot so long before its time. */
export const EARLY = HOUR;
/** Two shots for one animal that are closer than this are a slip, whatever the list says. The closest honest pair in this house is eight in the evening and a quarter to seven. The right number is for the vet to say. */
export const APART = 10 * HOUR;
/** So many refusals one after the other, and the bell rings: there is still time to do something. One alone happens every night. */
export const REFUSED = 2;
/** How long to wait before the next try after so many refusals. */
export const pause = (refusals: number): number => (refusals === 0 ? 0 : refusals <= 3 ? 10_000 : refusals <= 8 ? MIN : 5 * MIN);
/** The bell may ring for a door from here to there. */
export const NIGHT = ['23:00', '05:30'] as const;
