# Run it later, run it once

Wrenfield House is a small boarding house for old, sick animals. Things have to happen there at the right minute: insulin, food, a heat lamp, a text to an owner, an invoice. A second dose of insulin can kill, and the power goes at two minutes to seven.

This is a small scheduler that cannot promise "exactly once", because nobody can. It promises something else: it knows when it does not know, and then it does not guess.

The task was published by Eightfold as an example of its interviews: design, code and demo a small prototype in sixty minutes, [for example a task scheduler](https://eightfold.ai/engineering-blog/rethinking-engineering-interviews-in-the-age-of-ai-from-code-memory-to-ai-mastery/). The house, its people and its animals are made up.

A separate agent built the house and its machines, and hid an exam under a seal before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer, and a shell. Nothing to install.

```sh
npm start             # opens the screen: drag the second in which the power goes
npm run night         # a whole busy night with the real program and moody machines, in a minute and a half
npm test              # about two minutes: it kills a lot of processes
npm run sealed        # the exam that was under the seal. We get 63 of 69, see step 10
npm run mutants       # breaks the code on purpose, 92 times. Takes long
```

## What is where

| Folder | |
|---|---|
| `world/` | the house as we got it: the contract, the rules, seven machines that sometimes fail, and a simple scheduler to beat |
| `src/` | ours. `brain.ts` decides, `policy.ts` is what the people of the house have decided, `wishes.ts` is what people ask for, `book.ts` writes it down, `attempt.ts` starts machines and finds out what became of them |
| `test/` | `real.ts` is a house with real processes on a fast clock, `pretend.ts` one without any, for thousands of nights, and `referee.ts` judges both by the diary |
| `sealed/` | what was under the seal: the exam, a scheduler that passes it, the page of the customer, and the truth. Only paths of our computer were made shorter after it was opened, so the hashes in `data/seal.json` belong to the files before that. `exam-corrected.ts` came later, from the same author |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): eleven questions to the woman who runs the house |
| 2 | [Plan](docs/02-plan.md): eight objections before a line was built |
| 3 | [One page](docs/03-one-page.md): it begins with what we cannot promise |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md) |
| 6 | [Test](docs/06-test.md): killed at forty places, and a test run that hung for six hours |
| 7 | [Break and fix](docs/07-break.md): a dead scheduler looks like a quiet one |
| 8 | [Review](docs/08-review.md): "not into a real kitchen tomorrow" |
| 9 | [Ship](docs/09-ship.md) |
| 10 | [Defend](docs/10-defend.md): the hard questions, and the sealed exam |

The minutes are in [timings.jsonl](timings.jsonl). There are almost six hours of waiting in them that nobody is proud of.
