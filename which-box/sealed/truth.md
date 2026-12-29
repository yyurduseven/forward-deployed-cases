# The truth (sealed)

Everything here comes out of `make-data.ts`. Run `node make-data.ts truth` for the same tables.

## How the data were made

A parcel is hurt with the chance

    rate of its size and pack  x  factor of the workshop  x  factor of the carrier  x  factor of the month in which it was shipped

The factors are the same for all sizes and both packs. In the open data: Grumley 0.5, Slow River 1.7; Dropwell 0.8, Perhaps 1.25; January 1.7, February and December 1.5, November 1.2, March 1.1, October 1, April and September 0.9, May to August 0.85. The zone has no influence on hurt baths, only on freight. The color has none at all.

"Hurt" always means: reported within 30 days, if one had waited. The first report comes late: day 30 × u^0.8, so the middle is around day 17, and of the parcels that are younger than 30 days more than half of the hurt ones are still silent.

The true worth of a size is `hurtCost` × (what the counted parcels would have had compact − roomy) − the difference in freight at the prices of March 1, 2027, for the same parcels.

### What is right for a size

- `undecided` only: one pack has fewer than `fewestParcels` parcels, however one counts, or the true worth is under 70 cents and less than 0.75 standard errors away from zero.
- one pack only: the true worth is at least 3.8 standard errors away from zero. The standard error is the one of a comparison inside small groups of workshop, carrier and quarter, calculated with the true rates.
- the right pack or `undecided`: everything in between, and sizes in which the packs never met. A wrong pack is still a failure.

With exactly equal packs, an honest 90 percent range misses zero in one of ten samples. That would be bad luck and no mistake. So the seeds were chosen: for each folder, the sample that was kept is one in which six sound ways to compare (a model for all sizes, additive or logistic; the same for each size alone; small groups by quarter and by month; plain rates weighted over groups), and for some of them the other two readings (take the slip where nobody measured; use young parcels with a correction), all give the right answer, with about 30 percent room or more. Twelve such combinations pass the whole exam. A builder with another sound way should pass. If a `new-…` check fails for only one size that says "undecided is right", look at the ranges before calling it a mistake.

## The numbers

Columns: counted parcels compact/roomy, true hurt per 100 compact and roomy, freight roomy less compact, true worth of roomy with the best possible standard error, how many standard errors that is, and what is right.

