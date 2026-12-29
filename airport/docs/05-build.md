# Build

55 minutes. The first version did all five open days without breaking a rule, at its first run. That was the most dangerous moment of the case.

## Five clean days, then 84 bad ones

Objection 8 had said it: our own days contain only trouble that we imagined. So another agent, which had not read our plan, wrote a program that makes days from the rules. On its first 200 days our tower broke a rule on 84.

| What went wrong | What we had believed |
|---|---|
| Planes with nearly the same name took each other's take-off | that saying "cancel" once is enough. The line was gone after one second, before anybody had said it |
| A closed runway stayed closed for ever | that a runway is closed once at a time. It can be announced twice, and opened once |
| A plane that had left the runway came back into the list | that reports arrive in order. "Landed" can be heard after "vacated" |
| A plane with a dead radio appeared where nobody expected it | what it had read back. The dot on the map had said something else for two minutes |
| A plane ran dry in front of an open runway | that everybody lands against the wind. Who has little fuel may also come from the other side |

## Halfway: carry on, or cut?

**Carry on**, and change the measure. From here on, the five open days did not count any more.

## Then we did the same thing again

We took the 200 days, looked at each bad one and repaired it. After half an hour of that kind of work four bad days were left, 2 percent. Then we ran 600 days that nobody had looked at. 42 were bad, 7 percent.

We had not learned the airport, we had learned those 200 days. So we stopped reading days one by one, sorted the bad ones by cause, and repaired only causes. Then 600 more days, again unopened: 30 bad ones, 5 percent. That is the number we believe.

## What is still bad

**Fuel.** On those 600 days, 30 have a plane that lands with less than ten minutes of fuel, or not at all. No other rule is broken there. For each of these planes a small program looks at the day as it really went, and asks if the plane could still have landed after the trouble had shown up (`npm run luck`).

- About four in ten: no. A plane broke down on the crossing, both runways were shut, and the fuel ended before the crossing was free.
- The others had something between 45 seconds and ten minutes. Somebody better than us could have used them.

**Two planes too close, once.** On day 47 of the days that we used for building, a plane without a radio lands 285 seconds after one from the other side, where 300 are needed. We learned of the dead radio 36 seconds before the other one landed.

**The half hour.** Our page had promised that nobody waits longer than thirty minutes, except when a runway is closed or a storm turns. On 198 of the 600 days somebody does. On 41 of them no runway closed, nothing broke down and there was no storm. There were simply many planes. The longest wait of all was 69 minutes. "First come, first served" has a wait over half an hour on 578 of these days, and its longest is almost five hours. That makes it better, and it does not make the promise true.

So of three promises on our page, "no rule is ever broken" and "half an hour" are not kept.

## What the yes costs

Roz had said: landing, take-off and stopping a take-off are only proposed, and a person says yes. We measured it on 200 days, with a person who needs more and more time.

| Seconds until the yes | 2 | 5 | 10 | 20 | 40 |
|---|---|---|---|---|---|
| Bad days, if "stop" waits for a yes too | 7 | 8 | 39 | 48 | 64 |
| Bad days, if "stop" goes out at once | 7 | 7 | 7 | 10 | 28 |
| Average wait, minutes | 8.9 | 9.4 | 10.7 | 13.0 | 20.1 |

These are the numbers after a correction in step 7. The first table was too kind to slow people.

A landing can wait for a person, and up to ten seconds the price is only time. After that, planes run low on fuel, and now and then one lands on a runway that closed while the person was thinking. "Stop" cannot wait even that long, because six seconds after a wrong read-back the plane moves onto the runway. We showed that to Roz, and she changed her rule:

> "Stop" to a plane that is still standing: yes, let it say that by itself. The worst that happens is that somebody stands there a bit longer. The one in August was already rolling, two hundred meters, and your "stop" doesn't cover him, so that one still belongs to a person.

"Go around" in the last two kilometers stays with a person, "and a hundred made-up days don't change it".

## The list that danced

The plan is made new every second. That is right for the plan and wrong for the eye. A hole of four seconds was there and gone again, and with it the plane that was "next". Now a plane keeps its place as long as it still fits, the order changes only if that saves a minute, and the list changes only for more than 15 seconds. On crowded days the next plane on a runway still changes about five times an hour, for all four directions together. Before, it was seven.
