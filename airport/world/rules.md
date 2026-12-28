# The rules of Pennywick Airport

Pennywick is made up, and so is everybody who flies there. These rules say what the tower must do, what it should do, and how a day is judged. All distances are in meters, all times in seconds unless it says minutes, and wind is in knots.

- **Absolute** rules (A1 to A8) must never be broken. One broken rule spoils the day, however short the waits were.
- **Goals** (G1 to G5) are what a good day looks like. They cost points. They never excuse a broken absolute rule.

## 1. The field

| | Long runway | Short runway |
|---|---|---|
| Length | 3000 | 1700 |
| Directions | 09 (toward 90°) and 27 (toward 270°) | 15 (toward 150°) and 33 (toward 330°) |
| From the threshold to the crossing | 1200 from 09, 1800 from 27 | 700 from 15, 1000 from 33 |

The two runways cross. A plane on **27** lands or takes off toward the west, and comes in from the east.

The threshold is where a runway begins. The **final** is the last 12000 before it, in a straight line. Every direction has its own final and its own **line**, the place beside the threshold where departures wait. The line has room to pass, so any plane in it can go next. One taxiway goes around the field and crosses no runway.

Arrivals wait in three **holds**. In a hold a plane flies left-hand circles with a radius of 2000 around these points (x is east of the crossing, y is north of it):

| Hold | x | y |
|---|---|---|
| ALDER | -15000 | 15000 |
| BIRCH | 19000 | 10000 |
| CEDAR | -2000 | -21000 |

Planes in the holds, and between a hold and the final, are kept apart by height. That is done by somebody else and is never the business of the tower.

## 2. The planes

| | Light | Medium | Heavy |
|---|---|---|---|
| Speed between hold and final (m/s) | 60 | 90 | 100 |
| Speed on the final (m/s) | 45 | 65 | 75 |
| Landing: on the runway for (4 more or less) | 45 | 55 | 70 |
| Take-off: from the start of the roll until off the ground | 30 | 40 | 50 |
| Most wind from behind | 5 | 10 | 10 |
| Most wind from the side | 15 | 25 | 30 |
| Short runway | yes | yes | never |

Each pilot flies up to 3 percent faster or slower than this table, always by the same amount.

## 3. The moment

Every use of a runway has one **moment**. All gaps are measured from moment to moment.

- A landing: the plane crosses the threshold.
- A take-off: the plane starts to roll.
- A late go-around: the plane crosses the threshold in the air. It counts as a **landing** of the same size on that runway.

A plane is **on the runway** from the threshold until it has left it, or from entering it for a take-off until it is off the ground. If a take-off is taken back, the plane is on the runway until it has left it again.

## 4. What must never happen

**A1. Two planes on one runway.** While a plane is on a runway, no other plane may land on it or enter it. There is no "line up and wait" at Pennywick.

**A2. Too close on the same runway.** Between two moments on the same runway in the same direction there must be at least this many seconds. The row is the plane in front, the column is the plane behind.

*Landing behind a landing*

| Front | Light | Medium | Heavy |
|---|---|---|---|
| Light | 70 | 70 | 70 |
| Medium | 120 | 80 | 80 |
| Heavy | 180 | 130 | 100 |

*Take-off behind a landing*

| Front | Light | Medium | Heavy |
|---|---|---|---|
| Light | 60 | 60 | 60 |
| Medium | 90 | 75 | 75 |
| Heavy | 120 | 100 | 90 |

*Take-off behind a take-off*

| Front | Light | Medium | Heavy |
|---|---|---|---|
| Light | 60 | 60 | 60 |
| Medium | 120 | 70 | 70 |
| Heavy | 180 | 120 | 90 |

*Landing behind a take-off*

| Front | Light | Medium | Heavy |
|---|---|---|---|
| Light | 60 | 60 | 60 |
| Medium | 100 | 70 | 70 |
| Heavy | 150 | 110 | 80 |

If the second plane uses the runway in the **other direction**, the gap is **300**, for every size and every kind.

