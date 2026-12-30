# Review

A separate agent that had seen nothing of this got the folder and one sentence: on the first warm Saturday of spring, a woman will run her floor with this. It wrote its own days, its own halls, its own radio and its own referee, because it did not trust ours.

Its first line: **"I would not let her use it yet."** And then: "No robot crashed, swapped, hit a shelf or ran flat. But when one loaded robot dies and is taken away, the hall can jam for the rest of the day. That is April again."

It had tried more than 23,000 days. The doorkeeper had let nobody crash in any of them. Everything that follows is about standing still, and about saying things that are not so.

## What it found, most dangerous first

### 1. We had taken the wall away ourselves

A robot dies in front of a table and is taken away. Its shelf stands there alone. Another robot with a shelf stands in front of it and wants to go through, in every step, for ten minutes. There is free floor on both sides.

The search did not know that a lone shelf is a wall. **It had known it, until step 7.** There we broke the code on purpose, one line after the other, and no test noticed when this line was missing. So we said that it does nothing, and took it out.

It did something whenever the way around the shelf is just as long as the way through it. A test that nobody has written looks exactly like a line that nobody needs.

**Fixed.** The line is back, with a test that has a shelf on 20 cells and four ways past each of them.

### 2. "I have pushed R4", and everybody keeps away from the wrong place

The button closed the cells around the place where the robot stood at that moment. But it drives on for up to three more cells, until it hears the word "stop". The reviewer pressed 234 times. The robot stood somewhere else 189 times, and in 99 cases somebody drove right past it later.

And when a pushed robot was taken off the floor, its place stayed closed for the rest of the day. There was no button for that.

**Fixed.** The closed place goes with the robot. 231 presses later: nobody comes nearer than four cells.

### 3. It opened an aisle that a person had closed

This is the one "never" that Winnie had given us. Pell sweeps an aisle, and somebody spills water at its end. The water is gone, somebody says so, and the cell that both had closed was open again, with Pell in it.

It was rare, 19 of 4,402 days. **Fixed:** each closing is kept by itself, and a cell is open when nobody holds it closed any more.

### 4. Halls that we had never seen

All our tables lie alone. The reviewer drew 400 halls of its own, with tables next to each other, next to a charger, and at the edge of the map. There robots stood nose to nose for 764 steps, on quiet days.

One reason was a plain mistake: we looked at the cell on the left, and at the edge of the map this is the last cell of the row above. Another one was a dance. A robot had just arrived at the table, another one on the charger next to it was allowed to choose first, and so they took turns. For ever, very politely.

**Fixed, nearly.** Whoever packs stays where it is. A robot that is low may drive around somebody to get to its charger. And whoever has stood for 40 steps gets a turn to go before everybody else, one after the other.

| 400 halls that we had not made | Before | After |
|---|---|---|
| Orders in time | 6,129 of 9,158 | 6,650 |
| Days on which somebody stood for more than 100 steps | 40 | 8 |

Eight are left. These halls are crowded, with a robot for every twelve cells of the floor. With twenty cells for each, it is one day of 200.

### 5. A free robot that could not say yes

Whoever had nothing to do drove to a charger, and there was always one more step on its list. "Can you begin now?" No, I am driving. It was asked again three cells later. Then it drove back through the whole hall.

**Fixed.** One of 100 orders more is in time.

### 6. The telephone

On her own Saturday we had told Winnie five times that an order will not make it. All five were in time.

We had measured this, and written "7 of 100 orders". That is true, and it hides the number that matters to her: **of the customers that she calls on a quiet day, more than one in four gets the seeds in time after all.** (That is the average of five halls. In her own it is more than half, see [question 7](10-defend.md).) And where five minutes of notice were possible, she got them half of the time, and not always, as the one page says.

**Not fixed.** We tried to wait longer, to be bolder, to be more careful. Each of them only moves the mistake from one side to the other. The line changes with each new order, and nobody knows the next one. What we could do is say how close it is: "O59 would be a minute late". If an order looks less than 40 seconds late, 46 of 100 come in time after all. If it looks more than five minutes late, 15 do. She can call the sure ones first.

### 7. Tobias walks too much

We had counted 531 walks for nothing. There were 699 more at whose end somebody said: yes, this is still closed. We had not counted those at all. And 234 of them went to the same place again within minutes, because we did not write the answer down.

**Fixed, but not gone.** The answer is written down and holds for 200 steps, and one walk is enough for all the cells of one wet floor. On the same days there are 470 walks for nothing now, and 451 that end with "yes, still closed". The rest of it is Pell's piece of paper.

### 8. The page

- It showed the five oldest sad ones "and 16 more". Of 1,973 orders that missed their time, 1,222 were never on it while there was still time. Now the next four are there with their time, and all others with their names.
- "All is well", while a pushed robot stood in the aisle. "Charges", for a robot that was on its way there. "Stands at P2 until O53 is packed", and O53 was for another table. "R3 has driven into R1", above a table with "Crashed: 0".
- The first question that Winnie asks in the morning is whether one is stuck. The page never named one.

**Fixed.** What stands on the page is a part of its own now, without a screen, so a test can read it. That found one more: Tobias had looked and said "still closed", and for two minutes the page went on asking him to look. And another test takes each sentence of each robot in each step of ten days, and asks if it is true.

### 9. Promised, and not there

The list of cells where nobody may stand, for the green door. An answer to "who will look after this in a year?", or at least the open question. Both are there now, the first one in the code and the second one on the [one page](03-one-page.md).

## The tests

The reviewer broke the code in 24 places. 15 of them went past our tests, 13 of which mattered. Our own list had said 53 of 53. After this step it had 99, and at the end 127.
