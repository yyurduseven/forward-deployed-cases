# Who lands next?

A small, busy airport with two runways that cross. Planes run low on fuel, radios die, two pilots have nearly the same name, and a runway closes because of geese. One person has the microphone. This is a list that keeps the order and the seconds for that person.

The task was published by Canva as an example of its interviews: ["Build a control system for managing aircraft takeoffs and landings at a busy airport"](https://canva.dev/blog/engineering/yes-you-can-use-ai-in-our-interviews). The airport, its people and its planes are made up. The rules are inspired by real ones and are not the real ones.

A separate agent built the airport, and hid twelve days and a referee under a seal before the work began ([data/seal.json](data/seal.json)). Another one wrote a program that makes days, and put fifty of them away ([data/kept.json](data/kept.json)).

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start              # opens the screen: watch it, make trouble, or take the microphone
npm run day            # one whole day in a second
npm run days -- 1 200  # two hundred days, and what went wrong
npm run luck -- 1 200  # low fuel: was it us, or could nobody have known?
npm test
npm run sealed         # the twelve sealed days with the hidden referee
npm run mutants        # breaks the code on purpose, 73 times
```

## What is where

| Folder | |
|---|---|
| `world/` | the airport as we got it: the rules, the simulation, five days, and a simple tower to beat |
| `src/` | our tower. `sight.ts` keeps what was heard, `board.ts` knows the gaps, `plan.ts` makes the order, `tower.ts` proposes, `person.ts` says yes, `judge.ts` is our own referee |
| `tools/` | many days at once |
| `sealed/` | what was under the seals: twelve days, the hidden referee, the towers of its author, and the sheet of the customer |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): nine questions to the head of the tower |
| 2 | [Plan](docs/02-plan.md): eight objections, all of them right |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): five clean days, then 84 bad ones |
| 6 | [Test](docs/06-test.md) |
| 7 | [Break and fix](docs/07-break.md): it took the microphone out of the person's hand |
| 8 | [Review](docs/08-review.md): the plane that nobody talked to any more |
| 9 | [Ship](docs/09-ship.md) |
| 10 | [Defend](docs/10-defend.md): the hard questions, and what was under the seal |

The minutes are in [timings.jsonl](timings.jsonl).
