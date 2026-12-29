# Build

## The question that started it

> How many orders came back in November?

| | |
|---|---|
| Wren | 19 |
| Jay | 15 |
| Martin | 21 |
| The door, to all of them, and to the agent | **11** |

None of the three was careless. Wren counted who had asked to send something back. Jay counted every box at his door, also those that the carrier could not deliver. Martin counted what had left the bank. Philippa's page of December 8 says that an order comes back once, on the day on which its first piece arrives at one of the desks. That is eleven.

The seventeen questions of the small example were right at the first try. That is worth less than it sounds, because the example leaves out four of the thirteen measures and most of the special cases. So the first tests are tables made by hand, one for each sentence of the decisions, with the right answer written down before the program was asked.

## The second program

Another agent wrote the same thing in Python, from the decisions and the contract, without having seen ours. It goes through everything again for each question, slowly, one loop for each measure.

Forty made-up companies, 8,000 questions, every kind of period, split, filter and asker. **No difference, from the first run on.** About 1,800 of the questions get a number and the rest get a no, and the reason for the no is the same as well.

## What went into the first line

> Careful, the ruler changed on April 1, 2026, inside this period. On time in 2026: 70.2 percent. This can still change. It is final on January 14, 2027. On time means delivered by the promised day. Compare it only with numbers that say delivered.

(Step 8 has turned this line around, and its last sentence was wrong.) Nobody wants to read that in a barn. But the short version is "70.2 percent", and that is the sentence that cost Dove her Saturdays.

## Two right numbers

| | 2025 | 2026 |
|---|---|---|
| Return rate, as the decisions want it | 5.5 | 11.5 |
| Return rate, both with 45 days | 11.4 | 11.5 |
| On time, November, as the decisions want it | 89.9 | 50.0 |
| On time, November, both with "delivered" | 58.2 | 50.0 |

The first pair looks like a disaster, and nothing has happened. The second pair looks like a disaster too, and there something **has** happened, only much less. We had written "it was never better than this" on the screen. Then we looked at the numbers next to it.

## What is built

| File | |
|---|---|
| `tables.ts` | how five programs write |
| `facts.ts` | one record for each order |
| `measures.ts` | the thirteen |
| `answer.ts` | from a question to one line, and all the noes |
| `door.ts` | the commands, the conversation with an agent, and what we keep |
| `second/numbers.py` | the other program |

The screen asks the same `answer.ts`, in the browser, with the facts of the made-up company. It does not show a list of prepared answers.

Not built, although we had said it: a notice when a final number has changed, a planned change next to the number, a screen for what is asked, and the pages for Jay and Martin. We had written "nothing was cut" here. The reviewer went through the first conversation with Philippa line by line and found them.
