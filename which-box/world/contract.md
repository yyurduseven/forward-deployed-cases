# How the program is called, and what goes in and out

The solution is one program file, for example `my-rule.ts`. It is started with `node`, does one thing, prints one JSON object and ends. The exact shapes are in [types.ts](types.ts). What the company wants is in [rules.md](rules.md). The columns of the files are in [README.md](README.md).

| Command | Prints |
|---|---|
| `node my-rule.ts decide <data folder> <settings.json>` | a pack for each size, and the numbers behind it |
| `node my-rule.ts check <data folder> <rule.json> <invoice file>` | which parcels of one invoice were not packed the way the rule says |
| `node my-rule.ts scorecard <data folder> <rule.json> <week>` | the numbers of one week |

- Exit code 0, and nothing on stdout but the JSON. Spaces and line breaks in it do not matter, nor does the order of fields and lists.
- Dollars and "per 100" are plain numbers. Two decimals are enough.
- A size is written as in `boxes.csv`, a parcel like `DD-104233`, a day like `2027-03-01`.
- The program writes no files, uses no network, and does not look at the clock of the computer. "Today" is `takenOn` in `export.json`. The export was made on the evening of that day.
- Same data, same answer. The order of the lines in a file changes nothing, and neither does a line that is there twice (only `lines` in `check` counts it again).
- 10 seconds are enough for each command, on an ordinary laptop, with ten thousand parcels.

**Other folders.** The program will be tried on data folders that it has not seen. They come from the same programs and people, with the same files, columns, sizes and ways of writing. Every kind of sentence that customers write there is also in the open data. Everything else can be different: how many baths get hurt and why, who packs what and when, the boxes, the prices, the settings.

## decide

`settings.json` has the four settings of [types.ts](types.ts). The company uses [settings.json](settings.json) today.

```json
{
  "takenOn": "2027-03-01",
  "sizes": {
    "wren": {
      "pack": "undecided",
      "parcels": { "compact": 212, "roomy": 188 },
      "hurtPer100": { "compact": 9.4, "roomy": 6.1 },
      "roomyWorth": { "value": -0.83, "low": -4.12, "high": 2.46 },
      "why": "zero is between low and high"
    }
  }
}
```

There is one entry for each size in `boxes.csv`. (These numbers are only an example of the form.)

- **`hurtPer100`**: of 100 parcels like the ones we sent in this size, how many arrive hurt if all of them go in this pack. The parcels are the same for both packs. Only the pack is different.
- **`roomyWorth.value`**: `hurtCost` × (compact − roomy hurt parcels per parcel) − (roomy − compact freight per parcel). The freight is the average for the same parcels, at the prices of the day of the export. In dollars per parcel. Above zero, roomy is the better one.
- **`low` and `high`**: the range for the true worth, given that the parcels in the data are only a sample. With `sureness` 0.9, the true worth lies inside in nine of ten cases, outside in one, and it is about as often below as above. Each size is judged alone.
- **`pack`**: `roomy` if `low` is above 0, `compact` if `high` is below 0, otherwise `undecided`. Always `undecided` if one of the packs has fewer than `fewestParcels` parcels.
- **`parcels`**: how many parcels of each pack the numbers rest on. A parcel is counted once, under the pack in which it went out, and only if it was delivered. Count every parcel that could be used, also if your way of comparing gives it no weight.
- A number that cannot be said is `null`, for example if there are hardly any parcels, or if the two packs cannot be compared at all. Then the size is `undecided`.

Some parcels do not tell you all you would like to know. You may leave them out, or find a fair way to use them. The exam gives room for both.

## check

The invoice is a file of one of the two carriers, as in `invoices/`. It can be one of these or lie anywhere else. `check` looks only at the lines of this file, at the parcel list, the boxes and the prices.

A parcel is wrong if it went out in the other box than the one in the rule. `dollars` is freight only: the price of the box it went in, less the price of the box in the rule, for its carrier and zone, from `prices.csv`, on the day it was shipped. `cost` is the sum of those above zero. `saved` is the sum of those below zero, without the minus.

Every line of the invoice either belongs to a parcel that was judged, or is in `notJudged`, with the first of these reasons that is true:

| `why` | |
|---|---|
| `unknown-parcel` | the number is not in our parcel list, or there is no number of six digits |
| `unknown-size` | the size of the parcel is not in `boxes.csv` |
| `before-rule` | shipped before the rule began |
| `no-rule` | the rule says `undecided` for this size |
| `no-box` | three sides above zero cannot be read from the line |
| `other-box` | the sides fit neither of the two boxes of this size |
| `two-boxes` | the lines of this parcel that can be read do not show the same box. All of these lines are listed |

`line` is the number that the carrier gave to the line (`Item` or `line`), as text. `parcel` is `null` if there is no number of six digits. A parcel that is on several lines with the same box is judged once.

## scorecard

`<week>` looks like `2027-W03`: the weeks of ISO 8601, Monday to Sunday. The card is about the parcels that were **delivered** in this week, of all sizes in `boxes.csv`, each parcel once.

| Field | |
|---|---|
| `parcels` | all of them |
| `compact`, `roomy`, `unknown` | by the pack in which they went out, as shown by the invoices. If no line shows one of our two boxes, or two lines show different ones, it is `unknown` |
| `judged` | those with a known pack, for which the rule names a pack, and which were shipped on or after the day the rule began |
| `asTheRule` | those of the judged parcels that went out in the pack of the rule |
| `hurt` | the hurt parcels, as far as was known on the day of the export |
| `complete` | `true` if Sunday plus `windowDays` is not later than the day of the export, otherwise `false`: more reports can still come in |
| `hurtPer100` | hurt parcels per 100 parcels of the week, with nothing corrected, or `null` in a week without parcels |
| `hurtDollars` | `hurt` × `hurtCost` |
| `freightDollars` | the sum of `dollars`, as in `check`, over the judged parcels that went out in the other pack. It can be below zero |
| `sizes` | the first seven numbers for each size, also if they are 0 |

A week without parcels has a card with zeros. `hurtCost` and `windowDays` come from the settings in the rule.

## The rule

```json
{
  "from": "2027-01-11",
  "approvedBy": "Marguerite Oduya",
  "approvedOn": "2027-01-08",
  "settings": { "hurtCost": 78, "windowDays": 30, "sureness": 0.9, "fewestParcels": 50 },
  "packs": { "wren": "compact", "robin": "undecided" }
}
```

`packs` names every size in `boxes.csv`, and no other one.

## What is refused

Exit code 2, **nothing** on stdout, and one line on stderr that says why:

- no command, an unknown one, or too few or too many words after it
- a folder or a file that is not there, a file without the columns that the README lists for it, JSON that cannot be read
- **settings**, alone or inside a rule: one is missing, one is unknown, one is not a number, one is outside the limits in [types.ts](types.ts)
- a **rule** in which a day is missing or does not exist, that begins before it was approved, that was approved by somebody who was not allowed to on that day, that misses a size, names an unknown one, or says something other than `compact`, `roomy` or `undecided`
- an **invoice** that has the form of neither carrier
- a **week** that is written differently, that does not exist (2027 has 52), or whose Sunday is after the day of the export

A name counts as it is written in `people.csv`.

## What has to be tolerated

One bad line never stops the program. It is left out, or used as far as it goes.

- Lines that are there twice, empty lines, lines with an empty field, an unknown size, a parcel that nobody knows
- A byte order mark at the start of a file, `\n` or `\r\n` at the end of a line
- Fields in quotes, with commas, quotes (`""`) and line breaks in them
- Spaces around a field, columns in another order, columns that nobody has heard of
- An invoice without any lines after the first
