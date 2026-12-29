// The reference. Whole numbers only (BigInt), by formula: from one reckoning to the next in one step.
// node my-way.ts <input.json>          exit 0 with the answer, exit 2 when it must refuse
import { readFileSync, realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export interface Person {
  code: string;
  name: string;
  commitment_cents: number;
  side_letter?: { carry_bps: number; from: string };
}
export interface Payment {
  call: string;
  person: string;
  received: string;
  amount_cents: number;
  late_charge_cents: number;
}
export interface Expense {
  id: string;
  date: string;
  kind: string;
  amount_cents: number;
  paid_from: string;
}
export interface Distribution {
  id: string;
  notice_date: string;
  pay_date: string;
  proceeds_cents: number;
}
export interface Paid extends Distribution {
  paid: Record<string, number>;
}
export interface Input {
  fund: { name: string; manager: string; register: Person[] };
  ledger: { calls: { id: string; due: string }[]; payments: Payment[]; expenses: Expense[]; distributions: Paid[] };
  distribution: Distribution;
}
export interface Line {
  code: string;
  capital_cents: number;
  preferred_cents: number;
  profit_cents: number;
  carry_cents: number;
  correction_cents: number;
  total_cents: number;
}
export interface Output {
  distribution: string;
  distributable_cents: number;
  lines: Line[];
}

export class Refused extends Error {}

function refuse(why: string): never {
  throw new Refused(why);
}

// ---------------------------------------------------------------- days

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

function leap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

/** Days before January 1 of year y, counted from January 1 of the year 1. */
function daysBefore(y: number): number {
  const n = y - 1;
  return 365 * n + Math.floor(n / 4) - Math.floor(n / 100) + Math.floor(n / 400);
}

const LENGTHS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

function monthLength(y: number, m: number): number {
  return m === 2 && leap(y) ? 29 : (LENGTHS[m - 1] ?? 0);
}

/** The number of a day, or undefined when the calendar has no such day. */
export function dayNumber(text: string): number | undefined {
  const m = DAY.exec(text);
  if (!m) return undefined;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > monthLength(y, mo)) return undefined;
  let n = daysBefore(y) + d - 1;
  for (let i = 1; i < mo; i++) n += monthLength(y, i);
  return n;
}

/** The text of a day number. */
export function dayText(n: number): string {
  let y = Math.floor(n / 365.2425) + 1;
  while (daysBefore(y) > n) y--;
  while (daysBefore(y + 1) <= n) y++;
  let rest = n - daysBefore(y);
  let mo = 1;
  while (rest >= monthLength(y, mo)) rest -= monthLength(y, mo++);
  return `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(rest + 1).padStart(2, "0")}`;
}

/** January 1 of the year after the one that day n lies in. */
function nextNewYear(n: number): number {
  let y = Math.floor(n / 365.2425) + 1;
  while (daysBefore(y) > n) y--;
  while (daysBefore(y + 1) <= n) y++;
  return daysBefore(y + 1);
}

// ---------------------------------------------------------------- the refusals of the contract

const KINDS = new Set(["sale", "audit", "legal", "tax", "bank", "management_fee", "office", "travel"]);
const FUND_EXPENSES = new Set(["sale", "audit", "legal", "tax", "bank"]);
const MOST = 1_000_000_000_000;

function object(x: unknown, what: string): Record<string, unknown> {
  if (typeof x !== "object" || x === null || Array.isArray(x)) refuse(`${what} is missing or is not an object`);
  return x as Record<string, unknown>;
}
function list(x: unknown, what: string): unknown[] {
  if (!Array.isArray(x)) refuse(`${what} is missing or is not a list`);
  return x;
}
function text(x: unknown, what: string): string {
  if (typeof x !== "string") refuse(`${what} is missing or is not a text`);
  return x;
}
function cents(x: unknown, what: string, most = MOST): number {
  if (typeof x !== "number" || !Number.isInteger(x) || x < 0 || x > most) refuse(`${what} is not a whole number from 0 to ${most}`);
  return x;
}
function day(x: unknown, what: string): number {
  const n = dayNumber(text(x, what));
  return n ?? refuse(`${what} is not a day of the calendar`);
}

