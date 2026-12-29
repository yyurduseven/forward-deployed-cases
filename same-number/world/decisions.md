# What we have decided

Grackle & Gable, Lower Perch, Idaho. Homes for birds. Written down by Merle Ouzel in the office, with everybody in the room, and read out loud at the end. If an older note, a report or somebody's memory says something else, this page wins.

There are thirteen measures. Each has one name, one definition and one owner. The owner is a person, not a department, because you cannot telephone a department.

## Words that mean one thing

**A day** is a day in Lower Perch, from midnight to midnight on the clock in our kitchen (`America/Boise`, and yes, that clock is changed twice a year). Whenever a table holds a moment, it is the day in our kitchen at that moment that counts, whatever the table looks like. **Today** is the day in our kitchen at the moment the tables were copied. The computer's own calendar has no say.

**The records** begin on January 1, 2025. A question that reaches back before that day gets no number, not even for the part that we have. A half answer looks exactly like a whole one. The tables do hold a few orders from the last days of 2024. Nobody can ask about those days, but they happened, and version 1 of every definition holds for them too.

**A period that is not over** gets the number so far, and the answer says that it can still change. A period that begins after today gets no number.

**Goods** are what the customer pays for the things themselves: quantity times price, less the discount on the line, and less the discount on the order. Shipping and tax are not goods. We only carry them.

**Kinds of orders.** An order can be of more than one kind, or of none.

- `test`: one of its tags is the word test, in capitals or not. The tags stand between bars. "One of its tags", not "somewhere in its tags".
- `canceled`: it has a time at which it was canceled. It does not matter how long after.
- `unpaid`: none of its payments went through. One payment that did is enough.
- `exchange`: it replaces an earlier order. Somebody sent back a house and got another one. An exchange has no payment of its own, and that does not make it unpaid.
- `staff`: the customer was on our staff on the day of the order. We know them by the email address on the list of the staff. If one of the records of a customer has it, all of them are that person, under whichever they bought. Somebody who had left by then, or had not started yet, is a customer like any other.

**A customer** is a person and not a row. Two rows are the same person if they have the same email address, where capitals and blanks around it do not matter, or if care has written in one row that it is the same as the other. If A is B and B is C, then A is C. Two rows without an email address have nothing in common. A person who asked to be forgotten has no row any more, but the id on the order still stands for one customer. An order without a customer id is a walk-in: we do not know who that was, and we do not pretend to.

**A shop** is `online` or `barn`. An order belongs to the shop where it was bought, also when it comes back over the counter of the other one.

**Rates** are worked out once, at the very end: everything above the line added up, everything below the line added up, then divided. Nobody takes the average of rates, and nobody adds them. A rate is in percent with one decimal. Money is in dollars and exact to the cent. A half goes up: 7.25 becomes 7.3. If there is nothing below the line there is no rate. That is not zero percent. It is no number.

**Parts and the whole.** Some splits add up and some must not. An order with a house and a feeder in it is one order, and it is there under house and under feeder. A customer who bought in both shops is one customer, and is there in both. The whole is always counted on its own and never added up from the parts. The answer says which of the two cases it is.

Every part that we know of is shown, also when it is zero. A month that has not begun is not a part.

Some money belongs to no product: a discount on a whole order, or money given back for a whole order. When money is split by type or by product, that has a part of its own, `(no product)`, so that the parts add up to the cent. A question about one type or one product leaves it out.

**When a definition changes**, it changes from a day on. What happened before that day stays counted the old way, for good. If a period lies across the change, each day is counted by the definition of its own day, and the answer names both.

**What builds on a measure follows it.** Where it says "counted by Orders" below, it means exactly that. If Orders changes, they all change from the same day. Whether an order counts is decided by the definition of Orders on the day on which the order was placed, even if the rest happens much later.

**Final.** For every measure there is a day on which its number is final. Until the day before, it can still change. "Final on December 14" means that on December 13 it can still change, and on December 14 it cannot. Final is something that people promise each other. The number is worked out from the tables every time, also when it is final.

