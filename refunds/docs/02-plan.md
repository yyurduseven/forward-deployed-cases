# Plan

## First version

**What.** A refund desk for the support team. They open an order, mark what happened to each item, and the system works out the amount and pays it. Every cent goes out once.

**How.**

1. **Rules without side effects.** Order, parcel dates and what the customer said go in. For each item, "pay", "wait a week" or "no" comes out, with the reason in words.
2. **The guard sits on the item.** An item can be refunded up to what was paid for it, no matter how many requests arrive or through which channel.
3. **Write first, then pay.** Each payment (voucher part, card part) is saved before the payment company is called, with a key that never changes.
4. **A third state.** If the answer gets lost, the payment is "checking". The system asks the payment company what happened. It does not pay again on a guess.
5. **Over €60 waits for a yes** from the owner or the senior support person.
6. **One screen answers "has she had her money?"**

**With what.** TypeScript on Node, SQLite in one file, no framework. The payment company is a stand-in that can be switched to fail in different ways. The browser demo runs the same code with storage in memory.

**In a 60 minute box.** Rules 10, storage and states 20, payment stand-in and recovery 15, screen and demo 15.

## Eight objections from the challenger

The challenger, another agent, saw only the customer's answers and the plan above. Its job was to find where the plan would still pay twice, pay wrong, or leave somebody without their money.

### 1. Refunds made outside the system stay invisible

> On Friday someone refunds the dead fern directly on the payment company's own page and goes home. On Monday a colleague opens the new desk, which shows nothing refunded, and pays €38 again. That is the exact story the owner told.

**Changed the plan.** Before every card payment the system asks the payment company what it has already refunded on that order. If it finds a refund we did not make, it stops and calls a person. The owner agreed to take the team's access away, but wants to keep it for two people, so the check has to stay for good.

### 2. Two ferns on one line pay twice

> A customer buys two ferns as one line of €38, and one dies. Friday's email gets her €19, and Monday's message about the same fern gets her another €19, because the limit of €38 has not been reached.

**Changed the plan.** Every single plant is a row of its own, and a plant can belong to one refund only. It is taken from the moment a refund is asked for, not when it is paid.

### 3. The delivery fee and the voucher split have no rule

> A €45 order is paid with a €20 voucher and €25 by card, and the €38 fern dies. The plan does not say how much goes back to each. The owner was never asked.

**Changed the plan.** We asked. "Card first, always, because that's their real money." So €25 to the card and €13 to the voucher, and never more to either than came from it. The delivery fee is a row like a plant, and only a lost parcel pays it back.

### 4. "Checking" and "refused" have no ending

> The system asks, and the payment company says "no such refund" because it is still working on it. If that counts as "not paid" and the refund is sent again, she may be paid twice. The unchanging key only helps if the payment company honors it, and some forget keys after about a day.

**Changed the plan.** "Not found" is believed only after 15 quiet minutes. It is sent again only while the key is surely still remembered, for 12 hours. After that, and after a plain refusal, it goes to a person.

### 5. A dead plant could get a "no"

> A parcel is held four days for frost, arrives on the moved date, and the fern is dead. By the dates it is not late, so the rules can answer "no", while the owner said "if it dies, I pay".

**Changed the plan.** The rules became a small table (see the design), and the owner filled the gaps: two weeks to report after a late arrival, three days after a punctual one, and ten ordinary days since the box last moved before it counts as lost.

### 6. "Yes" on the screen can be wrong

> The payment company accepted the refund, but card refunds often take days to arrive, so she says no and the team is back to a shrug.

**Changed the plan.** The answer is a sentence with the amount, the day and where it went, and there is a "partly". Search works by name, email or order number.

### 7. The €60 check is easy to walk around

> A lost order of three €30 plants is marked one plant at a time, so three €30 refunds go out and the owner never sees the €90. The person who asked could also approve it.

**Changed the plan, partly.** The €60 counts everything refunded on the order so far, and nobody can approve their own request. There is no alert when the owner is away. Waiting refunds are on a list, and that is all this version does.

### 8. The demo is in, real needs are out

> Nobody asked for a browser demo, yet it shares 15 minutes with the screen the owner will judge everything by. The plan never says where orders come from, and it does not say plainly that this version pays no real customer.

**Kept, with a change.** The demo stays, because anyone reading this should be able to try to break it. It comes last, and it is the same screen, not a second one. Orders come from a file of made-up orders. Real payments are not connected, and the one-page plan now says so. A list of what was paid out and what is still open was added.

## What the plan became

The order of work changed: the guard on the single plant and the recovery after a lost answer come first, the screen second, everything else after that. If time runs out, the screen gets plainer. The guard does not get weaker.
