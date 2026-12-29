// What the page, the questions and the card need to know. The words for it are in says.ts.
import type { Check, Scorecard, Settings } from '../world/types.ts';
import { compare } from './compare.ts';
import type { Three } from './compare.ts';
import { textOf } from './csv.ts';
import { hurt } from './parcels.ts';
import type { House, Pack } from './parcels.ts';
import { decideWith, evidence, onPurpose, ripe, scorecard, wanted } from './rule.ts';
import type { OurRule } from './rule.ts';
import type { Card, Question, Rest, SizeLine } from './says.ts';

/** The garden centers, by Marguerite's word: one bath in eight. They are in no file. */
const MONTH = 30.44, SILENT = 1 / 8, HALF_A_YEAR = 183;
type Two = Record<Pack, number>;

/** The day on which somebody stopped or started with one of the boxes: the split of the year at which the two sides differ most, if they differ a lot. */
function switched(days: { day: number; roomy: boolean }[]): { day: number; before: Two; after: Two } | null {
  const s = [...days].sort((a, b) => a.day - b.day), all = s.filter(d => d.roomy).length; let best: { day: number; before: Two; after: Two; far: number } | null = null, r = 0;
  for (const [i, d] of s.entries()) { if (i >= 20 && s.length - i >= 20 && d.day !== s[i - 1]!.day) { const a = r / i, b = (all - r) / (s.length - i), far = Math.abs(a - b) * Math.sqrt((i * (s.length - i)) / s.length); if (Math.abs(a - b) > 0.5 && (!best || far > best.far)) best = { day: d.day, before: { compact: i - r, roomy: r }, after: { compact: s.length - i - (all - r), roomy: all - r }, far }; } if (d.roomy) r++; }
  return best;
}
export function sizeLine(h: House, size: string, s: Settings): SizeLine {
  const { decision, all, workshops } = decideWith(h, size, s), { cells, targets } = evidence(h, size, s), own = [...h.parcels.values()].filter(p => p.size === size), boxed = own.filter(p => p.box !== null && p.shipped !== null), days = boxed.map(p => p.shipped!), year = boxed.filter(p => p.shipped! > h.takenOn - 365), used = boxed.filter(p => ripe(h, p, s)), two = (l: typeof own): Two => ({ compact: l.filter(p => p.box === 'compact').length, roomy: l.filter(p => p.box === 'roomy').length });
  /** All silent baths in one box: this box has fewer baths that anybody could write about, so it hurts more of them than it seems. They can come from everywhere, or all from one workshop, and we take the worse one. */
  const silent = (roomy: boolean): Three => {
    const total = cells.reduce((n, x) => n + x.n, 0), ways = [null, ...workshops.map(w => w.name)].map(w => { const mine = (x: (typeof cells)[number]): boolean => x.roomy === roomy && (w === null || x.workshop === w), n = cells.filter(mine).reduce((a, x) => a + x.n, 0), heard = 1 - Math.min(0.6, (total * SILENT) / Math.max(1, n)); return compare(cells.map(x => (mine(x) ? { ...x, n: Math.max(x.hurt, x.n * heard) } : x)), targets, s.hurtCost, s.sureness).apart; });
    return ways.sort((a, b) => (roomy ? a.low - b.low : b.high - a.high))[0]!;
  };
  return {
    size, counts: decision.parcels, hurt: two(used.filter(p => hurt(p, s.windowDays))), recent: two(used.filter(p => p.shipped! > h.takenOn - s.windowDays - HALF_A_YEAR)), why: decision.why ?? '', found: all && { per100: all.per100, apart: all.apart, freight: all.freight },
    workshops: workshops.map(w => ({ name: w.name, counts: w.counts, apart: w.worth.apart, freight: w.worth.freight, year: two(year.filter(p => p.supplier === w.name)) })),
    silent: all && Math.min(decision.parcels.compact, decision.parcels.roomy) >= s.fewestParcels ? { compact: silent(false), roomy: silent(true) } : null,
    habits: h.suppliers.flatMap(name => { const c = switched(boxed.filter(p => p.supplier === name).map(p => ({ day: p.shipped!, roomy: p.box === 'roomy' }))); return c ? [{ name, since: textOf(c.day), before: c.before, after: c.after }] : []; }),
    perMonth: days.length ? own.length / Math.max(1, (Math.max(...days) - Math.min(...days)) / MONTH) : 0,
    young: own.filter(p => p.box !== null && p.delivered !== null && p.delivered <= h.takenOn && p.delivered + s.windowDays > h.takenOn).length,
  };
}

