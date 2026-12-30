# After you. No, after you.

A small warehouse sends seeds by mail. Slow robots drive under a shelf, lift it, carry it to a packing table and bring it back. On the first warm Saturday two of them met in an aisle, nose to nose, and stood there for half an hour. A third one came up behind, and a fourth.

This steers all of them by radio, on a map that changes while they drive: people leave boxes in the aisles, close them to sweep, and tell nobody. Robots die with a shelf on the back. Commands are lost and reports come late.

The company, its people and its rules are made up. A separate agent built the warehouse first, as a simulation that we may not change, and hid an exam under a seal before the work began ([data/seal.json](data/seal.json)).

## Run it

Node 24 or newer. Nothing to install.

```sh
npm start                    # opens the floor: leave a box, break a robot, push one, pull the plug
npm run day                  # one whole day, and what happened
npm run days -- 1 100 2      # a hundred made-up days with a lot of trouble
npm run turtles              # "they told me to buy four more": the same days with 6 to 16 robots
npm run watch -- day-5 300   # the floor at one step, with a sentence for each robot
npm test
npm run sealed               # the sealed days with the hidden referee, see step 10
npm run mutants              # breaks the code on purpose, 127 times
```

## What is where

| Folder | |
|---|---|
| `floor/` | the warehouse as we got it: the rules, the simulation, five maps, five days, and a steering that moves one robot at a time |
| `src/` | ours. `keeper.ts` is the doorkeeper: no cell goes to two robots. `sight.ts` keeps what was heard, `ways.ts` plans ways in time, `work.ts` decides who fetches what and who is told that it will not make it, `steering.ts` puts them together, `page.ts` is what Winnie reads, and `halls.ts` is where people write down the green door and the names of the aisles. `judge.ts` is our own referee |
| `test/` | the doorkeeper against dice, whole days, and the referee against steerings that are bad on purpose |
| `tools/` | many days at once, and a look at one step |
| `demo/` | the screen |

## Read it

| Step | |
|---|---|
| 1 | [Ask](docs/01-ask.md): "I have a parking problem and they sell me cars" |
| 2 | [Plan](docs/02-plan.md): eight objections, and the first one crashed our safest sentence |
| 3 | [One page](docs/03-one-page.md) |
| 4 | [Design](docs/04-design.md) |
| 5 | [Build](docs/05-build.md): nobody crashed, and nobody moved any more |
| 6 | [Test](docs/06-test.md): a doorkeeper against dice, and a thousand bad days |
| 7 | [Break and fix](docs/07-break.md): the polite robot in the door |
| 8 | [Review](docs/08-review.md): the wall that we had taken away ourselves |
| 9 | [Ship](docs/09-ship.md): three weeks before the first Saturday |
| 10 | [Defend](docs/10-defend.md): the hard questions, and what was under the seal |

The minutes are in [timings.jsonl](timings.jsonl).
