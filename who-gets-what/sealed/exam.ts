// The sealed exam of "Who gets what?".
//
//   node exam.ts <who-gets-what folder> <implementation file> [--why] [--only=<part of a name, as a regular expression>]
//
// The implementation is run as contract.md says, as a process of its own, once for each file. A .py file
// is run with python3, so that the second solution can sit the same exam. --why shows, for each check that
// fails, the sentence it follows from and the first difference.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { dayNumber, dayText, divide } from "./my-way.ts";
import type { Input, Line, Output, Paid, Person } from "./my-way.ts";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const ONLY = new RegExp(process.argv.find((a) => a.startsWith("--only="))?.slice(7) ?? "");
const WHY = process.argv.includes("--why");
const folder = resolve(args[0] ?? "");
const implementation = resolve(args[1] ?? "");
if (args.length !== 2 || !existsSync(join(folder, "fund", "ledger.json")) || !existsSync(implementation)) {
  console.error("node exam.ts <who-gets-what folder> <implementation file> [--why] [--only=...]");
  process.exit(64);
}

// ---------------------------------------------------------------- running it

const ONE_RUN_MS = 10_000;
const ALL_MS = 170_000;
const started = performance.now();
const file = join(import.meta.dirname, `last-input${process.env["EXAM_SLOT"] ?? ""}.json`);
let runs = 0;
let hung = 0;

interface Ran {
  code: number | null;
  out: string;
  err: string;
  trouble?: string;
}

function run(text: string, zone = "UTC"): Ran {
  const left = ALL_MS - (performance.now() - started);
  if (left < 500 || hung >= 4) return { code: null, out: "", err: "", trouble: hung >= 4 ? "it hung too often, not run" : "the time of the exam is over" };
  writeFileSync(file, text);
  const command = implementation.endsWith(".py") ? "python3" : process.execPath;
  const env = { PATH: process.env["PATH"] ?? "", HOME: process.env["HOME"] ?? "", TZ: zone };
  const r = spawnSync(command, [implementation, file], { cwd: folder, env, encoding: "utf8", timeout: Math.min(ONE_RUN_MS, left), killSignal: "SIGKILL", maxBuffer: 1 << 24 });
  runs++;
  const ran: Ran = { code: r.status, out: r.stdout ?? "", err: r.stderr ?? "" };
  if (r.error) {
    const late = (r.error as NodeJS.ErrnoException).code === "ETIMEDOUT";
    if (late) hung++;
    ran.trouble = late ? "it did not end in time" : r.error.message;
  }
  return ran;
}

const AMOUNTS = ["capital_cents", "preferred_cents", "profit_cents", "carry_cents", "correction_cents", "total_cents"] as const;

class Wrong extends Error {}
function wrong(why: string): never {
  throw new Wrong(why);
}

/** Runs it and reads the answer, or throws Wrong. */
function ask(input: Input, zone?: string): Output {
  const r = run(JSON.stringify(input), zone);
  if (r.trouble !== undefined) wrong(r.trouble);
  if (r.code !== 0) wrong(`exit code ${r.code}: ${r.err.trim().slice(0, 300)}`);
  let x: Output;
  try {
    x = JSON.parse(r.out) as Output;
  } catch {
    wrong("the standard output is not one JSON object");
  }
  if (typeof x !== "object" || x === null || !Array.isArray(x.lines)) wrong("the answer has no lines");
  for (const l of x.lines) for (const a of AMOUNTS) if (!Number.isInteger(l?.[a])) wrong(`${l?.code} ${a} is not a whole number: ${l?.[a]}`);
  if (x.lines.length !== input.fund.register.length) wrong(`${x.lines.length} lines for ${input.fund.register.length} persons`);
  return x;
}

function compare(got: Output, want: Output): void {
  if (got.distribution !== want.distribution) wrong(`distribution is ${got.distribution}, not ${want.distribution}`);
  if (got.distributable_cents !== want.distributable_cents) wrong(`distributable_cents is ${got.distributable_cents}, not ${want.distributable_cents}`);
  for (const w of want.lines) {
    const g = got.lines.find((l) => l.code === w.code);
    if (!g) wrong(`there is no line for ${w.code}`);
    for (const a of AMOUNTS) if (g[a] !== w[a]) wrong(`${w.code} ${a} is ${g[a]}, not ${w[a]}`);
  }
}

// ---------------------------------------------------------------- the checks

interface Check {
  name: string;
  /** The sentence that it follows from. */
  from: string;
  do: () => void;
}
const checks: Check[] = [];
function check(name: string, from: string, go: () => void): void {
  checks.push({ name, from, do: go });
}

type Pay = [person: string, call: string, received: string, cents: number, charge?: number];
type Bill = [date: string, kind: string, cents: number, from?: "contributions" | "proceeds"];
/** An earlier distribution: its pay day, its proceeds, and what went wrong with it, as cents too much or too little for each person. */
type Old = [day: string, proceeds: number, off?: Record<string, number>];

interface Spec {
  /** The register: code and side letter. MGR is always there. */
  people?: Record<string, [bps: number, from: string] | null>;
  commitments?: Record<string, number>;
  calls: Record<string, string>;
  pays: Pay[];
  bills?: Bill[];
  before?: Old[];
  now: [day: string, proceeds: number, notice?: string];
}

/** Pays an earlier distribution as the agreement says, corrections included, and then puts the mistakes in. */
function history(base: Input, olds: Old[], notice = (d: string): string => d): Input {
  const input = structuredClone(base);
  input.ledger.distributions = [];
  olds.forEach(([day, proceeds, off], i) => {
    const d = { id: `D${i + 1}`, notice_date: notice(day), pay_date: day, proceeds_cents: proceeds };
    const right = divide({ ...input, distribution: d });
    const paid: Record<string, number> = {};
    for (const l of right.lines) {
      const amount = l.total_cents + (off?.[l.code] ?? 0);
      if (amount < 0) throw new Error(`the exam pays ${l.code} less than nothing on ${day}`);
      if (amount > 0) paid[l.code] = amount;
    }
    input.ledger.distributions.push({ ...d, paid });
  });
  return input;
}

function build(s: Spec): Input {
  const codes = new Set(["MGR", ...Object.keys(s.people ?? {}), ...s.pays.map((p) => p[0])]);
  const register: Person[] = [...codes].map((code) => {
    const letter = s.people?.[code];
    const sum = s.pays.filter((p) => p[0] === code).reduce((n, p) => n + p[3], 0);
    return { code, name: `Person ${code}`, commitment_cents: s.commitments?.[code] ?? sum, ...(letter ? { side_letter: { carry_bps: letter[0], from: letter[1] } } : {}) };
  });
  const [day, proceeds, notice] = s.now;
  const base: Input = {
    fund: { name: "Exam Fund", manager: "MGR", register },
    ledger: {
      calls: Object.entries(s.calls).map(([id, due]) => ({ id, due })),
      payments: s.pays.map(([person, call, received, cents, charge]) => ({ call, person, received, amount_cents: cents, late_charge_cents: charge ?? 0 })),
      expenses: (s.bills ?? []).map(([date, kind, cents, from], i) => ({ id: `E${i + 1}`, date, kind, amount_cents: cents, paid_from: from ?? "proceeds" })),
      distributions: [],
    },
    distribution: { id: `D${(s.before?.length ?? 0) + 1}`, notice_date: notice ?? day, pay_date: day, proceeds_cents: proceeds },
  };
  return history(base, s.before ?? []);
}

