# Design

## Three layers

| Layer | File | Knows | Does not know |
|---|---|---|---|
| Tables | `tables.ts` | how five programs write | what anything means |
| Facts | `facts.ts` | one record for each order, with its day in the kitchen, its kinds, its person, its goods in cents | what is asked |
| Measures | `measures.ts` | thirteen entries, one for each measure | where the facts come from |

On top of them sits `answer.ts`: one function from a question to one line. The command line, the conversation with an agent and the screen all call it. None of them calculates.

## A measure is one entry

Name, unit, owner, what it builds on, which tables it reads, which splits and filters it allows, who may see it, its versions, and one small function: *for these orders and this period, what is above the line, and what is below it?* A count has nothing below the line.

A split is not in that function. It calls the same function once for each part, with a filter. So "by shop" can never be calculated in another way than "as a whole".

## The moment and the day

A moment in UTC, a moment with a distance, and a time on the wall are three different things and have three different functions. All of them end in a day in the kitchen of Lower Perch. No other place in the program knows a clock.

## Versions

| | Kept where |
|---|---|
| the versions of December 8 | in the code |
| every change since | in `GABLE_STATE`, one row for each, and never touched again |

A change is written in one transaction: look at the last version, compare the days, write the next number. Two owners at the same moment cannot both be version 3.

`words` are made from the settings of the version. Nobody writes them by hand twice.

## The order of the noes

The reasons stand in a list, in the order of the contract, and the first that is true is given. Every reason has one line, written once. `too_small` and `nothing_to_count` are the only two that need numbers, and they come last.

## What could go wrong

| | What we do |
|---|---|
| the tables are being copied while we read | look at the size and time of every file before and after, and read again if anything has moved. A row that was written after the moment of the copy closes the table. `export.json` has to be copied last |
| one line of a table is broken or lost | the day of that order has no numbers. All other days do |
| ten people ask at once | each question is one row in the list of use, written by the database |
| somebody types an instruction into a note | no text from the tables is ever printed, and errors are caught before they can quote one |
| a definition is changed for tomorrow | today's lines stay the same, byte for byte |

## The first line

`say` is worked out from the answer and nothing else, so it cannot break the promise of the same bytes. It says, in this order: the number and what it is of, whether it can still change, and the ruler. If more than one ruler was used, it names each of them with its days.
