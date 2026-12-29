// SEALED. My own solution. It has to pass everything in exam.ts.
//
//   node my-way.ts decide <data> <settings.json> | check <data> <rule.json> <invoice> | scorecard <data> <rule.json> <week>
//
// METHOD=model (as is), logit, own, cells, months or direct: six sound ways to compare the packs. All of them have to pass, or the exam is unfair.
// READING=slip, late or both: other readings of the open part that are fine as well (see "loose" below).
// CARELESS=<name>: one thing done badly. The names are in CARELESS below; the whole list is in truth.md.
//
// What each carelessness fails in the exam (54 checks):
//   every-report     39  counts reports, not parcels: example, open-measure, new-3, new-5, new-6, new-8, …
//   any-report       41  every complaint, every return and every review under 4 stars counts: example, open-crow, open-measure, new-4, new-8, measure, …
//   codes            47  topic and reason decide, nobody reads the words: example, new-2, new-4, new-8, money-best, card-hurt, …
//   keywords         43  any word like dent, crack or chip counts: example, open-measure, new-2, new-4, new-8, measure, …
//   no-window        48  reports of any day count: new-8, measure-level, measure-young, set-window, card-hurt, card-money
//   newest           53  parcels of the last 30 days count as if their time were over: measure-young
//   slip             49  believes the packing slip: new-4, counted, money-best, card-numbers, card-money
//   crude            47  compares the two packs as they are: open-robin, open-measure, new-2, new-9, money-best, money-always, …
//   supplier-only    50  fair for the workshop, not for carrier and month: new-2, new-9, money-best, money-always
//   no-season        51  fair for workshop and carrier, not for the month: new-2, money-best, money-always
//   side-order       40  compares length with length: example, open-robin, new-2, new-3, new-4, new-6, …
//   inches           43  takes every number for inches: example, new-5, new-9, measure, counted, set-fewest, …
//   old-prices       48  the first price in the list: example, new-5, money-best, money-always, check-dollars, card-money
//   invoice-average  51  freight is the average of the invoices, by pack: new-5, money-best, money-always
//   certain          38  always takes the cheaper pack: example, decide-form, open-starling, open-goose, new-1, new-2, …
//   shy              36  always undecided: example, decide-form, open-wren, open-robin, open-magpie, open-crow, …
//   too-sure         51  range for 50 percent, whatever the setting says: new-6, range, set-sureness
//   fixed-settings   43  the settings are lines of code: example, decide-form, new-4, new-10, set-cost, set-fewest, …
//   no-fewest        48  forgets fewestParcels: decide-form, new-7, new-9, new-10, set-cost, set-fewest
//   twice            50  counts a parcel once for each line in the list: example, counted, order, same-line-twice
//   anyone           52  does not look who approved, and when: refuse-rule, refuse-approval
//   hasty            53  every week is complete: card-young
//   accuse           50  a line that cannot be read counts as wrong: example, check-accused, check-dollars, check-not-judged
//   always-compact   33  always compact: example, decide-form, open-starling, open-magpie, open-crow, open-heron, …
//   always-roomy     34  always roomy: example, decide-form, open-wren, open-robin, open-starling, open-goose, …
//   first-line       49  takes the first line of a parcel, not the one with the delivery: counted, card-numbers, card-hurt, card-money, order
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

type Pack = 'compact' | 'roomy';
type Settings = { hurtCost: number; windowDays: number; sureness: number; fewestParcels: number };
type Rule = { from: string; approvedBy: string; approvedOn: string; settings: Settings; packs: Record<string, Pack | 'undecided'> };
type Row = Record<string, string>;

let METHOD = process.env['METHOD'] ?? 'model', READING = process.env['READING'] ?? '', careless = process.env['CARELESS'] ?? '';
export const use = (method: string, reading = '', bad = ''): void => { METHOD = method; READING = reading; careless = bad; };
export const CARELESS = ['every-report', 'any-report', 'codes', 'keywords', 'no-window', 'newest', 'slip', 'crude', 'supplier-only', 'no-season', 'side-order', 'inches', 'old-prices', 'invoice-average', 'certain', 'shy', 'too-sure', 'fixed-settings', 'no-fewest', 'twice', 'anyone', 'hasty', 'accuse', 'always-compact', 'always-roomy', 'first-line'];
if (careless && !CARELESS.includes(careless)) throw new Error(`no such carelessness: ${careless}`);

