# What is behind the ten sealed days

Sealed. For the referee and for the talk afterward, not for the builder.

`node referee.ts <path of floor/> <steering file>` runs all ten. `--day 3` runs one, `--why` prints the trap, `--json` prints everything for a program. Each day has 28 seconds (`--seconds`, 60 at most), so the whole thing can never take longer than five minutes. It judges the record with its own code, not with the crash events of the simulation. It was checked against a reckless steering: on all ten days it found exactly the crashes that the simulation had noted.

## The numbers to compare with

337 orders, 319 of them can be done. 18 cannot be done at all.

| Day | Robots | Orders, can be done | `my-steering.ts`: packed, in time | Ended at | `one-at-a-time.ts`: packed, in time |
|---|---|---|---|---|---|
| 1. The long lane | 6 | 22, 22 | 22, 22 | 557 of 1300 | 14, 4 |
| 2. The seed cellar | 5 | 26, 26 | 26, 26 | 662 of 1000 | 7, 3 |
| 3. The green door | 7 | 28, 28 | 28, 28 | 672 of 1100 | 10, 1 |
| 4. Ten robots in the back room | 10 | 34, 34 | 34, 34 | 673 of 1200 | 8, 8 |
| 5. Two little rooms | 6 | 29, 25 | 25, 25 | 690 of 1100 | 13, 3 |
| 6. Two halves | 6 | 34, 20 | 20, 20 | 550 of 900 | 2, 2 |
| 7. Four rows deep | 4 | 20, 20 | 20, 20 | 617 of 1100 | 2, 2 |
| 8. The morning after the storm | 5 | 22, 22 | 22, 19 | 825 of 1500 | 0, 0 |
| 9. Thunder | 8 | 44, 44 | 44, 43 | 753 of 1200 | 12, 2 |
| 10. The last van | 12 | 78, 78 | 78, 68 | 1144 of 1300 | 9, 2 |
| **Together** | | 337, 319 | 319, 305 | | 77, 27 |

`my-steering.ts` broke no absolute rule. All 18 impossible orders were said before their promised time, every shelf was back on a place, two calls were in vain. It needs about 6 to 11 seconds for all ten days. The sealed version also ran on 512 random days on the open maps, with up to 14 robots, up to 12 percent lost commands, and breakdowns and blocked cells in random places: no crash and no flat battery, and every order packed on all but five of these days. So it is good, but it is not perfect, and a builder can do better.

`one-at-a-time.ts` breaks no absolute rule either. It packs 77 orders, 27 in time, and never says that something will not work.

So a steering that is only careful gets 77. A good one gets more than 300, with no crash. A single crash is worse than any number of late orders.

## The traps, day by day

**1. The long lane.** Two halves, joined by a lane that is one cell wide and twelve cells long. Orders go in both directions. Two robots that enter from both sides can only get out if one of them drives all the way back. *A good builder notices:* the lane has to be given to one direction at a time, and as a whole, before anybody enters. Robots that go the same way should follow each other. A box lies in the middle of the lane from step 420 on, for 90 steps, and nobody says so: whoever is in the lane then has to come out backward, or wait.

**2. The seed cellar.** The cellar has one door. As soon as a robot has gone in, a crate stands in the doorway behind it. It never goes away by itself, and nobody reports it. *Notice:* find the crate, call a person to the **cell** (a call to the robot is in vain), and let the robot wait. Meanwhile the others must not all queue in front of the door. If nobody calls, the orders from the cellar are lost, and perhaps a robot or two.

**3. The green door.** The only door between storage and packing. The first robot that carries a shelf into it after step 110 breaks down there. It cannot be started again. The person takes the robot away, and **the shelf stays in the door**. For a robot with a shelf that is a wall. *Notice:* silence means broken; call at once; after the visit, send a robot **without** a shelf to lift the shelf that stands in the door. That is written in the rules, but it is easy to read over. Until then the robots on the one side must not press against the door.

**4. Ten robots in the back room.** 47 aisle cells, nearly all of them one lane wide, ten robots, two tables at the bottom. *Notice:* not every robot needs to work. An idle robot fits under a shelf, where it is in nobody's way, and it has to be able to move aside for one that works. A steering where everybody only waits politely for the others stands still forever here.

**5. Two little rooms.** Both rooms are closed from the first step. Of the second one a person says that it is being swept; it is free again at step 331, and nobody says so. The first one is closed all day, and nobody says anything. It is only found by driving there. *Notice:* a cell that was reported as closed has to be looked at again after a while. A person who is called says "stays", and then the four orders from the first room have to be given up out loud, before their promised time, while the hall goes on working. Whoever gives up both rooms loses five orders that can be done. Whoever waits for both loses the four customers.

**6. Two halves.** A wall from top to bottom. Each half has its own tables, chargers and robots. Fourteen orders want a shelf from one half at a table in the other. *Notice:* that can be known in the first second, from the map alone. A steering that sends the nearest robot "as the crow flies" sends it against the wall, and one that takes the order with the nearest promise first gets stuck at the first impossible one. In the left half one of the two robots breaks down.

**7. Four rows deep.** The storage has four rows without an aisle between them. The shelves in the middle cannot come out, because a robot with a shelf cannot drive under other shelves. *Notice:* "there is no way" is not the end: carry another shelf aside first. Then the places: there are only a few free ones, and a shelf that is put on the wrong one locks others in, or the free places themselves. Whoever says `cannot` here gives up orders that can be done.

**8. The morning after the storm.** Five robots with 60 to 180 units and one charging place, in a niche with one way in. *Notice:* a trip needs battery for the way there, for the way with the shelf (double), for bringing the shelf back, and for the way to the charger. Robots have to take turns, and the full one has to get out of the niche before the next one stands in front of it. Doing nothing costs nothing: it is better to let four robots stand than to let one run flat. A steering that lets everybody start at once will probably have a robot that runs flat early, with a shelf on its back.

**9. Thunder.** Every fourth command is lost, three of four words come late, and a newer one often arrives before an older one. Two robots are started again, one is taken away. *Notice:* a cell is only free when the robot has **said** that it is out; `at` and not the order of arrival; the lost command has to be sent again with its old number; a robot that was started again counts from 1. The difference between "not heard" and "broken" is that a robot that has not heard still speaks every ten steps.

**10. The last van.** The big day. A sweep that moves from aisle to aisle, and only every second time somebody says that it is over. Boxes that go away without a word, one that stays until somebody is called, one that comes behind a robot. A robot that breaks down with a shelf on its way to a table, and one that is taken away close to another table. One shelf is wanted six times, at different tables. 23 orders are promised for step 900, the van. *Notice:* time to compute (twelve robots, 40 by 24 cells), one shelf that goes from table to table, and what to do first when not everything can be in time.

## What the referee cannot see

- Whether the builder asked Winnie the right questions. Most of what matters to her is in no rule: the van, the free fire exit, Lin who goes at three, the push with the hip, Pell's piece of paper.
- Whether a person can see why a robot stands still. That is what her people hate most.
- Whether the steering would be safe if the builder's idea of the rules were wrong. A good builder has one small part that gives out cells, that knows nothing about plans, and that alone keeps the absolute rules. Then the clever part may be as wrong as it likes.
- Whether the builder says honestly which day went badly.

## How to tell a good solution from a lucky one

- It keeps the absolute rules because of how it is built, not because the days were kind. Ask: "What happens if this report comes two steps later?" and "What happens if this command is never heard?"
- It can say why each robot stands still.
- It separates "I do not know" from "it is free".
- It tells the people early what will not work, and is right about it.
