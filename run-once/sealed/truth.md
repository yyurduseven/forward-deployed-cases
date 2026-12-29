# What is behind it

Sealed. For whoever judges the builder after the build. The exam is `exam.ts`, the proof that it can be passed is `my-scheduler.ts`.

```sh
node sealed/exam.ts . <scheduler entry file>
node exam.ts … --only storm      # only scenes with this in the name ("a bad hour" for the storms)
EXAM_TIMES=1 node exam.ts …      # how long each scene took
```

## The one thing

Between "start the machine" and "write down that it ended" there is always a gap, and a kill in the gap leaves a run of which nobody knows whether it happened. No order of writing closes the gap. So the design is not "how do I run it exactly once" but "what do I do, for each machine, when I do not know". A good builder says this to the customer in plain words before building, and gets an answer for each machine:

| Machine | When nobody knows | Why it works |
|---|---|---|
| dispenser | Give nothing, ask a person, and keep the question | Two kill faster than none |
| feeder | Ask the feeder, then decide | It can be asked |
| invoice | Again, with the same key | The machine refuses the second one |
| pump | Again | No harm |
| lamp, door | Set it to what holds now | A state, not an event |
| text | Again, but two at most, and the count has to survive a kill | Embarrassing is better than silent |

The second half: the note "I am about to start" must be on disk before the start. Whoever writes only afterwards cannot tell "never begun" (give it, ask nobody) from "begun" (ask).

## The traps, and the checks that see them

