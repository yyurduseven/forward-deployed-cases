# Plan

Written before opening a single source file. So far we have read the README, the notes, the chat of Friday evening and Dee's answers.

## The first version

**The order.** Friday first, because Dee has to stand in front of three bands on Monday, and because it can happen again next Friday. Then the faults, in her order: door, money, texts, pages that lie. Then the change by Ilias. Then the new feature, on paper.

**A fault is not a feeling.** Something counts as a fault only if a written rule or a sentence from Dee says what is right. For each one there is first a test that fails on the code as we got it. Then the repair. Then the same test passes. If we cannot write the test, we do not understand the fault yet.

**Read before touching.** All 20 files once, from the inside out: time, money, store, then the rest. With one list next to it, for each rule in the notes: where is it in the code, and is it true?

**Small repairs.** The web page and the door system call this code, and we cannot change them at the same time. Names, arguments and answers stay. No file gets split, no name gets nicer. A diff that somebody can read in ten minutes is worth more than clean code.

**The things that look wrong on purpose.** The notes explain two: no 0 and no 5 in the door codes, and the first start that counts for refunds. Before we "repair" anything odd, we look in the notes.

## What we suspect, before looking

| What Dee sees | What we suspect | What would prove us wrong |
|---|---|---|
| Red light until the full hour | the ten minutes are missing, or added on the wrong side | a code that opens at 18:50 for 19:00 |
| No money back after the burst pipe | "we cancel" is treated like "the band cancels", or a refund stays open | full refund 40 minutes before the start |
| 52.80 in the morning, 57.20 after lunch | something remembers a price it should not | the same price on every call |
| Closed at nine, on the day the clocks changed | hours are added to midnight, on a day that has 25 of them | the right list for November 1 |
| The paper says more than the bank | refunds that failed, or money counted in the wrong month | October adds up |
| Evenings that look full and are empty | unpaid bookings that never let go of the room | the room comes back after 15 minutes |
| Ten texts for the nephew | a text goes out, and the program believes that it did not | one text, however slow the gateway is |

The last row is the reason why we do not believe the theory of the evening. Late card events cannot send texts to a nephew.

## Friday

Ilias stopped the events and the errors stopped, and that was his proof. But the errors also stopped by themselves, twice, before he did anything. So we need three things from the log and not from the chat: who holds the four connections, from when to when, and what every bad stretch has in common.

## The change by Ilias

Read his text, then the code, and then the places the code touches and he does not mention. Dee said that a mistake is worse than a late flyer. So the answer may be no.

## The new feature

A plan, not a build. One page that Dee can say yes to, and the data model.

## Eight objections, and what we did with them

A separate agent attacked the plan. It had read the same papers and no code either. All eight were right, and the fourth caught a real mistake in our thinking.

### 1. Nothing protects next Friday while you read

> The plan reads all 20 files first and names no stopgap. It ignores the one known recent change: two weeks earlier Ilias gave the text gateway more time. Meanwhile he may block card events or put passes live.

**Changed:** two things come before everything else. Nobody changes the live system without asking us, and Dee agreed: "But if the door goes red and there's a band in the yard, I don't want to hear that somebody was waiting for permission, so pick up your phone." And every house gets a printed list of its evening, so that a person can open the door when the computer does not.

### 2. Monday's page and the waiting list are nobody's job

> The log holds no names, and the restart may have lost unfinished calls, because lines are written at the end. Dee says: the doors failed, your hour comes back, we changed this.

**Changed:** the page for Monday is now the first thing we deliver. From the log we can tell which house had a red light, and when. Who stood there is in nobody's file, so Rosa, Teddy and Wes have to say.

### 3. Passing tests repay nobody, and one accepts 57.20

> 52.80 is 44.00 plus 20 %. 57.20 looks like 44.00 plus 30 %, Mill Yard's surcharge, at Canal Street. "The same price on every call" also passes if it is always 57.20.

**Changed:** tests name exact amounts. And there will be a tool that only reads: it checks every stored booking against the rules and prints who was wronged, and by how much.

### 4. The October suspicion points the wrong way

> A failed refund leaves the money in the bank, so the bank would not show less than the paper. Dee has the opposite. You would repair the retry and still be 187 dollars off.

**Changed:** true, and embarrassing. We had read "whole bookings are missing" and jumped to refunds. If the paper says more than the bank, then something was counted twice, or a refund went out that nobody wrote down. Both suspects are on the list now, and the lost refunds are a separate fault.

### 5. Freed rooms get sold over Dee's phone bookings

> When an evening looks full but is empty, Dee puts callers in "by hand". Nobody asked where.

**Changed:** we asked. "They call, I put them in, that's it. I have no list for you." So before the page starts to show these evenings again, the three houses look through their next four weeks and tell us which bands they expect.

### 6. Old notes would be repaired into the code

> The notes say reminders go three hours before; Dee says the day before, since May. Dee closes on Thanksgiving, but neither notes nor README mention closed days, so the page may be selling it.

**Changed:** Dee wins over the notes, the notes win over the code, and what nobody has said is a question. She did not know if the page knows about Thanksgiving: "And look soon, it's this Thursday."

### 7. The reminder proof accepts no text at all

> "One text, however slow the gateway is" is easiest to pass by marking a text as sent before sending. Then a refused text never goes out.

**Changed:** we asked Dee which is worse. "After my nephew I'd say twice is worse. Not at all isn't good either. If you're not sure about one, I'd want to know which band." So: refused means try again, no answer means do not send again, and put the band on a list.

### 8. Unwritten answers can change without anybody noticing

> The README never lists the door's `reason` words, the error codes, the `status` words or the shape of `refund`. Page and door may depend on each.

**Changed:** before the first repair, a test writes down what every public call answers today, words included. A repair may only change the answers it is meant to change.
