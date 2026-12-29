// What a hurried person writes after one reading: a clean waterfall in ordinary numbers, one reading of each sentence,
// the first thing that comes to mind for whatever was read over. Not a joke and not a straw man: it knows Article 7 in outline.
import { readFileSync } from "node:fs";

const x = JSON.parse(readFileSync(process.argv[2] as string, "utf8"));
const { fund, ledger, distribution } = x;
const DAY = 86_400_000;
const at = (s: string): number => Date.parse(s) / DAY;
const today = at(distribution.pay_date);

const all = [...ledger.distributions, distribution].sort((a: any, b: any) => at(a.pay_date) - at(b.pay_date));
const start = Math.min(...ledger.payments.map((p: any) => at(p.received)));
const state = fund.register.map((p: any) => ({ p, contributed: 0, unreturned: 0, compounded: 0, accrued: 0, should: 0, did: 0, now: [0, 0, 0, 0] }));
const who = (code: string) => state.find((s: any) => s.p.code === code);
let divided = 0;
let last = -Infinity;

for (let day = start; day <= today; day++) {
  for (const p of ledger.payments) {
    if (at(p.received) !== day) continue;
    const s = who(p.person);
    s.contributed += p.amount_cents;
    s.unreturned += p.amount_cents;
  }
  const d = all.find((d: any) => at(d.pay_date) === day);
  if (d) {
    const bills = ledger.expenses.filter((e: any) => e.paid_from === "proceeds" && at(e.date) > last && at(e.date) <= day).reduce((n: number, e: any) => n + e.amount_cents, 0);
    last = day;
    divided = Math.max(0, d.proceeds_cents - bills);
    const sum = state.reduce((n: number, s: any) => n + s.contributed, 0);
    // largest remainder, the usual way to give out the last cents
    const shares = state.map((s: any) => ({ s, exact: (divided * s.contributed) / sum, cents: Math.floor((divided * s.contributed) / sum) }));
    let left = divided - shares.reduce((n: number, h: any) => n + h.cents, 0);
    for (const h of [...shares].sort((a: any, b: any) => b.exact - b.cents - (a.exact - a.cents))) if (left-- > 0) h.cents++;
    for (const s of state) s.now = [0, 0, 0, 0];
    for (const { s, cents } of shares) {
      let rest = cents;
      const capital = Math.min(rest, s.unreturned);
      rest -= capital;
      s.unreturned -= capital;
      const owing = Math.round(s.compounded + s.accrued);
      const preferred = Math.min(rest, owing);
      rest -= preferred;
      const fresh = Math.min(preferred, s.accrued);
      s.accrued -= fresh;
      s.compounded -= preferred - fresh;
      const rate = s.p.code === fund.manager ? 0 : s.p.side_letter ? s.p.side_letter.carry_bps / 10_000 : 0.2;
      const carry = Math.round(rest * rate);
      s.now[0] += capital;
      s.now[1] += preferred;
      s.now[2] += rest - carry;
      who(fund.manager).now[3] += carry;
    }
    if (day !== today) for (const s of state) {
      s.should += s.now[0] + s.now[1] + s.now[2] + s.now[3];
      s.did += d.paid[s.p.code] ?? 0;
    }
  }
  for (const s of state) s.accrued += ((s.unreturned + s.compounded) * 0.08) / 365;
  if (new Date(day * DAY).toISOString().slice(5, 10) === "12-31") for (const s of state) {
    s.compounded += s.accrued;
    s.accrued = 0;
  }
}

const lines = state.map((s: any) => {
  const [capital_cents, preferred_cents, profit_cents, carry_cents] = s.now;
  const correction_cents = Math.round(s.should - s.did);
  return { code: s.p.code, capital_cents, preferred_cents, profit_cents, carry_cents, correction_cents, total_cents: capital_cents + preferred_cents + profit_cents + carry_cents + correction_cents };
});
lines.sort((a: any, b: any) => (a.code < b.code ? -1 : 1));
console.log(JSON.stringify({ distribution: distribution.id, distributable_cents: divided, lines }));
