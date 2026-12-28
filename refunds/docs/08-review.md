# Review

A third agent got the finished code, the customer's answers, the one-page plan and the design. It did not see the author's own notes on tests and faults. It was asked to make the case against the system, and it proved most of its points by running them.

All tests were green when it started. It still found eight things, and four of them had to be fixed before anything else. This was the most valuable step of the ten.

## Fixed at once

### 1. The desk said "No" while the money had already left

> I refunded €19.00 on the payment company's page and let an hour pass. The answer was "No. No refund has been asked for on this order." This is the customer's own story.

**True, and the worst one.** The desk asked the payment company before paying, but not before answering. The answer is the whole point of this system.

**Changed.** Opening an order now reads the payment company's list. An outside refund shows as "Paid outside". If the list cannot be read, the desk says "Not sure" and never "No". Once a day it holds every order against the list, also the finished ones.

### 2. "It was paid outside" overruled the evidence

> The outside refund was €5.00. The desk said "Yes, €19.00". One outside refund closed two payments. The company refused, nothing had left at all, and the desk said yes.

**True.** The button took the owner's word and asked nothing.

**Changed.** The owner now points at the exact payment on the list. It has to have the same amount, and it can be used once. "I paid it another way" still exists, but the desk repeats it as somebody's word and does not count it as money.

### 3. One dead fern could be paid twice

> Lea refunded fern one. Kofi read the customer's second message and marked fern two. His preview said "pay" and did not mention the first refund. €38.00 left for one dead fern.

**True.** The guard sits on the single plant, and the author was proud of it. It does not help when nobody knows which of two identical ferns the customer means.

**Changed.** The desk now asks: "One Boston fern of this order is already in refund 4101-R1. Is this a second one?" It pays only after a person says yes, and writes down who.

### 4. The screen did not do what the one page promised

> There is no search box. "Ines" is fixed in the code. There is no list of refunds waiting for a yes. The screen always sends today as the day the customer wrote, so a customer who wrote in time can be told no.

**True.** The rules were tested, the screen was not.

**Changed.** The screen has a search box, a date, a name to pick, and a list of everything still open.

### 5. A matching key alone counted as proof

> After restoring an old backup, a new refund got the same key as an old one. The desk marked it as paid, and no money was sent.

**Changed.** Every key now has a random part and is never used again, and the amount has to match too.

### 6. Old tracking turned parcels into lost parcels

> I let seven days pass. The order said "lost" and paid €42.90. Nothing could have told the desk that the parcel had arrived.

**Changed.** A parcel is only called lost if somebody read the tracking in the last two days. There is still no connection to the courier. That is on the list of reasons not to go live.

### 7. One hanging call stopped everything

> I made the list hang for the first order only. After ten hours, the second refund had not been paid either.

**Changed.** Every call has a time limit of 20 seconds, and payments no longer stand in one line. The first test for this was too kind: breaking the fix on purpose did not make it fail. It does now.

### 8. Search would freeze the desk within months

> 10,000 orders, six months of trade: one search takes 16 seconds.

**Changed.** Four indexes, and a search that returns at most 20 orders. A test with 5,000 orders now runs in well under a second.

## One question found a ninth fault

The reviewer asked who had decided that frost days count as calendar days. Nobody had. The author had assumed it. We asked the owner:

> Frost only buys me the working days when the box would really have moved, so a frosty weekend buys me nothing and the promise is still Friday.

The rule was wrong, and it would have told customers "no" who were owed money. An order now stores from when to when a parcel was held, and only the working days in between count.
