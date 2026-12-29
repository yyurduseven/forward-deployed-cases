// Divides one Distribution of Pellwick Mill Fund I, L.P.
// Written from agreement.md, contract.md and types.ts alone.
// Money is BigInt cents. Days are whole numbers of days since 1970-01-01.
import { readFileSync } from "node:fs";

class Refusal extends Error {}

function refuse(why: string): never {
  throw new Refusal(why);
}

// ---------------------------------------------------------------- calendar

function isLeap(y: number): boolean {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
}

function toDay(y: number, m: number, d: number): number {
  const yy = m <= 2 ? y - 1 : y;
  const era = Math.floor(yy / 400);
  const yoe = yy - era * 400;
  const doy = Math.floor((153 * (m + (m > 2 ? -3 : 9)) + 2) / 5) + d - 1;
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy;
  return era * 146097 + doe - 719468;
}

// ---------------------------------------------------------------- reading

type Obj = Record<string, unknown>;

function field(o: Obj, key: string, where: string): unknown {
  if (!Object.hasOwn(o, key)) refuse(`${where}.${key} is missing`);
  return o[key];
}

function asObj(v: unknown, where: string): Obj {
  if (typeof v !== "object" || v === null || Array.isArray(v)) refuse(`${where} is not an object`);
  return v as Obj;
}

function asList(v: unknown, where: string): Obj[] {
  if (!Array.isArray(v)) refuse(`${where} is not a list`);
  return (v as unknown[]).map((x, i) => asObj(x, `${where}[${i}]`));
}

function asText(v: unknown, where: string): string {
  if (typeof v !== "string") refuse(`${where} is not a text`);
  return v as string;
}

function asWhole(v: unknown, max: number, where: string): bigint {
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || v > max) {
    refuse(`${where} is not a whole number from 0 to ${max}: ${JSON.stringify(v)}`);
  }
  return BigInt(v as number);
}

function asCents(v: unknown, where: string): bigint {
  return asWhole(v, 1_000_000_000_000, where);
}

