# How to call it

Anything that divides money for this fund is called in the same way, whatever it is made of and whoever made it.

```sh
node <implementation.ts> <input.json>
```

It reads the one file, prints one JSON object to the standard output, and ends with exit code 0. It asks nothing, writes no file and uses no network. The same file gives the same answer on every day, in every time zone, and in whatever order the lists in the file are written.

[types.ts](types.ts) has the exact shapes. [agreement.md](agreement.md) says how money is divided. This page says only what the fields mean.

## What goes in

| Field | Meaning |
|---|---|
| `fund.name` | The name of the fund. |
| `fund.manager` | The code of the Manager. |
| `fund.register` | Every person, the Manager included, with `code`, `name`, `commitment_cents`, and `side_letter` if there is one: `carry_bps` is the rate in hundredths of a percent (1250 is 12.5 percent), `from` is the first Distribution Day for which it holds. |
| `ledger.calls` | Every Call, with its `id` and its Due Date `due`. |
| `ledger.payments` | Every transfer from a person to the Fund: the `call` that it answers, the `person`, the day on which it was `received` (it may be later than the `pay_date` of a Distribution), `amount_cents` (everything that arrived) and `late_charge_cents` (the part of that amount that was a late charge, 0 if there was none). Each line is a transfer of its own. |
| `ledger.expenses` | Every bill: `id`, `date`, `kind`, `amount_cents`, and `paid_from`: `contributions` if it was paid out of money that had been called, `proceeds` if it was sent to be paid out of the money of a sale. |
| `ledger.distributions` | The Distributions that have been paid already: `id`, `notice_date`, `pay_date`, `proceeds_cents` (what the sale brought in, before anything is deducted) and `paid`, what each person did receive, in all. Somebody who is not listed there received nothing. |
| `distribution` | The Distribution to be divided now, with the same fields, but without `paid`. |

All money is in whole cents. All days are written `YYYY-MM-DD`. Codes are two to eight capital letters, A to Z.

The file may have more fields than these, such as notes. They change nothing.

## What comes out

| Field | Meaning |
|---|---|
| `distribution` | The `id` of the Distribution that was divided. |
| `distributable_cents` | The Distributable Amount of 7.1. |
| `lines` | One line for each person in the register, also for those who are paid nothing, in alphabetical order of the codes. |

Each line has the `code` and six amounts:

| Amount | Meaning |
|---|---|
| `capital_cents` | Paid under 7.3(a). |
| `preferred_cents` | Paid under 7.3(b). |
| `profit_cents` | The person's own part of 7.3(c). |
| `carry_cents` | Carried interest. It is 0 for everybody but the Manager. |
| `correction_cents` | Added (above 0) or taken (below 0) under 7.6. |
| `total_cents` | The sum of the five amounts above: what the person is paid. |

The first four amounts are those of 7.6(a), before any correction. The totals of all persons add up to `distributable_cents`.

## When it must refuse

A wrong division is worse than none. If the file breaks one of these rules, the program prints nothing to the standard output, writes one line to the standard error that says what is wrong, and ends with exit code 2.

1. The file is JSON and has all the fields above.
2. Every amount is a whole number from 0 to 1,000,000,000,000. A late charge is not greater than its transfer. A `carry_bps` is a whole number from 0 to 2000.
3. Every day exists in the calendar.
4. Every code is two to eight capital letters. Every code and every `call` that is mentioned exists. No code and no `id` stands twice in its own list, and the new Distribution does not have the `id` of an old one. Every `kind` and `paid_from` is one of the words in [types.ts](types.ts).
5. No two Distributions have the same `pay_date`, and that of the new one is later than all others.
6. On every Distribution Day, at least one Contribution above 0 counts under 7.2.
7. What was paid in an earlier Distribution adds up to the Distributable Amount of that day.

## An example

`input.json`:

```json
{
  "fund": {
    "name": "Two Friends Fund",
    "manager": "MGR",
    "register": [
      { "code": "ANN", "name": "Ann", "commitment_cents": 10000000 },
      { "code": "BOB", "name": "Bob", "commitment_cents": 5000000 },
      { "code": "MGR", "name": "The Manager", "commitment_cents": 0 }
    ]
  },
  "ledger": {
    "calls": [{ "id": "C1", "due": "2023-01-01" }],
    "payments": [
      { "call": "C1", "person": "ANN", "received": "2023-01-01", "amount_cents": 10000000, "late_charge_cents": 0 },
      { "call": "C1", "person": "BOB", "received": "2023-01-01", "amount_cents": 5000000, "late_charge_cents": 0 }
    ],
    "expenses": [
      { "id": "E1", "date": "2023-12-20", "kind": "sale", "amount_cents": 300000, "paid_from": "proceeds" }
    ],
    "distributions": []
  },
  "distribution": { "id": "D1", "notice_date": "2024-01-01", "pay_date": "2024-01-01", "proceeds_cents": 18300000 }
}
```

The sale brought in $183,000.00 and cost $3,000.00, so $180,000.00 is divided. Ann paid in two thirds of the money and Bob one third. Their shares are $120,000.00 and $60,000.00. Each gets the capital back first. The money was there for one year of 365 days, so the preferred return is $8,000.00 for Ann and $4,000.00 for Bob. That leaves $12,000.00 of Ann's share and $6,000.00 of Bob's, and the Manager takes a fifth of each.

```json
{
  "distribution": "D1",
  "distributable_cents": 18000000,
  "lines": [
    { "code": "ANN", "capital_cents": 10000000, "preferred_cents": 800000, "profit_cents": 960000, "carry_cents": 0, "correction_cents": 0, "total_cents": 11760000 },
    { "code": "BOB", "capital_cents": 5000000, "preferred_cents": 400000, "profit_cents": 480000, "carry_cents": 0, "correction_cents": 0, "total_cents": 5880000 },
    { "code": "MGR", "capital_cents": 0, "preferred_cents": 0, "profit_cents": 0, "carry_cents": 360000, "correction_cents": 0, "total_cents": 360000 }
  ]
}
```
