# The floor of Quillbeck Seeds

A small warehouse with slow robots, simulated step by step. The **floor** moves the robots, blocks cells, breaks things and packs orders. The **steering** decides which robot goes where. This folder holds the floor, the rules, five maps, five days and one very simple steering.

| File | What it is |
|---|---|
| [rules.md](rules.md) | The rules in plain words: what a robot can do, what must never happen, what is counted |
| [types.ts](types.ts) | Every command, every report, a day, the record |
| [floor.ts](floor.ts) | The simulation, the numbers of the rules, and the reader for maps |
| [one-at-a-time.ts](one-at-a-time.ts) | A steering that moves only one robot at a time |
| [run-day.ts](run-day.ts) | Runs a day and prints what happened |
| [maps/](maps/) | Five maps as text |
| [days/](days/) | Five days as JSON |
| [test/](test/) | Tests of the simulation |

`floor.ts`, `types.ts` and `one-at-a-time.ts` need nothing but the language, so they also run in a browser.

## Run a day

Node 24 or newer, nothing to install. From the folder above this one:

```sh
node floor/run-day.ts day-1                                # with one-at-a-time.ts
node floor/run-day.ts day-3 path/to/my-steering.ts         # with your steering
node floor/run-day.ts day-3 path/to/my-steering.ts --picture 250     # and the floor at the end of step 250
node floor/run-day.ts day-3 path/to/my-steering.ts --record day.json
node --test "floor/test/*.test.ts"
```

A run is stopped from outside after 120 seconds. `--seconds 20` changes that.

| Day | Map | Robots | Orders | Steps | `one-at-a-time.ts` packs |
|---|---|---|---|---|---|
| day-1: A quiet morning in the potting shed | `potting-shed` | 2 | 7 | 400 | 7, 6 in time |
| day-2: Tomatoes and sweet peas | `seed-room` | 4 | 26 | 700 | 12, 2 in time |
| day-3: Somebody sweeps the long hall | `long-hall` | 6 | 36 | 900 | 9, 2 in time |
| day-4: Two doors and a new helper | `two-doors` | 8 | 46 | 1000 | 7, 2 in time |
| day-5: The first warm Saturday | `main-floor` | 12 | 84 | 1200 | 11, 2 in time |

`one-at-a-time.ts` breaks no absolute rule on these days. It is only much too slow, and it never says that it will not make it.

The same day with the same steering always gives the same record. The dice depend on the seed of the day, the robot, and how many commands it got or how often it spoke. One more command to one robot does not change the luck of the others. A steering must not use the clock or `Math.random`, or this is no longer true. It must not read the day file either.

## A steering

A steering file exports a function that gets what is known in the morning and returns the steering of this day: a function that is called once after every step.

```ts
import type { Command, MakeSteering } from './floor/types.ts';

const make: MakeSteering = start => {
  // start.map, start.robots, start.shelves, start.tables, start.steps
  return (now, reports) => {
    const commands: Command[] = [];
    if (now === 1) commands.push({ kind: 'go', robot: 'R1', n: 1, cells: [[1, 2], [1, 3]] });
    return commands;
  };
};
export default make;
```

In every step the floor does this, in this order:

1. new orders, breakdowns, blocked and free cells, people who were called
2. the commands from the end of the last step arrive, or are lost
3. all robots act at the same time
4. batteries and packing
5. the steering is called with the reports that arrive in this step; what it returns arrives in the next step

From code, for example in a browser:

```ts
import { Floor, readMap, runDay } from './floor/floor.ts';

const record = runDay(map, day, make);        // the whole day at once

const floor = new Floor(map, day);            // or one step at a time
const steer = make(floor.start);
let commands: readonly Command[] = [];
while (!floor.over) {
  const reports = floor.step(commands);
  commands = steer(floor.now, reports);
}
```

`floor.step(commands)` goes one step on and returns the reports that arrive in it. `floor.now` is the number of steps that have passed, `floor.over` says that the day has ended, and `floor.record` grows with every step.

## The list of a robot

Each robot has a list of things to do: cells to drive to, a lift, a put. It works on the list from the front, one thing after the other, without asking. When the list is empty it stands still.

| Command | Example | What it does |
|---|---|---|
| `go` | `{ kind: 'go', robot: 'R2', n: 7, cells: [[4, 5], [5, 5]] }` | Adds 1 to 8 cells to the end of the list. The first one must be next to the cell where the list ends |
| `lift` | `{ kind: 'lift', robot: 'R2', n: 8 }` | Adds a lift, in the cell where the list ends |
| `put` | `{ kind: 'put', robot: 'R2', n: 9 }` | Adds a put, in the cell where the list ends |
| `stop` | `{ kind: 'stop', robot: 'R2', n: 10 }` | Empties the list at once. A lift or a put that has begun is finished |
| `call` | `{ kind: 'call', robot: 'R2' }` or `{ kind: 'call', cell: [5, 5] }` | Asks a person to go and look. Never lost |
| `cannot` | `{ kind: 'cannot', order: 'O12', why: '...' }` | Says that this order will not be packed. Never lost |

