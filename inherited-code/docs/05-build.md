# Build

The box was 60 minutes. Dee's page came first, then the repairs, then the answer to Ilias.

## The page for Monday

> **What happened on Friday, November 20**
>
> On Friday evening many of you stood at a red light with the right code. Your code was right. The mistake was ours, and it was two mistakes.
>
> **The first one happens every evening.** We tell you to come ten minutes early. The doors did not know that. Until the full hour they said no.
>
> **The second one happened on Friday.** The day before a rehearsal, our computer sends you a text. On Friday from half past six on, the company that carries these texts was very slow. Our computer waited for it, text after text, and while it waited it kept a line to our records open. We have four such lines. At three minutes past seven all four were waiting for texts, and nothing was left for the doors.
>
> **When the doors did not work, although it was your time**
>
> | House | From | To | |
> |---|---|---|---|
> | The Depot, front door | 19:03 | 19:14 | opened twice in between |
> | Mill Yard, front door | 19:04 | 19:12 | opened once in between |
> | Mill Yard, Room 3 | 19:03 | 19:10 | |
> | Canal Street, front door | 19:05 | 19:09 | |
> | Canal Street, Room 2 | 20:03 | 20:07 | |
> | Canal Street, Room 1 | 20:15 | 20:20 | |
> | Mill Yard, front door | 20:28 | 20:32 | opened once in between |
> | Mill Yard, Room 1 | 20:30 | 20:31 | |
> | Canal Street, front door | 20:28 | 20:31 | |
>
> Red lights of less than a minute are not in the list. Before seven, eight and nine the front doors were red for up to seven minutes, because of the first mistake.
>
> **What you get.** If you waited ten minutes or more, that hour is free. You do not have to ask. If you are not sure how long it was, tell us.
>
> **What we changed.** The doors open ten minutes early. They no longer have to share their lines with anybody who is waiting. And if we do not know whether a text has arrived, we do not send it again. My nephew says thank you.

**For Dee only:**

- No light was red for ten minutes without a break. The longest was 6.7 minutes, at Room 3 in Mill Yard. But a door that opens once lets one band in, and the next one starts to wait again. The log knows doors and not people. Believe the three bands, and ask Teddy, Wes and Rosa.
- One band tried to cancel at 19:05, got an error, and did not come back. It is booking `b-208d8e8f`. Please look it up and treat it as canceled at 19:05. If that was more than a day before their time, they get everything back.
- Six bookings failed as well. Nobody can say who that was.
- The report for October stays wrong. The repair stops new double entries, it does not remove old ones. The list below names them, and the bookkeeper can cross them out.

## Why it was not the card company

Ilias had a proof: he blocked the events, and the errors stopped. Here is what the log says.

- **Who held the four lines.** The job that sends the reminders held them for 31,438 seconds in four hours. Everything else together, doors, page and card events, held them for 18 seconds. The longest card event took less than a tenth of a second.
- **When it began.** The first slow text was at 18:30. The card company had its trouble from 18:50.
- **Why at seven and at eight.** Texts go out exactly one day before. At seven, all the bands that play tomorrow at seven become due. On Friday two were still waiting from half past six, and six came on top. With eight texts, at 30 seconds each, a round takes four minutes. A new round starts every minute. Four rounds, four lines.
- **Why the restart helped for four minutes.** It threw away the rounds that were running. Four minutes later there were four new ones. The card events had nothing to do with it.
- **Why the errors stopped.** Ilias turned the events away at 20:50. The last error was at 20:46, four minutes before that. By then a few texts had gone through, and six were left. Six texts keep three lines busy, and one stays free for the doors. At 21:00 the next bands became due, that made seven, and at 21:04 it was red again.
- **Why the nephew got ten texts.** The gateway delivered them and answered too late, or not at all. Our program believed that they had not gone out, and tried again and again.

Two weeks earlier Ilias had raised the waiting time from 5 to 30 seconds, for a good reason: some bands got no text. With 5 seconds, eight texts take 40 seconds, and a round is over before the next one starts. It never showed, because nobody writes down a text that gets no answer. That line has the level "debug", and debug is not kept.

A bigger database plan, as Ilias proposed, would have moved the problem to the first evening with more bands.

## The repairs

| What Dee saw | What it was | Where |
|---|---|---|
| Red light until the full hour | seconds where the rest of the file has milliseconds | `settings.ts` |
| No money after the burst pipe | two questions in the wrong order | `booking.ts` |
| 52.80, then 57.20 | one house wrote its price into the rules of all houses | `pricing.ts` |
| Nine in the morning on November 1 | counted from midnight on a day with 25 hours | `availability.ts` |
| Looks full, and the room is empty | nobody told the page that the room was free again | `booking.ts` |
| The paper says more than the bank | remembered the delivery and not the event. If the band had canceled in between, all the money went back a second time, also when nothing was due | `payments.ts` |
| Nobody saw it: exactly four hours | "longer than" where the rule says "or longer" | `pricing.ts` |
| Nobody saw it: two bands, one room | locked the room that a band leaves, not the one it goes to | `booking.ts` |
| Nobody saw it: a refund that failed | asked for an answer and did not look at it | `booking.ts` |

And three things that were not on Dee's list, but in her answers: closed days, a reminder job that never meets itself, and a list of bands whose text got no answer.

One of the 35 tests that we inherited failed after the repairs. It said that the discount starts above four hours. The test was wrong, and it had protected the fault.

## Who was wronged

`node src/cli.ts wronged` reads the file with the bookings and changes nothing. It lists refunds that never arrived, refunds that were too high, events counted twice, prices that were too high, rooms with two bands, and evenings sold for Thanksgiving. Booking numbers and amounts, no names. The file does not say who canceled a booking or that it was moved. Where that matters, the list says "to check" and what to look for. What the bands get is for Dee to decide.

`node src/cli.ts texts` prints the bands that may not have got their text. That list has names, because Dee asked which band, and no phone numbers.

## Halfway: carry on, or cut?

**Carry on** with the screen, because a fault that you can see is easier to believe. **Cut:** building the regular slots, splitting `booking.ts`, and a new alarm. The alarm is on the list for shipping.