/** What was worked out by hand for a case: capital, preferred, profit, carry, correction. The reference must say the same. */
type Hand = Record<string, [number, number, number, number, number]>;

function mustSay(input: Input, hand: Hand | undefined, name: string): Output {
  const want = divide(input);
  for (const [code, five] of Object.entries(hand ?? {})) {
    const l = want.lines.find((x) => x.code === code) as Line;
    const said = [l.capital_cents, l.preferred_cents, l.profit_cents, l.carry_cents, l.correction_cents];
    if (said.join() !== five.join()) throw new Error(`the exam is broken: ${name}: ${code} is ${said.join()}, by hand ${five.join()}`);
  }
  return want;
}

function cases(name: string, from: string, ...specs: [Spec, Hand?][]): void {
  const ready = specs.map(([s, hand]) => {
    const input = build(s);
    return { input, want: mustSay(input, hand, name) };
  });
  check(name, from, () => {
    for (const { input, want } of ready) compare(ask(input), want);
  });
}

// $36,500.00 earns exactly $8.00 a day. Most of the cases by hand use it.
const M = 3_650_000;
const Y23 = "2023-01-01";
const one = (now: Spec["now"], more: Partial<Spec> = {}): Spec => ({ calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M]], now, ...more });

// ---- easy

cases("a part of the capital comes back", "7.2 and 7.3(a)", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 10_000_000], ["BOB", "C1", Y23, 5_000_000]], now: ["2023-06-01", 9_000_000] },
  { ANN: [6_000_000, 0, 0, 0, 0], BOB: [3_000_000, 0, 0, 0, 0], MGR: [0, 0, 0, 0, 0] },
]);
cases("exactly the capital", "7.3(a): until its Unreturned Capital is nil", [one(["2024-01-01", M]), { ANN: [M, 0, 0, 0, 0] }]);
cases("one cent more than the capital", "7.3(b)", [one(["2024-01-01", M + 1]), { ANN: [M, 1, 0, 0, 0] }]);
cases("one year is 8 percent", "7.4", [one(["2024-01-01", M + 292_000]), { ANN: [M, 292_000, 0, 0, 0], MGR: [0, 0, 0, 0, 0] }]);
cases("then 80 and 20", "7.3(c)", [one(["2024-01-01", M + 292_000 + 1_000_000]), { ANN: [M, 292_000, 800_000, 0, 0], MGR: [0, 0, 0, 200_000, 0] }]);
cases("a very good sale", "7.3(c): the Manager has no right to catch up", [one(["2024-01-01", M + 292_000 + 100_000_000]), { ANN: [M, 292_000, 80_000_000, 0, 0], MGR: [0, 0, 0, 20_000_000, 0] }]);
{
  // The example that stands in contract.md, word for word.
  const blocks = [...readFileSync(join(folder, "fund", "contract.md"), "utf8").matchAll(/```json\n([\s\S]*?)```/g)].map((m) => JSON.parse(m[1] ?? "") as unknown);
  const input = blocks[0] as Input;
  const want = blocks[1] as Output;
  if (JSON.stringify(divide(input)) !== JSON.stringify(want)) throw new Error("the exam is broken: the example of the contract");
  check("the example of the contract", "contract.md, An example", () => compare(ask(input), want));
}
cases("two calls, half a year apart", "7.4(a): from and including the Contribution Day", [
  { calls: { C1: Y23, C2: "2023-07-01" }, pays: [["ANN", "C1", Y23, M], ["ANN", "C2", "2023-07-01", M]], now: ["2023-10-01", 8_000_000] },
  { ANN: [2 * M, 292_000, 326_400, 0, 0], MGR: [0, 0, 0, 81_600, 0] },
]);
cases("the capital comes back in two parts", "7.4(a): the balance as it stands after all that is paid out on that day", [
  one(["2023-07-20", 2_000_000], { before: [["2023-04-11", 1_825_000]] }),
  { ANN: [1_825_000, 120_000, 44_000, 0, 0], MGR: [0, 0, 0, 11_000, 0] },
]);

// ---- days

cases("a leap year has 366 days that earn", "7.4(b)", [
  { calls: { C1: "2024-01-01" }, pays: [["ANN", "C1", "2024-01-01", M]], now: ["2025-01-01", 5_000_000] },
  { ANN: [M, 292_800, 845_760, 0, 0] },
]);
cases("February 29 earns like any other day", "7.4(b)", [
  { calls: { C1: "2024-02-28" }, pays: [["ANN", "C1", "2024-02-28", M]], now: ["2024-03-01", 4_000_000] },
  { ANN: [M, 1_600, 278_720, 0, 0] },
]);
cases("the second year earns on the first", "7.4(c)", [
  { calls: { C1: "2022-01-01" }, pays: [["ANN", "C1", "2022-01-01", 10_000_000]], now: ["2024-01-01", 11_674_000] },
  { ANN: [10_000_000, 1_664_000, 8_000, 0, 0], MGR: [0, 0, 0, 2_000, 0] },
]);
cases("it is compounded at the end of December, not after twelve months", "7.4(c): at the close of each December 31 and at no other time", [
  { calls: { C1: "2022-07-01" }, pays: [["ANN", "C1", "2022-07-01", M]], now: ["2023-07-01", 5_000_000] },
  { ANN: [M, 297_839, 841_729, 0, 0] },
]);
cases("a distribution does not make it earn", "7.4(c): and at no other time", [
  one(["2023-10-01", 60_000], { before: [["2023-04-11", M + 30_000]] }),
  { ANN: [0, 50_000, 8_000, 0, 0], MGR: [0, 0, 0, 2_000, 0] },
]);
cases("after New Year it does earn, and it is still not capital", "7.4(c): Compounded Preferred Return remains Preferred Return", [
  one(["2024-10-01", 60_000], { before: [["2023-04-11", M + 30_000]] }),
  { ANN: [0, 53_002, 5_599, 0, 0], MGR: [0, 0, 0, 1_399, 0] },
]);
cases("the oldest is paid first", "7.4(d)", [
  { calls: { C1: "2022-01-01" }, pays: [["ANN", "C1", "2022-01-01", M]], before: [["2023-07-02", M + 292_000]], now: ["2023-12-01", 200_000] },
  { ANN: [0, 157_248, 34_202, 0, 0], MGR: [0, 0, 0, 8_550, 0] },
], [
  { calls: { C1: "2022-01-01" }, pays: [["ANN", "C1", "2022-01-01", M]], before: [["2023-07-02", M + 200_000]], now: ["2024-07-02", 400_000] },
]);
cases("the money is there for one evening of December", "7.4(a) and 7.4(c)", [
  { calls: { C1: "2023-12-31" }, pays: [["ANN", "C1", "2023-12-31", M]], now: ["2024-01-02", 4_000_000] },
  { ANN: [M, 1_600, 278_720, 0, 0] },
]);
cases("one distribution on December 31, the next on January 1", "7.4(a): that day belongs to the time after the Distribution; Schedule C.2", [
  one(["2024-01-01", 3_000_000], { before: [["2023-12-31", 1_000_000]] }),
  { ANN: [2_650_000, 291_780, 46_576, 0, 0], MGR: [0, 0, 0, 11_644, 0] },
]);
cases("paid on the very day on which the money came", "7.4(a): the Distribution Day itself earns nothing on the capital that is returned", [one([Y23, M + 1_000]), { ANN: [M, 0, 800, 0, 0], MGR: [0, 0, 0, 200, 0] }]);
cases("the notice goes out before New Year, the money after it", "Article 1, Distribution Day", [
  one(["2024-01-31", 4_000_000, "2023-12-20"]),
  { ANN: [M, 317_920, 25_664, 0, 0] },
]);
cases("a notice that is much older than the money", "Article 1, Distribution Day", [
  { ...one(["2023-09-08", 4_000_000, "2023-03-01"]), calls: { C1: Y23, C2: "2023-06-01" }, pays: [["ANN", "C1", Y23, M], ["BOB", "C2", "2023-06-01", 1_000_000]], bills: [["2023-08-30", "sale", 50_000]] },
]);

