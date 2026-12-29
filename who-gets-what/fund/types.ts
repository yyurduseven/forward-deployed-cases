// The shapes of the one file that goes in and the one object that comes out.
// contract.md says what they mean. agreement.md says how money is divided.

/** A calendar day, written YYYY-MM-DD. */
export type Day = string;

/** Whole cents. 1250 is twelve dollars and fifty cents. */
export type Cents = number;

/** The code of a person in the register: two to eight capital letters A to Z. */
export type Code = string;

export interface SideLetter {
  /** The rate of carried interest in hundredths of a percent, from 0 to 2000. 1250 is 12.5 percent. */
  carry_bps: number;
  /** The first Distribution Day for which that rate holds. */
  from: Day;
}

export interface Person {
  code: Code;
  name: string;
  /** What the person promised to pay in, all Calls together. */
  commitment_cents: Cents;
  side_letter?: SideLetter;
}

export interface Fund {
  name: string;
  /** The code of the Manager, who stands in the register too. */
  manager: Code;
  register: Person[];
}

export interface Call {
  id: string;
  due: Day;
}

export interface Payment {
  /** The Call that this payment answers. */
  call: string;
  person: Code;
  /** The day on which the money reached the bank account of the Fund. */
  received: Day;
  /** Everything that arrived in the transfer. */
  amount_cents: Cents;
  /** The part of amount_cents that was a late charge. */
  late_charge_cents: Cents;
}

export type ExpenseKind =
  | "sale"
  | "audit"
  | "legal"
  | "tax"
  | "bank"
  | "management_fee"
  | "office"
  | "travel";

export interface Expense {
  id: string;
  date: Day;
  kind: ExpenseKind;
  amount_cents: Cents;
  /** Where the money for the bill came from, or is meant to come from. */
  paid_from: "contributions" | "proceeds";
}

export interface Distribution {
  id: string;
  /** The day on which the Manager told everybody. */
  notice_date: Day;
  /** The day on which the money leaves the bank account of the Fund. */
  pay_date: Day;
  /** What came in from the sale, before anything is deducted. */
  proceeds_cents: Cents;
}

export interface PaidDistribution extends Distribution {
  /** What each person did receive, in all. Somebody who is not listed received nothing. */
  paid: Record<Code, Cents>;
}

export interface Ledger {
  calls: Call[];
  payments: Payment[];
  expenses: Expense[];
  distributions: PaidDistribution[];
}

/** What goes in. */
export interface Input {
  fund: Fund;
  ledger: Ledger;
  /** The distribution that is to be divided. */
  distribution: Distribution;
}

export interface Line {
  code: Code;
  /** Paid under 7.3(a). */
  capital_cents: Cents;
  /** Paid under 7.3(b). */
  preferred_cents: Cents;
  /** The person's own part of 7.3(c). */
  profit_cents: Cents;
  /** Carried interest. It is 0 for everybody but the Manager. */
  carry_cents: Cents;
  /** Added (above 0) or taken (below 0) under 7.6. */
  correction_cents: Cents;
  /** The sum of the five amounts above: what the person is paid. */
  total_cents: Cents;
}

/** What comes out. */
export interface Output {
  distribution: string;
  /** The Distributable Amount of 7.1. */
  distributable_cents: Cents;
  /** One line for each person in the register, in alphabetical order of the codes. */
  lines: Line[];
}
