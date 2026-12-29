# Plan

## The first version

**Two parts that do not trust each other.** One part is clever: it decides who fetches what and which way, and it may be wrong. The other part is a doorkeeper, and it is small. Nothing goes to a robot that has not gone past the doorkeeper. If the clever part has a bad day, robots stand still. They never crash.

**The doorkeeper has one rule: a cell belongs to one robot.** Before a robot is told to drive over a cell, the cell has to be given to it, and a cell is given only if it belongs to nobody. It comes back when we **hear** that the robot has left it. Not when we think so, not when the time is up. A robot that is late, that did not hear us, or that is dead simply keeps its cells. So "two in one cell" and "two that change places" cannot be planned wrong. They cannot be said.

It asks three more questions: is there a shelf in the way of a robot that carries one? Will the battery still be above zero when the whole list has been done, with every turn counted? And is the aisle closed by a person?

**The clever part plans in time and not only in space.** For each robot, in an order, it looks for a way through the grid and through the next steps, around the ways that have already been taken. Two robots never meet nose to nose, because the second one sees that the first one will be there, and waits before the aisle or goes around. When the world changes, all ways are made again. Only what a robot has already been told stays.

**It tells each robot only a little.** A list may hold twelve things. If we give all twelve, a lost command or a box means that many cells belong to somebody who does not need them. If we give one, a robot stands still after every step, because the radio needs its time. So: a few, always enough for the time that a lost command takes.

**Who fetches what.** The orders that can still make it come first, by how little time they have left. One that cannot make it any more is said at once and goes to the end of the line. Two orders for one shelf are one trip. A shelf that is wanted often does not go back to the far end of the hall.

**Batteries.** A trip begins only if there is enough for the trip, the way to a charger and a reserve. Whoever has nothing to do charges, or goes under a shelf.

**A dead one.** More than twelve steps of silence is dead, and nothing less is. Then Tobias is called by name, its cells stay taken, and the others drive around it.

**Every robot has a sentence.** "T4 waits for T2, at the door." The doorkeeper knows who has the cell, so the sentence is true and not a guess.

## How we know

1. **Our own referee,** from the rules page, that has not seen the steering. It reads the record of a day and says what was broken. It has to find the mistakes of steerings that are bad on purpose.
2. **Made-up days by the hundred,** with everything that the rules allow: more boxes, more dead ones, a worse radio, empty batteries in the morning. We look at the worst one.
3. **The doorkeeper alone,** against a clever part that is replaced by dice. It asks for nonsense all day long. There must be no crash.
4. **Winnie's Saturday:** two in one aisle, nose to nose, and a third and a fourth behind them. And somebody pushes one with the hip.
5. The hidden exam, at the end, once.

## What we measure

1. Crashes, swaps, shelves, flat batteries. The only good number is zero.
2. Orders packed in time.
3. Orders that did not make it: said, and how many steps before; or never said.
4. Said, and then packed after all.
5. Calls for nothing.
6. How long anybody stands where nobody should stand.

All of it next to the steering that moves one robot at a time, which came with the warehouse. And with four robots more and four fewer, for the people who wanted to sell her four.

## What we leave out

People in the aisles: the floor has no eye for them, and neither have we. The van, because no order says if it is meant for it. Pell's paper, until we have it. And anything that learns.

## The time

Ten minutes for this plan and its attack, five for the page and the design, half an hour for the build. If the ways in time do not work after fifteen minutes, we fall back to one-way streets: every aisle gets a direction, and nobody can meet nose to nose.

## Eight objections, and what we did with them

A separate agent attacked the plan. It did not argue. It ran small pieces of the plan on the floor and looked at what happened. All eight were right.

### 1. The doorkeeper crashes two robots at an ordinary shelf

> Shelves are fetched from an aisle, so the list visits the same aisle cell twice: aisle, shelf, lift, aisle. The report says "left 4,5", so the doorkeeper frees 4,5, although it is still on R1's list. R2 is given 4,5. Crash in step 9.

**Changed:** this was our safest sentence. "It comes back when we hear that the robot has left it" is not enough. A cell comes back when it is nowhere in the rest of the list any more, and the list includes what we have said and not heard back yet.

### 2. Every table is a dead end, and we would shut the packed one in

> All 12 tables on the five maps have exactly one neighbor cell. A packed robot has no deadline any more, so the next one is planned first. Then the packed one has no way. Planning again gives the same answer every time.

**Changed:** whoever stands in a dead end is planned first, whatever its order says. And whoever has found no way is planned first the next time. (We measured both in step 5. The first one is worth 12 orders of 100, the second one nothing, and it is gone.)

### 3. Some cells never come back

> R1 gets 8 cells and breaks. It is restarted, with an empty list. In step 200 it still owns four of them. After "taken away" the robot never speaks again, and its shelf stands alone in the aisle.

**Changed:** three more ways in which a cell comes back: a stop that was heard, a person who has restarted the robot, a person who has taken it away. A shelf that stands alone in an aisle is a job of its own, and nobody with a shelf can pass it until then. One thing we did not take over: that the cells of a silent robot may be given away before the visit, because silence proves that it is broken. It does, here. We keep them until a person has looked. It is four cells for a minute or two.

### 4. "Nose to nose" cannot happen only if everybody is on time

> The planner may let B enter in the step in which A leaves. The doorkeeper waits for the report, so B enters 1 to 3 steps later. Every handover makes the time plan wrong. A steering that never moves would pass the test with the dice.

**Changed:** the ways are made again in every step, from where everybody really is, and between two robots in one cell there is always a gap, so circles cannot be planned. The test with the dice gets a second half: nobody waits for long without a cause from outside.

### 5. "Said at once" can never give her five minutes

> "Can still make it" flips only when the time left is less than one trip. The longest ideal trip is 107 steps. None reaches 150, so every such warning comes with less than five minutes left, by construction. Late orders come from queues, not from distance.

**Changed:** the best objection of the eight. We do not ask if this order can still be fetched. We go through the whole line, with all robots, whenever something changes, and see who will be left over at the end of it. And 27 of the 199 orders in the five days are given less than 150 steps before they are due. There her hour, and even her five minutes, are impossible. We count them apart.

### 6. The push with the hip is in the story and not in the plan

> Its own report repeats the wrong cell, so no report can show the push. "Ours must notice when it is not" cannot be kept.

**Changed:** true, and the sentence in step 1 was a promise that nobody can keep. What we can do: a button, "I have pushed R4". Then it stops, everybody near it stops, and nobody gets a cell around it until somebody says that it stands where it stood. Between the push and the button, nothing protects it. That goes on Winnie's page.

### 7. Above zero is not enough

> Battery 9, a list of 8 cells: the doorkeeper says yes. It ends with 1 unit in the mouth of P1. A person who is called finds nothing wrong. The table is shut for the rest of the day.

**Changed:** the doorkeeper asks if there is still enough to reach a charger after this list, with the shelf, with the turns, and with a detour. If not, it lets the robot only go nearer to one. Chargers are booked, and whoever is full leaves.

### 8. The way out does not work either

> Storage and packing are joined by two cells, so one-way means one door in and one door out. A pallet shuts one of them from step 180 to 340. For 160 steps one direction does not exist.

**Changed:** no one-way streets. If we need a way out, it is this: in each narrow piece only one robot at a time. And a box in a door is a reason to call Tobias at once.

It also had a trick: the floor never loses more than two commands in a row, so if we say everything three times at once, one of them is always heard. That is a rule of this game and not of any radio. We do the honest version: each command has a number, and we say it again in every step until it is heard. A robot that has heard it already refuses it, and nothing happens.