class Refused extends Error {}
const no = (why: string): never => { throw new Refused(why); };
const DAY = 86_400_000, PACKS = ['compact', 'roomy'] as const;
const cents = (x: number): number => Math.round(x * 100) / 100 + 0;

// ---------------------------------------------------------------- reading

const isoDay = (t: string): number | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(t.trim()); if (!m) return null; const d = Date.parse(`${m[0]}T00:00:00Z`); return Number.isNaN(d) || new Date(d).toISOString().slice(0, 10) !== m[0] ? null : d / DAY; };
const usDay = (t: string): number | null => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t.trim()); return m ? isoDay(`${m[3]}-${m[1]!.padStart(2, '0')}-${m[2]!.padStart(2, '0')}`) : null; };
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const wordDay = (t: string): number | null => { const m = /^([A-Za-z]{3})[a-z]* (\d{1,2}), (\d{4})$/.exec(t.trim()), i = MONTHS.indexOf(m?.[1]?.toLowerCase() ?? ''); return m && i >= 0 ? isoDay(`${m[3]}-${String(i + 1).padStart(2, '0')}-${m[2]!.padStart(2, '0')}`) : null; };
const number = (t: string): string | null => /(\d{6})(?!\d)/.exec(t)?.[1] ?? null;
const word = (t: string): string => /[a-z]+/.exec(t.toLowerCase())?.[0] ?? '';

const cellsOf = (text: string): string[][] => {
  const rows: string[][] = []; let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    else if (c === '"' && cell === '') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
};
const read = (file: string): string => { try { return readFileSync(file, 'utf8').replace(/^\uFEFF/, ''); } catch { return no(`cannot read ${file}`); } };
const sheet = (file: string, ...need: string[]): Row[] => {
  const [head, ...rows] = cellsOf(read(file)); if (!head) return no(`${file} is empty`);
  const names = head.map(h => h.trim());
  for (const n of need) if (!names.includes(n)) no(`${file} has no column ${n}`);
  return rows.map(r => Object.fromEntries(names.map((n, i) => [n, (r[i] ?? '').trim()])));
};
const json = (file: string): Record<string, unknown> => { let x: unknown; try { x = JSON.parse(read(file)); } catch (e) { if (e instanceof Refused) throw e; return no(`${file} is not JSON`); } return x && typeof x === 'object' && !Array.isArray(x) ? x as Record<string, unknown> : no(`${file} is not an object`); };

const settingsFrom = (x: unknown, where: string): Settings => {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return no(`${where}: no settings`);
  const s = x as Record<string, unknown>, limits: Record<keyof Settings, (n: number) => boolean> = { hurtCost: n => n >= 0, windowDays: n => Number.isInteger(n) && n >= 1, sureness: n => n >= 0.5 && n < 1, fewestParcels: n => Number.isInteger(n) && n >= 1 };
  for (const k of Object.keys(s)) if (!(k in limits)) no(`${where}: unknown setting ${k}`);
  for (const [k, fine] of Object.entries(limits)) if (typeof s[k] !== 'number' || !Number.isFinite(s[k]) || !fine(s[k])) no(`${where}: ${k} is missing or makes no sense`);
  return careless === 'fixed-settings' ? { hurtCost: 78, windowDays: 30, sureness: 0.9, fewestParcels: 50 } : s as Settings;
};

