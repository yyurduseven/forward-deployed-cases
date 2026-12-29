"""Divides the money of the fund, slowly and in plain sight.

    python3 -I second/divide.py <input.json>
    python3 -I second/divide.py --many <file with one input on each line>

Read it next to fund/agreement.md: each rule below names its paragraph. It goes through the calendar
one day after the other. Every amount is a whole number of cents, and there is no float anywhere.
"""
import json
import re
import sys
from datetime import date
from decimal import Decimal

FUND_EXPENSES = "sale", "audit", "legal", "tax", "bank"  # Article 1, "Fund Expenses"
OTHER_COSTS = "management_fee", "office", "travel"  # Article 1: these are not


class Refused(Exception):
    """The file breaks a rule of fund/contract.md. "Rule" below means the list there."""


def need(is_so, reason):
    if not is_so:
        raise Refused(reason)


def field(thing, name, kind, where):  # Rule 1
    need(isinstance(thing, dict) and name in thing, f"{where} has no {name}")
    need(isinstance(thing[name], kind), f"{name} of {where} has the wrong form")
    return thing[name]


def rows(thing, name):  # Rule 1
    return [(f"{name}[{number}]", row) for number, row in enumerate(field(thing, name, list, "the file"))]


def whole(thing, name, where, most=1_000_000_000_000):  # Rule 2
    value = field(thing, name, (int, Decimal), where)
    good = not isinstance(value, bool) and 0 <= value <= most and value == int(value)
    need(good, f"{name} of {where} is not a whole number from 0 to {most}")
    return int(value)


def day(thing, name, where):  # Rule 3
    value = field(thing, name, str, where)
    try:
        need(re.fullmatch("[0-9]{4}-[0-9]{2}-[0-9]{2}", value), f"{name} of {where} is not written YYYY-MM-DD")
        return date(int(value[:4]), int(value[5:7]), int(value[8:]))
    except ValueError:
        raise Refused(f"{name} of {where} is not in the calendar: {value}")


def known(thing, name, those, where):  # Rule 4
    value = field(thing, name, str, where)
    need(value in those, f"{name} of {where} does not exist: {value!r}")
    return value


def unique(thing, name, those, where):  # Rule 4
    value = field(thing, name, str, where)
    need(value not in those, f"{name} of {where} is there already: {value!r}")
    return value


def not_json(word):
    raise ValueError(word)  # NaN and Infinity are not JSON


def read(raw):
    try:
        data = json.loads(raw.decode("utf-8"), parse_float=Decimal, parse_constant=not_json)
    except (ValueError, ArithmeticError, RecursionError):
        raise Refused("the file is not JSON")
    fund, ledger, now = (field(data, name, dict, "the file") for name in ("fund", "ledger", "distribution"))
    field(fund, "name", str, "fund")

    letters = {}  # for each code in the register: (rate, first day) of the side letter, or None
    for where, person in rows(fund, "register"):
        code = unique(person, "code", letters, where)
        need(re.fullmatch("[A-Z]{2,8}", code), f"code of {where} is not two to eight capital letters: {code!r}")
        field(person, "name", str, where)
        whole(person, "commitment_cents", where)
        letters[code] = None
        if "side_letter" in person:
            letter = field(person, "side_letter", dict, where)
            letters[code] = whole(letter, "carry_bps", where, 2000), day(letter, "from", where)
    manager = known(fund, "manager", letters, "fund")

    dues = {}
    for where, call in rows(ledger, "calls"):
        dues[unique(call, "id", dues, where)] = day(call, "due", where)

    contributions = []  # (code, Contribution Day, cents)
    for where, payment in rows(ledger, "payments"):
        due, received = dues[known(payment, "call", dues, where)], day(payment, "received", where)
        arrived, late_charge = whole(payment, "amount_cents", where), whole(payment, "late_charge_cents", where)
        need(late_charge <= arrived, f"the late charge of {where} is greater than its transfer")
        # Article 1, "Contribution Day": the Due Date, if the money came on or before the fifth day after it.
        contribution_day = due if (received - due).days <= 5 else received
        # Article 1, "Contribution": a late charge is not a part of it.
        contributions.append((known(payment, "person", letters, where), contribution_day, arrived - late_charge))

    deductions, ids = [], set()  # (date, cents)
    for where, bill in rows(ledger, "expenses"):
        ids.add(unique(bill, "id", ids, where))
        dated, cents = day(bill, "date", where), whole(bill, "amount_cents", where)
        kind = known(bill, "kind", FUND_EXPENSES + OTHER_COSTS, where)
        paid_from = known(bill, "paid_from", ("contributions", "proceeds"), where)
        # 7.1: only Fund Expenses, and not those that were paid out of Contributions.
        if kind in FUND_EXPENSES and paid_from == "proceeds":
            deductions.append((dated, cents))

    distributions, ids = {}, set()  # for each Distribution Day: (id, proceeds, what each person did receive)
    for where, one in rows(ledger, "distributions") + [("distribution", now)]:
        ids.add(unique(one, "id", ids, where))
        day(one, "notice_date", where)  # Article 1, "Distribution Day": the notice has no effect
        pay_date, paid = day(one, "pay_date", where), {}
        need(pay_date not in distributions, f"two Distributions have the pay_date {pay_date}")  # Rule 5
        if one is now:
            need(pay_date >= max(distributions, default=pay_date), "the new Distribution is not the latest")  # Rule 5
        else:
            for code in field(one, "paid", dict, where):
                need(code in letters, f"paid of {where} names a code that does not exist: {code!r}")  # Rule 4
                paid[code] = whole(one["paid"], code, where)
        distributions[pay_date] = one["id"], whole(one, "proceeds_cents", where), paid
    return manager, letters, contributions, deductions, dict(sorted(distributions.items()))


