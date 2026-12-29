# Build

## The first five answers

| | Count everything | Our answer | One bath |
|---|---|---|---|
| wren | compact | compact | $5.60, somewhere from $3.70 to $7.46 |
| robin | **roomy** | **compact** | $4.62, from $1.92 to $7.08 |
| starling | compact | nobody can know, and it hardly matters | |
| magpie | roomy | roomy | $7.17, from $4.59 to $9.61 |
| crow | **compact** | **roomy** | $6.70, from $4.14 to $9.39 |
| heron | compact | nobody can know yet | |
| goose | compact | nobody can know yet | |

(These are the numbers of this step. In step 8 the comparison learned something about winters, and they moved by at most 28 cents.)

The challenger had built its own version of the comparison for its attack. For the four sizes that can be decided it says the same, and the ends of its ranges are never more than 35 cents away from ours. The two were written differently: it draws the parcels again five hundred times, we do not draw at all.

**Robin** is the size for which the whole thing is worth it. Compact robins arrive hurt three to four times as often as roomy ones, and everybody could see that. But one workshop packs almost all its robins compact, and it is the workshop that hurts more baths of every size in every box. Robin for robin, the roomy box saves three hurt baths in a hundred, and costs $6.91 more to send.

## Two mistakes in the first half hour

**Zero of twelve.** In the small example all twelve roomy baths arrive whole. The best explanation of "none of twelve" is "never", which is infinitely far away, and our search ran after it and fell over. It now makes a smaller step whenever a step makes things worse. The answer in the middle is what the parcels say. The range begins at "we know nothing", and does not believe in "never".

**One line for a label.** Dropwell writes "see label" where the measures should be. If another line of the same bath could be read, we had left out the unreadable one from the list. The example wants it on the list. It is right: whoever pays the invoice wants to know about it.

## Is it ninety percent?

It says "somewhere from $3.70 to $7.46", and that is meant to hold in nine of ten cases. That can be counted, if one knows the truth. So we made eleven worlds in which we do, played each a hundred times, and looked how often the truth was inside.

| World | Inside |
|---|---|
| both boxes everywhere | 94 |
| one workshop packs compact, the other roomy | 89 |
| the box does nothing | 89 |
| the box helps one workshop and not the other | 94 |
| the box helps with one carrier and not with the other | 95 |
| one workshop switches to roomy when it gets cold | **86** |
| both switch in December, and before that hardly any | 95 |
| fifty of one, and seven hundred of the other | 94 |
| geese | 93 |
| hardly anything breaks | 90 |
| almost everything breaks | 89 |

In the first version "both switch in December" was the bad one: the range was in the right place only because it was wide, and one decision in ten was wrong. The winter and the box had been mixed up, because we had told the program that months hardly differ. We allow them to differ twice as much now, and in this count it was four in a hundred. The reviewer counted again and got between six and nine. In step 8 we found out why this world is hard. The 86 stays. There the roomy box is a little better than we say.

## What is built

| File | |
|---|---|
| `csv.ts`, `parcels.ts` | the exports, as they are, and one line for each parcel |
| `words.ts` | what customers write, and what it means |
| `compare.ts` | the same baths in both boxes |
| `rule.ts` | decide, check, scorecard |
| `pages.ts`, `page.ts` | the page to sign, the questions, the card |

We had written "nothing was cut" here. The reviewer went through what we had promised and found six things that were not there. They are in step 8.