type Parcel = { id: string; shipped: number; delivered: number | null; supplier: string; carrier: string; zone: string; size: string; slip: Pack | null };
type Line = { id: string; parcel: string | null; sides: number[] | null; amount: number };
const load = (dir: string) => {
  if (!existsSync(dir) || !statSync(dir).isDirectory()) no(`no such folder: ${dir}`);
  const taken = isoDay(String(json(join(dir, 'export.json'))['takenOn'])) ?? no('export.json has no takenOn');
  const boxes = new Map<string, Record<Pack, number[]>>();
  for (const r of sheet(join(dir, 'boxes.csv'), 'size', 'pack', 'length_in', 'width_in', 'height_in')) { const size = word(r['size']!), b = boxes.get(size) ?? { compact: [], roomy: [] }; b[r['pack'] as Pack] = [r['length_in'], r['width_in'], r['height_in']].map(Number); boxes.set(size, b); }
  const prices = new Map<string, { from: number; dollars: number }[]>();
  for (const r of sheet(join(dir, 'prices.csv'), 'carrier', 'size', 'pack', 'zone', 'dollars', 'valid_from')) { const k = [word(r['carrier']!), word(r['size']!), r['pack'], r['zone']].join(); (prices.get(k) ?? prices.set(k, []).get(k)!).push({ from: isoDay(r['valid_from']!)!, dollars: Number(r['dollars']) }); }
  for (const p of prices.values()) p.sort((a, b) => a.from - b.from);
  const price = (x: Parcel, pack: Pack, on: number): number => (prices.get([x.carrier, x.size, pack, x.zone].join()) ?? []).filter(p => p.from <= on).at(careless === 'old-prices' ? 0 : -1)?.dollars ?? 0;

  const parcels = new Map<string, Parcel>(), extra: Parcel[] = [];
  for (const r of sheet(join(dir, 'parcels.csv'), 'parcel', 'shipped', 'delivered', 'supplier', 'carrier', 'zone', 'size', 'slip_pack')) {
    const id = number(r['parcel']!), shipped = isoDay(r['shipped']!); if (!id || shipped === null) continue;
    const slip = r['slip_pack']!.trim().toLowerCase()[0], x: Parcel = { id, shipped, delivered: isoDay(r['delivered']!), supplier: word(r['supplier']!).slice(0, 4), carrier: word(r['carrier']!), zone: r['zone']!.trim(), size: word(r['size']!), slip: slip === 'c' ? 'compact' : slip === 'r' ? 'roomy' : null };
    if (careless === 'first-line') { if (!parcels.has(id)) parcels.set(id, x); continue; }
    if (parcels.get(id)?.delivered == null) { if (parcels.has(id)) extra.push(x); parcels.set(id, x.delivered === null ? parcels.get(id) ?? x : x); } else extra.push(x);
  }
  const names = new Map(sheet(join(dir, 'habit.csv'), 'supplier').map(r => [word(r['supplier']!).slice(0, 4), r['supplier']!.trim()]));
  return { dir, taken, boxes, price, parcels, extra, names };
};
type Data = ReturnType<typeof load>;

const readInvoice = (file: string): Line[] => {
  const rows = cellsOf(read(file)), head = (rows[0] ?? []).map(h => h.trim());
  if (head.includes('Dimensions')) return sheet(file, 'Item', 'Reference', 'Dimensions', 'Amount').map(r => {
    const s = (r['Dimensions']!.match(/\d+(\.\d+)?/g) ?? []).map(Number);
    return { id: r['Item']!.trim(), parcel: number(r['Reference']!), sides: s.length === 3 && s.every(v => v > 0) ? s : null, amount: Number(r['Amount']) };
  });
  if (head.includes('side_a')) return sheet(file, 'line', 'ref', 'side_a', 'side_b', 'side_c', 'unit', 'amount_usd').map(r => {
    const per = careless === 'inches' ? 1 : { cm: 2.54, mm: 25.4, in: 1 }[r['unit']!.trim().toLowerCase()] ?? NaN, s = ['side_a', 'side_b', 'side_c'].map(k => r[k]!.trim() === '' ? NaN : Number(r[k]) / per);
    return { id: r['line']!.trim(), parcel: number(r['ref']!), sides: s.every(v => v > 0) ? s : null, amount: Number(r['amount_usd']) };
  });
  return no(`${file} is not an invoice of a carrier that we know`);
};
const fits = (sides: number[], box: number[]): boolean => { const order = (xs: number[]): number[] => careless === 'side-order' ? xs : [...xs].sort((a, b) => a - b), a = order(sides), b = order(box); return a.every((v, i) => Math.abs(v - b[i]!) <= 1 + 1e-9); };
const packOf = (d: Data, size: string, sides: number[]): Pack | null => { const box = d.boxes.get(size); return box ? PACKS.find(p => fits(sides, box[p])) ?? null : null; };

/** The pack each parcel really went out in, from all invoices. Unknown if nobody measured it, or if two lines disagree. */
const measured = (d: Data, fallBack = false): { pack: Map<string, Pack>; paid: Map<string, number> } => {
  const seen = new Map<string, Set<Pack>>(), paid = new Map<string, number>(), dir = join(d.dir, 'invoices'); if (!existsSync(dir)) no('no folder invoices');
  for (const f of readdirSync(dir).filter(f => f.endsWith('.csv')).sort()) for (const l of readInvoice(join(dir, f))) {
    const x = l.parcel && d.parcels.get(l.parcel); if (!x) continue;
    paid.set(x.id, l.amount);
    const p = l.sides && packOf(d, x.size, l.sides); if (p) (seen.get(x.id) ?? seen.set(x.id, new Set()).get(x.id)!).add(p);
  }
  const pack = new Map<string, Pack>();
  for (const [id, s] of seen) if (s.size === 1) pack.set(id, [...s][0]!);
  if (careless === 'slip') for (const x of d.parcels.values()) if (x.slip) pack.set(x.id, x.slip); else pack.delete(x.id);
  if (fallBack && (READING === 'slip' || READING === 'both')) for (const x of d.parcels.values()) if (x.slip && !pack.has(x.id)) pack.set(x.id, x.slip);
  return { pack, paid };
};

