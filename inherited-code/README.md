# You own this code now

A small firm rents rehearsal rooms by the hour. Its developer has left. What is left is his code, a page of notes, a change by a colleague that waits for review, and the log of a Friday evening on which the doors of all three houses stayed shut.

Four jobs in one: find what is wrong, answer the colleague, explain the Friday, and plan the next feature.

Everything is made up. A separate agent wrote the code, hid nine faults in it, planted problems in the change, simulated the bad evening, and sealed the answers with a fingerprint before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start          # opens the screen: the old code and ours, side by side
npm run friday     # reads the log of that evening
npm test           # every fault on both programs, every public answer, random weekends
npm run mutants    # breaks the code on purpose, also with the old faults
```

## What is where

| Folder | |
|---|---|
| `before/` | the code as we got it, untouched |
| `src/`, `test/`, `NOTES.md` | the code, the tests and the rules now |
| `pull-request/` | the change by Ilias, and [our review](pull-request/review.md) |
| `incident/` | the log, the metrics and the chat of the Friday |

To see all repairs at once: `diff -r before/src src`

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md) |
| 2 | [Plan](docs/02-plan.md): written before the code was opened |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md): which rules hold, and the regular slots on paper |
| 5 | [Build](docs/05-build.md): the page for the owner, and why it was not the card company |
| 6 | [Test](docs/06-test.md) |
| 7 | [Break and fix](docs/07-break.md) |
| 8 | [Review](docs/08-review.md) |
| 9 | [Ship](docs/09-ship.md) |
| 10 | [Defend](docs/10-defend.md): the hard questions, and what was under the seal |

The minutes are in [timings.jsonl](timings.jsonl).
