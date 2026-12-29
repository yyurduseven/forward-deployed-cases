// What the page, the questions and the card need to know. The words for it are in says.ts.
import type { Check, Rule, Scorecard, Settings } from '../world/types.ts';
import { compare } from './compare.ts';
import type { Three } from './compare.ts';
import { textOf } from './csv.ts';
import { hurt } from './parcels.ts';
import type { House, Pack, Parcel } from './parcels.ts';
import { decideWith, evidence, ripe, scorecard } from './rule.ts';
import type { Card, Change, Question, Rest, SizeLine } from './says.ts';

/** The garden centers, by Marguerite's word: one bath in eight. They are in no file. */
const MONTH = 30.44, SILENT = 1 / 8;
type Two = Record<Pack, number>;

/** The day on which somebody stopped or started with one of the boxes: the split of the year at which the two sides differ most, if they differ a lot. */
function switched(days: { day: number; roomy: boolean }[]): { day: number; before: Two; after: Two } | null {
  const s = [...days].sort((a, b) => a.day - b.day), all = s.filter(d => d.roomy).length; let best: { day: number; before: Two; after: Two; far: number } | null = null, r = 0;
  for (const [i, d] of s.entries()) { if (i >= 20 && s.length - i >= 20 && d.day !== s[i - 1]!.day) { const a = r / i, b = (all - r) / (s.length - i), far = Math.abs(a - b) * Math.sqrt((i * (s.length - i)) / s.length); if (Math.abs(a - b) > 0.5 && (!best || far > best.far)) best = { day: d.day, before: { compact: i - r, roomy: r }, after: { compact: s.length - i - (all - r), roomy: all - r }, far }; } if (d.roomy) r++; }
  return best;
}
export function sizeLine(h: House, size: string, s: Settings): SizeLine {
  const { decision, all, workshops } = decideWith(h, size, s), { cells, targets } = evidence(h, size, s), own = [...h.parcels.values()].filter(p => p.size === size), boxed = own.filter(p => p.box !== null && p.shipped !== null), days = boxed.map(p => p.shipped!), year = boxed.filter(p => p.shipped! > h.takenOn - 365);
  /** All silent baths in one box: this box has fewer baths that anybody could write about, so it hurts more of them than it seems. They can come from everywhere, or all from one workshop, and we take the worse one. */
  const silent = (roomy: boolean): Three => {
    const total = cells.reduce((n, x) => n + x.n, 0), ways = [null, ...workshops.map(w => w.name)].map(w => { const mine = (x: (typeof cells)[number]): boolean => x.roomy === roomy && (w === null || x.workshop === w), n = cells.filter(mine).reduce((a, x) => a + x.n, 0), heard = 1 - Math.min(0.6, (total * SILENT) / Math.max(1, n)); return compare(cells.map(x => (mine(x) ? { ...x, n: Math.max(x.hurt, x.n * heard) } : x)), targets, s.hurtCost, s.sureness).apart; });
    return ways.sort((a, b) => (roomy ? a.low - b.low : b.high - a.high))[0]!;
  };
  return {
    size, counts: decision.parcels, why: decision.why ?? '', found: all && { per100: all.per100, apart: all.apart, freight: all.freight }, workshops: workshops.map(w => ({ name: w.name, counts: w.counts, apart: w.worth.apart, freight: w.worth.freight })),
    silent: all && Math.min(decision.parcels.compact, decision.parcels.roomy) >= s.fewestParcels ? { compact: silent(false), roomy: silent(true) } : null,
    habits: h.suppliers.flatMap(name => { const c = switched(boxed.filter(p => p.supplier === name).map(p => ({ day: p.shipped!, roomy: p.box === 'roomy' }))); return c ? [{ name, since: textOf(c.day), before: c.before, after: c.after }] : []; }),
    perMonth: days.length ? own.length / Math.max(1, (Math.max(...days) - Math.min(...days)) / MONTH) : 0, year: { compact: year.filter(p => p.box === 'compact').length, roomy: year.filter(p => p.box === 'roomy').length },
    young: own.filter(p => p.box !== null && p.delivered !== null && p.delivered <= h.takenOn && p.delivered + s.windowDays > h.takenOn).length,
  };
}