/** Did the bath arrive hurt? true, false, or null when the words say nothing. */
export const wordsSay = (text: string): boolean | null => {
  const t = text.toLowerCase().replace(/\s+/g, ' ').trim(); if (/^(-|n\/a)?$/.test(t.replace(/ ?my number is \d+\.$/, ''))) return null;
  if (careless === 'keywords') return /bent|dent|crack|chip|broken|smash|crush|squash/.test(t);
  if (/lawn mower|frost|my son|squirrel/.test(t)) return false;                                          // later, at home
  if (/bath is fine|bath perfect/.test(t)) return false;                                                 // only the box
  if (/^(hi, |hello, )?"?(does|what do i do|can i)\b/.test(t)) return false;                             // a question
  if (/crack of dawn|bent over backwards|back is broken|broke your promise|not a dent|no cracks|afraid it would/.test(t)) return false;
  return /\b(bent|dent|dented|crack|cracked|craked|chip|chipped|broken|smashed|crushed|squashed|snapped|hole)\b|in two pieces|not round|not stand straight/.test(t);
};
/** Per parcel, the days on which somebody reported a hurt bath. */
const reports = (d: Data): Map<string, number[]> => {
  const days = new Map<string, number[]>(), add = (ref: string, on: number | null, text: string, code: boolean, stars = 5): void => {
    const id = number(ref); if (!id || on === null || !d.parcels.has(id)) return;
    const yes = careless === 'any-report' ? code || text.trim().length > 3 && stars < 4 : careless === 'codes' ? code || stars < 3 : wordsSay(text) ?? code;
    if (yes) (days.get(id) ?? days.set(id, []).get(id)!).push(on);
  };
  for (const r of sheet(join(d.dir, 'complaints.csv'), 'Opened', 'Order No', 'Topic', 'Message')) add(r['Order No']!, usDay(r['Opened']!), r['Message']!, careless === 'any-report' ? true : r['Topic']!.trim().toLowerCase() === 'damage');
  for (const r of sheet(join(d.dir, 'returns.csv'), 'parcel', 'registered', 'reason', 'words')) add(r['parcel']!, isoDay(r['registered']!), r['words']!, careless === 'any-report' ? true : r['reason']!.trim().toUpperCase() === 'DAMAGED');
  for (const r of sheet(join(d.dir, 'reviews.csv'), 'Posted', 'Stars', 'Parcel', 'Review')) add(r['Parcel']!, wordDay(r['Posted']!), r['Review']!, false, Number(r['Stars']));
  return days;
};
const inWindow = (x: Parcel, days: number[] | undefined, window: number): number => x.delivered === null || !days ? 0 : days.filter(on => on >= x.delivered! && (careless === 'no-window' || on <= x.delivered! + window)).length;

// ---------------------------------------------------------------- comparing

/** The normal quantile (Acklam). */
const quantile = (p: number): number => { let lo = -9, hi = 9; const cdf = (x: number): number => { const t = 1 / (1 + 0.2316419 * Math.abs(x)), y = 0.39894228 * Math.exp(-x * x / 2) * t * (0.31938153 + t * (-0.356563782 + t * (1.781477937 + t * (-1.821255978 + t * 1.330274429)))); return x > 0 ? 1 - y : y; }; for (let i = 0; i < 60; i++) { const m = (lo + hi) / 2; if (cdf(m) < p) lo = m; else hi = m; } return (lo + hi) / 2; };
const solve = (A: number[][], b: number[]): number[] => { const n = b.length, M = A.map((r, i) => [...r, b[i]!]); for (let i = 0; i < n; i++) { let p = i; for (let k = i + 1; k < n; k++) if (Math.abs(M[k]![i]!) > Math.abs(M[p]![i]!)) p = k; [M[i], M[p]] = [M[p]!, M[i]!]; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k]![i]! / M[i]![i]!; if (f) for (let j = i; j <= n; j++) M[k]![j]! -= f * M[i]![j]!; } } return M.map((r, i) => r[n]! / r[i]!); };