/** One question for each workshop and size, and not one accusation for each parcel. What another invoice shows in the other box is not on it. The invoice does not have to lie with the others. */
export function questions(h: House, r: OurRule, c: Check, lines: ReadonlyMap<string, SizeLine>): { ask: Question[]; rest: Rest } {
  const ask = new Map<string, Question>(), rest: Rest = { notJudged: {}, doubtful: 0, nobody: 0, trial: 0 }; for (const n of c.notJudged) rest.notJudged[n.why] = (rest.notJudged[n.why] ?? 0) + 1;
  for (const w of c.wrong) {
    const p = h.parcels.get(w.parcel.slice(3))!; if (p.mixed || (p.box !== null && p.box !== w.packed)) { rest.doubtful++; continue; } if (w.supplier === null) { rest.nobody++; continue; } if (onPurpose(r, p)) { rest.trial++; continue; }
    const key = `${w.supplier}|${w.size}`, apart = lines.get(w.size)?.workshops.find(x => x.name === w.supplier)?.apart.value ?? null, q = ask.get(key) ?? ask.set(key, { supplier: w.supplier, size: w.size, rule: w.rule, parcels: [], slipSaysRule: 0, dollars: 0, hurtDollars: apart === null ? null : 0 }).get(key)!;
    q.parcels.push(w.parcel); if (p.slip === w.rule) q.slipSaysRule++; q.dollars += w.dollars; if (apart !== null) q.hurtDollars! += r.settings.hurtCost * (w.packed === 'compact' ? apart : -apart);
  }
  return { ask: [...ask.values()].sort((a, b) => b.parcels.length - a.parcels.length || (a.size + a.supplier < b.size + b.supplier ? -1 : 1)), rest };
}

/** The last week that is complete, and the newest one, of which nobody should say anything yet. */
export function monday(h: House, r: OurRule, lines: ReadonlyMap<string, SizeLine>): { complete: Card; newest: Card } {
  const week = (day: number): string => { const thursday = day - ((day + 3) % 7) + 3, year = Number(textOf(thursday).slice(0, 4)), first = Date.UTC(year, 0, 1) / 86_400_000; return `${year}-W${String(Math.floor((thursday - first) / 7) + 1).padStart(2, '0')}`; }, sunday = h.takenOn - ((h.takenOn + 4) % 7), window = r.settings.windowDays;
  let there = 0, all = 0; for (const p of h.parcels.values()) if (hurt(p, window) && ripe(h, p, r.settings)) { all++; const end = p.delivered! - ((p.delivered! + 3) % 7) + 6; if (p.reports.some(d => d >= p.delivered! && d <= end)) there++; }
  const card = (last: number): Card => {
    const c: Scorecard = scorecard(h, r, week(last)); let otherHurtDollars = 0;
    for (const p of h.parcels.values()) { const want = wanted(r, p) ?? 'undecided'; if (p.delivered === null || p.delivered <= last - 7 || p.delivered > last || p.box === null || p.shipped === null || textOf(p.shipped) < r.from || want === 'undecided' || want === p.box) continue; const l = lines.get(p.size), apart = l?.workshops.find(w => w.name === p.supplier)?.apart.value ?? l?.found?.apart.value ?? 0; otherHurtDollars += r.settings.hurtCost * (p.box === 'compact' ? apart : -apart); }
    return { from: c.from, to: c.to, complete: c.complete, parcels: c.parcels, hurt: c.hurt, hurtDollars: c.hurtDollars, otherBox: c.judged - c.asTheRule, freight: c.freightDollars, otherHurtDollars, usual: all ? (100 * there) / all : 0 };
  };
  let old = sunday; while (old + window > h.takenOn) old -= 7; return { complete: card(old), newest: card(sunday) };
}