function asDay(v: unknown, where: string): { n: number; year: number } {
  const s = asText(v, where);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (m === null || s.length !== 10) refuse(`${where} is not a day: ${JSON.stringify(s)}`);
  const [y, mo, d] = [Number(m![1]), Number(m![2]), Number(m![3])];
  const len = [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (y < 1 || mo < 1 || mo > 12 || d < 1 || d > len[mo - 1]) {
    refuse(`${where} does not exist in the calendar: ${s}`);
  }
  return { n: toDay(y, mo, d), year: y };
}

function noTwice(values: string[], what: string): void {
  const seen = new Set<string>();
  for (const v of values) {
    if (seen.has(v)) refuse(`${what} ${JSON.stringify(v)} stands twice`);
    seen.add(v);
  }
}

interface Person { code: string; letter: { bps: bigint; from: number } | null }
interface Contribution { person: string; day: number; cents: bigint }
interface Expense { day: number; cents: bigint }
interface Dist { id: string; day: number; year: number; proceeds: bigint; paid: Map<string, bigint> | null }
interface Book {
  manager: string;
  people: Person[]; // alphabetical
  contributions: Contribution[];
  expenses: Expense[]; // only those that 7.1 deducts
  dists: Dist[]; // by day, the new one last
}

// Article 1, "Fund Expenses": true if it is one.
const KINDS = new Map<string, boolean>([
  ["sale", true], ["audit", true], ["legal", true], ["tax", true], ["bank", true],
  ["management_fee", false], ["office", false], ["travel", false],
]);

function read(text: string): Book {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    refuse(`the file is not JSON: ${(e as Error).message}`);
  }
  const root = asObj(raw, "input");
  const fund = asObj(field(root, "fund", "input"), "fund");
  const ledger = asObj(field(root, "ledger", "input"), "ledger");

  const manager = asText(field(fund, "manager", "fund"), "fund.manager");
  const people: Person[] = asList(field(fund, "register", "fund"), "fund.register").map((p, i) => {
    const at = `fund.register[${i}]`;
    const code = asText(field(p, "code", at), `${at}.code`);
    if (!/^[A-Z]{2,8}$/.test(code) || code.length > 8) {
      refuse(`${at}.code is not two to eight capital letters: ${JSON.stringify(code)}`);
    }
    asText(field(p, "name", at), `${at}.name`);
    asCents(field(p, "commitment_cents", at), `${at}.commitment_cents`);
    let letter: Person["letter"] = null;
    if (Object.hasOwn(p, "side_letter")) {
      const l = asObj(p.side_letter, `${at}.side_letter`);
      letter = {
        bps: asWhole(field(l, "carry_bps", `${at}.side_letter`), 2000, `${at}.side_letter.carry_bps`),
        from: asDay(field(l, "from", `${at}.side_letter`), `${at}.side_letter.from`).n,
      };
    }
    return { code, letter };
  });
  noTwice(people.map((p) => p.code), "in fund.register the code");
  people.sort((a, b) => (a.code < b.code ? -1 : 1));
  const codes = new Set(people.map((p) => p.code));
  const known = (code: string, where: string): string => {
    if (!codes.has(code)) refuse(`${where} is not in the register: ${JSON.stringify(code)}`);
    return code;
  };
  known(manager, "fund.manager");

  const due = new Map<string, number>();
  const callIds: string[] = [];
  asList(field(ledger, "calls", "ledger"), "ledger.calls").forEach((c, i) => {
    const at = `ledger.calls[${i}]`;
    const id = asText(field(c, "id", at), `${at}.id`);
    callIds.push(id);
    due.set(id, asDay(field(c, "due", at), `${at}.due`).n);
  });
  noTwice(callIds, "in ledger.calls the id");

  const contributions: Contribution[] = asList(field(ledger, "payments", "ledger"), "ledger.payments").map((p, i) => {
    const at = `ledger.payments[${i}]`;
    const call = asText(field(p, "call", at), `${at}.call`);
    if (!due.has(call)) refuse(`${at}.call does not exist: ${JSON.stringify(call)}`);
    const person = known(asText(field(p, "person", at), `${at}.person`), `${at}.person`);
    const received = asDay(field(p, "received", at), `${at}.received`).n;
    const amount = asCents(field(p, "amount_cents", at), `${at}.amount_cents`);
    const late = asCents(field(p, "late_charge_cents", at), `${at}.late_charge_cents`);
    if (late > amount) refuse(`${at}.late_charge_cents is greater than its transfer`);
    // "Contribution Day": the Due Date, unless the money came later than the fifth day after it.
    const dueDay = due.get(call)!;
    return { person, day: received <= dueDay + 5 ? dueDay : received, cents: amount - late };
  });

  const expenseIds: string[] = [];
  const expenses: Expense[] = [];
  asList(field(ledger, "expenses", "ledger"), "ledger.expenses").forEach((e, i) => {
    const at = `ledger.expenses[${i}]`;
    expenseIds.push(asText(field(e, "id", at), `${at}.id`));
    const day = asDay(field(e, "date", at), `${at}.date`).n;
    const kind = asText(field(e, "kind", at), `${at}.kind`);
    if (!KINDS.has(kind)) refuse(`${at}.kind is not a known word: ${JSON.stringify(kind)}`);
    const cents = asCents(field(e, "amount_cents", at), `${at}.amount_cents`);
    const from = asText(field(e, "paid_from", at), `${at}.paid_from`);
    if (from !== "contributions" && from !== "proceeds") {
      refuse(`${at}.paid_from is not a known word: ${JSON.stringify(from)}`);
    }
    if (KINDS.get(kind) && from === "proceeds") expenses.push({ day, cents });
  });
  noTwice(expenseIds, "in ledger.expenses the id");

  const readDist = (d: Obj, at: string): Dist => {
    const id = asText(field(d, "id", at), `${at}.id`);
    asDay(field(d, "notice_date", at), `${at}.notice_date`);
    const pay = asDay(field(d, "pay_date", at), `${at}.pay_date`);
    const proceeds = asCents(field(d, "proceeds_cents", at), `${at}.proceeds_cents`);
    return { id, day: pay.n, year: pay.year, proceeds, paid: null };
  };
  const dists: Dist[] = asList(field(ledger, "distributions", "ledger"), "ledger.distributions").map((d, i) => {
    const at = `ledger.distributions[${i}]`;
    const dist = readDist(d, at);
    dist.paid = new Map();
    for (const [code, v] of Object.entries(asObj(field(d, "paid", at), `${at}.paid`))) {
      known(code, `a code in ${at}.paid`);
      dist.paid.set(code, asCents(v, `${at}.paid.${code}`));
    }
    return dist;
  });
  noTwice(dists.map((d) => d.id), "in ledger.distributions the id");
  dists.sort((a, b) => a.day - b.day);
  for (let i = 1; i < dists.length; i++) {
    if (dists[i].day === dists[i - 1].day) {
      refuse(`distributions ${JSON.stringify(dists[i - 1].id)} and ${JSON.stringify(dists[i].id)} have the same pay_date`);
    }
  }
  const now = readDist(asObj(field(root, "distribution", "input"), "distribution"), "distribution");
  if (dists.length > 0 && now.day <= dists[dists.length - 1].day) {
    refuse("distribution.pay_date is not later than that of every earlier distribution");
  }
  dists.push(now);
  return { manager, people, contributions, expenses, dists };
}