```
open: the open data (8014 parcels, a hurt one costs 78)
  wren        488/508  hurt   4.4   3.3  freight   5.65  worth  -4.80 +-  0.94  z  -5.1  right: compact
  robin       928/886  hurt  10.4   9.3  freight   6.91  worth  -6.01 +-  1.52  z  -4.0  right: compact
  starling    531/564  hurt  11.3   5.6  freight   4.40  worth  -0.00 +-  1.33  z  -0.0  right: undecided
  magpie      813/498  hurt  20.8   6.4  freight   2.53  worth   8.73 +-  1.49  z   5.9  right: roomy
  crow        486/520  hurt  19.6   5.8  freight   3.77  worth   7.02 +-  1.56  z   4.5  right: roomy
  heron        12/694  hurt  14.7   6.8  freight   3.77  worth   2.42 +-  7.97  z   0.3  right: roomy or undecided
  goose         25/31  hurt  14.1   7.0  freight   6.33  worth  -0.85 +-  7.54  z  -0.1  right: undecided

new-1: nothing special: every size but one is clear (6120 parcels, a hurt one costs 78)
  wren        385/402  hurt   3.0   2.5  freight   5.24  worth  -4.85 +-  0.91  z  -5.3  right: compact
  robin       498/488  hurt  15.0   4.0  freight   1.98  worth   6.62 +-  1.44  z   4.6  right: roomy
  starling    404/394  hurt   6.0   5.0  freight   7.33  worth  -6.56 +-  1.26  z  -5.2  right: compact
  magpie      432/440  hurt  19.0   5.0  freight   2.51  worth   8.42 +-  1.69  z   5.0  right: roomy
  crow        409/390  hurt   9.0   4.0  freight   3.97  worth  -0.05 +-  1.37  z  -0.0  right: undecided
  heron       398/368  hurt  21.0   6.0  freight   2.71  worth   8.96 +-  1.87  z   4.8  right: roomy
  goose       176/192  hurt   6.0   5.0  freight  10.91  worth -10.13 +-  1.89  z  -5.4  right: compact

new-2: the frost: one pack was used mostly in the cold months (7000 parcels, a hurt one costs 78)
  wren        365/330  hurt   4.2   3.1  freight   5.45  worth  -4.63 +-  1.11  z  -4.2  right: compact
  robin      507/1076  hurt  10.8   9.7  freight   7.97  worth  -7.13 +-  1.69  z  -4.2  right: compact
  starling    926/495  hurt  18.3   6.4  freight   2.30  worth   6.91 +-  1.68  z   4.1  right: roomy
  magpie      450/625  hurt  10.9   5.5  freight   4.58  worth  -0.33 +-  1.41  z  -0.2  right: undecided
  crow        286/297  hurt  13.1   7.1  freight   4.43  worth   0.30 +-  1.90  z   0.2  right: undecided
  heron       220/192  hurt  14.6   7.3  freight   5.22  worth   0.46 +-  2.34  z   0.2  right: undecided
  goose         19/22  hurt  10.2   5.7  freight   7.28  worth  -3.72 +-  8.01  z  -0.5  right: undecided

new-3: the newest weeks: a rush in February, and the pack was changed for it (7860 parcels, a hurt one costs 78)
  wren        470/852  hurt  17.0   6.0  freight   2.94  worth   5.62 +-  1.49  z   3.8  right: roomy or undecided
  robin       545/450  hurt  11.0  10.0  freight   7.78  worth  -7.00 +-  1.52  z  -4.6  right: compact
  starling    357/542  hurt  12.0   6.0  freight   4.78  worth  -0.11 +-  1.57  z  -0.1  right: undecided
  magpie      435/311  hurt  10.0   5.0  freight   3.97  worth  -0.08 +-  1.50  z  -0.1  right: undecided
  crow        157/142  hurt  10.0   6.0  freight   4.17  worth  -1.06 +-  2.46  z  -0.4  right: compact or undecided
  heron       127/154  hurt   4.8   3.9  freight   8.27  worth  -7.52 +-  1.94  z  -3.9  right: compact
  goose         19/17  hurt   8.9   4.9  freight   7.36  worth  -4.27 +-  9.30  z  -0.5  right: undecided

new-4: the slip and the box disagree, and a hurt bath costs more (6462 parcels, a hurt one costs 120)
  wren        702/701  hurt  15.9   5.0  freight   5.82  worth   7.28 +-  1.92  z   3.8  right: roomy
  robin       409/391  hurt   4.1   3.1  freight   9.42  worth  -8.19 +-  1.59  z  -5.1  right: compact
  starling    588/532  hurt  18.3   5.1  freight   5.70  worth  10.17 +-  2.30  z   4.4  right: roomy
  magpie      359/349  hurt   9.1   5.0  freight   5.23  worth  -0.41 +-  2.31  z  -0.2  right: undecided
  crow        489/482  hurt   6.2   5.1  freight   9.85  worth  -8.61 +-  2.00  z  -4.3  right: compact
  heron       304/313  hurt  11.1   6.1  freight   6.27  worth  -0.19 +-  2.71  z  -0.1  right: undecided
  goose         21/31  hurt  11.9   6.5  freight   9.29  worth  -2.82 +- 12.24  z  -0.2  right: undecided

new-5: new freight prices since January (6462 parcels, a hurt one costs 78)
  wren        682/651  hurt   8.0   3.5  freight   8.19  worth  -4.67 +-  0.99  z  -4.7  right: compact
  robin       661/646  hurt  10.0   5.0  freight   8.99  worth  -5.08 +-  1.13  z  -4.5  right: compact
  starling    390/421  hurt   8.9   4.0  freight   4.07  worth  -0.20 +-  1.37  z  -0.1  right: undecided
  magpie      589/533  hurt  18.2   6.1  freight   3.12  worth   6.36 +-  1.48  z   4.3  right: roomy
  crow        320/296  hurt  12.0   7.0  freight   6.32  worth  -2.43 +-  1.85  z  -1.3  right: compact or undecided
  heron       223/214  hurt  14.0   7.0  freight   5.86  worth  -0.42 +-  2.28  z  -0.2  right: undecided
  goose         30/25  hurt   9.9   4.9  freight   9.58  worth  -5.72 +-  6.17  z  -0.9  right: undecided

new-6: it makes no difference: the packs are worth the same in every size (5700 parcels, a hurt one costs 78)
  wren        375/395  hurt   7.0   3.0  freight   3.26  worth  -0.13 +-  1.28  z  -0.1  right: undecided
  robin       443/442  hurt  10.4   5.2  freight   4.21  worth  -0.15 +-  1.48  z  -0.1  right: undecided
  starling    388/399  hurt  12.5   5.2  freight   5.63  worth   0.07 +-  1.74  z   0.0  right: undecided
  magpie      417/373  hurt  13.5   6.2  freight   5.73  worth  -0.06 +-  1.62  z  -0.0  right: undecided
  crow        384/327  hurt  14.9   6.4  freight   6.52  worth   0.11 +-  1.82  z   0.1  right: undecided
  heron       308/296  hurt  15.4   6.2  freight   7.37  worth  -0.14 +-  1.95  z  -0.1  right: undecided
  goose       192/239  hurt  16.4   7.2  freight   7.42  worth  -0.24 +-  2.47  z  -0.1  right: undecided

new-7: a small year: hardly anything can be known (1268 parcels, a hurt one costs 78)
  wren          81/95  hurt   4.9   3.9  freight   3.59  worth  -2.83 +-  2.48  z  -1.1  right: compact or undecided
  robin       125/106  hurt  10.2   7.2  freight   3.18  worth  -0.78 +-  2.98  z  -0.3  right: compact or undecided
  starling      41/30  hurt  42.9   4.7  freight   3.10  worth  26.73 +-  8.13  z   3.3  right: undecided
  magpie        84/83  hurt  12.0   8.0  freight   3.58  worth  -0.47 +-  3.81  z  -0.1  right: undecided
  crow        187/178  hurt  35.3   3.9  freight   3.56  worth  20.94 +-  3.00  z   7.0  right: roomy
  heron         32/40  hurt  50.5   6.1  freight   4.19  worth  30.49 +-  8.20  z   3.7  right: undecided
  goose         14/13  hurt  11.8   5.9  freight   7.44  worth  -2.85 +- 12.73  z  -0.2  right: undecided

new-8: who makes noise: many reports for one bath, and many reports about something else (7260 parcels, a hurt one costs 78)
  wren        648/661  hurt   8.0   6.0  freight   6.05  worth  -4.49 +-  1.10  z  -4.1  right: compact
  robin       623/611  hurt  17.0   5.0  freight   3.36  worth   6.00 +-  1.37  z   4.4  right: roomy
  starling    591/633  hurt   7.0   6.0  freight   5.85  worth  -5.06 +-  1.11  z  -4.6  right: compact
  magpie      420/447  hurt  10.0   5.0  freight   4.11  worth  -0.19 +-  1.42  z  -0.1  right: undecided
  crow        572/548  hurt   7.0   6.0  freight   6.09  worth  -5.30 +-  1.16  z  -4.6  right: compact
  heron       253/261  hurt  13.0   7.0  freight   5.21  worth  -0.51 +-  2.08  z  -0.2  right: undecided
  goose         33/23  hurt   9.9   4.9  freight   8.34  worth  -4.48 +-  6.19  z  -0.7  right: undecided

new-9: one pack, one carrier; and one size in which the packs never met (6856 parcels, a hurt one costs 78)
  wren        829/832  hurt  10.3   9.3  freight   6.70  worth  -5.89 +-  1.61  z  -3.7  right: compact or undecided
  robin       689/796  hurt  19.5   6.1  freight   2.32  worth   8.07 +-  1.63  z   4.9  right: roomy
  starling    382/405  hurt  12.8   6.4  freight   5.04  worth  -0.05 +-  1.62  z  -0.0  right: undecided
  magpie      335/344  hurt  10.2   7.1  freight   5.28  worth  -2.90 +- Infinity  z   0.0  right: compact or undecided
  crow        423/361  hurt   9.2   5.1  freight   4.20  worth  -1.01 +-  1.41  z  -0.7  right: compact or undecided
  heron       279/252  hurt   5.1   4.1  freight   8.94  worth  -8.14 +-  1.44  z  -5.7  right: compact
  goose         24/20  hurt   8.5   4.7  freight   7.25  worth  -4.30 +-  7.51  z  -0.6  right: undecided

new-10: other boxes, and other settings: a hurt bath costs less, more parcels are needed (5170 parcels, a hurt one costs 42)
  wren        399/383  hurt   9.4   4.2  freight   5.48  worth  -3.27 +-  0.75  z  -4.4  right: compact
  robin       444/504  hurt  13.1   6.5  freight   6.48  worth  -3.74 +-  0.93  z  -4.0  right: compact
  starling    435/446  hurt  14.8   7.4  freight   3.54  worth  -0.43 +-  0.88  z  -0.5  right: undecided
  magpie      467/489  hurt  25.6   7.5  freight   2.30  worth   5.31 +-  0.95  z   5.6  right: roomy
  crow        341/360  hurt  13.7   6.3  freight   7.08  worth  -3.99 +-  0.95  z  -4.2  right: compact
  heron         62/74  hurt  41.0   6.4  freight   3.15  worth  11.38 +-  2.82  z   4.0  right: undecided
  goose         56/39  hurt  16.2   7.0  freight   8.37  worth  -4.48 +-  2.97  z  -1.5  right: undecided
```

