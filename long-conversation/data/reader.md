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

