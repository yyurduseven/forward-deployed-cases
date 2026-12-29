// The words: the page that Marguerite signs, the questions after an invoice, the card for Monday. Everything here comes from the numbers and the settings that are handed in,
// so with another price for a hurt bath every sentence is made again. The terminal and the browser use the same sentences.
import type { Settings } from '../world/types.ts';
import { worthAt } from './compare.ts';
import type { Three } from './compare.ts';

export type Pack = 'compact' | 'roomy';
type Two = Record<Pack, number>;
/** What the page knows about one size. `apart`: so many hurt baths fewer for each bath that goes roomy, whatever a hurt bath costs. */
export interface SizeLine {
  size: string; counts: Two; /** Hurt ones among them. */ hurt: Two; /** And those of the last half year. */ recent: Two; /** Null: the two boxes cannot be compared, and `why` says why. */ found: { per100: Two; apart: Three; freight: number } | null; why: string;
  /** `year`: what this workshop has packed in twelve months. */ workshops: { name: string; counts: Two; apart: Three; freight: number; year: Two }[];
  /** The garden centers never write. If one bath in eight went to them, all of them in this box, from both workshops or from one: the worst `apart` that this gives. */ silent: Record<Pack, Three> | null;
  /** A workshop that began to pack in another way, and on which day. */ habits: { name: string; since: string; before: Two; after: Two }[];
  /** Baths a month. */ perMonth: number; /** Arrived so late that nobody could have written yet. */ young: number;
}
export interface Shown extends Three { pack: Pack | 'undecided' }
export const packOf = (w: Three): Shown['pack'] => (w.low > 0 ? 'roomy' : w.high < 0 ? 'compact' : 'undecided');
/** What the size is worth if a hurt bath costs so much. */
export function shown(l: SizeLine, cost: number, s: Settings): Shown | null { if (!l.found) return null; const w = worthAt(cost, l.found); return { ...w, pack: Math.min(l.counts.compact, l.counts.roomy) < s.fewestParcels ? 'undecided' : packOf(w) }; }

// ---- small words

