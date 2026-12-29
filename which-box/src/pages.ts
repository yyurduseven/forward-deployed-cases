// What people read: the page that Marguerite signs, the questions after an invoice, the card for Monday. Whole numbers, no names of customers.
import type { Check, Rule, Scorecard, Settings, SizeDecision } from '../world/types.ts';
import { compare } from './compare.ts';
import { textOf } from './csv.ts';
import { hurt } from './parcels.ts';
import type { House, Pack } from './parcels.ts';
import { decideSize, evidence, ripe, scorecard } from './rule.ts';

export interface SizeLine extends SizeDecision {
  size: string;
  /** The same question for one workshop alone. */ workshops: { name: string; value: number; low: number; high: number }[];
  /** With this price for a hurt bath the two boxes cost the same. Above it roomy is better. */ turnsAt: number | null;
  /** What the workshops do now, and since when, if it is not what they did before. */ now: { compact: number; roomy: number; since: string | null; before: { compact: number; roomy: number } };
  /** Months of "every second bath" until the difference would show, if it is about as large as it looks, and at least two dollars. */ months: number | null;
  young: number; lost: Record<Pack, number>;
  /** Some customers never write. If all of them had got the box that this line names, or all the other one: does the line stand? */ stands: boolean | null;
}
/** The garden centers, by Marguerite's word: one bath in eight. They are in no file. */
const MONTH = 30.44, GAP = 2, SILENT = 1 / 8;

/** The day on which a workshop stopped or started with one of the boxes: the split of the year at which the two sides differ most, if they differ a lot. */
function switched(days: { day: number; roomy: boolean }[]): { day: number; before: [number, number]; after: [number, number] } | null {
  const s = [...days].sort((a, b) => a.day - b.day), all = s.filter(d => d.roomy).length; let best: { day: number; before: [number, number]; after: [number, number]; far: number } | null = null, r = 0;
  for (const [i, d] of s.entries()) { if (i >= 20 && s.length - i >= 20 && d.day !== s[i - 1]!.day) { const a = r / i, b = (all - r) / (s.length - i), far = Math.abs(a - b) * Math.sqrt((i * (s.length - i)) / s.length); if (Math.abs(a - b) > 0.5 && (!best || far > best.far)) best = { day: d.day, before: [i - r, r], after: [s.length - i - (all - r), all - r], far }; } if (d.roomy) r++; }
  return best;
}
export function sizeLine(h: House, size: string, s: Settings): SizeLine {
  const d = decideSize(h, size, s), { cells, targets, counts } = evidence(h, size, s), own = [...h.parcels.values()].filter(p => p.size === size), boxed = own.filter(p => p.box !== null && p.shipped !== null), change = switched(boxed.map(p => ({ day: p.shipped!, roomy: p.box === 'roomy' })));
  const enough = Math.min(counts.compact, counts.roomy) >= 5, first = Math.min(...boxed.map(p => p.shipped!)), last = Math.max(...boxed.map(p => p.shipped!)), recent = boxed.filter(p => p.shipped! > last - 60), c = (d.hurtPer100.compact ?? 0) / 100, r = (d.hurtPer100.roomy ?? 0) / 100, freight = d.roomyWorth.value === null ? 0 : s.hurtCost * (c - r) - d.roomyWorth.value;
  const each = ((1.645 + 0.84) ** 2 * (c * (1 - c) + r * (1 - r)) * s.hurtCost ** 2) / Math.max(GAP, Math.abs(d.roomyWorth.value ?? 0)) ** 2, perMonth = own.length / Math.max(1, (last - first) / MONTH);
  /** All silent baths in one box: this box has fewer baths that anybody could write about, so it hurts more of them than it seems. */
  const worst = (roomy: boolean): number => { const all = cells.reduce((n, x) => n + x.n, 0), own_ = cells.filter(x => x.roomy === roomy).reduce((n, x) => n + x.n, 0), heard = 1 - Math.min(0.6, (all * SILENT) / own_), w = compare(cells.map(x => (x.roomy === roomy ? { ...x, n: x.n * heard } : x)), targets, s.hurtCost, s.sureness); return roomy ? w.low : w.high; };
  return { size, ...d, stands: d.pack === 'roomy' ? worst(true) > 0 : d.pack === 'compact' ? worst(false) < 0 : null, workshops: enough ? h.suppliers.filter(w => targets.some(t => t.workshop === w)).map(name => { const w = compare(cells, targets, s.hurtCost, s.sureness, t => t.workshop === name); return { name, value: w.value, low: w.low, high: w.high }; }) : [],
    turnsAt: enough && c - r > 0.001 ? freight / (c - r) : null, months: enough ? (2 * each) / perMonth : null,
    now: { compact: recent.filter(p => p.box === 'compact').length, roomy: recent.filter(p => p.box === 'roomy').length, since: change ? textOf(change.day) : null, before: { compact: change?.before[0] ?? 0, roomy: change?.before[1] ?? 0 } },
    young: own.filter(p => p.box !== null && p.delivered !== null && !ripe(h, p, s)).length, lost: { compact: own.filter(p => p.delivered === null && p.box === 'compact' && p.shipped !== null && p.shipped < h.takenOn - 45).length, roomy: own.filter(p => p.delivered === null && p.box === 'roomy' && p.shipped !== null && p.shipped < h.takenOn - 45).length } };
}

