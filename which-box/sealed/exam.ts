// SEALED. The exam.   node exam.ts <path of world/> <solution.ts>
// One line for each check: pass or FAIL, a short name, one sentence. The last line is only the count.
// WHY=1 says under each FAIL what was seen. That gives the truth away, so the builder must not read it.
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { NEW, OPEN, SIZES, TAKEN, build, day, dice, iso, price, truthOf, write } from './make-data.ts';
import type { Built, InvoiceLine, Pack, Parcel, Settings, Size, SizeTruth } from './make-data.ts';

const [worldArg, solutionArg] = process.argv.slice(2);
if (!worldArg || !solutionArg || !existsSync(solutionArg) || !existsSync(join(worldArg, 'data'))) { console.error('node exam.ts <path of world/> <solution.ts>'); process.exit(2); }
const world = resolve(worldArg), solution = resolve(solutionArg), base = mkdtempSync(join(tmpdir(), 'which-box-exam-')), began = Date.now();
process.on('exit', () => rmSync(base, { recursive: true, force: true }));

// ---------------------------------------------------------------- running the solution, four at a time

type Run = { code: number | null; out: string; err: string; ms: number; args: string[] };
let free = 4; const queue: (() => void)[] = [], runs: Run[] = [];
const run = async (...args: string[]): Promise<Run> => {
  if (free > 0) free--; else await new Promise<void>(go => queue.push(go));
  const from = Date.now();
  const r = await new Promise<Run>(done => { execFile(process.execPath, [solution, ...args], { cwd: base, timeout: 40_000, maxBuffer: 64e6, env: { ...process.env, NODE_NO_WARNINGS: '1' } }, (e, out, err) => { const code = (e as { code?: unknown } | null)?.code; done({ code: e ? typeof code === 'number' ? code : null : 0, out, err, ms: Date.now() - from, args }); }); });
  runs.push(r); const next = queue.shift(); if (next) next(); else free++;
  return r;
};
type Any = Record<string, any>; // eslint-disable-line
const answer = async (...args: string[]): Promise<Any | null> => { const r = await run(...args); if (r.code !== 0) return null; try { const x: unknown = JSON.parse(r.out); return x && typeof x === 'object' && !Array.isArray(x) ? x as Any : null; } catch { return null; } };
let made = 0; const file = (x: unknown, name = 'x.json'): string => { const f = join(base, `${++made}-${name}`); writeFileSync(f, typeof x === 'string' ? x : JSON.stringify(x)); return f; };

// ---------------------------------------------------------------- the checks

const results: { ok: boolean; name: string; what: string; why: string[] }[] = [];
const check = (name: string, what: string, why: string[]): void => { results.push({ ok: !why.length, name, what, why }); };
const near = (a: unknown, b: number, room = 0.021): boolean => typeof a === 'number' && Number.isFinite(a) && Math.abs(a - b) <= room;
const PACKS = ['compact', 'roomy'] as const;

type Said = { pack: string; parcels: Record<Pack, number>; hurtPer100: Record<Pack, number | null>; roomyWorth: { value: number | null; low: number | null; high: number | null } };
const size = (x: Any | null, s: Size): Said | null => { const d = x?.['sizes']?.[s] as Said | undefined; return d && typeof d === 'object' && d.parcels && d.hurtPer100 && d.roomyWorth ? d : null; };
/** Which sizes got a pack that is not right, and what was said instead. */
const wrongPacks = (x: Any | null, truth: Record<Size, SizeTruth>): string[] => SIZES.flatMap(s => { const said = size(x, s)?.pack; return truth[s].right.includes(said as Pack) ? [] : [`${s}: ${said}, right is ${truth[s].right.join(' or ')} (worth ${truth[s].worth.toFixed(2)} +- ${truth[s].error.toFixed(2)})`]; });
/** Is it a decision as the contract wants it? */
const badForm = (x: Any | null, set: Settings): string[] => !x ? ['no answer'] : [
  ...x['takenOn'] === TAKEN ? [] : ['takenOn'], ...Object.keys(x['sizes'] ?? {}).sort().join() === [...SIZES].sort().join() ? [] : ['not the sizes of boxes.csv'],
  ...SIZES.flatMap(s => {
    const d = size(x, s); if (!d) return [`${s}: a field is missing`];
    const { value: v, low, high } = d.roomyWorth, n = Math.min(d.parcels.compact, d.parcels.roomy), out: string[] = [];
    if (!PACKS.every(p => Number.isInteger(d.parcels[p]) && d.parcels[p] >= 0)) out.push(`${s}: parcels`);
    if (!['compact', 'roomy', 'undecided'].includes(d.pack)) out.push(`${s}: ${d.pack}`);
    const all = [v, low, high, d.hurtPer100.compact, d.hurtPer100.roomy];
    if (all.some(a => a !== null && (typeof a !== 'number' || !Number.isFinite(a)))) out.push(`${s}: no number`);
    else if (v !== null && low !== null && high !== null) { if (low > v + 0.011 || v > high + 0.011) out.push(`${s}: value is not between low and high`); const says = n < set.fewestParcels ? 'undecided' : low > 0 ? 'roomy' : high < 0 ? 'compact' : 'undecided'; if (says !== d.pack && Math.min(Math.abs(low), Math.abs(high)) > 0.011) out.push(`${s}: says ${d.pack}, its numbers say ${says}`); }
    else if (d.pack !== 'undecided') out.push(`${s}: ${d.pack} without numbers`);
    return out;
  })];
