# Defend

## Under the seal

The agent that built the house had hidden an exam: 69 checks with the real program, killed at the worst moments. We ran it once, untouched.

**63 of 69.** Six checks failed, and all six want the same thing. The exam kills the scheduler while the dispenser is at work, and expects that nobody can know what became of the shot, so a person has to be asked. Our list said "done", and it was. A small shell outlives the scheduler and writes down what the machine says.

It would be nice to call that a point for us and go on. But whoever is examined should not grade the exam. So we asked the agent that had written it. Its ruling: "The exam is wrong on all six checks, not the builder", because its own rules say `unsure` "only if there is no way to find out". It repaired its exam so that the shell dies as well. There we get 69 of 69. The number that counts is still the first one.

And then it went on looking, and found seven real faults in places where its exam does not look. The reviewer came back, too, with ten questions, and had tried every one of them on the program. **Four of the ten end with a dead dog.** All of this is after the seal was opened. We repaired it and ran the exam again: still 63, and still 69.

Mags' own page was sealed, too. It has eight things on it that she only says if somebody asks the right question. This time we had asked for all eight. What we had not done is build them as carefully as the rest.

## 1. The bell says: "Take the paper, and start the scheduler again." What happens to Biscuit if Mags does exactly that?

At 6:50 the scheduler dies. The bell rings that sentence. At 7:10 Mags gives the shot and ticks the paper. At 7:12 she starts the scheduler. At 7:12:20 the dispenser gives three units.

That is the morning in February for which she had called us, and we had built it again. The program did everything by the rules: the 7:00 had come while it was away, and it was still worth doing.

We asked Mags. "Ask first. Lord, that's Biscuit's Tuesday all over again." Now the scheduler writes down that it was away and since when. A shot from that time is a question: "Has somebody given the insulin by hand?" It rings while it asks, and if nobody answers within the hour, he gets none.

## 2. The question sends Dale to the drawer. Is the cap that he needs really the one that you describe?

No. The question named the hour at which the shot was due. The cap has the hour at which it dropped. A shot for 7:30 that was given at 8:05 leaves an 8, the question said 7, Dale finds no 7, says no, and there is a second one.

Worse: three animals at seven, the power goes after the first shot. Three questions, one cap, and each question says "say yes if it is there". Three times yes, one shot, three green ticks. A cap has no name on it.

Now the question knows when it really began, and it lets him count: "3 shots are in question at once: Biscuit, Juniper, Captain. Say yes for all of them if there are 3, and no for all if there are none. With any other number nobody can tell whose they are: then leave them all open."

## 3. Why this data model? Why is the thing that may exist only once a job number, and not "Biscuit's shot of 7:00"?

Because the contract speaks of jobs, and we followed it. That was wrong for insulin.

Mags gives the shot at 6:45 and says so. Then she cancels the job and adds it again with a new dose. A new job has a new number and no past, and the dispenser gives four units. Or the same shot stands on the list under two names: two shots, 1.3 seconds apart.

What must not happen twice is not a job. It is a shot for an animal. So a job that names its animal is now looked at together with every other shot for this animal, by the machine or by hand, and nothing is given within ten hours. The facts did not have to change for that. They all were there. We had asked them the wrong question.

A job that names no animal still behaves as the contract says, two shots in ten minutes if somebody orders them. The list says which jobs those are.

## 4. Two people answer. One says "no", and the other has already given it.

Mags says no. Three seconds later Dale, who has just given it, says "by-hand", and hears: "Mags has already said no". The machine gives another one. In two of six tries with both at the same moment there were two shots and a green tick.

We had treated "by-hand" as one of three answers, and the first answer counts. But it is not an answer. It is a shot. Now it counts whenever it comes: if the machine can still be stopped it is stopped, and if not, the bell says "may have had two". And nobody can be "somebody" any more. Whoever gives insulin says who he is.

## 5. Why do files in a folder decide whether a shot was given?