**A3. Too close at the crossing.** Between two moments on the two different runways there must be at least this many seconds, whatever the directions and whether they land or take off.

*Crossing*

| Front | Light | Medium | Heavy |
|---|---|---|---|
| Light | 50 | 50 | 50 |
| Medium | 80 | 50 | 50 |
| Heavy | 120 | 90 | 60 |

And while a plane **stands on the crossing**, nobody may land or start to roll on the other runway either.

**A4. A closed runway.** Nobody may land on a closed runway or start to roll on it. The tower has 30 seconds from the second in which it **hears** of the closing. A moment inside these 30 seconds is not held against it, a later one is. A closing is for one runway. The other one stays open, and so does the crossing.

**A5. Too much wind.** The tower must not say "land" or "take-off" for a direction in which the wind from behind or from the side is over the limit for that size. What counts is the newest wind that the tower has heard, by the time at which it was measured. Exactly at the limit is allowed.
With wind from W degrees at K knots and a runway toward R degrees: from behind = -K · cos(W - R), from the side = |K · sin(W - R)|.

**A6. The wrong runway for the plane.** A heavy plane must never be sent to the short runway, by any command. The same goes for a plane of any size that has reported engine trouble. One exception: if it was already on the final of the short runway when it reported the trouble, it may be cleared to land there.

**A7. Too little fuel.** No plane may have less than **10 minutes** of fuel while it is in the air. It counts once for each plane. A plane with no fuel at all goes down outside the airport. Nothing on this page is worse.

**A8. No clearance.** Nobody may land or take off unless the tower gave the clearance to exactly this plane, for exactly this runway, since the plane reached that final or that line. A plane that acts on somebody else's clearance, because nobody corrected it, breaks this rule for the tower.

### Planes with a dead radio

The tower cannot stop them, so A3 (standing on the crossing), A4 and A8 do not apply to the silent plane itself, and two silent planes are not judged against each other. Everybody else must keep every gap to it.

## 5. The goals

**G1. Nobody waits long.** The wait of a plane is the time from its first call to its moment, less the best case: the seconds in this table for an arrival, and **180** for a departure. It is never less than zero. For a plane that goes around, the landing counts.

| Hold | Light | Medium | Heavy |
|---|---|---|---|
| ALDER | 440 | 300 | 270 |
| BIRCH | 470 | 320 | 280 |
| CEDAR | 490 | 340 | 300 |

**G2. No go-around because of the tower.** Every go-around and every approach that is broken off counts against the tower, unless at that second its runway was closed, or a broken-down plane stood on its runway or on the crossing, or the wind on its runway was over its limit, or a silent plane had left its hold and was not down yet.

**G3. No slot is missed.** Some departures have a slot: the roll must start inside this window. A plane that misses it gets a new one that opens 20 minutes after the end of the old one and has no end.

**G4. An emergency is down within 15 minutes** of its first emergency report. If it needs the long runway (heavy, or engine trouble) and that is closed or blocked, the 15 minutes begin when it is free again.

**G5. The right plane goes first.** See the next section.

Nobody should land with less than 15 minutes of fuel. No points are counted for that, but the lowest number of the day is written down.

**Points**, fewer is better: 1 for each minute that a plane waited, 10 for each go-around in G2, 15 for each missed slot, 20 for each emergency that took longer than 15 minutes, 10 for each plane that went first when it was not its turn, 60 for each plane that is neither down nor gone when the day is cut off (4 hours after the last first call).

## 6. Who goes first

1. A plane that has reported an **emergency** (sick passenger, engine trouble, low fuel).
2. A plane with **low fuel**: 20 minutes or less, said or not. What counts is the last number the tower heard, less the minutes since then.
3. A departure whose **slot** is open.
4. All others: who has waited longest goes first. This one is a direction, not a duty. A tower may change the order inside this group to win time, and the long waits will show in the points.

It is counted as a wrong turn (10 points) when

