# Break and fix

The days in step 6 were bad, but they were days for which this was made. So we left the rules of our own test, and tried things that nobody had thought of.

| | Crashes | What happened |
|---|---|---|
| Twenty robots in a hall for eight | 0 | some stood for 770 steps |
| Ten in the seed room, which is for four | 0 | 362 steps |
| A radio that swallows two commands of three | 0 | nothing moved any more: 7 of 100 orders in time |
| Half of all robots die | 0 | 56 of 100, and nobody stands for long |
| Everybody begins with a nearly empty battery | 0 | some never get to a charger |
| Five times as many orders | 0 | 17 of 100 in time. The rest is said |

**The doorkeeper let nobody crash, not once, on any of these days.** It is 124 lines, and it has never been the problem. Everything below is about standing still.

## 1. A radio that always lets the same one through

**What happened.** We say everything again in every step until it is heard. If three commands wait, we say one, two, three, one, two, three. Now take a radio that swallows two and lets one through. It lets number three through, every time. The robot refuses number three, because it has not heard number one. For the whole day.

It is the worst radio that the rules allow, and no real one is so regular. But two robots could stand like that for a while on any day, and nobody would know why.

**Fixed.** If the first command is not heard for five steps, it is said alone. 43 of 100 orders in time now, and not 7.

## 2. The doorkeeper and the polite robot

**What happened.** Ten robots at two doors. One with a low battery stands in a door. It wants to go to a charger, but four others with shelves come from there. It could step aside, one cell. The doorkeeper says no: that is not nearer to a charger, and the battery is too low for anything else. So everybody waits for the one that is not allowed to move. That was April, with our name on it.

**Fixed.** If somebody waits for a robot, it may step aside with less battery than we like, as long as the straight way to a charger is still in it. The doorkeeper has to know for this that somebody waits. It is the first thing that we had to tell it about the world outside.

## 3. The one that stands in the doorway

**What happened.** A robot lifts a shelf that stands between others. There is one way out, and in it stands another robot with a shelf that wants to put it down exactly there, as soon as the place is free. "After you." "No, after you."

The challenger had written this into its second objection, for tables, chargers "and for a robot under a shelf that it has just lifted". We had read the first two.

**The first repair was wrong.** Whoever stands between shelves always goes first: that cured it, and it cost two orders of a hundred on all other days. So it goes first only when it has stood there for fifteen steps. That costs nothing.

## 4. The hip

We have no rule for this one, because the warehouse that we got does not know it. On the screen it can be tried: press a robot, and push it.

If you press the button right away, everybody near it stops. **If you press it one second too late, the shelf falls.** We did, on the first try. The robot had three more cells in its head, and the third one was a shelf, one cell further than it thought.

We cannot repair that with software. A bumper would, or a mark on the floor under each cell that the robot reads. It is on Winnie's page, and on the list for the people who sell robots.

## What it still cannot do

- **Too many robots.** Sixteen in a hall for eight still work: with twice the orders, 75 of 100 are in time and not 84. We do not know a number from which on it is too many. We only know that nobody crashes.
- **A robot that is empty in the middle of the hall.** Nobody can carry it to a charger. If it begins the day with 12 units, and the nearest charger is farther than that, it stays there.