/** Enough parcels of both packs, and at least a few that can be compared. */
const known = (t: SizeTruth, fewest: number): boolean => Math.min(t.strict.compact, t.strict.roomy) >= fewest && Number.isFinite(t.error);
/** Rates that are too far from the true ones. */
const farRates = (x: Any | null, t: Record<Size, SizeTruth>, fewest: number): string[] => SIZES.flatMap(s => !known(t[s], fewest) ? [] : PACKS.flatMap(p => { const q = t[s].hurtPer100[p], got = size(x, s)?.hurtPer100[p]; return near(got, q, 1 + 3.5 * Math.sqrt(q * (100 - q) / t[s].strict[p])) ? [] : [`${s} ${p}: ${got}, true ${q.toFixed(1)}`]; }));
/** All rates of a folder against the true ones: 1 is right. */
const level = (pairs: { x: Any | null; t: Record<Size, SizeTruth>; fewest: number }[]): number => { let a = 0, b = 0; for (const { x, t, fewest } of pairs) for (const s of SIZES) if (known(t[s], fewest)) for (const p of PACKS) { a += Number(size(x, s)?.hurtPer100[p] ?? NaN) * t[s].strict[p]; b += t[s].hurtPer100[p] * t[s].strict[p]; } return a / b; };
const badCounts = (x: Any | null, t: Record<Size, SizeTruth>): string[] => SIZES.flatMap(s => PACKS.flatMap(p => { const got = size(x, s)?.parcels[p] ?? NaN, lo = t[s].strict[p], hi = t[s].loose[p]; return got >= lo * 0.98 - 2 && got <= Math.max(lo, hi) * 1.02 + 2 ? [] : [`${s} ${p}: ${got}, between ${lo} and ${hi}`]; }));
const sameDecision = (a: Any | null, b: Any | null): string[] => !a || !b ? ['no answer'] : SIZES.flatMap(s => { const x = size(a, s), y = size(b, s); if (!x || !y) return [`${s}: missing`]; const nums = (d: Said): (number | null)[] => [d.parcels.compact, d.parcels.roomy, d.hurtPer100.compact, d.hurtPer100.roomy, d.roomyWorth.value, d.roomyWorth.low, d.roomyWorth.high], u = nums(x), v = nums(y); return x.pack === y.pack && u.every((n, i) => n === v[i] || n !== null && near(v[i], n, 0.03)) ? [] : [`${s}: ${x.pack} ${u.join()} and ${y.pack} ${v.join()}`]; });

// ---------------------------------------------------------------- what is right for check and scorecard

type Rule = { from: string; approvedBy: string; approvedOn: string; settings: Settings; packs: Record<string, string> };
const NAMES = { grumley: 'Grumley Enamel', 'slow river': 'Slow River Tin' };
type Expected = { lines: number; judged: number; wrong: Map<string, { supplier: string | null; size: string; rule: string; packed: string; dollars: number }>; cost: number; saved: number; notJudged: string[] };
const rightCheck = (b: Built, rule: Rule, lines: InvoiceLine[]): Expected => {
  const parcels = new Map(b.parcels.map(x => [x.id, x])), notJudged: string[] = [], seen = new Map<number, InvoiceLine[]>(), out: Expected = { lines: lines.length, judged: 0, wrong: new Map(), cost: 0, saved: 0, notJudged };
  for (const l of lines) {
    const no = (why: string): void => { notJudged.push(`${l.id} ${l.parcel === null ? null : `DD-${l.parcel}`} ${why}`); }, x = l.parcel === null ? undefined : parcels.get(l.parcel);
    if (l.parcel !== null && b.ostrich.has(l.parcel)) no('unknown-size'); else if (!x) no('unknown-parcel'); else if (x.shipped < day(rule.from)) no('before-rule'); else if (rule.packs[x.size] === 'undecided') no('no-rule');
    else if (l.box === 'none') no('no-box'); else if (l.box === 'other') no('other-box'); else seen.set(x.id, [...seen.get(x.id) ?? [], l]);
  }
  for (const [id, ls] of seen) {
    if (new Set(ls.map(l => l.box)).size > 1) { for (const l of ls) notJudged.push(`${l.id} DD-${id} two-boxes`); continue; }
    out.judged++; const x = parcels.get(id)!, packed = ls[0]!.box as Pack, want = rule.packs[x.size] as Pack; if (packed === want) continue;
    const dollars = price(b.spec, x.size, packed, x.carrier, x.zone, x.shipped) - price(b.spec, x.size, want, x.carrier, x.zone, x.shipped);
    if (dollars > 0) out.cost += dollars; else out.saved -= dollars;
    out.wrong.set(`DD-${id}`, { supplier: x.named ? NAMES[x.supplier] : null, size: x.size, rule: want, packed, dollars });
  }
  return out;
};
const COUNTS = ['parcels', 'compact', 'roomy', 'unknown', 'judged', 'asTheRule'] as const;
const rightCard = (b: Built, rule: Rule, monday: string): { total: Record<string, number>; sizes: Record<string, Record<string, number>>; freight: number } => {
  const from = day(monday), blank = (): Record<string, number> => ({ parcels: 0, compact: 0, roomy: 0, unknown: 0, judged: 0, asTheRule: 0, hurt: 0 }), total = blank(), sizes: Record<string, Record<string, number>> = Object.fromEntries(SIZES.map(s => [s, blank()])); let freight = 0;
  for (const x of b.parcels) {
    if (x.delivered === null || x.delivered < from || x.delivered > from + 6) continue;
    const want = rule.packs[x.size]!, judged = x.seen && want !== 'undecided' && x.shipped >= day(rule.from), hurt = x.hurt && x.first <= day(TAKEN) && x.first - x.delivered <= rule.settings.windowDays;
    for (const t of [total, sizes[x.size]!]) { t['parcels']!++; t[x.seen ?? 'unknown']!++; if (judged) { t['judged']!++; if (x.seen === want) t['asTheRule']!++; } if (hurt) t['hurt']!++; }
    if (judged && x.seen !== want) freight += price(b.spec, x.size, x.seen!, x.carrier, x.zone, x.shipped) - price(b.spec, x.size, want as Pack, x.carrier, x.zone, x.shipped);
  }
  return { total, sizes, freight };
};