// ---------------------------------------------------------------- dividing

// Schedule C 3 and 4: whole-cent shares, the cents left over to the Investors, largest weight first.
function split(total: bigint, weights: Map<string, bigint>, manager: string): Map<string, bigint> {
  let sum = 0n;
  for (const w of weights.values()) sum += w;
  const out = new Map<string, bigint>();
  let left = total;
  for (const [code, w] of weights) {
    const s = (total * w) / sum;
    out.set(code, s);
    left -= s;
  }
  const order = [...weights.keys()].filter((c) => c !== manager);
  order.sort((a, b) => {
    const [x, y] = [weights.get(a)!, weights.get(b)!];
    return x !== y ? (x > y ? -1 : 1) : a < b ? -1 : 1;
  });
  // There are always fewer cents left than Investors with a weight above 0.
  for (let i = 0; left > 0n; i++, left--) out.set(order[i], out.get(order[i])! + 1n);
  return out;
}

interface Account {
  contributed: bigint; // counted under 7.2
  capital: bigint; // Unreturned Capital
  compounded: bigint; // Preferred Return that earns (7.4(c)), whole cents, the oldest
  owing: bigint; // Preferred Return that does not earn yet, whole cents
  centDays: bigint; // balance times days since the last rounding
}

interface Paid { capital: bigint; preferred: bigint; profit: bigint; carry: bigint }

const min = (a: bigint, b: bigint): bigint => (a < b ? a : b);

