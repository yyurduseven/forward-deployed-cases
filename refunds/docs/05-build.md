# Build

The box was 60 minutes. The stopwatch shows that the build used only a small part of it. That says how fast an agent types, not how hard the problem is: most of the thinking had already happened in the questions, the objections and the design.

## The order of work

1. The rules, as plain functions.
2. The desk: reserve the plants, write down the payment, then send it.
3. A stand-in for the payment company with five moods: works, down, loses the answer, slow, says no.
4. The sentence that answers "has she had her money?".

## Halfway: carry on, or cut?

The decision came at half the scope, not half the time. The rules, the money and the answer worked in memory against all five moods.

**Carry on** with the database file, the server and the screen.

**Cut from the screen:** a switch for the voucher system, the slow mood and a crash button. The tests cover all three, and a visitor does not need them to see the point.

## Second half

5. The same storage in SQLite, with the guards written as rules of the database.
6. A small server and the screen. The screen does not know if the desk runs in the browser tab or on the server.
7. A counter next to the desk that repeats every click the old way, by hand. It was not in the plan. It shows in one number what the guard is for.

## What it uses

TypeScript on plain Node, SQLite as it comes with Node, no framework and no bundler. Nothing has to be installed to run it.
