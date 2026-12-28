# Ten-hour passes

From: Ilias
Into: main
Status: waiting for review

Dee has wanted this since the spring, so here it is.

A band buys a pass at the front desk and pays ten hours of a room up front, on the card terminal there. Ten paid, eleven to play, that is the deal on the flyer. The pass is good for that room and every room that costs no more, evenings and weekends included, for one year.

What is new:

- `sellPass`, `getPass` and `bookWithPass` for the web page. The old calls stay as they are.
- A booking with a pass is paid at once and has its door code right away. No card, no 15 minutes.
- When a booking is canceled the hours go back on the pass.
- The sale goes into the ledger, so Dee sees it in the month report without any extra work.

I pulled two small helpers out of `book` so that both ways of booking share the checks. Nothing changes for normal bookings. All old tests pass and there are four new ones.

Would be great to have it live before Friday, the flyers are printed.
