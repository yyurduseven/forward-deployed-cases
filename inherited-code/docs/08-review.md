# Review

The reviewer first did the whole job alone. It read the old code, the change by Ilias and the log, and wrote its own list, before it saw a line of ours. Then it compared.

**The nine faults:** the same nine, on both lists. **The cause of Friday:** the same. **The review for Ilias:** its first six remarks were on both lists.

Then it went through our pages, sentence by sentence, and through our new code. The repairs held. Much of what we had built around them did not. Fourteen findings, all of them could be repeated.

## 1. Our list of wronged bands named the wrong bands

This was the worst one, because Dee pays by that list. It compared what a band had paid with today's price for the room. But a band that moves to a cheaper room keeps its old price, and that is the rule. So the list wanted to give such bands money back. And it left out refunds for rehearsals that were more than 30 days away.

**Changed.** The list no longer asks "is this the right price?". It asks "is this exactly the wrong price that one of the two faults makes?". The 30 days are gone.

## 2. One of the nine faults had also paid out money

We had written that an event that comes twice makes the report wrong. It does more. A band cancels an hour before the start and gets nothing back, by the rules. Then the payment event comes a second time, finds a canceled booking, and sends back everything.

**Changed.** The repair had fixed that too, but nobody knew it was there. It is in the text now, it has a test, and the list asks about such bookings.

## 3. "Only The Depot was red for more than ten minutes" was false

The door had opened twice in between. Our tool counted from the first red light to the last one.

**Changed.** No light was red for ten minutes without a break. The page for Dee now says what the log can tell and what it cannot, and that she should believe the bands.

## 4. The page for Monday left out half of the red lights

38 times on that Friday, a right code got a red light because of the other fault, the ten minutes. We had repaired it and then forgotten that it was also there on Friday.

**Changed.** The page names both mistakes.

## 5. A band tried to cancel, got an error, and gave up

It is one line of 932. It may have cost that band the free day.

**Changed.** Dee gets the number of the booking.

## 6. The plan for the Tuesdays did not fit Dee's own words

A new price is announced four weeks before, but we make evenings eight weeks ahead. And "one normal booking" was wrong: a booking that is not paid is let go after 15 minutes.

**Changed.** There is a rule for prices, a new status for evenings that are not paid yet, and four small things that she had said and we had dropped.

## 7. The list of bands to call did not say which band

Dee had asked for exactly that. Ours had the booking and, of all things, the door code. And a phone number that is always refused was tried 1,440 times a day and never came on the list.

**Changed.** It has the band and no code. After three refusals a band is on the list, and the tries become rare.

## 8. Another room while the text is under way

The band got a text with the old room, and no second one. The old code did the same.

**Changed.** The new room gets its own text.

## 9. Coming back to a full house

When a call had waited outside and found no free connection on its return, it gave up. But something had already happened outside: a payment page was made, or money was on its way.

**Changed.** Coming back goes to the front of the line and never gives up.

## 10. Our review for Ilias was wrong in places

We had praised his two helpers. One of them changes the order of the checks, so the page gets another error than before. We had also missed that a pass shows the phone number to the page, and that the live store does not know passes at all.

**Changed.** The review has nine remarks now, each with a test of the same number.

## 11. One bad answer took the text from two other bands

If the gateway failed in an unusual way, the round stopped, and the bands behind that one had to wait. New with our repair.

**Changed.** It counts as a refusal, and the round goes on.

## 12. Numbers from an older run

Two numbers in step 7 came from a script that was not in the repository.

**Changed.** The script is there, and the numbers are from it. The reviewer also found the best argument against the theory of the evening. We had missed it: the errors stopped four minutes **before** Ilias turned the events away.

## 13. What the repair does not repair

The report for October stays wrong, because the double entries are still in the file. And our own log would have blamed the reminder job again, for time in which it no longer holds anything.

**Changed.** Dee is told about October. The log now says how long a call was without a connection.

## 14. The screen

The result was not read out to people who cannot see it, and right or wrong was only a color.

**Changed.** Both.

## What did not break

65,520 prices against the reviewer's own model. The page against real bookings on twelve days, with both clock changes. 300 races between two moves, late money and a booking. Old events that come again after the repair.
