# Dunkworth & Daughter

A small company that sells bird baths. A bath is an enameled iron bowl on a foot, and enamel is a kind of glass. There are seven sizes, named after the biggest bird that fits. There is no daughter. The sign painter thought it sounded better.

Two workshops make the baths and pack them, two carriers bring them. Each bath can go out in a **compact** pack, which costs less to ship, or in a **roomy** pack, of which people say that it arrives in better shape. Which pack is right has been discussed for years, one broken bath at a time.

The company, the people, the carriers and all numbers are made up.

| File | What it is |
|---|---|
| [contract.md](contract.md) | How a solution is called, what goes in and what comes out, what is refused |
| [rules.md](rules.md) | What the company has decided already |
| [types.ts](types.ts) | The shapes |
| [settings.json](settings.json) | The settings of today |
| [data/](data/) | One year of exports, taken on March 1, 2027 |
| [example/](example/) | A tiny folder with the right answers |
| [plain-average.ts](plain-average.ts) | The simple way. The program to beat |

## Try it

Node 24 or newer, nothing to install. From the folder above this one:

```sh
node world/plain-average.ts decide world/data world/settings.json
node world/plain-average.ts check world/data world/example/rule-open.json world/data/invoices/dropwell-2027-02.csv
node world/plain-average.ts scorecard world/data world/example/rule-open.json 2027-W03
node --test "world/test/*.test.ts"
```

`plain-average.ts` speaks the language of the contract. That does not make its answers right.

## The data

One parcel is one bath. Every parcel has a number of six digits, for example `DD-104233`. Everybody writes it a little differently, and some put something in front of it, but the six digits are always together and always at the end.

All files are CSV with one line of column names, unless they end in `.json`.

### `parcels.csv`

The two workshops keep this list. At the end of each month Marguerite Oduya took a copy and put it under the last one. The first copy is from March 2026.

| Column | |
|---|---|
| `parcel` | our number |
| `shipped`, `delivered` | days, `2027-01-18`. `delivered` is empty as long as it has not arrived |
| `status` | `on the way`, `delivered` or `lost`, on the day of the copy |
| `supplier`, `carrier`, `size` | typed by hand |
| `zone` | 1 near, 2 middle, 3 far |
| `color` | |
| `slip_pack` | the pack on the packing slip |

### `complaints.csv`

From the program of the service desk, where Dot Vandermeer and two students answer. `Ticket`, `Opened` (month/day/year), `Order No`, `Channel`, `Topic` (picked from a list while the customer is still talking), `Message`.

### `returns.csv`

From the return form of the web shop. `return_id`, `parcel`, `registered`, `reason` (the customer has to pick one, `DAMAGED` is on top of the list), `words` (the customer may write something).

### `reviews.csv`

Copied from the web shop by one of the students. `Posted` (`Mar 4, 2026`), `Stars` from 1 to 5, `Parcel` (if the customer was logged in), `Name`, `Review`.

### `invoices/`

What the carriers bill, one file for each carrier and month. They measure every parcel by machine.

- `dropwell-….csv`: `Item`, `Invoice Date`, `Reference` (our number), `Zone`, `Dimensions` (in inches), `Billed Lb`, `Amount`
- `perhaps-….csv`: `line`, `ref` (our number), `zone`, `side_a`, `side_b`, `side_c`, `unit` (of the three sides: `cm`, `mm` or `in`), `kg`, `amount_usd`

### The small ones

| File | |
|---|---|
| `boxes.csv` | the two boxes of each size, in inches. Marguerite measured them herself |
| `prices.csv` | the freight prices that Lionel Pratt negotiated: `carrier`, `size`, `pack`, `zone`, `dollars`, `valid_from`. A price holds until a newer one begins |
| `people.csv` | who may approve a rule: `name`, `job`, `may_approve` (`yes` or `no`), `since`, `until` (empty: still) |
| `habit.csv` | how the workshops pack today, by their own account: `supplier`, `size`, `packs_today`, `who_says_so` |
| `export.json` | the day on which all this was taken |

## The example

[example/](example/) has 33 parcels of two sizes, its own settings, a rule, and the answers:

```sh
node my-rule.ts decide world/example/data world/example/settings.json                                              # decide.json
node my-rule.ts check world/example/data world/example/rule.json world/example/data/invoices/dropwell-2027-01.csv   # check.json
node my-rule.ts scorecard world/example/data world/example/rule.json 2027-W02                                      # scorecard.json
```

`low` and `high` depend on how they are calculated, so the ones in `decide.json` are one possible answer. All other numbers there are exact, because in this folder both packs had the same work to do. In `wren` the numbers may also be given instead of `null`.

`rule-open.json` in the same place is a rule for the big folder, to try `check` and `scorecard` with. Its packs mean nothing. They were picked with a coin.
