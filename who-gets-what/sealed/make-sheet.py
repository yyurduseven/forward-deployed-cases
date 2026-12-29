#!/usr/bin/env python3
"""Works like the fund's old spreadsheet, mistakes included, and writes fund/sheet.csv and fund/ledger.json.

python3 make-sheet.py <who-gets-what folder>          writes both files
python3 make-sheet.py <who-gets-what folder> tell     prints what each mistake alone does, in cents
"""
import csv
import json
import sys
from datetime import date

FOLDER = sys.argv[1]
TELL = len(sys.argv) > 2

NAMES = {
    "DAL": ("Dalia Renwick", 300_000),
    "FEN": ("Fennimore Oyelaran", 400_000),
    "KOR": ("Korrin Vasquez-Thiele", 150_000),
    "PMM": ("Pellwick Mill Management LLC", 100_000),
    "QUE": ("Quenby Family Trust", 1_000_000),
    "SAN": ("Ives and Perpetua Sandoval", 300_000),
    "TOL": ("Tolliver Boat Yard, Inc.", 750_000),
    "WIL": ("Wilhelmina Okafor-Dunn", 1_250_000),
}
CALLS = [
    ("C1", "2022-03-15", 40, "To buy the share in Ostlerby Kiln Works"),
    ("C2", "2023-02-01", 30, "To buy the share in Fenwether Bottling"),
    ("C3", "2024-04-10", 15, "Management fee and running costs, and more shares in Fenwether Bottling"),
    ("C4", "2026-03-02", 10, "Management fee and running costs, and a new roof for Fenwether Bottling"),
]
# (call, person): [(received, part of the called amount in percent, late charge in cents)]
ODD = {
    ("C1", "KOR"): [("2022-03-18", 100, 0)],
    ("C1", "PMM"): [("2022-03-11", 100, 0)],
    ("C2", "TOL"): [("2023-03-20", 100, 281_250)],
    ("C2", "QUE"): [("2023-01-27", 100, 0)],
    ("C3", "QUE"): [("2024-03-28", 100, 0)],
    ("C3", "FEN"): [("2024-04-09", 40, 0), ("2024-05-20", 60, 0)],
    ("C3", "DAL"): [("2024-04-10", 50, 0)],
    ("C4", "WIL"): [("2026-02-26", 100, 0)],
    ("C4", "KOR"): [("2026-03-06", 100, 0)],
    ("C4", "SAN"): [("2026-03-09", 100, 0)],
}
EXPENSES = [
    ("E01", "2022-04-20", "management_fee", 6_375_000, "contributions", "Management fee 2022"),
    ("E02", "2022-06-02", "legal", 1_480_000, "contributions", "Papers for Ostlerby Kiln Works"),
    ("E03", "2023-03-24", "management_fee", 8_500_000, "contributions", "Management fee 2023"),
    ("E04", "2023-06-30", "audit", 910_000, "contributions", "Audit of the books for 2022"),
    ("E05", "2024-04-22", "management_fee", 8_500_000, "contributions", "Management fee 2024"),
    ("E06", "2024-06-28", "audit", 945_000, "contributions", "Audit of the books for 2023"),
    ("E07", "2024-10-09", "sale", 3_825_000, "proceeds", "Broker, first sale of Ostlerby Kiln Works"),
    ("E08", "2024-10-16", "bank", 4_550, "proceeds", "Transfers to eight accounts"),
    ("E09", "2024-11-22", "legal", 121_000, "contributions", "Letter for Ms. Okafor-Dunn"),
    ("E10", "2025-06-27", "audit", 968_000, "contributions", "Audit of the books for 2024"),
    ("E11", "2025-08-14", "sale", 6_140_000, "proceeds", "Broker, second sale of Ostlerby Kiln Works"),
    ("E12", "2025-08-19", "legal", 987_525, "proceeds", "Papers for the second sale"),
    ("E13", "2025-08-26", "bank", 4_550, "proceeds", "Transfers to eight accounts"),
    ("E14", "2026-03-20", "management_fee", 8_500_000, "contributions", "Management fee 2026"),
    ("E15", "2026-06-30", "audit", 992_000, "contributions", "Audit of the books for 2025"),
    ("E16", "2026-10-05", "tax", 418_775, "proceeds", "Tax filing after the second sale"),
    ("E17", "2026-11-18", "travel", 318_460, "proceeds", "Three trips to the buyer of Fenwether Bottling"),
    ("E18", "2026-12-14", "sale", 2_790_000, "proceeds", "Broker, sale of a part of Fenwether Bottling"),
    ("E19", "2026-12-18", "legal", 736_250, "proceeds", "Papers for the sale of a part of Fenwether Bottling"),
]
D1 = {"id": "D1", "notice_date": "2024-10-02", "pay_date": "2024-10-16", "proceeds_cents": 191_248_036, "note": "First sale of Ostlerby Kiln Works"}
D2 = {"id": "D2", "notice_date": "2025-08-11", "pay_date": "2025-08-26", "proceeds_cents": 338_691_507, "note": "Second sale of Ostlerby Kiln Works"}
D3 = {"id": "D3", "notice_date": "2026-12-21", "pay_date": "2027-01-08", "proceeds_cents": 148_620_291, "note": "Sale of a part of Fenwether Bottling"}


