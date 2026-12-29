# Build

The whole clock, from the first word of the plan to a scheduler that plays a busy night, stood at eleven minutes. The published task gives sixty.

That is less impressive than it sounds. The time was won before it began. The house, its machines and its contract were already there, and eight objections had thrown out the parts that would have cost the most.

## What there is

| File | What it does | Lines that matter |
|---|---|---|
| `brain.ts` | facts and a second go in, what to do comes out | `todo`, `state` |
| `policy.ts` | what the people of the house have decided in advance | one line for each machine |
| `when.ts` | the clock on the wall, and the two days on which it is changed | `moment` |
| `book.ts` | the diary: one table, one pen | `write` |
| `attempt.ts` | one attempt with one machine, and what can be found out about it later | ten lines of shell |
| `wishes.ts` | add, cancel, answer, by hand, change, gone. In a file of its own since step 8 | `hand`, `change` |
| `schedule.ts` | the command line, and the loop | `round` |
| `bell.ts` | rings by the bed, also for the death of the scheduler | all of it |

## The ten lines of shell

They are the heart of it, and the only part that is not TypeScript. This is how they look now. The number of the shell in the claim came in step 6, the look at the file of the machine in step 7.

```sh
ln -s "shell $$" "$0/claim" 2>/dev/null || exit 0
end() { echo "$1" > "$0/writing" && mv "$0/writing" "$0/code"; exit 0; }
[ "$(date +%s)" -le "$1" ] || end late
shift
[ -r "$2" ] || end 4
"$@" </dev/null >/dev/null 2>&1 &
echo $! > "$0/number" && mv "$0/number" "$0/pid"
wait $!
end $?
```

The first line is the claim: a link that only one can make, and that says who made it. If the scheduler was faster, this attempt ends here, before it has begun. The third line is the look at the clock. Then the machine starts, and its exit code is written down by somebody who does not care if the scheduler is still alive.

We tried both ideas for a minute before we built on them, while the challenger was still reading: does the lock really go when its holder is killed, and does an argument with quotes, dollars and spaces at both ends really arrive as it is? Yes, and yes.

## The first nights

- **A quiet night,** nine jobs: nine done.
- **The busy night,** 35 jobs and machines in a bad mood: 35 done. One pump hung with the water already run, was stopped after two minutes, and ran again. That is allowed for water. Two feeders broke off, one before the bowl was full and one after. It asked them, and no bowl was filled twice. The mailer broke off three times.
- **The night on which the clock jumps:** a lamp should go on at 2:10 and off at 2:50, and neither time exists. Both become 3:00. The lamp is off, because the paper says that off is the later one.

Nobody had been killed yet in these nights. That is the next step.

## Halfway: carry on, or cut?

**Carry on.** Nothing had to go. `hand` and `quiet` are in.

## The screen

We did not build a list for the kitchen, but the one thing that is hard to believe without seeing it. Drag the second in which the power goes, and look at three ways to keep a list. Whoever ticks a shot off **afterward** gives two if the power goes between the shot and the tick. Whoever ticks it off **before** has a green tick and no shot if the power goes a few seconds earlier. There is no third place for the tick. There is only a list that knows that it does not know.

The brain on the screen is the one of the real program. The machines and the disk are played.
