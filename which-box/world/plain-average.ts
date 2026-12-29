// The simple way: count what came in for each pack, divide by the parcels, add the freight, take the cheaper one.
// It is what the spreadsheet did. It speaks the language of contract.md and it is the thing to beat.
//   node plain-average.ts decide <data folder> <settings.json>
//   node plain-average.ts check <data folder> <rule.json> <invoice file>
//   node plain-average.ts scorecard <data folder> <rule.json> <week>
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { Check, Decision, Numbers, Pack, Rule, Scorecard, Settings } from './types.ts';

type Row = Record<string, string>;
type Parcel = { id: string; shipped: string; delivered: string; supplier: string; carrier: string; zone: string; size: string; pack: Pack };
const DAY = 86_400_000, cents = (x: number): number => Math.round(x * 100) / 100 + 0;
const fail = (why: string): never => { console.error(why); process.exit(2); };

/** Splits CSV: commas, quotes, and line breaks inside quotes. Stops if one of the columns is not there. */
const sheet = (file: string, ...need: string[]): Row[] => {
  const rows: string[][] = [[]]; let quoted = false, cell = '';
  for (const c of `${readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd()}\n`) {
    if (c === '"') quoted = !quoted;
    else if (!quoted && (c === ',' || c === '\n')) { rows.at(-1)!.push(cell); cell = ''; if (c === '\n') rows.push([]); }
    else cell += c;
  }
  const [head = [], ...lines] = rows.slice(0, -1), missing = need.find(n => !head.includes(n));
  if (missing) fail(`${file} has no column ${missing}`);
  return lines.filter(l => l.length > 1).map(l => Object.fromEntries(head.map((h, i) => [h, l[i] ?? ''])));
};
const json = <T>(file: string): T => JSON.parse(readFileSync(file, 'utf8')) as T;
const digits = (ref = ''): string => ref.match(/\d{6}/)?.[0] ?? '';
const first = (words = ''): string => words.toLowerCase().split(' ')[0]!;
const load = (dir: string): Map<string, Parcel> => new Map(sheet(join(dir, 'parcels.csv'), 'parcel', 'shipped', 'delivered', 'supplier', 'carrier', 'zone', 'size', 'slip_pack').map(r => [digits(r['parcel']), {
  id: digits(r['parcel']), shipped: r['shipped']!, delivered: r['delivered']!, supplier: r['supplier']!, carrier: first(r['carrier']), zone: r['zone']!, size: first(r['size']), pack: r['slip_pack']!.toLowerCase().startsWith('r') ? 'roomy' : 'compact',
}]));
/** All lines of an invoice: which parcel, which sides, how many dollars. */
const invoice = (file: string): { line: string; id: string; sides: number[]; dollars: number }[] => sheet(file, ...readFileSync(file, 'utf8').includes('side_a') ? ['line', 'ref', 'side_a', 'side_b', 'side_c', 'amount_usd'] : ['Item', 'Reference', 'Dimensions', 'Amount']).map(r => 'Dimensions' in r
  ? { line: r['Item']!, id: digits(r['Reference']), sides: r['Dimensions'].split('x').map(parseFloat), dollars: Number(r['Amount']) }
  : { line: r['line'] ?? '', id: digits(r['ref']), sides: ['side_a', 'side_b', 'side_c'].map(k => Number(r[k]) / 2.54), dollars: Number(r['amount_usd']) });
/** Every complaint, every return and every review with three stars or less, by parcel. */
const trouble = (dir: string): Map<string, number> => {
  const count = new Map<string, number>(), add = (id: string): void => { count.set(id, (count.get(id) ?? 0) + 1); };
  for (const r of sheet(join(dir, 'complaints.csv'), 'Order No', 'Message')) add(digits(r['Order No']));
  for (const r of sheet(join(dir, 'returns.csv'), 'parcel', 'words')) add(digits(r['parcel']));
  for (const r of sheet(join(dir, 'reviews.csv'), 'Stars', 'Parcel')) if (Number(r['Stars']) <= 3) add(digits(r['Parcel']));
  return count;
};
const sizesOf = (dir: string): string[] => [...new Set(sheet(join(dir, 'boxes.csv'), 'size', 'pack').map(r => r['size']!))];

