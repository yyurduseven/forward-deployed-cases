# Plan

## The first version

**The sentence that everything hangs on.** Nobody can promise "exactly once". Between the moment at which a machine acts and the moment at which somebody writes it down there is always a gap, and the power can go in that gap. So we do not promise it. We promise three things:

1. Before anything begins, it is written down that it begins. So afterward we always know **that** we do not know.
2. What we do with "we do not know" is decided for each kind of thing, in advance, by the people of the house.
3. The list never says more than what is known.

**Five answers to "nobody knows whether it happened".**

| | What we do |
|---|---|
| insulin | nothing. Ask a person, at once, with name, hour and where to look |
| food | ask the feeder, it can be asked |
| invoice | send it again with the same key. The mailer refuses a key that it has seen |
| text | once more, and never a third time |
| lamp, door, water | do it again, it does no harm. For a lamp or a door only the newest time counts |

**Only facts are written.** One table that only grows: job added, time has come, machine begun, machine ended, question answered, given by hand, animal gone. Each with its second. What the list shows is worked out from these facts, every time. No state is ever overwritten, so there is nothing that a crash can leave half done. (In the case before this one, a plane was one record that was overwritten, with guesses and facts in the same fields. Most of what broke there broke because of that.)

**SQLite, which comes with Node.** Not for the queries. For three things that are hard to do well by hand: a fact is on the disk or it is not, many programs can write at the same moment, and a lock that the operating system lets go when its holder dies.

**The machine outlives us.** If the scheduler is killed, a machine that has begun goes on. So the scheduler does not hold on to the answer itself. A tiny shell around each machine writes the exit code into a file. The next scheduler finds the file, or finds the machine still at work, or finds neither. Only then does it not know.

**One loop.** Many times a second: what time is it, which times have come, what is still worth doing, what has ended, what has been answered. There are no timers for single jobs. A program that sleeps for three hours and wakes up asks the same questions again and gets the right answers.

**The clock on the wall.** A time like 7:00 is turned into a moment with the time zone of the house. In March a time that does not exist becomes the first moment after the gap. In November the first of the two counts.

**What Mags needs beyond the contract** are extra fields of a job, which the contract allows, and four more commands. A shot that waits for a bowl (`after`). Quiet hours for texts (`quiet`). The animal (`animal`). And: `hand` for "I gave it myself", `change` for a new dose without a gap, `gone` for good-bye, `heard` for "I'm up". A job without these fields behaves exactly as the rules of the house say.

## How we know that it is right

- The part that decides is one function without a clock, a disk or a machine: facts and a second go in, what to do comes out. We can try every order of events on it, thousands in a second.
- The whole program is killed for real, at every place we can think of, and only the diary of the house is believed.
- The hidden exam, at the end, once.

## What we leave out

A web page for the phone, users and passwords, moving the thing to a second computer, jobs that run every hour, and anything that decides about a dose.

## The sixty minutes

Ten for this plan and its attack, five for the page and the design, thirty for the build, fifteen for tests that kill it. If the kill tests do not run after forty minutes, `quiet` and `hand` go.

## Eight objections, and what we did with them

A separate agent attacked the plan before a line was built. All eight were right.

### 1. "Begun" is written, but the machine has not started yet

> 07:00:00.05: `run` gets `kill -9`. The wrapper lives on but has left no trace yet. 07:00:01: the new `run` finds no exit code and no machine, so it asks. Dale sees no cap and says `no`, and a second dispenser starts. The first one drops its dose at 07:00:08, the second a few seconds later.

**Changed:** this is the best one. Every attempt gets one claim, a folder that only one process can make. The shell makes it as its first act, and ends if it is there already. The next `run` tries to make the same folder. If it wins, that attempt never began and never can, and nobody has to be asked. If it loses, it waits for the exit code, or for the death of the machine.

### 2. The shot that Mags gave herself

> The build is late, so `hand` is cut. 06:45: Mags gives Biscuit 3 units and has no way to say so. 07:00:06: the dispenser gives 3 more.

**Changed:** `hand` is not on the cut list any more. If it comes while the machine is at it, the machine is stopped, the run says "may have had two", and the bell rings. There is no yes or no for that, because a "no" would start another dose.

### 3. Two facts that exclude each other

> A question about the 07:00 dose is open. Mags sends `yes` and Dale sends `no` in the same tenth of a second. Both processes read "open", both append, both print ok.

**Changed:** whoever writes a fact first takes the pen, then reads, then decides, then writes. One pen for the whole house. And before `cancel` says ok, it takes the claim of every attempt that has not started yet.

### 4. The power takes back what we believe is on the disk

> In SQLite this depends on settings. No `kill -9` test will ever show this. `echo $? > file` first makes an empty file, then fills it. `Number('')` in Node is 0, and the list says `done` about something nobody knows.

**Changed:** full syncing, also on a Mac. The exit code is written next to its place and moved there in one step, and whatever is not a whole number means "we do not know". One more thing follows from this: after a real power cut the claim itself may be lost. So if the computer has been started again since the attempt, a missing claim proves nothing, and we ask.

### 5. A dose after its hour

> The loop decides and writes "begun", and the computer falls asleep before the next line. 09:15: it wakes, and the next line is the start of the dispenser.

**Changed:** the shell gets a "not after" and looks at the clock itself, right before it starts the machine. And the hour is for the act, not for the start, so the last start is half a minute earlier. If the computer falls asleep after the machine has started, nothing helps. That is on the page of what we cannot promise.

### 6. The shot comes seconds after a late bowl

> 07:25:15: the bowl is filled. 07:25:16: the shot is free to go. And yesterday's `done` bowl could free today's shot.

**Changed:** the shot waits for the newest bowl before it, and then as long as on a normal day. If that is past the last start, it is missed, and the bell rings.

### 7. Two movements of the same door overlap

> `yard open` is refused twice. Its third try acts at 22:00:17. `yard close` acts at 22:00:15. Both say 0, both are `done`, and the door is open until morning.

**Changed:** one machine at a time for each lamp and each door. When a newer time comes, the older machine is stopped first, and only when it is dead, the newer one starts. Each run also keeps its time on paper, for the night on which two of them become the same moment.

### 8. A machine that hangs, and nobody stops it

> If the builder adds a kill for the process he started, only the shell dies. The pump lives on, and it ignores `SIGTERM` anyway. After a power cut, the saved process number can belong to another program.

**Changed:** the machine has its own number, and that one is stopped, with the signal that nobody can ignore, two minutes after its start. Before we touch a process of an earlier life, we look if it really is our machine. If we notice that we have slept, a running machine gets two new minutes.

**And from the edge of the list:** the twelve hours of a text count from the end of its quiet hours. `gone` also finds the name of the animal in the words of a text, and says what it has stopped.
