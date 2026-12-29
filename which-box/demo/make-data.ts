// Works out everything that the screen shows, from the exports: node demo/make-data.ts. The screen itself has no exports, only these numbers.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Rule } from '../world/types.ts';
import { json, open } from '../src/box.ts';
import { textOf } from '../src/csv.ts';
import { changes, monday, questions, sizeLine } from '../src/pages.ts';
import { hurt, invoice } from '../src/parcels.ts';
import type { Pack, Parcel } from '../src/parcels.ts';
import { check, ripe, settings } from '../src/rule.ts';
import { shown } from '../src/says.ts';
import type { Plain, Screen } from './demo.ts';

const world = join(import.meta.dirname, '..', 'world');
/** Six places are enough for a share of a bath, and keep the file small. */
const tidy = <T>(x: T): T => JSON.parse(JSON.stringify(x, (_, v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v))) as T;
export function screenData(): Screen {
  const h = open(join(world, 'data')), s = settings(json(join(world, 'settings.json'))), lines = h.sizes.map(z => sizeLine(h, z, s)), map = new Map(lines.map(l => [l.size, l])), all = [...h.parcels.values()].filter(p => p.delivered !== null);
  /** The same question, asked more and more carefully: so many hurt baths fewer for each bath that goes roomy, and so much more freight. */
  const plain = (size: string, box: (p: Parcel) => Pack | null, which: (p: Parcel) => boolean, count: (p: Parcel) => number): Plain => {
    const about = (pack: Pack) => { const own = all.filter(p => p.size === size && which(p) && box(p) === pack); return { hurt: own.reduce((n, p) => n + count(p), 0) / own.length, freight: own.reduce((n, p) => n + (h.price(p, pack, h.takenOn) ?? 0), 0) / own.length }; }, c = about('compact'), r = about('roomy');
    return { apart: c.hurt - r.hurt, freight: r.freight - c.freight };
  };
  // The first way counts every report, whatever is in it. For that the texts have to be read again, without their meaning.
  const any = new Map<string, number>(); for (const [file, column] of [['complaints.csv', 2], ['returns.csv', 1]] as const) for (const l of readFileSync(join(world, 'data', file), 'utf8').matchAll(/^[^\n]*$/gm)) { const id = /(\d{6})\D*$/.exec(l[0].split(',')[column] ?? '')?.[1]; if (id) any.set(id, (any.get(id) ?? 0) + 1); }
  const once = (p: Parcel): number => (hurt(p, s.windowDays) ? 1 : 0), steps = Object.fromEntries(h.sizes.map(z => [z, [plain(z, p => p.slip, () => true, p => any.get(p.id) ?? 0), plain(z, p => p.box, () => true, p => any.get(p.id) ?? 0), plain(z, p => p.box, () => true, once), plain(z, p => p.box, p => ripe(h, p, s), once)]]));
  const rule: Rule = { from: '2027-02-01', approvedBy: 'Marguerite Oduya', approvedOn: '2027-01-29', settings: s, packs: Object.fromEntries(lines.map(l => [l.size, shown(l, s.hurtCost, s)?.pack ?? 'undecided'])) }, bill = 'dropwell-2027-02.csv', c = check(h, rule, invoice(bill, readFileSync(join(world, 'data', 'invoices', bill), 'utf8'))), q = questions(h, c, map, s.hurtCost);
  // The numbers of the parcels stay at home.
  return tidy({ takenOn: textOf(h.takenOn), settings: s, sizes: lines, steps, changes: changes(h, s), invoice: { lines: c.lines, judged: c.judged, wrong: c.wrong.length, rest: q.rest, ask: q.ask.map(a => ({ ...a, parcels: a.parcels.map(() => '') })) }, monday: monday(h, rule, map) });
}
if (import.meta.main) { writeFileSync(join(import.meta.dirname, 'data.ts'), `// Made by make-data.ts from the exports. A test makes it again and compares.\nimport type { Screen } from './demo.ts';\nexport const DATA: Screen = ${JSON.stringify(screenData(), null, 1)};\n`); console.log('demo/data.ts'); }
