# The same number for everyone

How many orders came back in November? Wren in sales says 19, Jay in the warehouse says 15, Martin in finance says 21. None of them is careless. Each counts something else and calls it by the same name.

This is one door for all of them, and for their AI agents. Every measure has one definition and one owner, a no says nothing about what is behind it, and a person and an agent get the same line, byte for byte. In November 11 orders came back.

The problem comes from real work, done with a team, for a company that is not named here. Nothing of that is in this folder. This is the same problem once more from nothing, with ten steps. The company is made up: Grackle & Gable, homes for birds.

A separate agent built the company and its tables, and hid an exam under a seal before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer. Nothing to install. The second program needs Python 3.

```sh
npm start             # opens the screen: four people, their agents, one line
npm run ask -- '{"measure":"returned_orders","period":{"month":"2026-11"},"who":{"kind":"person","name":"Wren Abernathy","role":"sales"}}'
npm test              # with the second program, 16,000 questions
npm run example       # the seventeen questions that everybody may see
npm run sealed        # the exam that was under the seal, see step 10
npm run mutants       # breaks the code on purpose, 114 times. Takes long
```

`node src/door.ts` knows `ask`, `list`, `explain`, `used`, `define` and `tool`, and [world/contract.md](world/contract.md) says what they mean. Five more are ours:

| | |
|---|---|
| `news '<who>'` | final numbers that somebody was told, and that are not the same any more |
| `history '<question>'` | what this question has got before, copy by copy |
| `planned '<who>'` | definitions that will change |
| `holes '<who>'` | which order in which table keeps a number away, for whoever repairs it |
| `stamp <folder>` | the paper `copy.json` that belongs next to the tables, for whoever copies them |

## What is where

| Folder | |
|---|---|
| `world/` | the company as we got it: two years of tables from five programs, their old reports, what they have decided, and the contract |
| `src/` | ours. `tables.ts` knows how five programs write, `facts.ts` makes one record for each order, `measures.ts` has the thirteen measures, `answer.ts` makes one line from a question, `door.ts` is the way in |
| `second/` | the same thing in another language, by an agent that has never seen ours |
| `test/` | tables made by hand, eighty made-up companies for both programs, and what the reviewer found |
| `demo/` | the screen |
| `sealed/` | what was under the seal: the exam, 24 questions in plain words, a solution that passes, the page of the customer, and the truth. Only paths of our computer were made shorter after it was opened, so the hashes in `data/seal.json` belong to the files before that |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): eleven questions to the woman who runs the place |
| 2 | [Plan](docs/02-plan.md): two right numbers next to each other can say something wrong |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): 19, 15 and 21 are 11 |
| 6 | [Test](docs/06-test.md): a second program by somebody who has not seen the first |
| 7 | [Break and fix](docs/07-break.md): "Refunded in March: $0.00. This is final." |
| 8 | [Review](docs/08-review.md): the screen shows the margin right below the no |
| 9 | [Ship](docs/09-ship.md): what only the owners can decide |
| 10 | [Defend](docs/10-defend.md): the sealed exam, two agents, and the hard questions |

The minutes are in [timings.jsonl](timings.jsonl).
