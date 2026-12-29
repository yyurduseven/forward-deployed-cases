// Works out everything that the screen shows, from the exports: node demo/make-data.ts. The screen itself has no exports, only these numbers.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Settings } from '../world/types.ts';
import { open } from '../src/box.ts';
import { textOf } from '../src/csv.ts';
import { hurt, invoice } from '../src/parcels.ts';
import type { Pack, Parcel } from '../src/parcels.ts';
import { monday, questions, sizeLine } from '../src/pages.ts';
import type { SizeLine } from '../src/pages.ts';
import { check, ripe } from '../src/rule.ts';

const world = join(import.meta.dirname, '..', 'world'), round = (x: number): number => Math.round(x * 1000) / 1000;
export function screenData() {
  const h = open(join(world, 'data')), s = JSON.parse(readFileSync(join(world, 'settings.json'), 'utf8')) as Settings, lines = h.sizes.map(z => sizeLine(h, z, s)), all = [...h.parcels.values()].filter(p => p.delivered !== null);
  /** The same question, asked more and more carefully. The last way is the real one. */
  const plain = (size: string, box: (p: Parcel) => Pack | null, which: (p: Parcel) => boolean, count: (p: Parcel) => number): number => {
    const about = (pack: Pack) => { const own = all.filter(p => p.size === size && which(p) && box(p) === pack); return { hurt: own.reduce((n, p) => n + count(p), 0) / own.length, freight: own.reduce((n, p) => n + (h.price(p, pack, h.takenOn) ?? 0), 0) / own.length }; }, c = about('compact'), r = about('roomy');
    return round(s.hurtCost * (c.hurt - r.hurt) - (r.freight - c.freight));
  };
  // The nephew's way counts every report, whatever is in it. For that the texts have to be read again, without their meaning.
  const any = new Map<string, number>(); for (const [file, column] of [['complaints.csv', 2], ['returns.csv', 1]] as const) for (const l of readFileSync(join(world, 'data', file), 'utf8').matchAll(/^[^\n]*$/gm)) { const id = /(\d{6})\D*$/.exec(l[0].split(',')[column] ?? '')?.[1]; if (id) any.set(id, (any.get(id) ?? 0) + 1); }
  const steps = Object.fromEntries(h.sizes.map(z => [z, [plain(z, p => p.slip, () => true, p => any.get(p.id) ?? 0), plain(z, p => p.box, () => true, p => any.get(p.id) ?? 0), plain(z, p => p.box, () => true, p => (hurt(p, s.windowDays) ? 1 : 0)), plain(z, p => p.box, p => ripe(h, p, s), p => (hurt(p, s.windowDays) ? 1 : 0))]]));
  const rule = { from: '2027-02-01', approvedBy: 'Marguerite Oduya', approvedOn: '2027-01-29', settings: s, packs: Object.fromEntries(lines.map(l => [l.size, l.pack])) }, bill = 'dropwell-2027-02.csv', c = check(h, rule, invoice(bill, readFileSync(join(world, 'data', 'invoices', bill), 'utf8'))), q = questions(h, c, new Map(lines.map(l => [l.size, l])), s.hurtCost), m = monday(h, rule);
  const why: Record<string, number> = {}; for (const n of c.notJudged) why[n.why] = (why[n.why] ?? 0) + 1;
  const tidy = (l: SizeLine) => ({ ...l, roomyWorth: { value: round(l.roomyWorth.value ?? 0), low: round(l.roomyWorth.low ?? 0), high: round(l.roomyWorth.high ?? 0) }, workshops: l.workshops.map(w => ({ name: w.name, value: round(w.value), low: round(w.low), high: round(w.high) })), turnsAt: l.turnsAt === null ? null : round(l.turnsAt), months: l.months === null ? null : round(l.months), freight: round(s.hurtCost * ((l.hurtPer100.compact ?? 0) - (l.hurtPer100.roomy ?? 0)) / 100 - (l.roomyWorth.value ?? 0)), steps: steps[l.size]! });
  return { takenOn: textOf(h.takenOn), settings: s, delivered: all.length, sizes: lines.map(tidy), invoice: { name: bill, lines: c.lines, judged: c.judged, wrong: c.wrong.length, notJudged: why, doubtful: q.doubtful, ask: q.ask.map(a => ({ supplier: a.supplier, size: a.size, rule: a.rule, n: a.parcels.length, slipSaysRule: a.slipSaysRule, dollars: round(a.dollars), hurtDollars: a.hurtDollars === null ? null : round(a.hurtDollars) })) }, monday: { complete: m.complete, newest: m.newest, usual: round(m.usual) } };
}
if (import.meta.main) { writeFileSync(join(import.meta.dirname, 'data.ts'), `// Made by make-data.ts from the exports. A test makes it again and compares.\nexport const DATA = ${JSON.stringify(screenData(), null, 1)} as const;\n`); console.log('demo/data.ts'); }