type One = { size: string; pack: Pack; s: string; c: string; m: string; hurt: number };
type Compared = { rate: Record<Pack, number>; difference: number; error: number };
const monthOf = (d: number): string => new Date(d * DAY).toISOString().slice(5, 7);

/** One model for all sizes: a rate for each size and pack, times factors for supplier, carrier and month. */
const model = (all: One[], logit: boolean): (size: string) => Compared => {
  const names = new Map<string, number>(), col = (k: string): number => names.get(k) ?? names.set(k, names.size).get(k)!;
  const base = (k: 's' | 'c' | 'm'): string => [...Map.groupBy(all, x => x[k])].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]))[0]?.[0] ?? '';
  const bases = { s: base('s'), c: base('c'), m: base('m') }, side = (x: Pick<One, 's' | 'c' | 'm'>): number[] => (['s', 'c', 'm'] as const).flatMap(k => x[k] === bases[k] ? [] : [col(`${k}:${x[k]}`)]);
  const groups = [...Map.groupBy([...all], x => [x.size, x.pack, x.s, x.c, x.m].join()).entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([, xs]) => ({ cols: [col(`${xs[0]!.size}/${xs[0]!.pack}`), ...side(xs[0]!)], n: xs.length, y: xs.reduce((a, x) => a + x.hurt, 0) }));
  const k = names.size, beta = Array.from({ length: k }, () => 0), isBase = [...names.keys()].map(n => n.includes('/')), ridge = isBase.map(b => b ? 0.05 : 0.5);
  for (const [n, i] of names) if (isBase[i]) { const [size, pack] = n.split('/'), xs = all.filter(x => x.size === size && x.pack === pack), r = (xs.reduce((a, x) => a + x.hurt, 0) + 0.3) / (xs.length + 5); beta[i] = logit ? Math.log(r / (1 - r)) : Math.log(r); }
  const centre = [...beta], link = (e: number): number => logit ? 1 / (1 + Math.exp(-e)) : Math.exp(e);
  let H: number[][] = [];
  for (let round = 0; round < 25; round++) {
    const g = beta.map((b, i) => -ridge[i]! * (b - (isBase[i] ? centre[i]! : 0))); H = beta.map((_, i) => beta.map((__, j) => i === j ? ridge[i]! : 0));
    for (const q of groups) { const mu = link(q.cols.reduce((a, c) => a + beta[c]!, 0)), v = q.n * (logit ? mu * (1 - mu) : mu); for (const a of q.cols) { g[a]! += q.y - q.n * mu; for (const b of q.cols) H[a]![b]! += v; } }
    const step = solve(H, g); step.forEach((d, i) => { beta[i]! += Math.max(-1, Math.min(1, d)); }); if (Math.max(...step.map(Math.abs)) < 1e-10) break;
  }
  return size => {
    const own = all.filter(x => x.size === size), rate = { compact: 0, roomy: 0 }, grad = beta.map(() => 0);
    for (const [cell, xs] of Map.groupBy(own, x => [x.s, x.c, x.m].join())) { void cell; for (const p of PACKS) { const cols = [col(`${size}/${p}`), ...side(xs[0]!)], mu = link(cols.reduce((a, c) => a + (beta[c] ?? 0), 0)), w = xs.length / own.length, dm = logit ? mu * (1 - mu) : mu; rate[p] += w * mu; for (const c of cols) if (c < k) grad[c]! += (p === 'compact' ? 1 : -1) * w * dm; } }
    const x = solve(H, grad); return { rate, difference: rate.compact - rate.roomy, error: Math.sqrt(grad.reduce((a, g, i) => a + g * x[i]!, 0)) };
  };
};
/** Each size alone, compared inside small groups that had the same work (Mantel and Haenszel). */
const cells = (all: One[], key: (x: One) => string) => (size: string): Compared => {
  const own = all.filter(x => x.size === size), n = own.length, r = own.reduce((a, x) => a + x.hurt, 0) / n; let sum = 0, d = 0, v = 0;
  for (const xs of Map.groupBy(own, key).values()) {
    const c = xs.filter(x => x.pack === 'compact'), o = xs.filter(x => x.pack === 'roomy'), nc = c.length, no = o.length; if (!nc || !no) continue;
    const a = c.reduce((t, x) => t + x.hurt, 0), b = o.reduce((t, x) => t + x.hurt, 0), w = nc * no / (nc + no);
    sum += w; d += w * (a / nc - b / no); v += (Math.max(0, a * (nc - a)) * no ** 3 + Math.max(0, b * (no - b)) * nc ** 3) / (nc * no * (nc + no) ** 2); // Greenland and Robins
  }
  const difference = sum ? d / sum : 0, error = sum ? Math.sqrt(v) / sum : Infinity, roomy = own.filter(x => x.pack === 'roomy').length / n;
  return { rate: { compact: r + roomy * difference, roomy: r - (1 - roomy) * difference }, difference, error };
};
/** Each size alone, a plain rate in each small group, weighted with all parcels of the group. Groups with one pack only are left out. */
const direct = (all: One[], key: (x: One) => string) => (size: string): Compared => {
  const own = all.filter(x => x.size === size), groups = [...Map.groupBy(own, key).values()].map(xs => PACKS.map(p => xs.filter(x => x.pack === p))).filter(g => g[0]!.length && g[1]!.length), total = groups.reduce((a, g) => a + g[0]!.length + g[1]!.length, 0), rate = { compact: 0, roomy: 0 }; let v = 0;
  for (const g of groups) PACKS.forEach((p, i) => { const xs = g[i]!, w = (g[0]!.length + g[1]!.length) / total, y = xs.reduce((a, x) => a + x.hurt, 0), soft = (y + 0.5) / (xs.length + 1); rate[p] += w * y / xs.length; v += w * w * Math.max(0, soft * (1 - soft)) / xs.length; });
  return { rate, difference: rate.compact - rate.roomy, error: total ? Math.sqrt(v) : Infinity };
};
const compare = (all: One[]): (size: string) => Compared => {
  const quarter = (m: string): number => Math.floor(Number(m) % 12 / 3);
  if (careless === 'crude') return cells(all, () => '');
  if (careless === 'supplier-only') return cells(all, x => x.s);
  if (careless === 'no-season') return cells(all, x => `${x.s}|${x.c}`);
  if (METHOD === 'own') return size => model(all.filter(x => x.size === size), true)(size);
  if (METHOD === 'direct') return direct(all, x => `${x.s}|${x.c}|${quarter(x.m)}`);
  return METHOD === 'cells' ? cells(all, x => `${x.s}|${x.c}|${quarter(x.m)}`) : METHOD === 'months' ? cells(all, x => `${x.s}|${x.c}|${x.m}`) : model(all, METHOD === 'logit');
};

