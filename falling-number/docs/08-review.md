# Review

The reviewer got the files, the code and the answer for Helen, but not the author's notes on tests and faults. It did its own analysis first, in another language, and then compared.

**The main cause held.** The reviewer found the same thing with its own code, and added two proofs that the author had missed:

- Lists of 7,000 to 7,999 characters are solved 71% to 76% of the time. At exactly 8,000 it is 27%. So it is the cut, not the length.
- New customers' lists grew by a factor of 1.83. Apply that to the old lists of subscribers, and you expect 71% to 72% of them to be cut. The real figure is 71.6%.

Then it took the answer apart.

## 1. The screen blamed what the answer had cleared

> I pressed "Agent release 3.8". It says "Explains 2.2 of 10.2 points". The answer says going back fixes nothing. The three suspects with points add up to 14.6 of 10.2.

**True.** Each suspect was tested alone, and not all by the same rule.

**Changed.** All eight are now weighed in one calculation, each with the others held still. Two of them cost something: the cut lists, about 9.7 points, and the refund limit, about 1.3. For the other six there is no loss to be seen. The screen shows the range each time.

## 2. Helen got nothing that she can decide herself

> She said she decides only her team and its shifts. None of the five steps is for her team. She fears switching the agent off, and the answer never says "keep it on".

**True, and the most embarrassing one.** She had answered exactly this question in step 1.

**Changed.** Three lines for her: keep the agent on, keep the extra shift until the fix is live, and plan for about 140 extra conversations a week after that.

## 3. "At most" was not a maximum

> 1.4 is the middle estimate, not the limit. And "the day fits too" is only half true: the solved share of these conversations fell before the limit changed.

**Changed.** The refund limit now has a range, 0.5 to 2.1, and the answer names the two reasons to be careful with it.

## 4. Failed calls were counted as successful ones

> The code says "0 means the call failed". But 95 failed calls have a length above zero. The right count is 100 of 103, not 101 of 114.

**True.** The column `status` had the answer all along. The test compared the text with the same wrong code, so it was content.

**Changed.** Only calls with the status "ok" count, and a test has a failed call with a length in it.

## 5. The screen lost a minus sign

> It opens with 0.5 points from a different mix and 10.7 from worse results. That adds up to 11.2, not 10.2. The mix gained half a point.

**Changed.** It now says "gained" and "cost". This was the same mistake as in step 7, an absolute value that hid a sign, made a second time in the same work.

## 6. More was a conclusion than the answer admitted

> That packaging lines made the lists longer is not in the files. "Between 18:59 and 19:19" is too exact. "Fixes nothing" was shown only for cut lists.

**Changed.** The answer names what is concluded and how shop engineering can settle it in ten minutes. The window is wider, 18:47 to 19:52, and the release gets a range instead of a verdict.

## 7. "The real week was worse" made the drop look bigger

> Every week is worse than its number if you subtract the people who came back. The drop itself is about the same.

**Changed.** The answer gives both numbers for both periods. The level is lower than the report says, the drop is not bigger.

## 8. The tool does not do what was promised

> The dates are fixed. Sunday is left out without a word. The clock knows only the change of October 2026.

**Changed in part.** The screen says that Sunday is left out and why, and the clock now uses the real calendar of any year. The dates are still fixed. The one-page plan now says plainly that this is the diagnosis of one week and not yet the planned tool.
