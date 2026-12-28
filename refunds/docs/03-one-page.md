# One-page plan: refunds for late and lost orders

## The problem, in the customer's words

> "I can ask 'has she had her money?' and anyone on the team can tell me yes or no straight away, and be right. At the moment I get a shrug."

## Who uses it

A support person with a customer's email open. They want to answer it in one go and be sure nobody else already did.

## The one flow

1. They find the order by name, email or number, and mark what happened: died, broken, looks sad, or the parcel never came.
2. The system says what is owed for each item and why, and splits it between card and voucher.
3. They press refund once. If the total on the order passes €60, it waits for the owner or the senior person.
4. The order now answers "has she had her money?" in one sentence, including "we are finding out, do not pay again".

## Left out on purpose

- **Real payments.** The payment company is a stand-in. No real customer is paid by this version.
- **Sign-in.** You pick your name from a list. Before real use, this is the first thing to add.
- **Reading orders and tracking by itself.** They come from a file here. A real shop needs both connections before it can use this.
- **Alerts.** Refunds waiting for a yes are on a list. Nobody gets a message.
- **Orders sent in two parcels.** One order is one parcel here.
- **Getting money back** when a lost parcel turns up. The owner does not want it.
- **Writing the reply to the customer.** The reason is shown, the email is theirs.

## How we know it worked

Pick ten refunds at random on a Friday and ask the team "has she had her money?". Today the answer is a shrug. The target is ten right answers out of ten, compared with the payment company's own list. The owner does the asking.

## What would stop us

If the payment company cannot list the refunds of an order, we cannot tell a lost answer from a lost payment, and this plan is wrong. Check that first, before writing any code against a real one.
