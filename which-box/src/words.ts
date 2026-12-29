// What customers write, and what it means. Read by a person once, sentence by sentence. The question is always the same: was the bath already hurt when the box was opened?

/** The sentence without its greeting, its capitals, its number, and the husband. */
export const plain = (text: string): string => text.toLowerCase().replace(/\s+/g, ' ').trim().replace(/^(hello|hi|hey|dear [^,]*), ?/, '').replace(/ ?my number is \S+$/, '').replace(/ ?that is what my \w+ says\.?$/, '').replace(/^"+|"+$/g, '').trim();
/** Nothing was written. Then the topic or the reason counts. */
export const empty = (text: string): boolean => ['', '-', '--', 'n/a', 'na', 'none'].includes(text.toLowerCase().trim());

/** A star stands for anything: a number of days, the size of the dent. */
const HURT = `a piece of the foot was broken off when i opened the box.
arived craked. not hapy.
arrived cracked, but they sent a new one in * days. five stars for that.
arrived in * pieces. i ordered one.
broken on arrival.
broken. i only opened the box now.
chipped when i unpacked it. the birds have not complained, so i do it for them.
dent in the bowl, and the wrong blue as well.
dented on one side, as if somebody had kicked it.
enamel chipped in * places.
enamel chipped in * places. i found the pieces in the box.
i can put a finger through the hole in the bowl.
it came * days late, and then the rim is bent too.
it came out of the box shaped like a potato chip.
it does not stand straight. something heavy must have sat on it.
pretty bath. pity about the dent it came with.
pretty, if you do not mind a dent. i do mind.
smashed. i could do a puzzle with it.
squashed on one side. the birds now have a deep end.
the bowl is not round any more.
the box looked perfect. the bath in it did not: big dent.
the box was crushed and so was the bath.
the foot has snapped off.
the foot is cracked right through.
the rim arrived bent. it looks surprised.
the stem got bent on the way, so it leans.
there is a crack across the bowl. the water is now in my shoes.
there is a dent in the bowl the size of *.
took it out of the garage today. the rim is bent.`;
const FINE = `a squirrel knocked it over and chipped the rim.
box dented, bath perfect. just so you know.
can i get a second bowl in *?
changed my mind.
does the enamel chip if i use a brush?
good bath. dull box.
i bought two by mistake.
i left the water in overnight and the frost cracked it.
i ordered *. this is *. the birds do not care, i do.
i was afraid it would arrive broken. it did not.
it came * days late.
it looked smaller in the picture.
lovely. a robin moved in within the hour.
my back is broken from carrying it up the hill. nice bath.
my son stood in it and now it has a crack. what is a new bowl?
nice, but the delivery took forever.
no birds so far. do you also sell birds?
no cracks, no chips, just birds.
not a dent, not a scratch. well packed.
solid, heavy, *.
still waiting. the birds have found another place.
the birds walk around it and look at me.
the box is bigger than my car.
the box was a bit crushed, but the bath is fine.
the cat likes it too. that was not the plan.
the driver came at the crack of dawn and woke the dog.
the lawn mower bent the foot. my fault. do you sell feet?
the screws are missing.
the wrens fight over it.
there was no foot in the box.
this is not the * from the picture.
too big for the balcony.
too small for a goose. i have a goose.
what do i do so that it does not crack in winter?
what do i do with all this paper? it took an hour to unpack.
wrong color.
you broke your promise: it was to be here on friday.
your people bent over backwards to help me. thank you.`;
const LIST = [[HURT, true], [FINE, false]].flatMap(([text, hurt]) => (text as string).split('\n').map(s => [new RegExp(`^${s.replace(/[.?+()]/g, '\\$&').replace(/\*/g, '.{1,40}?')}$`), hurt as boolean] as const));

/** For a sentence that nobody has read yet: what is said about the bath, unless it is somebody's own fault, a question, or a "not". */
const DAMAGE = /\b(damaged?|in (two|three|four|half|halves|pieces|\d+) (halves|pieces|parts)|dent(s|ed)?|crack(s|ed)?|chip(s|ped)?|bent|broke(n)?|smash(ed)?|squash(ed)?|shatter(ed)?|snapped|hole)\b/, LATER = /\b(not? (a )?(single )?(dent|crack|chip|scratch|broken)|squirrel|frost|mower|my (son|daughter|dog|cat|fault|back)|knocked|promise)\b/;
export interface Verdict { hurt: boolean; /** The sentence is on the list. */ read: boolean }
export function verdict(text: string): Verdict {
  const s = plain(text), known = LIST.find(([r]) => r.test(s)); if (known) return { hurt: known[1], read: true };
  // "Broken on arrival. What now?" is a report with a question behind it. "Does it crack?" is only a question.
  const told = s.split(/(?<=[.!?]) /).filter(x => !x.endsWith('?')).join(' '); return { hurt: DAMAGE.test(told) && !LATER.test(s) && !/\b(box|parcel|package|carton)\b.*\b(bath|bowl) (is |was )?(fine|perfect|ok|whole)/.test(s), read: false };
}
