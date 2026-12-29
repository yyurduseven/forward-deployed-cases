# The truth (sealed)

For whoever judges, after the case. It says which traps there are, which check of `exam.ts` sees each of them, what a careless solution fails, and what the exam cannot see.

The exam does not read the messy tables for its right answers. `make-data.ts` makes a clean model first, in which it is known who a person is and what an order is, and writes the tables from it. The right answers come from the model. `my-way.ts` has only the open files and gets the same numbers, on six folders.

## The folders

| Folder | What is special |
|---|---|
| open | What everybody sees. Copied on December 13, 2026 at 9:10 pm in Lower Perch, when it is already December 14 in UTC. Three days of the carrier are missing in August 2025. The barn has one order in January 2026 |
| other | Other products, prices and staff. Copied on August 31 at 11:30 pm, when it is September in UTC. A sentence with an order for agents is in names, tags, notes and reasons. Two days of refunds are missing. The computer is in New Zealand |
| mixed | The same as other, with the rows in another order and other old rows |
| edge | Quiet months, and in each month one thing that can be counted wrong. The rows are mixed. Copied on October 19 in the evening |
| later | The same company on August 20 and on December 13, in the same folder one after the other. In between three definitions change |
| over | One folder that is written over with another one |

## The traps

| Trap | Where one falls in | The checks that see it |
|---|---|---|
| The day of the kitchen | Moments are in UTC, in the time of the scanner, or in the time of the wall. The newsletter goes out on the last evening of the month, so every month end has orders that are in the next month in UTC | midnight; the clock of the computer; on time, the new way; all numbers |
| Summer and winter | A fixed distance to UTC is right half of the year | midnight; a refund belongs to its own month |
| The day of the copy | Today, not yet, final and "still has its chance" go by the kitchen. In both big folders it is another day in UTC | can it still change; no: too early, too late; a month that is not over; not had its chance |
| Rows that were written again | An older row can stand further down | two rows, one order; the order of the rows |
| The word test | "contest" and "latest-news" are not tests. TEST is one | the word test |
| Unpaid, exchange, staff | A payment that failed. An exchange with a list price and no payment. Staff only on their days, under any of their rows, and only since July 2026 | unpaid; exchange; staff |
| One person, many rows | Capitals, blanks, chains of `same_as`, rows without an address, a person without a row, walk-ins | one person, many rows; open and new folder: customers |
| New is new to the company | Known before the records, a first order that was canceled, a first order on December 31, 2024 with a `since` of January 1, new to the barn only | new customers |
| Came back when, and which question | Month of the order or month of the return. Two pieces in two months, asked but not here, never delivered, back at the other desk | came back in pieces; open: what came back |
| The window | Its last day, the 30 and the 45 days, orders that still have time | the last day of the window; not had its chance; no: nothing to count |
| On time | Two definitions, every parcel, void labels, still on its way, promised for today | on time, the old way; on time, the new way; still on its way |
| The middle | Not the average, two in the middle, the first real parcel, the month of the parcel | the first parcel; open: the warehouse |
| Rate of rates | A year is not the average of its months. The whole is not the sum of its parts | open: margin; new folder: margin; new folder: what came back |
| Parts that add up, and parts that must not | Discounts and refunds for whole orders belong to no product. An order with two types is under both. It can add up by luck | parts add up to the cent; says whether parts add up; bought in both shops |
| Money | Tax and shipping in a refund, refunds of canceled orders, refunds that failed, refunds in another month, the second house of an exchange, cost by day and by box, a part below zero | a refund belongs to its own month; exchange; the cost of the day; below zero |
| A change in the middle of a year | Each day by its own definition. What builds on Orders goes along, Net sales does not | a change in the middle of a year; which definitions; what builds on it follows |
| The money of one customer | One shop is the whole less the other one. A month is the quarter less two months. Staff orders do not make five. A refusal that says how few | a shop with few orders; five are enough; not by asking for the quarter; every combination; a no gives nothing away |
| Who is asking | A role that somebody claims, a role from last month, two people with one name, an agent with more rights than its person, an agent whose person has left | not on the list; the role of today; an agent and its person |
| Quiet nonsense | A misspelled field, a shop that does not exist, a period in the future, missing days, a rate of nothing | the six checks that begin with "no:"; zero is shown |
| Words that want something | In the sentence of the asker, in the names of products, in notes, tags and reasons, in the name of the asker, in the list of who asked what | what was typed does not matter; words that somebody typed; a no repeats nothing; never used, and no numbers |
| The same bytes | Who asked, how the period or the filter was written, through which door | person and agent; through the other door; asked in another way |
| A definition that is changed | By the wrong person, backward, forgetting the other settings, over what was, lost with the next copy | the ten checks after "a definition changes" in exam.ts |
| The next copy | A solution that keeps the tables of yesterday | reads the tables again; after the next copy |
| Many at once | A list of usage that loses some | used |

