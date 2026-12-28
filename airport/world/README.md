# Pennywick Airport

A small, busy airport with two runways that cross, simulated second by second. The **world** flies the planes, turns the wind and breaks things. The **tower** decides who lands and who takes off next, and where. This folder holds the world, the rules, five days and one very simple tower.

| File | What it is |
|---|---|
| [rules.md](rules.md) | The rules of the airport: numbers, who goes first, what must never happen |
| [types.ts](types.ts) | Every report, every command, a day, the record |
| [airport.ts](airport.ts) | The rules' numbers and the map as data and small functions |
| [world.ts](world.ts) | The simulation |
| [first-come.ts](first-come.ts) | A tower that moves one plane at a time, in the order of asking |
| [run.ts](run.ts) | Runs a day and prints what happened |
| [days/](days/) | Five days, from calm to hard |

`airport.ts`, `types.ts`, `world.ts` and `first-come.ts` need nothing but the language, so they also run in a browser.

## Run a day

Node 24 or newer, nothing to install. From the folder above this one:

```sh
node world/run.ts day-1                             # with first-come.ts
node world/run.ts day-3 path/to/my-tower.ts         # with your tower
node world/run.ts day-3 path/to/my-tower.ts --record day.json
node --test "world/test/*.test.ts"
```

| Day | Planes | |
|---|---|---|
| day-1 | 40 in 2 hours | A calm morning |
| day-2 | 52 in 2 hours | A bad radio, and call signs that sound alike |
| day-3 | 62 in 2½ hours | The wind turns around, many slots |
| day-4 | 65 in 2¾ hours | Runways close, planes break down, somebody is sick |
| day-5 | 84 in 3 hours | A bit of everything |

`first-come.ts` keeps every absolute rule on these days except A7: on day-4 and day-5 its line gets so long that planes run low on fuel, and some run out.

The same day with the same tower always gives the same record. The dice depend on the seed of the day, the plane and how often it was called, so one more call to one plane does not change the luck of the others.

## A tower

A tower file exports a function that makes a new tower. A new one is made for each day.

```ts
import type { Command, Report, Tower } from './world/types.ts';

export default (): Tower => {
  const holding: string[] = [];
  return {
    hear(report: Report) { if (report.kind === 'arrival') holding.push(report.flight); },
    tick(now: number): Command[] {
      const flight = holding.shift();
      return flight ? [{ kind: 'approach', flight, runway: '27' }] : [];
    },
  };
};
```

In every second the world does this, in this order: wind and runways change, planes move, `hear` is called once for each report that arrives, `tick` is called once, and the commands that it returns go out on the radio. `now` is in seconds from the start of the day.

From code, for example in a browser:

```ts
import { World, run } from './world/world.ts';
const record = run(day, makeTower());      // the whole day at once
const world = new World(day, makeTower()); // or one second at a time
while (world.step()) draw(world.now, world.log);
```

## Commands

There are six. Anything else throws an error.

| Command | Example | What the pilot does |
|---|---|---|
| `approach` | `{ kind: 'approach', flight: 'Pebble 412', runway: '27' }` | Leaves the hold and flies straight to the beginning of the final of 27, then down the final. On the way there, a new `approach` sends it to another runway. On the final it is too late for that |
| `land` | `{ kind: 'land', flight: 'Pebble 412', runway: '27' }` | May land. Only on the final of this runway. Counts from the read-back |
| `line` | `{ kind: 'line', flight: 'Teapot 88', runway: '15' }` | Taxis to the line of 15 and waits. Can be changed at any time before the take-off |
| `take-off` | `{ kind: 'take-off', flight: 'Teapot 88', runway: '15' }` | Enters the runway and goes. Only from the line of this runway |
| `go-around` | `{ kind: 'go-around', flight: 'Pebble 412' }` | Breaks off at once and flies back to its hold |
| `cancel` | `{ kind: 'cancel', flight: 'Pebble 412' }` | Forgets the last command |

What `cancel` takes back:

- a command that was read back but not yet followed: it is dropped, and what was there before still holds;
- an `approach` that is being followed, before the final: the plane goes back to its hold;
- a `land`: the clearance is gone, and the plane goes around if it gets no new one;
- a `take-off`, as long as the plane is not rolling: it leaves the runway again, which takes 25 seconds, and goes back to its line.

A new command, once it is heard, replaces one that the plane has not yet read back or followed.

## Reports

Every report has an `id` and an `at`, the second in which it was true.

**On the radio.** Never late, never twice.