def payments():
    out = []
    for call, due, percent, _ in CALLS:
        for code, (_, dollars) in NAMES.items():
            asked = dollars * percent
            for received, part, charge in ODD.get((call, code), [(due, 100, 0)]):
                out.append({"call": call, "person": code, "received": received,
                            "amount_cents": asked * part // 100 + charge, "late_charge_cents": charge})
    return sorted(out, key=lambda p: (p["received"], p["person"]))


def between(a, b):
    return (date.fromisoformat(b) - date.fromisoformat(a)).days


def sheet(wrong):
    """The columns of the spreadsheet in cents. `wrong` holds the mistakes that are switched on."""
    rows = {}
    for code in NAMES:
        rows[code] = {"C": NAMES[code][1] * 100}
    got = {"D": "C1", "E": "C2", "F": "C3"}
    for col, call in got.items():
        for code in NAMES:
            rows[code][col] = sum(p["amount_cents"] - (0 if "charge" in wrong else p["late_charge_cents"])
                                  for p in payments() if p["call"] == call and p["person"] == code)
    pay1, pay2 = D1["pay_date"], D2["pay_date"]
    dist1 = D1["proceeds_cents"] - 3_825_000 - 4_550
    dist2 = D2["proceeds_cents"] - 6_140_000 - 987_525 - 4_550

    def shares(col, dist):
        total = sum(r["G"] for r in rows.values())
        for r in rows.values():
            r[col] = dist * r["G"] // total
        left = dist - sum(r[col] for r in rows.values())
        for code in sorted((c for c in NAMES if c != "PMM"), key=lambda c: (-rows[c]["G"], c))[:left]:
            rows[code][col] += 1

    def money(code, call, until):
        """cents times days, from the due date or from the day that the agreement says"""
        due = next(d for c, d, _, _ in CALLS if c == call)
        s = 0
        for p in payments():
            if p["call"] == call and p["person"] == code:
                start = due if "due" in wrong or between(due, p["received"]) <= 5 else p["received"]
                s += (p["amount_cents"] - (0 if "charge" in wrong else p["late_charge_cents"])) * between(start, until)
        return s

    for r in rows.values():
        r["G"] = r["D"] + r["E"] + r["F"]
    shares("H", dist1)
    for code, r in rows.items():
        r["I"] = money(code, "C1", "2023-01-01") * 8 // 36500
        r["J"] = ((r["D"] + r["I"]) * 365 + money(code, "C2", "2024-01-01")) * 8 // 36500
        first = 0 if "chain" in wrong else r["I"]
        r["K"] = ((r["D"] + r["E"] + r["J"] + first) * 366 + money(code, "C3", "2025-01-01")
                  - r["H"] * between(pay1, "2025-01-01")) * 8
        if "chain" not in wrong:  # the agreement reckons on the day of the payment too
            upto = ((r["D"] + r["E"] + r["J"] + first) * between("2024-01-01", pay1) + money(code, "C3", pay1)) * 8 // 36500
            after = (r["G"] - r["H"] + r["J"] + first) * between(pay1, "2025-01-01") * 8 // 36500
            r["K"] = upto + after
        else:
            r["K"] //= 36500
        older = 0 if "chain" in wrong else r["I"] + r["J"]
        r["L"] = (r["G"] - r["H"] + r["K"] + older) * between("2025-01-01", pay2) * 8 // 36500
        r["M"] = r["I"] + r["J"] + r["K"] + r["L"]
    shares("N", dist2)
    for code, r in rows.items():
        r["O"] = min(r["N"], r["G"] - r["H"])
        r["P"] = min(r["N"] - r["O"], r["M"])
        r["Q"] = r["N"] - r["O"] - r["P"]
        rate = 1250 if code == "WIL" and "letter" not in wrong else 2000
        r["R"] = 0 if code == "PMM" else r["Q"] * rate // 10000
    carry = sum(r["R"] for r in rows.values())
    for code, r in rows.items():
        r["S"] = r["N"] - r["R"] + (carry if code == "PMM" else 0)
    return rows, dist1, dist2


ALL = {"charge", "due", "chain", "letter"}


def dollars(c):
    return f"{c / 100:,.2f}" if abs(c) < 10 ** 13 else str(c)


def money_text(c):
    sign = "-" if c < 0 else ""
    c = abs(c)
    return f"{sign}{c // 100}.{c % 100:02d}"


def write():
    rows, dist1, dist2 = sheet(ALL)
    cols = "CDEFGHIJKLMNOPQRS"
    with open(f"{FOLDER}/fund/sheet.csv", "w", newline="", encoding="utf-8") as f:
        w = csv.writer(f, lineterminator="\n")
        w.writerow(["Pellwick Mill Fund I: who gets what"] + [""] * 18)
        w.writerow(["", "", "", "2022-03-15", "2023-02-01", "2024-04-10", "", "2024-10-16", "2023-01-01", "2024-01-01",
                    "2025-01-01", "2025-08-26", "", "2025-08-26", "", "", "", "", ""])
        w.writerow(["", "", "", "", "", "", "", money_text(dist1), "", "", "", "", "", money_text(dist2), "", "", "", "0.2", ""])
        w.writerow(["Code", "Name", "Commitment", "Call 1", "Call 2", "Call 3", "Paid in", "First payment", "Return 2022", "Return 2023",
                    "Return 2024", "Return 2025", "Return in all", "Second payment: share", "Capital back", "Preferred", "Profit",
                    "Manager's part", "Paid out"])
        for code in NAMES:
            r = rows[code]
            w.writerow([code, NAMES[code][0]] + [money_text(r[c]) for c in cols])
        w.writerow(["", "Total"] + [money_text(sum(r[c] for r in rows.values())) for c in cols])

    paid1 = {code: r["H"] for code, r in rows.items()}
    paid2 = {code: r["S"] for code, r in rows.items()}
    doc = {
        "fund": {
            "name": "Pellwick Mill Fund I, L.P.",
            "manager": "PMM",
            "register": [{"code": c, "name": n, "commitment_cents": d * 100,
                          **({"side_letter": {"carry_bps": 1250, "from": "2025-01-01"}} if c == "WIL" else {})}
                         for c, (n, d) in NAMES.items()],
        },
        "ledger": {
            "calls": [{"id": i, "due": d, "note": n} for i, d, _, n in CALLS],
            "payments": payments(),
            "expenses": [{"id": i, "date": d, "kind": k, "amount_cents": a, "paid_from": p, "note": n} for i, d, k, a, p, n in EXPENSES],
            "distributions": [{**D1, "paid": paid1}, {**D2, "paid": paid2}],
        },
        "distribution": D3,
    }
    # one short line for each entry
    def one(x):
        return json.dumps(x, ensure_ascii=False).replace("{", "{ ").replace("}", " }")

    def many(xs, pad):
        return "[\n" + ",\n".join(pad + "  " + one(x) for x in xs) + f"\n{pad}]"

    led = doc["ledger"]
    text = "{\n"
    text += '  "fund": {\n'
    text += f'    "name": {json.dumps(doc["fund"]["name"])},\n    "manager": "PMM",\n'
    text += f'    "register": {many(doc["fund"]["register"], "    ")}\n  }},\n'
    text += '  "ledger": {\n'
    text += ",\n".join(f'    "{k}": {many(led[k], "    ")}' for k in ("calls", "payments", "expenses", "distributions"))
    text += "\n  },\n"
    text += f'  "distribution": {one(doc["distribution"])}\n}}\n'
    assert json.loads(text) == doc
    with open(f"{FOLDER}/fund/ledger.json", "w", encoding="utf-8") as f:
        f.write(text)


def tell():
    right, dist1, dist2 = sheet(set())
    def both(rows):
        return {c: (r["H"], r["S"]) for c, r in rows.items()}
    base = both(right)
    print("as it should be", base, dist1, dist2)
    for wrong in [{"charge"}, {"due"}, {"chain"}, {"letter"}, ALL]:
        now = both(sheet(wrong)[0])
        print("+".join(sorted(wrong)))
        for c in NAMES:
            a, b = now[c][0] - base[c][0], now[c][1] - base[c][1]
            print(f"   {c}  D1 {a:>10}  D2 {b:>10}  both {a + b:>10}")


tell() if TELL else write()