// What the contract refuses.
const isDay = (d: unknown): boolean => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
const LIMITS: Record<keyof Settings, (n: number) => boolean> = { hurtCost: n => n >= 0, windowDays: n => Number.isInteger(n) && n >= 1, sureness: n => n >= 0.5 && n < 1, fewestParcels: n => Number.isInteger(n) && n >= 1 };
const checked = (s: Settings | undefined): Settings => {
  if (!s || Object.keys(s).sort().join() !== Object.keys(LIMITS).sort().join()) return fail('settings: one is missing or unknown');
  for (const [k, fine] of Object.entries(LIMITS)) if (typeof s[k as keyof Settings] !== 'number' || !fine(s[k as keyof Settings])) fail(`settings: ${k} makes no sense`);
  return s;
};
const approved = (dir: string, rule: Rule): Rule => {
  checked(rule.settings);
  if (!isDay(rule.from) || !isDay(rule.approvedOn) || rule.from < rule.approvedOn) fail('rule: the days are wrong');
  if (Object.keys(rule.packs ?? {}).sort().join() !== sizesOf(dir).sort().join() || !Object.values(rule.packs).every(p => ['compact', 'roomy', 'undecided'].includes(p))) fail('rule: a size or a pack is wrong');
  if (!sheet(join(dir, 'people.csv'), 'name', 'may_approve', 'since', 'until').some(p => p['name'] === rule.approvedBy && p['may_approve'] === 'yes' && p['since']! <= rule.approvedOn && rule.approvedOn <= (p['until'] || '9999'))) fail(`rule: ${rule.approvedBy || 'nobody'} may not approve it`);
  return rule;
};
/** The Monday of a week like 2027-W03. */
const mondayOf = (week: string, takenOn: string): number => {
  const [year = 0, w = 0] = /^\d{4}-W\d\d$/.test(week) ? week.split('-W').map(Number) : fail(`${week} is not a week`), first = (y: number): number => { const jan4 = Date.UTC(y, 0, 4); return jan4 - (new Date(jan4).getUTCDay() + 6) % 7 * DAY; }, monday = first(year) + (w - 1) * 7 * DAY;
  return w < 1 || monday >= first(year + 1) || monday + 6 * DAY > Date.parse(takenOn) ? fail(`${week} does not exist or is not over`) : monday;
};

const decide = (dir: string, settings: Settings): Decision => {
  const parcels = load(dir), reports = trouble(dir), paid = new Map<string, number>();
  for (const f of readdirSync(join(dir, 'invoices'))) for (const l of invoice(join(dir, 'invoices', f))) paid.set(l.id, l.dollars);
  const about = (size: string, pack: Pack) => {
    const own = [...parcels.values()].filter(p => p.size === size && p.pack === pack), billed = own.filter(p => paid.has(p.id));
    return { n: own.length, hurt: 100 * own.reduce((a, p) => a + (reports.get(p.id) ?? 0), 0) / own.length, freight: billed.reduce((a, p) => a + paid.get(p.id)!, 0) / billed.length };
  };
  return { takenOn: json<{ takenOn: string }>(join(dir, 'export.json')).takenOn, sizes: Object.fromEntries(sizesOf(dir).map(size => {
    const c = about(size, 'compact'), r = about(size, 'roomy');
    if (!c.n || !r.n) return [size, { pack: 'undecided', parcels: { compact: c.n, roomy: r.n }, hurtPer100: { compact: null, roomy: null }, roomyWorth: { value: null, low: null, high: null } }];
    const value = cents(settings.hurtCost * (c.hurt - r.hurt) / 100 - (r.freight - c.freight));
    return [size, { pack: Math.min(c.n, r.n) < settings.fewestParcels ? 'undecided' : value > 0 ? 'roomy' : 'compact', parcels: { compact: c.n, roomy: r.n }, hurtPer100: { compact: cents(c.hurt), roomy: cents(r.hurt) }, roomyWorth: { value, low: value, high: value }, why: 'the cheaper one' }];
  })) };
};