## Counting

### 1. Orders, `orders`
Owner: Wren Abernathy, sales. Unit: orders. Everybody on the staff may see it.

> "It counts on the day it was placed, not the day it was paid or sent. We leave out `test`, `canceled`, `unpaid` and `exchange`. An exchange is the same sale having a second go." (Wren)

> "And the staff buy at cost, in November, all at once. Then I think we have fans." (Philippa)

So this was changed. Version 1 holds from January 1, 2025 and leaves out those four. Version 2 holds from July 1, 2026 and leaves out `staff` as well.

An order is under a type or a product if at least one of its lines is, with a quantity above zero. Final fourteen days after the last day of the period: November is final on December 14.

### 2. Pieces, `pieces`
Owner: Wren Abernathy. Unit: pieces. Everybody.

The things in the boxes, for orders counted by Orders, on the day of the order. The Gated Community is six houses in one box, so it is six pieces. How many are in a box stands in the list of products. What comes back later is not taken off. Final like Orders.

### 3. Customers, `customers`
Owner: Wren Abernathy. Unit: customers. Everybody.

The people with at least one order counted by Orders in the period. Each of them once, however often they came. Walk-ins are not in it. Final like Orders.

### 4. New customers, `new_customers`
Owner: Wren Abernathy. Unit: customers. Everybody.

The people whose very first order counted by Orders is in the period. Somebody we already knew before the records began (one of their rows has a `since` before January 1, 2025) is never new. By shop, a new customer belongs to the shop of that very first order. Being new to the barn is not being new. Final like Orders.

### 5. Orders that came back, `returned_orders`
Owner: Phoebe Larkin, care. Unit: orders. Everybody.

> "When somebody asks me how many orders came back last month, they want to know how many came back last month. Not how many of last month's orders." (Phoebe)

An order counted by Orders comes back once, on the day on which the first piece of it arrives at one of our desks. If the rest arrives in another month, that is not a second time. That somebody has asked to return it is not enough. It has to be here. It does not matter whether they got money or another house for it. A parcel that the carrier could not deliver (`undeliverable`) was never at the customer's, so it did not come back. Final ten days after the last day of the period.

### 6. Return rate, `return_rate`
Owner: Phoebe Larkin. Unit: percent. Everybody.

This one is about the orders of the period. Of the orders counted by Orders and placed in the period, how many came back (as in number 5) within the window. The window is counted from the day of the order: with 45 days, an order of March 1 is in time if it comes back on April 15, and late on April 16.

Version 1 holds from January 1, 2025, with a window of 30 days. Version 2 holds from January 1, 2026, with 45 days. The day of the order decides which.

An order whose window is not over yet is left out, above the line and below it. It has not had its chance. With 45 days, the order of March 1 is judged from April 16 on. The number is final on the day after the window of the last day of the period: March is final on May 16.

### 7. On time, `on_time_rate`
Owner: Jay Holloway, warehouse. Unit: percent. Everybody.

The day that counts is the day we promised (`promised_on`). Of the orders that were promised for a day in the period, how many were on time.

> "For years I counted it as on time when the last box was on the truck by the promised day. The customer is not on the truck." (Jay)

Version 1 holds from January 1, 2025: on time means that every parcel of the order was handed to the carrier by the promised day. Version 2 holds from April 1, 2026: every parcel was delivered by the promised day. By the promised day includes that day, until midnight. There is a grace of 0 days in both. The promised day decides which version.

An order that is still on its way after the promised day is late. So is one that nobody has sent. An order is judged when the promised day and the grace are over, so an order promised for today is not in yet. We leave out `test`, `canceled` and `unpaid`. An `exchange` counts, and so does `staff`: they wait like everybody else. An order without a promised day was carried home and is not in it. A `void` parcel is a label that was printed and thrown away: there is no such parcel. Final fourteen days after the last day of the period.

### 8. Days to ship, `days_to_ship`
Owner: Jay Holloway. Unit: days. Everybody.

