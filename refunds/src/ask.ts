// The door. Whatever arrives from outside is checked here, before any rule looks at it.
import type { Ask, Harm } from './types.ts';

/** Something the person at the desk can understand and act on. */
export class DeskError extends Error {}

const HARMS: readonly string[] = ['died', 'broken', 'sad'] satisfies Harm[];
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isText = (x: unknown): x is string => typeof x === 'string' && x.length > 0 && x.length <= 100;
/** A day that exists: "2026-02-30" does not. */
export const isDay = (x: unknown): x is string =>
  typeof x === 'string' && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString().startsWith(x);

export function readAsk(x: unknown): Ask {
  if (!isObject(x)) throw new DeskError('This is not a refund request.');
  const { request, order, by, reported, neverCame, harms, second = false } = x;
  if (!isText(request) || !isText(order) || !isText(by)) throw new DeskError('A refund request needs a number, an order and a name.');
  if (!isDay(reported)) throw new DeskError('The day the customer wrote is missing or is not a real day.');
  if (typeof neverCame !== 'boolean' || typeof second !== 'boolean' || !isObject(harms)) throw new DeskError('The request does not say what happened.');
  for (const [unit, harm] of Object.entries(harms)) {
    if (typeof harm !== 'string' || !HARMS.includes(harm)) throw new DeskError(`"${String(harm)}" is not something that can happen to ${unit}.`);
  }
  return { request, order, by, reported, neverCame, harms: { ...harms } as Record<string, Harm>, second };
}
