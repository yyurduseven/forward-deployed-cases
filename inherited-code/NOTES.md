# Notes

Rules as Dee explained them, first to the developer before us and in November 2026 to us. If the code and this page do not agree, ask her. The page we inherited is in `before/NOTES.md`.

## Rooms and times

- Closed on Thanksgiving, Christmas Day and New Year's Day. Every other holiday is a normal day. (New in November 2026.)
- The hours of each house are in `houses.ts`. A booking has to fit into the hours of its day. It may end exactly when the house closes. No house is open past midnight.
- Bookings start on the hour or at half past, last one hour or more, go up by half hours, and end at eight hours.
- A room is never given to two bands at the same time. Back to back is fine, bands change over quickly.
- The web page shows a start as free if one hour can be booked from there. What it shows has to be true: every start on the list can be booked, and every start that can be booked is on the list.
- When a band books, we keep the room for 15 minutes so that they can pay. If they do not pay, everybody can have the room again. The job for that runs once a minute.

## Prices

- The room price is by the hour, half hours cost half.
- Evening: the booking starts at 18:00 or later, 20 % on top. Mill Yard takes 30 %.
- Weekend: the booking starts on Saturday or Sunday, 15 % on top.
- Both count from the room price. The start decides for the whole booking. 17:00 to 21:00 is not an evening booking. Dee wants it simple.
- Long bookings: 4 hours or longer get 10 % off, counted from the price with everything on top.
- Members: 10 % off for regular, 20 % off for resident, counted after the long booking discount. It counts if the membership is still valid on the day of the rehearsal, the last day included.
- Every line on the bill is rounded to whole cents, half a cent up.

## Paying

- A card event counts once, no matter how often it comes. We remember its `id`, not the `delivery`.
- Nobody holds a database session while waiting: not for the card provider, not for the text gateway, and not for a turn on the same booking. Use `ctx.outside` and `ctx.locks`.
- If the money comes after the 15 minutes: the band gets the room if it is still free and the start is not over, otherwise all the money goes back.
- If a card is declined the band can try again until the 15 minutes are over.

## Moving

- A paid booking can be moved until 2 hours before it starts, to any room of the same house. The length stays, and the price stays too, even if the new time would cost more or less.

## Canceling

- The band cancels 24 hours or more before the start: all the money back.
- The band cancels later than that: half. Less than 2 hours before the start: nothing.
- We cancel: always all the money back, no matter when.
- The room is free again at once.
- If the card provider does not take the refund, the booking is canceled all the same and the refund stays `open`. `retryRefunds` runs every ten minutes and sends the open ones again until they are taken.

## Doors

- A code has five digits. It opens the front door and the room of the booking, from 10 minutes before the start until 15 minutes after the end.

## Reminders

- Every band with a paid booking gets one text with place, time and code, one day before the start. (It was 3 hours until May 2026.) If they booked later than that they get none, they have just seen the code.
- If the gateway says no, the text is tried again on the next round, and then less and less often.
- If the gateway does not answer, the text may have arrived. It is not sent again. Dee: "twice is worse".
- Both kinds are on the list that `node src/cli.ts texts` prints, so that somebody can call the band.

## The month

- The report goes to Dee and to the bookkeeper. Money counts in the month in which it moved at the card provider (`at`), in house time, not in the month of the rehearsal and not when the event came in. The bookkeeper compares it with the bank.

## Other things

- Nobody asks the computer for the time except `clock.ts`.
- No names, phone numbers or door codes in the log. Phone numbers never leave the houses, not in lists and not on paper.
- If the door fails and a band waits ten minutes or more, that hour is free. They do not have to ask.

## Notes to self

- **Codes have no 0 and no 5, leave it like that.** On our keypads 0 clears what was typed so far, and at the Depot the 5 sticks and comes twice. I "cleaned up" the list of digits once and we had bands in the rain.
- **`firstStart` is not a leftover.** For the refund we count from the earliest start a booking ever had, not from the current one. Some bands moved tonight's booking to next month, and an hour later they canceled that one with all the money back. Dee was not amused. So after a move the old start still counts, and once it is over there is nothing to get back. If they move to an earlier time, the earlier time counts.
- Split `booking.ts` one day.