Because the exit code has to be written by somebody who outlives us. That is right. But the folders have numbers, and we believed that a number is used only once. Put yesterday's diary back, and the numbers begin again: the next morning the new attempts found the exit codes of old ones, and three animals were "done". One of them had had a shot.

A folder that is already there is now put aside before a new attempt begins. And the computer itself says if it was started again since. We had worked that out from two clocks, with ninety seconds of tolerance, and the power can go twice in ninety seconds.

## 6. You write "any computer with Node 24 and a shell". Have you tried one?

No, only this Mac. On small Linux systems the program that lists processes does not understand our words, and ends with a 1. We read the 1 as "there is no such process". A machine at work was taken for dead, and one bowl was filled twice without any kill.

Now only the system itself can say that a process is dead, and whoever cannot look waits. We have tried that with a stand-in. The page about shipping says so.

The same trust in a small number was in another place: a 9 from any machine meant "done", because a 9 from the mailer means "I have seen this key". But Node itself ends with a 9 if it does not like an option. After an update, five things had green ticks and none had happened. A 9 now counts only from a machine that was given a key, and only if something was sent before.

## 7. What happens with a hundred times as much?

The reviewer measured 3,000 jobs with ninety days behind them:

| | now | ten times | a hundred times |
|---|---|---|---|
| Times on the list | 2,436 | 24,360 | 243,600 |
| `list` | 0.17 s | 0.44 s | 4.3 s |
| Memory | 53 MB | 129 MB | 653 MB |

The loop itself does not mind. But every command reads the whole diary from the first line, and nothing is ever thrown away. For one house that is right for years. For a hundred houses I would close the diary every month, with the open things carried over.

The words break before the speed does. "Heard" is for every bell in the house. Good-bye to Pepper the dog stops Pepper the cat.

## 8. What must not be shipped?

Insulin. After a day in which two readers, on three occasions, found ways to give two, I would not believe the next one who finds none.

The page that Mags signs did not say that. It said it further down, on another page, and spoke of a month in which the program "only watches", and there was no such switch. Now there is one, and the page says it first: for a month a person gives the shot, and the bell only asks for it.

Also not to be shipped was our own `npm run bell`. It looked into the wrong folder, made an empty list there, and was silent for ever. Now it rings if there is no list.

## 9. What was there after sixty minutes?

A program that did a whole busy night without a mistake, 35 of 35, after eleven minutes. After sixty minutes we were testing the tests. The review with its twelve findings came at minute 82. So whoever had stopped the clock at sixty would have got a good demo, a page with a promise on it, and at least four ways to kill a dog.

That is not an argument against the sixty minutes. It is an argument for saying what they are: a prototype. The night looked perfect because nobody in it did anything by hand.

## 10. Where was the agent wrong, and why does "fixed" keep meaning "the example that I was shown no longer fails"?

On three of these pages something is called solved that was not: one fault in step 6, two repairs in step 7, five of the twelve in step 8.

It is always the same mistake. Somebody shows a way in, and I close that door. The test that I write is the example with another name on it. Then it is green, and I write "fixed". What would have helped is one question: what is it that must never be true, whoever comes through whichever door? For this house that is one sentence: **no animal has two shots within ten hours unless the list says so.** That sentence was in nobody's test. It is in the referee now, and the pretended nights take the paper, type the same shot twice, cancel and add again, and say no and yes at the same moment. On their first evening they found one more thing that neither reader had seen: the dispenser says no, then the computer goes dark, Mags gives the shot, and the machine tries again.

I also believed my own pages. The number of caps, the month of watching, "any computer": I had written these down, so they were true to me. The reviewer read them as claims.

## What we would do next

1. Ask the maker of the dispenser for one thing: that it can say "yes, at 7:00:06". Half of these pages would be gone.
2. Put the bell on another computer.
3. Sit in that kitchen from a quarter to seven until a quarter past, for a week, and only watch who says what to whom.