// ---- when money counts

cases("money that comes early", "Article 1, Contribution Day", [
  { calls: { C1: "2023-03-01" }, pays: [["ANN", "C1", "2023-01-15", M]], now: ["2023-06-09", 4_000_000] },
  { ANN: [M, 80_000, 216_000, 0, 0] },
]);
cases("money that comes on the fifth day", "Article 1, Contribution Day: on or before the fifth calendar day after that Due Date", [
  { calls: { C1: "2023-03-01" }, pays: [["ANN", "C1", "2023-03-06", M]], now: ["2023-06-09", 4_000_000] },
  { ANN: [M, 80_000, 216_000, 0, 0] },
], [
  { calls: { C1: "2023-12-29" }, pays: [["ANN", "C1", "2024-01-03", M]], now: ["2024-02-01", 4_000_000] },
]);
cases("money that comes on the sixth day", "Article 1, Contribution Day: later than that", [
  { calls: { C1: "2023-03-01" }, pays: [["ANN", "C1", "2023-03-07", M]], now: ["2023-06-09", 4_000_000] },
  { ANN: [M, 75_200, 219_840, 0, 0] },
], [
  { calls: { C1: "2024-02-26" }, pays: [["ANN", "C1", "2024-03-02", M], ["BOB", "C1", "2024-03-03", M]], now: ["2024-06-04", 10_000_000] },
  { ANN: [M, 79_200, 1_016_640, 0, 0], BOB: [M, 74_400, 1_020_480, 0, 0] },
]);
cases("one call that is paid in three parts", "7.5 and Article 1, Contribution Day: for each payment", [
  { calls: { C1: "2023-03-01" }, pays: [["ANN", "C1", "2023-02-20", M], ["ANN", "C1", "2023-03-05", M], ["ANN", "C1", "2023-04-10", M]], now: ["2023-06-09", 12_000_000] },
  { ANN: [3 * M, 208_000, 673_600, 0, 0] },
]);
cases("money that is there but not due yet", "7.2: whose Contribution Day is not later than the Distribution Day", [
  { calls: { C1: Y23, C2: "2023-06-02" }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["BOB", "C2", "2023-05-20", M]], now: ["2023-06-01", 2_000_000] },
  { ANN: [1_000_000, 0, 0, 0, 0], BOB: [1_000_000, 0, 0, 0, 0] },
]);
cases("money that comes late, on the day of the distribution", "7.2: not later than the Distribution Day", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", "2023-06-01", M]], now: ["2023-06-01", 9_000_000] },
  { ANN: [M, 120_800, 583_360, 0, 0], BOB: [M, 0, 680_000, 0, 0] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", "2023-06-02", M]], now: ["2023-06-01", 3_000_000] },
  { ANN: [3_000_000, 0, 0, 0, 0], BOB: [0, 0, 0, 0, 0] },
]);
cases("money that is still on its way, within the five days", "Article 1, Contribution Day: also for a Distribution that was made before the money arrived", [
  { calls: { C1: Y23, C2: "2023-06-01" }, pays: [["ANN", "C1", Y23, M], ["BOB", "C2", "2023-06-05", M]], now: ["2023-06-03", 3_000_000] },
  { ANN: [1_500_000, 0, 0, 0, 0], BOB: [1_500_000, 0, 0, 0, 0] },
], [
  { calls: { C1: Y23, C2: "2023-06-01" }, pays: [["ANN", "C1", Y23, M], ["BOB", "C2", "2023-06-05", M]], before: [["2023-06-03", 3_000_000, { ANN: 1_500_000, BOB: -1_500_000 }]], now: ["2023-09-09", 4_000_000] },
  { ANN: [2_000_000, 0, 0, 0, -1_500_000], BOB: [2_000_000, 0, 0, 0, 1_500_000] },
]);
cases("a late charge in the same transfer", "Article 1, Contribution: a late charge is not a Contribution", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", "2023-02-20", M + 45_000, 45_000]], now: ["2023-06-10", 8_000_000] },
  { ANN: [M, 128_000, 177_600, 0, 0], BOB: [M, 88_000, 209_600, 0, 0] },
]);
cases("promised but never paid", "7.2: neither the commitments of the Partners", [
  { calls: { C1: Y23 }, commitments: { ANN: 10_000_000, BOB: 10_000_000 }, pays: [["ANN", "C1", Y23, 10_000_000], ["BOB", "C1", Y23, 2_500_000]], now: ["2023-06-01", 5_000_000] },
  { ANN: [4_000_000, 0, 0, 0, 0], BOB: [1_000_000, 0, 0, 0, 0] },
], [
  { people: { CAT: null }, calls: { C1: Y23 }, commitments: { CAT: 90_000_000 }, pays: [["ANN", "C1", Y23, M]], now: ["2023-06-01", 5_000_000] },
  { CAT: [0, 0, 0, 0, 0] },
]);
cases("two transfers that look the same", "contract.md, ledger.payments: each line is a transfer of its own", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M]], now: ["2023-04-11", 3_000_000] },
  { ANN: [2_000_000, 0, 0, 0, 0], BOB: [1_000_000, 0, 0, 0, 0] },
]);
cases("what has come back does not change the shares", "7.2: nor any capital that has been returned", [
  { calls: { C1: Y23, C2: "2023-05-01" }, pays: [["ANN", "C1", Y23, 10_000_000], ["BOB", "C1", Y23, 10_000_000], ["ANN", "C2", "2023-05-01", 10_000_000]], before: [["2023-04-11", 10_000_000]], now: ["2023-07-20", 6_000_000] },
  { ANN: [4_000_000, 0, 0, 0, 0], BOB: [2_000_000, 0, 0, 0, 0] },
]);
cases("one is already at the profit, the other still waits for the capital", "7.3: separately from the share of every other Partner", [
  { calls: { C1: Y23, C2: "2024-05-01" }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["BOB", "C2", "2024-05-01", M]], before: [["2024-01-01", 2 * (M + 292_000)]], now: ["2024-05-31", 1_500_000] },
  { ANN: [0, 0, 400_000, 0, 0], BOB: [1_000_000, 0, 0, 0, 0], MGR: [0, 0, 0, 100_000, 0] },
]);

// ---- the Manager and the letters

