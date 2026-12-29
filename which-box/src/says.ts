// The words: the page that Marguerite signs, the questions after an invoice, the card for Monday. Everything here comes from the numbers and the settings that are handed in,
// so with another price for a hurt bath every sentence is made again. The terminal and the browser use the same sentences.
import type { Settings } from '../world/types.ts';
import { worthAt } from './compare.ts';
import type { Three } from './compare.ts';

export type Pack = 'compact' | 'roomy';
type Two = Record<Pack, number>;
/** What the page knows about one size. `apart`: so many hurt baths fewer for each bath that goes roomy, whatever a hurt bath costs. */
export interface SizeLine {
  size: string; counts: Two; /** Null: the two boxes cannot be compared, and `why` says why. */ found: { per100: Two; apart: Three; freight: number } | null; why: string;
  workshops: { name: string; counts: Two; apart: Three; freight: number }[];
  /** The garden centers, one bath in eight, never write. If all of them had got this box, from both workshops or from one: the worst `apart` that this gives. */ silent: Record<Pack, Three> | null;
  /** A workshop that began to pack in another way, and on which day. */ habits: { name: string; since: string; before: Two; after: Two }[];
  /** Baths a month, and compact ones among them in the last twelve. */ perMonth: number; year: Two;
  /** Arrived so late that nobody could have written yet. */ young: number;
}
export interface Shown extends Three { pack: Pack | 'undecided' }
export const packOf = (w: Three): Shown['pack'] => (w.low > 0 ? 'roomy' : w.high < 0 ? 'compact' : 'undecided');
/** What the size is worth if a hurt bath costs so much. */
export function shown(l: SizeLine, cost: number, s: Settings): Shown | null { if (!l.found) return null; const w = worthAt(cost, l.found); return { ...w, pack: Math.min(l.counts.compact, l.counts.roomy) < s.fewestParcels ? 'undecided' : packOf(w) }; }

// ---- small words

