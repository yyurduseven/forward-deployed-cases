# Build

The box was 60 minutes. The first half went into the diagnosis, the second into a screen on which anyone can look for the cause themselves.

## The answer for Helen

**What happened.** On Sunday evening, 8 November, around seven, the agent stopped seeing the newest orders of your most loyal customers.

When the agent looks up a customer's orders, it gets a list with the oldest order first. That list is cut off after 8,000 characters, and nothing says so: the log shows "ok". That Sunday, shop engineering added packaging material and weight to every order line, for the recycling report. The lists grew, and for customers with many orders the end fell off. The end is this week's box.

So a subscriber asks "where is my box?", and the agent answers "your latest box was delivered on 27 October".

**How sure we are.**

- Before that Sunday, 2.9% of all conversations had a list that was cut off. In the bad week it was 24.8%.
- When the list is cut, the agent solves about 27%. When it is not, about 73%. Both numbers were the same before the drop. The agent did not get worse. It met the same old trap more than eight times as often.
- It began on Sunday, between 18:47 and 19:52. The welcome offer, the late shift and the new release all started on Monday or later.
- It is not that these customers were always difficult. Take the subscribers in the middle, by length of their list. Before, 70.5% of their conversations were solved and no list was cut. Now every list is cut, and 23.6% are solved.
- Something was added to every list, not to some. Even the list of a new customer nearly doubled, from 874 to 1601 characters.
- We weighed all eight suspects at once, each with the others held still. The cut lists cost about 9.7 of the 10.2 lost points, likely between 9.0 and 10.4.

**What is a conclusion and not a measurement.** That the newest order is the one that falls off: the files only hold the length, but the conversations say it again and again. And that it was the packaging lines: they are the only entry in the log that fits, but the log gives a day and no hour. Shop engineering can settle both in ten minutes, with the time of the release and one raw list from before and after.

**It was not the welcome offer.** New customers did as well as before: 71.5% solved, now 72.9%. They have few orders, so their lists are short. But you are right about your week. Your team got about 417 more conversations than usual, and 138 of those came from more customers writing at all, 79 of them new ones. The offer filled your queue a little. It did not lower the number.

**It was not the new release.** We see no effect of it: somewhere between a gain of 1.3 and a loss of 2.8 points. With a cut list, the old release solves 26.9% and the new one 26.7%. Going back takes an hour and would not bring the number back.

**A second, smaller thing.** Conversations about refunds and damaged goods got worse, also without a cut list. That fits the lower refund limit, and the day fits too. The agent gave "policy limit" as its reason in 92 of 1658 such conversations before, in 1 of 54 on Monday, and in 47 of 285 from Tuesday on, when the limit came down. It costs about 1.3 points, likely between 0.5 and 2.1. Two things keep us careful. The agent picks that reason itself, and such conversations had already been a little worse from the Saturday before. The files hold no amounts, so for more than that you have to ask finance.

The two add up to a little more than the drop. That is possible, because other things went slightly better in the same week.

## What to do now

1. **Today, shop engineering:** leave the packaging lines out of what the agent receives. The recycling report can have them, the agent does not need them.
2. **Today, the agent team:** when a list comes back with exactly 8,000 characters, ask the customer for the order number and look up that one order. This already worked 100 times out of 103, while asking for the whole list again worked 10 times out of 484. Do not expect 97% for everyone: these were the customers who had their number at hand.
3. **This week, both together:** newest order first, and an answer that says "there is more". The trap was there before November and cost about 1.3 points every week.
4. **Not now:** do not go back to the old release and do not stop the offer.
5. **From tomorrow, the data team:** look at the number by day, and at the share of cut lists. That share is the alarm.

**And for you, Helen:**

- **Keep the agent on.** Three out of four conversations never met this problem, and there it is as good as in October.
- **Keep the extra shift** until the fix is live and the daily number is back near 71%.
- **Plan for about 140 extra conversations a week** after that, while the offer runs. About 277 of the 417 should end with the fix.

One more thing about the number itself. It counts a customer who gives up as solved. If you only count customers who also did not write again within three days, it fell from 63.8% to 54.0% on the days we can check. The drop is about the same size. The level is lower than the report says, and it always was.

## Halfway: carry on, or cut?

At half the scope the diagnosis stood. **Carry on** with the tool and the screen. **Cut:** a general chart builder and a file upload.

This answer was published before the seal was opened. The commit has the time. Steps 7 and 8 corrected parts of it, also before the seal was opened, and say which. The main cause did not change.
