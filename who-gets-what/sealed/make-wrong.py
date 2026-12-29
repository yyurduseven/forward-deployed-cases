#!/usr/bin/env python3
"""Makes one implementation for each single misreading, out of the reference. python3 make-wrong.py"""
import os
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = open(f"{HERE}/my-way.ts").read()
RATE = "a.young += (centDays * 8n) / 36500n;"
MONEY = 'const money = { day: received <= dueDay + 5 ? dueDay : received, cents: BigInt(p.amount_cents) - BigInt(p.late_charge_cents) };'
SPLIT = "for (const [code, w] of weights) out.set(code, whole === 0n ? 0n : (amount * w) / whole);"
ORDER = ".sort(([c1, w1], [c2, w2]) => (w1 > w2 ? -1 : w1 < w2 ? 1 : c1 < c2 ? -1 : 1));"
WAYS = {
    "notice-date": [("day: dayNumber(d.pay_date) as number }))", "day: dayNumber(d.notice_date) as number }))")],
    "no-grace": [("received <= dueDay + 5", "received <= dueDay")],
    "grace-4": [("received <= dueDay + 5", "received <= dueDay + 4")],
    "grace-6": [("received <= dueDay + 5", "received <= dueDay + 6")],
    "late-from-due": [("received <= dueDay + 5 ? dueDay : received", "dueDay")],
    "early-from-receipt": [("received <= dueDay + 5 ? dueDay", "received <= dueDay + 5 && received >= dueDay ? dueDay")],
    "late-charge-is-capital": [(" - BigInt(p.late_charge_cents) }", " }")],
    "leap-year-366": [(RATE, "a.young += (centDays * 8n) / (leap(Number(dayText(a.upTo).slice(0, 4))) ? 36600n : 36500n);")],
    "simple": [("a.compounded += a.young;\n      a.young = 0n;", "")],
    "distribution-compounds": [("reckon(a, today);", "reckon(a, today);\n      a.compounded += a.young;\n      a.young = 0n;")],
    "nearest-cent": [(RATE, "a.young += (centDays * 8n + 18250n) / 36500n;")],
    "fraction-carried": [(RATE, "const z = a as Account & { rem?: bigint };\n    const n = centDays * 8n + (z.rem ?? 0n);\n    a.young += n / 36500n;\n    z.rem = n % 36500n;")],
    "fraction-carried-over-distributions": [(RATE, "const z = a as Account & { rem?: bigint };\n    const n = centDays * 8n + (z.rem ?? 0n);\n    a.young += n / 36500n;\n    z.rem = end === newYear ? 0n : n % 36500n;")],
    "rounded-transfer-by-transfer": [
        ("let centDays = balance * BigInt(end - a.upTo);", "let parts = (balance * BigInt(end - a.upTo) * 8n) / 36500n;"),
        ("centDays += m.cents * BigInt(end - m.day);", "parts += (m.cents * BigInt(end - m.day) * 8n) / 36500n;"),
        (RATE, "a.young += parts;")],
    "shares-by-commitment": [("[code, contributed(a, today)]", "[code, contributed(a, today) && BigInt(fund.register.find((p) => p.code === code)?.commitment_cents ?? 0)]")],
    "shares-by-unreturned": [("[code, contributed(a, today)]", "[code, contributed(a, today) - a.returned + 1n]")],
    "money-of-today-does-not-count": [("[code, contributed(a, today)]", "[code, contributed(a, today - 1)]")],
    "largest-remainder": [(ORDER, ".sort(([c1, w1], [c2, w2]) => Number(((amount * w2) % whole) - ((amount * w1) % whole)) || (w1 > w2 ? -1 : w1 < w2 ? 1 : c1 < c2 ? -1 : 1));")],
    "ties-by-register": [(ORDER, ".sort(([, w1], [, w2]) => (w1 > w2 ? -1 : w1 < w2 ? 1 : 0));")],
    "manager-takes-last-cents": [(".filter(([code, w]) => code !== manager && w > 0n)", ".filter(([, w]) => w > 0n)")],
    "all-last-cents-to-the-largest": [("(out.get(code) ?? 0n) + 1n);\n    left--;", "(out.get(code) ?? 0n) + left);\n    left = 0n;")],
    "carry-on-the-manager": [("if (p.code === fund.manager) rate = 0n;", "")],
    "catch-up": [("const carry = (left * rate) / 10000n;", "const carry = least(left * (rate > 0n ? 1n : 0n), ((left + s.preferred) * rate) / 10000n);")],
    "letter-from-the-start": [("if (p.side_letter && today >= (dayNumber(p.side_letter.from) as number))", "if (p.side_letter)")],
    "letter-one-day-late": [("today >= (dayNumber(p.side_letter.from)", "today > (dayNumber(p.side_letter.from)")],
    "letter-ignored": [("if (p.side_letter && today >=", "if (false && p.side_letter && today >=")],
    "carry-to-the-nearest-cent": [("const carry = (left * rate) / 10000n;", "const carry = (left * rate + 5000n) / 10000n;")],
    "carry-rounded-up": [("const carry = (left * rate) / 10000n;", "const carry = (left * rate + 9999n) / 10000n;")],
    "newest-first": [("const old = least(s.preferred, a.compounded);", "const old = s.preferred > a.young ? s.preferred - a.young : 0n;")],
    "every-kind-of-bill": [("FUND_EXPENSES.has(e.kind) && ", "")],
    "bills-deducted-twice": [(' && e.paid_from === "proceeds"', "")],
    "bills-of-the-last-day-again": [("on > before && on <= today", "on >= before && on <= today")],
    "bills-since-the-beginning": [("on > before && on <= today", "on <= today")],
    "bills-of-today-later": [("on > before && on <= today", "on >= before && on < today")],
    "no-corrections": [("if (gap > 0n) owed.set(code, gap);", ""), ("if (gap < 0n) {", "if (gap < 0n && gap > 0n) {")],
    "takes-more-than-there-is": [("least(-gap, whole(now.shares.get(code) as Share))", "-gap")],
    "correction-in-alphabetical-turn": [("for (const [code, amount] of split(taken, owed, fund.manager)) correction.set(code, amount);",
                                         "for (const [code, gap] of [...owed].sort()) {\n    const give = least(gap, taken);\n    correction.set(code, give);\n    taken -= give;\n  }")],
    "return-before-capital": [("s.capital = least(left, contributed(a, today) - a.returned);\n      a.returned += s.capital;\n      left -= s.capital;\n", ""),
                              ("left -= s.preferred;\n", "left -= s.preferred;\n      s.capital = least(left, contributed(a, today) - a.returned);\n      a.returned += s.capital;\n      left -= s.capital;\n")],
    "ordinary-numbers-in-shares": [(SPLIT, "for (const [code, w] of weights) out.set(code, whole === 0n ? 0n : BigInt(Math.floor((Number(amount) * Number(w)) / Number(whole))));")],
    "ordinary-numbers-in-return": [(RATE, "a.young += BigInt(Math.floor((Number(centDays) / 365 / 100) * 0.08 * 100));")],
    "local-midnight": [("let n = daysBefore(y) + d - 1;\n  for (let i = 1; i < mo; i++) n += monthLength(y, i);\n  return n;", "return Math.floor(new Date(y, mo - 1, d).getTime() / 86400000) + 719162;")],
    "same-transfers-once": [("for (const p of ledger.payments) {", "for (const p of [...new Map(ledger.payments.map((q) => [JSON.stringify(q), q])).values()]) {")],
    "one-day-too-many": [("reckon(a, today);", "reckon(a, today + 1);")],
}
os.makedirs(f"{HERE}/wrong", exist_ok=True)
for name, changes in WAYS.items():
    text = SRC
    for old, new in changes:
        assert text.count(old) == 1, (name, old, text.count(old))
        text = text.replace(old, new)
    open(f"{HERE}/wrong/{name}.ts", "w").write(text)
print(len(WAYS))
