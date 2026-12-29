# Break and fix

The kills had found nothing in the program itself. So we stopped killing it and took things away from it.

## 1. A dead scheduler looks like a quiet one

**What happened.** We stopped the scheduler and looked at the list, the way Mags would. Every job was there with its next time, nothing was red, no bell. That is what it looks like on a quiet afternoon. It also looks like that when nobody will give the next shot.

This is the worst thing that we found, and no test had failed. The contract even allows it: "When `run` is not running, `list` does not have to know yet what has come since."

**Fixed.** The scheduler has a pulse now. If it stops for three minutes, the bell says: "Nobody is at work since 7:00 in the morning. Take the paper, and start the scheduler again." This one does not stop because somebody has heard it. It stops when somebody is at work.

The list only says it to somebody who asks. So the bell by the bed is a second small program that asks every minute. It must not be the scheduler that rings for its own death.

## 2. One bad round, and it was over

**What happened.** We took away the right to write into the folder, as if the disk were full. The scheduler stopped with an error and did not come back. When there was room again, the list said "working", about a shot that nobody was working on.

**Fixed.** A round that fails is a round that is tried again a second later. What cannot be written down is not begun. So with a full disk there are no shots at all, and the list says that nobody is at work. That is not nice, but it is true, and somebody takes the paper. (When we wrote this for the first time, the last two sentences were not true. The list said "working". See step 8, finding 6.)

## 3. A question about a machine that was not there

**What happened.** Somebody moves the file of the dispenser. The program that should start it ends with a 1, and a 1 means "I may have done it or not". So the list asked Mags to look for a cap in a drawer, for a shot that nobody had even tried to give.

**Fixed.** The shell looks if the machine is there before it starts it. If not, nothing was done, and it is tried again. After an hour the shot is missed, and the bell rings.

## What held

- **Five weeks away.** 951 times had come. It did 13 things: each lamp and door once, the way it should be now, two rounds of invoices, the water of the last six hours. Not a single shot, and no bowl.
- **Twelve shots in the same second, and the power goes in the middle.** Twelve questions, each with its own name. We wrote that down as something that held. It did not: a cap has no name on it. See step 10, question 2.
- **Somebody kills only the shell.** The machine goes on and gives the shot, and nobody is there to write down its answer. It asks.
- **A year.** 9,896 times in the diary. A round of the loop takes about 0.1 milliseconds, a command 0.13 seconds.

## Not tried

- A disk that says "written" and has not written.
- Two computers with the same folder on a network drive. The lock would mean nothing there. Do not do that.