function divide(book: Book) {
  const { manager, people, contributions, expenses, dists } = book;
  const last = dists[dists.length - 1];

  const accounts = new Map<string, Account>();
  for (const p of people) {
    accounts.set(p.code, { contributed: 0n, capital: 0n, compounded: 0n, owing: 0n, centDays: 0n });
  }

  // Every day on whose beginning something happens.
  const counted = contributions.filter((c) => c.day <= last.day);
  const stops = new Set<number>(dists.map((d) => d.day));
  for (const c of counted) stops.add(c.day);
  const firstDay = Math.min(...stops);
  const newYears = new Set<number>();
  for (let y = last.year; toDay(y, 1, 1) > firstDay; y--) newYears.add(toDay(y, 1, 1));
  for (const d of newYears) stops.add(d);

  const contributedOn = Map.groupBy(counted, (c) => c.day);
  const distOn = new Map(dists.map((d) => [d.day, d]));

  // Schedule C 2: 8 percent / 365 of the cent-days, rounded down, the fraction dropped.
  const round = (a: Account): void => {
    a.owing += (a.centDays * 8n) / 36500n;
    a.centDays = 0n;
  };

  const should = new Map<string, bigint>(people.map((p) => [p.code, 0n]));
  const did = new Map<string, bigint>(people.map((p) => [p.code, 0n]));
  let result: { distributable: bigint; paid: Map<string, Paid> } | null = null;

  let before = firstDay;
  let precedingDist = -Infinity;
  for (const day of [...stops].sort((a, b) => a - b)) {
    for (const a of accounts.values()) a.centDays += (a.capital + a.compounded) * BigInt(day - before);
    before = day;

    if (newYears.has(day)) {
      // The close of the December 31 that has just ended.
      for (const a of accounts.values()) {
        round(a);
        a.compounded += a.owing;
        a.owing = 0n;
      }
    }
    for (const c of contributedOn.get(day) ?? []) {
      const a = accounts.get(c.person)!;
      a.contributed += c.cents;
      a.capital += c.cents;
    }

    const dist = distOn.get(day);
    if (dist === undefined) continue;

    // 7.1
    let costs = 0n;
    for (const e of expenses) if (e.day > precedingDist && e.day <= day) costs += e.cents;
    precedingDist = day;
    const distributable = costs > dist.proceeds ? 0n : dist.proceeds - costs;

    // 7.2
    const weights = new Map(people.map((p) => [p.code, accounts.get(p.code)!.contributed]));
    if ([...weights.values()].every((w) => w === 0n)) {
      refuse(`no Contribution above 0 counts on the day of distribution ${JSON.stringify(dist.id)}`);
    }
    const shares = split(distributable, weights, manager);

    // 7.3
    const paid = new Map<string, Paid>();
    let carry = 0n;
    for (const p of people) {
      const a = accounts.get(p.code)!;
      round(a);
      let left = shares.get(p.code)!;
      const capital = min(left, a.capital);
      a.capital -= capital;
      left -= capital;
      const old = min(left, a.compounded);
      a.compounded -= old;
      left -= old;
      const young = min(left, a.owing);
      a.owing -= young;
      left -= young;
      let taken = 0n;
      if (p.code !== manager) {
        const bps = p.letter !== null && day >= p.letter.from ? p.letter.bps : 2000n;
        taken = (left * bps) / 10000n;
      }
      carry += taken;
      paid.set(p.code, { capital, preferred: old + young, profit: left - taken, carry: 0n });
    }
    paid.get(manager)!.carry = carry;

    if (dist.paid === null) {
      result = { distributable, paid };
      break;
    }
    let sum = 0n;
    for (const [code, v] of dist.paid) {
      sum += v;
      did.set(code, did.get(code)! + v);
    }
    if (sum !== distributable) {
      refuse(`what was paid in distribution ${JSON.stringify(dist.id)} adds up to ${sum}, but its Distributable Amount is ${distributable}`);
    }
    for (const [code, x] of paid) {
      should.set(code, should.get(code)! + x.capital + x.preferred + x.profit + x.carry);
    }
  }

  // 7.6
  const { distributable, paid } = result!;
  const correction = new Map<string, bigint>();
  const owed = new Map<string, bigint>();
  let taken = 0n;
  let owedInAll = 0n;
  for (const p of people) {
    const x = paid.get(p.code)!;
    const diff = should.get(p.code)! - did.get(p.code)!;
    correction.set(p.code, 0n);
    if (diff > 0n) {
      owed.set(p.code, diff);
      owedInAll += diff;
    } else if (diff < 0n) {
      const t = min(-diff, x.capital + x.preferred + x.profit + x.carry);
      correction.set(p.code, -t);
      taken += t;
    }
  }
  if (owedInAll > 0n) {
    for (const [code, v] of taken < owedInAll ? split(taken, owed, manager) : owed) correction.set(code, v);
  }

  return {
    distribution: last.id,
    distributable_cents: Number(distributable),
    lines: people.map((p) => {
      const x = paid.get(p.code)!;
      const c = correction.get(p.code)!;
      return {
        code: p.code,
        capital_cents: Number(x.capital),
        preferred_cents: Number(x.preferred),
        profit_cents: Number(x.profit),
        carry_cents: Number(x.carry),
        correction_cents: Number(c),
        total_cents: Number(x.capital + x.preferred + x.profit + x.carry + c),
      };
    }),
  };
}

// ---------------------------------------------------------------- main

try {
  const path = process.argv[2];
  if (path === undefined) refuse("no input file was named");
  let text = "";
  try {
    text = readFileSync(path, "utf8");
  } catch (e) {
    refuse(`the file cannot be read: ${(e as Error).message}`);
  }
  process.stdout.write(JSON.stringify(divide(read(text)), null, 2) + "\n");
} catch (e) {
  if (!(e instanceof Refusal)) throw e;
  process.stderr.write(e.message.replace(/\s+/g, " ") + "\n");
  process.exitCode = 2;
}
