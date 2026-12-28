# Read the whole conversation

A heating firm and the people of one flat have been writing to each other for fourteen months. On a night with minus 9 degrees the heating goes out, and somebody has two minutes to answer. What do they have to know? And is the conversation complete in the first place?

Everything is made up. One agent invented the conversation and 24 questions about it, and sealed the questions with a fingerprint before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start          # reads the conversation through a faulty message system, prints the card, opens the screen
npm run card 400   # the same card with less room
npm test           # every fault in the fetching, every rule of the house, every quote letter by letter
npm run mutants    # breaks the code on purpose and checks that a test notices
```

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md) |
| 2 | [Plan](docs/02-plan.md) |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md): who may end what |
| 5 | [Build](docs/05-build.md): three cards, two of them wrong |
| 6 | [Test](docs/06-test.md) |
| 7 | [Break and fix](docs/07-break.md) |
| 8 | [Review](docs/08-review.md) |
| 9 | [Ship](docs/09-ship.md) |
| 10 | [Defend](docs/10-defend.md): the hard questions, and the sealed exam |

The minutes are in [timings.jsonl](timings.jsonl).

## Where to start in the code

`src/fetch.ts` reads a conversation page by page and proves that it is whole, or says which days are missing. It knows nothing about heating. `src/marks.ts` holds the rules of the house: a reader may claim that something is over, but the code decides whether the writer had the right to say so.
