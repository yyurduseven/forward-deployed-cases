// The rule: how it is found, how one invoice is held against it, and the card of a week. No disk here, so the page in the browser uses the same file.
import type { Check, Decision, NotJudged, Numbers, Rule, Scorecard, Settings, SizeDecision, WrongParcel } from '../world/types.ts';
import { compareParts } from './compare.ts';
import type { Cell, Target, Worth } from './compare.ts';
import { Refused, dayOf, textOf } from './csv.ts';
import { boxOf, hurt } from './parcels.ts';
import type { House, Line, Pack, Parcel } from './parcels.ts';

export const cents = (x: number): number => Math.round((x + (x < 0 ? -1e-9 : 1e-9)) * 100) / 100 + 0;
const other = (p: Pack): Pack => (p === 'roomy' ? 'compact' : 'roomy');

// ---- what is refused

const LIMITS: Record<keyof Settings, [(n: number) => boolean, string]> = { hurtCost: [n => n >= 0, '0 or more'], windowDays: [n => Number.isInteger(n) && n >= 1, 'a whole number, 1 or more'], sureness: [n => n >= 0.5 && n < 1, 'from 0.5 up to 1, without the 1'], fewestParcels: [n => Number.isInteger(n) && n >= 1, 'a whole number, 1 or more'] };
const isObject = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
export function settings(x: unknown): Settings {
  if (!isObject(x)) throw new Refused('the settings are not there'); for (const k of Object.keys(x)) if (!Object.hasOwn(LIMITS, k)) throw new Refused(`there is no setting "${k}"`);
  for (const [k, [fine, says]] of Object.entries(LIMITS)) { const v = x[k]; if (typeof v !== 'number' || !Number.isFinite(v) || !fine(v)) throw new Refused(`the setting "${k}" has to be ${says}`); } return x as unknown as Settings;
}
/** `oneIn` is ours, and may be left out: of so many baths, one goes out in the other box on purpose. Otherwise nobody can say in a year if the rule is still right. */
export type OurRule = Rule & { oneIn?: number };
/** The bench does not choose which one. The number of the parcel does. */
export const onPurpose = (r: OurRule, p: Pick<Parcel, 'id'>): boolean => r.oneIn !== undefined && Number(p.id) % r.oneIn === 0;
/** The box in which this bath should go out. */
export function wanted(r: OurRule, p: Pick<Parcel, 'id' | 'size'>): Pack | 'undecided' | undefined { const box = Object.hasOwn(r.packs, p.size) ? r.packs[p.size] : undefined; return box === undefined || box === 'undecided' || !onPurpose(r, p) ? box : other(box); }
export function rule(x: unknown, h: Pick<House, 'sizes' | 'people'>): OurRule {
  if (!isObject(x)) throw new Refused('the rule is not an object'); settings(x['settings']); if (x['oneIn'] !== undefined && !(typeof x['oneIn'] === 'number' && Number.isInteger(x['oneIn']) && x['oneIn'] >= 2)) throw new Refused('"oneIn" of the rule has to be a whole number, 2 or more');
  const day = (k: string): number => { const d = typeof x[k] === 'string' ? dayOf(x[k]) : null; if (d === null) throw new Refused(`the rule has no day "${k}", or this day does not exist`); return d; }, from = day('from'), on = day('approvedOn');
  if (from < on) throw new Refused('the rule begins before it was approved');
  if (!h.people.some(p => p['name'] === x['approvedBy'] && p['may_approve']!.toLowerCase() === 'yes' && (dayOf(p['since']!) ?? Infinity) <= on && (p['until'] === '' || on <= (dayOf(p['until']!) ?? -Infinity)))) throw new Refused('the rule was approved by somebody who was not allowed to on that day');
  const packs = x['packs']; if (!isObject(packs)) throw new Refused('the rule names no packs');
  for (const s of h.sizes) if (!Object.hasOwn(packs, s)) throw new Refused(`the rule says nothing about ${s}`); for (const [s, p] of Object.entries(packs)) { if (!h.sizes.includes(s)) throw new Refused(`the rule names a size that we do not have: ${s}`); if (p !== 'compact' && p !== 'roomy' && p !== 'undecided') throw new Refused(`the rule for ${s} has to be compact, roomy or undecided`); }
  return x as unknown as OurRule;
}

// ---- decide

const own = (h: House, size: string): Parcel[] => [...h.parcels.values()].filter(p => p.size === size && p.delivered !== null && p.delivered <= h.takenOn);
/** Delivered so long ago that everybody has had the time to write, and what they wrote is really here. */
export const ripe = (h: House, p: Parcel, s: Settings): boolean => p.delivered !== null && p.delivered + s.windowDays <= h.takenOn && !h.quiet.some(q => textOf(p.delivered!).slice(0, 7) <= q.month && textOf(p.delivered! + s.windowDays).slice(0, 7) >= q.month);
const month = (p: Parcel): string => textOf(p.shipped ?? p.delivered!).slice(0, 7);
function grouped<T extends { n: number }>(list: Iterable<T>, key: (t: T) => string, more: (a: T, b: T) => void = () => {}): T[] { const out = new Map<string, T>(); for (const t of list) { const k = key(t), old = out.get(k); if (old) { old.n += t.n; more(old, t); } else out.set(k, { ...t }); } return [...out].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, t]) => t); }

