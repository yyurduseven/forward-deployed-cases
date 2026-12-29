# Design

## From the exports to one line for each parcel

Everything begins with one table that we make ourselves: one line for each parcel, with what is really known about it.

| Column | Comes from | If it is not known |
|---|---|---|
| size, workshop, carrier, distance | the parcel list, however it was typed | without a size it is counted nowhere. Without a workshop it counts, as if it were from a third one |
| shipped, delivered | the parcel list, all copies put together: delivered beats on the way, something beats nothing | not delivered: not counted |
| **the box** | the machine of the carrier, all invoices together, three sides in any order, in three units, at most an inch off | "unknown". Never from the slip |
| the slip | the parcel list | only for the questions |
| **hurt** | every complaint, return and review that names it, read sentence by sentence, from the day of delivery to the 30th day after | no report: not hurt |
| ripe | delivered at least 30 days before the export | not used for the comparison |

The number of a parcel is the last six digits that somebody wrote, wherever that is, also in the message itself.

## The sentences

A list of all sentences that customers have written, in `words.ts`, each with a verdict that a person can check in ten minutes: *hurt when the box was opened*, or *not*. The greeting, the capitals and "that is what my husband says" are taken off before. A sentence that is not on the list is judged by a few words in it, and the page counts how many of these there were, so that somebody reads them.

## The comparison

For each size alone. A parcel is hurt with a chance that depends on:

- the box, the workshop, the carrier, the distance, the month,
- from some month on everything can be worse or better, for all or in one workshop alone,
- the box **in this workshop**, and the box **with this carrier**, because it may help one more than the other.

Each of these begins at "makes no difference", with a width that says how far away it may reasonably be. The parcels pull it away from there. What comes out is not one best number but a cloud: every combination that fits the parcels, each with its weight. (In the words of the trade: a logistic regression with weak priors, and a normal approximation of the posterior.)

From the cloud we go back to the question. Take all delivered parcels of this size. For each combination in the cloud, pack them all compact, then all roomy, and see what it costs: hurt baths at $78, freight from the price list of today. The middle 90 percent of these answers is the range.

If one box was only used in months in which the other one was not, the month and the box cannot be told apart, and the cloud is long and thin in exactly that direction. The range has to get wide. (We had written "by itself, nobody has to think of it". Step 8 showed that somebody has to: the program must know that a winter begins and stays.)

There is no chance in the program. The points of the cloud are laid out in a fixed pattern, so the same parcels give the same cent, in any order.

## Where it can break

| | What we do |
|---|---|
| a file is not what it says it is | one line, exit code 2, no answer |
| one bad line in a good file | left out, or used as far as it goes |
| a box that fits neither or both | unknown |
| two invoices that disagree about a parcel | unknown, and not on the list of questions |
| fewer than fifty ripe parcels in one box | undecided, whatever the range says |
| no workshop has used both boxes in the same month | no number at all |
| a habit that changed this winter | the page says so, with the day |

## Files

| File | |
|---|---|
| `csv.ts` | lines, columns, days, and what is refused |
| `words.ts` | the sentences and their verdicts |
| `parcels.ts` | the table above |
| `compare.ts` | the cloud |
| `rule.ts` | decide, check, scorecard |
| `box.ts` | the command line |
| `pages.ts` | what the page, the questions and the card need to know |
| `says.ts` | every sentence that people read |
| `page.ts` | the same three as commands |

Only `box.ts` and `page.ts` touch files. The page in the browser has the finished numbers, and takes its sentences from `says.ts`.