def split(amount, weights, manager):
    """Schedule C 3 for the shares of 7.2, and Schedule C 4 for a split under 7.6(c)."""
    everything = sum(weights.values())
    parts = {code: amount * weight // everything for code, weight in weights.items()}  # rounded down
    left_over = amount - sum(parts.values())
    # The largest first, then by the alphabet. None of these cents goes to the Manager (note 2).
    investors = sorted((code for code in weights if code != manager), key=lambda code: (-weights[code], code))
    for code in investors[:left_over]:
        parts[code] += 1
    return parts


def walk(arrivals, shares):
    """7.3 and 7.4 for one Partner. Gives for each Distribution Day: (a), (b), and what is left for (c)."""
    unreturned = 0  # Article 1, "Unreturned Capital"
    compounded = 0  # Preferred Return owing since a December 31, which earns too: 7.4(c)
    recent = 0  # Preferred Return owing that was earned after that, which does not earn
    earned = 0  # earned since the last rounding, exact, counted in 36500ths of a cent
    steps = {}
    for number in range(min([*arrivals, *shares]).toordinal(), max(shares).toordinal() + 1):
        today = date.fromordinal(number)
        unreturned += arrivals.get(today, 0)
        if today in shares:
            recent, earned = recent + earned // 36500, 0  # Schedule C 2: rounded down before anything is paid
            left = shares[today]
            capital = min(left, unreturned)  # 7.3(a)
            unreturned, left = unreturned - capital, left - capital
            oldest = min(left, compounded)  # 7.3(b), and 7.4(d): the oldest first
            compounded, left = compounded - oldest, left - oldest
            newest = min(left, recent)
            recent, left = recent - newest, left - newest
            steps[today] = capital, oldest + newest, left
        # 7.4(a) and (b): the day earns 8/100/365 of the balance after all that happened on it.
        earned += (unreturned + compounded) * 8
        if (today.month, today.day) == (12, 31):
            recent, earned = recent + earned // 36500, 0  # Schedule C 2: rounded down at the close of the year
            compounded, recent = compounded + recent, 0  # 7.4(c)
    return steps


def divide(raw):
    manager, letters, contributions, deductions, distributions = read(raw)
    codes, today = sorted(letters), max(distributions)

    distributable, shares, preceding = {}, {}, None
    for that_day, (name, proceeds, paid) in distributions.items():
        # 7.1: the bills after the preceding Distribution Day, up to and including this one. Never below nil.
        bills = sum(cents for dated, cents in deductions
                    if dated <= that_day and (preceding is None or dated > preceding))
        distributable[that_day], preceding = max(proceeds - bills, 0), that_day
        # 7.2: in proportion to all Contributions whose Contribution Day is not later than this day.
        counted = {code: sum(cents for who, since, cents in contributions if who == code and since <= that_day)
                   for code in codes}
        need(sum(counted.values()) > 0, f"no Contribution counts on {that_day}")  # Rule 6
        need(that_day == today or sum(paid.values()) == distributable[that_day],
             f"what was paid in {name!r} does not add up to {distributable[that_day]}")  # Rule 7
        shares[that_day] = split(distributable[that_day], counted, manager)

    # 7.6(a): every Distribution, as if each one before it had been divided as the Article requires.
    right = {that_day: {code: [0, 0, 0, 0] for code in codes} for that_day in distributions}
    for code in codes:
        arrivals = {}
        for who, since, cents in contributions:
            if who == code:
                arrivals[since] = arrivals.get(since, 0) + cents
        steps = walk(arrivals, {that_day: shares[that_day][code] for that_day in distributions})
        for that_day, (capital, preferred, left) in steps.items():
            rate = 2000  # 7.3(c): 20 percent
            if letters[code] and that_day >= letters[code][1]:
                rate = letters[code][0]  # 7.7, and points 1 and 2 of the side letter
            if code == manager:
                rate = 0  # note 1
            carry = left * rate // 10000  # point 3 of the side letter: rounded down, for every Investor
            right[that_day][code][:3] = capital, preferred, left - carry
            right[that_day][manager][3] += carry

    # 7.6(b): what each person should have received in all earlier Distributions, less what the person did.
    difference = {code: sum(sum(right[that_day][code]) - distributions[that_day][2].get(code, 0)
                            for that_day in distributions if that_day != today) for code in codes}
    # 7.6(c): nobody's payment falls below nil, and what was taken is split among those who are owed.
    taken = {code: min(-difference[code], sum(right[today][code])) for code in codes if difference[code] < 0}
    owed = {code: difference[code] for code in codes if difference[code] > 0}
    added = split(sum(taken.values()), owed, manager) if owed else {}

    lines, names = [], ("capital_cents", "preferred_cents", "profit_cents", "carry_cents", "correction_cents")
    for code in codes:
        amounts = right[today][code] + [added.get(code, 0) - taken.get(code, 0)]
        lines.append({"code": code, **dict(zip(names, amounts)), "total_cents": sum(amounts)})
    return {"distribution": distributions[today][0], "distributable_cents": distributable[today], "lines": lines}


def main(words):
    try:
        need(len(words) == 1 or len(words) == 2 and words[0] == "--many", "call it with <input.json> or --many <file>")
        with open(words[-1], "rb") as file:
            if len(words) == 1:
                print(json.dumps(divide(file.read()), indent=2))
                return 0
            for line in file:
                try:
                    answer = divide(line)
                except Refused as reason:
                    answer = {"refused": str(reason)}
                print(json.dumps(answer, separators=(",", ":")))
        return 0
    except (Refused, OSError) as reason:
        print(f"Refused: {reason}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
