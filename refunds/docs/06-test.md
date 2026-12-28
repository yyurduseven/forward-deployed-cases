# Test

The same agent wrote the code and the tests. That is the weak spot of this way of working: whoever misunderstood the problem will write a test that agrees with the misunderstanding. A green list proves little.

All tests passed on the first run. So the next question was not "do they pass?" but "would they notice?".

## Breaking the code on purpose

A small script breaks one line at a time in a copy of the code: the €60 limit off by one cent, "not found" believed at once, weekends counted as working days, and so on. Then it runs all tests. A break that nobody notices is a hole in the tests.

The first run made 32 breaks and the tests caught 26. These six got through:

- A sad plant is paid at once. The test only read the sentence, it never looked at the decision.
- A stuck call is taken back too early, or never. Two breaks, and no test for either.
- Two copies of the program save over each other. In both kinds of storage, although the design calls this guard essential.
- A transaction that fails half way is kept, in the memory version.

Three new tests and one stricter line closed them.

Later, the faults found by attacking the system brought new guards, and four new breaks to test them. One got through again: the year `2026` on its own passed as a day. The test list has it now, and every break is caught.

## Killing the program

One test starts the real program, lets it save its intention, and kills it the hard way: once just before the money leaves, once just after. Then it opens the same database file again. In both cases the customer is paid exactly once.

## What is not tested

- A real payment company. The stand-in behaves the way we think a real one does, and that is an assumption.
- Public holidays, which the "two working days" rule does not know.
- Many people at once. At 30 refunds a week that is not where this will fail.
