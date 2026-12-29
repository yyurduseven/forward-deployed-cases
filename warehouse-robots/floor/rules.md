# The rules of the floor

Quillbeck Seeds sends seeds by mail. The packets lie on shelves. Slow robots drive under a shelf, lift it, carry it to a packing table, wait until the packer has taken what she needs, and carry it back. People walk on the same floor. One computer steers all robots by radio.

Time goes in **steps**. One step is 2 seconds. In one step all robots act at the same time.

## The grid

The floor is a grid of cells, one meter by one meter. A cell is named by `x, y`: `0, 0` is the top left corner, `x` grows to the right, `y` grows downward.

| Letter | Cell | Robot without a shelf | Robot with a shelf |
|---|---|---|---|
| `#` | Wall | no | no |
| `.` | Aisle | yes | yes |
| `S` | Shelf place, with a shelf on it in the morning | yes, it fits under the shelf | only while no shelf stands there |
| `s` | Shelf place, empty in the morning | the same | the same |
| `P` | Packing table: here the robot stands with the shelf | yes | yes |
| `C` | Charging place | yes | yes |

A robot drives to the next cell up, down, left or right, never diagonally and never backward.

## What a robot can do

| | Steps | Battery, without a shelf | Battery, with a shelf |
|---|---|---|---|
| Drive one cell forward | 1 | 1 | 2 |
| Turn a quarter | 1 | 1 | 2 |
| Lift the shelf above it | 2 | 1 for each step | |
| Put the shelf down | 2 | | 1 for each step |
| Stand still | as long as you like | 0 | 0 |

- It can lift a shelf wherever one stands. It carries one shelf at a time.
- It can put a shelf down only on a shelf place where no other shelf stands. It does not have to be the old place.
- It turns by itself when the next cell is not in front of it. A half turn is two quarter turns.
- A robot may drive into a cell in the same step in which another robot leaves it.

## Batteries

A full battery has 500 units. A robot that stands on a charging place and has nothing to do gets 5 units in each step, with or without a shelf on its back. At 0 units it stops where it is, for good.

## Orders

An order names one shelf, one table, and the step by which it is promised. The orders come in during the day.

- The packer begins in the step after the shelf has come to her table, and needs 8 steps for each order. She takes the order that is promised first.
- If several open orders want this shelf at this table, she packs them one after the other.
- If the shelf leaves before she is done, she has to begin that order again.
- An order is in time if it is packed in the promised step or before.
- If an order will not be packed, somebody has to say so before the promised time, so that the customer can be called. An order that was said to be impossible may still be packed.

## Blocked cells

People leave boxes in the aisles, and they close aisles to sweep. No robot can drive into a blocked cell. The steering finds out in only two ways:

- a robot stands right before the cell, facing it, and wants to drive in; its eye sees that something is there;
- a person reports it. Not everybody does.

A blocked cell can become free again at any time. Sometimes a person reports that, too, and sometimes nobody does. A robot that waits before the cell sees it and goes on. If a robot is in the cell when it is blocked, it can still leave. After that nobody gets in.

The eye looks for things on the floor. **It does not see other robots, and it does not see shelves.** Only the steering keeps robots apart.

## Breakdowns

A robot can stop working at any time and in any cell. It then says nothing, hears nothing and stays where it is, with its shelf. Nobody comes by himself.

## Calling a person

The steering can call a person to a robot or to a cell. The person is there 60 steps after the call.

- A broken robot is started again, if that helps. It stands in the same cell with the same shelf, has forgotten what it was told, and has the battery that it had.
- If it does not help, the person takes the robot away for the rest of the day. The person cannot move a shelf: if there was one on the robot, it now stands alone in that cell. Any robot can lift it there.
- A box in a blocked cell is taken away. A cell that is closed on purpose stays closed.
- If nothing is wrong, the person has come in vain.

## The radio

- A command reaches the robot in the next step, or it is lost. Never more than two commands in a row to one robot are lost, unless the robot is broken.
- What a robot says is never lost, but it can come one or two steps late. So a newer word can arrive before an older one.
- A robot says something after every step in which it did something or heard a command, and at least every 10 steps.
- People and packers are never late, except that people do not always report at once what they have seen.

## What must never happen

1. **Two robots in one cell.** Not even if one of them is broken.
2. **Two robots that change places** in one step.
3. **A robot with a shelf that drives into a cell where another shelf stands.**
4. **A robot that runs flat.**

The first three are crashes. Robots that crash stop for good, and only taking them away helps. A day on which one of the four happens is a bad day, whatever else was done. All four can always be avoided: a robot may stand still wherever it is, for as long as it has to, and that costs nothing.

## What is only counted

- orders packed in time, orders packed late, and by how many steps
- orders not packed: said before the promised time, said too late, or never said
- cells driven, with and without a shelf
- steps that working robots stand still in an aisle (`.`)
- shelves that are not on a shelf place at the end of the day
- calls in vain

The day ends after its last step. It ends earlier when every order is packed or was said to be impossible, every shelf is back on a shelf place, and no robot has anything left to do.
