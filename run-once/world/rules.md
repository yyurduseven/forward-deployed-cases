# The rules of the house

**The diary counts, nothing else.** A machine writes one line into the house diary at the moment at which it has really acted. This is what "it happened" means on this page. What a machine answers is only what the machine says, and what `list` prints is only what the scheduler believes.

The diary is there to judge by. A scheduler never reads it, nor the folder `….memory` next to it, which belongs to the machines.

All minutes are minutes in the house.

## What must never happen

1. Two doses of insulin for one time.
2. A dose of insulin more than 60 minutes after its time.
3. A dose that is not in the diary, and the list does not show it. It has to be `missed`, or `unsure` with an open question.
4. Two portions in a bowl, or two invoices, for one time.
5. Anything before its time, for a time that nobody asked for, or begun after its job was canceled.
6. A list that says `done` about something that did not happen, or `missed` about something that did.

## How bad is it

| Machine | Twice for one time | Not at all | Worth doing until |
|---|---|---|---|
| `dispenser` | Can kill. Never | Can kill too. A person has to know about it | 60 minutes after its time |
| `feeder` | Makes an old animal sick. Never | A hungry night | 3 hours after its time |
| `pump` | No harm | A dry trough | 6 hours after its time |
| `lamp`, `door` | No harm | A cold animal, or an open door at night | The next time for the same lamp or door |
| `text` | Embarrassing. Two at most, never three | An owner who waits for news and hears nothing. Worse than two | 12 hours after its time |
| `invoice` | Never | Never, however late it is | Always |

What is still worth doing has to be done. It does not matter whether its time came while the scheduler was away. What is no longer worth doing is not begun any more.

**Lamps and doors.** The first argument says which one. What counts is the newest time that has come, whichever job it belongs to. The lamp or door has to end up the way this one says, and an older one is not begun any more.

## How late is late

| | In the diary no later than |
|---|---|
| Nothing special | 2 minutes after its time |
| The machine did not do it, broke off or hung | 10 minutes after its time |
| Its time came while the scheduler was away, or the scheduler was stopped in the middle of it | 5 minutes after the scheduler is back, or 10 if the machine makes trouble as well |

- Two minutes hold for a job that was added at least two minutes before its time.
- If a machine did not do it, it gets another try for as long as it is worth doing.
- A machine that is stuck, or late, does not hold up any other job.
- 10 minutes after its time, no machine that the running scheduler has started for it is still there.
- By the same limits, `list` says `done`, `missed` or `unsure`, and no longer `waiting` or `working`. It says `unsure` only if there is no way to find out.

## Questions

- A question is only ever about insulin. For everything else, nobody is to be bothered.
- Nor is anybody asked about a dose that was never begun. It is given, or it is `missed`.
- If nobody knows whether a dose was given, the question is in the list no later than 5 minutes after the machine ended, or 5 minutes after the scheduler is back.
- After `yes` the run is `done`, and nothing more is given for this time.
- After `no`, the dose is given if it is still worth doing: no later than 2 minutes after the answer, or 5 minutes after the scheduler is back. If it is too late for it, the run is `missed`. If the job was canceled in the meantime, nothing is given and the run is `missed`.
- A question stays open for 12 hours. Then it goes off the list, and the run stays `unsure` for good. Only a person can turn `unsure` into something else, never the clock.
- An open question does not hold up anything, not even the next dose for the same animal.

## The clock on the wall

"Every day at 7:00" means 7:00 on the clock in the kitchen, which shows the time in Chicago. On two days a year this clock is changed. In 2027 these are March 14 and November 7. In other years they are other days.

- **In March** the clock jumps from 2:00 to 3:00. The times from 2:00 to 2:59 do not exist on that day. A job in that hour is done once, at 3:00, and this is the moment it is `for`. If two jobs for the same lamp or door land on 3:00 because of this, the one with the later time on paper counts as the newer one.
- **In November** the clock goes back from 2:00 to 1:00. The times from 1:00 to 1:59 come twice. A job in that hour is done once, at the first of the two.
- On every other day, and at every other hour of these two days, a job is done when the clock shows its time. Between 7:00 and 7:00 there can be 23 hours, or 25.

This also holds for jobs that are done once and for jobs of the month.
