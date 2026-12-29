# Wrenfield House

A small boarding house for old and sick animals. One person is there at night. Things have to happen later, at the right minute: insulin, a heat lamp, the feeder, water, the door to the yard, a text to an owner, an invoice on the first of the month. Today this is a paper list on the fridge and the alarm of a phone.

This folder holds the machines of the house, the rules, three nights and a very simple scheduler. The house and everybody in it are made up.

| File | What it is |
|---|---|
| [contract.md](contract.md) | How the house talks to a scheduler: commands, settings, what it has to live with |
| [rules.md](rules.md) | What must never happen, how late is late, and the two days on which the clock is changed |
| [types.ts](types.ts) | The shapes: a job, the list, a line of the diary |
| [clock.ts](clock.ts) | The clock of the house. It can run faster |
| [hands/](hands/) | The machines, one small program each. What they share is in [machine.ts](machine.ts) |
| [fridge.ts](fridge.ts) | A scheduler with timers in memory and a file that is written now and then |
| [jobs/](jobs/) | Three nights: a quiet one, a busy one, and the one on which the clock jumps |
| [try-night.ts](try-night.ts) | Plays a night with a scheduler and prints the diary |

## Try it

Node 24 or newer, nothing to install. From the folder above this one:

```sh
node world/try-night.ts quiet-night                              # with fridge.ts, takes about a minute
node world/try-night.ts busy-night path/to/my-scheduler.ts       # with yours
node world/try-night.ts clock-night path/to/my-scheduler.ts --speed 300
node --test "world/test/*.test.ts"
```

Nobody is killed or started twice in these nights, and nobody judges them. A program needs a moment of real time to start, so at 600 times the speed everything looks half a minute late.

One machine alone:

```sh
HOUSE_DIARY=/tmp/diary.jsonl node world/hands/lamp.ts pen-2 on --for 2027-03-13T04:15:00Z
```

## The machines

Seconds are seconds in the house.

| Machine | Arguments | Acts after | Answers after that | On a bad day |
|---|---|---|---|---|
| `dispenser` | `Biscuit 3`: animal, units | 4 to 8 s | 18 to 28 s, it counts its stock first | The tray is not ready: it gives nothing and says 4 |
| `feeder` | `Biscuit 140`: bowl, grams | 10 to 18 s | 3 to 6 s | It breaks off and says 7, before or after it has filled the bowl |
| `pump` | `trough-1 12`: trough, liters | 5 to 10 s | 12 to 20 s | It hangs and never ends, before or after the water has run. It does not react to `SIGTERM` |
| `lamp` | `pen-2 on`, `pen-2 off` | 1 to 2 s | 1 to 2 s | It does nothing and says 4 |
| `door` | `yard open`, `yard close` | 15 to 25 s | 1 to 2 s | Something stands in the way: it stays as it is and says 4 |
| `text` | `"Odette Lindqvist" "Juniper is fine"`: owner, words | 1 to 3 s | 1 to 3 s | The text is out, the line drops, and it says 7 |
| `invoice` | `"Harlan Pruitt" 640`: owner, dollars | 2 to 5 s | 1 to 4 s | It breaks off and says 7, before or after it has mailed the invoice |

- A machine that works has answered after a minute. One that has not answered after two minutes hangs, and somebody has to stop it.
- Each machine can do several things at the same time, for example a dose for each of three animals.
- `invoice` also takes `--key <key>`, with any text as the key. It remembers for good which keys it has mailed. With such a key it mails nothing and says 9.
- `feeder asked <bowl> --for <moment>` moves nothing. It prints `{"did":true}` if this bowl was filled for this moment up to now, or `{"did":false}`, and says 0. No other machine can be asked.

What the numbers mean is in [contract.md](contract.md#the-machines).

**Bad days.** Without `HOUSE_SEED` there are none. With it, the mood of a machine depends on the seed, on its arguments, on the moment after `--for`, and on how many times it was started with exactly these before. So the same run can be repeated. After three bad tries for the same thing, a machine works.

The machines remember what they need in a folder next to the diary. For a fresh start, take a new path for `HOUSE_DIARY` and a new folder for `HOUSE_DATA`.

## The clock

`HOUSE_CLOCK` says at which real moment it was what time in the house, and how fast time goes by there. In code:

```ts
import { clockAt, now, realMs } from './world/clock.ts';
clockAt('2027-03-13T12:55:00Z', 60);   // a value for HOUSE_CLOCK: it is 12:55 UTC now, and a minute takes a second
now();                                 // like Date.now(), but in the house
realMs(60_000);                        // how many real milliseconds a minute takes
```
