# Test

The code came with 35 tests, all green, and with nine faults. So green tests were not the point here. We wanted to know three things: are the faults really gone, is everything else still the same, and would we notice if a fault came back?

## Every fault, twice

There is a small story for each of the nine faults. The same story runs on the code as we got it, where it has to go wrong, and on ours, where it has to go right. A repair without a failing test first is a guess. The screen above runs the same nine stories.

One of the old faults stays in memory: after one question about Mill Yard, the old code charges too much everywhere. It showed up by itself in the stories that came after it. That is how it must have felt at the desk.

## Everything else, word for word

One test walks through every call that the page and the door system can make, on the old code and on ours. It writes down each answer, each error and each line of the log, and compares them. It found one difference: we had added a word to a log line. The word is gone.

## The evening of November 20

The real program runs 200 times faster, with a text company that does not answer and eight texts to send. The old code takes all four connections and the door goes red. Ours never holds one, and the door never fails.

## Testing the tests

40 deliberate breaks. The first nine put the old faults back, one by one. In the first round, seven of the 40 got through, and two of them were old faults:

- **The day with 25 hours.** We only looked at the first and the last start on the page. With the old way of counting back in one place, the list looks right and the booked hours are missing in the wrong places. Now a test books two o'clock on that day and looks for exactly that gap.
- **The event that counts twice.** We have two nets for it, and one caught what the other let through. Good for Dee, bad for the test. Each net has its own test now.

The others: connections held during a text and a refund, two gaps in the lists, and a refund event. Now all 40 are caught.

## What is not tested

- The real text company, the real card company and the real database. We only know what the README says about them.
- The web page and the door system themselves. We asked for their code and do not have it.
- More than one server at a time. The locks live in the memory of one program. With two, "a room is never given to two bands" would no longer hold. That was already so.
