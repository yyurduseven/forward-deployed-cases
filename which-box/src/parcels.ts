// From the exports to one line for each parcel, with what is really known about it. No disk here: the texts of the files come in.
import { Refused, anyDay, dayOf, rows, textOf } from './csv.ts';
import type { Row } from './csv.ts';
import { empty, verdict } from './words.ts';
import type { Verdict } from './words.ts';

export type Pack = 'compact' | 'roomy';
export interface Parcel {
  id: string; size: string; shipped: number | null; delivered: number | null; supplier: string | null; carrier: string | null; zone: string; slip: Pack | null;
  /** What the machines of the carriers have seen, on all invoices together. */ box: Pack | null; /** Two invoices, or two lines, show different boxes. */ mixed: boolean;
  /** The days of all reports that say that the bath was hurt when the box was opened. */ reports: number[];
}
export interface Line { line: string; id: string | null; sides: number[] | null }
export interface House {
  takenOn: number; parcels: Map<string, Parcel>; sizes: string[]; suppliers: string[];
  boxes: Map<string, Record<Pack, number[]>>; price: (p: Parcel, pack: Pack, day: number) => number | null;
  people: Row[]; habit: Row[]; /** Sentences that nobody has read yet, how often they came, and what we took them for. */ unread: Map<string, { n: number; hurt: boolean }>; /** Reports that belong to nobody. */ nobody: number;
  /** What came in, by channel or reason. Whoever made the export sees if a part of it is not there. */ came: { list: string; kind: string; n: number }[];
  /** Months in which a whole list is silent although plenty of baths arrived: "complaints 2026-06". That is a hole in the export and not a good month. */ quiet: { list: string; month: string }[];
}
export type Files = { get: (name: string) => string; invoices: () => { name: string; text: string }[] };

/** If so many baths arrive in a month, somebody says something about one of them. */
const PLENTY = 100;

/** The number of a parcel is the last six digits, whatever stands in front of them. */
export const number = (text: string): string | null => /(\d{6})\D*$/.exec(text)?.[1] ?? null;
const letters = (text: string): string => text.toLowerCase().replace(/[^a-z]/g, '');
/** The name on the list that this was meant to be: "SlowRiver" is Slow River Tin, "Dropwell Express" is Dropwell. */
const meant = (text: string, names: readonly string[]): string | null => { const t = letters(text); return t.length < 4 ? null : names.find(n => letters(n).startsWith(t) || t.startsWith(letters(n)) || letters(n).slice(0, 6) === t.slice(0, 6)) ?? null; };

