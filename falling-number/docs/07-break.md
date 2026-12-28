# Break and fix

The attack went two ways: against the diagnosis, and against the tool. The seal was still closed.

## What did not break

The diagnosis itself. The hardest objection was that customers with long lists may always have been difficult. So the subscribers were ranked into fifths by the length of their list, before and after. The shortest fifth is as good as ever, 70.5%. The middle fifth fell from 70.5% to 23.6%, exactly where the lists began to be cut. And the longest fifth was already bad before November, because four in ten of its lists were cut even then.

## 1. The size of a cause had the wrong sign

**What happened.** The function that sizes a cause returned a negative number for points lost. The diagnosis hid this by taking the absolute value, so its result looked right. The screen did not hide it: it said that the real cause "explains nothing" and gave the welcome offer 1.1 points.

**Fixed.** Lost points are positive, a mark that helped is negative, and there is a test for each direction. (Step 8 later replaced the whole function.) The absolute value is gone. It had been put there because the sign looked odd, and that was the moment to ask why.

## 2. The answer contradicted the customer

**What happened.** The answer told Helen that going back to the old release "would cost you a day". She had said herself that it takes an hour. The sentence sounded good and nobody had checked it.

**Fixed.** It says an hour now. The advice stays the same, because it would still fix nothing.

## 3. The best advice rested on chosen customers

**What happened.** "Ask for the order number, it works in 88% of cases." True, but those were the customers who had their number at hand and stayed to type it. Others will not.

**Fixed.** The number stays, with a sentence about whom it does not speak for. Three failed calls had also been counted as success.

## 4. Two spellings of one topic

**What happened.** Some rows say `order status`, others `order_status`. The tool treated them as two topics.

**Fixed.** One spelling. The low end of the main result moved from 9.8 to 9.7 points. The test that compares the text with the data noticed it before we did.

## 5. The screen compared something with nothing

**What happened.** Choose release 3.8, which did not exist before the bad week, and the screen said "0.0% solved before" and that messenger "gains 2.8 points".

**Fixed.** With fewer than 30 conversations on one side, it says that there is nothing to compare.