export const dollars = (x: number): string => `$${Math.abs(x).toFixed(Math.abs(x) < 10 ? 2 : 0)}`, whole = (x: number): string => `$${Math.round(Math.abs(x)).toLocaleString('en-US')}`;
export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`, big = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
export const day = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const long = (m: number): string => (m < 18 ? count(Math.max(1, Math.round(m)), 'month') : `${Math.round(m / 12).toLocaleString('en-US')} years`);
export const other = (p: Pack): Pack => (p === 'roomy' ? 'compact' : 'roomy'), side = (x: number): string => (Math.abs(x) < 0.005 ? 'the two boxes the same' : `the ${x > 0 ? 'roomy' : 'compact'} box better by ${dollars(x)} a bath`), end = (x: number): string => `${x > 0 ? 'roomy' : 'compact'} by ${dollars(x)}`;
/** 4.5 and 4.4 are nearly the same. 5 and 4 are not, and that is how they would look. */
const of100 = (c: number, r: number): [string, string] => (Math.min(c, r) < 10 || Math.abs(c - r) < 2 ? [c.toFixed(1), r.toFixed(1)] : [String(Math.round(c)), String(Math.round(r))]);

/** The point below which so much of the bell curve lies. */
function bell(p: number): number { let lo = -8, hi = 8; const under = (z: number): number => { const t = 1 / (1 + 0.2316419 * Math.abs(z)), tail = (Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI)) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return z > 0 ? 1 - tail : tail; }; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (under(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; }
/** Two dollars a bath are worth finding out. Less than that is not. */
const GAP = 2;
/** So many months of "every second bath in the other box" until the difference shows in four of five cases, if it is about as large as it looks. */
export function months(l: SizeLine, cost: number, s: Settings): number | null {
  const v = shown(l, cost, s); if (!v || !l.found || l.perMonth === 0) return null; const c = l.found.per100.compact / 100, r = l.found.per100.roomy / 100; return (2 * ((bell(0.5 + s.sureness / 2) + bell(0.8)) ** 2 * (c * (1 - c) + r * (1 - r)) * cost ** 2)) / Math.max(GAP, Math.abs(v.value)) ** 2 / l.perMonth;
}

// ---- one line of the page

/** At which price of a hurt bath the end of the range that decides goes through zero, or null if at none. */
const root = (apart: number, freight: number): number | null => (apart !== 0 && freight / apart > 0 ? freight / apart : null);
/** Between which prices of a hurt bath this line stays as it is. Mostly dearer baths speak for the roomy box. If the roomy box were the cheaper one to send, it could be the other way round. */
export function holds(l: SizeLine, cost: number, s: Settings): { above: number | null; below: number | null } | null {
  const v = shown(l, cost, s); if (!v || !l.found || v.pack === 'undecided') return null; const x = v.pack === 'roomy' ? l.found.apart.low : l.found.apart.high, at = root(x, l.found.freight); return x > 0 === (v.pack === 'roomy') ? { above: at, below: null } : { above: null, below: at };
}
/** Does the line stand if one bath in eight went to somebody who never writes, and all of these had got the box that it names? */
export function stands(l: SizeLine, cost: number, s: Settings): boolean | null { const v = shown(l, cost, s); return !v || v.pack === 'undecided' || !l.silent ? null : packOf(worthAt(cost, { apart: l.silent[v.pack], freight: l.found!.freight })) === v.pack; }
/** Baths that would change their box in a year if this line is signed, and from which workshop. */
export const moves = (l: SizeLine, pack: Pack): { all: number; by: { name: string; n: number }[] } => { const by = l.workshops.map(w => ({ name: w.name, n: w.year[other(pack)] })); return { all: by.reduce((n, w) => n + w.n, 0), by }; };

export function because(l: SizeLine, cost: number, s: Settings): string[] {
  const v = shown(l, cost, s), out: string[] = [], rare: Pack = l.counts.compact < l.counts.roomy ? 'compact' : 'roomy', few = l.counts[rare] < s.fewestParcels, says = (t: string): void => { out.push(t); };
  if (!v || !l.found) { says(`Nobody can say anything about this size: ${l.why}.`); if (l.habits.length === 0) return out; }
  else if (few) says(`Nobody can know this yet: only ${l.counts.compact} compact and ${l.counts.roomy} roomy have had their ${s.windowDays} days, and ${s.fewestParcels} of each are wanted.`);
  else { const [c, r] = of100(l.found.per100.compact, l.found.per100.roomy); says(`Of 100 such baths ${c} would arrive hurt in the compact box and ${r} in the roomy one, and the roomy one costs ${dollars(l.found.freight)} ${l.found.freight < 0 ? 'less' : 'more'} to send. ${v.pack === 'undecided' ? 'That would make' : 'That makes'} ${side(v.value)}. In ${Number((100 * s.sureness).toFixed(1))} of 100 such cases the truth is somewhere from ${end(v.low)} to ${end(v.high)}.`); }
  for (const h of l.habits) { const now: Pack = h.after.roomy > h.after.compact ? 'roomy' : 'compact', per = (t: Two): number => Math.round((100 * t[now]) / (t.compact + t.roomy)); says(`${h.name} has packed in another way since ${day(h.since)}: ${per(h.after)} of 100 go out ${now}. Before that it was ${per(h.before)}.`); }
  const each = l.workshops.filter(w => Math.min(w.counts.compact, w.counts.roomy) >= s.fewestParcels).map(w => ({ name: w.name, w: worthAt(cost, w) })).map(w => ({ ...w, pack: packOf(w.w) })), known = each.filter(w => w.pack !== 'undecided');
  if (!v || v.pack === 'undecided') {
    if (l.habits.length) says('As long as this line is open, it stays like that, and nobody has decided it.'); if (!v || !l.found) return out;
    const most = Math.max(...[v, ...each.map(w => w.w)].flatMap(w => [Math.abs(w.low), Math.abs(w.high)])), m = months(l, cost, s);
    if (most < 4 && known.length === 0) says(`It hardly matters: probably not more than ${dollars(most)} a bath, whichever it is, for either workshop. Choose by something else.`);
    else if (m !== null) says(`If the difference is as large as it looks (${end(v.value)}), every second bath in the other box would show it after ${long(m)}.${few ? ` But that rests on ${count(l.hurt[rare], 'hurt bath')} in the ${rare} box, so it can also take much longer.` : ''}`);
    if (!few && l.found.freight > 0) { const c = root(l.found.apart.high, l.found.freight), r = root(l.found.apart.low, l.found.freight), p = [c === null ? '' : `compact if a hurt bath cost less than about $${Math.floor(c)}`, r === null || r > 500 ? '' : `roomy if it cost more than about $${Math.ceil(r)}`].filter(Boolean); if (p.length) says(`It would be ${p.join(', and ')}.`); }
    if (known.length === 1) says(`For ${known[0]!.name} alone it would be ${end(known[0]!.w.value)} a bath. For the other workshop nobody can know.`);
  }
  if (new Set(known.map(w => w.pack)).size > 1) says(`The two workshops do not agree. ${known.map(w => `For ${w.name} alone it is ${end(w.w.value)}`).join('. ')}.`);
  if (v && l.found && v.pack !== 'undecided') {
    const ok = stands(l, cost, s), h = holds(l, cost, s)!, p = moves(l, v.pack), hurt = Math.round(Math.abs(p.all * l.found.apart.value)), from = p.by.filter(w => w.n > 0).map(w => `${w.n.toLocaleString('en-US')} from ${w.name}`).join(', ');
    if (ok !== null) says(`The garden centers never write. ${ok ? 'Even if' : 'If'} one in eight of these baths went to them, all ${v.pack} and all from one workshop, the line would ${ok ? '' : 'not '}stand. ${ok ? 'If they buy more of this size than that, open the drawer with the slips.' : 'Open the drawer with the slips before you sign it.'}`);
    says(h.above !== null ? `The line holds as long as a hurt bath costs more than about $${Math.ceil(h.above)}. Below that nobody can know.` : h.below !== null && h.below < 500 ? `The line holds as long as a hurt bath costs less than about $${Math.floor(h.below)}. Above that nobody can know.` : 'The line holds whatever a hurt bath costs, up to $500.');
    if (l.recent[other(v.pack)] < s.fewestParcels) says(`Only ${count(l.recent[other(v.pack)], `${other(v.pack)} one`)} of the last half year ${l.recent[other(v.pack)] === 1 ? 'is' : 'are'} in this. If one of the two boxes has become better or worse since then, this line cannot notice it.`);
    if (p.all > 0) says(`In a year ${count(p.all, 'bath')} would change to ${v.pack} (${from}). That ${v.pack === 'roomy' === l.found.freight > 0 ? 'costs' : 'saves'} about ${whole(p.all * l.found.freight)} in freight, and about ${count(hurt, 'bath')} ${v.pack === 'roomy' === l.found.apart.value > 0 ? 'fewer' : 'more'} would arrive hurt.${v.pack === 'compact' && l.found.apart.value > 0 && hurt >= 5 ? ' Those will be the photos on Monday.' : ''}`);
  }
  if (l.young > 0) says(`${count(l.young, 'bath')} arrived in the last ${s.windowDays} days and ${l.young === 1 ? 'is' : 'are'} not in this. Nobody has had the time to write about ${l.young === 1 ? 'it' : 'them'}.`);
  return out;
}
/** What the signed lines together mean for each workshop: so many roomy boxes more, and so many fewer. */
export function shops(lines: readonly SizeLine[], cost: number, s: Settings): string[] {
  const sum = new Map<string, Two>(); for (const l of lines) { const p = shown(l, cost, s)?.pack; if (!p || p === 'undecided') continue; for (const w of moves(l, p).by) { const t = sum.get(w.name) ?? sum.set(w.name, { compact: 0, roomy: 0 }).get(w.name)!; t[p] += w.n; } }
  return [...sum].sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, t]) => `${name} would pack ${t.roomy.toLocaleString('en-US')} more baths a year in the roomy box, and ${t.compact.toLocaleString('en-US')} fewer. That is ${Math.abs(t.roomy - t.compact).toLocaleString('en-US')} ${t.roomy >= t.compact ? 'more' : 'fewer'} in all.`);
}

// ---- after an invoice

/** `hurtDollars`: what the box has cost in hurt baths, if they break in this workshop as they do. `freight`: what it cost or saved. */
export interface Question { supplier: string | null; size: string; rule: Pack; parcels: string[]; /** So many had the box of the rule on the slip, so somebody meant to do it right. */ slipSaysRule: number; dollars: number; hurtDollars: number | null }
export const ask = (q: Question): [string, string] => { const n = q.parcels.length; return [`${count(n, 'bath')} went out ${other(q.rule)}. ${q.slipSaysRule / n > 0.4 ? `On ${count(q.slipSaysRule, 'slip')} it says ${q.rule}. Did you run out of boxes?` : 'What happened?'}`, `Freight ${q.dollars < 0 ? `saved ${whole(q.dollars)}` : `cost ${whole(q.dollars)} more`}${q.hurtDollars !== null && Math.abs(q.hurtDollars) >= 5 ? `, and the hurt baths ${q.hurtDollars > 0 ? `will cost about ${whole(q.hurtDollars)} more` : `about ${whole(q.hurtDollars)} less`}` : ''}.`]; };
const WHY: Record<string, [string, string]> = { 'before-rule': ['went out before the rule began', 'went out before the rule began'], 'no-rule': ['is of a size without a rule', 'are of a size without a rule'], 'two-boxes': ['shows two different boxes for one bath', 'show two different boxes for one bath'], 'no-box': ['has no measures that can be read', 'have no measures that can be read'], 'other-box': ['does not say which of our boxes it is', 'do not say which of our boxes it is'], 'unknown-size': ['is of a size that we do not have', 'are of a size that we do not have'], 'unknown-parcel': ['has a number that we do not know', 'have a number that we do not know'] };
export interface Rest { notJudged: Record<string, number>; /** Another invoice shows the other box, or two of them disagree. */ doubtful: number; /** The parcel list does not say who packed it. */ nobody: number; /** They should have gone out in the other box on purpose, and somebody has packed them like the rest. */ trial: number }
/** What nobody is asked about, and why. */
export const rest = (r: Rest): string => { const l = [...Object.entries(r.notJudged).map(([k, n]) => `${n} ${n === 1 ? 'line' : 'lines'} ${WHY[k]![n === 1 ? 0 : 1]}`), ...(r.doubtful ? [`for ${count(r.doubtful, 'bath')} another invoice shows another box`] : []), ...(r.nobody ? [`for ${count(r.nobody, 'bath')} the list does not say who packed ${r.nobody === 1 ? 'it' : 'them'}`] : []), ...(r.trial ? [`${count(r.trial, 'bath')} should have gone out in the other box on purpose, and did not`] : [])]; return l.length ? `Nobody is asked about the rest: ${l.join(', ')}.` : 'There is no rest.'; };

// ---- the card for Monday

export interface Card { from: string; to: string; complete: boolean; parcels: number; hurt: number; hurtDollars: number; /** Baths that went out in the other box than the rule says. */ otherBox: number; freight: number; otherHurtDollars: number; /** So many of 100 reports are there at the end of a week. */ usual: number }
export function card(c: Card): string[] {
  const out = [`${day(c.from)} to ${day(c.to)}, ${c.to.slice(0, 4)}.`, `${c.hurt} hurt of ${count(c.parcels, 'bath')}. That is ${whole(c.hurtDollars)}.`];
  if (!c.complete) return [out[0]!, `${c.hurt} hurt of ${count(c.parcels, 'bath')}, and this says nothing yet. At the end of a week only about ${Math.round(c.usual)} of 100 reports are there. That is why this card does not hang next to the coffee machine.`];
  if (c.otherBox) out.push(`${count(c.otherBox, 'bath')} went out in the other box than the rule says. Freight ${c.freight < 0 ? 'saved' : 'cost'} ${whole(c.freight)}${c.freight < 0 ? '' : ' more'}, and ${c.otherHurtDollars >= 0 ? `the hurt baths of it cost about ${whole(c.otherHurtDollars)}` : `about ${whole(c.otherHurtDollars)} of hurt baths did not happen`}.`);
  return [...out, 'Everybody has had the time to write.'];
}