// ---------------------------------------------------------------- the three commands

const decide = (d: Data, set: Settings): unknown => {
  const { pack, paid } = measured(d, true), days = reports(d), late = READING === 'late' || READING === 'both', counted: (One & { x: Parcel; weight: number })[] = [];
  const gone: number[] = []; for (const x of d.parcels.values()) if (x.delivered !== null && d.taken - x.delivered >= set.windowDays && inWindow(x, days.get(x.id), set.windowDays)) gone.push(Math.min(...days.get(x.id)!) - x.delivered);
  const heard = (age: number): number => age >= set.windowDays ? 1 : gone.filter(g => g <= age).length / Math.max(1, gone.length);
  for (const x of [...d.parcels.values(), ...careless === 'twice' ? d.extra : []]) {
    const p = pack.get(x.id); if (!p || x.delivered === null || !d.boxes.has(x.size)) continue;
    const age = d.taken - x.delivered; if (careless !== 'newest' && age < (late ? 10 : set.windowDays)) continue;
    const n = inWindow(x, days.get(x.id), set.windowDays), share = late ? heard(age) : 1;
    counted.push({ x, size: x.size, pack: p, s: x.supplier, c: x.carrier, m: monthOf(x.shipped), hurt: (careless === 'every-report' ? n : Math.min(1, n)) / share, weight: 1 });
  }
  counted.sort((a, b) => a.x.id.localeCompare(b.x.id));
  const at = compare(counted), z = quantile((1 + (careless === 'too-sure' ? 0.5 : set.sureness)) / 2), sizes: Record<string, unknown> = {};
  for (const size of d.boxes.keys()) {
    const own = counted.filter(c => c.size === size), n = { compact: own.filter(c => c.pack === 'compact').length, roomy: own.filter(c => c.pack === 'roomy').length };
    if (!n.compact || !n.roomy) { sizes[size] = { pack: careless.startsWith('always') ? careless.slice(7) : 'undecided', parcels: n, hurtPer100: { compact: null, roomy: null }, roomyWorth: { value: null, low: null, high: null }, why: 'nothing to compare' }; continue; }
    const got = at(size), mean = (xs: typeof own, f: (x: Parcel) => number): number => xs.reduce((a, c) => a + f(c.x), 0) / xs.length;
    const freight = careless === 'invoice-average' ? mean(own.filter(c => c.pack === 'roomy'), x => paid.get(x.id) ?? 0) - mean(own.filter(c => c.pack === 'compact'), x => paid.get(x.id) ?? 0) : mean(own, x => d.price(x, 'roomy', d.taken) - d.price(x, 'compact', d.taken));
    const value = set.hurtCost * got.difference - freight, wide = Math.min(1e6, z * set.hurtCost * got.error), low = value - wide, high = value + wide, few = careless !== 'no-fewest' && Math.min(n.compact, n.roomy) < set.fewestParcels;
    const said = careless === 'always-compact' ? 'compact' : careless === 'always-roomy' ? 'roomy' : careless === 'shy' ? 'undecided' : careless === 'certain' ? value > 0 ? 'roomy' : 'compact' : few ? 'undecided' : low > 0 ? 'roomy' : high < 0 ? 'compact' : 'undecided';
    sizes[size] = { pack: said, parcels: n, hurtPer100: { compact: cents(100 * Math.max(0, got.rate.compact)), roomy: cents(100 * Math.max(0, got.rate.roomy)) }, roomyWorth: { value: cents(value), low: cents(low), high: cents(high) }, why: few ? 'too few parcels' : said === 'undecided' ? 'zero is between low and high' : 'zero is outside' };
  }
  return { takenOn: new Date(d.taken * DAY).toISOString().slice(0, 10), sizes };
};