export const dollars = (x: number): string => `$${Math.abs(x).toFixed(Math.abs(x) < 10 ? 2 : 0)}`, whole = (x: number): string => `$${Math.round(Math.abs(x)).toLocaleString('en-US')}`;
export const count = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`, big = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
export const day = (iso: string): string => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' });
const long = (m: number): string => (m < 18 ? count(Math.max(1, Math.round(m)), 'month') : `${Math.round(m / 12).toLocaleString('en-US')} years`), other = (p: Pack): Pack => (p === 'roomy' ? 'compact' : 'roomy');
export const side = (x: number): string => (Math.abs(x) < 0.005 ? 'the two boxes the same' : `the ${x > 0 ? 'roomy' : 'compact'} box better by ${dollars(x)} a bath`), end = (x: number): string => `${x > 0 ? 'roomy' : 'compact'} by ${dollars(x)}`;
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

/** Between which prices of a hurt bath this line stays as it is. Dearer baths speak for the roomy box, always. */
export function holds(l: SizeLine): { compactBelow: number; roomyAbove: number } | null { if (!l.found) return null; const { apart, freight } = l.found, turn = (x: number): number => (x > 0 ? Math.max(0, freight / x) : Infinity); return { compactBelow: turn(apart.high), roomyAbove: turn(apart.low) }; }
/** Does the line stand if all who never write had got the box that it names? */
export function stands(l: SizeLine, cost: number, s: Settings): boolean | null { const v = shown(l, cost, s); return !v || v.pack === 'undecided' || !l.silent ? null : packOf(worthAt(cost, { apart: l.silent[v.pack], freight: l.found!.freight })) === v.pack; }

export function because(l: SizeLine, cost: number, s: Settings): string[] {
  const v = shown(l, cost, s), out: string[] = [], few = Math.min(l.counts.compact, l.counts.roomy) < s.fewestParcels, turn = holds(l), ROOF = 500;
  if (!v || !l.found) out.push(`Nobody can say anything about this size: ${l.why}.`);
  else if (few) out.push(`Nobody can know this yet: only ${l.counts.compact} compact and ${l.counts.roomy} roomy have had their ${s.windowDays} days, and ${s.fewestParcels} of each are wanted.`);
  else {
    const [c, r] = of100(l.found.per100.compact, l.found.per100.roomy), sure = `In ${Math.round(100 * s.sureness)} of 100 such cases the truth is somewhere from ${end(v.low)} to ${end(v.high)}.`;
    out.push(`Of 100 such baths ${c} would arrive hurt in the compact box and ${r} in the roomy one, and the roomy one costs ${dollars(l.found.freight)} ${l.found.freight < 0 ? 'less' : 'more'} to send. ${v.pack === 'undecided' ? 'That would make' : 'That makes'} ${side(v.value)}. ${sure}`);
  }
  for (const h of l.habits) { const now: Pack = h.after.roomy > h.after.compact ? 'roomy' : 'compact', per = (t: Two): number => Math.round((100 * t[now]) / (t.compact + t.roomy)); out.push(`${h.name} has packed in another way since ${day(h.since)}: ${per(h.after)} of 100 go out ${now}. Before that it was ${per(h.before)}.`); }
  if (v && v.pack === 'undecided') {
    if (l.habits.length) out.push('As long as this line is open, it stays like that, and nobody has decided it.');
    const most = Math.max(Math.abs(v.low), Math.abs(v.high)), m = months(l, cost, s); if (most < 4) out.push(`It hardly matters: at most about ${dollars(most)} a bath, whichever it is. Choose by something else.`); else if (m !== null) out.push(`If the difference is about as large as it looks, every second bath in the other box would show it after ${long(m)}.`);
  }
  const each = v ? l.workshops.filter(w => Math.min(w.counts.compact, w.counts.roomy) >= s.fewestParcels).map(w => ({ name: w.name, w: worthAt(cost, w) })).map(w => ({ ...w, pack: packOf(w.w) })) : [], known = each.filter(w => w.pack !== 'undecided');
  if (known.length > 1 && new Set(known.map(w => w.pack)).size > 1) out.push(`The two workshops do not agree. ${known.map(w => `For ${w.name} alone it is ${end(w.w.value)}`).join('. ')}.`); else if (v?.pack === 'undecided' && known.length === 1) for (const w of known) out.push(`For ${w.name} alone it would be ${end(w.w.value)} a bath. For the other workshop nobody can know.`);
  const ok = stands(l, cost, s); if (ok !== null) out.push(ok ? 'The garden centers never write. Even if every one of them had got this box, and all of them from one workshop, the line would stand.' : 'The garden centers never write. If all of them had got this box, this line would not stand. Open the drawer with the slips before you sign it.');
  if (v && turn && !few) {
    if (v.pack === 'roomy') out.push(`The line holds as long as a hurt bath costs more than about $${Math.ceil(turn.roomyAbove)}. Below that nobody can know.`);
    else if (v.pack === 'compact') out.push(turn.compactBelow < ROOF ? `The line holds as long as a hurt bath costs less than about $${Math.floor(turn.compactBelow)}. Above that nobody can know.` : 'The line holds whatever a hurt bath costs, up to $500.');
    else { const p = [turn.compactBelow > 0 ? `compact if a hurt bath cost less than about $${Math.floor(turn.compactBelow)}` : '', turn.roomyAbove < ROOF ? `roomy if it cost more than about $${Math.ceil(turn.roomyAbove)}` : ''].filter(Boolean); if (p.length) out.push(`It would be ${p.join(', and ')}.`); }
  }
  if (v?.pack === 'roomy' && l.year.compact > 0) out.push(`In a year ${count(l.year.compact, 'more bath')} would go out roomy. At Slow River each one costs $1.10 in cardboard and ten minutes more, and that is in no number here.`);
  if (l.young > 0) out.push(`${count(l.young, 'bath')} arrived in the last ${s.windowDays} days and ${l.young === 1 ? 'is' : 'are'} not in this. Nobody has had the time to write about ${l.young === 1 ? 'it' : 'them'}.`);
  return out;
}

/** One box of one workshop hurts more baths than before, or fewer, from a month on, and at the other workshop it does not. */
export interface Change { name: string; size: string; pack: Pack; since: string; before: number; after: number }
export const change = (c: Change): string => { const [b, a] = of100(c.before, c.after); return `${c.name}, ${c.size}, ${c.pack} box: until the end of ${new Date(Date.parse(`${c.since}T12:00:00Z`) - 86_400_000).toLocaleDateString('en-US', { month: 'long', timeZone: 'UTC' })} ${b} of 100 arrived hurt, and since then ${a}. At the other workshop nothing like that happened. What has changed there?`; };

// ---- after an invoice

/** `hurtDollars`: what the box has cost in hurt baths, if they break in this workshop as they do. `freight`: what it cost or saved. */
export interface Question { supplier: string | null; size: string; rule: Pack; parcels: string[]; /** So many had the box of the rule on the slip, so somebody meant to do it right. */ slipSaysRule: number; dollars: number; hurtDollars: number | null }
export const ask = (q: Question): [string, string] => { const n = q.parcels.length; return [`${count(n, 'bath')} went out ${other(q.rule)}. ${q.slipSaysRule / n > 0.4 ? `On ${count(q.slipSaysRule, 'slip')} it says ${q.rule}. Did you run out of boxes?` : 'What happened?'}`, `Freight ${q.dollars < 0 ? `saved ${whole(q.dollars)}` : `cost ${whole(q.dollars)} more`}${q.hurtDollars !== null && Math.abs(q.hurtDollars) >= 5 ? `, and the hurt baths ${q.hurtDollars > 0 ? `will cost about ${whole(q.hurtDollars)} more` : `about ${whole(q.hurtDollars)} less`}` : ''}.`]; };
const WHY: Record<string, [string, string]> = { 'before-rule': ['went out before the rule began', 'went out before the rule began'], 'no-rule': ['is of a size without a rule', 'are of a size without a rule'], 'two-boxes': ['shows two different boxes for one bath', 'show two different boxes for one bath'], 'no-box': ['has no measures that can be read', 'have no measures that can be read'], 'other-box': ['does not say which of our boxes it is', 'do not say which of our boxes it is'], 'unknown-size': ['is of a size that we do not have', 'are of a size that we do not have'], 'unknown-parcel': ['has a number that we do not know', 'have a number that we do not know'] };
export interface Rest { notJudged: Record<string, number>; /** Another invoice shows the other box, or two of them disagree. */ doubtful: number; /** The parcel list does not say who packed it. */ nobody: number }
/** What nobody is asked about, and why. */
export const rest = (r: Rest): string => { const l = [...Object.entries(r.notJudged).map(([k, n]) => `${n} ${n === 1 ? 'line' : 'lines'} ${WHY[k]![n === 1 ? 0 : 1]}`), ...(r.doubtful ? [`for ${count(r.doubtful, 'bath')} another invoice shows another box`] : []), ...(r.nobody ? [`for ${count(r.nobody, 'bath')} the list does not say who packed ${r.nobody === 1 ? 'it' : 'them'}`] : [])]; return l.length ? `Nobody is asked about the rest: ${l.join(', ')}.` : 'There is no rest.'; };

// ---- the card for Monday

export interface Card { from: string; to: string; complete: boolean; parcels: number; hurt: number; hurtDollars: number; /** Baths that went out in the other box than the rule says. */ otherBox: number; freight: number; otherHurtDollars: number; /** So many of 100 reports are there at the end of a week. */ usual: number }
export function card(c: Card): string[] {
  const out = [`${day(c.from)} to ${day(c.to)}, ${c.to.slice(0, 4)}.`, `${c.hurt} hurt of ${count(c.parcels, 'bath')}. That is ${whole(c.hurtDollars)}.`];
  if (!c.complete) return [out[0]!, `${c.hurt} hurt of ${count(c.parcels, 'bath')}, and this says nothing yet. At the end of a week only about ${Math.round(c.usual)} of 100 reports are there. That is why this card does not hang next to the coffee machine.`];
  if (c.otherBox) out.push(`${count(c.otherBox, 'bath')} went out in the other box than the rule says. Freight ${c.freight < 0 ? 'saved' : 'cost'} ${whole(c.freight)}${c.freight < 0 ? '' : ' more'}, and ${c.otherHurtDollars >= 0 ? `the hurt baths of it cost about ${whole(c.otherHurtDollars)}` : `about ${whole(c.otherHurtDollars)} of hurt baths did not happen`}.`);
  return [...out, 'Everybody has had the time to write.'];
}
