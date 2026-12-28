# Design

## The data

| Table | One row is | What we make of it |
|---|---|---|
| conversations | one conversation | one row per id, with double rows removed, and its start on one clock |
| tool calls | one question the agent put to another system | per conversation: which systems it asked, how long the longest answer was, whether one failed |
| changes | one entry by a team | never read by the tool. A person puts it next to the curve |
| transcripts | about a hundred conversations | read by eye at the end, never counted: they were picked by hand |

Everything is worked out from single conversations. No table with weekly numbers is ever the starting point, because a weekly number has already thrown away the hour.

## Four small tools

1. **Split.** The change of a rate is cut into "other mix" and "worse with the same mix". If many new customers arrive who always needed a person more often, that is mix. If the same kind of customer suddenly needs one more often, that is not.
2. **Scan.** The same split for every column, and for pairs of columns. It returns the slices that lost the most points, with how many conversations they rest on.
3. **Onset.** For any slice, the moment that best divides "before" from "after", as a window and not as a minute.
4. **Together.** All suspects in one calculation, each measured while the others are held still, by one rule for all of them. Every result has a range. (The first version tested them one by one. The review showed why that is unfair.)

## Where it can break

| What goes wrong | What we do |
|---|---|
| The same conversation is in the file twice | Keep one, and count how many were dropped |
| Two clocks, one hour apart after 25 October | Turn local time into UTC with the calendar, and check each channel against its first tool call |
| Messenger times were wrong until 3 November | The same check shows it. Until then messenger is left out of anything about hours |
| A column is filled in by the agent itself | Topic and reason are shown. Where one is used as evidence, the answer says that it is weak |
| A small slice looks terrible by chance | Every rate has a range, and slices under 100 conversations are not listed |
| Many slices are tried, so one looks guilty | A slice is only a suspect if the drop also has an onset that fits a change |
| Two causes on the same day | Compare groups that had one change and not the other |
| The points add up to more than the drop | All suspects are weighed at once, and each has a range |
| The bad week is not over in the data | "Came back" is only used up to 12 November |

## Files

`load.ts` reads and cleans, `rates.ts` counts, `drop.ts` and `together.ts` hold the four tools, `diagnose.ts` is the diagnosis of this one week. The first three know nothing about recipe boxes.