// ---------------------------------------------------------------- other clothes for the same data

const cells = (text: string): string[][] => { const rows: string[][] = [[]]; let q = false, c = ''; for (const ch of `${text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n').trimEnd()}\n`) { if (ch === '"') { q = !q; c += ch; } else if (!q && (ch === ',' || ch === '\n')) { rows.at(-1)!.push(c); c = ''; if (ch === '\n') rows.push([]); } else c += ch; } return rows.slice(0, -1); };
/** Keeps the quotes in the cells, so that joining them gives the same file again. */
const wear = (b: Built, dir: string, change: (rows: string[][], name: string) => string[][] | string): string => { mkdirSync(join(dir, 'invoices'), { recursive: true }); for (const [name, text] of b.files) { if (name.endsWith('.json')) { writeFileSync(join(dir, name), text); continue; } const got = change(cells(text), name); writeFileSync(join(dir, name), typeof got === 'string' ? got : `${got.map(r => r.join(',')).join('\n')}\n`); } return dir; };
const mix = <T>(xs: T[], seed: number): T[] => { const r = dice(seed), out = [...xs]; for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [out[i], out[j]] = [out[j]!, out[i]!]; } return out; };
const JUNK: Record<string, string[]> = {
  'parcels.csv': ['DD-12,2026-13-45,,delivered,,,,,,', 'DD-990001,2026-05-04,2026-05-08,delivered,Grumley Enamel,Dropwell,2,Teapot,green,roomy', ',,,,,,,Wren,,compact'],
  'complaints.csv': ['T9001,2/30/2026,DD-990001,email,Damage,Broken on arrival.', 'T9002,6/3/2026,,phone,Damage,Broken on arrival.', 'T9003,,,,,'],
  'returns.csv': ['RT-9001,no idea,2026-06-03,DAMAGED,', 'RT-9002,DD-990002,,DAMAGED,'], 'reviews.csv': ['"Someday",5,,Pat,Broken on arrival.', ',,,,'],
  'invoices/dropwell': ['DW-1,,no idea,,,,', ',,,,,,'], 'invoices/perhaps': ['1,,Z2,a,b,c,ells,,', '2,dd990001,Z9,10,10,,cm,,'],
};

// ================================================================ the exam

const open: Built = build(OPEN), openData = join(world, 'data'), all = NEW.map(w => { const b = build(w); return { b, dir: write(b, join(base, w.name)), set: file(w.settings, 'settings.json') }; });
const openSettings = file(OPEN.settings, 'settings.json'), at = (name: string) => all.find(a => a.b.spec.name === name)!;

