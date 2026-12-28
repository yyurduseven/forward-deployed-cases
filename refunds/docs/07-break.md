# Break and fix

## What did not break

The movement of money. A program played 340 random weeks at the desk: people press buttons in any order, the payment company fails in five ways, the program crashes in the middle of a payment, somebody pays on the payment company's own page, days pass. After every single step it checked that no payment was made twice, that "paid" means paid, and that "nothing has left" means nothing has left. All held.

The door in front of it did break.

## 1. The desk paid for a word it did not know

**What happened.** A request said that a fern had "exploded". The desk paid €19. The rules knew "sad" as a special case and treated everything else as a loss.

**Why it was missed.** The types in the code allow only three words. Types are gone once the program runs, and a request from outside never saw them. All tests used one of the three words.

**Fixed.** Every request is checked at the door before a rule sees it, and the rules themselves now say no to an unknown word.

## 2. The desk paid on a day that does not exist

**What happened.** A date with a stray letter behind it, `2026-12-27x`, passed as a day, because dates were compared as text. The desk paid.

**Fixed.** A day has to be a real day. 30 February is refused too.

## 3. Another website could press the button

**What happened.** While the desk runs on someone's computer, any web page open in the same browser could send it a refund request, and the desk would carry it out.

**Fixed.** The desk accepts only a kind of request that a browser does not send to another site without asking first.

## 4. One refund from outside blocked every later one

**What happened.** The owner marked a payment as "paid outside the desk". When the second fern of the same order died a day later, the desk found the same old outside payment and stopped again.

**Fixed.** Once the owner has looked at an outside payment, the desk remembers it for the whole order.

## One suspicion that was wrong

Switching to another order while a payment is still moving looked like it could mix up the two orders. It was tried in the browser and did not happen.

The random weeks and the bad requests stayed in the test suite.