function check(raw: unknown): Input {
  const top = object(raw, "the file");
  const fund = object(top["fund"], "fund");
  text(fund["name"], "fund.name");
  const codes = new Set<string>();
  for (const x of list(fund["register"], "fund.register")) {
    const p = object(x, "a person in the register");
    const code = text(p["code"], "a code");
    if (!/^[A-Z]{2,8}$/.test(code)) refuse(`the code ${code} is not two to eight capital letters`);
    if (codes.has(code)) refuse(`the code ${code} stands twice in the register`);
    codes.add(code);
    text(p["name"], `the name of ${code}`);
    cents(p["commitment_cents"], `the commitment of ${code}`);
    if (p["side_letter"] !== undefined) {
      const s = object(p["side_letter"], `the side letter of ${code}`);
      cents(s["carry_bps"], `the rate in the side letter of ${code}`, 2000);
      day(s["from"], `the first day in the side letter of ${code}`);
    }
  }
  if (!codes.has(text(fund["manager"], "fund.manager"))) refuse("the manager is not in the register");

  const ledger = object(top["ledger"], "ledger");
  const once = (seen: Set<string>, id: string, what: string): void => {
    if (seen.has(id)) refuse(`the id ${id} stands twice among the ${what}`);
    seen.add(id);
  };
  const calls = new Set<string>();
  for (const x of list(ledger["calls"], "ledger.calls")) {
    const c = object(x, "a call");
    once(calls, text(c["id"], "the id of a call"), "calls");
    day(c["due"], "the due date of a call");
  }
  for (const x of list(ledger["payments"], "ledger.payments")) {
    const p = object(x, "a payment");
    if (!calls.has(text(p["call"], "the call of a payment"))) refuse("a payment answers a call that does not exist");
    if (!codes.has(text(p["person"], "the person of a payment"))) refuse("a payment comes from somebody who is not in the register");
    day(p["received"], "the day of a payment");
    const amount = cents(p["amount_cents"], "a payment");
    if (cents(p["late_charge_cents"], "a late charge") > amount) refuse("a late charge is greater than its transfer");
  }
  const bills = new Set<string>();
  for (const x of list(ledger["expenses"], "ledger.expenses")) {
    const e = object(x, "an expense");
    once(bills, text(e["id"], "the id of an expense"), "expenses");
    day(e["date"], "the day of an expense");
    cents(e["amount_cents"], "an expense");
    if (!KINDS.has(text(e["kind"], "the kind of an expense"))) refuse("an expense is of a kind that does not exist");
    if (!["contributions", "proceeds"].includes(text(e["paid_from"], "paid_from"))) refuse("paid_from is a word that does not exist");
  }
  const one = (x: Record<string, unknown>): number => {
    text(x["id"], "the id of a distribution");
    day(x["notice_date"], "the notice date of a distribution");
    cents(x["proceeds_cents"], "the proceeds of a distribution");
    return day(x["pay_date"], "the pay date of a distribution");
  };
  const ids = new Set<string>();
  const days = new Set<number>();
  for (const x of list(ledger["distributions"], "ledger.distributions")) {
    const d = object(x, "a distribution");
    const at = one(d);
    once(ids, d["id"] as string, "distributions");
    if (days.has(at)) refuse("two distributions have the same pay date");
    days.add(at);
    for (const [code, amount] of Object.entries(object(d["paid"], "paid"))) {
      if (!codes.has(code)) refuse(`${code} was paid and is not in the register`);
      cents(amount, `what ${code} was paid`);
    }
  }
  const latest = object(top["distribution"], "distribution");
  const at = one(latest);
  if (ids.has(latest["id"] as string)) refuse("the new distribution has the id of an old one");
  for (const d of days) if (d >= at) refuse("the new distribution is not later than all others");
  return raw as Input;
}

// ---------------------------------------------------------------- the agreement

