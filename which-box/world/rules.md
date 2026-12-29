# What Dunkworth & Daughter has decided already

Written down by Marguerite Oduya, operations, after three meetings. Where this page is silent, nothing has been decided.

## 1. The question

A bird bath can go out in two packs. The **compact** pack is a box that just fits. The **roomy** pack is a bigger box with paper on all sides.

For each size we want to know: what if every parcel of this size had gone out compact, and what if every one had gone out roomy? What would each have cost us, freight and hurt baths together?

Each size is a question of its own. One size may go compact and the next one roomy.

What counts is the pack in which a parcel **really went out**, not the one somebody wrote down.

## 2. A hurt bath

There is one measure for complaints, returns and reviews: **hurt parcels per 100 parcels**.

A parcel is hurt if at least one of the three says that **the bath was already hurt when the box was opened**: bent, dented, cracked, chipped, broken, squashed, or the same thing in other words. A parcel is hurt or it is not. There is no "hurt twice".

Not counted:

- the box is hurt, and the bath in it is fine
- it was hurt later, at the customer's: frost, a lawn mower, a child, a squirrel
- questions
- everything else, whoever is to blame: late, wrong color, too big, changed my mind, no birds, a missing part, too much paper, the box itself

**Words and codes.** The service desk picks a topic, and the return form asks for a reason. If there are words as well, the words decide. If there are none (the field is empty, or has `-` or `n/a` in it), the topic `Damage` or the reason `DAMAGED` counts as a hurt bath, and no other one does. Stars never count, only what was written.

**Which parcel.** A report that names no parcel, or one that is not in our list, belongs to nobody and is left out.

## 3. How long

People take their time. They wait for the weekend, and some wait for a second weekend. A report counts from the day of the delivery up to and including the **30th day** after it. What comes after that did not happen on the way.

## 4. Money

- A hurt bath costs us **$78**: a new bath, its freight, and Dot's time. It is the same for all sizes, until somebody works it out better.
- Freight is what `prices.csv` says for the carrier, the size, the pack and the zone. The invoices have small extras on top (fuel, Saturdays). They are the same for both packs, so leave them out.
- To decide what we do from now on, take the prices that hold **on the day of the export**. For a parcel that has gone out, take the price that held on the day it was shipped.

Of the two packs, the one that costs less in all is right.

## 5. When to decide, and when not

- We want to be **90 percent** sure of the range in which the money lies. If zero is inside this range, the size is **undecided**.
- With fewer than **50** counted parcels in either pack a size is undecided, however clear it looks.
- Undecided is not a failure. It means: the suppliers go on as they did, and nobody pretends to know.

The four numbers in bold in sections 3 to 5 are settings. Next year they may be others.

## 6. The boxes

The sizes of both boxes are in `boxes.csv`, in inches. The carriers measure every parcel with a machine. A side may be up to **1 inch** longer or shorter than in the list. If any side is off by more than that, it is not this box. A machine does not know which side we call the length.

## 7. Who decides

One person approves a rule. Since September 1, 2026 this is **Marguerite Oduya**. Before that it was Barnaby Dunkworth, and what he approved then stays approved. Who may approve, and from when until when, is in `people.csv`. Both the first and the last day count.

A rule has a day on which it begins. It cannot begin before the day on which it was approved. Parcels that were shipped earlier are not judged by it.

## 8. Every day and every week

- **Every day**: when an invoice comes in, somebody looks whether the suppliers packed the way the rule says. A parcel that was packed differently is a talk with a supplier. So nobody is accused on a line that cannot be read.
- **Every week**: one card with the numbers of one week, Monday to Sunday, by the day of delivery. A card must say so when its week can still change.
