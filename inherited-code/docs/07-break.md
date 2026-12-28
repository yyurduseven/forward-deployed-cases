# Break and fix

This time the attack went against our own repairs. Two things broke, and both would have looked like last Friday.

## 1. Six clicks on "cancel", and the doors went dark

**What happened.** A band cancels, and the card company is slow. The page does nothing, so they click again, six times in all. Each click is a call of its own. The first one waits for the card company, which since our repair costs no connection. The other five wait for the first one, because only one call at a time may change a booking. And those five took all four connections with them into the line. A code at the door of another house got a red light.

The old code did the same. Friday could have happened on any day with a slow card company and an impatient band.

**Fixed.** We had written the rule too narrowly. It said that nobody holds a connection while waiting for somebody **outside**. Now it says that nobody holds a connection while **waiting**, and that includes waiting for each other. Six clicks now make one refund, and the door does not notice.

## 2. If the card company never answers, one job stops for ever

**What happened.** We had made sure that a job never meets itself. The other side of that rule: if a round never ends, there is never a next one. A single refund without an answer, and no refund would have been tried again until the next restart. The text company had a time limit. The card company had none.

**Fixed.** 30 seconds, for payments and for refunds. A refund that runs out of time stays open and is tried again with the same key, so that the money moves only once.

## What did not break

We let 150 random weekends run on both programs (`node tools/weekends.ts 150`). Up to four things at once, a card company that fails every third time, events that come late, twice and in the wrong order, and always the Sunday on which the clocks change. At the end four things have to be true.

| | The code we got | Ours |
|---|---|---|
| Weekends in which the paper and the bank disagree | 150 of 150 | 0 |
| Wrong starts on the page | 2,589 | 0 |
| Refunds that never went out | 150 | 0 |
| Two bands in one room | 0 | 0 |

The last line is a warning. The old code does have the fault with two bands in one room, we can show it. But 150 random weekends did not hit that moment once. A random test that finds nothing proves little. The small story that aims at the exact moment proves more.

A smaller set of these weekends now runs with the tests, on both programs. On the old code it has to find faults, so that we know that it can.

## Not tried

- A database that is slow itself. Then every door is slow, whatever we do. The answer to that is a list of tonight's codes in the door box, and that is not our program.
- A repair that goes live while calls are running.
