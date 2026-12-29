# Review

The reviewer had seen nothing of this. It wrote its own programs against ours, copied the tables slowly, cut them off, emptied them, and read every document against the code. It asked 2,250 questions with random definitions and found nothing. Then it opened the screen.

What it found stands here under fifteen numbers. All of it was true.

## 1. The screen shows Philippa the margin, right below the no

> The answer line says "No… Ask him." Below it: "This is what the agent gets: { "measure": "margin", "value": 7912.41 …".

She had said it in the first conversation: do not give me the margin. The door kept it from her in every way that we had tested. The screen asked twice, once for her and once for Martin's agent, and printed both.

**Fixed.** The screen says that the agent gets a number, and that she does not get to see it.

**And not fixed:** this page works in your browser, so it carries the orders and the costs of the made-up company with it, and whoever opens the source can add them up. For a demo that is fine. A real screen gets lines from the door and nothing else. It is the first point in [step 9](09-ship.md).

## 2. A slow copy gives numbers that never existed

> December net sales came out as 1292.70, then 1539.70, then 1527.70, all three with `asOf 2026-12-14T04:10:00Z`.

We looked at the files before and after reading them. A copy that pauses between two files looks finished in every pause.

**Fixed, with one condition.** A row that was written after the moment of the copy cannot be in that copy. If there is one, the paper and the table are from two evenings, and the table is closed. Now `export.json` has to be the last file that is copied. Then every step on the way gives the answer of yesterday, or of today, or a no. A test tries it with six companies, one file after the other. If `export.json` comes first, nothing helps, and Merle has to know that. (It was not enough. See the first two questions of [step 10](10-defend.md).)

## 3. An empty table of parcels: "0 percent. This is final."

We had closed every table but this one, and written "every table". And a table of order lines that is cut off behind a whole line gave November minus $2,032.10.

**Fixed.** The tables are now held against each other: an order without a line, a line with a product that nobody knows, a promise that is over and not one parcel in the house. Then there is no number.

In our first version one order without a line closed the whole door until Merle had looked. The author of the second program, who had only read the same question and not our answer, did something better: whatever belongs to one order closes the day of that order, as if somebody had written into `export.json` that this day is missing. All other days have their numbers. We took that over.

## 4. "$NaN. This is final."

If a price is `free`, or a quantity is `two`. No such text is in the tables today.

**Fixed.** What is not a number is not zero either. The day of that order has no numbers.

## 5. The example that we were proud of was false

> "On time in 2026: 70.2 percent… Compare it only with numbers that say delivered." January to March were judged by shipped.

And for the banker's own period, January to October, the line said that the ruler had changed on July 1, and then "within 45 days". What changed on July 1 is that staff orders are left out. Not a word of that.

**Fixed.** "On time in 2026: 70.2 percent, measured in two ways. This can still change. It is final on January 14, 2027. Until March 31, 2026 it was shipped by the promised day, from April 1, 2026 on it was delivered by the promised day. Compare it with nothing else."

The number is first now. Philippa had told us that she reads the first number that she sees, and stops. We had put a date there.

## 6. A hole in one table makes numbers of other months wrong

> Orders missing in March: a $500 refund paid in April for one of those orders disappears. "Refunded in April 2026: $0.00. This is final."

The contract closes a period that touches a missing day, and no other. We had written that there is only one place where this goes wrong. It showed four more.

**Half fixed.** The contract wants a number there, so there is one. But the line now says: "Some days of a table are missing near this period or before it, and this number may need them." For new customers it says so for ever, because whoever came for the first time on that day looks new on the next visit.

## 7. "This is final", and then it changes

If Jay gives a grace of fourteen days or more, or Phoebe makes the window much shorter, the last orders are judged after the day that the decisions call final.

**Not fixed.** Two sentences on Philippa's page cannot both be true, and it is not for us to choose. It is on the list for Jay and Phoebe. What we have built is finding 12: whoever was told a final number hears about it when it changes.

## 8. One character makes two lines out of one

A sentence that somebody typed can contain a character that some programs take for the end of a line. The agent got two noes and never an answer.