The typical number of days from the day of the order to the day on which its first parcel was handed to the carrier. Counted in the period in which that parcel was handed over. Typical is the one in the middle when you put them in a row. If there are two in the middle, halfway between them. Not the average: one Penthouse waiting for calm weather would ruin a whole month. The same orders are left out as in number 7, and `void` parcels too. Final seven days after the last day of the period.

## Money

### 9. Net sales, `net_sales`
Owner: Martin Crake, finance. Unit: USD. Finance, sales and the founder.

> "Goods on the orders of the period, less the goods we gave money back for in the period. A refund in March is in March, even if the order was in January. Otherwise January never ends." (Martin)

Left out are `test`, `canceled`, `unpaid` and `exchange`. An order that was canceled never was: neither what it brought in nor what was given back for it is in here. Staff orders are in it, whatever Orders says. Their money is as good as anybody's.

Of a refund, only the goods part counts here, and only a refund that was `paid`, on the day it was paid. By type and by product, a refund belongs to the line it is for. A refund without a line belongs to `(no product)`.

### 10. Refunded, `refunded`
Owner: Martin Crake. Unit: USD. Finance and care.

Everything we gave back: goods, shipping and tax. Only refunds that were `paid`, on the day they were paid. Refunds for canceled orders are in here, because that money did leave the building. Test orders are left out.

### 11. Average order, `average_order`
Owner: Martin Crake. Unit: USD. Finance only.

The goods of the orders counted by Orders, divided by the number of those orders. Nothing is taken off for refunds. So it is not Net sales divided by Orders, and please stop doing that.

### 12. Margin, `margin`
Owner: Martin Crake. Unit: USD. Finance only.

Net sales, less what the goods cost us. The cost is for all orders placed in the period except `test`, `canceled` and `unpaid`. The `exchange` orders are in: they bring in nothing, and the second house still cost us something. The cost is the one that was valid on the day of the order. It is for one box, not for one piece. When goods come back, we do not take their cost off again. Somebody may have lived in it.

### 13. Margin rate, `margin_rate`
Owner: Martin Crake. Unit: percent. Finance only.

Margin divided by Net sales. If Net sales are zero or less, there is no rate. By type or by product it has no part `(no product)`.

All five money measures are final on the tenth of the month after the month in which the period ends. That is when Martin closes the books. November, and any period that ends in November, is final on December 10.

## Who may see what

The list of the staff says who works here and in which role. A name with another role than on that list, a name that is not on it, or a person who has left, gets nothing at all. The role is the one of today.

The five roles are `finance`, `sales`, `care`, `warehouse` and `founder`. Everybody may see numbers 1 to 8. For the money, it is what it says at each measure.

> "Do not give me the margin. If I know it, I will say it at a dinner." (Philippa, founder)

**Money outside finance.** Sales, care and the founder see some money, but never so closely that it becomes one customer's bill:

- only whole months, or periods made of whole months. The month we are in counts as a whole one.
- only for the company as a whole, by month and by shop. Never by type or by product.
- For a question about both shops together, each month of the period needs at least five orders. For a question by shop, which is one shop as a filter or a split by shop, **each of the two shops** needs at least five orders in each month of the period, also the shop that nobody asked about.
- If one month fails, the whole question gets a no, not only that month.

For Net sales, the five are orders counted by Orders in that month. For Refunded, they are the different orders that got money back in that month. A month that has not begun is not looked at.

> "The point is that two numbers you may see must never give you one that you may not see. Not by asking for the rest, and not by asking for the quarter." (Martin)

**AI agents.** An agent is on the staff list like everybody else, with a role and with the person it works for. It may see what both of them may see. It counts as finance only if both are in finance. If the person has left, the agent gets nothing. Apart from that there is no difference: the same question gets the same answer.

**Changing a definition.** Only the owner, in person. Not their boss, not their colleague, and not their agent. A change begins tomorrow at the earliest, and never before a change that is already planned.