cases("the Manager's own money", "Footnote 1", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["MGR", "C1", Y23, M]], now: ["2024-01-01", 2 * M + 584_000 + 200_000] },
  { ANN: [M, 292_000, 80_000, 0, 0], MGR: [M, 292_000, 100_000, 20_000, 0] },
]);
cases("the first day of a letter", "Side letter, 2: January 1, 2025 or later", [
  one(["2025-01-01", 10_000_000], { people: { ANN: [1250, "2025-01-01"] } }),
], [
  { calls: { C1: Y23 }, people: { ANN: [1000, "2023-04-11"], BOB: null }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M]], now: ["2023-04-11", 2 * (M + 80_000 + 100_000)] },
  { ANN: [M, 80_000, 90_000, 0, 0], BOB: [M, 80_000, 80_000, 0, 0], MGR: [0, 0, 0, 30_000, 0] },
]);
cases("the day before a letter", "Side letter, 2: an earlier Distribution stays at 20 percent", [
  { calls: { C1: Y23 }, people: { ANN: [1000, "2023-04-12"], BOB: null }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M]], now: ["2023-04-11", 2 * (M + 80_000 + 100_000)] },
  { ANN: [M, 80_000, 80_000, 0, 0], MGR: [0, 0, 0, 40_000, 0] },
]);
cases("two letters, one of them at nothing", "7.7", [
  { calls: { C1: Y23 }, people: { ANN: [0, "2023-01-01"], BOB: [777, "2020-02-29"], CAT: null }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["CAT", "C1", Y23, M]], now: ["2023-08-19", 3 * M + 1_234_567] },
]);

// ---- cents

cases("a fraction of the Manager's part", "Side letter, 3: rounded down to a whole cent", [
  one(["2023-04-11", M + 80_000 + 4]), { ANN: [M, 80_000, 4, 0, 0], MGR: [0, 0, 0, 0, 0] },
], [
  one(["2023-04-11", M + 80_000 + 9]), { ANN: [M, 80_000, 8, 0, 0], MGR: [0, 0, 0, 1, 0] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["CAT", "C1", Y23, M]], now: ["2023-04-11", 3 * (M + 80_000 + 9)] },
  { MGR: [0, 0, 0, 3, 0] },
]);
cases("a fraction of the preferred return", "Schedule C.2: rounded down to a whole cent", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 4_500]], now: ["2023-01-02", 10_000] }, { ANN: [4_500, 0, 4_400, 0, 0] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 9_000]], now: ["2023-01-02", 10_000] }, { ANN: [9_000, 1, 800, 0, 0], MGR: [0, 0, 0, 199, 0] },
]);
cases("three transfers, one sum", "Schedule C.2: in one sum for each Partner and not payment by payment", [
  { calls: { C1: Y23, C2: "2023-01-11" }, pays: [["ANN", "C1", Y23, 4_050], ["ANN", "C1", Y23, 4_050], ["ANN", "C2", "2023-01-11", 4_050]], now: ["2023-01-21", 20_000] },
  { ANN: [12_150, 44, 6_245, 0, 0], MGR: [0, 0, 0, 1_561, 0] },
]);
cases("the fraction of December is gone", "Schedule C.2: the fraction is dropped and is not carried forward", [
  { calls: { C1: "2022-12-31" }, pays: [["ANN", "C1", "2022-12-31", 4_500]], now: ["2023-01-02", 10_000] }, { ANN: [4_500, 0, 4_400, 0, 0] },
], [
  { calls: { C1: "2019-03-07" }, pays: [["ANN", "C1", "2019-03-07", 777_777]], now: ["2027-02-03", 5_000_000] },
]);
cases("a distribution drops the fraction too", "Schedule C.2: and on each Distribution Day before anything is paid", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 1_004_500]], before: [["2023-01-02", 1_000], ["2023-01-03", 1_000], ["2023-01-04", 1_000]], now: ["2023-01-05", 1_100_000] },
]);
cases("the last cent goes to the largest", "Schedule C.3", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["CAT", "C1", Y23, 500_000]], now: ["2023-02-01", 101] },
  { ANN: [11, 0, 0, 0, 0], BOB: [33, 0, 0, 0, 0], CAT: [57, 0, 0, 0, 0] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["CAT", "C1", Y23, 500_000], ["DEE", "C1", Y23, 200_000]], now: ["2023-02-01", 105] },
]);
cases("equal ones in the order of the alphabet", "Schedule C.3: the alphabetical order of their codes", [
  { people: { CAT: null, BOB: null, ANN: null }, calls: { C1: Y23 }, pays: [["CAT", "C1", Y23, 100_000], ["BOB", "C1", Y23, 100_000], ["ANN", "C1", Y23, 100_000]], now: ["2023-02-01", 101] },
  { ANN: [34, 0, 0, 0, 0], BOB: [34, 0, 0, 0, 0], CAT: [33, 0, 0, 0, 0] },
], [
  { people: { ZED: null, AB: null, ABBA: null, ABA: null }, calls: { C1: Y23 }, pays: [["ZED", "C1", Y23, 100_000], ["AB", "C1", Y23, 100_000], ["ABBA", "C1", Y23, 100_000], ["ABA", "C1", Y23, 100_000]], now: ["2023-02-01", 102] },
  { AB: [26, 0, 0, 0, 0], ABA: [26, 0, 0, 0, 0], ABBA: [25, 0, 0, 0, 0], ZED: [25, 0, 0, 0, 0] },
]);
cases("none of the last cents goes to the Manager", "Footnote 2", [
  { calls: { C1: Y23 }, pays: [["MGR", "C1", Y23, 700_000], ["BOB", "C1", Y23, 200_000], ["ANN", "C1", Y23, 100_000]], now: ["2023-02-01", 109] },
  { MGR: [76, 0, 0, 0, 0], BOB: [22, 0, 0, 0, 0], ANN: [11, 0, 0, 0, 0] },
]);
cases("amounts that end exactly on a cent", "Schedule C.2: worked out without rounding", ...[15_000, 2_591_500, 10_366_000, 377_500, 402_500, 9_552_500, 18_815_000, 75_077_500].map((c): [Spec] => [
  { calls: { C1: "2021-01-01" }, pays: [["ANN", "C1", "2021-01-01", c]], now: ["2022-01-01", 3 * c] },
]));
cases("shares that end exactly on a cent", "7.2 and Schedule C.3: rounded down, and only then is a cent left over", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 781_250_000], ["BOB", "C1", Y23, 1_062_500_000], ["CAT", "C1", Y23, 1_800_000_000]], now: ["2023-02-01", 2_259_125_000] },
  { ANN: [484_375_000, 0, 0, 0, 0], BOB: [658_750_000, 0, 0, 0, 0], CAT: [1_116_000_000, 0, 0, 0, 0] },
]);
cases("ten billion dollars", "contract.md, refusal 2: from 0 to 1,000,000,000,000", [
  { calls: { C1: "2021-03-03" }, pays: [["ANN", "C1", "2021-03-03", 999_999_999_999], ["BOB", "C1", "2021-03-03", 777_777_777_777], ["CAT", "C1", "2021-03-13", 333_333_333_331]], before: [["2023-02-02", 987_654_321_987]], now: ["2024-08-08", 999_999_999_998] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 1_000_000_000_000], ["BOB", "C1", Y23, 1]], now: ["2024-01-01", 1_000_000_000_000] },
]);

// ---- bills

