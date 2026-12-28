# Has she had her money?

Refunds for orders that came late, or never came. A small plant shop paid some customers twice and could not say who had been paid at all. This desk pays every plant once, even when the payment company takes the money and never answers.

The shop, its customers and its orders are made up. The payment company is a stand-in, and no real money moves.

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start          # the desk on http://localhost:4310, data in refunds.db
npm test           # rules, money, crashes, bad requests, random weeks
npm run mutants    # breaks the code on purpose and checks that a test notices, about five minutes
```

Break the payment company, refund the fern, then press again.

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): what the owner said, and what each answer changed |
| 2 | [Plan](docs/02-plan.md): the first version, and eight objections to it |
| 3 | [One page](docs/03-one-page.md): what is built and what is left out |
| 4 | [Design](docs/04-design.md): the data, the life of a payment, where it can break |
| 5 | [Build](docs/05-build.md): the order of work and the halfway decision |
| 6 | [Test](docs/06-test.md): and testing the tests |
| 7 | [Break and fix](docs/07-break.md): four faults found by attacking it |
| 8 | [Review](docs/08-review.md): eight findings from an agent that had never seen the code |
| 9 | [Ship](docs/09-ship.md): why it is not production yet |
| 10 | [Defend](docs/10-defend.md): the hard questions |

The minutes are in [timings.jsonl](timings.jsonl). `npm run clock -- refunds report` in the folder above adds them up.

## Where to start in the code

`src/desk.ts`, the function `forward`. It moves one payment as far as it can go, and it is the same function for the first try, a retry, and the first minute after a crash.