/** A Contribution: Article 1, "Contribution" and "Contribution Day". */
interface Money {
  day: number;
  cents: bigint;
}

interface Account {
  money: Money[];
  /** Everything paid under 7.3(a). */
  returned: bigint;
  /** Preferred Return that is owing and earns: 7.4(c). */
  compounded: bigint;
  /** Preferred Return that is owing and does not earn yet. */
  young: bigint;
  /** Everything before this day has been reckoned. */
  upTo: number;
}

interface Share {
  capital: bigint;
  preferred: bigint;
  profit: bigint;
  carry: bigint;
}

function sum(xs: Iterable<bigint>): bigint {
  let s = 0n;
  for (const x of xs) s += x;
  return s;
}
const least = (a: bigint, b: bigint): bigint => (a < b ? a : b);

function contributed(a: Account, day: number): bigint {
  return sum(a.money.filter((m) => m.day <= day).map((m) => m.cents));
}

/** 7.4 and Schedule C.2: from a.upTo to `to`, stopping at each close of December 31. */
function reckon(a: Account, to: number): void {
  while (a.upTo < to) {
    const newYear = nextNewYear(a.upTo);
    const end = Math.min(newYear, to);
    const balance = contributed(a, a.upTo) - a.returned + a.compounded;
    let centDays = balance * BigInt(end - a.upTo);
    for (const m of a.money) if (m.day > a.upTo && m.day < end) centDays += m.cents * BigInt(end - m.day);
    a.young += (centDays * 8n) / 36500n;
    a.upTo = end;
    if (end === newYear) {
      a.compounded += a.young;
      a.young = 0n;
    }
  }
}

/** Schedule C.3 and C.4: rounded down, and the cents left over one by one to the Investors, largest first. */
function split(amount: bigint, weights: Map<string, bigint>, manager: string): Map<string, bigint> {
  const whole = sum(weights.values());
  const out = new Map<string, bigint>();
  for (const [code, w] of weights) out.set(code, whole === 0n ? 0n : (amount * w) / whole);
  let left = whole === 0n ? 0n : amount - sum(out.values());
  const order = [...weights]
    .filter(([code, w]) => code !== manager && w > 0n)
    .sort(([c1, w1], [c2, w2]) => (w1 > w2 ? -1 : w1 < w2 ? 1 : c1 < c2 ? -1 : 1));
  for (const [code] of order) {
    if (left === 0n) break;
    out.set(code, (out.get(code) ?? 0n) + 1n);
    left--;
  }
  if (left !== 0n) throw new Error("cents are left over");
  return out;
}

export interface Step {
  id: string;
  distributable: bigint;
  shares: Map<string, Share>;
}