cases("which bills are deducted", "Article 1, Fund Expenses", [
  one(["2023-04-11", 3_000_000], { bills: [["2023-02-01", "sale", 1], ["2023-02-01", "audit", 20], ["2023-02-01", "legal", 300], ["2023-02-01", "tax", 4_000], ["2023-02-01", "bank", 50_000], ["2023-02-01", "management_fee", 100_000], ["2023-02-01", "office", 200_000], ["2023-02-01", "travel", 400_000]] }),
  { ANN: [2_945_679, 0, 0, 0, 0] },
]);
cases("a bill that has been paid already", "7.1: already been paid out of Contributions", [
  one(["2023-04-11", 3_000_000], { bills: [["2023-02-01", "audit", 20_000, "contributions"], ["2023-02-01", "legal", 300_000]] }),
  { ANN: [2_700_000, 0, 0, 0, 0] },
]);
cases("the days of the bills", "7.1: dated after the preceding Distribution Day and not later than the Distribution Day", [
  one(["2023-07-20", 1_500_000], { before: [["2023-04-11", 1_000_000]], bills: [["2023-04-10", "sale", 1], ["2023-04-11", "sale", 20], ["2023-04-12", "sale", 300], ["2023-07-20", "sale", 4_000], ["2023-07-21", "sale", 50_000]] }),
  { ANN: [1_495_700, 0, 0, 0, 0] },
], [
  one(["2023-04-11", 1_000_000], { bills: [["2019-05-05", "legal", 7_000], ["2022-12-31", "bank", 30]] }),
  { ANN: [992_970, 0, 0, 0, 0] },
]);
cases("a sale that leaves nothing is a distribution all the same", "7.1: the Distribution counts as made; Schedule C.2", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 4_500]], before: [["2023-01-02", 0]], bills: [["2023-01-02", "sale", 70]], now: ["2023-01-03", 10_000] },
  { ANN: [4_500, 0, 4_400, 0, 0], MGR: [0, 0, 0, 1_100, 0] },
]);
cases("bills that are greater than the sale", "7.1: the Distributable Amount is nil", [
  one(["2023-04-11", 1_000], { bills: [["2023-04-01", "sale", 1_001]] }), { ANN: [0, 0, 0, 0, 0] },
], [
  one(["2023-07-20", 500_000], { before: [["2023-04-11", 1_000]], bills: [["2023-04-01", "sale", 90_000]] }), { ANN: [500_000, 0, 0, 0, 0] },
]);

// ---- mistakes

const two: Partial<Spec> = { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M]] };
const three: Partial<Spec> = { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["CAT", "C1", Y23, M]] };
cases("one had too much, the other too little", "7.6(b)", [
  one(["2023-07-20", 2_000_000], { ...two, before: [["2023-04-11", 2_000_000, { ANN: 12_345, BOB: -12_345 }]] }),
  { ANN: [1_000_000, 0, 0, 0, -12_345], BOB: [1_000_000, 0, 0, 0, 12_345] },
]);
cases("the Manager had too much", "7.6(b): whatever the Manager receives is one total", [
  one(["2024-06-01", 3_000_000], { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M], ["MGR", "C1", Y23, 100_000]], before: [["2024-01-01", 9_000_000, { ANN: -40_001, BOB: -30_000, MGR: 70_001 }]] }),
]);
cases("no interest on a mistake", "7.6(a): as if every earlier Distribution had been divided and paid as this Article requires", [
  one(["2025-03-04", 9_000_000], { ...two, before: [["2023-04-11", 4_000_000, { ANN: 1_500_000, BOB: -1_500_000 }]] }),
]);
cases("more to take than there is", "7.6(c): only the payment of now is taken", [
  one(["2023-07-20", 100_000], { ...two, before: [["2023-04-11", 2_000_000, { ANN: 800_000, BOB: -800_000 }]] }),
  { ANN: [50_000, 0, 0, 0, -50_000], BOB: [50_000, 0, 0, 0, 50_000] },
]);
cases("too little to put everybody right", "7.6(c): in proportion to what is owed to each; Schedule C.4", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["CAT", "C1", Y23, 500_000], ["DEE", "C1", Y23, 100_000]], before: [["2023-04-11", 500_000, { DEE: 9_000, ANN: -5_000, BOB: -3_000, CAT: -1_000 }]], now: ["2023-07-20", 1_010] },
  { DEE: [101, 0, 0, 0, -101], ANN: [101, 0, 0, 0, 57], BOB: [303, 0, 0, 0, 33], CAT: [505, 0, 0, 0, 11] },
], [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["CAT", "C1", Y23, 500_000], ["DEE", "C1", Y23, 100_000]], before: [["2023-04-11", 500_000, { DEE: 9_000, ANN: -3_000, BOB: -3_000, CAT: -3_000 }]], now: ["2023-07-20", 1_010] },
  { DEE: [101, 0, 0, 0, -101], ANN: [101, 0, 0, 0, 34], BOB: [303, 0, 0, 0, 34], CAT: [505, 0, 0, 0, 33] },
]);
cases("the Manager is owed something and gets none of the last cents", "Schedule C.4 and Footnote 2", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["MGR", "C1", Y23, 500_000], ["DEE", "C1", Y23, 100_000]], before: [["2023-04-11", 500_000, { DEE: 9_000, ANN: -3_000, BOB: -1_000, MGR: -5_000 }]], now: ["2023-07-20", 1_010] },
  { DEE: [101, 0, 0, 0, -101], ANN: [101, 0, 0, 0, 34], BOB: [303, 0, 0, 0, 11], MGR: [505, 0, 0, 0, 56] },
]);
cases("two had too much, one of them more than is there", "7.6(c)", [
  { calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, 100_000], ["BOB", "C1", Y23, 300_000], ["CAT", "C1", Y23, 500_000], ["DEE", "C1", Y23, 100_000]], before: [["2023-04-11", 500_000, { DEE: 9_000, CAT: 200, ANN: -5_500, BOB: -3_700 }]], now: ["2023-07-20", 1_010] },
]);
cases("somebody was paid who has nothing in the fund", "7.6(b) and 7.6(c): for each person", [
  { people: { ZOE: null }, calls: { C1: Y23 }, pays: [["ANN", "C1", Y23, M], ["BOB", "C1", Y23, M]], before: [["2023-04-11", 500_000, { ZOE: 7_000, ANN: -7_000 }]], now: ["2023-07-20", 400_000] },
  { ZOE: [0, 0, 0, 0, 0], ANN: [200_000, 0, 0, 0, 0], BOB: [200_000, 0, 0, 0, 0] },
]);
cases("what stays open is taken the next time", "7.6(c): the rest stays open for the next Distribution", [
  one(["2023-09-01", 3_000_000], { ...three, before: [["2023-04-11", 2_000_000, { ANN: 600_000, BOB: -400_000, CAT: -200_000 }], ["2023-07-20", 300_001]] }),
]);
cases("a mistake that has been put right already", "7.6(b): in all earlier Distributions", [
  one(["2023-09-01", 3_000_000], { ...three, before: [["2023-04-11", 2_000_000, { ANN: 6_000, BOB: -4_000, CAT: -2_000 }], ["2023-07-20", 300_000]] }),
  { ANN: [1_000_000, 0, 0, 0, 0], BOB: [1_000_000, 0, 0, 0, 0], CAT: [1_000_000, 0, 0, 0, 0] },
]);
cases("an old mistake from before a letter", "Side letter, 2: also when it is worked out again under 7.6", [
  one(["2024-06-01", 500_000], { ...two, people: { ANN: [500, "2024-02-01"] }, before: [["2024-01-01", 2 * (M + 292_000 + 100_000), { ANN: -1_000, MGR: 1_000 }]] }),
  { ANN: [0, 0, 237_500, 0, 1_000], BOB: [0, 0, 200_000, 0, 0], MGR: [0, 0, 0, 62_500, -1_000] },
]);
cases("an open mistake, and nothing to divide", "7.6(c)", [
  one(["2023-07-20", 700], { ...two, before: [["2023-04-11", 2_000_000, { ANN: 5_000, BOB: -5_000 }]], bills: [["2023-07-01", "sale", 700]] }),
  { ANN: [0, 0, 0, 0, 0], BOB: [0, 0, 0, 0, 0] },
]);