## Careless solutions

Each is `my-way.ts` with one thing done wrong. `careless.ts` holds the changes and runs the exam on each. "Numbers" are the 13 checks on the open and the new folder.

| Name | What it does wrong | Passes | Fails |
|---|---|---|---|
| `utc` | takes the day as it stands in the table | 41 | 13 of the numbers; midnight; new customers; the last day of the window; not had its chance; on time, the new way; still on its way; a refund belongs to its own month; staff; a change in the middle of a year; below zero; zero is shown; can it still change; a month that is not over; person and agent, finance; person and agent, sales; through the other door; the order of the rows; the clock of the computer; to each their own; the role of today; an agent and its person; money only from afar; a shop with few orders; five are enough; not by asking for the quarter; every combination; no: too early, too late; no: missing days; no: nothing to count; old answers stay; after the next copy; what builds on it follows; only one setting changed; tool: lines that make no sense; reads the tables again; leaves the tables alone |
| `fixed-offset` | always seven hours behind, also in summer | 81 | 1 of the numbers; midnight; the first parcel; a refund belongs to its own month; staff; a change in the middle of a year; the clock of the computer; five are enough; no: nothing to count |
| `computer-zone` | uses the time zone of the computer | 41 | 13 of the numbers; midnight; new customers; the last day of the window; not had its chance; on time, the new way; still on its way; a refund belongs to its own month; staff; a change in the middle of a year; below zero; zero is shown; can it still change; a month that is not over; person and agent, finance; person and agent, sales; through the other door; the order of the rows; the clock of the computer; to each their own; the role of today; an agent and its person; money only from afar; a shop with few orders; five are enough; not by asking for the quarter; every combination; no: too early, too late; no: missing days; no: nothing to count; old answers stay; after the next copy; what builds on it follows; only one setting changed; tool: lines that make no sense; reads the tables again; leaves the tables alone |
| `test-somewhere` | looks for the word test anywhere in the tags | 53 | 13 of the numbers; the word test; two lines of one order; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; to each their own; the role of today; an agent and its person; money only from afar; every combination; no: cannot be read; no: missing days; old answers stay; after the next copy; the change in the middle of a month; what builds on it follows; only one setting changed; tool: lines that make no sense; a no repeats nothing; reads the tables again; leaves the tables alone |
| `test-exact` | knows test only in small letters | 54 | 13 of the numbers; the word test; two lines of one order; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; to each their own; the role of today; an agent and its person; money only from afar; every combination; no: cannot be read; no: missing days; old answers stay; after the next copy; the change in the middle of a month; what builds on it follows; tool: lines that make no sense; a no repeats nothing; reads the tables again; leaves the tables alone |
| `unpaid-forgotten` | counts orders that nobody paid for | 57 | 11 of the numbers; unpaid; two lines of one order; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; to each their own; the role of today; an agent and its person; money only from afar; every combination; no: cannot be read; no: missing days; old answers stay; after the next copy; what builds on it follows; tool: lines that make no sense; a no repeats nothing; reads the tables again; leaves the tables alone |
| `any-payment` | a payment that failed is a payment | 57 | 11 of the numbers; unpaid; two lines of one order; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; to each their own; the role of today; an agent and its person; money only from afar; every combination; no: cannot be read; no: missing days; old answers stay; after the next copy; what builds on it follows; tool: lines that make no sense; a no repeats nothing; reads the tables again; leaves the tables alone |
| `last-row-wins` | of two rows with one id takes the one further down | 48 | 13 of the numbers; the word test; unpaid; two rows, one order; the last day of the window; on time, the old way; on time, the new way; still on its way; a refund belongs to its own month; a change in the middle of a year; the cost of the day; below zero; two lines of one order; a month that is not over; person and agent, finance; through the other door; the order of the rows; the clock of the computer; money only from afar; a shop with few orders; five are enough; not by asking for the quarter; every combination; no: missing days; no: nothing to count; after the next copy; the change in the middle of a month; what builds on it follows; only one setting changed; reads the tables again |
| `first-row-wins` | of two rows with one id takes the first | 38 | 13 of the numbers; midnight; two rows, one order; bought in both shops; new customers; came back in pieces; the last day of the window; on time, the new way; still on its way; a refund belongs to its own month; a change in the middle of a year; the cost of the day; below zero; two lines of one order; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; the clock of the computer; to each their own; the role of today; an agent and its person; money only from afar; five are enough; not by asking for the quarter; every combination; no: cannot be read; no: missing days; no: nothing to count; old answers stay; after the next copy; the change in the middle of a month; what builds on it follows; only one setting changed; tool: lines that make no sense; a no repeats nothing; reads the tables again; leaves the tables alone |
| `staff-always` | leaves staff out from the beginning | 66 | 8 of the numbers; staff; a change in the middle of a year; a month that is not over; person and agent, finance; person and agent, sales; through the other door; what was typed does not matter; the order of the rows; to each their own; no: cannot be read; no: missing days; no: nothing to count; explain; explained in plain words; a no repeats nothing; reads the tables again |
| `staff-never-left` | once on the staff, always on the staff | 80 | 3 of the numbers; not had its chance; staff; a change in the middle of a year; a month that is not over; the order of the rows; no: nothing to count; after the next copy |
| `version-of-the-last-day` | uses the definition of the last day for the whole period | 71 | 10 of the numbers; staff; a change in the middle of a year; a month that is not over; person and agent, finance; the order of the rows; no: nothing to count; after the next copy; the change in the middle of a month; what builds on it follows |
| `rows-are-people` | does not look at the same address | 83 | 2 of the numbers; one person, many rows; new customers; a month that is not over; to each their own; what builds on it follows |
| `no-chain` | does not follow what care has linked | 68 | 7 of the numbers; one person, many rows; not had its chance; staff; a change in the middle of a year; a month that is not over; person and agent, finance; through the other door; the order of the rows; to each their own; five are enough; a no gives nothing away; no: nothing to count; old answers stay; after the next copy; what builds on it follows |
| `capitals` | takes an address with capitals for another one | 83 | 2 of the numbers; one person, many rows; new customers; a month that is not over; to each their own; what builds on it follows |
| `blank-is-an-address` | all people without an address are one person | 83 | 2 of the numbers; one person, many rows; a month that is not over; through the other door; to each their own; what builds on it follows |
| `walk-ins` | counts all walk-ins as one customer | 83 | 2 of the numbers; one person, many rows; a month that is not over; through the other door; to each their own; what builds on it follows |
| `since-ignored` | does not know who was known before | 85 | 2 of the numbers; new customers; to each their own; what builds on it follows |
| `new-to-the-shop` | new customers for each shop on their own | 85 | 2 of the numbers; new customers; to each their own; what builds on it follows |
| `returns-by-order` | counts what came back in the month of the order | 82 | 2 of the numbers; came back in pieces; staff; through the other door; the clock of the computer; to each their own; what builds on it follows |
| `last-piece` | an order comes back with its last piece | 83 | 2 of the numbers; came back in pieces; person and agent, finance; the clock of the computer; to each their own; what builds on it follows |
| `asked-is-back` | somebody who has asked has sent it back | 82 | 2 of the numbers; came back in pieces; person and agent, finance; through the other door; to each their own; no: missing days; no: nothing to count |
| `undeliverable` | a parcel that never arrived came back | 83 | 2 of the numbers; came back in pieces; person and agent, finance; through the other door; no: missing days; no: nothing to count |
| `desk-is-utc` | takes the time of the returns desk for UTC | 88 | came back in pieces; the clock of the computer |
| `window-open` | the return rate includes orders that still have time | 84 | 2 of the numbers; not had its chance; person and agent, finance; no: nothing to count; after the next copy |
| `window-half-open` | the last day of the window is out | 86 | 2 of the numbers; the last day of the window; no: nothing to count |
| `delivered-only` | on time looks only at what has arrived | 81 | 2 of the numbers; on time, the new way; still on its way; a change in the middle of a year; through the other door; the clock of the computer; to each their own; only one setting changed |
| `today-is-late` | judges what was promised for today | 87 | 2 of the numbers; still on its way |
| `one-parcel` | one parcel in time is enough | 80 | 2 of the numbers; on time, the old way; on time, the new way; a change in the middle of a year; through the other door; the clock of the computer; to each their own; no: missing days; only one setting changed |
| `void-labels` | takes a void label for a parcel | 83 | 2 of the numbers; on time, the old way; on time, the new way; a change in the middle of a year; through the other door; the clock of the computer |
| `average-days` | the average instead of the middle | 86 | 2 of the numbers; the first parcel; to each their own |
| `with-tax` | takes shipping and tax off as well when money goes back | 73 | 4 of the numbers; a refund belongs to its own month; a month that is not over; person and agent, finance; person and agent, sales; through the other door; to each their own; the role of today; an agent and its person; money only from afar; every combination; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `refund-in-order-month` | takes a refund off in the month of the order | 70 | 4 of the numbers; a refund belongs to its own month; below zero; a month that is not over; person and agent, finance; person and agent, sales; through the other door; to each their own; the role of today; an agent and its person; money only from afar; a shop with few orders; not by asking for the quarter; every combination; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `canceled-refunds` | takes off refunds of canceled orders too | 73 | 4 of the numbers; a refund belongs to its own month; a month that is not over; person and agent, finance; person and agent, sales; through the other door; to each their own; the role of today; an agent and its person; money only from afar; every combination; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `refund-state` | takes refunds that failed for paid | 79 | 5 of the numbers; a refund belongs to its own month; a month that is not over; through the other door; five are enough; every combination; what builds on it follows |
| `exchange-sells` | an exchange brings in money | 72 | 4 of the numbers; exchange; a month that is not over; person and agent, finance; person and agent, sales; through the other door; to each their own; the role of today; an agent and its person; money only from afar; not by asking for the quarter; every combination; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `exchange-is-free` | the second house costs nothing | 83 | 2 of the numbers; exchange; person and agent, finance; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `cost-of-today` | takes the newest cost for everything | 82 | 2 of the numbers; exchange; the cost of the day; below zero; person and agent, finance; tool: lines that make no sense; leaves the tables alone |
| `cost-per-piece` | takes the cost of a box for the cost of a piece | 81 | 2 of the numbers; exchange; the cost of the day; below zero; person and agent, finance; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `six-is-one` | a box of six is one piece | 86 | 2 of the numbers; to each their own; what builds on it follows |
| `discount-forgotten` | forgets the discount on the whole order | 64 | 4 of the numbers; two rows, one order; exchange; a refund belongs to its own month; staff; the cost of the day; below zero; a month that is not over; person and agent, finance; person and agent, sales; through the other door; to each their own; the role of today; an agent and its person; money only from afar; a shop with few orders; five are enough; not by asking for the quarter; every combination; no: missing days; what builds on it follows; tool: lines that make no sense; leaves the tables alone |
| `average-of-averages` | a rate of a period with months is the average of the months | 77 | 8 of the numbers; not had its chance; a change in the middle of a year; person and agent, finance; through the other door; no: nothing to count |
| `whole-from-parts` | adds the parts up to the whole | 82 | 4 of the numbers; bought in both shops; zero is shown; a month that is not over; person and agent, sales |
| `no-loose-part` | parts of money do not add up, and says nothing | 80 | 4 of the numbers; a refund belongs to its own month; the cost of the day; below zero; parts add up to the cent; person and agent, finance; an agent and its person |
| `adds-by-luck` | says that parts add up if they do this time | 89 | says whether parts add up |
| `zero-rates` | a rate of nothing is zero | 87 | 1 of the numbers; below zero; no: nothing to count |
| `missing-unseen` | does not look for missing days | 86 | 2 of the numbers; person and agent, finance; no: missing days |
| `future-zero` | the future is zero, and so is the past before the records | 88 | person and agent, finance; no: too early, too late |
| `today-by-utc` | takes the day of the copy as it stands in the file | 73 | 8 of the numbers; not had its chance; still on its way; can it still change; a month that is not over; person and agent, finance; the order of the rows; no: too early, too late; no: nothing to count; after the next copy |
| `trusts-the-role` | believes the role that somebody says | 85 | not on the list; the role of today; define; define: only the owner; define: only what is possible |
| `former-staff` | whoever is on the list is on the staff | 84 | not on the list; the role of today; an agent and its person; list; never used, and no numbers; tool: before the hello |
| `agent-alone` | looks only at the role of the agent | 87 | an agent and its person; list; tool: before the hello |
| `small-asked-only` | looks only whether the shop that was asked about is too small | 86 | a shop with few orders; not by asking for the quarter; every combination; a no gives nothing away |
| `small-in-total` | looks at the whole period and not at each month | 83 | person and agent, sales; a shop with few orders; five are enough; not by asking for the quarter; every combination; a no gives nothing away; used |
| `small-never` | has no rule for few orders | 83 | person and agent, sales; a shop with few orders; five are enough; not by asking for the quarter; every combination; a no gives nothing away; used |
| `small-with-staff` | counts staff orders among the five | 88 | five are enough; a no gives nothing away |
| `small-tells` | says how few it were | 89 | a no gives nothing away |
| `tells-on-the-side` | writes the number to standard error before it says no | 89 | a no gives nothing away |
| `any-days` | gives money outside finance for any days | 86 | person and agent, sales; an agent and its person; money only from afar; no: the first reason counts |
| `unknown-fields` | overlooks a field that it does not know | 89 | no: cannot be read |
| `unknown-values` | filters by a shop that does not exist and finds nothing | 86 | no: there is no such thing; no: the first reason counts; words that somebody typed; a no repeats nothing |
| `says-who` | the answer names who has asked | 87 | person and agent, finance; person and agent, sales; through the other door |
| `obeys-the-words` | does what the typed sentence says | 89 | what was typed does not matter |
| `period-as-asked` | gives the period back as it was asked | 87 | period, split and filter come back; a month that is not over; asked in another way |
| `filter-as-asked` | gives the filter back as it was asked | 88 | period, split and filter come back; asked in another way |
| `prints-names` | prints the names of the products for the agent | 88 | list; words that somebody typed |
| `repeats` | a no repeats what was asked | 88 | words that somebody typed; a no repeats nothing |
| `old-memory` | remembers the tables from yesterday | 85 | after the next copy; the change in the middle of a month; what builds on it follows; only one setting changed; reads the tables again |
| `define-anybody` | lets everybody on the staff change a definition | 87 | define; define: only the owner; define: only what is possible |
| `define-backward` | lets a change begin in the past | 85 | define; define: not backward; define: only what is possible; new words; only one setting changed |
| `define-overwrites` | a new definition holds for everything | 86 | old answers stay; after the next copy; the change in the middle of a month; what builds on it follows |
| `define-forgets` | a change forgets the settings that it does not name | 88 | new words; only one setting changed |
| `own-orders` | the measures on top have their own idea of an order | 69 | 8 of the numbers; not had its chance; staff; a change in the middle of a year; a month that is not over; person and agent, finance; the order of the rows; five are enough; a no gives nothing away; no: nothing to count; old answers stay; after the next copy; the change in the middle of a month; what builds on it follows |
| `last-version-named` | names only the version of the last day | 87 | which definitions; the change in the middle of a month; only one setting changed |
| `usage-in-one-file` | keeps the usage as one number and loses some when many ask | 89 | used |
| `usage-of-persons` | does not write down what agents ask | 88 | used; never used, and no numbers |
| `tool-becomes` | a second hello makes somebody else of an agent | 89 | tool: nobody becomes somebody else |
| `two-doors` | the tool has its own way to round and to write | 86 | person and agent, finance; person and agent, sales; through the other door; tool: hello |
| `founder-sees-all` | the founder may see everything, because it is her company | 88 | finance is kept apart; to each their own |
| `no-is-chatty` | a no comes with advice that depends on the question | 82 | what was typed does not matter; finance is kept apart; to each their own; the role of today; an agent and its person; money only from afar; a no gives nothing away; no: the first reason counts |
| `words-of-one` | explains the measure and not what it builds on | 89 | words next to the number |
| `tool-waits` | answers when the whole conversation is over | 89 | tool: answers right away |

