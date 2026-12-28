Salt: 1602a440058e70ab5235dde22dd2b96c

# The true cause

## In one paragraph

The agent only ever receives the first 8,000 characters of a tool's answer. That limit is old and was harmless, because few answers were that long. On Sunday 8 November at about 19:05 the order service began to send packaging material and weight with every order line. The answer of `order_lookup` became about twice as long (new customers with one order: median 874 before, 1,591 after). `order_lookup` lists orders oldest first, so for customers with many orders the end of the list, which holds the newest orders, is now cut off. The tool still reports `ok`. The agent does not know that something is missing, takes an old order for the newest one, tells the customer that the box they ask about does not exist, and the conversation ends with a person. It hits mainly weekly subscribers who ask about a current order.

The new agent release, the language model, the campaign and the courier did not cause it.

## Size

Drop: 71.34% solved without a human in the four weeks before (8,992 conversations), 61.28% in the last week (2,745 conversations), so 10.07 percentage points. Duplicate conversation_ids are removed.

Three ways to measure the main cause:

| Method | Points of the drop |
|---|---|
| Generator run with the longer order lines switched off, all random draws the same: 70.93% instead of 61.28% | 9.65 |
| From the visible data: share of conversations with a cut answer went from 3.00% to 24.85%, times the gap in the solved share between cut and not cut (44.7 points) | 9.76 |
| The same, compared inside each topic | 9.90 |

So the main cause explains about 9.7 of the 10.1 points, roughly 96%. A solver who says "about 9 to 10 points, or 90% and more" is right.

## Second contributor

From Tuesday 10 November the agent may refund only up to EUR 30 by itself (before: EUR 40). Handovers with the reason `policy_limit` went from 1.1% to 2.3% of all conversations (in the topics refund and missing_or_damaged: from 5.4% to 12.1%). It costs about 1.2 points counted by handover reason, 1.5 points in the generator (62.77% instead of 61.28%). This one is a decision that works as intended, not a fault.

Both together are slightly more than the drop, because the last week would otherwise have been a little better than the weeks before (mild upward trend and chance: 72.82% without both).

## The evidence in the data

1. `tool_calls.csv`: `response_chars` of `order_lookup` is never above 8,000 in any week, and many calls have exactly 8,000. Share of successful order_lookup calls at exactly 8,000: 5.0%, 7.7%, 5.8%, 7.6% in weeks 1 to 4 and 46.5% in week 5. A pile-up at one exact number is a limit, not a natural length.
2. The limit is old, the length is new. Cut answers exist in all five weeks. What changed is the length of every answer, also far below the limit: for new customers, who have one order, the median went from 874 to 1,591. In the data the jump lies between Sunday 8 November before 19:00 and after 19:00.
3. The outcome follows the cut, not the week. Solved without a human:

| | weeks 1 to 4 | week 5 |
|---|---|---|
| no cut answer | 72.6% (8,722) | 72.7% (2,063) |
| at least one cut answer | 29.3% (270) | 26.7% (682) |

   Conversations with a cut answer failed just as often in the good weeks. Conversations without one did not get worse at all. Only the share of cut answers changed: 2.4%, 3.3%, 2.6%, 3.6%, then 24.8%.
4. It is the cut, not the size: answers of 7,000 to 7,999 characters are solved like all others (75.3% in the good weeks, 71.0% in the last week, 124 conversations). At 8,000 the share falls to 27%.
5. It is not "subscribers": in the last week subscribers who did not need an order lookup are at 74.1%, subscribers with an uncut lookup at 70.7%, subscribers with a cut one at 27.4%. The topics that need no current order (subscription_change, product_question, account_login, payment_problem) did not fall.
6. The transcripts show what is lost: in nearly every conversation with a cut answer the agent names a "last" order that is one or more weeks old, or finds no open order, while the customer speaks of a box from today or yesterday. This also happens in transcripts from the good weeks (for example C33179 on 20 October, C33842 on 22 October, C36854 on 1 November).
7. When the customer gives an order number, the agent makes a second lookup for this one order, gets a short answer and finds it. 97 of 100 such conversations are solved, against 19% of the other conversations with a cut answer. So the order exists and the order service works.
8. The agent looks again: 63% of the conversations with a cut answer have more than one order_lookup, against 11% of the others. The second answer is the same 8,000 characters.
9. The change log has the entry of 8 November (packaging material and weight added to order lines). It does not say that anything could break.

What the data can not show: the setting itself. The solver can only infer that something between the order service and the agent keeps 8,000 characters. A look at the agent's configuration would confirm it.

Right fixes, for judging the answer: send the newest orders first, or leave the packaging fields out for the agent, or return only the last few orders; tell the agent when an answer is cut; raise the limit only as a first aid; watch the share of answers at the limit. Going back to release 3.7 fixes nothing.

## False leads and why each is false

- Release 3.8 (newer language model, from Monday 9 November on app). Looks guilty: 60.2% on 3.8 against 64.0% on 3.7 in the last week, and app fell most (14 points). But it reached app first, and app has the most subscribers. Release 3.7 in the last week is also far below its former level (64.0% against 71.4%). Web was at 63.0% on Monday and Tuesday with 3.7 and at 63.3% from Thursday with 3.8. Without cut answers both releases are at 72 to 74%. True effect: zero.
- Welcome offer, more new customers (14.6% to 22.1% of conversations). New customers are at 72.9% in the last week against 71.4% before. More of them makes the total slightly better, not worse. Without the campaign the week would have been 60.7%.
- Courier delays in the north (6 to 12 November). More order_status questions from the north, but the north fell least of all regions (5.6 points, the others 9 to 14). The changed mix of topics alone would have raised the total by 0.3 points, so it goes the other way. True effect of the delay on the last week: less than 0.1 points.
- Outage of parcel tracking on Wednesday 11 November, 13:10 to 16:40. Visible as timeouts (4.6% of the tracking calls in the week, about 2% before), but only 76 conversations started in these hours. The rest of the week is at 61.4%. True effect: 0.25 points.
- Dutch since 2 November. Solves less (about 50 to 55%), but it was there in week 4 as well and is under 5% of the conversations. Without Dutch the drop is 9.7 instead of 10.1 points.
- Evening shift until 22:00. If people being there drew handovers, 20:00 to 22:00 would have fallen more. The drop is 10.1 points in these hours and 10.1 in all others.
- Shorter help articles since 10 November. `help_search` answers got much shorter (median about 3,000 to 1,700), but product questions are at 82.0% against 79.4% before.
- Slower order_lookup (median about 330 to 440 ms). True, but a side effect of the longer answers. Slow lookups that are not cut are solved like fast ones (72%).
- New database hardware for the order service on 5 November. Nothing in the length of the answers, the errors or the solved share changes on that day.
- Login code by text message since 4 November. More account_login questions, solved share unchanged (66.7% against 64.8%).

## Mess that was put in on purpose

- 43 conversations and 30 tool calls appear twice, some with the rating missing the second time.
- Empty values in region, topic, customer_type, agent_release and some handover reasons; topic sometimes with spaces instead of underscores; upper case language codes in messenger until 20 October.
- A few rows with 0 messages or negative minutes.
- The messenger log did not change to winter time: started_at is one hour ahead from 25 October 03:00 to 3 November 11:00.
- conversations.csv is in local time, tool_calls.csv in UTC.
- The tool log has a gap on 21 October, 01:00 to 07:00, and lacks about 0.5% of the conversations; 26 calls from the engineering team have ids that start with T.
- came_back_3d is empty for the last days, so the share of returning customers looks lower in the last week.
