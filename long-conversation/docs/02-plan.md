# Plan

## First version

**What.** A card for whoever picks up a long conversation. It can be read in two minutes, it is made from the whole conversation, and it says so. If something is missing, it says that first.

**How.**

1. **Fetch all of it, and prove it.** The message system gives out pages, each with a pointer to the next. Pages can fail, come broken, come twice, or never end. Every message has a number. We read until the numbers are complete, and if a number is missing, we ask for that stretch again. If it stays missing, we know from which day to which day.
2. **Read it once, with a reader.** An AI agent reads every message and marks the ones that matter: refusal, promise, danger, person, approval, access, tried. It also says which message ends or replaces another one. Its marks are recorded in a file. The code does not call a model.
3. **Apply the rules of the house.** They are code, not a matter of taste: Marta's no stands until Marta takes it back. A danger or a sick person stays until somebody clearly says it is over. "Fixed" counts only after two warm nights, in the tenant's words. Everything else: the newest one counts.
4. **Fit it into the space.** The important sentences go in word for word, with name and day, in the order the owner gave us. Then the latest messages. If the space is too small for the important ones, the card says so and does not drop any quietly.
5. **Check it.** Every quote has to be found letter by letter in the conversation.

**How we know.** The author of the conversation wrote 24 questions and sealed them. Can somebody who has only the card answer them? The same questions go to the usual way of doing it: keep the last messages that fit.

**In a 60 minute box.** Fetching 20, house rules 15, fitting 10, screen 15.

## Eight objections from the challenger

The challenger, another agent, saw the owner's answers, the plan, and the first and last pages of the conversation. Four of its points could only be settled by the owner, so we went back and asked.

### 1. A missed sentence leaves no trace

> One AI reads 435 messages once. If it skips one line, the card simply does not mention it. The check only looks at whether the quotes on the card are real, not at whether anything is absent.

**Changed the plan.** Two readers mark the conversation, and neither sees the other's marks. Whatever either of them marked stays in. Where they differ, the card says so.

### 2. Only Marta's no is protected

> The manager's "do not touch it without calling me" is not from Marta. A later, casual "we can open it on Thursday" from the office replaces it, which is how the owner lost his money last month.

**Changed the plan.** Every no stands until somebody with the right to do so takes it back. The owner explained who that is: "The pipe doesn't know there's a new manager." For pipes, pressure and gas it is only Marta. For a sick person or a baby, only the people in the flat.

### 3. One wrong "it is over" erases a danger

> Suppose somebody writes "the joint is replaced" about a different pipe and the reader ties it to the clamp. The danger disappears, and Jonas never learns it was there.

**Changed the plan.** The code checks who wrote the ending message, and it does not believe the reader. What has ended stays on the card in one line, with the sentence that ended it. If the wrong person wrote it, both sentences are shown. "Don't let Jonas or the AI helper decide which one wins. He rings Marta."

### 4. The newest messages can be missing unnoticed

> Numbers prove a hole in the middle, not a missing end. If fetching stops at 400, then 1 to 400 looks complete.

**Changed the plan.** We ask for the newest number before and after. The card says up to which message it was read, and a message that no reader has seen counts as missing.

### 5. The AI helper has been forgotten

> It was the helper that suggested more pressure before the pipe burst. The plan only describes a card for a person.

**Changed the plan.** The helper gets the same card as text, with its own size limit. The warning and the noes are the last things to be cut, not the first.

### 6. Tonight's emergency sits under Christmas chatter

> The last eight messages are half of the card, and seven of them are small talk. The eighth is the real one: no heating, no hot water, minus nine tonight.

**Changed the plan.** The question that waits for an answer stands at the top, right under any warning. The other latest messages are only shown if there is room.

### 7. Word-for-word quotes can still mislead

> "She can say yes up to 400 euros" is a perfect quote, but only until 4 January. "After 3 it is" is a perfect quote, but the day is two messages earlier.

**Changed the plan.** Whole messages are quoted, never pieces. A mark can point to an earlier message that belongs to it, and it can have a last day, which the code obeys.

### 8. The exam can pass while the pipe bursts

> With 24 equal questions, 23 right looks excellent even if the one miss is the clamp.

**Changed the plan.** A missed refusal, danger or open promise means "failed", whatever the rest says. "Keep the last messages" stays as a comparison, because that is what most tools do.

## What the plan became

If the important things do not fit into two minutes, the card gets longer. The owner chose that: "Don't leave something out and not tell me, that's how we got the ceiling." The worst comes first, so that one minute of reading is worth more than the second.

What the exam cannot show is the owner's real measure, "I already told you that" once a month instead of five times a week. For that, somebody has to count, starting now.