**Fixed.** A line ends where a line ends.

## 9. Four places where the two programs disagree

Our random companies never had them, so 8,000 questions could not find them: somebody on the staff with a new address, a cost that begins after the order, a product that is not on the list, two writings in the same second.

**Fixed.** We sent the author of the second program back to the texts with these questions, without our answers. Then forty more companies, and in each of them something had not arrived whole: a lost line, a price that says `free`, a product without a type, an empty table. 16,000 questions in all, and no difference.

There the two are not as independent as before, because the best idea is from one of them. And on one point they still differed: a row that was written after the moment of the copy. The second program ignored it and went by the older row. Ours said no, because of number 2. In step 10 it turned out that the second program was right.

## 10. Money that can still be worked out outside finance

Wren owns the definition of Orders, and "at least five orders" goes by that definition. If she lets test orders count, four tests and one customer are five orders. And five orders by one person are five orders, and one person's bill.

**Not fixed.** Both follow the letter of the decisions. It is Martin's to decide, and it is on his list, with both examples.

The list of use has a small hole of the same kind. Everybody may read it, and it shows that somebody asked for a margin rate and that there was "nothing to count", which can only be if net sales were zero or less.

## 11. An empty folder brings back the old definitions

The changes of the owners are kept in one folder. If the folder is empty, the program thinks that it is new, and says nothing.

**Not fixed.** It cannot know. That folder is the one thing in this house that has to be in the backup.

## 12. What we had promised Philippa and not built

The reviewer held every answer of the first conversation against the program. Seven things were missing or half there.

| She said | Now |
|---|---|
| "I want to be told" if a final number changes | `news`: what it was, what it is, and when. Outside finance, money is only named and shown without amounts |
| A planned change has to be heard before it begins | it stands next to the number on the screen, and never in the line (at the door itself only since step 10) |
| Two right answers to "how much comes back" | each of the two lines names the other |
| If the ruler changed between two periods, say so | also for pieces, customers, new customers and the average order, which go by the definition of Orders |
| The first number that I see | is the number, if the period has a name. "From January 1 to October 31" still comes before it |
| A no says where to go | it names a person where a person can help: Martin for money, Merle for tables and staff. The other ten noes name nobody, and we had claimed that they did |
| Show me what is used, measures first | the list is sorted like that. There is still no screen for it |

## 13. Small things in the contract

A broken table came before "who are you", and such a question was not written down. A number of twenty digits came back as another number. A second person with the name of an owner could change that owner's definition. If somebody stood on the list of the staff twice, the order of the rows decided what their agent may see.

**Fixed,** all four. If a table is broken, only the measures that need it say no.

One is left, and it is in the contract itself: a line names the definitions up to today, and its final day can depend on one that begins tomorrow.

## 14. Nine faults that no test of ours noticed

The worst: a definition that an owner has changed is kept, shown and explained, and never used for a number. The others: the grace is never given, the tables are not looked at a second time, a person with the name of an agent, a list that shows everything to everybody, a missing day in the payments, a no without a name, the line about on time without its ruler, an order before the first cost.

**Fixed.** Twenty-three more tests, for everything on this page that can be tested. The first complete round after that had 92 faults, and 89 were caught. The table that is cut off in the middle of a line, the error that says what it has read, and two owners at the same moment got through, because our repairs had moved the place where the old tests used to catch them. They have tests of their own now.

## 15. Sentences that were not true

In seven of our documents. "Nothing was cut." "The screen shows which folder." "With the same ruler it is 11.4 and 11.5": only the 45 days were the same. If staff is treated alike as well, it is 11.4 and 11.4, or 11.7 and 11.6. Nothing has happened either way, but it was not what we had measured. They are corrected where they stand, and where the old sentence says something about how we work, it is still there with a note.

## What it attacked without success

Random versions with random windows and grace, 2,250 questions against the second program. Twenty questions at once. Errors, and what is written into them. Special names, a second hello, a person who claims to be an agent. 300 questions in one conversation, in 0.4 seconds.