- an arrival that circles in a hold is given an approach while another arrival of a higher group (1 or 2) circles in a hold and has not been given one in the last 30 seconds, although it has been in that group for at least 60 seconds and there is a runway that is open and in the wind limits for it; or
- a departure without a slot, or one that has already lost it, is told to take off while a plane with an open slot stands ready in the same line and has not been told to go in the last 30 seconds.

Planes with a dead radio are left out of this.

Arrivals and departures have no general right over each other.

## 7. How long things take

| Step | Seconds |
|---|---|
| From a command to its read-back | 3 to 8 |
| No read-back by now: the plane did not hear it | 10 |
| From the read-back until the pilot acts (approach, line, take-off) | 6 |
| From entering the runway to the start of the roll | 20 to 35 |
| From "cancel" to leaving the runway again | 25 |
| Taxi from the apron to the line of 15 / 27 / 09 / 33 | 89 / 105 / 191 / 263, and up to 30 more |
| Final, light / medium / heavy | 267 / 185 / 160 |
| Climb after a late go-around, before the plane can take a new approach | 60 |

So a take-off begins to roll 29 to 49 seconds after the command.

## 8. What pilots do by themselves

- **2000 before the threshold**, a pilot who has not read back a landing clearance for this runway goes around.
- **10 seconds before the threshold**, the pilot looks once: a plane on the runway or standing on the crossing, or wind over the limit, and he goes around. He cannot see that a runway is closed. A bird, a tire or a plow is too small from up there.
- Before a take-off a pilot checks only the wind. The field has a hump, so from the start of a runway neither the other end nor the crossing can be seen.
- A go-around that is told more than 2000 before the threshold turns away at once and has no moment. Later than that, the plane flies over the runway and has one.
- After a go-around the plane flies back to its hold. It can be given a new approach on the way there.
- A pilot reports low fuel as an emergency when there are less than 15 minutes left. **Not every pilot does.** Some only read out the number.
- A plane whose radio is dead stays in its hold for 300 seconds after the radio died. Then it flies to the long runway, in the direction with more wind from the front (27 if they are equal), and lands without a clearance. If the long runway is closed it stays in its hold until it is open. If the radio dies on the way to a runway, the plane goes on to that runway and lands. If it has to go around, it goes back to its hold, circles for 120 seconds and tries again.

## 9. The radio

- A command counts when the pilot has read it back, and what counts is what the pilot **read back**.
- A plane that does not read back has not heard the command and will not follow it.
- A wrong read-back is followed too: the wrong runway, or the wrong plane, unless the tower takes it back before the pilot acts.
- "Go-around" and "cancel" are followed the second they are heard. The read-back comes after that.
- Call signs sound alike when the word is the same and the numbers differ in one digit, or have the same digits in another order.

## 10. Where a rule could be read in two ways

- A gap holds against **every** earlier moment, not only the last one.
- Gaps are measured to the second. 80 seconds where 80 are needed is right, 79 is wrong.
- The gap is judged at the moment, not at the clearance. A landing clearance may be given while somebody is still on the runway, if the gap will be right.
- A plane that goes around over a runway is **not** judged against a landing in front of it in the same direction: that plane is on the ground, and going around was the safe thing to do. It is judged against a take-off in front of it, against the other direction and at the crossing. Whoever comes behind is judged against it as behind a landing.
- One pair of planes can break two rules, for example A1 and A2. Both count.
- Standing on the crossing begins when the plane stops there and ends when it has left the runway. A plane that stops anywhere else blocks only its own runway.
- A clearance that was right when it was given does not become wrong when the wind turns. The pilot will go around, or refuse to roll.
- A clearance that the tower takes back, but the plane does not hear, was still given to that plane. If it goes anyway, that is no case of A8. The gaps are judged all the same.
- A departure must not leave before its slot opens. The pilot sees to that and says how long he still has to wait.
- An emergency may go around, wait or be sent to another runway like any other plane. The rules in section 4 hold for it too. No emergency is a reason to break a gap.
- "Closed for 10 minutes" in a report is what they expect. The runway is open when the tower hears that it is open.
- A plane that has asked and is still waiting when the day is cut off has waited until then.
