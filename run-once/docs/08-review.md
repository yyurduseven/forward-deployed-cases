# Review

The reviewer had seen nothing of this. It wrote more than a dozen small programs against ours, and its first line was: "Not into a real kitchen tomorrow."

> The kill and power-cut core held up well. What breaks is the part added for Mags, and it breaks in the lethal direction.

That is the sentence of this case. We had killed the program forty times and let it live through 4,000 nights. And in none of these nights did Mags ever do what she had told us in the first conversation. We had built her wishes last, tested them one by one, and never two at a time.

Twelve findings. All of them were true.

## 1. By hand, then a new dose, and he gets two

> At 6:45 `hand shot Mags`. At 6:49 `change shot` from 3 to 4 units. The dispenser gives 4 units at 7:00:10.

A changed job was a new job with the old name. The new one did not know what the old one had been through. The list showed 7:00 twice, both done, and no bell.

**Fixed at the root.** A changed job is the same job. What has come, what was done by hand and what is still open stays with it.

## 2. Quiet hours for insulin

We had written that texts can have quiet hours. The program accepted them for everything, and they also stretched the hour in which a thing may still be done. The evening shot and the morning shot for the same dog were both given at eight in the morning, 3.7 seconds apart, and the evening one was ten and a half hours late.

**Fixed.** What Mags needs beyond the contract now sits in one field, `care`. Quiet hours are for texts, a bowl is for insulin, and anything else is refused. A field with the same name from somebody else is kept and means nothing.

## 3. Good-bye did not reach the old dose

After a new dose, `cancel` and `gone` only found the new job. The shot of 7:00, which was waiting for a bowl, was given at 7:34, after `cancel` had said ok. And a question about the old one stayed open: Dale said no, and the dispenser gave a shot for Pepper, who was gone.

**Fixed** by number 1.

## 4. Seven o'clock passes while somebody waits for the pen

The command looked at the clock, and then waited for the pen. If seven came in between, it decided with the time of before seven, and both doses were given. Five ordinary commands at the same moment were enough, once in six tries. Moving the hour could also give two shots on one day, or none.

**Fixed.** The clock is read when the pen is in the hand. And whatever hour is moved to whatever hour, at whatever time: every day has exactly one shot. A test tries it in 400 ways.

## 5. "Heard" switched off bells that had not rung yet

At nine somebody hears the bell for one thing, and at eleven the bell for the open door stays silent. So did the bell for a shot that was missed. And "nobody is at work" pushed "may have had two, call the vet" off the list.

**Fixed.** A bell has the moment at which it began to ring. "Heard" is about what has rung.

## 6. Two of our repairs were only half true

> The power goes at 7:00:05 and nothing comes back. At 9:00 and at 19:00 the list still says `working`, no bell.

We had just written a page about a dead scheduler that looks like a quiet one, and it still did, if it died in the middle of a shot.

**Fixed.** The scheduler has a pulse, and it beats at the **end** of a round. Our first version let it beat at the beginning, and then even a full disk had a healthy pulse. The test noticed.

## 7. There were no words for what happens between two people

Mags and Dale both give the shot and both say so: a green tick. Or Dale finds no cap, gives it himself, and truthfully answers "no", and the machine gives another one eleven seconds later.

**Fixed.** The second person by hand means "may have had two". The question says what a "no" does. And there is a third answer, `by-hand`: no, and then I gave it myself.

## 8. The page for Mags promised more than there was

"You hear the bell", and there was only a word in a list. Now there is a small program that rings. "No shot on an empty stomach" was true only if somebody had named the bowl, and nobody was told. The same for the texts: one went out at two in the morning. Now the list says which shots have no bowl and which texts have no quiet hours. In the busy night of the house that is still all of them. And for a lamp that was switched on twice, it recommended syrup and the vet.

**Fixed,** in the program and on the page.

## 9. A bowl that was on time counted as late

If the scheduler was away while the bowl went down, the bowl was full when we saw it, not when it was full. The dog missed his shot.

**Fixed.** The file with the exit code has a time of its own.

## 10. The screen said "NaN:NaN"

Cut the power, wait more than an hour, answer "no": "The shot is given now, at NaN:NaN. One shot." The table next to it said that none was given. We had tested the screen without ever answering the question that it asks.

**Fixed.**

## 11. Faults that no test noticed

Six of them. The worst: with the same key every month, the second invoice would never be mailed, and the list would say done.

**Fixed.** The list of deliberate faults has grown from 54 to 92 by now. And the pretended nights have people in them now, who give shots by hand, change doses and hours, and say good-bye, at the worst moments that we can think of. In 3,000 of those nights the referee found nothing.

One fault outlived even that: a scheduler that takes a machine that slept for one that hangs, and kills it. It only shows if the scheduler wakes up before the machine does. Now there is a test in which it does.

## 12. Without `ps`, every machine is dead

If the computer cannot tell us whether a machine is alive, we took it for dead. One bowl was filled three times.

**Fixed.** If we cannot look, we wait. Waiting is safe, and starting again is not.

## What held

Forty kills and six schedulers at once, with our own tests, twelve cancellations in the very second, a hanging pump, two hours of sleep, fifty bowls and shots in the same second, and, by reading, the two days on which the clock is changed.

## "Fixed"

The word stands on this page twelve times. When the reviewer came back for step 10, five of the twelve could be reached again by another door. It asked why "fixed" keeps meaning "the example that I was shown no longer fails". That is question 10.
