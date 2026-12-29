# Design

## The two parts

```
 reports ──►  sight  ──►  work  ──►  ways  ──►  keeper  ──► commands
              what we     who does   which      may this
              have heard  what       cells,     cell be
                                     when       given?
```

Everything to the left of the keeper may be wrong and costs time. Only the keeper can cost a shelf. So it is small, it knows nothing of orders, and it is tested alone, against dice.

## The data

| Thing | What it is | Why like this |
|---|---|---|
| list | for each robot: all things we have said since its last restart, with their numbers | from `heard` and `left` of the newest report one knows exactly which of them are done. A cell can be on it twice |
| cell | who has it, or nobody | derived from the lists in every step and never kept. So it cannot be forgotten, and it cannot get lost |
| shelf | in a cell, or on a robot | a shelf whose lift has been said belongs to nobody else, but it is a wall until the lift is heard |
| closing | its cells, who said so (a person or a robot's eye), why, and when somebody last looked | two of them can lie over one cell. It is open when none does any more. The word of a person holds until a person takes it back |
| trip | robot, shelf, orders, and where it is: fetch, bring, pack, back | an order belongs to one trip or to none |
| line | all open orders with the step in which each would be packed | worked out anew when something changes. It says who fetches what, and who is left over |
| reason | for each robot one sentence, with a name or a cell in it | it comes from the part that has said no |

## The five questions of the keeper

A cell is added to a robot's list only if all of them are answered with yes:

1. Does it belong to nobody else? All cells on another list count, heard or not, and the cell in which that robot stands.
2. With a shelf on the back: is there no other shelf in it, and none on its way there?
3. Is it open, as far as anybody has said?
4. After the whole list, is there still enough battery to get to a charger, with the turns, with this load, and a third more? If not: is this cell at least nearer to one?
5. Is nobody pressing the button near it?

If the answer is no, it says who or what is in the way. That is the sentence on the page.

## How a way is found

A search through cell, direction and step, forty steps deep. The far part is not searched but known: for each goal the shortest way from everywhere, with turns, is worked out once. Two robots may use one cell only with a gap between them, because the second one has to wait until the first one was heard.

One after the other, and the order matters:

1. who packs, and who is in a dead end: at a table, at a charger, between two boxes
2. who carries a shelf
3. who is on the way to one
4. and among those of one kind, whoever is nearest to its goal

If two or more stand for longer than 40 steps, they get turns: each of them goes before everybody else for a while. (The turns and the boxes came in step 8.)

Every way starts where the robot will be when it has done what it has already been told. This is done again in every step. Each robot hears only the next three cells.

## Who fetches what

The line is played through with all robots: the next one that is free takes the next order, in the order of their times. If one comes out late, the longest trip among those before it is taken out and goes to the end, because one long trip can cost two short ones. What is at the end is a sad one. It is said when it has been there twice in a row.

## Where it can break

| What goes wrong | What it does |
|---|---|
| A command is lost | says it again in every step until it is heard. Each has a number, twice does no harm |
| A report comes late, or after a newer one | only the newest counts |
| A box | the robot is told to stop, the cell is a wall, the ways are made again, and somebody is asked to take it away |
| An aisle is closed | a wall until a person says it is open. If nobody says anything for a long time, we ask |
| More than twelve steps of silence | dead. Tobias is called, once. Its cells stay taken |
| It is started again | it knows nothing. Its list is empty, its numbers begin at 1, and its trip goes on |
| It is taken away | its orders go back to the line. Its shelf is a job for somebody else |
| No way at all | it stands still and says why. If the table cannot be reached, it takes its shelf back |
| Low battery | no new trip. It books a charger |
| Somebody has pushed one | the button. Everybody near it stops, nobody gets a cell there |
| The day ends | no trip that cannot bring its shelf back, unless an order is still in time |

## What Winnie sees

Short lists in large print: **go and look** (a name, a robot, a place), **stands for more than a minute** (who, and why), and **the sad ones** (the order, how long there is still time, how late it would be, and which came back). If all are empty, one line: "All is well."

Below that, for everybody else, the floor from above, with the sentence of each robot.

## Files

`sight.ts` keeps what was heard. `keeper.ts` has the five questions. `ways.ts` searches. `work.ts` plays the line through. `steering.ts` puts them together, and is what the floor calls. `page.ts` is what Winnie reads. `judge.ts` is our own referee, from the rules page, and imports none of the others.