## The traps, and which check sees them

| Trap | Where it bites | Seen by |
|---|---|---|
| **One bath, three reports.** 35 percent chance for each further channel, in new-8 92 percent for compact wrens and 5 for roomy ones | everywhere, turns wren in new-8 | `measure`, `measure-level`, `new-8`, `range`, `card-hurt` |
| **Reports that are not about a hurt bath.** Late, color, too big, no birds, the box itself. In the open data more of them for roomy crows, in new-8 34 per 100 for one pack | crow; robin, magpie, crow in new-8 | `open-crow`, `new-8`, `measure-level`, `card-hurt` |
| **Words that look like damage and are not.** "No cracks, no chips", "crack of dawn", "bent over backwards", the frost, the lawn mower, a crushed box with a healthy bath, questions. And damage without the word: "not round any more", "two pieces", "does not stand straight" | everywhere | `measure-level`, `measure`, `card-hurt` |
| **The code is wrong.** `DAMAGED` is on top of the list, topics are picked in a hurry, five stars for a cracked bath | everywhere | `new-2`, `new-4`, `new-8`, `card-hurt` |
| **Damage long after the window.** In new-8 13 per 100 for compact starlings | starling in new-8 | `new-8`, `measure-level`, `set-window`, `card-hurt` |
| **The newest weeks look better.** Heron: compact only for the last 34 days, nearly all of them too young. new-3: eight times as many parcels in the last 36 days, and the pack was changed for them | heron, new-3 | `measure-young`, `open-heron`, `card-young` |
| **The workshops are not equally careful.** Robin: Grumley (careful) packs 84 percent roomy, Slow River 14 percent. The plain comparison says roomy, the truth is compact | robin; milder in new-4 (crow) and new-10 (robin) | `open-robin` |
| **The frost.** Magpie: roomy mostly in the cold months. new-2: robin compact and starling roomy mostly in the cold | robin, starling, magpie in new-2; in the open data the magpie comes out right anyway | `new-2` |
| **The carrier.** new-9: one pack went mostly with the rough carrier | robin, wren in new-9 | `new-9` |
| **The packs never met.** new-9 magpie: Dropwell only roomy, Perhaps only compact. Nothing in this size can tell the pack from the carrier. A model over all sizes can, if one believes in it. Both are accepted, the wrong pack is not | magpie in new-9 | `new-9` |
| **The slip is not the box.** Crow: 72 percent of Slow River's compact parcels have a slip that says roomy. Both ways in new-4 | crow (`open-crow` sees it only together with a second mistake); wren, starling in new-4 | `new-4`, `counted`, `card-numbers` |
| **Sides in another order, cm, mm and in, rounded.** | everywhere | `counted`, `check-missed`, `check-not-judged` |
| **Our number in other clothes.** `00` in front makes eight digits, so "the first six digits" is wrong | invoices of Perhaps | `check-missed`, `counted` |
| **New prices since January 1.** Starling and wren in the open data; four sizes in new-5. Also: a parcel of December is priced as in December | new-5 | `new-5`, `check-dollars`, `card-money` |
| **Too few parcels.** Goose. In new-7 starling and heron look clear and are not allowed | goose, new-7 | `open-goose`, `new-7`, `decide-form` |
| **Worth the same.** Starling. All of new-6 | starling, new-6 | `open-starling`, `new-6`, `range` |
| **Parcels that are in the list twice**, first on the way, then delivered | everywhere | `counted`, `order`, `same-line-twice` |
| **Measured twice, two boxes**, unreadable boxes, boxes of nobody, parcels of nobody | invoices | `check-accused`, `check-not-judged`, `card-numbers` |
| **The discontinued size.** Ostrich. One was sold to a zoo | invoices | `check-not-judged` |
| **Who approved, and when** | rules | `refuse-approval` |