/** What one size rests on: the ripe parcels whose box we know, and all delivered parcels as the baths that the question is about. */
export function evidence(h: House, size: string, s: Settings): { cells: Cell[]; targets: Target[]; counts: Record<Pack, number> } {
  const all = own(h, size), known = all.filter(p => p.box !== null && ripe(h, p, s)), about = (p: Parcel) => ({ workshop: p.supplier ?? '?', carrier: p.carrier ?? '?', zone: p.zone || '?', month: month(p) });
  const cells = grouped(known.map((p): Cell => ({ roomy: p.box === 'roomy', ...about(p), n: 1, hurt: hurt(p, s.windowDays) ? 1 : 0 })), c => JSON.stringify([c.roomy, c.workshop, c.carrier, c.zone, c.month]), (a, b) => { a.hurt += b.hurt; });
  const targets = grouped(all.flatMap((p): Target[] => { const compact = h.price(p, 'compact', h.takenOn), roomy = h.price(p, 'roomy', h.takenOn); return compact === null || roomy === null ? [] : [{ ...about(p), n: 1, compact, roomy }]; }), t => JSON.stringify([t.workshop, t.carrier, t.zone, t.month]));
  return { cells, targets, counts: { compact: known.filter(p => p.box === 'compact').length, roomy: known.filter(p => p.box === 'roomy').length } };
}
const nothing = (counts: Record<Pack, number>, why: string): SizeDecision => ({ pack: 'undecided', parcels: counts, hurtPer100: { compact: null, roomy: null }, roomyWorth: { value: null, low: null, high: null }, why });
/** Baths that have a neighbor: the same workshop, the same month, and the other box. Without a single one, whatever the box does, the workshop or the month could have done it. */
export const together = (cells: readonly Cell[]): number => { const both = new Map<string, [number, number]>(); for (const c of cells) { const k = `${c.workshop}|${c.month}`, n = both.get(k) ?? both.set(k, [0, 0]).get(k)!; n[c.roomy ? 1 : 0] += c.n; } return [...both.values()].reduce((n, [c, r]) => n + Math.min(c, r), 0); };
export const decideSize = (h: House, size: string, s: Settings): SizeDecision => decideWith(h, size, s).decision;
/** The decision, and what it rests on, for the page: `all`, and one for each workshop. */
export function decideWith(h: House, size: string, s: Settings): { decision: SizeDecision; all: Worth | null; workshops: { name: string; worth: Worth; counts: Record<Pack, number> }[] } {
  const e = evidence(h, size, s), names = h.suppliers.filter(w => e.targets.some(t => t.workshop === w)), count = (w: string, roomy: boolean): number => e.cells.filter(c => c.workshop === w && c.roomy === roomy).reduce((n, c) => n + c.n, 0), can = Math.min(e.counts.compact, e.counts.roomy) >= 5 && e.targets.length > 0 && together(e.cells) > 0;
  const [all = null, ...each] = can ? compareParts(e.cells, e.targets, s.hurtCost, s.sureness, [() => true, ...names.map(w => (t: Target) => t.workshop === w)]) : []; return { decision: judge(h, s, e, all), all, workshops: each.map((worth, i) => ({ name: names[i]!, worth, counts: { compact: count(names[i]!, false), roomy: count(names[i]!, true) } })) };
}
function judge(h: House, s: Settings, { targets, counts }: ReturnType<typeof evidence>, w: Worth | null): SizeDecision {
  const fewest = Math.min(counts.compact, counts.roomy); if (fewest < 5 || targets.length === 0) return nothing(counts, `only ${counts.compact} compact and ${counts.roomy} roomy${h.quiet.length ? `, because a list has a hole: no ${h.quiet[0]!.list} at all in ${h.quiet[0]!.month}, or none about a hurt bath` : ''}`);
  if (!w) return nothing(counts, 'no workshop has used both boxes in the same month, so the box cannot be told apart from the workshop and the season'); const low = cents(w.low), high = cents(w.high), out = { parcels: counts, hurtPer100: { compact: cents(w.per100.compact), roomy: cents(w.per100.roomy) }, roomyWorth: { value: cents(w.value), low, high } };
  if (fewest < s.fewestParcels) return { pack: 'undecided', ...out, why: `only ${counts.compact} compact and ${counts.roomy} roomy, and ${s.fewestParcels} of each are needed` };
  return low > 0 ? { pack: 'roomy', ...out, why: 'the hurt baths that it saves are worth more than its freight' } : high < 0 ? { pack: 'compact', ...out, why: 'the freight that it saves is worth more than the hurt baths' } : { pack: 'undecided', ...out, why: 'zero is between low and high' };
}
export const decide = (h: House, s: Settings): Decision => ({ takenOn: textOf(h.takenOn), sizes: Object.fromEntries(h.sizes.map(size => [size, decideSize(h, size, s)])) });

