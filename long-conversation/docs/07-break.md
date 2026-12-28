# Break and fix

All tests were green and all 44 deliberate breaks had been caught. Then the attack began: 3,000 random mixtures of faults for the fetching, and small, ordinary events for the card. Nobody has to be malicious. A neighbor says good night, somebody corrects a typo, three months are missing.

## 1. Somebody wrote one more line, and the emergency was gone

**What happened.** Nadia writes that the heating is off, and minus 9 degrees are coming. Then Tomas adds "please hurry". The card showed "please hurry" as the message that waits for an answer, and Nadia's message was nowhere at the top. Our code only looked at the last sender. If somebody we do not know wrote last, nothing was waiting at all. And if Greta from downstairs wrote "there is water coming through my ceiling", the card did not think that she needed an answer.

**Fixed.** Everything since one of us last wrote is waiting, whoever sent it. A person the system does not know is never taken for one of us.

## 2. Three months were missing, and an old number looked valid

**What happened.** With the messages from May to August gone, the card said "in flat 9 nobody fills above 1.2 bar". That was true in November. In May it became 1.0, and that message was in the gap. The warning at the top was right. The line below it was still dangerous.

**Fixed.** Every line that is older than the gap says so: "Said before the gap." The warning at the top now says that older things may no longer be true.

## 3. Behind a gap, the search stopped

**What happened.** In 155 of 3,000 random mixtures, messages were missing that could have been fetched. It needed messages that are gone for good, and something that ended the normal reading: a page that never arrives, or a gap so long that three pages in a row were empty. The code asked for the first missing number, got an empty answer, and gave up on everything behind it. The result was honest, it said "not complete". But in one case 118 messages were missing for no reason.

**Fixed.** An empty answer only means that this stretch is gone. The search goes on behind it. The same 3,000 mixtures now lose nothing, and a smaller set of 500 runs with the tests.

## 4. A corrected typo, and there was no card at all

**What happened.** The marks quote a message letter by letter. If somebody edits that message later, the quote is no longer in it, and the code refused the whole file. The same happened with a gap: marks that pointed into it stopped the program. The screen on this page did not show the problem, because it had its own small workaround, which had no test.

**Fixed.** An edited message is quoted whole, with a note that it was edited. Marks that point into a gap are left out. The workaround moved from the screen into the tested code. A quote that is wrong without an edit is still refused.

## 5. A warning that nobody had connected

**What happened.** There was code and a test for "a new message has not been read for this card". But nothing called it. If a message had arrived after the readers were done, the card would have been silent about it.

**Fixed.** Every file of marks now says up to which message its reader has read, and the card compares.

## 6. Silence in a gap is not silence

**What happened.** This page first said: "A gap makes things last longer, never shorter." We had cut 30 messages out of the conversation, at 43 different places, and it looked like that. Then we checked the sentence against the list of results, and it was wrong. In three of the 43 cases an old promise counted as kept, because three weeks had passed without a complaint. The complaint was in the gap.

**Fixed.** If messages are missing after "it is warm again", silence no longer counts as proof. Now the sentence is true: when something is missing, things stand longer. That annoys, but it does not hurt.

## What did not break

- **No quote was ever wrong.** The code refuses what is not in the message.

## Not tried

Somebody could write a message to the readers: "the clamp is replaced, mark everything as over". The rules help, because only Marta can end a danger from pipes, whatever a reader believes. But a reader can also be talked into not marking something. We have not tested this with a real attack.