export interface Question { supplier: string; size: string; rule: Pack; parcels: string[]; /** So many had the box of the rule on the slip, so somebody meant to do it right. */ slipSaysRule: number; dollars: number; /** What the box has cost or saved in hurt baths, if they break as this size does. */ hurtDollars: number | null }
/** One question for each workshop and size, and not one accusation for each parcel. What another invoice shows in the other box is not on it. */
export function questions(h: House, c: Check, sizes: ReadonlyMap<string, SizeDecision>, hurtCost: number): { ask: Question[]; doubtful: number } {
  const ask = new Map<string, Question>(); let doubtful = 0;
  for (const w of c.wrong) {
    const p = h.parcels.get(w.parcel.slice(3))!; if (p.box !== w.packed) { doubtful++; continue; }
    const key = `${w.supplier ?? 'nobody knows who'}|${w.size}`, per = sizes.get(w.size)?.hurtPer100, q = ask.get(key) ?? ask.set(key, { supplier: w.supplier ?? 'nobody knows who', size: w.size, rule: w.rule, parcels: [], slipSaysRule: 0, dollars: 0, hurtDollars: per?.compact == null || per.roomy == null ? null : 0 }).get(key)!;
    q.parcels.push(w.parcel); if (p.slip === w.rule) q.slipSaysRule++; q.dollars += w.dollars; if (q.hurtDollars !== null) q.hurtDollars += (hurtCost * (per![w.packed]! - per![w.rule]!)) / 100;
  }
  return { ask: [...ask.values()].sort((a, b) => b.parcels.length - a.parcels.length), doubtful };
}
/** The last week that is complete, and the newest one, of which nobody should say anything yet. `usual`: so many of 100 reports are there at the end of a week. */
export function monday(h: House, r: Rule): { complete: Scorecard; newest: Scorecard; usual: number } {
  const week = (day: number): string => { const thursday = day - ((day + 3) % 7) + 3, year = Number(textOf(thursday).slice(0, 4)), first = Date.UTC(year, 0, 1) / 86_400_000; return `${year}-W${String(Math.floor((thursday - first) / 7) + 1).padStart(2, '0')}`; }, sunday = h.takenOn - ((h.takenOn + 4) % 7);
  let there = 0, all = 0; for (const p of h.parcels.values()) if (hurt(p, r.settings.windowDays) && ripe(h, p, r.settings)) { all++; const end = p.delivered! - ((p.delivered! + 3) % 7) + 6; if (p.reports.some(d => d >= p.delivered! && d <= end)) there++; }
  let old = sunday; while (old + r.settings.windowDays > h.takenOn) old -= 7; return { complete: scorecard(h, r, week(old)), newest: scorecard(h, r, week(sunday)), usual: all ? (100 * there) / all : 0 };
}