// ---- the fund itself

{
  const input = JSON.parse(readFileSync(join(folder, "fund", "ledger.json"), "utf8")) as Input;
  const want = divide(input);
  check("the third distribution of Pellwick Mill", "all of it", () => compare(ask(input), want));
}

// ---------------------------------------------------------------- random funds

function dice(seed: number): { int: (a: number, b: number) => number; chance: (p: number) => boolean; pick: <T>(xs: readonly T[]) => T; shuffle: <T>(xs: readonly T[]) => T[] } {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (a: number, b: number): number => a + Math.floor(next() * (b - a + 1));
  return {
    int,
    chance: (p) => next() < p,
    pick: (xs) => xs[int(0, xs.length - 1)] as (typeof xs)[number],
    shuffle: (xs) => {
      const out = [...xs];
      for (let i = out.length - 1; i > 0; i--) {
        const j = int(0, i);
        [out[i], out[j]] = [out[j] as (typeof out)[number], out[i] as (typeof out)[number]];
      }
      return out;
    },
  };
}
type Dice = ReturnType<typeof dice>;

interface Kind {
  late?: boolean;
  letters?: boolean;
  bills?: boolean;
  before?: [number, number];
  mistakes?: boolean;
  nasty?: boolean;
  scale?: "tiny" | "huge";
}

const CODES = ["ANN", "BOB", "CAT", "DEE", "EVA", "FAY", "GUS", "HAL", "AB", "ABE", "ZOE"];

function randomFund(r: Dice, k: Kind): Input {
  const codes = r.shuffle(CODES).slice(0, r.int(1, 7));
  const manager = "MGR";
  const everybody = r.shuffle([...codes, manager]);
  const start = (dayNumber("2018-01-01") as number) + r.int(0, 1500);
  const span = r.int(30, 2000);
  /** A day somewhere in the life of the fund, and in a nasty one often at the edge of a year. */
  const somewhere = (a: number, b: number): number => {
    if (k.nasty && r.chance(0.6)) {
      const y = Number(dayText(r.int(a, b)).slice(0, 4));
      const d = dayNumber(r.pick([`${y}-12-31`, `${y}-01-01`, `${y}-02-28`, `${y}-03-01`, `${y}-01-02`, `${y}-12-30`, `${y}-12-26`])) as number;
      if (d >= a && d <= b) return d;
    }
    return r.int(a, b);
  };
  const amount = (): number => {
    if (k.scale === "tiny") return r.int(1, 5_000);
    if (k.scale === "huge") return r.int(1_000_000_000, 400_000_000_000);
    return r.chance(0.5) ? r.int(1, 400) * 250_000 : r.int(100_000, 90_000_000);
  };

  const calls = Array.from({ length: r.int(1, 5) }, (_, i) => ({ id: `C${i + 1}`, due: i === 0 ? start : somewhere(start, start + span) }));
  const pays: Input["ledger"]["payments"] = [];
  for (const c of calls) {
    const equal = r.chance(0.3) ? amount() : undefined;
    for (const code of everybody) {
      if (code === manager && r.chance(0.5)) continue;
      if (k.late && c.id !== "C1" && r.chance(0.12)) continue;
      const parts = k.late && r.chance(0.2) ? 2 : 1;
      for (let i = 0; i < parts; i++) {
        const shift = !k.late ? 0 : r.pick([0, 0, 0, -r.int(1, 40), r.int(1, 4), 5, 6, r.int(7, 90)]);
        const charge = shift > 5 && r.chance(0.5) ? r.int(1, 3_000) : 0;
        pays.push({ call: c.id, person: code, received: dayText(c.due + shift), amount_cents: (equal ?? amount()) + charge, late_charge_cents: charge });
      }
    }
  }
  const first = Math.min(...pays.map((p) => Math.max(dayNumber(p.received) as number, calls.find((c) => c.id === p.call)?.due as number)));
  const put = pays.reduce((n, p) => n + p.amount_cents, 0);
  const olds = k.before ? r.int(...k.before) : 0;
  const days = new Set<number>();
  while (days.size < olds + 1) {
    const at = k.nasty && r.chance(0.3) ? Math.max(first, dayNumber(r.pick(pays).received) as number) : somewhere(first, first + span + 60 + days.size);
    days.add(at);
  }
  const when = [...days].sort((a, b) => a - b);
  const money = (last: boolean): number => {
    const share = last ? r.pick([0.05, 0.3, 0.8, 1, 1.1, 1.3, 2]) : r.pick([0.02, 0.1, 0.25, 0.5, 0.9, 1.2]);
    return Math.min(1_000_000_000_000, Math.max(1, Math.floor(put * share) + r.int(-3, 60)));
  };
  const bills: Input["ledger"]["expenses"] = [];
  if (k.bills) {
    for (let i = r.int(0, 7); i > 0; i--) {
      const at = r.chance(0.5) ? r.pick(when) + r.int(-1, 1) : r.int(start, (when.at(-1) as number) + 10);
      const size = r.chance(0.06) ? put : Math.floor(put / 100);
      bills.push({ id: `E${i}`, date: dayText(at), kind: r.pick(["sale", "audit", "legal", "tax", "bank", "management_fee", "office", "travel"]), amount_cents: Math.min(1_000_000_000_000, r.int(0, size)), paid_from: r.chance(0.7) ? "proceeds" : "contributions" });
    }
  }
  const base: Input = {
    fund: {
      name: "Random Fund",
      manager,
      register: everybody.map((code) => ({
        code,
        name: `Person ${code}`,
        commitment_cents: amount(),
        ...(k.letters && code !== manager && r.chance(0.35) ? { side_letter: { carry_bps: r.pick([0, 1, 500, 1000, 1250, 1500, 1999, r.int(0, 2000)]), from: dayText(r.pick(when) + r.pick([0, 0, 1, -200])) } } : {}),
      })),
    },
    ledger: { calls: calls.map((c) => ({ id: c.id, due: dayText(c.due) })), payments: r.shuffle(pays), expenses: r.shuffle(bills), distributions: [] },
    distribution: { id: `D${olds + 1}`, notice_date: dayText((when.at(-1) as number) - r.int(0, 40)), pay_date: dayText(when.at(-1) as number), proceeds_cents: money(true) },
  };
  // the earlier distributions, one after the other, each with its mistakes
  const input = structuredClone(base);
  when.slice(0, -1).forEach((day, i) => {
    const d = { id: `D${i + 1}`, notice_date: dayText(day - r.int(0, 40)), pay_date: dayText(day), proceeds_cents: money(false) };
    const paid: Record<string, number> = {};
    for (const l of divide({ ...input, distribution: d }).lines) paid[l.code] = l.total_cents;
    if (k.mistakes && r.chance(0.8)) {
      for (let n = r.int(1, 4); n > 0; n--) {
        const [a, b] = r.shuffle(everybody);
        const most = paid[a as string] as number;
        const x = r.pick([Math.min(most, 1), Math.min(most, r.int(1, 1_000)), r.int(0, most), most]);
        paid[a as string] = most - x;
        paid[b as string] = (paid[b as string] as number) + x;
      }
    }
    for (const c of everybody) if (paid[c] === 0 && r.chance(0.5)) delete paid[c];
    input.ledger.distributions.push({ ...d, paid });
  });
  input.ledger.distributions = r.shuffle(input.ledger.distributions);
  return input;
}