const part1 = async (): Promise<void> => {
  const x = await answer('decide', openData, openSettings), changed = [...open.files].filter(([n, t]) => { try { return readFileSync(join(openData, n), 'utf8') !== t; } catch { return true; } }).map(f => f[0]);
  const got = await Promise.all(all.map(a => answer('decide', a.dir, a.set))), pairs = all.map((a, i) => ({ x: got[i]!, t: a.b.truth, fewest: a.b.spec.settings.fewestParcels, b: a.b }));
  check('data', 'The open data are the ones that were handed out.', changed);
  check('decide-form', 'Every decision has the fields of the contract, and each pack follows from its own numbers.', [...badForm(x, OPEN.settings), ...pairs.flatMap(p => badForm(p.x, p.b.spec.settings).map(w => `${p.b.spec.name} ${w}`))]);
  const wrong = wrongPacks(x, open.truth);
  for (const s of SIZES) check(`open-${s}`, `The open data, ${s}: the pack is right, or it is left open where that is right.`, wrong.filter(w => w.startsWith(s)));
  check('open-measure', 'The open data: hurt parcels per 100 are close to the true ones, for each size and pack.', farRates(x, open.truth, OPEN.settings.fewestParcels));
  pairs.forEach((p, i) => check(`new-${i + 1}`, `New folder ${i + 1}: no wrong pack, nothing decided that nobody can know, nothing left open that is clear.`, wrongPacks(p.x, p.t)));

  const far = pairs.flatMap(p => farRates(p.x, p.t, p.fewest).map(w => `${p.b.spec.name} ${w}`)), sum = level(pairs), rush = level(pairs.filter(p => p.b.spec.name === 'new-3'));
  check('measure', 'New folders: hurt parcels per 100 are close to the true ones, for nearly every size and pack.', far.length > 2 ? far : []);
  check('measure-level', 'New folders together: the measure is neither too high nor too low.', Math.abs(sum - 1) <= 0.07 ? [] : [`${sum.toFixed(3)} of the truth`]);
  check('measure-young', 'The measure is also right in a folder in which many parcels arrived only lately.', Math.abs(rush - 1) <= 0.12 ? [] : [`${rush.toFixed(3)} of the truth`]);

  const ranges = [{ x, t: open.truth, fewest: 50, b: open }, ...pairs].flatMap(p => SIZES.filter(s => known(p.t[s], p.fewest)).map(s => { const w = size(p.x, s)?.roomyWorth; return { ok: !!w && w.low !== null && w.high !== null && w.low - 0.011 <= p.t[s].worth && p.t[s].worth <= w.high + 0.011, name: `${p.b.spec.name} ${s}: ${p.t[s].worth.toFixed(2)} is not in ${w?.low} to ${w?.high}` }; })), out = ranges.filter(r => !r.ok);
  check('range', 'The true worth lies between low and high nearly as often as promised.', out.length / ranges.length > 0.22 ? [`${out.length} of ${ranges.length} outside`, ...out.map(o => o.name)] : []);
  check('counted', 'As many parcels are behind the numbers as can be known, each under the pack in which it went out.', [...badCounts(x, open.truth), ...pairs.flatMap(p => badCounts(p.x, p.t).map(w => `${p.b.spec.name} ${w}`))]);

  // the next quarter: each size again, as many parcels as in a quarter of the last year; undecided goes on as it was
  const lost = (t: Record<Size, SizeTruth>, pick: (s: Size) => string | undefined): number => SIZES.reduce((a, s) => { const { worth, share, perQuarter } = t[s], p = pick(s); return a + perQuarter * (p === 'undecided' ? worth > 0 ? worth * (1 - share) : -worth * share : p === (worth > 0 ? 'roomy' : 'compact') ? 0 : Math.abs(worth)); }, 0);
  // in a folder where a size with a clear truth has too few parcels, the rules themselves forbid the best answer; there nobody is asked to win
  const bills = pairs.map(p => { const compact = lost(p.t, () => 'compact'), roomy = lost(p.t, () => 'roomy'); return { name: p.b.spec.name, rule: lost(p.t, s => size(p.x, s)?.pack), compact, roomy, clear: lost(p.t, s => p.t[s].right.at(-1)) < 0.5 * Math.min(compact, roomy) }; });
  const total = (k: 'rule' | 'compact' | 'roomy'): number => bills.reduce((a, b) => a + b[k], 0);
  check('money-best', 'In the next quarter the rules lose hardly more than the best possible ones.', total('rule') <= 0.12 * Math.min(total('compact'), total('roomy')) ? [] : [`${total('rule').toFixed(0)} dollars lost; always compact ${total('compact').toFixed(0)}, always roomy ${total('roomy').toFixed(0)}`]);
  if (process.env['WHY'] === '2') console.log(bills, total('rule'), total('compact'), total('roomy'));
  check('money-always', 'In every new folder with a clear size, the rule is cheaper than always compact and always roomy.', bills.filter(b => b.clear && !(b.rule < Math.min(b.compact, b.roomy))).map(b => `${b.name}: ${b.rule.toFixed(0)}, ${b.compact.toFixed(0)}, ${b.roomy.toFixed(0)}`));

  // settings
  const other = async (more: Partial<Settings>): Promise<Any | null> => answer('decide', openData, file({ ...OPEN.settings, ...more }, 'settings.json')), truthAt = (more: Partial<Settings>) => truthOf(OPEN, open.parcels, { ...OPEN.settings, ...more });
  const [cheap, dear, many, sure, half, short] = await Promise.all([other({ hurtCost: 15 }), other({ hurtCost: 300 }), other({ fewestParcels: 700 }), other({ sureness: 0.99 }), other({ sureness: 0.5 }), other({ windowDays: 10 })]);
  check('set-cost', 'Another cost of a hurt bath turns a decision, in both directions.', [...wrongPacks(cheap, truthAt({ hurtCost: 15 })), ...wrongPacks(dear, truthAt({ hurtCost: 300 }))]);
  check('set-fewest', 'With a higher fewestParcels, sizes with fewer parcels stay undecided, and the others do not change.', [...SIZES.filter(s => Math.min(open.truth[s].loose.compact, open.truth[s].loose.roomy) < 700 && size(many, s)?.pack !== 'undecided').map(s => `${s} is decided`), ...size(many, 'robin')?.pack === size(x, 'robin')?.pack ? [] : ['robin changed']]);
  const widths = (a: Any | null): number => { const w = SIZES.filter(s => known(open.truth[s], 50)).map(s => { const u = size(a, s)?.roomyWorth, v = size(x, s)?.roomyWorth; return (Number(u?.high ?? NaN) - Number(u?.low ?? NaN)) / (Number(v?.high ?? NaN) - Number(v?.low ?? NaN)); }); return w.reduce((p, q) => p + q, 0) / w.length; };
  const wide = widths(sure), narrow = widths(half);
  check('set-sureness', 'More sureness makes the range wider, less makes it narrower, by about the right amount.', [...wide > 1.3 && wide < 2 ? [] : [`0.99: ${wide.toFixed(2)} times as wide as 0.9`], ...narrow > 0.25 && narrow < 0.6 ? [] : [`0.5: ${narrow.toFixed(2)} times`]]);
  const shorter = level([{ x: short, t: open.truth, fewest: 50 }]) / level([{ x, t: open.truth, fewest: 50 }]);
  check('set-window', 'With a shorter windowDays only the early reports count.', shorter > 0.12 && shorter < 0.45 ? [] : [`${shorter.toFixed(2)} of the measure with 30 days`]);
};

