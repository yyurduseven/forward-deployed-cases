# Who gets what?

A small investment fund has sold something. Eight people get their share on Friday, in three tiers: first their own money, then eight percent a year on it, then the profit. A spreadsheet has done this twice, and the total was right to the cent, both times. The eight amounts were not.

This divides the money from the agreement and not from the sheet, prints a page for each person that can be done again with a pencil, and says what was wrong before, and for whom.

The task was published by AngelList: [divide the money of a fund in three tiers with an AI at your side, and then ship a real change](https://angellist.com/blog/the-interview-that-ships-to-production). The fund, its people and its agreement are made up. It is not legal advice, and the agreement is not a model for anything.

A separate agent wrote the agreement, the books and the wrong spreadsheet, and hid an exam under a seal before the work began ([data/seal.json](data/seal.json)). Another one wrote a second program in another language, from the agreement alone.

## Run it

Node 24 or newer, and Python 3 for the second program. Nothing to install.

```sh
npm start             # opens the screen: repair the old sheet, or be Odette on the morning on which the money leaves
npm run page          # makes the one file for her computer. It opens with a double click, and prints
npm run divide        # the third payment as JSON, as the contract wants it
npm test
npm run compare       # both programs on three thousand made-up funds
npm run sealed        # the exam that was under the seal, see step 10
npm run mutants       # breaks the code on purpose, 123 times
```

## What is where

| Folder | |
|---|---|
| `fund/` | the fund as we got it: the agreement, the books, the wrong sheet, and the contract for any program that divides the money |
| `src/` | ours. `account.ts` is one person, `divide.ts` is everybody. `letter.ts` and `corwin.ts` are the pages. `desk.ts` is what may be shown and printed, `doubts.ts` is what a person would stop at. `sheet.ts` has the five mistakes of the old sheet, one at a time |
| `second/` | the other program, day by day, in Python |
| `test/` | both programs against each other, a pencil that does every page again, and a very small browser that presses every button |
| `demo/` | the screen |
| `sealed/` | what was under the seal: the exam, two solutions that pass, a hurried one that does not, the truth, and the page of the customer. The hashes in `data/seal.json` are those of these files |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): "she is probably wrong, but she is never wrong" |
| 2 | [Plan](docs/02-plan.md): eight objections, all of them right |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): the mistake that no total could show |
| 6 | [Test](docs/06-test.md): two programs, twenty-three thousand funds |
| 7 | [Break and fix](docs/07-break.md): it comes out to the cent, with a hundred times the money |
| 8 | [Review](docs/08-review.md): "I would not let her use it on Friday" |
| 9 | [Ship](docs/09-ship.md): a letter, and a real change on a live site |
| 10 | [Defend](docs/10-defend.md): the hard questions, and what was under the seal |

The minutes are in [timings.jsonl](timings.jsonl).
