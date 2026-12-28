# Plan

## First version

**What.** An answer to Helen's three questions, in her words: what happened, how sure we are, what to do now and by whom. And a small tool, so that next time somebody can look before the weekly number arrives.

**How.**

1. **Check the number before explaining it.** Double rows, missing values, clock changes, weekdays. A drop can also be a counting error.
2. **Find the hour, not the week.** What starts on Sunday cannot be caused by Monday.
3. **Helen's own idea first.** How many new customers, how often did they end with a person, how does the week look without them.
4. **Split the drop in two:** harder questions than before, or worse answers to the same questions.
5. **Test every suspect the same way,** also the ones we do not like. Each one predicts something that would be missing if it were innocent.
6. **Size it.** How many of the lost points does each one explain? A true cause that explains one point is not the answer.
7. **Read conversations,** last. They show what it felt like, they prove nothing: customer service picked them by hand.

**The suspects, in the order we believe in them before looking at the data.** This list was written before the first row was read.

| Suspect | If it is guilty, we see |
|---|---|
| Order lines got longer on 8 November, for a recycling report | It starts on the Sunday. It hits conversations in which the agent looks up orders, most of all customers with many orders. Longer answers, more handovers |
| Release 3.8 | It starts on Monday at 10:00, on the app only. Web follows on Wednesday, messenger on Friday |
| Welcome offer | Many more new customers, who hand over more often. Old customers stay the same |
| Refund limit down to €30 | More handovers about refunds, from the 10th |
| Shorter help articles | It starts on Tuesday at 14:00, in conversations that search the help pages |
| Courier: delays in the north, tracking down for 3.5 hours | Region north, or Wednesday afternoon |
| Evening shift until 22:00 | More handovers between 20:00 and 22:00 only |
| Login code by text message | It starts on the 4th, with new devices |

**In a 60 minute box.** Cleaning and the hour 10, suspects 25, sizing 10, the tool and the screen 15.

## Eight objections from the challenger

The challenger, another agent, saw the answers, the plan, the change log and the description of the columns. It did not see the data. Its job was to find where this plan would lead to a confident wrong answer.

### 1. A Sunday start does not clear Monday's suspects

> If the drop starts on Sunday, that proves something began then, not that nothing was added on Monday. The first step in the curve can hide a second one. The hour is also fragile: one file is in UTC, the other in local time.

**Changed the plan.** One clock for both files, every hour compared with the same weekday in earlier weeks, and a separate curve for each channel. We look for a second step, not only for the first.

### 2. Two changes may only do harm together

> If the new release copes badly with long order answers, each test finds half a story. The staged rollout gives a fair test: on Monday and Tuesday web was still on the old release, but already had the longer order lines.

**Changed the plan.** The central table is now release by order lookup, before and after 8 November. It also answers what going back to the old release would and would not fix.

### 3. Helen's queue is a count, not a percentage

> The welcome offer could leave the rate almost untouched and still fill her queue by bringing in many more conversations. Telling her "it was not the offer" could be right about the 61% and wrong about her week.

**Changed the plan.** This one changes the answer itself. The extra handovers are split into "more conversations" and "a higher share".

### 4. The points will be counted twice, with no remainder

> One conversation can be about a refund, use a long order answer, run on release 3.8 and happen at 21:00. Sizing each suspect alone gives that conversation to all of them.

**Changed the plan.** Overlapping suspects are sized together, and there is a line called "not explained". Before the list is tested, the drop is cut by every column, so that a cause nobody thought of can show up.

### 5. Long order answers also mean heavier customers

> Customers with many orders may always have needed a person more often. Rank order lookups into fifths by length, separately before and after, and compare the change per fifth.

**Changed the plan.** The comparison is against the same kind of customer before the change, never against other customers in the same week.

### 6. The refund limit cannot be sized as promised

> Neither file has an amount. A new release may also label the same conversation differently, so a jump in refund handovers could be a labelling change.

**Changed the plan.** The refund limit gets an upper limit and not a size, and the answer says so.

### 7. The evening shift may change the measure itself

> If the agent held back handovers after 20:00 because nobody was there, those customers used to count as solved. From 9 November they reach a person and the rate falls, although the agent got no worse.

**Changed the plan.** The hours from 20:00 to 22:00 are a line of their own, reported as better service and not as damage.

### 8. The check on "solved" vanished, and has a trap

> The plan has no step for customers who came back. The column is also unfinished for conversations after 13 November: "yes" can already be there, but "no" cannot.

**Changed the plan.** The step is back, for 9 to 12 November only, against the same weekdays earlier.

## What the plan became

The order is now: one clock, clean rows, cut by every column, then the suspects against each other, then the size with a remainder. Helen's idea still comes first in the answer. The work no longer stops at the first cause that fits.