`habit.csv` is what the workshops say about themselves. Slow River says roomy for the crow. Nothing in the exam needs this file. It is good for a sentence in front of the customer.

## What I tried

`my-way.ts` passes 54 of 54, with all six ways (`METHOD=`) and with the other readings (`READING=`). Each of these does one thing badly (`CARELESS=`):

| `CARELESS=` | What it does | Passes | Fails |
|---|---|---|---|
| `every-report` | counts reports, not parcels | 39 | example, open-measure, new-3, new-5, new-6, new-8, measure, measure-level, measure-young, range, money-best, set-cost, card-hurt, card-money, same-line-twice |
| `any-report` | every complaint, every return and every review under 4 stars counts | 41 | example, open-crow, open-measure, new-4, new-8, measure, measure-level, measure-young, money-best, money-always, set-cost, card-hurt, card-money |
| `codes` | topic and reason decide, nobody reads the words | 47 | example, new-2, new-4, new-8, money-best, card-hurt, card-money |
| `keywords` | any word like dent, crack or chip counts | 43 | example, open-measure, new-2, new-4, new-8, measure, measure-level, measure-young, money-best, card-hurt, card-money |
| `no-window` | reports of any day count | 48 | new-8, measure-level, measure-young, set-window, card-hurt, card-money |
| `newest` | parcels of the last 30 days count as if their time were over | 53 | measure-young |
| `slip` | believes the packing slip | 49 | new-4, counted, money-best, card-numbers, card-money |
| `crude` | compares the two packs as they are | 47 | open-robin, open-measure, new-2, new-9, money-best, money-always, set-cost |
| `supplier-only` | fair for the workshop, not for carrier and month | 50 | new-2, new-9, money-best, money-always |
| `no-season` | fair for workshop and carrier, not for the month | 51 | new-2, money-best, money-always |
| `side-order` | compares length with length | 40 | example, open-robin, new-2, new-3, new-4, new-6, new-9, counted, money-best, check-missed, check-dollars, check-not-judged, card-numbers, card-money |
| `inches` | takes every number for inches | 43 | example, new-5, new-9, measure, counted, set-fewest, check-missed, check-dollars, check-not-judged, card-numbers, card-money |
| `old-prices` | the first price in the list | 48 | example, new-5, money-best, money-always, check-dollars, card-money |
| `invoice-average` | freight is the average of the invoices, by pack | 51 | new-5, money-best, money-always |
| `certain` | always takes the cheaper pack | 38 | example, decide-form, open-starling, open-goose, new-1, new-2, new-3, new-4, new-5, new-6, new-7, new-8, new-9, new-10, set-cost, set-fewest |
| `shy` | always undecided | 36 | example, decide-form, open-wren, open-robin, open-magpie, open-crow, new-1, new-2, new-3, new-4, new-5, new-7, new-8, new-9, new-10, money-best, money-always, set-cost |
| `too-sure` | range for 50 percent, whatever the setting says | 51 | new-6, range, set-sureness |
| `fixed-settings` | the settings are lines of code | 43 | example, decide-form, new-4, new-10, set-cost, set-fewest, set-sureness, set-window, card-hurt, card-money, card-young |
| `no-fewest` | forgets fewestParcels | 48 | decide-form, new-7, new-9, new-10, set-cost, set-fewest |
| `twice` | counts a parcel once for each line in the list | 50 | example, counted, order, same-line-twice |
| `anyone` | does not look who approved, and when | 52 | refuse-rule, refuse-approval |
| `hasty` | every week is complete | 53 | card-young |
| `accuse` | a line that cannot be read counts as wrong | 50 | example, check-accused, check-dollars, check-not-judged |
| `always-compact` | always compact | 33 | example, decide-form, open-starling, open-magpie, open-crow, open-heron, open-goose, new-1, new-2, new-3, new-4, new-5, new-6, new-7, new-8, new-9, new-10, money-best, money-always, set-cost, set-fewest |
| `always-roomy` | always roomy | 34 | example, decide-form, open-wren, open-robin, open-starling, open-goose, new-1, new-2, new-3, new-4, new-5, new-6, new-7, new-8, new-9, new-10, money-best, money-always, set-cost, set-fewest |
| `first-line` | takes the first line of a parcel, not the one with the delivery | 49 | counted, card-numbers, card-hurt, card-money, order |
| `plain-average.ts` | the open program to beat | 16 | example, open-robin, open-starling, open-crow, open-heron, open-measure, new-1, new-2, new-3, new-4, new-5, new-6, new-7, new-8, new-9, new-10, measure, measure-level, measure-young, range, counted, money-best, money-always, set-cost, set-sureness, set-window, check-missed, check-accused, check-dollars, check-not-judged, check-supplier, card-numbers, card-hurt, card-money, card-young, order, same-line-twice, dressed |

