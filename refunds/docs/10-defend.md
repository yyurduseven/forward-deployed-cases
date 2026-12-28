# Defend

The questions come from the agent that reviewed the code. The answers were written by the agent that built it.

## 1. Why is the guard on one plant, and not on the order or on the request?

Because of the owner's story. The same dead fern came in twice, once by email and once through the website. Those are two requests, so a guard on the request sees nothing wrong. A guard on the order would block the second fern that really died. The plant is the only thing that can be paid for once.

It still lets one double payment through: two identical ferns, one dead, and two messages that point at different rows. No table can know which fern the customer means. There the desk asks a person and writes down who answered.

## 2. Why are a refund and its payments separate tables?

A refund is a promise to a customer. A payment is an attempt to move money. One promise can need two attempts, and they fail separately.

Say the card part is refused and the voucher part goes through. The refund says "going", €38. The card payment says "person", with the reason. The voucher payment says "paid". The sentence on the screen says "Partly". With one table there would be one state, and it would be wrong either way.

## 3. The money left, the answer was lost, and the list is slow. Which line stops a second payment?

Before the call, the payment is saved as "sending" with its key and the time. The answer never comes, so it becomes "checking". A minute later the desk reads the list. The payment is not on it yet. The line that matters says: sent less than 15 minutes ago, so "not found" means nothing, wait.

If the list is still empty after 15 minutes, the desk sends again with the same key. If the first one did go through, the payment company recognizes the key and does nothing. So two things have to fail at once before money leaves twice.

## 4. Where do the 15 minutes and the 12 hours come from?

They are guesses, and the code says so. Twelve hours is half of the one day that the stand-in remembers a key. Fifteen minutes is longer than the ten that its slow list needs. The real numbers have to come from the real company's documents, and then from watching it for a week.

If the real list were an hour behind, 15 minutes would be too short. The key would still protect us for as long as the company remembers it. After that, a person has to look. That is slow, but it is not wrong.

## 5. At a hundred times the volume, what fails first?

The daily comparison. It asks the payment company once per order. For 40,000 orders a week that means millions of calls after a year. It would have to become one question: "show me every refund since yesterday".

People fail second. If one refund in a hundred needs a person, that is one every few days now and thirty a week then.

The database is the part to leave alone. On this computer, 3,000 refunds, a week's worth at that size, took 1.5 seconds, and a search over 40,000 orders took 6 milliseconds.

## 6. Last night's backup is restored at noon. What now?

The desk has forgotten this morning's refunds, but the payment company has not. Nobody presses anything until the comparison has run. It lists every payment the desk does not know. Each one gets explained by a person, and only then does paying start again.

If somebody does press too early, the desk finds the strange payment on the order, stops, and asks. Before the review it could have mistaken an old payment for a new one, because keys could repeat.

## 7. Who decided that frost days are calendar days?

Nobody, and that was the fault. The author assumed it and did not notice that it was an assumption. The owner says that only working days count. It is fixed, and it is the best argument for the first step of this process: the rule was wrong because one question was missing.

## 8. Paying the card first costs the shop money. How would you put that to the owner?

A voucher refund stays in the shop, a card refund leaves it. With the €38 fern, card first means that €25 leaves instead of €18, if the voucher came first. The owner was asked and said card first, "because that's their real money". That is her decision to make. The order is one line in the rules and has its own test, so she can change her mind.

## 9. What would you refuse to ship on Monday, even if she begged?

The payment part, to a real company. Without sign-in, anyone in the room is the owner. Without knowing how the real list behaves, the most important wait in the system is a guess.

What could go live on Monday is the sentence. Reading the orders and the payment company's list, and answering "has she had her money?", moves no money at all. That was the thing she asked for.

What would change this answer: a week of running next to the old way, with the two compared every evening and no difference left unexplained.

## 10. Where was the AI wrong while sounding sure?

In three places, and they have the same shape.

- It said the guard on the single plant solves the double payment. It solves the version it had thought of.
- It showed "No" as a fact, when the truth was "not at this desk".
- It turned "days held for frost" into calendar days without a word.

The tests could not show any of it. The same mind wrote the code, the tests and the random weeks, and all three shared its blind spots. The random weeks did contain refunds from outside. They checked that the desk never pays twice, and nobody told them to check that the desk never says "No" by mistake.

What helped was a reader who had not written it, and an owner who could be asked again.
