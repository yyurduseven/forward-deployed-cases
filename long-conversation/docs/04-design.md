# Design

## The data

| Thing | What it is | What it guards |
|---|---|---|
| message | number, id, time, name with role, text | the number is given by the message system when a message is sent. A hole in the numbers is a missing message |
| reading | all messages, the days that are missing, and up to which number we read | "complete" is worked out, never assumed |
| mark | one message that matters: its kind, the words in it that count, an earlier message that belongs to it, a last day | made by a reader. The code refuses words that are not in the message, letter by letter |
| ending | "this message ends, replaces or contradicts that one" | made by a reader too, but only a claim. The code decides if the writer had the right |
| card | lines in a fixed order, each with the pieces that count, name and day | every quote is cut out of the message by the code, so it cannot be reworded |

The reader is an AI agent, and it can be wrong. So it may only point and copy. It cannot write a sentence that ends up on the card as somebody's words.

## Who may end what

| What stands | Who can end it, in writing |
|---|---|
| A no or a danger about pipes, pressure or gas | Marta, nobody else, not even the gas emergency service |
| Another no | whoever said it, or the same role. The new manager can take back what the old one said |
| Another danger | whoever reported it, the same role, Marta, or the building manager |
| A sick person, a baby | only the people in the flat |
| A promise to repair | only the people in the flat, after two warm nights, or after three weeks of cold without a word |
| A promise to bring or send something | any of us who writes that it is done, or the one it was made to |
| Approval to spend money | the building manager, nobody else |
| Access, phone numbers | the newest one counts |

If the wrong person says it is over, or if only one of the two readers thinks so, the thing stands. Both messages are shown, with "ask Marta" or whoever decides. (Steps 5 and 8 changed this table, after seven more questions to the owner.)

## Fetching

1. Ask for the newest number.
2. Read page after page. A page that fails or makes no sense is asked for again, up to five times, with longer and longer pauses.
3. Stop when there is no next page, when a pointer comes back that we have already seen, or when three pages in a row brought nothing new.
4. Look at the numbers. For every hole, ask for that number directly.
5. Ask for the newest number again, and fetch what arrived in the meantime.
6. What is still missing gets a first and a last day, from the messages around it.

## Where it can break

| What goes wrong | What the system must do |
|---|---|
| A page fails for good | Jump over it by number, name the days |
| A page is half a page | Treat it as failed, do not use half |
| The pointer runs in a circle, or never ends | Stop, and say why |
| The same message comes twice | Keep one. If it was edited, keep the newer text |
| The numbers have a hole, but the first and the last message are right | Say which days. This is the one the owner would have missed |
| New messages arrive while we read | Read them too. If no reader has seen them, show them unmarked |
| A reader marks a message that does not exist | Refuse the whole file of marks |
| Both readers miss something | The code looks for a few plain words, such as "never" and "must not", and lists what nobody marked |
| The important things do not fit | The card gets longer, and says so |
| Something was cut to save space | The card says what and how much |
| A promise is overdue | It moves up. A day going by does not mean that we did it |
| The message system does not answer, or tells nonsense | Every request has a time limit, and there is a limit to the number of requests |

## Files

`fetch.ts` reads, `marks.ts` joins the two readers and applies the rules of the house, `card.ts` fits, `exam.ts` asks the questions. `source.ts` is a stand-in for the message system that can be told to misbehave.
