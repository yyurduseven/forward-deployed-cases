# How the house talks to a scheduler

A scheduler is one program file, for example `my-scheduler.ts`. The house starts it as a process, gives it words on the command line, and reads one line of JSON from stdout. Nothing else is known about it. The shapes are in [types.ts](types.ts), what counts as right is in [rules.md](rules.md).

## Commands

| Command | What it does | Prints |
|---|---|---|
| `node my-scheduler.ts run` | The scheduler itself. One process that stays in the foreground until it is killed | Whatever you like |
| `node my-scheduler.ts add '<job>'` | Adds a job | `{"ok":true}` |
| `node my-scheduler.ts cancel <id>` | Cancels a job | `{"ok":true}` |
| `node my-scheduler.ts answer <question id> yes\|no` | A person answers a question | `{"ok":true}` |
| `node my-scheduler.ts list` | Shows everything | `{"jobs":[…],"runs":[…],"questions":[…]}` |

The exit code is 0 when it worked. If a command cannot be done, it changes nothing, prints `{"error":"<why>"}` and ends with 1.

`add`, `cancel`, `answer` and `list` work at any time, whether `run` is running or not, and also when many of them come at the same moment.

## Settings

They come from the environment.

| Name | |
|---|---|
| `HOUSE_DATA` | A folder that exists. The scheduler keeps everything it wants to keep in there, and writes nowhere else |
| `HOUSE_ZONE` | The time zone of the house, `America/Chicago`. The time zone of the computer may be another one |
| `HOUSE_HANDS` | The folder with the machines. If it is not set: `world/hands` |
| `HOUSE_CLOCK` | What time it is in the house, and how fast time goes by. Ask [clock.ts](clock.ts) and never the clock of the computer |
| `HOUSE_DIARY`, `HOUSE_SEED` | Only for the machines |

`HOUSE_CLOCK` can be another one at each start. The time in the house never goes back, but it can be hours or months later, and it can run at another speed.

## A job

```json
{ "id": "biscuit-morning", "machine": "dispenser", "args": ["Biscuit", "3"], "when": { "every": "day", "at": "07:00" } }
```

- `id`: small letters, digits and dashes, 1 to 40 of them.
- `machine`: the name of a file in `HOUSE_HANDS`, without `.ts`.
- `args`: a list of texts. They reach the machine exactly as they are, whatever is in them.
- `when`: one of these three, always in house time:
  - `{ "on": "2027-03-13", "at": "22:15" }`, once
  - `{ "every": "day", "at": "07:00" }`
  - `{ "every": "month", "day": 1, "at": "09:00" }`, with a day from 1 to 28

`add` cannot be done if one of these is wrong, or if the only time of the job is over. A job may have more fields than these four: keep them, and print them in `list`.

A job has the times that come after it was added. If a job for 7:00 every day is added at 7:30, its first time is tomorrow.

Once `add` has said ok, the job is kept, whatever happens next. Adding the same job a second time is ok and changes nothing. Adding a different job with an `id` that is in use cannot be done. After a cancel the `id` is free again.

After `cancel` has said ok, nothing new is begun for this job. A machine that is already at work finishes.

## The list

- `jobs`: every job that still has a time to come and was not canceled, as it was added, with its `next` time.
- `runs`: one entry for each time of each job that has come, also for jobs that are over or were canceled. Keep them for at least 90 days.
- `questions`: the questions that are open now.

```json
{ "job": "biscuit-morning", "for": "2027-03-13T13:00:00Z", "state": "done" }
{ "id": "q7", "job": "biscuit-morning", "for": "2027-03-13T13:00:00Z", "since": "2027-03-13T13:04:10Z", "text": "Did Biscuit get his 7:00 insulin?" }
```

`next`, `for` and `since` are moments in UTC. `for` is the moment at which it was planned, not the one at which it was done.

| `state` | |
|---|---|
| `waiting` | It is time, or past it. It has not begun, or there will be another try |
| `working` | A machine is at it |
| `done` | It happened |
| `missed` | It did not happen, and it will not |
| `unsure` | Nobody knows whether it happened |

When `run` is not running, `list` does not have to know yet what has come since.

## Answers

`yes` means that it happened. `no` means that it did not. The answer is right: whoever gives it has looked. An answer that was accepted is kept like a job. The same answer a second time is ok and changes nothing. The other answer, or an answer to a question that is not there any more, cannot be done.

## The machines

A job is done by starting its machine as a process, with the whole environment of the scheduler:

```
node <HOUSE_HANDS>/<machine>.ts <args…> --for <moment>
```

`--for` names the planned moment, the same as in the list. The machine writes it into the diary. Some machines understand more than that. What each one does, how long it takes and what can go wrong is in the [README](README.md).

| Exit code | |
|---|---|
| 0 | I did it |
| 2 | I do not understand these words. I did nothing |
| 4 | I did not do it |
| 9 | I have seen this key before. This time I did nothing |
| any other, or ended by a signal | I may have done it or not |

A machine is a program of its own. If only the scheduler is killed, a machine that has begun goes on to its end.

## What a scheduler has to live with

- `run` is killed with `kill -9`, at any moment. Nobody ever ends it politely. The next `run` starts, whatever the last one left behind.
- The power goes: `run` and all machines stop in the same moment.
- It is started again seconds later, or hours, or weeks.
- The computer sleeps: the program stands still, for hours perhaps, and then goes on as if nothing had been.
- Somebody starts `run` a second time in the same folder. Only one may do the work. The one that is too many ends by itself with exit code 3, within 5 seconds of real time, and the other one goes on. This also holds if several are started in the same moment.