const readRule = (d: Data, file: string): Rule => {
  const r = json(file), from = isoDay(String(r['from'])), on = isoDay(String(r['approvedOn'])), who = String(r['approvedBy'] ?? '');
  if (from === null || on === null) return no('the rule has no from or no approvedOn');
  if (careless !== 'anyone') {
    if (from < on) no('the rule begins before it was approved');
    const may = sheet(join(d.dir, 'people.csv'), 'name', 'may_approve', 'since', 'until').some(p => p['name'] === who && p['may_approve']!.trim() === 'yes' && (isoDay(p['since']!) ?? -Infinity) <= on && on <= (isoDay(p['until']!) ?? Infinity));
    if (!may) no(`${who || 'nobody'} may not approve a rule on ${r['approvedOn']}`);
  }
  const settings = settingsFrom(r['settings'], 'the rule'), packs = r['packs'] as Record<string, Pack | 'undecided'>;
  if (!packs || typeof packs !== 'object') no('the rule has no packs');
  for (const s of d.boxes.keys()) if (!['compact', 'roomy', 'undecided'].includes(packs[s]!)) no(`the rule says nothing about ${s}`);
  for (const s of Object.keys(packs)) if (!d.boxes.has(s)) no(`the rule names ${s}, which is not a size`);
  return { from: String(r['from']), approvedBy: who, approvedOn: String(r['approvedOn']), settings, packs };
};

