# Review: Ten-hour passes

Hello Ilias,

thank you for this. A pass booking that is simply a normal booking keeps the door, the reminders and the report of bookings working without a line of extra code. I would have done it the same way. The names are good, and so is the text in the README.

It cannot go live yet. Two things cost Dee or the bands money on the first day, and one can. There is a test for each remark in `test/pull-request.test.ts`, with the same number, so you can see them fail.

## Must be fixed before it goes live

**1. Selling a pass makes the month smaller.** `report.ts` knows two kinds of money: `payment`, and everything else is a refund. Your new kind `pass` lands in "everything else". Sell one pass for 220 dollars in November and the report says minus 220. You did not touch that file, and that is why it is easy to miss. The bookkeeper compares this number with the bank.

**2. All hours come back, no matter when.** `returnMinutes` gives everything back on every cancel. Dee wants the same rules as with money: a day before, all; later, half; in the last two hours, nothing; if we cancel, always all. Half an hour before the start, a band gets three hours back today. `refundPercent` already knows the rules, and it also knows about moved bookings. Please use it.

**3. Two bookings at the same moment, and one is free.** `bookWithPass` reads the pass, checks it, and writes it back later. Two requests in between both see eleven hours. I booked twelve hours on one pass, and five were still left. Checking and taking have to happen together, under a lock for the pass. Canceling writes to the pass as well, so it needs the same lock. Take it after the booking and before the room, and add it to the list in `locks.ts`.

## Should be fixed

**4. The phone number is in the log, and on the page.** `passSold` writes `phone`, and `getPass` gives the whole pass to the web page, phone included. The notes say no, and Dee has a reason that has nothing to do with software. The id is enough for the log, and the page needs the hours and the day. If this ever ran live, the old lines have to go too.

**5. If something stops half way, the hours are gone.** The minutes are taken before the booking is confirmed. If the server stops in between, the hold runs out after 15 minutes and nobody gives the hours back. Either `releaseHolds` returns them, or you take them in the same step as the confirmation.

**6. The live store does not know passes.** `getPass` and `putPass` are new in the `Store` interface. `MemoryStore` has them, and all tests use it. The store behind the live system is handed in from outside, and until somebody teaches it, the first sale ends in an error. Who can change it?

## Small

**7. `book` answers differently now.** You wrote that nothing changes for normal bookings. Almost: it asks for the price first and checks the time later. An unknown member at a closed hour used to get `closed` and now gets `unknown-member`. The page may show the wrong sentence. Checking first and asking for the price afterwards brings the old order back.

**8. `Date.now()` in `sellPass`.** Everything else asks `ctx.clock`, also three lines further down. It works in production, but no test can check when a pass runs out. That is probably why there is none.

**9. `validUntil` goes to the page as a number.** All other times that leave the system are house time, like `2026-11-20T19:00`.

## Two questions, for Dee and not for you

- A band can book Room 1 with a pass and then move to the Big Room for nothing, or to a day after the pass has run out. For card bookings the notes allow the first one on purpose ("the price stays"). For passes nobody has decided it.
- What does a band get for the rest of its hours after a year?

## Looks wrong, and is fine

- `11 * 60` for a ten-hour pass. That is the deal on the flyer.
- A booking with a price of zero. The money came in with the pass.
- The id of a pass in a field called `bookingId`. You wrote it down, so it is fine.

## How we go on

I repaired nine things in the meantime, five of them in files that you changed too, and I also changed `index.ts` and `types.ts`. Your change no longer applies as it is, so please start from the new state. Dee knows that it will not be Friday. She said: "A week late I won't like, but that I can live with."

If you like, we do number 3 together. It is the only one that is hard.