/** Every Distribution up to the new one, each divided as Article 7 requires, before any correction. */
export function asItShouldBe(input: Input): Step[] {
  const { fund, ledger } = input;
  const due = new Map(ledger.calls.map((c) => [c.id, dayNumber(c.due) as number]));
  const accounts = new Map<string, Account>();
  for (const p of fund.register) accounts.set(p.code, { money: [], returned: 0n, compounded: 0n, young: 0n, upTo: 0 });
  for (const p of ledger.payments) {
    const dueDay = due.get(p.call) as number;
    const received = dayNumber(p.received) as number;
    const money = { day: received <= dueDay + 5 ? dueDay : received, cents: BigInt(p.amount_cents) - BigInt(p.late_charge_cents) };
    (accounts.get(p.person) as Account).money.push(money);
  }
  for (const a of accounts.values()) a.upTo = Math.min(...a.money.map((m) => m.day), Number.MAX_SAFE_INTEGER);

  const all = [...ledger.distributions, input.distribution]
    .map((d) => ({ d, day: dayNumber(d.pay_date) as number }))
    .sort((x, y) => x.day - y.day);
  let before = Number.NEGATIVE_INFINITY;
  const steps: Step[] = [];
  for (const { d, day: today } of all) {
    // 7.1
    let bills = 0n;
    for (const e of ledger.expenses) {
      const on = dayNumber(e.date) as number;
      if (on > before && on <= today && FUND_EXPENSES.has(e.kind) && e.paid_from === "proceeds") bills += BigInt(e.amount_cents);
    }
    const proceeds = BigInt(d.proceeds_cents);
    const distributable = proceeds > bills ? proceeds - bills : 0n;
    before = today;
    // 7.2
    const weights = new Map([...accounts].map(([code, a]) => [code, contributed(a, today)]));
    if (sum(weights.values()) === 0n) refuse(`nobody has contributed anything by the day of ${d.id}`);
    const shares = split(distributable, weights, fund.manager);
    // 7.3
    const step = new Map<string, Share>();
    for (const p of fund.register) step.set(p.code, { capital: 0n, preferred: 0n, profit: 0n, carry: 0n });
    for (const p of fund.register) {
      const a = accounts.get(p.code) as Account;
      const s = step.get(p.code) as Share;
      reckon(a, today);
      let left = shares.get(p.code) as bigint;
      s.capital = least(left, contributed(a, today) - a.returned);
      a.returned += s.capital;
      left -= s.capital;
      s.preferred = least(left, a.compounded + a.young);
      const old = least(s.preferred, a.compounded);
      a.compounded -= old;
      a.young -= s.preferred - old;
      left -= s.preferred;
      let rate = 2000n;
      if (p.side_letter && today >= (dayNumber(p.side_letter.from) as number)) rate = BigInt(p.side_letter.carry_bps);
      if (p.code === fund.manager) rate = 0n;
      const carry = (left * rate) / 10000n;
      s.profit = left - carry;
      (step.get(fund.manager) as Share).carry += carry;
    }
    steps.push({ id: d.id, distributable, shares: step });
  }
  return steps;
}

const whole = (s: Share): bigint => s.capital + s.preferred + s.profit + s.carry;

export function divide(raw: unknown): Output {
  const input = check(raw);
  const steps = asItShouldBe(input);
  const now = steps.at(-1) as Step;
  const { fund, ledger } = input;

  // Contract, refusal 7
  for (const d of ledger.distributions) {
    const should = (steps.find((s) => s.id === d.id && s !== now) as Step).distributable;
    if (sum(Object.values(d.paid).map(BigInt)) !== should) refuse(`what was paid in ${d.id} does not add up to its Distributable Amount`);
  }

  // 7.6
  const correction = new Map<string, bigint>();
  const owed = new Map<string, bigint>();
  let taken = 0n;
  for (const { code } of fund.register) {
    const should = sum(steps.slice(0, -1).map((s) => whole(s.shares.get(code) as Share)));
    const did = sum(ledger.distributions.map((d) => BigInt(Object.hasOwn(d.paid, code) ? (d.paid[code] as number) : 0)));
    const gap = should - did;
    correction.set(code, 0n);
    if (gap > 0n) owed.set(code, gap);
    if (gap < 0n) {
      const take = least(-gap, whole(now.shares.get(code) as Share));
      correction.set(code, -take);
      taken += take;
    }
  }
  for (const [code, amount] of split(taken, owed, fund.manager)) correction.set(code, amount);

  const lines = [...fund.register]
    .map(({ code }) => {
      const s = now.shares.get(code) as Share;
      const c = correction.get(code) as bigint;
      return {
        code,
        capital_cents: Number(s.capital),
        preferred_cents: Number(s.preferred),
        profit_cents: Number(s.profit),
        carry_cents: Number(s.carry),
        correction_cents: Number(c),
        total_cents: Number(whole(s) + c),
      };
    })
    .sort((x, y) => (x.code < y.code ? -1 : 1));
  return { distribution: input.distribution.id, distributable_cents: Number(now.distributable), lines };
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    let raw: unknown;
    try {
      raw = JSON.parse(readFileSync(process.argv[2] ?? "", "utf8"));
    } catch {
      refuse("the file is missing or is not JSON");
    }
    console.log(JSON.stringify(divide(raw), null, 2));
  } catch (e) {
    if (!(e instanceof Refused)) throw e;
    console.error(e.message);
    process.exitCode = 2;
  }
}
