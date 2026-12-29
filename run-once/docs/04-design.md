# Design

## The data: a diary of our own

One table that only grows. A line has a number, the second in the house, and one fact:

| Fact | Says |
|---|---|
| `added`, `changed`, `canceled` | a job, exactly as it was given. A changed job is still the same job, with all that has come before (it was not so at first, see step 8) |
| `came` | the 7:00 of this job has come, and what the clock on the wall said |
| `begun` | we are about to start a machine for it, this is attempt 41, not after 7:59:30 |
| `ended` | attempt 41 is over: with this number, or it never began, or nobody knows |
| `looked` | we have asked the feeder, and this is what it said |
| `answered` | Dale says yes |
| `by-hand` | Mags has done it herself |
| `not-by-hand` | no, it was Juniper |
| `back` | the scheduler is at work again, and since when nobody was |
| `cleared` | nobody has given it by hand while the computer was dark |
| `rang`, `heard` | the bell has rung, and somebody has heard it |

`not-by-hand`, `back`, `cleared` and `rang` came in step 10.

`done`, `missed`, `unsure`, the open questions and the bell are not stored anywhere. They follow from the facts and the time. So they cannot disagree with them.

Next to it there is one single number that is overwritten: the pulse, the last second in which the scheduler has come to the end of a round.

## Who may write

One pen for the whole house. Whoever wants to write takes the pen, reads what is new, decides, writes, and lets go. That holds for the loop and for every command.

## An attempt, step by step

1. With the pen: is it still worth doing, not canceled, nobody else at it? Then write `begun`.
2. Start a small shell. Its first act is the **claim**: a link that only one can make, and that says who made it.
3. The shell looks at the clock. Too late? Then it writes "late" and ends.
4. It starts the machine, writes down its number, waits, and writes down the exit code.

What the next scheduler finds, and what it means:

| Claim | Number of the machine | Exit code | Means |
|---|---|---|---|
| none | | | we take the claim ourselves. **It never began, and it never will** |
| none, and the computer was started again since | | | the power may have eaten the claim. Nobody knows |
| the shell, and it is alive | | none | still at work, or about to be. Wait, two minutes at most |
| the shell, and it is dead | alive, and it is ours | none | still at work |
| the shell, and it is dead | dead, or none | none | nobody knows |
| the shell | | a whole number | we know what the machine says |

## The part that decides

`brain.ts`: facts and a second go in, what to do comes out. No clock, no disk, no process. The page in the browser and the real program use the same file.

| Machine | Worth doing for | If nobody knows |
|---|---|---|
| `dispenser` | 60 minutes, for the act and not for the start | ask a person |
| `feeder` | 3 hours | ask the feeder |
| `pump` | 6 hours | again |
| `lamp`, `door` | until the next time for the same one | again, after the old machine is dead |
| `text` | 12 hours, quiet hours do not count | again, but never a third time |
| `invoice` | always | again, with the same key |
| a machine that we do not know | 12 hours | nothing. It stays `unsure` |

## Where it can break

- **The clock of the house jumps** when the computer wakes. The loop notices a gap and gives running machines new minutes.
- **Two programs start as the scheduler.** A lock in a file of its own, which the operating system opens when its holder dies. The second one ends with 3.
- **Thirty things are due at once** after a long night. All of them are written down in one go and started together.
- **Somebody's text contains quotes, dollars or line breaks.** No command line is ever put together from words. Every argument goes to the machine as it is.
