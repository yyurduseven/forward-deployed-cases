# Test

A diagnosis is a claim. The tests ask three things: do the tools find a cause that we planted, do they stay quiet when there is none, and does the text say what the data says.

## Planted causes

The tools run on made-up rows where we know the truth. If more difficult customers arrive, the tool has to say "other mix" and not "worse". If a mark sits mostly on difficult conversations, the mark must not get the blame for the difficulty. If a cause costs 8 points, the tool has to answer about 8.

The most important test is the quiet one. In 30 weeks in which nothing happened, nobody may be found guilty.

## The text is tested too

The sentences with numbers in the answer for Helen are checked too. One test works each number out again from the files and looks for exactly those words. If the data or the code changes, the test fails until the text is right.

## Testing the tests

Deliberate breaks, 22 at first, one at a time. The first run said "22 of 22 caught", and that was worth nothing: two of our own tests were already failing, so every break looked caught. The tool now refuses to start unless all tests pass.

The two failing tests were wrong themselves. One used a weak random generator, the other expected 8 points where the right answer is 6.7.

The second run caught 21. The one that got through pointed at a line in the code that did nothing. The line is gone, and a test for what it was supposed to do is there instead. Now every break is caught.

## What is not tested

- Whether the cause is true. Only the seal can answer that.
- A week with two equally large causes. The tools size overlapping suspects with a low and a high figure, but nobody has tried them on a really hard case.
