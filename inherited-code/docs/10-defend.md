# Defend

## Under the seal

The agent that wrote the code had sealed a list of what it had hidden, and a set of tests. We opened both when we were done.

| Hidden | Found |
|---|---|
| nine faults in the code | nine |
| five problems in the change by Ilias | five, and four that were not on the list |
| two odd things that are right | left alone, both |
| one test that says the wrong thing | found |
| the cause of Friday, and the wrong theory | the same, with the same chain of events |

Of the 33 hidden tests, 13 fail on the code as we got it. On ours one fails. It books a room every day from November 11 to 30, and one of these days is Thanksgiving. We closed that day because Dee had said so, and we left it that way.

**Where the sealed answer is better than ours.** It says that the text company had stopped answering at 18:27, we said 18:30. And it has the shortest proof against the theory of the evening, which we had missed. Between 20:50 and 21:00 not a single card event came in, and all four connections were still in use.

**Where we weigh things differently.** For us, giving back all hours of a pass "must be fixed", for the author it "should be". Dee had told us that a mistake with money is worse than a late flyer.

The questions below come from the agent that reviewed the work. It had proof for nine of the ten. Six showed something that was still wrong. We repaired five of them after the seal was open, and the sixth is on the list for Monday.

## 1. "One band per room" still rests on a lock in the memory of one program. Why repair that in place, and not rewrite it around a rule in the database?

Because Dee has to stand in front of three bands on Monday, and because we have not seen the database. The nine repairs change a few lines each, and one can read them in ten minutes. A rewrite would have been weeks, with new faults that nobody has met yet.

But the question is right about the direction. If we could ask for one change in the database, it would be this one: no two bookings of a room may overlap. Then a second server, a forgotten lock or a mistake of ours would end in an error and not in two bands.

## 2. Why do refunds go to the front of the line, while the band at the door waits behind them?

Because we had thought about what must not be lost, and not about who stands in the cold. With twenty refunds coming back at once, the right code got a red light. That was the Friday again, made by our own repair.

Now there are three ranks. First a band at a door, then whoever has already begun something outside, then the rest.

What the design costs: a call gives its connection away and has to come back, so everything that it read before may be old by then. That is why nobody uses a booking after a wait without the lock that belongs to it. A new developer has to know this. It is in `NOTES.md`.

## 3. "Nobody gets the same text twice." What if the text company delivers the text, and its own program then reports a time limit?

Then our code said "refused", and the nephew got the text 30 times in a day. The error was in one word: we had taken every error for a "no".

Now an error that means "no answer in time" is treated like silence: not sent again, and the band goes on the list. We changed the sentence on Dee's page, too. "Nobody gets the same text twice" was a promise about a company that we do not know. "If we do not know whether it arrived, we do not send it again" is a promise about us.

## 4. Why did the list tell Dee that a band got too much, when it is still owed its whole refund?

Because it looked at what we had ordered, and not at what had moved. The payment had come twice, the refund was refused, and one rule hid the other. The list now goes by what the card company says it has sent back.

This is the second time that this list was wrong, after we had already repaired it once. So we would not hand it to Dee as "these bands get money". It is a list of bookings that somebody should look at.

## 5. At a hundred times the size, what breaks first?

The door codes. Eight digits in five places make 32,768 codes. When all of them are in use, the old code searched for a free one for ever, and the whole server stood still. Ours did the same, because we had read that loop and thought "that will never happen". At 1,400 rooms it takes about a week of bookings.

The loop ends now, with an error, and the payment is taken again when its event comes back. The real answer at that size is six digits, or the same code in different houses.

After that comes one text after the other: with 800 texts at seven o'clock, the last one leaves late. And then the one server.

## 6. An agent hid the faults, an agent looked for them, and Dee described most of them. What does nine of nine prove?

Less than it sounds. It proves that we read the code against its rules, line by line, and did not stop at the six that Dee had seen. It does not prove that there were only nine. The review found a tenth in the old code, the text with the old room, and the endless loop is the eleventh. Neither is on the sealed list. Its author did not know about them.

The number that we trust more: 150 random weekends, in which the old program is wrong 150 times and ours never.

## 7. Without the log, only with the metrics and the chat: how would you have found the cause?

By asking what goes up when it is busy and what does not. The metrics have one line per minute. There are never more than two card calls in a minute, and that cannot fill four connections. From 20:50 to 21:00 there are none, and the connections are still full. All four were in use for the first time at 18:33, half an hour before the first complaint, and the first card event failed at 19:08. So it is something that we start ourselves, every minute. There are three such jobs, and only one of them talks to somebody outside when nothing is wrong. The nephew says which one.

We would have told Ilias "not the card company" with certainty, and "the reminders" as a strong guess, until somebody had tried it.

## 8. "Each step can be taken back alone." Where is the trial, and what would you not put live on Monday?

The trial was a script of ours, and it was not in the repository. Now it is a test. But the sentence was still too big: all repairs came as one piece, and nobody has tried the parts alone. The shipping page now says so, as something that is not done.

What we would not put live on Monday: the page that shows evenings as free again. Not because of the code. Because of the bands that Dee has promised a room on the phone.

## 9. Your safety net is a printed list. With which tool does Dee print it by Sunday night?

With none. We had written a plan with a step that nobody could do. There are two new commands now, one for the evening of a house and one for a single booking.

## 10. Where did you fool yourself, and how would you notice next time?

- We took "the paper says more than the bank" for lost refunds. It is the other way round, and the challenger saw it before we had opened a file.
- We tested our repairs with a text company that we had invented ourselves. It either said no or said nothing. It never did what real ones do, which is to deliver and then complain. All our tests were green.
- We counted red lights from the first to the last, and nearly told Dee something false about the bands that waited.
- We gave Ilias praise for a change that breaks something, because it looked tidy.
- We wrote "we tried it" about something that nobody else could try.

How to notice: for each sentence that somebody will read out, ask who would be the first to know that it is wrong. For the list it is the bookkeeper, for the texts the nephew, for the doors Rosa. They should see it before it goes live, and not after.