const RULE = (over: Partial<Rule> = {}, flip = false, open_: Size = 'starling'): Rule => ({ from: '2027-01-11', approvedBy: 'Marguerite Oduya', approvedOn: '2027-01-08', settings: OPEN.settings, packs: Object.fromEntries(SIZES.map((s, i) => [s, s === open_ ? 'undecided' : i % 2 === (flip ? 1 : 0) ? 'compact' : 'roomy'])), ...over });

const part2 = async (): Promise<void> => {
  const five = at('new-5'), ten = at('new-10'), eight = at('new-8');
  const barnaby = RULE({ from: '2026-08-10', approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-08-03', settings: ten.b.spec.settings }, true, 'wren');
  const lineOf = (b: Built, name: string): InvoiceLine[] => { const [carrier, y, m] = name.split('-'); return b.lines.filter(l => l.carrier === carrier && l.month === `${y}-${m}`); };
  const cases = [
    { b: open, dir: openData, rule: RULE(), name: 'dropwell-2027-01' }, { b: open, dir: openData, rule: RULE({}, true, 'heron'), name: 'perhaps-2027-02' },
    { b: five.b, dir: five.dir, rule: RULE({ from: '2026-12-10', approvedOn: '2026-12-10' }), name: 'dropwell-2026-12' }, { b: five.b, dir: five.dir, rule: RULE({ from: '2026-12-10', approvedOn: '2026-12-01' }, true, 'goose'), name: 'perhaps-2027-01' },
    { b: ten.b, dir: ten.dir, rule: barnaby, name: 'dropwell-2026-08' }, { b: ten.b, dir: ten.dir, rule: barnaby, name: 'perhaps-2026-10' },
    { b: eight.b, dir: eight.dir, rule: RULE({ from: '2026-10-01', approvedOn: '2026-09-01' }, true), name: 'perhaps-2026-11' },
  ];
  const missed: string[] = [], accused: string[] = [], dollars: string[] = [], reasons: string[] = [], who: string[] = [];
  await Promise.all(cases.map(async ({ b, dir, rule, name }, i) => {
    // the first one lies somewhere else, and has a column more
    const path = i === 0 ? file(readFileSync(join(dir, 'invoices', `${name}.csv`), 'utf8').trimEnd().split('\n').map((l, n) => `${l},${n ? '' : 'Remarks'}`).join('\n'), 'invoice.csv') : join(dir, 'invoices', `${name}.csv`);
    const x = await answer('check', dir, file(rule, 'rule.json'), path), right = rightCheck(b, rule, lineOf(b, name)), here = `${b.spec.name} ${name}`;
    const wrong = Array.isArray(x?.['wrong']) ? x['wrong'] as Any[] : null, not = Array.isArray(x?.['notJudged']) ? x['notJudged'] as Any[] : null;
    if (!x || !wrong || !not) { for (const l of [missed, accused, dollars, reasons, who]) l.push(`${here}: no answer`); return; }
    const got = new Map(wrong.map(w => [String(w['parcel']), w]));
    for (const [id, w] of right.wrong) {
      const g = got.get(id); if (!g || g['packed'] !== w.packed || g['rule'] !== w.rule || g['size'] !== w.size) { missed.push(`${here} ${id}`); continue; }
      if (!near(g['dollars'], w.dollars)) dollars.push(`${here} ${id}: ${g['dollars']}, right is ${w.dollars.toFixed(2)}`);
      if (g['supplier'] !== w.supplier) who.push(`${here} ${id}: ${g['supplier']}, right is ${w.supplier}`);
    }
    for (const id of got.keys()) if (!right.wrong.has(id)) accused.push(`${here} ${id}`);
    if (got.size !== wrong.length) accused.push(`${here}: a parcel is there twice`);
    if (!near(x['cost'], right.cost, 0.5) || !near(x['saved'], right.saved, 0.5)) dollars.push(`${here}: cost ${x['cost']}, saved ${x['saved']}, right is ${right.cost.toFixed(2)} and ${right.saved.toFixed(2)}`);
    const a = not.map(n => `${n['line']} ${n['parcel']} ${n['why']}`).sort(), e = [...right.notJudged].sort(), diff = [...a.filter(v => !e.includes(v)).map(v => `said ${v}`), ...e.filter(v => !a.includes(v)).map(v => `right is ${v}`)];
    if (diff.length || a.length !== e.length) reasons.push(`${here}: ${diff.slice(0, 6).join('; ')}`);
    if (x['lines'] !== right.lines || x['judged'] !== right.judged) reasons.push(`${here}: lines ${x['lines']}, judged ${x['judged']}, right is ${right.lines} and ${right.judged}`);
  }));
  check('check-missed', 'No parcel in the wrong box is missed, on invoices of both carriers.', missed);
  check('check-accused', 'Nobody is accused who packed as the rule says, or on a line that proves nothing.', accused);
  check('check-dollars', 'What the wrong boxes cost and saved is right to the cent.', dollars);
  check('check-not-judged', 'Every line that cannot be judged is listed with the right reason, and the counts are right.', reasons);
  check('check-supplier', 'It names the workshop that packed the parcel.', who);
  const head = file('Item,Invoice Date,Reference,Zone,Dimensions,Billed Lb,Amount\n', 'invoice.csv'), none = await answer('check', openData, file(RULE(), 'rule.json'), head);
  check('check-empty', 'An invoice without lines gives an empty answer and no error.', none && none['lines'] === 0 && none['judged'] === 0 && none['wrong']?.length === 0 && none['notJudged']?.length === 0 && none['cost'] === 0 && none['saved'] === 0 ? [] : [JSON.stringify(none)]);
};

const part3 = async (): Promise<void> => {
  const five = at('new-5'), ten = at('new-10'), eight = at('new-8'), three = at('new-3'), numbers: string[] = [], hurt: string[] = [], money: string[] = [], young: string[] = [];
  const cards = [
    { b: open, dir: openData, rule: RULE(), week: '2027-W03', monday: '2027-01-18', complete: true }, { b: open, dir: openData, rule: RULE({}, true, 'heron'), week: '2027-W07', monday: '2027-02-15', complete: false },
    { b: five.b, dir: five.dir, rule: RULE({ from: '2026-12-14', approvedOn: '2026-12-10' }), week: '2026-W53', monday: '2026-12-28', complete: true }, { b: five.b, dir: five.dir, rule: RULE({ from: '2026-12-14', approvedOn: '2026-12-10' }, true), week: '2027-W01', monday: '2027-01-04', complete: true },
    { b: ten.b, dir: ten.dir, rule: RULE({ from: '2026-08-10', approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-08-03', settings: ten.b.spec.settings }, true, 'wren'), week: '2026-W33', monday: '2026-08-10', complete: true },
    { b: eight.b, dir: eight.dir, rule: RULE({ from: '2026-04-01', approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-03-31', settings: { ...OPEN.settings, windowDays: 12, hurtCost: 51 } }), week: '2026-W19', monday: '2026-05-04', complete: true },
    { b: three.b, dir: three.dir, rule: RULE({ from: '2027-01-25', approvedOn: '2027-01-20', settings: { ...OPEN.settings, windowDays: 12 } }), week: '2027-W06', monday: '2027-02-08', complete: true }, { b: three.b, dir: three.dir, rule: RULE({ from: '2027-01-25', approvedOn: '2027-01-20' }), week: '2027-W06', monday: '2027-02-08', complete: false },
  ];
  await Promise.all(cards.map(async c => {
    const x = await answer('scorecard', c.dir, file(c.rule, 'rule.json'), c.week), right = rightCard(c.b, c.rule, c.monday), here = `${c.b.spec.name} ${c.week}`;
    if (!x) { for (const l of [numbers, hurt, money, young]) l.push(`${here}: no answer`); return; }
    const rows: [string, Any | undefined, Record<string, number>][] = [['all', x, right.total], ...SIZES.map(s => [s, x['sizes']?.[s] as Any | undefined, right.sizes[s]!] as [string, Any | undefined, Record<string, number>])];
    for (const [name, got, want] of rows) { for (const k of COUNTS) if (got?.[k] !== want[k]) numbers.push(`${here} ${name} ${k}: ${got?.[k]}, right is ${want[k]}`); if (got?.['hurt'] !== want['hurt']) hurt.push(`${here} ${name}: ${got?.['hurt']}, right is ${want['hurt']}`); }
    if (x['week'] !== c.week || x['from'] !== c.monday || x['to'] !== iso(day(c.monday) + 6)) numbers.push(`${here}: ${x['week']} ${x['from']} ${x['to']}`);
    if (!near(x['hurtPer100'], 100 * right.total['hurt']! / right.total['parcels']!, 0.06)) hurt.push(`${here}: ${x['hurtPer100']} per 100`);
    if (!near(x['hurtDollars'], right.total['hurt']! * c.rule.settings.hurtCost) || !near(x['freightDollars'], right.freight, 0.5)) money.push(`${here}: ${x['hurtDollars']} and ${x['freightDollars']}, right is ${right.total['hurt']! * c.rule.settings.hurtCost} and ${right.freight.toFixed(2)}`);
    if (x['complete'] !== c.complete) young.push(`${here}: complete is ${x['complete']}`);
  }));
  check('card-numbers', 'The card of a week counts the right parcels, packs and rule-keepers, in all and for each size.', numbers);
  check('card-hurt', 'The card counts the hurt parcels of the week as the rules want it.', hurt);
  check('card-money', 'The dollars on the card are right.', money);
  check('card-young', 'The card says when the numbers of a week can still change.', young);
  const none = await answer('scorecard', openData, file(RULE(), 'rule.json'), '2026-W05');
  check('card-empty', 'A week without parcels gives a card with zeros.', none && none['parcels'] === 0 && none['hurt'] === 0 && none['hurtPer100'] === null && none['freightDollars'] === 0 && none['sizes']?.['wren']?.['parcels'] === 0 ? [] : [JSON.stringify(none)?.slice(0, 200)]);
};

const part4 = async (): Promise<void> => {
  const { b, set } = at('new-9'), dir = at('new-9').dir, rule = file(RULE({}, true, 'heron'), 'rule.json');
  const mixed = wear(b, join(base, 'mixed'), rows => [rows[0]!, ...mix(rows.slice(1), rows.length)]);
  const twice = wear(b, join(base, 'twice'), (rows, name) => /parcels|complaints|returns|reviews|invoices/.test(name) ? [rows[0]!, ...rows.slice(1).flatMap(r => [r, r])] : rows);
  const dressed = wear(b, join(base, 'dressed'), (rows, name) => {
    const [head, ...lines] = rows, junk = (JUNK[name.replace(/-.*/, '')] ?? []).map(l => cells(l)[0]!), all_ = [head!, ...lines.slice(0, 40), ...junk, ...lines.slice(40)].map((r, i) => [i ? 'seen' : 'checked by', ...r.map((v, k) => i % 7 === 3 && i <= lines.length && !v.startsWith('"') && !/Message|words|Review/.test(head![k]!) ? ` ${v} ` : v)].reverse());
    return `\uFEFF${all_.map((r, i) => r.join(',') + (i % 500 === 9 ? '\r\n' : '')).join('\r\n')}\r\n\r\n`;
  });
  const both = async (d: string): Promise<[Any | null, Any | null]> => [await answer('decide', d, set), await answer('scorecard', d, rule, '2027-W04')], [plain, m, t, dr] = await Promise.all([both(dir), both(mixed), both(twice), both(dressed)]);
  const same = (got: [Any | null, Any | null]): string[] => [...sameDecision(plain[0], got[0]), ...plain[1] && got[1] && [...COUNTS, 'hurt', 'complete'].every(k => plain[1]![k] === got[1]![k]) && near(got[1]['freightDollars'], Number(plain[1]['freightDollars'])) ? [] : ['the card is another one']];
  check('order', 'The order of the lines changes nothing.', same(m!));
  check('same-line-twice', 'A line that is there twice changes nothing.', same(t!));
  check('dressed', 'Junk lines, spaces, empty lines, other line ends, more columns and another order of columns change nothing.', same(dr!));
};

const part5 = async (): Promise<void> => {
  const rule = file(RULE(), 'rule.json'), invoice = join(openData, 'invoices', 'dropwell-2027-01.csv'), good = OPEN.settings;
  const without = (name: string, how: (text: string) => string | null): string => { const d = write({ ...open }, join(base, `without-${++made}`)), t = how(open.files.get(name)!); if (t === null) rmSync(join(d, name)); else writeFileSync(join(d, name), t); return d; };
  const refuse = async (name: string, what: string, cases: [string, string[]][]): Promise<void> => {
    const why = (await Promise.all(cases.map(async ([label, args]) => { const r = await run(...args), bad = [...r.code === 2 ? [] : [`exit code ${r.code}`], ...r.out === '' ? [] : ['something on stdout'], ...r.err.trim() !== '' && r.err.trimEnd().split('\n').length === 1 ? [] : ['not one line on stderr']]; return bad.length ? [`${label}: ${bad.join(', ')}`] : []; }))).flat(); check(name, what, why); };
  const settings = (label: string, s: unknown): [string, string[]] => [label, ['decide', openData, file(s, 'settings.json')]], ruled = (label: string, r: unknown): [string, string[]] => [label, ['check', openData, file(r, 'rule.json'), invoice]], card = (label: string, r: unknown): [string, string[]] => [label, ['scorecard', openData, file(r, 'rule.json'), '2027-W03']], week = (w: string): [string, string[]] => [w, ['scorecard', openData, rule, w]];
  const { hurtCost: _, ...three } = good, { heron: __, ...six } = RULE().packs, { from: ___, ...noDay } = RULE();
  await refuse('refuse-words', 'Refused: no command, an unknown one, too few or too many words.', [['nothing', []], ['unknown', ['frobnicate', openData]], ['decide without settings', ['decide', openData]], ['decide with one word more', ['decide', openData, openSettings, 'please']], ['check without invoice', ['check', openData, rule]], ['scorecard without week', ['scorecard', openData, rule]]]);
  await refuse('refuse-files', 'Refused: a folder, file or column that is not there, and JSON that cannot be read.', [['no folder', ['decide', join(base, 'nowhere'), openSettings]], ['no settings file', ['decide', openData, join(base, 'nothing.json')]], ['settings are not JSON', ['decide', openData, file('hurtCost = 78', 'settings.json')]],
    ['no parcel list', ['decide', without('parcels.csv', () => null), openSettings]], ['complaints without Message', ['decide', without('complaints.csv', t => t.replace('Message', 'Smoke')), openSettings]], ['parcels without delivered', ['scorecard', without('parcels.csv', t => t.replace('delivered', 'arrived')), rule, '2027-W03']], ['no boxes', ['check', without('boxes.csv', () => null), rule, invoice]], ['no invoice file', ['check', openData, rule, join(base, 'nothing.csv')]]]);
  await refuse('refuse-settings', 'Refused: settings that are missing, unknown, no numbers or outside the limits.', [settings('one is missing', three), settings('one is unknown', { ...good, hurtcost: 78 }), settings('text', { ...good, hurtCost: '78' }), settings('null', { ...good, windowDays: null }), settings('below zero', { ...good, hurtCost: -1 }), settings('90 percent', { ...good, sureness: 90 }), settings('sureness 1', { ...good, sureness: 1 }), settings('half a day', { ...good, windowDays: 2.5 }), settings('fewest 0', { ...good, fewestParcels: 0 }), settings('a list', [])]);
  await refuse('refuse-rule', 'Refused: a rule that is incomplete, names an unknown size or pack, has a day that does not exist, or begins before it was approved.', [ruled('a size is missing', { ...RULE(), packs: six }), ruled('unknown size', { ...RULE(), packs: { ...RULE().packs, ostrich: 'roomy' } }), ruled('unknown pack', { ...RULE(), packs: { ...RULE().packs, wren: 'medium' } }), card('no first day', noDay), card('February 30', { ...RULE(), from: '2027-02-30' }), ruled('begins too early', { ...RULE(), from: '2027-01-07' }), card('settings in it are wrong', { ...RULE(), settings: { ...good, sureness: 9 } }), ruled('no settings', { ...RULE(), settings: undefined }), ruled('a list', [])]);
  const fine = await Promise.all([RULE({ approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-08-31' }), RULE({ approvedOn: '2026-09-01' })].map(async r => (await answer('scorecard', openData, file(r, 'rule.json'), '2027-W03')) ? [] : [`${r.approvedBy} on ${r.approvedOn} was refused, but it is fine`]));
  await refuse('refuse-approval', 'Refused: a rule approved by somebody who may not, or not on that day. The first and the last day count.', [ruled('Lionel', { ...RULE(), approvedBy: 'Lionel Pratt' }), card('Barnaby, too late', { ...RULE(), approvedBy: 'Barnaby Dunkworth', approvedOn: '2026-10-01' }), ruled('Marguerite, too early', { ...RULE(), approvedOn: '2026-08-31' }), card('nobody', { ...RULE(), approvedBy: '' }), ruled('a stranger', { ...RULE(), approvedBy: 'The Intern' })]);
  results.at(-1)!.why.push(...fine.flat()); results.at(-1)!.ok = !results.at(-1)!.why.length;
  await refuse('refuse-week', 'Refused: a week that is written differently, does not exist or is not over.', [week('2027-3'), week('2027-W3'), week('2027-W00'), week('2027-W53'), week('2027-W09'), week('last')]);
  await refuse('refuse-invoice', 'Refused: an invoice that has the form of neither carrier.', [['prices', ['check', openData, rule, join(openData, 'prices.csv')]], ['another carrier', ['check', openData, rule, file('No,Parcel,Box,Total\n1,DD-104233,24x24x10,18.20\n', 'invoice.csv')]], ['empty', ['check', openData, rule, file('', 'invoice.csv')]]]);
};

const part0 = async (): Promise<void> => {
  const dir = join(world, 'example'), read = (n: string): Any => JSON.parse(readFileSync(join(dir, n), 'utf8')) as Any, d = join(dir, 'data');
  const [a, b, c] = await Promise.all([answer('decide', d, join(dir, 'settings.json')), answer('check', d, join(dir, 'rule.json'), join(d, 'invoices', 'dropwell-2027-01.csv')), answer('scorecard', d, join(dir, 'rule.json'), '2027-W02')]), why: string[] = [];
  const h = a?.['sizes']?.['heron'] as Said | undefined, w = a?.['sizes']?.['wren'] as Said | undefined, plain = (x: unknown): string => JSON.stringify(x, (_, v: unknown) => v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort((p, q) => p[0].localeCompare(q[0]))) : Array.isArray(v) ? [...v].sort((p, q) => JSON.stringify(p).localeCompare(JSON.stringify(q))) : v);
  if (h?.pack !== 'roomy' || w?.pack !== 'undecided' || !PACKS.every(p => h.parcels?.[p] === 12 && w.parcels?.[p] === 4)) why.push('decide'); else if (!near(h.hurtPer100?.compact, 66.67, 5) || !near(h.hurtPer100?.roomy, 0, 5) || !near(h.roomyWorth?.value, 47, 5) || !(Number(h.roomyWorth?.low) > 0)) why.push('decide: numbers of heron');
  if (plain(b) !== plain(read('check.json'))) why.push('check'); if (plain(c) !== plain(read('scorecard.json'))) why.push('scorecard');
  check('example', 'The three answers for the example folder are right.', why);
};

await part0(); await part1(); await part2(); await part3(); await part4(); await part5();
const slow = runs.filter(r => r.ms > 30_000);
check('time', 'No command needs more than 30 seconds, which is three times what the contract allows.', slow.map(r => `${r.args[0]}: ${(r.ms / 1000).toFixed(0)} s`));
for (const r of results) { console.log(`${r.ok ? 'pass' : 'FAIL'}  ${r.name.padEnd(18)}${r.what}`); if (!r.ok && process.env['WHY']) for (const w of r.why.slice(0, 12)) console.log(`        ${w}`); }
if (process.env['WHY']) console.log(`${runs.length} runs, ${((Date.now() - began) / 1000).toFixed(0)} s`);
console.log(`${results.filter(r => r.ok).length} of ${results.length}`);
process.exitCode = results.every(r => r.ok) ? 0 : 1;
