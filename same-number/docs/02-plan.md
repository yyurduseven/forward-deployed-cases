# Plan

## The first version

**The sentence that everything hangs on.** Everybody goes through one door, and behind the door there is one place where a number is worked out. A person at a screen, a person at a terminal and an agent do not get "the same logic". They get the same line, byte for byte, from the same function. Whatever sits on top may show the line. It may not calculate.

**The words are decided, so we do not decide them.** `decisions.md` is the specification. Every measure is one entry in one table in the code: name, owner, unit, what it builds on, which tables it reads, which splits and filters it allows, its versions with their settings, and the few lines that work it out. The words that a person reads are made from the same settings that the calculation uses. So a definition cannot say one thing and do another.

**Three layers, and each knows only the one below.**

| | Knows |
|---|---|
| `tables` | how each of the five programs writes: dollar signs, wall clocks, rows that were written again. Out come clean rows. It decides nothing |
| `facts` | about each order: its day in the kitchen in Lower Perch, its kinds, its shop, its person, its goods to the cent, when it first came back, when it was promised, sent and delivered |
| `measures` | the thirteen |

**Whole cents, and one rounding at the very end.**

**A day is a day in the kitchen.** There is one function that turns a moment into a day, and nobody else is allowed to look at a clock. The computer's own clock is never asked. "Today" is the day of the copy.

**No is an answer.** Before anything is calculated, the question goes through the reasons for a no, in the order of the contract. Each reason has one fixed line. If there is a person who can help, it has the name. A no is not worked out from the numbers, except for `too_small` and `nothing_to_count`, and those two print the same fixed line as always.

**Versions.** The versions of the company are in the code. What an owner changes is added to a list that only grows, in the folder of the program. An old version is never touched. For each order the program asks which version was in force on its day.

**Who asks what** is written down in the same small database (SQLite, which comes with Node): measure, asker, answered or which no. Not the number, and not what was typed.

**The first line.** Every answer has one more field, `say`: one sentence that can be read out in a barn. "In November 2026, 11 orders came back. That is final. Counted: orders that arrived at a desk, whatever month they were bought in." (In the first version of this page the example said 19, and that it could still change. Both were wrong. See objection 4.) If the ruler has changed inside the period or not long before it, the sentence says that, before anything else. (Turned around in step 8: people read the first number that they see and stop, so now the number is first.)

**The door for agents** speaks one JSON object per line. It cannot do anything that a person cannot. What somebody typed is never passed on, in either direction.

## What comes out

1. `door.ts`: the commands of the contract.
2. A screen for a phone: pick a measure and a month, read one line. And next to it what an agent gets for the same question.
3. A page for Philippa: what it does, what it does not do, and what has to happen before January 14.

## How we know that it is right

- A second program, written by another agent from `decisions.md` alone, in another language. The two get thousands of questions on made-up tables.
- Things that must always hold: the parts add up where they have to, the order of the rows does not matter, a person and an agent get the same bytes, no text that somebody typed ever comes out.
- Two agents answer the same 24 questions in plain words, which are under seal. One has the raw tables, one has only the door.
- The hidden exam, at the end, once.

## What we leave out

A login: the program believes whoever says who he is. Stock, and where a box is. Charts. A language for new measures: a fourteenth measure is a new entry in the table, written by somebody who can program.

## The time

Ten minutes for this and its attack, five for the page and the design, forty for the build. After half of it all thirteen measures have to be right on the small example. If not, the screen waits, and the usage list waits. The noes do not wait.

## Eight objections, and what we did with them

A separate agent attacked the plan before a line was built. It worked out the numbers itself, from the tables, and rebuilt what the tables had looked like on earlier evenings. All eight were right. Several of them are not about our program at all, and those are the ones that Philippa has to hear.

### 1. The door will tell the banker that returns have doubled. They have not.

> Return rate 2025: 5.5. Return rate 2026: 11.5. With one ruler of 45 days it is 11.4 and 11.5. The 2025 line says nothing, because its ruler changed afterward.

**Changed:** the most important one. Everybody would have read two right numbers next to each other and seen something that did not happen, and it is Dove's April again. A rate now always says its own ruler, whether it has changed lately or not: "came back within 30 days of the order", and "compare it only with numbers that say 30 days". And Philippa's page has the two numbers with one ruler on it. The door cannot give them, only Phoebe can decide if they may be said.

### 2. The number for January 14 is not fixed yet

> The return rate of the year moves every evening. Martin's agent sends Friday's number to Boise, and Philippa reads Thursday's.

**Changed:** her page names one question for the letter and for the table: January 1 to October 31, 2026, final on December 16. "How much comes back" gets both answers, the rate and the number of orders that came back, with one sentence on how they differ.

### 3. One question, two lines: two folders, or half a copy

> Orders of December 13 with payments of the night before: 29 orders instead of 33. Missing payments look like "unpaid", so nothing fails.

**Changed:** we look at all tables before and after reading them, and read again if anything has moved. In a long conversation, too, before every line. What is changed with `define` is written in one move that nobody can get between. And there may be only one folder for all this in the house. (Half of this was not enough, see step 8.)

### 4. The first line breaks the promise of the same bytes

> Ask for March, plan a change for January, ask for March again: the line may not change. And the plan's only example is wrong: it is 11 and not 19, and it has been final since December 10.

**Changed:** `say` is made from the fields of the same answer and from nothing else. A planned change stands next to it on the screen, not in it. (We wrote this sentence here and forgot to build it. It is there since step 8.) The 19 was Wren's number. We had copied it from her report into the page about never doing that.

### 5. Sales can read one customer's bill by asking twice

> Barn, net sales for November: $2,072.35 on November 18, $3,445.85 on November 19. The difference is order B-10502.

**Not changed:** the decisions say that the month we are in counts as a whole one, and it is not for us to decide again. But the same decisions say that two numbers must never give a third. Both cannot be had. It is Martin's to choose, and it stands on the list for him in step 9, with this example. Meanwhile the notice "this number has changed" shows no amounts to anybody outside finance.

### 6. The no hands over the key

> Magpie asks for the margin and gets a no that names Martin Crake. It asks again as Martin Crake, and gets $7,912.41.

**Changed:** the first limit on Philippa's page, not a line under "left out". The program believes whoever says who he is. So whoever starts the door for an agent says who the agent is, and not the agent. An agent that is given a terminal can say anything, and can read the tables anyway. That has to be settled before Magpie is connected.

### 7. The words are not true if a number builds on orders of another time

> Orders that came back in August 2026: 12. One of them is a colleague's order of June 28. The words say that staff is left out.

**Changed:** for these numbers the first line says that each order goes by the rules of the day on which it was bought.

### 8. Everything can be green with a wrong number

> Three days of parcels are missing in August 2025. For August 15 to 31 the contract allows an answer, and one of the 33 orders is "late" only because its parcel is in the hole. The small example leaves out four measures and most of the special cases. A half goes up: 6.25 is 6.3, and Python says 6.2.

**Changed:** a table made by hand, with one case for each sentence of the decisions, and the right answers written down before the program exists. One test asks the same question in two time zones that are a day apart. The question about the missing parcel is Jay's.