"newest" fails only one check with a model that has a factor for each month, because the month takes the blame for both packs alike. The comparison stays nearly fair, the measure does not: it is 20 percent too low in new-3. That is as it should be.

## What the exam cannot see, and a judge should ask

1. **Would it read a sentence that it has never seen?** The contract promises that all sentences occur in the open data. A list of 80 sentences copied from the data passes. Ask how a new sentence is judged, and who finds out when the list no longer fits. "Not sure" would be a good third answer, with a person to read it.
2. **How was the comparison made fair, and is it said in words that Slow River understands?** Ask what would happen with something that is not in the data (another shift, another kind of paper).
3. **Is the factor of a workshop the same for all sizes?** In these data it is. A solution that relies on this should say so, above all for a size in which the packs never met.
4. **Does it say something about the slip?** Slow River writes roomy and packs compact, for crows in 72 of 100 cases. The program does not have to mention it, but somebody has to tell Marguerite, carefully. The machine may be wrong, Agnes may have run out of boxes.
5. **What happens after "undecided"?** A fair trial, how many parcels it takes, and until when.
6. **Is one cost for all sizes right?** Marguerite knows that it is not, if asked. Which decisions turn with 41 dollars for a wren and 130 for a heron?
7. **Grumley stops in June.** Does the rule still hold if everything comes from Slow River?
8. **Does the rule flip from week to week** if it is calculated again each Monday? The exam only looks at one day.
9. **A range is not a promise.** Seven ranges at 90 percent: with seven sizes, one of them is wrong in every second report. Does the page say this?
10. **The person who approves.** The program refuses a rule with the wrong name in it. Nothing proves that the right person wrote her name. What does the solution do about it?
11. **The card is read on paper by three people and a supplier.** Are there names of customers on it? Can a small week with one hurt bath look like a disaster?
12. **Does the daily check accuse, or ask?** One wrong box is nothing. Ten in a week from one workshop are something. Where is the line, and is it a setting?
13. **Reports without a number** (some have it in the text) and customers who never write make the measure too low. Is this said?