const check = (d: Data, rule: Rule, file: string): unknown => {
  const lines = readInvoice(file), from = isoDay(rule.from)!, notJudged: { line: string; parcel: string | null; why: string }[] = [], good = new Map<string, { line: Line; pack: Pack }[]>();
  for (const l of lines) {
    const x = l.parcel ? d.parcels.get(l.parcel) : undefined, skip = (why: string): void => { if (careless === 'accuse' && x && /box$/.test(why)) { good.set(x.id, [{ line: l, pack: rule.packs[x.size] === 'roomy' ? 'compact' : 'roomy' }]); return; } notJudged.push({ line: l.id, parcel: l.parcel && `DD-${l.parcel}`, why }); };
    if (!x) { skip('unknown-parcel'); continue; }
    if (!d.boxes.has(x.size)) { skip('unknown-size'); continue; }
    if (x.shipped < from) { skip('before-rule'); continue; }
    if (rule.packs[x.size] === 'undecided') { skip('no-rule'); continue; }
    if (!l.sides) { skip('no-box'); continue; }
    const pack = packOf(d, x.size, l.sides); if (!pack) { skip('other-box'); continue; }
    (good.get(x.id) ?? good.set(x.id, []).get(x.id)!).push({ line: l, pack });
  }
  const wrong: unknown[] = []; let judged = 0, cost = 0, saved = 0;
  for (const [id, seen] of [...good].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (new Set(seen.map(s => s.pack)).size > 1) { for (const s of seen) notJudged.push({ line: s.line.id, parcel: `DD-${id}`, why: 'two-boxes' }); continue; }
    judged++; const x = d.parcels.get(id)!, packed = seen[0]!.pack, want = rule.packs[x.size] as Pack; if (packed === want) continue;
    const dollars = cents(d.price(x, packed, x.shipped) - d.price(x, want, x.shipped)); if (dollars > 0) cost += dollars; else saved -= dollars;
    wrong.push({ parcel: `DD-${id}`, supplier: d.names.get(x.supplier) ?? null, size: x.size, rule: want, packed, dollars });
  }
  return { lines: lines.length, judged, wrong, cost: cents(cost), saved: cents(saved), notJudged: notJudged.sort((a, b) => a.line.localeCompare(b.line)) };
};

const mondayOf = (week: string): number => {
  const m = /^(\d{4})-W(\d\d)$/.exec(week); if (!m) return no(`${week} is not a week`);
  const jan4 = isoDay(`${m[1]}-01-04`)!, monday = (y: number): number => y - (new Date(y * DAY).getUTCDay() + 6) % 7, start = monday(jan4) + 7 * (Number(m[2]) - 1), next = monday(isoDay(`${String(Number(m[1]) + 1).padStart(4, '0')}-01-04`)!);
  return m[2] === '00' || start >= next ? no(`there is no week ${week}`) : start;
};
const scorecard = (d: Data, rule: Rule, week: string): unknown => {
  const from = mondayOf(week), to = from + 6, begin = isoDay(rule.from)!; if (to > d.taken) no(`${week} is not over yet in this export`);
  const { pack } = measured(d), days = reports(d), blank = () => ({ parcels: 0, compact: 0, roomy: 0, unknown: 0, judged: 0, asTheRule: 0, hurt: 0 }), sizes = new Map([...d.boxes.keys()].map(s => [s, blank()])), sum = blank(); let freight = 0;
  for (const x of d.parcels.values()) {
    const row = sizes.get(x.size); if (!row || x.delivered === null || x.delivered < from || x.delivered > to) continue;
    const p = pack.get(x.id), want = rule.packs[x.size]!, judged = p && x.shipped >= begin && want !== 'undecided', hurt = inWindow(x, days.get(x.id), rule.settings.windowDays);
    for (const t of [row, sum]) { t.parcels++; t[p ?? 'unknown']++; if (judged) { t.judged++; if (p === want) t.asTheRule++; } t.hurt += careless === 'every-report' ? hurt : Math.min(1, hurt); }
    if (judged && p !== want) freight += d.price(x, p, x.shipped) - d.price(x, want as Pack, x.shipped);
  }
  const name = (t: number): string => new Date(t * DAY).toISOString().slice(0, 10);
  return { week, from: name(from), to: name(to), complete: careless === 'hasty' || to + rule.settings.windowDays <= d.taken, ...sum, hurtPer100: sum.parcels ? cents(100 * sum.hurt / sum.parcels) : null, hurtDollars: cents(sum.hurt * rule.settings.hurtCost), freightDollars: cents(freight), sizes: Object.fromEntries(sizes) };
};

export const main = (args: string[]): unknown => {
  const [what, dir, second, third] = args;
  if (what === 'decide' && args.length === 3) { const d = load(dir!); return decide(d, settingsFrom(json(second!), 'the settings')); }
  if (what === 'check' && args.length === 4) { const d = load(dir!); return check(d, readRule(d, second!), third!); }
  if (what === 'scorecard' && args.length === 4) { const d = load(dir!); return scorecard(d, readRule(d, second!), third!); }
  return no('decide <data folder> <settings.json> | check <data folder> <rule.json> <invoice file> | scorecard <data folder> <rule.json> <week>');
};
if (process.argv[1]?.endsWith('my-way.ts')) try { console.log(JSON.stringify(main(process.argv.slice(2)), null, 1)); } catch (e) { if (!(e instanceof Refused)) throw e; console.error(e.message.replaceAll('\n', ' ')); process.exitCode = 2; }