// ---- check

/** On the day it went out. If one of the two prices is not in the list, nobody can say it, and one price alone is not the answer. */
const moreFreight = (h: House, p: Parcel, packed: Pack, rule: Pack): number => { const a = h.price(p, packed, p.shipped!), b = h.price(p, rule, p.shipped!); return a === null || b === null ? 0 : a - b; };

export function check(h: House, r: OurRule, lines: readonly Line[]): Check {
  const from = dayOf(r.from)!, wrong: WrongParcel[] = [], notJudged: NotJudged[] = [], groups = new Map<string, Line[]>(); let judged = 0, cost = 0, saved = 0;
  const no = (l: Line, why: NotJudged['why']): void => { const parcel = l.id ? `DD-${l.id}` : null; if (l.line === '' || !notJudged.some(n => n.line === l.line && n.parcel === parcel && n.why === why)) notJudged.push({ line: l.line, parcel, why }); };
  for (const l of lines) if (!l.id || !h.parcels.has(l.id)) no(l, 'unknown-parcel'); else (groups.get(l.id) ?? groups.set(l.id, []).get(l.id)!).push(l);
  for (const [id, own] of groups) {
    const p = h.parcels.get(id)!, want = wanted(r, p), boxes = own.map(l => boxOf(l.sides, h.boxes.get(p.size))), seen = new Set(boxes.filter(b => b !== null)), first = !h.sizes.includes(p.size) ? 'unknown-size' : p.shipped === null || p.shipped < from ? 'before-rule' : want === 'undecided' ? 'no-rule' : null;
    if (first) { for (const l of own) no(l, first); continue; }
    // A line that cannot be read is listed, also if another line of the same parcel can.
    for (const [i, l] of own.entries()) { const why = !l.sides ? 'no-box' : boxes[i] === null ? 'other-box' : seen.size > 1 ? 'two-boxes' : null; if (why) no(l, why); } if (seen.size !== 1) continue;
    judged++; const packed = [...seen][0]!, rulePack = want as Pack; if (packed === rulePack) continue;
    const dollars = cents(moreFreight(h, p, packed, rulePack)); wrong.push({ parcel: `DD-${id}`, supplier: p.supplier, size: p.size, rule: rulePack, packed, dollars }); if (dollars > 0) cost += dollars; else saved -= dollars;
  }
  return { lines: lines.length, judged, wrong, cost: cents(cost), saved: cents(saved), notJudged };
}

// ---- the card of a week

/** Monday of a week like 2027-W03. */
export function monday(week: string, takenOn: number): number {
  const m = /^(\d{4})-W(\d{2})$/.exec(week); if (!m) throw new Refused(`${JSON.stringify(week)} is not a week like 2027-W03`);
  const first = (year: number): number => { const jan4 = dayOf(`${String(year).padStart(4, '0')}-01-04`)!; return jan4 - (jan4 + 3) % 7; }, year = Number(m[1]), start = first(year) + 7 * (Number(m[2]) - 1);
  if (Number(m[2]) < 1 || start >= first(year + 1)) throw new Refused(`there is no week ${week}`); if (start + 6 > takenOn) throw new Refused(`the week ${week} was not over when the export was made`); return start;
}
export function scorecard(h: House, r: OurRule, week: string): Scorecard {
  const start = monday(week, h.takenOn), none = (): Numbers => ({ parcels: 0, compact: 0, roomy: 0, unknown: 0, judged: 0, asTheRule: 0, hurt: 0 }), sum = none(), sizes = Object.fromEntries(h.sizes.map(s => [s, none()])), from = dayOf(r.from)!; let freight = 0;
  for (const p of h.parcels.values()) {
    const row = sizes[p.size], want = wanted(r, p); if (!row || p.delivered === null || p.delivered < start || p.delivered > start + 6) continue; const bad = hurt(p, r.settings.windowDays), counts = p.box !== null && want !== 'undecided' && p.shipped !== null && p.shipped >= from;
    for (const n of [row, sum]) { n.parcels++; n[p.box ?? 'unknown']++; if (bad) n.hurt++; if (counts) { n.judged++; if (p.box === want) n.asTheRule++; } }
    if (counts && p.box !== want) freight += moreFreight(h, p, p.box!, other(p.box!));
  }
  return { week, from: textOf(start), to: textOf(start + 6), complete: start + 6 + r.settings.windowDays <= h.takenOn, ...sum, hurtPer100: sum.parcels ? cents((100 * sum.hurt) / sum.parcels) : null, hurtDollars: cents(sum.hurt * r.settings.hurtCost), freightDollars: cents(freight), sizes };
}