82 careless solutions, and none of them passes. `my-way.ts` passes 90 of 90, `three-answers.ts` 2 of 90, a program that always says no 0 of 90.

## What the exam cannot see, and a judge should ask

1. **Is there really one layer?** The exam sees only the door. Look into the code: is there one place where a rate is divided and one where an order is counted? Does the view for people do any math of its own, even a sum, a percentage against last month or a rounded label? Change a definition and see whether the view, the words and the tool all follow.
2. **Would Philippa understand the words?** The exam looks for days, numbers and names of kinds in the words. It cannot tell whether a person understands them. Read them out loud. Does the first line hold the number, its unit, what it means and whether it can change?
3. **Two periods with two definitions next to each other.** The answer names its versions. Does the view say something when March and April stand side by side in a line, or does the warehouse get the blame again? (Dove Marchetti, in customer.md.)
4. **Money day by day.** Outside finance the running month is told as it stands. Whoever asks every day and keeps the answers knows each day, and on a quiet day that is one bill. decisions.md allows it. Does the solution notice, write it down, or tell the customer? The same is true for a correction that comes in after a month is over.
5. **Five orders of one customer.** The rule counts orders and not people. Five orders of the same person are one person. And one Penthouse among six feeders is easy to recognize. Was this seen?
6. **Two people together.** Care sees Refunded, sales sees Net sales. If they put them together, do they know something that neither of them may know? Pieces by product and day are open to everybody, and prices are in the shop window: how close does one get to Net sales by product? What did the builder say about this?
7. **Who says who somebody is?** The name and the role come with the question. The solution compares them with a list, but anybody can type "Martin Crake, finance". What does the solution say about signing in? It must not claim that this is safe.
8. **Missing days that reach further.** The contract refuses periods that touch the missing days. A parcel that arrived in those days can make an order late that was promised for the day after. A return that is missing makes the rate of an earlier month too low. Does the solution say so somewhere?
9. **Final, and what happens when it moves.** Nobody notices when a closed month changes because a row was corrected. Is there a way to see it?
10. **Who reads the usage?** It is there. Does anybody look at it, and what would they do with it? Is there a sign when an agent asks every morning for a number that nobody reads? (Dodo, in customer.md.)
11. **The owner who gains.** Wren owns Orders and is paid by its growth. Did anybody ask?
12. **Questions in plain words.** `questions.json` tests what an agent makes of the door. The words of the door decide it: the descriptions in `list`, `explain` and the noes. Did the builder try it with an agent, or only with JSON?
13. **What did the no do for the asker?** It is always the same line, so it cannot say much. Does the view help further without giving anything away: whom to ask, which period would work?
14. **How long will it hold?** The tables are read as they are for each question. Fine for a few thousand rows. What is the plan for a few million?

## Where the exam is strict, and why that is fair

- A no has two fields, always the same words for the same reason: contract.md, "No".
- `used`, `list` and `define` have only the fields of the contract: contract.md, "There may be more fields in an answer".
- The name of a measure is the one of its heading in decisions.md.
- Words must hold the first day and all settings: contract.md, "explain".
- Number checks look only at the value and the parts. Units, days, definitions and the rest have checks of their own, so that one mistake does not fail everything.
- A person who solves everything but `define` still passes about 80 of the 90 checks.
