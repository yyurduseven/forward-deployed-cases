# Test

Everybody who builds a scheduler says that it survives a crash. So we crashed it.

## Killed for real

The real program and the real machines run as processes, on a clock that is sixty times as fast. We kill at five places: as soon as an attempt is written down, after the claim, when the machine has a number, in the second in which it has acted, and when the exit code is there. Each one twice, once with `kill -9` for the scheduler alone, and once like a power cut, everything at the same moment. With insulin, food, invoice and text that makes forty kills.

Then only the diary of the house is believed. One dose, one portion, one invoice, never three texts, and nobody is asked if there was a way to find out.

- Six start as the scheduler in the same moment. One works, five leave with 3.
- The computer sleeps for more than two hours while a shot is under way.
- A pump hangs and ignores the polite signal.
- Somebody cancels in the very second in which it is time.
- Mags says yes and Dale says no in the same tenth of a second.

## Four thousand bad nights

The part that decides needs no processes, so it can live through a whole night in a few hundredths of a second. In 4,000 pretended nights the scheduler died, the power went, jobs were canceled, and the machines had their moods. A referee that knows only the rules page looked at the diary afterward.

**It found one thing.** A shot is due while the scheduler is away, and somebody cancels it before the scheduler is back. Then the shot was on no list at all, not even as missed. Now everything that has come is written down before anything is canceled.

Before we believed the zero after that, we told the brain to give insulin again when nobody knows. The referee saw it in about one night of twenty.

## Testing the tests

Fifty deliberate faults at first, 92 at the end. This is where most of the time went, and not in a good way.

**One of the faults never ended.** "A time that has just come comes again" makes the list go round for ever. Our tool cut off the test after a minute, but not the program that the test had started. It ran for almost six hours, on five processors, and we did not notice. Somebody else did. The dashed line above has these six hours in it, because a stopwatch that leaves out the embarrassing part is no stopwatch. Now every test has its own group of processes and a limit, and at the end the whole group is stopped. The tool has a test for exactly that.

**The slow computer was the best tester.** With all that going on, the tests with real processes began to fail. Most of it was our impatience: tests that waited for a second instead of an event. But one was real. If the shell needed more than 0.4 seconds between the claim and the start of the machine, the scheduler said "nobody knows" while the machine was still starting. It would have asked, Dale would have found no cap and said no, and then there would have been two. The 0.4 was a guess, and there is none any more. The claim now carries the number of the shell, and as long as the shell lives, the machine is at work or about to be.

**Seven faults got through the first complete round.** Most of them sat in moments that take a hundredth of a second: the shell that does not look at the claim, the decision that is a moment old, the process number that belongs to a stranger. Killing at random does not hit such moments. Now there are tests that make them happen. One of the seven we called solved and it was not, the review found it. And one was plain logic: any bowl would do, also the one from yesterday.

**The last complete round,** after everything that came in steps 8 and 10: 92 faults, 90 caught. The two that got through were a cancel that says ok a moment too early, and a bell that rings again at every refusal. Both have a test now. We ran the whole round once more, an hour of a computer's time, and all 92 are caught.

The tool also runs the unbroken code first, with the same crowd on the computer. If something fails then, a "caught" would be worth nothing.

## What is not tested

- A real power cut. Killing processes leaves the memory of the disk alone. We have only read the manual of the database about that.
- Anything but this one Mac.
- The clock of the house, if somebody sets it by hand.