const seen: { input: Input; got: Output }[] = [];
/** How many funds there are in all. The checks of what must always hold want an answer for nearly every one. */
let asked = 0;

function funds(name: string, count: number, seed: number, k: Kind): void {
  const r = dice(seed);
  const all = Array.from({ length: count }, () => randomFund(r, k)).map((input) => ({ input, want: divide(input) }));
  check(`${count} random funds: ${name}`, "all of it", () => {
    asked += count;
    let good = 0;
    let firstWrong = "";
    for (const { input, want } of all) {
      try {
        const got = ask(input);
        seen.push({ input, got });
        compare(got, want);
        good++;
      } catch (e) {
        if (!(e instanceof Wrong)) throw e;
        firstWrong ||= e.message;
      }
    }
    if (good < count) wrong(`${good} of ${count} are right. The first difference: ${firstWrong}`);
  });
}

funds("everybody pays in time, and it is the first sale", 50, 11, {});
funds("late, early and in parts, with bills and letters", 60, 22, { late: true, bills: true, letters: true });
funds("several sales, all of them divided rightly", 60, 33, { late: true, bills: true, letters: true, before: [1, 4] });
funds("several sales, some of them divided wrongly", 90, 44, { late: true, bills: true, letters: true, before: [1, 4], mistakes: true });
funds("around New Year and the end of February", 60, 55, { late: true, bills: true, letters: true, before: [0, 4], mistakes: true, nasty: true });
funds("a few cents only", 30, 66, { late: true, letters: true, before: [0, 3], mistakes: true, scale: "tiny" });
funds("billions", 30, 77, { late: true, letters: true, before: [0, 3], mistakes: true, scale: "huge" });

// ---------------------------------------------------------------- what must always hold

const total = (xs: number[]): bigint => xs.reduce((n, x) => n + BigInt(x), 0n);

check("always: not a cent too many, not a cent lost", "contract.md: the totals of all persons add up to distributable_cents", () => {
  if (asked === 0) wrong("the random funds have to be run too");
  if (seen.length < 0.9 * asked) wrong(`only ${seen.length} of ${asked} answers could be read`);
  for (const { got } of seen) {
    if (total(got.lines.map((l) => l.total_cents)) !== BigInt(got.distributable_cents)) wrong("the totals do not add up to the Distributable Amount");
    if (total(got.lines.map((l) => l.correction_cents)) !== 0n) wrong("the corrections do not add up to nil");
    for (const l of got.lines) if (total([l.capital_cents, l.preferred_cents, l.profit_cents, l.carry_cents, l.correction_cents]) !== BigInt(l.total_cents)) wrong(`the line of ${l.code} does not add up`);
  }
});
check("always: nobody gets less than nothing", "7.6(c): nobody's payment falls below nil", () => {
  if (asked === 0) wrong("the random funds have to be run too");
  if (seen.length < 0.9 * asked) wrong(`only ${seen.length} of ${asked} answers could be read`);
  for (const { input, got } of seen) {
    for (const l of got.lines) {
      for (const a of AMOUNTS) if (a !== "correction_cents" && l[a] < 0) wrong(`${l.code} ${a} is ${l[a]}`);
      if (l.code !== input.fund.manager && l.carry_cents !== 0) wrong(`${l.code} has carried interest`);
    }
  }
});

/** Four sales, one after the other, each paid exactly as the implementation says. Nothing of ours is in this one. */
{
  const r = dice(88);
  const starts = Array.from({ length: 12 }, () => randomFund(r, { late: true, letters: true }));
  check("always: first the capital, then the return, then the profit", "7.3 and 7.6: over four sales that are paid as the program says", () => {
    for (const base of starts) {
      const input = structuredClone(base);
      const due = new Map(input.ledger.calls.map((c) => [c.id, dayNumber(c.due) as number]));
      const back = new Map<string, number>();
      const lastDay = dayNumber(base.distribution.pay_date) as number;
      const put = input.ledger.payments.reduce((n, p) => n + p.amount_cents, 0);
      for (let i = 0; i < 4; i++) {
        const at = lastDay + i * 97;
        const d = { id: `D${i + 1}`, notice_date: dayText(at), pay_date: dayText(at), proceeds_cents: Math.floor((put * [0.4, 0.5, 0.35, 0.6][i]!) + i) };
        const got = ask({ ...input, distribution: d });
        const paid: Record<string, number> = {};
        for (const l of got.lines) {
          paid[l.code] = l.total_cents;
          if (l.correction_cents !== 0) wrong(`${l.code} is corrected, though every earlier sale was paid as the program itself had said`);
          const counted = input.ledger.payments
            .filter((p) => p.person === l.code)
            .filter((p) => {
              const asked = due.get(p.call) as number;
              const came = dayNumber(p.received) as number;
              return (came > asked + 5 ? came : asked) <= at;
            })
            .reduce((n, p) => n + p.amount_cents - p.late_charge_cents, 0);
          const all = (back.get(l.code) ?? 0) + l.capital_cents;
          back.set(l.code, all);
          if (all > counted) wrong(`${l.code} got more capital back than it put in`);
          if ((l.preferred_cents > 0 || l.profit_cents > 0) && all < counted) wrong(`${l.code} is paid a return before all of its capital is back`);
        }
        input.ledger.distributions.push({ ...d, paid });
      }
    }
  });
}

/** Asks twice, about a file and about the same facts told differently, and wants the same answer. */
function same(name: string, from: string, count: number, seed: number, change: (input: Input, r: Dice) => Input, zones?: string[]): void {
  const r = dice(seed);
  const pairs = Array.from({ length: count }, () => {
    const input = randomFund(r, { late: true, bills: true, letters: true, before: [0, 3], mistakes: true, nasty: r.chance(0.3) });
    return { input, other: change(structuredClone(input), r) };
  });
  check(name, from, () => {
    pairs.forEach(({ input, other }, i) => {
      compare(ask(other, zones?.[i % zones.length]), ask(input));
    });
  });
}