/** One box of one workshop began to hurt more baths, or fewer, from a month on, and at the other workshop nothing like that happened. We do not know why. Somebody has to ask. */
export function changes(h: House, s: Settings): Change[] {
  const out: Change[] = [], rate = (l: Parcel[]): [number, number] => { const p = l.filter(x => hurt(x, s.windowDays)).length / l.length; return [p, Math.max(p * (1 - p), 0.01) / l.length]; }, all = [...h.parcels.values()].filter(p => p.box !== null && p.shipped !== null && p.supplier !== null && ripe(h, p, s));
  for (const size of h.sizes) for (const pack of ['compact', 'roomy'] as const) {
    const own = all.filter(p => p.size === size && p.box === pack), firsts = [...new Set(own.map(p => textOf(p.shipped!).slice(0, 7)))].sort().slice(1);
    for (const name of h.suppliers) {
      let best: { since: string; before: number; after: number; far: number } | null = null; for (const m of firsts) { const at = (mine: boolean, late: boolean): Parcel[] => own.filter(p => (p.supplier === name) === mine && textOf(p.shipped!).slice(0, 7) >= m === late), four = [at(true, false), at(true, true), at(false, false), at(false, true)]; if (four.some(l => l.length < 40)) continue;
        const [a, b, c, d] = four.map(rate) as [[number, number], [number, number], [number, number], [number, number]], far = Math.abs(b[0] - a[0] - (d[0] - c[0])) / Math.sqrt(a[1] + b[1] + c[1] + d[1]); if (far > FAR && Math.abs(b[0] - a[0]) > 0.05 && (!best || far > best.far)) best = { since: `${m}-01`, before: 100 * a[0], after: 100 * b[0], far }; }
      if (best) out.push({ name, size, pack, since: best.since, before: best.before, after: best.after });
    }
  }
  return out;
}
/** So many times the usual noise. We look at some two hundred splits of a year, and at three and a half chance alone would show one of them in twenty years. */
const FAR = 3.5;

/** One question for each workshop and size, and not one accusation for each parcel. What another invoice shows in the other box is not on it. The invoice does not have to lie with the others. */
export function questions(h: House, c: Check, lines: ReadonlyMap<string, SizeLine>, hurtCost: number): { ask: Question[]; rest: Rest } {
  const ask = new Map<string, Question>(), rest: Rest = { notJudged: {}, doubtful: 0, nobody: 0 }; for (const n of c.notJudged) rest.notJudged[n.why] = (rest.notJudged[n.why] ?? 0) + 1;
  for (const w of c.wrong) {
    const p = h.parcels.get(w.parcel.slice(3))!; if (p.mixed || (p.box !== null && p.box !== w.packed)) { rest.doubtful++; continue; } if (w.supplier === null) { rest.nobody++; continue; }
    const key = `${w.supplier}|${w.size}`, apart = lines.get(w.size)?.workshops.find(x => x.name === w.supplier)?.apart.value ?? null, q = ask.get(key) ?? ask.set(key, { supplier: w.supplier, size: w.size, rule: w.rule, parcels: [], slipSaysRule: 0, dollars: 0, hurtDollars: apart === null ? null : 0 }).get(key)!;
    q.parcels.push(w.parcel); if (p.slip === w.rule) q.slipSaysRule++; q.dollars += w.dollars; if (apart !== null) q.hurtDollars! += hurtCost * (w.packed === 'compact' ? apart : -apart);
  }
  return { ask: [...ask.values()].sort((a, b) => b.parcels.length - a.parcels.length || (a.size + a.supplier < b.size + b.supplier ? -1 : 1)), rest };
}

/** The last week that is complete, and the newest one, of which nobody should say anything yet. */
export function monday(h: House, r: Rule, lines: ReadonlyMap<string, SizeLine>): { complete: Card; newest: Card } {
  const week = (day: number): string => { const thursday = day - ((day + 3) % 7) + 3, year = Number(textOf(thursday).slice(0, 4)), first = Date.UTC(year, 0, 1) / 86_400_000; return `${year}-W${String(Math.floor((thursday - first) / 7) + 1).padStart(2, '0')}`; }, sunday = h.takenOn - ((h.takenOn + 4) % 7), window = r.settings.windowDays;
  let there = 0, all = 0; for (const p of h.parcels.values()) if (hurt(p, window) && ripe(h, p, r.settings)) { all++; const end = p.delivered! - ((p.delivered! + 3) % 7) + 6; if (p.reports.some(d => d >= p.delivered! && d <= end)) there++; }
  const card = (last: number): Card => {
    const c: Scorecard = scorecard(h, r, week(last)); let otherHurtDollars = 0;
    for (const p of h.parcels.values()) { const want = Object.hasOwn(r.packs, p.size) ? r.packs[p.size]! : 'undecided'; if (p.delivered === null || p.delivered <= last - 7 || p.delivered > last || p.box === null || p.shipped === null || textOf(p.shipped) < r.from || want === 'undecided' || want === p.box) continue; const l = lines.get(p.size), apart = l?.workshops.find(w => w.name === p.supplier)?.apart.value ?? l?.found?.apart.value ?? 0; otherHurtDollars += r.settings.hurtCost * (p.box === 'compact' ? apart : -apart); }
    return { from: c.from, to: c.to, complete: c.complete, parcels: c.parcels, hurt: c.hurt, hurtDollars: c.hurtDollars, otherBox: c.judged - c.asTheRule, freight: c.freightDollars, otherHurtDollars, usual: all ? (100 * there) / all : 0 };
  };
  let old = sunday; while (old + window > h.takenOn) old -= 7; return { complete: card(old), newest: card(sunday) };
}