const DROPWELL = ['Item', 'Invoice Date', 'Reference', 'Zone', 'Dimensions', 'Billed Lb', 'Amount'], PERHAPS = ['line', 'ref', 'zone', 'side_a', 'side_b', 'side_c', 'unit', 'kg', 'amount_usd'], UNIT: Record<string, number> = { in: 1, cm: 2.54, mm: 25.4 };
export function invoice(name: string, text: string): Line[] {
  const all = rows(text, name, []), head = text.replace(/^\uFEFF/, '').split(/\r?\n/)[0]!.split(',').map(h => h.replace(/"/g, '').trim()), three = (s: number[]): number[] | null => (s.length === 3 && s.every(x => Number.isFinite(x) && x > 0) ? s.sort((a, b) => a - b) : null);
  if (DROPWELL.every(h => head.includes(h))) return all.map(r => ({ line: r['Item']!, id: number(r['Reference']!), sides: three((/^\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)\s*(in|"|inch(es)?)?\s*$/i.exec(r['Dimensions']!) ?? []).slice(1, 4).map(Number)) }));
  if (PERHAPS.every(h => head.includes(h))) return all.map(r => { const u = UNIT[r['unit']!.toLowerCase()]; return { line: r['line']!, id: number(r['ref']!), sides: u ? three([r['side_a']!, r['side_b']!, r['side_c']!].map(x => (x === '' ? NaN : Number(x) / u))) : null }; });
  throw new Refused(`${name} has the form of neither carrier`);
}
/** Which of the two boxes this is: every side at most one inch off, and nobody knows which side is called the length. A hair more, because centimeters are rounded. */
export const boxOf = (sides: number[] | null, two: Record<Pack, number[]> | undefined): Pack | null => { if (!sides || !two) return null; const fit = (['compact', 'roomy'] as const).filter(p => two[p].every((v, i) => Math.abs(v - sides[i]!) <= 1.0001)); return fit.length === 1 ? fit[0]! : null; };

/** `reports`: also what customers have written. To look at an invoice nobody needs that. */
export function house(files: Files, reports = true): House {
  const table = (name: string, ...need: string[]): Row[] => rows(files.get(name), name, need);
  let takenOn: number | null; try { takenOn = dayOf(String((JSON.parse(files.get('export.json').replace(/^\uFEFF/, '')) as { takenOn: unknown }).takenOn)); } catch (e) { if (e instanceof Refused) throw e; throw new Refused('export.json cannot be read'); } if (takenOn === null) throw new Refused('export.json does not say on which day it was taken');
  const boxes = new Map<string, Record<Pack, number[]>>(); for (const r of table('boxes.csv', 'size', 'pack', 'length_in', 'width_in', 'height_in')) { const size = r['size']!.toLowerCase(), two = boxes.get(size) ?? { compact: [], roomy: [] }; two[r['pack']!.toLowerCase() as Pack] = ['length_in', 'width_in', 'height_in'].map(k => Number(r[k])).sort((a, b) => a - b); boxes.set(size, two); }
  const prices = table('prices.csv', 'carrier', 'size', 'pack', 'zone', 'dollars', 'valid_from'), habit = table('habit.csv', 'supplier', 'size', 'packs_today', 'who_says_so'), people = table('people.csv', 'name', 'job', 'may_approve', 'since', 'until');
  const suppliers = [...new Set(habit.map(r => r['supplier']!))], carriers = [...new Set(prices.map(r => r['carrier']!))], cost = new Map<string, { from: number; dollars: number }[]>();
  for (const r of prices) { const key = [r['carrier'], r['size']!.toLowerCase(), r['pack']!.toLowerCase(), r['zone']].join('|'), from = dayOf(r['valid_from']!), dollars = Number(r['dollars']); if (from !== null && r['dollars'] !== '' && Number.isFinite(dollars)) (cost.get(key) ?? cost.set(key, []).get(key)!).push({ from, dollars }); }
  for (const l of cost.values()) l.sort((a, b) => b.from - a.from); const price: House['price'] = (p, pack, day) => cost.get([p.carrier, p.size, pack, p.zone].join('|'))?.find(c => c.from <= day)?.dollars ?? null;

  // The parcel list was copied together month by month, so a parcel can be there more than once. What the copies say is put together: delivered beats on the way, something beats nothing.
  const parcels = new Map<string, Parcel>(), size = (text: string): string => text.toLowerCase().split(/[^a-z]+/).find(Boolean) ?? '';
  for (const r of table('parcels.csv', 'parcel', 'shipped', 'delivered', 'status', 'supplier', 'carrier', 'size', 'zone', 'color', 'slip_pack').sort((a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1))) {
    const id = number(r['parcel']!); if (!id) continue; const slip = r['slip_pack']!.toLowerCase()[0], new_: Parcel = { id, size: size(r['size']!), shipped: dayOf(r['shipped']!), delivered: dayOf(r['delivered']!), supplier: meant(r['supplier']!, suppliers), carrier: meant(r['carrier']!, carriers), zone: /[123]/.exec(r['zone']!)?.[0] ?? '', slip: slip === 'r' ? 'roomy' : slip === 'c' ? 'compact' : null, box: null, mixed: false, reports: [] }, old = parcels.get(id);
    if (!old) parcels.set(id, new_); else for (const k of ['size', 'shipped', 'delivered', 'supplier', 'carrier', 'zone', 'slip'] as const) if (old[k] === null || old[k] === '') (old as unknown as Record<string, unknown>)[k] = new_[k];
  }
  const seen = new Map<string, Set<Pack>>(); if (reports) for (const f of files.invoices()) for (const l of invoice(f.name, f.text)) { const p = l.id && parcels.get(l.id); if (!p) continue; const box = boxOf(l.sides, boxes.get(p.size)); if (box) (seen.get(p.id) ?? seen.set(p.id, new Set()).get(p.id)!).add(box); }
  for (const [id, two] of seen) if (two.size === 1) parcels.get(id)!.box = [...two][0]!; else parcels.get(id)!.mixed = true;

  const unread: House['unread'] = new Map(), came = new Map<string, House['came'][number]>(), damage = { complaints: 0, returns: 0 }; let nobody = 0; if (!reports) return { takenOn, quiet: [], parcels, sizes: [...boxes.keys()], suppliers, boxes, people, habit, unread, came: [], nobody, price };
  const heard = { complaints: new Set<string>(), returns: new Set<string>(), reviews: new Set<string>() }; let list: keyof typeof heard = 'complaints';
  const report = (ref: string, words: string, day: number | null, code: boolean, kind: string): void => {
    const k = `${list} ${kind}`, c = came.get(k) ?? came.set(k, { list, kind, n: 0 }).get(k)!; c.n++; if (code && list !== 'reviews') damage[list]++;
    // Some leave the number out and write it into the message.
    if (day !== null) heard[list].add(textOf(day).slice(0, 7)); const id = ref === '' ? /my number is\D*(\d{6})\b/i.exec(words)?.[1] ?? null : number(ref), p = id ? parcels.get(id) : undefined, v: Verdict = empty(words) ? { hurt: code, read: true } : verdict(words);
    if (!v.read) unread.set(words, { n: (unread.get(words)?.n ?? 0) + 1, hurt: v.hurt }); if (!p) { nobody++; return; } if (v.hurt && day !== null) p.reports.push(day);
  };
  for (const r of table('complaints.csv', 'Ticket', 'Opened', 'Order No', 'Channel', 'Topic', 'Message')) report(r['Order No']!, r['Message']!, anyDay(r['Opened']!), r['Topic']!.toLowerCase() === 'damage', r['Channel']!.toLowerCase());
  list = 'returns'; for (const r of table('returns.csv', 'return_id', 'parcel', 'registered', 'reason', 'words')) report(r['parcel']!, r['words']!, anyDay(r['registered']!), r['reason']!.toUpperCase() === 'DAMAGED', r['reason']!.toUpperCase());
  list = 'reviews'; for (const r of table('reviews.csv', 'Posted', 'Stars', 'Parcel', 'Name', 'Review')) report(r['Parcel']!, r['Review']!, anyDay(r['Posted']!), false, '');
  const arrived = new Map<string, number>(); for (const p of parcels.values()) if (p.delivered !== null && p.delivered <= takenOn) { const m = textOf(p.delivered).slice(0, 7); arrived.set(m, (arrived.get(m) ?? 0) + 1); }
  // A list with plenty of lines in which nobody has picked "damage" in the whole year was filtered by somebody.
  const rowsOf = (l: string): number => [...came.values()].filter(c => c.list === l).reduce((n, c) => n + c.n, 0), sieved = Object.entries(damage).filter(([l, n]) => n === 0 && rowsOf(l) >= PLENTY).map(([l]) => l);
  const quiet = [...arrived].filter(([, n]) => n >= PLENTY).flatMap(([month]) => Object.entries(heard).filter(([l, months]) => !months.has(month) || sieved.includes(l)).map(([l]) => ({ list: l, month }))).sort((a, b) => (`${a.list}${a.month}` < `${b.list}${b.month}` ? -1 : 1));
  return { takenOn, quiet, parcels, sizes: [...boxes.keys()], suppliers, boxes, people, habit, unread, nobody, price, came: [...came.values()].sort((a, b) => b.n - a.n || (a.kind < b.kind ? -1 : 1)) };
}
/** At least one report from the day of the delivery up to and including the last day of the window. */
export const hurt = (p: Parcel, windowDays: number): boolean => p.delivered !== null && p.reports.some(d => d >= p.delivered! && d <= p.delivered! + windowDays);