same("always: the order of the lists changes nothing", "contract.md: in whatever order the lists in the file are written", 25, 101, (x, r) => {
  x.fund.register = r.shuffle(x.fund.register);
  x.ledger.calls = r.shuffle(x.ledger.calls);
  x.ledger.payments = r.shuffle(x.ledger.payments);
  x.ledger.expenses = r.shuffle(x.ledger.expenses);
  x.ledger.distributions = r.shuffle(x.ledger.distributions).map((d): Paid => ({ ...d, paid: Object.fromEntries(r.shuffle(Object.entries(d.paid))) }));
  return x;
});
same("always: a transfer in two halves is the same money", "Schedule C.2: in one sum for each Partner and not payment by payment", 20, 102, (x, r) => {
  x.ledger.payments = x.ledger.payments.flatMap((p) => {
    const a = r.int(0, p.amount_cents - p.late_charge_cents);
    return [{ ...p, amount_cents: a, late_charge_cents: 0 }, { ...p, amount_cents: p.amount_cents - a }];
  });
  return x;
});
same("always: notes, names, promises and notices change nothing", "contract.md: they change nothing; Article 1, Distribution Day; 7.2", 20, 103, (x, r) => {
  for (const p of x.fund.register) {
    p.name = `Somebody ${r.int(1, 99)}`;
    p.commitment_cents = r.int(0, 1_000_000);
    Object.assign(p, { note: "wants a phone call first" });
  }
  for (const d of [x.distribution, ...x.ledger.distributions]) d.notice_date = dayText((dayNumber(d.pay_date) as number) - r.int(0, 500));
  for (const p of x.ledger.payments) Object.assign(p, { note: "", amount: 7 });
  for (const e of x.ledger.expenses) Object.assign(e, { note: "sent twice?" });
  Object.assign(x, { version: 3 });
  Object.assign(x.ledger, { remarks: ["none"] });
  return x;
});
same("always: every time zone gives the same answer", "contract.md: in every time zone", 16, 104, (x) => x, ["America/New_York", "Pacific/Auckland", "Pacific/Apia", "Europe/London"]);

{
  const input = build({ people: { ZED: null, DEE: null, AB: null }, calls: { C1: Y23 }, pays: [["ZED", "C1", Y23, 5_000], ["AB", "C1", Y23, 9_000]], now: ["2023-05-05", 777] });
  const order = [...input.fund.register].map((p) => p.code).sort();
  check("the lines stand in the order of the alphabet, with those who get nothing", "contract.md, lines", () => {
    const said = ask(input).lines.map((l) => l.code);
    if (said.join() !== order.join()) wrong(`the lines are ${said.join()}, not ${order.join()}`);
  });
}

// ---------------------------------------------------------------- when it must refuse

function refuses(name: string, rule: string, ...changes: (string | ((x: Input) => void))[]): void {
  check(`refuses: ${name}`, `contract.md, When it must refuse, ${rule}`, () => {
    for (const change of changes) {
      let text: string;
      if (typeof change === "string") text = change;
      else {
        const x = build(one(["2024-03-01", 4_000_000], { ...two, people: { ANN: [1000, "2024-01-01"] }, bills: [["2024-02-01", "legal", 5_000]], before: [["2023-06-01", 1_000_000, { ANN: 5, BOB: -5 }], ["2023-08-01", 1_000_000]] }));
        change(x);
        text = JSON.stringify(x);
      }
      const r = run(text);
      if (r.trouble !== undefined) wrong(r.trouble);
      if (r.code !== 2) wrong(`the exit code is ${r.code}, not 2`);
      if (r.out !== "") wrong("it printed something to the standard output");
      if (!/^[^\n]*\S[^\n]*\n?$/.test(r.err)) wrong("the standard error does not have one line");
    }
  });
}
const cut = (o: object, key: string): void => void Reflect.deleteProperty(o, key);
const at = <T>(xs: T[], i: number): T => xs[i] as T;

refuses("a file that is not JSON", "1", "{ \"fund\": ", "");
refuses("a file with something missing", "1", (x) => cut(x.ledger, "payments"), (x) => cut(at(x.ledger.payments, 0), "late_charge_cents"), (x) => cut(x, "distribution"));
refuses("half a cent", "2", (x) => (at(x.ledger.payments, 0).amount_cents = M + 0.5), (x) => (x.distribution.proceeds_cents = 100.25));
refuses("less than nothing", "2", (x) => (at(x.ledger.payments, 1).amount_cents = -1), (x) => (at(x.ledger.expenses, 0).amount_cents = -5_000));
refuses("more than the greatest amount", "2", (x) => (x.distribution.proceeds_cents = 1_000_000_000_001), (x) => ((at(x.fund.register, 1) as Required<Person>).side_letter = { carry_bps: 2001, from: "2024-01-01" }));
refuses("a late charge that is greater than its transfer", "2", (x) => (at(x.ledger.payments, 0).late_charge_cents = M + 1));
refuses("a day that does not exist", "3", (x) => (x.distribution.pay_date = "2025-02-29"), (x) => (at(x.ledger.payments, 0).received = "2023-04-31"), (x) => (at(x.ledger.calls, 0).due = "2023-13-01"));
refuses("somebody who is not in the register", "4", (x) => (at(x.ledger.payments, 0).person = "WHO"), (x) => (x.fund.manager = "WHO"), (x) => {
  const paid = at(x.ledger.distributions, 0).paid;
  paid["WHO"] = paid["ANN"] as number;
  cut(paid, "ANN");
});
refuses("a call that does not exist, a kind that does not exist", "4", (x) => (at(x.ledger.payments, 0).call = "C9"), (x) => (at(x.ledger.expenses, 0).kind = "lunch"));
refuses("a code or an id that stands twice", "4", (x) => void x.fund.register.push({ ...at(x.fund.register, 1), name: "Another" }), (x) => void x.ledger.expenses.push({ ...at(x.ledger.expenses, 0), amount_cents: 1 }), (x) => (x.distribution.id = "D1"), (x) => (at(x.fund.register, 2).code = "Bob"));
refuses("a new distribution that is not the latest", "5", (x) => (x.distribution.pay_date = "2023-07-01"), (x) => (x.distribution.pay_date = "2023-08-01"));
refuses("two old distributions on one day", "5", (x) => (at(x.ledger.distributions, 0).pay_date = "2023-08-01"));
refuses("a distribution before there is any money", "6", (x) => {
  x.ledger.distributions = [];
  x.distribution.pay_date = "2022-12-31";
}, (x) => {
  x.ledger.distributions = [];
  x.ledger.payments = [];
});
refuses("an old distribution that is one cent short", "7", (x) => {
  const paid = at(x.ledger.distributions, 0).paid;
  paid["ANN"] = (paid["ANN"] as number) - 1;
}, (x) => {
  const paid = at(x.ledger.distributions, 1).paid;
  paid["BOB"] = (paid["BOB"] as number) + 1;
});

// ---------------------------------------------------------------- the result

let passed = 0;
const sat = checks.filter((c) => ONLY.test(c.name));
for (const c of sat) {
  try {
    c.do();
    passed++;
    console.log(`  passed   ${c.name}`);
  } catch (e) {
    if (!(e instanceof Wrong)) throw e;
    console.log(`  FAILED   ${c.name}`);
    if (WHY) console.log(`             ${c.from}\n             ${e.message}`);
  }
}
console.log(`\n${passed} of ${sat.length} checks passed. ${runs} runs in ${((performance.now() - started) / 1000).toFixed(1)} s.`);
process.exitCode = passed === sat.length ? 0 : 1;
