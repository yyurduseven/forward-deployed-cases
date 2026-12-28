# Design

Most of this page is about code that already exists. The first question is not "how do we build it?" but "what does it promise, and does it keep it?"

## Every rule, and where it lives

We took the notes and Dee's answers, sentence by sentence, and looked for the place in the code. Most rules hold. Nine do not, and one is a rule that the code has never heard of.

| The rule | Where | What the code does |
|---|---|---|
| The code opens 10 minutes early | `settings.ts` | 600 milliseconds early. Everything else in the file is in milliseconds, this one is in seconds |
| We cancel: all the money back, always | `booking.ts` | asks first if less than 2 hours are left, and then gives nothing |
| Mill Yard takes 30 % in the evening, the others 20 % | `pricing.ts` | the first question about Mill Yard changes the 20 to 30 for everybody, until the next restart |
| Every start on the page can be booked, and the other way round | `availability.ts` | counts minutes from midnight. Wrong on the two days a year that have 23 or 25 hours |
| Unpaid for 15 minutes: everybody can have the room again | `booking.ts`, `cache.ts` | frees the room, and does not tell the page, which remembers "full" for up to half an hour |
| A card event counts once | `payments.ts` | remembers the delivery, which is new each time, and not the event |
| 4 hours or longer: 10 % off | `pricing.ts` | longer than 4 hours |
| A room is never given to two bands | `booking.ts` | moving a booking locks the room it leaves, not the room it goes to |
| A refund that fails stays open and is tried again | `booking.ts`, `payments.ts` | asks for the answer and does not look at it. The refund counts as sent |
| Closed on Thanksgiving, Christmas Day and New Year's Day | nowhere | sells them |

Several of them only show when two files are read together. The one with the four hours is protected by a test that says the wrong thing in clear words.

## What Friday teaches the design

There are four connections to the database, and every call takes one at the beginning and gives it back at the end. Also the call that sends the reminders, and that one spends its time waiting for somebody else: up to 30 seconds for each text, one after the other. Every minute the timer starts the next one, whether the last one is finished or not.

So the repair is not a number. It is three rules:

1. **Nobody holds a connection while waiting for somebody outside.** That goes for texts, and in the same way for the card provider, which has not hurt us yet.
2. **A job never meets itself.** If a round is still running, the next one does nothing.
3. **"No" and "no answer" are two different things.** After a "no" we try again. After no answer the text may well have arrived, so we do not send it again and put the booking on a list.

## The regular slots, on paper

| Thing | What it is | Why like this |
|---|---|---|
| slot | band, room, weekday, start as house time ("19:00"), length, first day, last day or none, saved card | the time is a time on the wall, not a moment. Otherwise the band has to come at 18:00 after the clocks change |
| evening | one booking with `slotId`, and until the card is charged with a new status, `reserved` | once it is paid it is a booking like any other: door, reminder, moving, canceling and the report work without a change |
| exception | day, and why: skipped, taken, closed, card failed, moved | an evening that does not take place is a fact and not a hole |
| price | the price of the room, with the day from which it counts | "what's charged already stays" |

**Eight weeks ahead.** A job makes the evenings of the next eight weeks into bookings, once a night. Not a year: a slot can end. Not on demand: somebody else would take the room.

**Why a new status.** Today an unpaid booking is let go after 15 minutes, cannot be moved, and gets no text. All of that is right for a hold and wrong for a Tuesday. `reserved` keeps the room, can be moved and skipped, and has no door code. The page has never seen this word, so the page has to learn it first.

| Dee said | In the design |
|---|---|
| whoever was there first stays | the slot asks for the room like everybody else. If it is taken, the evening becomes "taken" |
| the page shows it before they say yes | a preview call that changes nothing and lists the eight evenings |
| another room at the price of their own | the evening keeps the price of the slot |
| three skips in three months, then she calls | count, tell Dee, and do nothing else |
| a new price four weeks before | the day of the new price has to be at least 28 days away. Evenings from that day on that are `reserved` get the new price, also the ones that exist already. Paid ones never change |
| free until 24 hours before | the card is charged two days before, so on the last day a free skip is a refund |
| charge two days before, text at once if it fails, again the next day | a job by the day. Each try is written down before it goes out |
| 24 hours before, still no money: the room is free again | the evening ends as "card failed", and the band gets a text |
| two weeks in a row: stop, but she calls first | a list for Dee and a button. The computer stops nothing |
| two weeks' notice, one button | the last day is set. Evenings before it stay, `reserved` ones after it are let go at once |
| no surprise | if an evening later than the first eight is taken, the band hears it on the day we find out, not on the day itself |

**What we cannot build yet.** Today a card is charged when somebody opens a payment page. A charge without the band needs a saved card, a sentence that the band agrees to, and a provider who offers it. That is the first question, before any code, because without it the feature is only a reminder to pay.

**What Dee has to decide.** A member price can run out in the middle of a slot. And what about a band that wants its Tuesday in a room that another slot has every second week?

**In which order.** First the slot without money: the evenings are held and paid by hand as today. That alone stops the tears. Then the saved card. Then notice and skipping on the page.

## Where it can break

| What goes wrong | What we do |
|---|---|
| A repair changes an answer that the door system relies on | A test of every public answer, written before the first repair |
| The repaired page sells an evening that Dee promised on the phone | The houses look through four weeks first |
| Old bookings have a refund that counts as sent and never was | A list, read-only. Nobody sends money automatically |
| An event that was counted under its delivery comes again after the repair | Both are remembered, the old way and the new one |
| The text gateway is slow again | Doors and page do not notice. Dee gets a list of bands without an answer |
