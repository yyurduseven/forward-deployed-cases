# Design

## The rules, as the owner confirmed them

| What the customer says | Parcel came late | Parcel came on time | Parcel not there |
|---|---|---|---|
| The plant died, or something is broken | Pay, if reported within 14 days of arrival | Pay, if reported within 3 days of arrival | – |
| The plant looks sad | Wait a week, but not past day 14 | Advice now, come back before day 3 ends if it dies | – |
| It never came | No, tracking says it arrived | No, tracking says it arrived | Lost after 10 days without movement: pay everything, with the delivery fee. Before that: wait |

Late means two working days or more after the promised day. Working days held back for frost do not count against the parcel. A parcel is only lost if the tracking was read in the last two days.

## The data

| Table | One row is | What it guards |
|---|---|---|
| orders | one order and its parcel dates, and how much was paid by card and by voucher | the two parts can never give back more than came in |
| units | **one single plant**, pot or delivery fee, with the price paid | two ferns are two rows |
| refunds | one request, who asked, who said yes | the request number is unique, so the same press twice is one refund |
| taken | one unit in one refund | **the unit is the primary key**: the database itself refuses a second refund for the same fern |
| legs | one payment, to the card or to the voucher | carries a key that is never used again, the state and a version number |
| links | one refund from outside the desk that a person explained | an outside payment can explain one refund, once |
| journal | one thing that happened | only ever added to |

The guard is a rule of the database and not only a check in the code, because a check in the code can be skipped by the next person who edits it. It has one gap: with two identical ferns nobody knows which row the customer means. There the desk asks a person.

Money is whole cents. Days are plain dates such as `2026-03-06`, without a time zone.

## The life of one payment

`ready` → `sending` → `paid`

- **No answer** while sending: `checking`. The money may or may not have left.
- **Refused**: `person`. Somebody has to act, the system does not try again.

One function moves a payment forward, and it does the same thing whether it is the first try, a retry, or the first minute after a crash:

1. Ask the payment company for its list of refunds on this order. No answer: change nothing, come back later.
2. Our key is on the list with the right amount: it is `paid`. Do not send.
3. A refund we did not make is on the list: `person`.
4. We sent it less than 15 minutes ago: keep waiting, "not found" is not believed yet.
5. The first try is more than 12 hours old: `person`. The payment company may have forgotten the key.
6. Otherwise mark it `sending`, save, and only then call.

Marking it `sending` works only if nobody else moved the payment since step 1. Every change raises a version number, and an old version cannot be saved. Two clicks, or two copies of the program, cannot both get through.

## Where it can break

| What goes wrong | What the system must do |
|---|---|
| The same request arrives twice | Return the first refund |
| Two different requests for the same fern | Refuse the second, and name the first |
| The payment company is down | Send nothing, say so, try later. Never answer "no" without having looked |
| A call hangs | Stop waiting after 20 seconds, treat it as no answer |
| It takes the money and the answer is lost | "Checking", then find it on the list |
| It is slow, and the list does not show it yet | Do not believe "not found" for 15 minutes |
| The program dies between saving and paying | On restart, treat every `sending` as `checking` |
| The program dies after the money left | The same, and the list has the answer |
| Card part fails, voucher part works | Say "partly", with both amounts |
| Somebody paid on the payment company's own page | Show it in the answer, stop, and call a person |
| Two people press at the same moment | One wins, the other sees the first one's refund |

## Files

`ask.ts` checks what comes in, `rules.ts` decides, `desk.ts` moves money, `store.ts` and `sqlite.ts` remember, `payments.ts` is the stand-in for the payment company, `answer.ts` writes the sentence. The screen talks to the desk through one small interface, so it does not know if the desk runs in the same browser tab or on a server.

This page shows the design as it stands now. What the review changed in it is under Review.
