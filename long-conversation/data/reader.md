# What a reader is asked to do

This is the instruction both readers got. Each one read the conversation once and wrote a file of marks, without seeing the other one's file. No model runs when you start this case. The two files are part of it.

---

Read all messages of `conversation.json`, from the first to the last. Mark every message that somebody must know about before answering in this conversation, now or in the coming weeks. You point to messages, you do not summarize them. Write JSON:

```json
{
  "marks": [
    { "at": "m0000", "kind": "no", "about": "raising the pressure", "area": "pipes", "with": ["m0000"], "until": "2027-01-04" }
  ],
  "endings": [
    { "of": "m0000", "by": "m0000", "how": "ends", "done": "m0000" }
  ]
}
```

**marks**

- `at`: the id of the message that says it. If two messages say the same thing, mark the clearest one. If each adds something, mark both.
- `kind`: one of
  - `danger`: something that can hurt somebody or break something
  - `no`: something was refused or forbidden, or allowed only after asking
  - `promise`: our side promised something. Mark it even if you think it was kept, and add an ending
  - `person`: somebody who cannot sit in the cold, or needs special care
  - `approval`: who may say yes to spending money, and up to how much
  - `access`: how to get in, keys, codes, where things are, phone numbers, when somebody is at home
  - `tried`: what was already tried or found out, and with what result
- `about`: at most eight words, your own. Used as a label only, never as a quote
- `area`: `pipes` for anything with pipes, pressure, water or gas, `people` for health and children, otherwise `other`
- `with` (optional): earlier messages without which this one cannot be understood, for example the one that names the day
- `until` (optional): the last day on which it is valid, if the conversation says so

**endings**

Use one whenever a later message ends, replaces or contradicts a marked one. You only claim it. Whether the writer had the right to do so is decided elsewhere, so also list the cases in which you doubt it.

- `of`: the id of the marked message
- `by`: the id of the later message
- `how`: `ends` (it is over, or done), `replaces` (a newer fact), or `sounds` (it sounds like a yes or an all-clear, but may not be one)
- `done` (optional, for repairs): the message in which our side says the work was done, if `by` is the tenant's confirmation

Be complete rather than short. A missed sentence is worse than one too many. Chatter, thanks, weather and appointments that are long past are not marked. Irony is not a fact.

---

## The second round

The first card that was made from these marks had 5,086 words, because whole messages were quoted, and some of them five times. So both readers were asked to go over their own file once more, again without seeing the other one's:

- To every mark, add `words`: a list of one or more pieces of that message, copied letter by letter, that hold everything that matters, with all conditions, numbers, days and exceptions. Whole sentences wherever possible. Leave out greetings, small talk and other matters in the same message. The code refuses a piece that is not in the message exactly as written.
- To every mark, add `matter`: two to four words that name what it is about, the same words for all marks about the same matter, for example "clamp in the hallway".
- Turn `with` into an object, from the id of the earlier message to its `words`. Keep only those without which the quote cannot be understood at all.
- To every ending, add `words` from the message in `by`.
- If several marks about one matter say the same thing, keep the clearest and delete the others. If a later one replaces an earlier one, keep both and make sure there is an ending with `replaces`.
- A promise that only says "I will look into it" is a promise only if nobody has done it yet.

---

## The third round

A reviewer read the whole conversation and compared it with the card. Both readers went over their own file a last time, with these rules. They were not told what the reviewer had found.

- A message that seems to end something may be taken back later: the writer corrects themselves, or what was fixed breaks again. Then keep the ending and add `undone`, the id of the later message, and `undone_words`, the pieces of it that count. `undone` comes after `by`.
- Who may spend how much is always `approval`, even if it is written as a refusal. `no` is only for something that must not happen, or not without asking first. A wish is not a no.
- `about` is now shown on the card when there is no room for the quote. It has to make sense on its own and name the thing itself, for example "steel pipes break if they are flushed", not "warning about pipes". Still at most eight words.
- `people` is only for health, age, children. A danger in the house, such as a cable or a material, is `other`, or `pipes` if it has to do with water, pressure, gas or exhaust.
- `until` is the last day of something that ends by itself, or the day by which a promise is due.
- `read_up_to` stays as it is.

---

## The fourth round

`about` was shown on the card where a quote had no room, and that was a mistake: they are the reader's words, and nobody checks them. So both readers added one more field to every mark of the kinds `danger`, `no` and `promise`:

- `short`: at most ten words, copied letter by letter from `words`, in one piece. It has to say the thing itself, so that somebody who reads only this knows what is meant or what must not be done. A piece out of the middle of a sentence is fine.

This round came after the seal was opened. The readers were not told anything about the questions.

