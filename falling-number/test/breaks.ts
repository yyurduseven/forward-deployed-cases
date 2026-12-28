// One deliberate fault per line: what it is, in which file, the text to replace, and with what.
//   npm run mutants
const BREAKS: [what: string, file: string, from: string, to: string][] = [
  ['the range of a share is half as wide', 'rates', 'const z = 1.96', 'const z = 0.98'],
  ['the gap between two shares has the wrong sign', 'rates', '(rate(b) - rate(a)) / se', '(rate(a) - rate(b)) / se'],
  ['mix is counted with the wrong sign', 'drop', 'mix: (wa - wb)', 'mix: (wb - wa)'],
  ['worse is weighted with the old share only', 'drop', 'worse: (wa + wb) / 2 * (ra - rb)', 'worse: wb * (ra - rb)'],
  ['a new group counts as worse', 'drop', 'const rb = cb.n ? rate(cb) : rate(ca)', 'const rb = rate(cb)'],
  ['small slices are listed', 'drop', 'if (part.before.n < least || part.after.n < least) continue;', ''],
  ['the scan returns the best slices first', 'drop', 'sort((x, y) => x.extra - y.extra)', 'sort((x, y) => y.extra - x.extra)'],
  ['the step is looked for in the order of the file', 'drop', '[...rows].sort((a, b) => a.at - b.at)', '[...rows].reverse()'],
  ['the weakest step wins', 'drop', 'strength > best.strength', 'strength < best.strength'],
  ['the step may sit at the very edge', 'drop', 'if (i >= least && i <= s.length - least && r.at', 'if (i >= 1 && r.at'],
  ['double rows are kept', 'load', 'if (seen.has(id)) { doubles++; continue; }', 'if (seen.has(id)) doubles++;'],
  ['winter time is forgotten', 'load', 'return asIf - ahead(first);', 'return asIf - 2 * 3600_000;'],
  ['quotes inside quotes end the cell', 'load', "if (text[i + 1] === '\"') { cell += '\"'; i++; } else quoted = false;", 'quoted = false;'],
  ['the longest answer is the first one', 'load', 'Math.max(0, ...t.calls.filter(c => c.tool === tool).map(c => c.chars))', 't.calls.find(c => c.tool === tool)?.chars ?? 0'],
  ['almost cut counts as cut', 'diagnose', 'longest(t, \'order_lookup\') >= LIMIT', 'longest(t, \'order_lookup\') >= LIMIT - 200'],
  ['the Sunday counts as a normal day', 'diagnose', "LAST_GOOD_DAY = '2026-11-07'", "LAST_GOOD_DAY = '2026-11-08'"],
  ['unfinished days count for "came back"', 'diagnose', "t.weekday <= 3 && t.back !== ''", "t.back !== ''"],
  ['a failed call counts as a lookup', 'diagnose', " && c.status === 'ok').map", ').map'],
  ['the other suspects are not held still', 'together', 'if (r !== c)', 'if (r > c)'],
  ['points lost come out negative', 'together', 'const points = -beta', 'const points = beta'],
  ['the range is half as wide', 'together', '1.96 * Math.sqrt', '0.98 * Math.sqrt'],
  ['the points use the share after only', 'together', 'const points = -beta[1 + i]! * (a - b) * 100', 'const points = -beta[1 + i]! * a * 100'],
  ['the kind of row is not taken into account', 'together', '...kinds.flatMap((of, kind) =>', '...kinds.slice(9).flatMap((of, kind) =>'],
  ['the window begins at the step itself', 'drop', 'after: s[i - 1]!.at', 'after: r.at'],
];
export default BREAKS;
