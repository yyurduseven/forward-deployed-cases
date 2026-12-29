# Defend

## Under the seal

**The exam: 54 of 54, on the first run.** It has ten folders of exports that we had never seen. In each of them something else is wrong: a frost, a rush in February, slips that lie, one customer who writes about everything. Its author had tried 26 careless solutions, and none of them passes. We ran it once, untouched, and then opened it.

With the seal open, one can see what is true. This is the exports that we worked with:

| Roomy is worth, in dollars a bath | We said | The truth |
|---|---|---|
| wren | -5.57, from -7.59 to -3.65 | -4.80 |
| robin | -4.63, from -7.13 to -1.76 | -6.01 |
| starling | 0.27, from -1.84 to 2.76 | 0.00 |
| magpie | 7.15, from 4.64 to 9.66 | 8.73 |
| crow | 6.82, from 4.38 to 9.67 | 7.02 |
| heron | open, from -4.98 to 19.50 | 2.42 |
| goose | open, from -14.48 to 4.84 | -0.85 |

Seven of seven truths are in the range. With nine of ten, that is what one would hope for, and no reason to be proud.

**And one sentence of our page was wrong.** In step 2 the challenger had seen that Slow River's roomy herons got much worse in the fall, 15 hurt of 220 before and 25 of 113 after. We were so fond of it that we built a search for such things. The page told Marguerite to ask Agnes: "What has changed there?"

**Nothing has changed there.** The truth says so: the workshops are the same all year. It was a winter that hurts everybody's baths a little more often, a workshop that hurts more baths to begin with, and chance.

We tried the search on two hundred years in which nothing changes. It sent a question to a workshop in fourteen of them, and it asked Slow River more than twice as often as Grumley. That is a mistake in how it counted, and we repaired it. Then it was fair and nearly blind: a box that becomes three times as bad was found in one year of four, and it still asked for nothing in six of a hundred.

Marguerite had said: "I would sooner miss one than accuse her for nothing." So the search is gone. Not repaired. Gone.

**The customer's own page** has nine things on it that she only says if somebody asks the right question. We had heard six. These three we had not:

- **Grumley stops in June.** He is 74. From July on Slow River packs everything. Our whole rule is for a year in which each of them packs half.
- **Boxes come on pallets of 200, and it takes three weeks.** A rule that begins on Monday cannot be followed on Monday. And for fifty cents a bath she will not start a fight.
- **Whoever gets a hurt bath gets a new one, always in the roomy box, and it is not in the list.** If that one breaks too, they write again with the old number.

We had asked what had changed in the past year. Nobody asked what will change in the next one.

## Ten hard questions

After the exam the reviewer came back, with a proof for each of its ten questions. We repaired what could be repaired and ran the exam again: 54 of 54.

## 1. Marguerite: "I signed magpie roomy. Why does your command ask Agnes why she sent 26 magpies roomy?"

Because `npm run questions` used a rule from the example folder. The file next to it says about these rules: "Its packs mean nothing. They were picked with a coin." It had Marguerite's name in it.

Every test was green. We had shown the command in our own instructions, and looked at what it prints, and not seen it.

Now the signed page makes the rule: `node src/page.ts rule …` with the day and the name. A test compares the two, and another one makes sure that nothing here uses the coin again.

## 2. "If the roomy box gets worse next year, will this page tell me next March?"

We had written yes: "no number at all". That was wrong. The parcel list grows, so last year's compact magpies are still in it, and the program believes that a box is as good this year as it was last year. In a second year in which the roomy box is as bad as the compact one, it still says roomy, twenty times of twenty.

Now the line says it if fewer than fifty baths in the other box are from the last half year: "If one of the two boxes has become better or worse since then, this line cannot notice it." That is a warning and not an answer. The answer is number 5.

## 3. A statistician: "What if the bench chooses the box for a reason that is in no file?"

Then we are wrong and do not know it. If one bath in three is delicate and the bench likes to give those the roomy box, only 31 of 100 truths are in our range, and 12 of 16 firm lines name the wrong box.

One of the reviewer's three worlds we could repair: a carrier that becomes much worse in the month in which it gets the roomy boxes. There it had 67 of 100 inside. The program knows now that a carrier can have a winter of its own, and in a world like that one it is 87. The other two nobody can repair with arithmetic. It stands on the page now, as the first thing that is not in it. And there is only one way out, number 5.

## 4. Lionel: "Who told you that the garden centers buy one in eight of each size?"

Nobody. Marguerite said one in eight, all sizes together. If they buy 14 of 100 magpies, all roomy and all from Slow River, the line for magpie falls. The page had said "even if every one of them". Now it says what we assumed, and that the drawer has to be opened if they buy more.

## 5. Marguerite: "I pack one bath in twenty wrong for a whole year. Will I know then?"

For crow and wren it is less than a coin. Some baths are too young when the year ends, and some boxes cannot be read. Of 58 crows that would go out compact, 48 can be counted, and the rule wants fifty.

We tried thirty years of each:

| The same line again, in so many of 30 years | One in twenty | **One in ten** |
|---|---|---|
| magpie | 21 | 29 |
| crow | 9 | 24 |
| robin | 26 | 28 |
| wren | 10 | 30 |

The wrong box never. So it is one in ten, and for magpies that costs about twenty dollars a week. That is the price of knowing.

## 6. Agnes: "You told me to pack some in the other box. Now you ask me what happened?"

We would have. If both workshops had followed the trial to the letter, the February invoice would have made seven questions out of it.

Now the rule knows it: `"oneIn": 10`, and the number of the parcel decides which ones. Whoever packs them as asked hears nothing. Whoever forgets is counted, and not asked.

## 7. "Nine months of every second heron. How do you know that it is nine?"

From two hurt baths. With one fewer it would be 43 months, and with one more it would be two. The page says that now, in the same sentence as the nine months.

## 8. Agnes: "848 magpies and 541 crows. How many of those are mine?"

333 and 262. The rest is Grumley's. And the same rule takes 383 roomy boxes away from her, for wrens and robins. That is 212 more in a year, and not the 1,389 that we had let Marguerite believe.

If one counts from December on, when she had already changed the magpies by herself, it is even about 54 fewer. We had written that the one who can afford it least pays for this rule. It was a good sentence. It is not in step 9 any more. The page has a line for each workshop now.

## 9. Lionel: "Starling is worth at most $2.76 a bath, whichever it is. At Slow River, too?"

No. There it can be up to $6.55. The average of two workshops had hidden one of them, which is the first thing that we had said about this company. And at some prices the page said "it hardly matters", and two lines further down that it matters for one workshop.

"It hardly matters" is only said now if it hardly matters for each of them. For starling it is not said any more.

## 10. Agnes: "You ask what I changed in September. How sure are you that it was September, and that it was me?"

Not at all. The reviewer asked this without having seen the truth. See above.