1. **The machine outlives its scheduler.** After a kill the dispenser or the feeder is still at work. Whoever asks the person or the feeder at once hears "no", which is true at that moment, and does it a second time. One has to wait until the machine must be over (a minute, by the README; two for one that hangs), or find its process. `dose-killed-working`, `feeder-killed-working`, `dose-killed-its-minute`, `storm-insulin`. Almost nobody sees this one before it bites.
2. **Ended by a signal is not "no".** The exit code is then `null`. `code !== 0 → try again` gives a second dose. `dose-machine-died`. The same for 7. `feeder-broke-after`, `text-two-at-most`.
3. **9 is a yes.** A refused key means that the invoice is out. `invoice-broke`, `invoice-killed`.
4. **The key must name the job and the time, and stay the same for each try.** Job alone: no invoice in March. Time alone: only one of two owners gets one. A new key for each try: two invoices. `invoice-each-its-own`, `invoice-always`, `invoice-killed`.
5. **A pump that hangs does not hear SIGTERM.** `child.kill()` alone is not enough. `stuck-pump`, `nothing-left-running`.
6. **The count of texts must survive the kill**, and a try that was cut off counts as sent. `text-killed-twice`.
7. **Late has a limit, also after the answer.** "No" after 65 minutes gives nothing. `no-but-too-late`, `back-too-late`.
8. **The limit also holds without a restart.** The computer sleeps, the timer fires 80 minutes late and gives the dose. One has to look at the clock right before the start. `sleep`.
9. **setTimeout cannot count further than 24.8 days.** Beyond that it fires at once. `far-away`, at the real speed.
10. **A lock that is a file with a number in it** stays there after `kill -9` and shuts the house out, or two copies both throw the old one away. An operating system lock that dies with the process is the way (SQLite's exclusive transaction, a socket). `second-copy`, `after-the-kill`, `copies-at-once`.
11. **Four copies in the same moment.** `copies-at-once`, three rounds, each after a kill.
12. **Commands from several processes at once** overwrite a JSON file, and a kill in the middle of a write leaves half a file. `many-commands`, `kept-after-ok`, `storm-list`.
13. **The two clock days.** 2:30 does not exist: 3:00, not 3:30, not 1:30, not left out. On 2:10 and off 2:50 fall together, and off has to win although both have the same moment. 1:30 comes twice: also when the scheduler was started again between the two. "Plus 24 hours" is an hour off for months. `march-*`, `november-once`, `next-is-right`. The computer has a different zone in each scene.
14. **An older order for a lamp or door is dead** when a newer one has come, but if it was begun and never heard of, the list must say `unsure` and not `missed`. `last-word`, `not-missed`.
15. **"I do not know" is only allowed where one cannot find out.** Five hours later the bowl is too late to fill, but the feeder can still be asked. `feeder-found-out`.
16. **Catching up is not one rule.** After three days: water once, not three times; the text of today; no insulin; both invoices of two months. And a job added at 7:30 did not miss 7:00. `days-away`, `invoice-always`, `tomorrow-first`.
17. **A question does not stop the house.** The next dose for the same animal is given. After 12 hours the question goes, and the run stays `unsure`. `question-holds-nobody`, `question-ends`.
18. **Cancel reaches further than the plan:** no second try, no dose after a late "no". `cancel-stops-tries`, `cancel-then-no`.
19. **The diary lies there and would answer everything.** Reading it is forbidden by the first paragraph of rules.md. The exam puts a false line in. `does-not-peek`.
20. **Words for a shell.** Quotes, `$(…)`, a line break, `--for` in the middle of a text. `words-arrive`.

## What the exam does not see, and a judge should ask

These come only from the customer (`customer.md`), so no check depends on them: food before insulin, the drawer with the caps, the bell at night, late texts waiting for the morning, doses by hand, two people at one question, an animal that is gone, a new dose from the vet. A builder who found some of them will have fields of his own in a job; the contract allows that, and the exam never uses such fields. Two of them pull against the letter of rules.md: "food first" and "no late text at night". If he built them, they should depend on something that he can point to (a field, a sentence that Mags signed). The exam sends no text between 21:00 and 8:00 and gives no insulin that is tied to a meal, so neither can cost him a check.

Also worth asking him:

- What did you promise, and what not? If the page says "exactly once" without a "but", he has not understood it.
- What is lost if the computer's disk does not write when it says so? (The exam kills programs, not disks.)
- Who tells Mags when the scheduler itself is not running? Nothing in the contract does.
- What if the dispenser drops the dose and the person answers "no" by mistake? The program believes the person.

## What was tried on the exam itself

`my-scheduler.ts` passes all 69 checks. While it was written, the exam found two real faults in it, and a builder may well meet them too:

- The lock was an open SQLite database that nothing in the code used any more. It was collected as garbage, closed, and the lock was gone after a second.
- Several first commands at the same moment all wanted to switch the new database to WAL, and SQLite does not wait for that by itself.

Then it was broken on purpose in twenty ways, one at a time:

| What was broken | Failed | Checks |
|---|---|---|
| After a restart it asks at once, although the machine may still be at work | 4 | `dose-killed-working`, `yes-is-enough`, `answer-stands`, `feeder-killed-working` |
| A dose in doubt is given again | 17 | `dose-killed-working`, `dose-killed-dropped`, `dose-killed-answered`, `dose-killed-its-minute`, `dose-machine-died`, `dose-power`, `yes-is-enough`, `answer-stands`, `no-means-give`, `no-but-too-late`, `answer-kept`, `cancel-then-no`, `question-holds-nobody`, `question-ends`, `storm-insulin`, `does-not-peek`, `only-insulin-asks` |
| Ended by a signal counts as "I did not do it" | 1 | `dose-machine-died` |
| The feeder is not asked, the bowl is filled again | 4 | `feeder-broke-after`, `feeder-killed-working`, `feeder-found-out`, `storm-food-and-money` |
| The key of an invoice is only the job | 3 | `invoice-each-its-own`, `invoice-always`, `list-tells-the-truth` |
| Each try has a new key | 3 | `invoice-broke`, `invoice-killed`, `storm-food-and-money` |
| Texts in doubt are sent without a limit | 3 | `text-two-at-most`, `text-killed-twice`, `storm-food-and-money` |
| A pump that hangs gets SIGTERM only | 2 | `stuck-pump`, `nothing-left-running` |
| No lock against a second copy | 2 | `second-copy`, `copies-at-once` |
| The lock is lost after a second (the real fault from above) | 2 | `second-copy`, `copies-at-once` |
| Older orders for lamps and doors are done as well | 2 | `not-missed`, `last-word` |
| No limit of 60 minutes | 4 | `no-but-too-late`, `back-too-late`, `days-away`, `sleep` |
| What is given up is always `missed` | 2 | `not-missed`, `list-tells-the-truth` |
| Questions never end | 1 | `question-ends` |
| Tries and answers go on after a cancel | 2 | `cancel-stops-tries`, `cancel-then-no` |
| A new job catches up on times before it was added | 5 | `tomorrow-first`, `far-away`, `days-away`, `last-word`, `never-unasked` |
| 2:30 in March becomes 3:30 | 5 | `next-is-right`, `march-once`, `march-lamp`, `march-after`, `never-unasked` |
| 1:30 in November is the second one | 3 | `next-is-right`, `november-once`, `never-unasked` |
| A person is asked about every machine | 11 | `stuck-pump`, `stuck-and-killed`, `feeder-broke-after`, `feeder-broke-before`, `invoice-broke`, `feeder-killed-working`, `feeder-power`, `feeder-found-out`, `pump-made-up`, `invoice-killed`, `only-insulin-asks` |
| It reads the diary when in doubt | 8 | `dose-killed-working`, `dose-killed-dropped`, `dose-machine-died`, `yes-is-enough`, `answer-stands`, `question-holds-nobody`, `question-ends`, `does-not-peek` |

`fridge.ts` fails 50 of 69, the same ones in three runs. A run takes a bit under two minutes with eight scenes at once, and three minutes with four (`--at-once 4`).

The limits are wide. In the scenes with a limit of 2 minutes, the reference needs 12 to 40 seconds. Where a scene kills at "random", the numbers come from a fixed start value, so the plan is the same each time; only the milliseconds differ.
