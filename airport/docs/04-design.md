# Design

## The data

| Thing | What it is | Why like this |
|---|---|---|
| plane | what we have heard: size, hold or line, place and speed with their second, fuel, what was said and what was read back | only reports go in. What we think and what we know should be two fields. It did not turn out that way, see question 6 in step 10 |
| use | one use of a runway: from when the plane may be on it, its moment as earliest and latest second, and until when | the moment alone hides that a departure stands on the runway half a minute before it rolls |
| board | all uses: past, on the way, reserved | there is one place in the program that knows the gaps, and everybody asks it |
| proposal | plane, word, runway, last second, reason | after its last second nobody can say yes to it |
| belief | wind, open runways, dead radios, each with the second in which it was true | a report that comes late must not overwrite a newer one |

## How a moment is worked out

**Arrival.** From the place in the circle at the second at which it will really leave (read-back 3 to 8 seconds, then 6), straight to the final at its own speed, then down the final. Its own speed is in every position report. In the hold this is right to about 5 seconds, on the way to 2, on the final to 1.

**Departure.** 29 to 49 seconds after the word "take-off". On the runway from second 9 on.

## The four questions that the board answers

1. Is there room for this use, if everything takes the earliest or the latest second?
2. What is the first moment at which there is room?
3. Do any two uses that are already on the way come too close now?
4. Is the runway really free? Only a plane that we have **heard** leaving is gone.

## The order

Every second: hear, correct what was read back wrongly, look for trouble, then plan. The plan puts everybody who waits on the board, one after the other, each at the first moment that is free on any runway it may use. The order is emergencies, low fuel, slots, then time of the first call. Then it tries to swap neighbors, and keeps a swap only if it saves more than a minute in total and moves nobody over half an hour. Only then does it look who has to be told something **now**.

Departures are on that board, too. That is how a hole is kept for them while the arrivals are still in the hold.

## Where it can break

| What goes wrong | What the system does |
|---|---|
| Nobody reads back | after 10 seconds the command does not exist. Work it out again, then say it again |
| The wrong plane, or the wrong runway | take it back in the same second. For five seconds it is certain to be heard |
| Two calls without an answer, or a fuel report that does not come | dead radio. Keep his runway free, in his direction, at his time |
| Two uses come too close | the plane that is farther out gives way: another runway before the final, otherwise back to the hold, and early enough for a second call |
| A plane goes around late | its moment stays on the board, everybody else gives way |
| A plane stops | the runway is taken until we hear that it has left. On the crossing: both runways |
| A runway closes | planes on the way go to the other runway, planes on the final are sent around, the last two kilometers belong to the person |
| The wind turns | a runway changes direction only if somebody cannot use it any more. 300 seconds between the last moment one way and the first the other way |
| Fuel | every arrival has a latest second. If the plan passes it, the plane goes to the front |
| The person says nothing | the plane stays where it is. On the final it goes around at 2000 meters by itself. The board counts on both |

## Files

`board.ts` knows the gaps. `sight.ts` keeps what was heard and works out when a plane will be where. `plan.ts` makes the order. `tower.ts` listens, corrects and proposes. `person.ts` stands in for the one with the microphone, who says yes after so many seconds. `judge.ts` is our own referee, written from the rules page, and it does not import any of the others.
