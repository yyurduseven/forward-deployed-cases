#!/usr/bin/env python3
"""The second solution, written apart from the first: day by day.

Every morning the day's contributions arrive and a distribution, if there is one, is paid.
Every evening each balance earns one day of preferred return, kept as an exact fraction.
On the evening of December 31 the fraction is dropped and what is owing starts to earn.

python3 other-way.py <input.json>
"""
import json
import re
import sys
from datetime import date, timedelta
from fractions import Fraction

ONE_DAY = Fraction(8, 100) / 365
KINDS = {"sale": True, "audit": True, "legal": True, "tax": True, "bank": True,
         "management_fee": False, "office": False, "travel": False}


class No(Exception):
    pass


def need(ok, why):
    if not ok:
        raise No(why)


def day(x):
    need(isinstance(x, str) and re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", x), f"{x!r} is not a day")
    try:
        return date(int(x[:4]), int(x[5:7]), int(x[8:]))
    except ValueError:
        raise No(f"{x} is not in the calendar") from None


def number(x, top=10 ** 12):
    need(type(x) is int and 0 <= x <= top, f"{x!r} is not a whole number from 0 to {top}")
    return x


def word(x):
    need(isinstance(x, str), f"{x!r} is not a text")
    return x


def unique(xs, what):
    need(len(set(xs)) == len(xs), f"something stands twice in the {what}")
    return xs


class Pot:
    """What one person has in the fund."""

    def __init__(self):
        self.put_in = 0        # all contributions so far
        self.capital = 0       # not returned yet
        self.old = 0           # preferred return that earns
        self.new = 0           # preferred return in whole cents that does not earn yet
        self.dust = Fraction(0)  # earned since the last reckoning

    def settle(self):
        self.new += self.dust.numerator // self.dust.denominator
        self.dust = Fraction(0)

    def evening(self, today):
        if self.capital or self.old:
            self.dust += (self.capital + self.old) * ONE_DAY
        if today.month == 12 and today.day == 31:
            self.settle()
            self.old, self.new = self.old + self.new, 0

    def take_capital(self, purse):
        x = min(purse, self.capital)
        self.capital -= x
        return x

    def take_preferred(self, purse):
        paid = 0
        for name in ("old", "new"):
            x = min(purse - paid, getattr(self, name))
            setattr(self, name, getattr(self, name) - x)
            paid += x
        return paid


def hand_out(amount, claims, manager):
    """amount in proportion to claims, whole cents, the last cents one by one to the largest investors"""
    total = sum(claims.values())
    if total == 0:
        return {who: 0 for who in claims}
    got = {who: int(Fraction(amount * c, total)) for who, c in claims.items()}
    queue = sorted((-c, who) for who, c in claims.items() if who != manager and c > 0)
    while sum(got.values()) < amount:
        got[queue.pop(0)[1]] += 1
    return got


def solve(doc):
    try:
        fund, ledger, new = doc["fund"], doc["ledger"], doc["distribution"]
        word(fund["name"])
        people = unique([word(p["code"]) for p in fund["register"]], "register")
        rates = {}
        for p in fund["register"]:
            need(re.fullmatch(r"[A-Z]{2,8}", p["code"]), "a code is not two to eight capital letters")
            word(p["name"])
            number(p["commitment_cents"])
            if "side_letter" in p:
                rates[p["code"]] = (day(p["side_letter"]["from"]), number(p["side_letter"]["carry_bps"], 2000))
        manager = fund["manager"]
        need(manager in people, "the manager is not in the register")
        unique([word(c["id"]) for c in ledger["calls"]], "calls")
        due = {c["id"]: day(c["due"]) for c in ledger["calls"]}

        arrivals = {}
        for p in ledger["payments"]:
            need(p["call"] in due, "a call does not exist")
            need(p["person"] in people, "a person does not exist")
            all_of_it, charge = number(p["amount_cents"]), number(p["late_charge_cents"])
            need(charge <= all_of_it, "a late charge is greater than its transfer")
            when, asked = day(p["received"]), due[p["call"]]
            counts = when if (when - asked).days > 5 else asked
            arrivals.setdefault(counts, []).append((p["person"], all_of_it - charge))

        unique([word(e["id"]) for e in ledger["expenses"]], "expenses")
        bills = []
        for e in ledger["expenses"]:
            need(e["kind"] in KINDS, "a kind does not exist")
            need(e["paid_from"] in ("contributions", "proceeds"), "paid_from is not one of the two words")
            amount, when = number(e["amount_cents"]), day(e["date"])
            if KINDS[e["kind"]] and e["paid_from"] == "proceeds":
                bills.append((when, amount))

        unique([word(d["id"]) for d in [*ledger["distributions"], new]], "distributions")
        pays = {}
        for d in [*ledger["distributions"], new]:
            day(d["notice_date"])
            number(d["proceeds_cents"])
            when = day(d["pay_date"])
            need(when not in pays, "two distributions on one day")
            pays[when] = d
        last = day(new["pay_date"])
        need(last == max(pays), "the new distribution is not the latest")
        received = {who: 0 for who in people}
        for d in ledger["distributions"]:
            for who, cents in d["paid"].items():
                need(who in received, "somebody was paid who is not in the register")
                received[who] += number(cents)
    except (KeyError, TypeError, AttributeError) as e:
        raise No(f"a field is missing or has the wrong form: {e}") from None

    pots = {who: Pot() for who in people}
    should = {who: 0 for who in people}
    today = min([*arrivals, last])
    tiers = {}
    pool = 0
    while True:
        for who, cents in arrivals.get(today, []):
            pots[who].put_in += cents
            pots[who].capital += cents
        if today in pays:
            d = pays[today]
            costs = sum(a for when, a in bills if when <= today)
            bills = [(when, a) for when, a in bills if when > today]
            pool = max(0, d["proceeds_cents"] - costs)
            need(any(p.put_in for p in pots.values()), "nobody has contributed anything yet")
            if today != last:
                need(sum(d["paid"].values()) == pool, f"{d['id']} does not add up")
            shares = hand_out(pool, {who: p.put_in for who, p in pots.items()}, manager)
            tiers = {who: [0, 0, 0, 0] for who in people}
            for who, pot in pots.items():
                pot.settle()
                purse = shares[who]
                tiers[who][0] = pot.take_capital(purse)
                purse -= tiers[who][0]
                tiers[who][1] = pot.take_preferred(purse)
                purse -= tiers[who][1]
                rate = 2000
                if who in rates and rates[who][0] <= today:
                    rate = rates[who][1]
                if who == manager:
                    rate = 0
                fee = int(Fraction(purse * rate, 10000))
                tiers[who][2] = purse - fee
                tiers[manager][3] += fee
            if today == last:
                break
            for who in people:
                should[who] += sum(tiers[who])
        for pot in pots.values():
            pot.evening(today)
        today += timedelta(days=1)

    change = {who: 0 for who in people}
    for who in people:
        if received[who] > should[who]:
            change[who] = -min(received[who] - should[who], sum(tiers[who]))
    claims = {who: should[who] - received[who] for who in people if should[who] > received[who]}
    change.update(hand_out(-sum(change.values()), claims, manager))

    names = ("capital_cents", "preferred_cents", "profit_cents", "carry_cents")
    return {
        "distribution": new["id"],
        "distributable_cents": pool,
        "lines": [{"code": who, **dict(zip(names, tiers[who])), "correction_cents": change[who],
                   "total_cents": sum(tiers[who]) + change[who]} for who in sorted(people)],
    }


def main():
    try:
        try:
            with open(sys.argv[1], encoding="utf-8") as f:
                doc = json.load(f)
        except (OSError, ValueError):
            raise No("the file is missing or is not JSON") from None
        print(json.dumps(solve(doc)))
    except No as e:
        print(e, file=sys.stderr)
        sys.exit(2)


main()
