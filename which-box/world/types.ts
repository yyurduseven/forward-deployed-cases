// The shapes that go in and out. What they mean is in contract.md.

export type Pack = 'compact' | 'roomy';
/** A name from the column `size` of boxes.csv, in small letters. */
export type Size = string;
/** A day, like 2027-03-01. */
export type Day = string;

// ---- in

/** settings.json. All four have to be there, and nothing else. */
export type Settings = {
  /** What one hurt bath costs, in dollars. 0 or more. */
  hurtCost: number;
  /** How many days after the delivery a report still counts. A whole number, 1 or more. */
  windowDays: number;
  /** How sure `low` and `high` have to be. From 0.5 up to, but not including, 1. */
  sureness: number;
  /** With fewer parcels than this in either pack, a size stays undecided. A whole number, 1 or more. */
  fewestParcels: number;
};

/** rule.json: what the suppliers have to do, who said so, and with which settings it was decided. */
export type Rule = {
  from: Day;
  approvedBy: string;
  approvedOn: Day;
  settings: Settings;
  packs: Record<Size, Pack | 'undecided'>;
};

// ---- out: decide

export type Decision = {
  takenOn: Day;
  sizes: Record<Size, SizeDecision>;
};
export type SizeDecision = {
  pack: Pack | 'undecided';
  /** How many parcels of each pack the numbers rest on. */
  parcels: Record<Pack, number>;
  /** The common measure: how many of 100 parcels of this size arrive hurt, in each pack. null if it cannot be said. */
  hurtPer100: Record<Pack, number | null>;
  /** What roomy instead of compact is worth, in dollars per parcel. Below zero, compact is the better one. */
  roomyWorth: { value: number | null; low: number | null; high: number | null };
  /** For people. Say what you like. */
  why?: string;
};

// ---- out: check

export type Check = {
  /** Lines on the invoice, without the first one. */
  lines: number;
  /** Parcels that could be judged. */
  judged: number;
  wrong: WrongParcel[];
  /** What the wrong parcels cost too much, and what they saved, in dollars. Both are 0 or more. */
  cost: number;
  saved: number;
  notJudged: NotJudged[];
};
export type WrongParcel = {
  /** Like DD-104233. */
  parcel: string;
  /** The name in habit.csv. null if the parcel list does not say who packed it. */
  supplier: string | null;
  size: Size;
  rule: Pack;
  packed: Pack;
  /** The price of the box it went in, less the price of the box in the rule. Below zero, it saved money. */
  dollars: number;
};
export type NotJudged = { line: string; parcel: string | null; why: Why };
export type Why = 'unknown-parcel' | 'unknown-size' | 'before-rule' | 'no-rule' | 'no-box' | 'other-box' | 'two-boxes';

// ---- out: scorecard

export type Numbers = {
  parcels: number;
  compact: number;
  roomy: number;
  unknown: number;
  judged: number;
  asTheRule: number;
  hurt: number;
};
export type Scorecard = Numbers & {
  week: string;
  /** Monday and Sunday. */
  from: Day;
  to: Day;
  complete: boolean;
  hurtPer100: number | null;
  hurtDollars: number;
  freightDollars: number;
  sizes: Record<Size, Numbers>;
};
