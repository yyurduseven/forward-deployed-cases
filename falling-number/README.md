# Why did the number drop?

An automated support agent solves conversations without a human. For weeks it managed 71%, then 61%. Nobody knows why, and the head of customer service has to explain it on Thursday.

Everything is made up. One agent invented the data and the hidden cause, and sealed the cause with a fingerprint before anyone looked ([data/seal.json](data/seal.json)). Another agent did the diagnosis without knowing it.

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start          # prints the diagnosis, then opens the screen on http://localhost:4320
npm test           # planted causes, quiet weeks, and the text checked against the data
npm run mutants    # breaks the code on purpose and checks that a test notices
```

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md) |
| 2 | [Plan](docs/02-plan.md): the suspects, written down before the data was opened |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): **the answer for the customer** |
| 6 | [Test](docs/06-test.md) |
| 7 | [Break and fix](docs/07-break.md) |
| 8 | [Review](docs/08-review.md) |
| 9 | [Ship](docs/09-ship.md) |
| 10 | [Defend](docs/10-defend.md): the hard questions, and what was under the seal |

The minutes are in [timings.jsonl](timings.jsonl).

## Where to start in the code

`src/drop.ts`. Four small functions that take any list of rows with "solved" and "at": split a change, scan every column, find the hour it began, and size a suspect. They know nothing about this company.