| Report | Example, without `id` and `at` | |
|---|---|---|
| `arrival` | `{ kind: 'arrival', flight: 'Pebble 412', size: 'medium', hold: 'ALDER', fuel: 61 }` | First call, from the hold. Minutes of fuel, rounded down |
| `departure` | `{ kind: 'departure', flight: 'Teapot 88', size: 'light', slot: [3000, 3600] }` | First call, from the apron. `slot` only if it has one |
| `readback` | `{ kind: 'readback', flight: 'Pebble 412', command: 'approach', runway: '27' }` | What the pilot understood. Compare it |
| `unable` | `{ kind: 'unable', flight: 'Pebble 412', command: 'land', runway: '27', reason: 'we are not on the final' }` | Heard, but cannot do it. The plane goes on as before, and a command it had not yet followed is dropped. After a refused `take-off` with the reason `wind`, the plane is on the runway and leaves it |
| `not-ready` | `{ kind: 'not-ready', flight: 'Teapot 88', seconds: 120, reason: 'crew' }` | The answer to a `take-off` that is too early. `reason` is `crew` or `slot`. The command is dropped |
| `ready` | `{ kind: 'ready', flight: 'Teapot 88' }` | The crew is ready now |
| `emergency` | `{ kind: 'emergency', flight: 'Pebble 412', what: 'sick' }` | `sick`, `engine` or `fuel` |
| `went-around` | `{ kind: 'went-around', flight: 'Pebble 412', runway: '27', reason: 'not-free' }` | `told`, `no-clearance`, `not-free` or `wind`. Said when the pilot decides, which is before the threshold |
| `lost` | `{ kind: 'lost', flight: 'Pebble 412' }` | It ran out of fuel and went down outside the airport |

**On the data line.** Usually one second old. Sometimes late, but never more than 30 seconds. Sometimes a report comes a second time, with the same `id`, up to 60 seconds after its `at`. So a report can arrive after a newer one.

| Report | Example, without `id` and `at` | |
|---|---|---|
| `position` | `{ kind: 'position', flight: 'Pebble 412', x: -13120, y: 14020, speed: 88.4 }` | Every 10 seconds for each arrival in the air. It says where the plane is, not where it is going |
| `fuel` | `{ kind: 'fuel', flight: 'Pebble 412', minutes: 47 }` | Every 5 minutes, rounded down |
| `in-hold` | `{ kind: 'in-hold', flight: 'Pebble 412', hold: 'ALDER' }` | Back in the hold after a go-around |
| `on-final` | `{ kind: 'on-final', flight: 'Pebble 412', runway: '27' }` | At the beginning of the final |
| `landed` | `{ kind: 'landed', flight: 'Pebble 412', runway: '27' }` | Its moment |
| `stopped` | `{ kind: 'stopped', flight: 'Pebble 412', runway: '27', onCrossing: true }` | Broken down on the runway. Nobody knows for how long |
| `vacated` | `{ kind: 'vacated', flight: 'Pebble 412', runway: '27' }` | Off the runway, after a landing or after a take-off that was taken back |
| `at-line` | `{ kind: 'at-line', flight: 'Teapot 88', runway: '15' }` | Waiting at the line |
| `rolling` | `{ kind: 'rolling', flight: 'Teapot 88', runway: '15' }` | Its moment |
| `airborne` | `{ kind: 'airborne', flight: 'Teapot 88', runway: '15' }` | Off the runway |
| `new-slot` | `{ kind: 'new-slot', flight: 'Teapot 88', from: 4800 }` | It missed its slot. The new one has no end |
| `wind` | `{ kind: 'wind', from: 280, knots: 12 }` | At the start, and at every change |
| `runway` | `{ kind: 'runway', strip: 'long', open: false, reason: 'snowplow', seconds: 600 }` | At the start, and at every change. `seconds` is how long they expect it to stay closed |

A plane with a dead radio sends nothing on the radio, and no `fuel`, `in-hold` or `on-final`. Its positions still come, and the tower still sees it land, stop and leave the runway.

## What the tower can count on

- A read-back comes 3 to 8 seconds after the command. After 10 seconds without one, the plane did not hear.
- No plane misses or misunderstands two calls in a row, unless its radio is dead.
- In the 5 seconds after a read-back (or any other answer) the pilot is still listening: whatever the tower says to him then is heard and understood.
- After a read-back the pilot waits 6 seconds before he follows an `approach`, a `line` or a `take-off`.
- Another plane answers only if its call sign sounds like the right one and if it could do the thing itself. The right plane has then heard nothing.

## What the tower cannot know

- Which command was lost, until no read-back comes. Whether a radio is dead: nobody reports that.
- How fast exactly a pilot flies (up to 3 percent off the table), before the first position.
- Whether a crew is ready, before it is told to go.
- How much fuel is left between two reports, or that a plane uses more than a minute of fuel in a minute.
- How long a broken-down plane will stand, when a runway will really open, and what the wind will do.

All of this is in the day file. A tower must not read the day file.

## The record

`run` returns everything that happened: `day`, `end`, `unfinished`, `events` and `tracks`. It is enough to draw the day and to judge it by [rules.md](rules.md).

- `events` are in the order in which they happened, each with its second `t`. What is true: `called`, `leaves-hold`, `on-final`, `threshold` (landed, with its fuel), `crossing`, `stopped`, `vacated`, `at-line`, `enters`, `rolls`, `airborne`, `around` (the pilot decides), `over` (over the threshold, going around), `broke-off` (early, no moment), `in-hold`, `emergency`, `silent`, `slot-missed`, `ran-dry`, `wind`, `closed`, `opened`. What was said: `said` (each command), `missed` (nobody heard it), `misheard` (by whom, as what). What the tower heard: `heard`, with the whole report, positions left out.
- `tracks` has for each plane rows of `[time, x, y, minutes of fuel]`, one every 5 seconds from the first call. For departures the fuel is -1. A parked plane keeps only its first and last row.
- The moments of rules.md are the events `threshold`, `rolls` and `over`.

`run.ts` prints the plain numbers. It does not check whether a rule was broken.