const priceOf = (dir: string) => { const list = sheet(join(dir, 'prices.csv')); return (p: Parcel, pack: Pack): number => Number(list.find(r => first(r['carrier']) === p.carrier && r['size'] === p.size && r['pack'] === pack && r['zone'] === p.zone)?.['dollars'] ?? 0); };
const other = (pack: Pack): Pack => pack === 'roomy' ? 'compact' : 'roomy';

const check = (dir: string, rule: Rule, file: string): Check => {
  const parcels = load(dir), price = priceOf(dir), boxes = sheet(join(dir, 'boxes.csv')), lines = invoice(file), out: Check = { lines: lines.length, judged: 0, wrong: [], cost: 0, saved: 0, notJudged: [] };
  for (const l of lines) {
    const p = parcels.get(l.id), want = p && rule.packs[p.size];
    if (!p || !want) { out.notJudged.push({ line: l.line, parcel: l.id ? `DD-${l.id}` : null, why: p ? 'unknown-size' : 'unknown-parcel' }); continue; }
    if (want === 'undecided') { out.notJudged.push({ line: l.line, parcel: `DD-${l.id}`, why: 'no-rule' }); continue; }
    const box = boxes.find(b => b['size'] === p.size && b['pack'] === want)!, fits = [box['length_in'], box['width_in'], box['height_in']].every((v, i) => Math.abs(Number(v) - l.sides[i]!) <= 1);
    out.judged++;
    if (fits) continue;
    const dollars = cents(price(p, other(want)) - price(p, want));
    out.wrong.push({ parcel: `DD-${p.id}`, supplier: p.supplier, size: p.size, rule: want, packed: other(want), dollars });
    if (dollars > 0) out.cost = cents(out.cost + dollars); else out.saved = cents(out.saved - dollars);
  }
  return out;
};

const scorecard = (dir: string, rule: Rule, week: string): Scorecard => {
  const monday = mondayOf(week, json<{ takenOn: string }>(join(dir, 'export.json')).takenOn), day = (t: number): string => new Date(t).toISOString().slice(0, 10), from = day(monday), to = day(monday + 6 * DAY);
  const reports = trouble(dir), price = priceOf(dir), none = (): Numbers => ({ parcels: 0, compact: 0, roomy: 0, unknown: 0, judged: 0, asTheRule: 0, hurt: 0 }), sum = none(), sizes = Object.fromEntries(sizesOf(dir).map(s => [s, none()])); let freight = 0;
  for (const p of load(dir).values()) {
    const row = sizes[p.size], want = rule.packs[p.size]; if (!row || !want || p.delivered < from || p.delivered > to) continue;
    for (const n of [row, sum]) { n.parcels++; n[p.pack]++; n.hurt += reports.get(p.id) ?? 0; if (want !== 'undecided') { n.judged++; if (p.pack === want) n.asTheRule++; } }
    if (want !== 'undecided' && p.pack !== want) freight += price(p, p.pack) - price(p, want);
  }
  return { week, from, to, complete: true, ...sum, hurtPer100: sum.parcels ? cents(100 * sum.hurt / sum.parcels) : null, hurtDollars: cents(sum.hurt * rule.settings.hurtCost), freightDollars: cents(freight), sizes };
};

const [what = '', dir = '', second = '', third = '', ...more] = process.argv.slice(2);
try {
  const words = process.argv.length - 2;
  if (more.length || words !== { decide: 3, check: 4, scorecard: 4 }[what]) fail('decide <data folder> <settings.json>, check <data folder> <rule.json> <invoice file> or scorecard <data folder> <rule.json> <week>');
  if (!statSync(dir).isDirectory()) fail(`${dir} is not a folder`);
  const out = what === 'decide' ? decide(dir, checked(json<Settings>(second))) : what === 'check' ? check(dir, approved(dir, json<Rule>(second)), third) : scorecard(dir, approved(dir, json<Rule>(second)), third);
  console.log(JSON.stringify(out, null, 2));
} catch (e) { fail((e as Error).message.split('\n')[0]!); }