A list holds at most 12 things. There can be several commands to one robot in one step. They arrive in the order in which they were given, and each one can be lost on its own.

**Numbers.** `n` counts the commands to each robot: 1, 2, 3, and so on. A robot takes a command only if its number is the next one. So when a command is lost, the ones after it are refused until the lost one is sent again with its old number. A command that was refused was not taken, and its number is still free. Two things are different:

- `stop` is taken with any number that is higher than the last one. Whatever was missing before it is then forgotten.
- A robot that was started again after a breakdown counts from 1 again.

A command with an unknown name, a strange number or more than 8 cells throws an error.

## Reports

Every report has `at`, the step in which it was true. Look at it: reports from robots can be up to two steps old, and a newer one can arrive before an older one.

**From robots.**

| Report | Example | |
|---|---|---|
| `robot` | `{ kind: 'robot', at: 31, robot: 'R2', x: 4, y: 5, facing: 'E', shelf: 'S12', battery: 412, doing: 'drives', heard: 7, left: 1 }` | How it is at the end of step `at`. `heard` is the number of the last command that it took, `left` is how many things are still on its list. `doing` is `stands`, `drives`, `turns`, `lifts`, `puts`, `charges` or `blocked` |
| `blocked` | `{ kind: 'blocked', at: 31, robot: 'R2', x: 5, y: 5 }` | It wants to drive into this cell and something is there. Said once. It keeps its list, waits, and goes on when the cell is free |
| `refused` | `{ kind: 'refused', at: 31, robot: 'R2', n: 9, why: 'gap', heard: 7 }` | It heard command `n` and did not take it. The list stays as it was |

`why` is one of these:

| | |
|---|---|
| `gap` | The number is too high: an earlier command was not heard |
| `old` | The number was used before |
| `not-next` | A cell is not next to the one before it |
| `wall` | A cell is a wall |
| `full` | The list would hold more than 12 things |
| `no-shelf` | A lift with a shelf on its back or without a shelf above it, or a put without a shelf on its back |
| `no-place` | A put on a cell that is not a shelf place |

Whether a shelf stands above it, a robot sees only when it comes to the lift. Then it says `refused`, skips the lift and goes on with its list.

**From people and packers.** Never late.

| Report | Example | |
|---|---|---|
| `order` | `{ kind: 'order', at: 40, order: { id: 'O12', shelf: 'S3', table: 'P1', due: 290 } }` | A new order |
| `packed` | `{ kind: 'packed', at: 212, order: 'O12', table: 'P1' }` | Done |
| `closed` | `{ kind: 'closed', at: 80, cells: [[4, 8], [5, 8]], why: 'sweeping' }` | A person says that these cells are blocked |
| `free` | `{ kind: 'free', at: 200, cells: [[4, 8], [5, 8]] }` | A person says that they are free again |
| `visit` | `{ kind: 'visit', at: 160, robot: 'R2', found: 'restarted', x: 4, y: 5, shelf: null }` | The person who was called to a robot. `found` is `restarted`, `taken-away` or `nothing`. After `taken-away`, `shelf` is the shelf that now stands alone in this cell |
| `visit-cell` | `{ kind: 'visit-cell', at: 160, x: 5, y: 5, found: 'cleared' }` | The person who was called to a cell. `found` is `cleared`, `stays` (closed on purpose) or `nothing` |

## What a steering can count on

- A robot answers in the step in which it hears a command, with `robot` or `refused`. If you give a command in step 10, it is heard in step 11, and you know in step 13 at the latest. No answer until then means that it was lost.
- A working robot is never silent for more than 12 steps.
- A robot is never in a cell that was not on its list.
- What a robot does with its list depends only on the list and on blocked cells. It does not know where the other robots are.

## What a steering cannot know

- Whether a robot is broken, until it has been silent for too long.
- That a cell is blocked, or that it is free again, before somebody sees it.
- How long something will stay blocked.
- What a person who is called will find.

## The record

`runDay` returns everything that happened: `day`, `map`, `end`, `events`, `tracks` and `reports`. It is enough to draw the day and to judge it by [rules.md](rules.md).

- `events` are true, whether anybody heard of them or not, each with its step `t`: `order`, `packed` (with the steps that it was late), `lifted`, `put`, `crash`, `flat`, `broke`, `restarted`, `taken-away`, `cell-blocked`, `cell-free`, `said` (each command, and whether it was lost), `refused`, `visit-in-vain`.
- `tracks` has for each robot rows of `[step, x, y, facing, battery, doing, shelf]`, a new row only when something changed. Here `doing` can also be `broken`. A robot that was taken away has no more rows.
- `reports` has each report with the step in which it arrived.

## A map

A map is a text file. The letters are in [rules.md](rules.md), and lines that begin with `;` are notes. Shelves are called `S1`, `S2`, ... row by row from the left, and so are the tables: `P1`, `P2`, ...

A day names its map, its robots, orders, blockages and breakdowns. [types.ts](types.ts) describes the fields under `Day`. Write your own days: a day file is checked when it is loaded.
