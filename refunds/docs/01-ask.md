# Ask

The customer is made up, and so is the shop. A separate agent played the owner: it invented the business and answered in its own words. The agent that built the system did not know the answers before it asked.

## The opening message

> Hi, thanks for making time. I run a small online shop, we sell house plants, pots and bits for looking after them, and we send everything out by courier. Most days it's lovely. But some parcels turn up days late, and some never turn up at all, and a plant doesn't enjoy sitting in a dark box. Then people want their money back, sometimes all of it, sometimes just for the one that died, and my support team sorts it out by hand. More than once we've paid the same person twice. And now and then our payment company freezes halfway through, and we honestly can't tell if the money went or not. I want customers looked after quickly, without me lying awake wondering what we've paid out. Can you help with that?

## Nine questions, and what each answer changed

### 1. When a parcel is late, do you pay back the whole order or only what suffered?

> Only what suffered. A pot doesn't care if it's Tuesday or Friday. And if a plant turns up late but just looks sad, we ask them to water it and give it a week. If it dies, I pay for it, no argument.

**Changed:** a refund belongs to a line of the order, not to the order. "Looks sad" is an answer of its own: wait a week.

### 2. When is a parcel late, and when is it never coming?

> Late is two working days past the day we promised, and after ten days with no sign of it I call it gone. The tracking tells me where the box is, but the customer tells me how the plant is. If we held a parcel back because of frost, that's not late, that's me being careful.

**Changed:** days held for frost move the promised day. Nobody would have guessed that rule from the outside.

### 3. Walk me through the last time somebody was paid twice.

> A lady emailed on a Friday evening about a dead fern. One of my team paid her back, about 38 euros, and went home without writing it in our sheet. She'd also sent a message through the website, so on Monday a colleague saw that one and paid her again. If people just filled in the sheet it would never happen.

**Changed:** the most important answer. These were two different requests for one dead fern, so checking for a repeated request is not enough. The guard has to sit on the fern.

### 4. The payment company freezes in the middle of a refund. What happens in the next ten minutes?

> Somebody shouts across the room to ask if anyone else has seen it. If there's an error on the screen then the money hasn't gone, so they do it again. If it just hangs there, they leave it a bit and write to the payment company.

**Changed:** "an error means the money hasn't gone" is wrong. An error can arrive after the money has left. The system needs a third state between paid and not paid.

### 5. Is there an amount where somebody else has to say yes?

> Over 60 euros it comes to me, or to my most senior support person when I'm away. There's no science in it, that's roughly where the big plants start.

**Changed:** an approval step above €60, stored as a setting.

### 6. Is the delivery fee part of it, and is everything paid by card?

> If the whole order is lost, they get the delivery fee back too. If it's one plant out of three, they don't. Some people pay part with a voucher. The voucher part should go back on the voucher, though I couldn't swear we've always done that.

**Changed:** one refund can have two legs, a voucher leg and a card leg, and each can fail alone.

### 7. You refund a parcel as lost and it turns up a week later. Then what?

> They keep it. I'm not chasing anyone for 40 euros.

**Changed:** nothing to build. No clawback.

### 8. How many orders, how many refunds, how big?

> About 400 orders in a normal week, and spring is easily double that. Refunds are maybe 25 or 30 a week, more than half of them for just part of the order. A typical order is around 45 euros.

**Changed:** this is a small system. One process and one database file are enough; the hard part is being right, not being fast.

### 9. Three months from now, what would tell you this was worth it?

> That I can ask "has she had her money?" and anyone on the team can tell me yes or no straight away, and be right. At the moment I get a shrug.

**Changed:** this became the measure of success, with one correction. The honest answers are yes, no, and "we are finding out, do not pay again".
