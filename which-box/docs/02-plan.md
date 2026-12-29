# Plan

## The first version

**The sentence that everything hangs on.** Nobody chose the boxes by chance, so the box gets the praise and the blame for everything that goes with it. In the exports one workshop hurts two to three times as many baths as the other, and for one size this workshop packs almost everything compact and the other almost everything roomy. Whoever compares the two boxes there compares the two workshops.

So the question is not "how many compact baths were hurt". It is: **what if the same parcels had gone out in the other box?**

**What one hurt bath is.** One parcel, hurt or not. A complaint, a return and a review about the same parcel are one. We read what the customer wrote, and the topic that somebody clicked counts only if nothing was written. There are about 80 different sentences in a year. A person can read these, so we do that, one by one, and write down for each: hurt on arrival, or not. "My back is broken from carrying it up the hill" is not. "Two pieces. I ordered one" is. A sentence that nobody has read yet is judged by simple rules, and shown as unread.

**Which box it really was.** The slip says what somebody wanted to pack. The carrier's machine has measured what went out. On about one parcel in twenty the two disagree. We believe the machine, with the sides in any order and in any of three units. If the machine has nothing to say about a parcel, we do not use it for the comparison.

**Which weeks count.** People report for 30 days. A parcel that was delivered less than 30 days before the export still looks healthy. We leave those out, for both boxes.

**The fair comparison.** For each size alone:

1. Estimate the chance of being hurt from the box, the workshop, the carrier, the distance and the season, with a small logistic model that is written out in the code. No library.
2. Take **all** parcels of this size that were delivered, and let the model pack them all compact, and then all roomy. The difference between the two worlds is what the box does.
3. Freight is not estimated. It is in the price list, for the same parcels, at the prices of today.
4. Draw the parcels again five hundred times, by chance and with a fixed seed, and do 1 to 3 again each time. The middle 90 percent of the results is the range.
5. If zero is in the range, or one of the boxes has fewer than 50 parcels, the size is undecided. That is an answer.

**The daily check and the weekly card** are bookkeeping, with one rule: nobody is accused because of a line that cannot be read.

## What comes out

1. `box.ts`: the three commands of the contract.
2. The page that Marguerite signs: one line for each size, with the reason, the range, and what we do not know. For each open size, how many weeks of "every second bath" it would take.
3. The card for the coffee machine. No names, whole numbers.
4. The list of questions for Agnes and for Grumley.

## How we know that it is right

- Worlds of our own, made up with a known truth, in which we know what the box does. We count how often the true number lies in our range. If 90 percent is written on it, it has to be about 90.
- The same comparison done in a second way, without a model: only parcels that are alike in workshop, carrier and season, box against box. The two have to say the same, or we have to know why.
- The hidden exam, at the end, once.

## What we leave out

The baths of the garden centers, because they are not in the files. The dollar ten that Agnes pays for cardboard: it is on the page, but not in the rule. A price for each size. Colors.

## The time

Ten minutes for this and its attack, five for the page and the design, forty for the build. If the range is not honest in our own worlds after half the time, the page and the card wait and the range does not.

## Eight objections, and what we did with them

A separate agent attacked the plan before a line was built. It worked with the real exports for ten minutes and built our model itself. All eight were right, and three of them changed the plan.

### 1. "Undecided" is secretly "compact"

> Heron: both workshops switched on January 26. Since then 57 compact and 5 roomy went out, before that only 9 compact in the whole year. Nobody approved it. The 30-day cut removes exactly the new practice. The plan prints "undecided", and every heron stays compact.

**Changed:** "undecided" says what goes on meanwhile. If the habit changed not long ago and nobody approved it, the line for this size says so, with the day. And if a box was only used in months in which the other one was not, the range has to be so wide that nobody can decide on it. (It was not, see step 8.)

### 2. The roomy pack is not one thing all year

> Slow River, roomy heron: 15 hurt of 220 before October 1, 25 of 113 after. Grumley, same box, same winter: 5 of 260, then 2 of 99.

**Changed:** we do not know what happened there, and a model that averages it hides it. The page has a question for Agnes: "What changed in the roomy box around October 1?" It is asked before anybody calls that box the gentle one. (We forgot it, the reviewer noticed, we built it, and then the seal showed that nothing had changed at Slow River at all. See step 10.)

### 3. One "undecided" hides two workshops

> Starling, Grumley: compact is better by $1.43. Slow River: roomy is better by $2.46. The average of $0.33 describes neither.

**Changed:** the box may help one workshop more than the other, and the model has to allow that. The rule has one line for each size, as the company wants it. The page shows both workshops under it.

### 4. "Every second bath for a month" answers none of the open sizes

> Starling: if the truth is near $0.33, it takes about 46,000 starlings, or 37 years. Heron: about eight months. Goose: 50 of each box take 19 months.

**Changed:** this was our favorite answer, and Marguerite's, too. It was wrong. For each open size the page now says how long it would really take. And for starling it says something better: it hardly matters, at most two dollars either way, so choose by something else. Agnes would know something.

### 5. Agnes is accused by structure, and not by chance

> 40 percent of Slow River's "roomy" crows went out compact, every month. Everywhere else it is 2 percent. This may be the answer to "what they do when they run out of roomy boxes".

**Changed:** 24 lines with "packed wrong" are 24 accusations. "Did you run out of roomy boxes for crows?" is one question, and it is the one that Marguerite wanted to ask. The daily list goes out grouped, with what the slip says next to what the machine says. And a parcel that another invoice shows in the other box is not on it.

### 6. Monday's papers say the opposite of the truth

> On the Sunday night of a week, 38 of the 667 hurt baths that were known later had been reported. Card for week 8: 0 hurt of 144. The first card after the rule will look like a triumph.

**Changed:** the card that hangs next to the coffee machine is the last week that is complete. Freight is called freight, and next to "saved" stands what the hurt baths of these parcels cost. And "I want to know the next morning" cannot be done: the carriers send one invoice a month. That is a sentence on the page, and a telephone call for Lionel.

### 7. Two things that the plan did not say

> 191 of 1,254 hurt reports came after the 30th day. 999 parcels are in the list twice or three times, and in the first copy 963 of them are still "on the way".

**Changed:** both were in our heads and not on paper. A late report does not count. Copies of a parcel are put together by what they say and not by their order: delivered beats on the way, something beats nothing.

### 8. Five hundred redraws are not honest where there is little

> Compact herons with one of the carriers: 0 hurt of 5. In all 500 redraws it stays 0, and the range looks certain.

**Changed:** no redraws. We start from "we know nothing, but it is not absurd", and let the parcels move us away from it. Where there are few parcels, the range stays wide by itself. It is a small calculation without any chance in it, so the same data give the same answer in any order. Whether the 90 percent are 90 percent, our own worlds have to show, and among them are the nasty ones from this list.
