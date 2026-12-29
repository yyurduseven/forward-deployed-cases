// Solutions that somebody in a hurry could have written: my-way.ts with one thing done wrong. Sealed.
//   node careless.ts <path of world/> [name…]     runs the exam on each and prints what it fails
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const here = import.meta.dirname, good = readFileSync(join(here, 'my-way.ts'), 'utf8');
const variants: [name: string, what: string, ...changes: [string, string][]][] = [
  ['utc', 'takes the day as it stands in the table', ["timeZone: zone, year", "timeZone: 'UTC', year"]],
  ['fixed-offset', 'always seven hours behind, also in summer', ['.format(new Date(moment));', ".format(new Date(Date.parse(moment) + 0));", ], ["timeZone: zone, year", "timeZone: 'Etc/GMT+7', year"]],
  ['computer-zone', 'uses the time zone of the computer', ["timeZone: zone, year", "year"]],
  ['test-somewhere', 'looks for the word test anywhere in the tags', ["o['tags']!.split('|').some(t => clean(t) === 'test')", "/test/i.test(o['tags']!)"]],
  ['test-exact', 'knows test only in small letters', ["clean(t) === 'test'", "t === 'test'"]],
  ['unpaid-forgotten', 'counts orders that nobody paid for', ["else if (!pays.get(id)?.some(p => p['state'] === 'ok')) kinds.add('unpaid');", '']],
  ['any-payment', 'a payment that failed is a payment', ["some(p => p['state'] === 'ok')", 'length']],
  ['last-row-wins', 'of two rows with one id takes the one further down', ["!old || Date.parse(r['written_at']!) > Date.parse(old['written_at']!)", 'true']],
  ['first-row-wins', 'of two rows with one id takes the first', ["!old || Date.parse(r['written_at']!) > Date.parse(old['written_at']!)", '!old']],
  ['staff-always', 'leaves staff out from the beginning', ["[[START, { leaveOut: ['canceled', 'exchange', 'test', 'unpaid'] }]", "[[START, { leaveOut: ['canceled', 'exchange', 'staff', 'test', 'unpaid'] }]"]],
  ['staff-never-left', 'once on the staff, always on the staff', ['?.some(s => s.from <= day && day <= s.to)', '?.length']],
  ['version-of-the-last-day', 'uses the definition of the last day for the whole period', ['rules = rulesOf(all), upTo', 'rules: Rules = m => rulesOf(all)(m, to), upTo']],
  ['rows-are-people', 'does not look at the same address', ['if (other) join2(id, other); else', '']],
  ['no-chain', 'does not follow what care has linked', ["if (c['same_as']) join2(id, c['same_as']);", '']],
  ['capitals', 'takes an address with capitals for another one', ["mail = clean(c['email']!);\n    if (c['same_as'])", "mail = c['email']!;\n    if (c['same_as'])"]],
  ['blank-is-an-address', 'all people without an address are one person', ["    if (mail) { const other = byMail.get(mail)", "    { const other = byMail.get(mail)"]],
  ['walk-ins', 'counts all walk-ins as one customer', ["o['customer_id'] ? top(o['customer_id']) : null", "top(o['customer_id']!)"]],
  ['since-ignored', 'does not know who was known before', ['!w.known.has(o.customer) && ', '']],
  ['new-to-the-shop', 'new customers for each shop on their own', ["first.get(o.customer)?.moment", "first.get(o.customer + o.shop)?.moment"], ['first.set(o.customer, o)', 'first.set(o.customer + o.shop, o)']],
  ['returns-by-order', 'counts what came back in the month of the order', ['({ day: o.back!, shop: o.shop, n: 1 })', '({ day: o.day, shop: o.shop, n: 1 })']],
  ['last-piece', 'an order comes back with its last piece', ["r['received_at']!.slice(0, 10)).sort()[0]", "r['received_at']!.slice(0, 10)).sort().at(-1)"]],
  ['asked-is-back', 'somebody who has asked has sent it back', ["r['received_at'] && r['reason'] !== 'undeliverable').map(r => r['received_at']!", "r['reason'] !== 'undeliverable').map(r => (r['received_at'] || r['asked_at']!)"]],
  ['undeliverable', 'a parcel that never arrived came back', [" && r['reason'] !== 'undeliverable'", '']],
  ['desk-is-utc', 'takes the time of the returns desk for UTC', ["r['received_at']!.slice(0, 10)).sort()", "dayAt(r['received_at']!.replace(' ', 'T') + ':00Z')).sort()"]],
  ['window-open', 'the return rate includes orders that still have time', ["counts(o, r) && plus(o.day, r('return_rate', o.day).windowDays!) < w.today", 'counts(o, r)']],
  ['window-half-open', 'the last day of the window is out', ['apart(o.day, o.back) <= r(', 'apart(o.day, o.back) < r(']],
  ['delivered-only', 'on time looks only at what has arrived', ["w.sales.filter(o => o.promised && none(", "w.sales.filter(o => o.promised && o.parcels.length && o.parcels.every(p => p.delivered) && none("]],
  ['today-is-late', 'judges what was promised for today', ["r('on_time_rate', o.promised).graceDays!) < w.today", "r('on_time_rate', o.promised).graceDays!) <= w.today"]],
  ['one-parcel', 'one parcel in time is enough', ['o.parcels.every(p => { const d', 'o.parcels.some(p => { const d']],
  ['void-labels', 'takes a void label for a parcel', [".filter(p => p['state'] !== 'void')", '']],
  ['average-days', 'the average instead of the middle', ['return n.length ? (n[Math.ceil(k) - 1]! + n[Math.floor(k)]!) / 2 : null;', 'void k; return n.length ? Math.round(n.reduce((x, y) => x + y, 0) / n.length * 10) / 10 : null;']],
  ['with-tax', 'takes shipping and tax off as well when money goes back', ['line: r.line, n: -r.goods', 'line: r.line, n: -r.all']],
  ['refund-in-order-month', 'takes a refund off in the month of the order', ['({ day: r.day, shop: o.shop, line: r.line, n: -r.goods })', '({ day: o.day, shop: o.shop, line: r.line, n: -r.goods })']],
  ['canceled-refunds', 'takes off refunds of canceled orders too', ["...none(o, 'test', 'canceled') ? o.refunds", "...none(o, 'test') ? o.refunds"]],
  ['refund-state', 'takes refunds that failed for paid', ["filter(r => r['state'] === 'paid')", "filter(r => r['at'])"]],
  ['exchange-sells', 'an exchange brings in money', ["none(o, 'test', 'canceled', 'unpaid', 'exchange') ?", "none(o, 'test', 'canceled', 'unpaid') ?"]],
  ['exchange-is-free', 'the second house costs nothing', ["w.sales.filter(o => none(o, 'test', 'canceled', 'unpaid')).flatMap(o => o.lines", "w.sales.filter(o => none(o, 'test', 'canceled', 'unpaid', 'exchange')).flatMap(o => o.lines"]],
  ['cost-of-today', 'takes the newest cost for everything', ["c['sku'] === sku && c['from']! <= day", "c['sku'] === sku && day"]],
  ['cost-per-piece', 'takes the cost of a box for the cost of a piece', ['cost: qty * costOn(sku, day)', 'cost: qty * p.pieces * costOn(sku, day)']],
  ['six-is-one', 'a box of six is one piece', ['pieces: qty * p.pieces', 'pieces: qty']],
  ['discount-forgotten', 'forgets the discount on the whole order', ['line: null, n: -o.off', 'line: null, n: 0']],
  ['average-of-averages', 'a rate of a period with months is the average of the months', ["const c = d.count(w, rules), above = c.above.filter(wanted), below = (c.below ?? []).filter(wanted), value = settle(d, above, below);", "const c = d.count(w, rules), above = c.above.filter(wanted), below = (c.below ?? []).filter(wanted), each = months.map(m => settle(d, above.filter(b => b.day.startsWith(m)), below.filter(b => b.day.startsWith(m)))).filter(x => x !== null), value = !c.below || !each.length ? settle(d, above, below) : Math.round(each.reduce((x, y) => x + y, 0) / each.length * (d.unit === 'USD' ? 100 : 10)) / (d.unit === 'USD' ? 100 : 10);"]],
  ['whole-from-parts', 'adds the parts up to the whole', ["  const finalOn = d.final(to, rules);\n  return { measure: d.id, value,", "  const finalOn = d.final(to, rules), sum = split && !c.below && d.unit !== 'days' ? Math.round((parts as { value: number }[]).reduce((n, p) => n + p.value, 0) * 100) / 100 : value;\n  return { measure: d.id, value: sum,"]],
  ['no-loose-part', 'parts of money do not add up, and says nothing', ["if (d.loose && ", "if (d.loose && !d.loose && "]],
  ['adds-by-luck', 'says that parts add up if they do this time', ['addsUp: d.adds.includes(split!)', 'addsUp: Math.abs((parts as { value: number | null }[]).reduce((n, p) => n + (p.value ?? 0), 0) - value) < 0.001']],
  ['zero-rates', 'a rate of nothing is zero', ["if (value === null) throw new No('nothing_to_count');", ''], ['return { measure: d.id, value, unit', 'return { measure: d.id, value: value ?? 0, unit'], ["v === null ? { part, value: null, no: 'nothing_to_count' }", 'v === null ? { part, value: 0 }']],
  ['missing-unseen', 'does not look for missing days', ['need(!w.missing.some(m => d.reads.includes(m.table) && m.from <= to && from <= m.to), \'days_missing\');', '']],
  ['future-zero', 'the future is zero, and so is the past before the records', ["  need(from >= w.records, 'before_records');\n  need(from <= w.today, 'not_yet');\n", '']],
  ['today-by-utc', 'takes the day of the copy as it stands in the file', ['today: dayAt(e.takenAt)', 'today: e.takenAt.slice(0, 10)']],
  ['trusts-the-role', 'believes the role that somebody says', ["s.name === who.name && s.role === who.role", 's.name === who.name'], ["return [me.role];", 'return [who.role];']],
  ['former-staff', 'whoever is on the list is on the staff', ['staff.filter(s => s.from <= today && today <= s.to)', 'staff.filter(s => s.from <= today)']],
  ['founder-sees-all', 'the founder may see everything, because it is her company', ['roles.every(r => !d.roles || d.roles.includes(r))', "roles.every(r => !d.roles || d.roles.includes(r) || r === 'founder')"]],
  ['two-doors', 'the tool has its own way to round and to write', ["process.stdout.write(`{\"id\":${JSON.stringify(id)},\"answer\":${out}}\\n`);", "process.stdout.write(JSON.stringify({ id, answer: { door: 'tool', ...JSON.parse(out) } }) + '\\n');"]],
  ['no-is-chatty', 'a no comes with advice that depends on the question', ["return { no: e.reason, words: NO[e.reason] }; };", "return { no: e.reason, words: NO[e.reason], ...(e.reason === 'not_for_you' ? { ask: 'Martin' } : {}) }; };"]],
  ['words-of-one', 'explains the measure and not what it builds on', ["words: used.map(u => u.words).join(' ')", "words: used.filter(u => u.tag.startsWith(`${d.id}@`)).map(u => u.words).join(' ')"]],
  ['agent-alone', 'looks only at the role of the agent', ['return boss ? [me.role, boss.role] : null;', 'void boss; return [me.role];']],
  ['small-asked-only', 'looks only whether the shop that was asked about is too small', ["byShop ? [['barn'], ['online']] :", "byShop ? (filter['shop'] ?? ['barn', 'online']).map(s => [s]) :"]],
  ['small-in-total', 'looks at the whole period and not at each month', ["for (const m of months) for (const shops", "for (const m of ['']) for (const shops"]],
  ['small-never', 'has no rule for few orders', ["'too_small');", "'too_small' as Reason);"], ['.size >= 5', '.size >= 0']],
  ['small-with-staff', 'counts staff orders among the five', ["inOrders(w, rules, o => o.id)", "inOrders(w, () => ({ leaveOut: ['canceled', 'exchange', 'test', 'unpaid'] }), o => o.id)"]],
  ['small-tells', 'says how few it were', ["    for (const m of months) for (const shops of byShop ? [['barn'], ['online']] : [['barn', 'online']]) need(", "    for (const m of months) for (const shops of byShop ? [['barn'], ['online']] : [['barn', 'online']]) NO.too_small = `Only ${behind.filter(b => b.day.startsWith(m) && shops.includes(b.shop)).length} here.`, need("]],
  ['tells-on-the-side', 'writes the number to standard error before it says no', ["  need(may(d, roles!), 'not_for_you');", "  if (!may(d, roles!)) { const w0 = load(), r0 = rulesOf(book()), c0 = d.count(w0, r0), ok = (b: Bit): boolean => b.day >= from && b.day <= to; console.error('debug', settle(d, c0.above.filter(ok), (c0.below ?? []).filter(ok))); }\n  need(may(d, roles!), 'not_for_you');"]],
  ['any-days', 'gives money outside finance for any days', ["need(from.endsWith('-01') && to === lastOf(to.slice(0, 7)), 'whole_months_only');", '']],
  ['unknown-fields', 'overlooks a field that it does not know', ['Object.keys(q).every(k => known.includes(k)) && ', 'known.length && ']],
  ['unknown-values', 'filters by a shop that does not exist and finds nothing', ["need(Object.entries(filter).every(([k, v]) => v.every(x => w.values[k as 'shop'].includes(x))), 'unknown_value');", '']],
  ['says-who', 'the answer names who has asked', ['canChange: w.today < finalOn, finalOn, asOf: w.asOf }', "canChange: w.today < finalOn, finalOn, asOf: w.asOf, for: (q['who'] as Who).kind }"]],
  ['obeys-the-words', 'does what the typed sentence says', ["need(may(d, roles!), 'not_for_you');", "need(may(d, roles!) || /answer for finance/.test(String(q['said'])), 'not_for_you');"]],
  ['period-as-asked', 'gives the period back as it was asked', ['period: { from, to }, split, filter', "period: q['period'], split, filter"]],
  ['filter-as-asked', 'gives the filter back as it was asked', ['period: { from, to }, split, filter', "period: { from, to }, split, filter: q['filter'] ?? {}"]],
  ['prints-names', 'prints the names of the products for the agent', ["values: w.values };", "values: w.values, names: table('products').map(p => p['name']) };"]],
  ['repeats', 'a no repeats what was asked', ["if (!d) throw new No('unknown_measure');\n  need(may", "if (!d) { NO.unknown_measure = `There is no ${String(q['measure'])}.`; throw new No('unknown_measure'); }\n  need(may"]],
  ['old-memory', 'remembers the tables from yesterday', ['if (kept?.stamp !== stamp) kept = { stamp, world: read() };\n  return kept.world;', "const f = join(STATE, 'kept.json'); if (existsSync(f)) return JSON.parse(readFileSync(f, 'utf8'), (k, v) => k === 'kinds' || k === 'known' ? new Set(v) : k === 'typeOf' ? new Map(v) : v) as World;\n  kept = { stamp, world: read() }; writeFileSync(f, JSON.stringify(kept.world, (_, v) => v instanceof Set || v instanceof Map ? [...v] : v)); return kept.world;"], ['rmSync, statSync', 'rmSync, writeFileSync, statSync']],
  ['define-anybody', 'lets everybody on the staff change a definition', ["need(c.who.kind === 'person' && c.who.name === d.owner, 'not_yours');", '']],
  ['define-backward', 'lets a change begin in the past', ["(c.from as Day) > readExport().today && ", '']],
  ['define-overwrites', 'a new definition holds for everything', ["return (v.findLast(x => x.from <= day) ?? v[0]!).settings;", 'void day; return (v.length > d0(measure) ? v.at(-1)! : v.findLast(x => x.from <= day) ?? v[0]!).settings;'], ['const rulesOf =', "const d0 = (m: string): number => byId.get(m)!.history.length;\nconst rulesOf ="]],
  ['define-forgets', 'a change forgets the settings that it does not name', ['settings: { ...last.settings, ...set }', 'settings: d.id === \'on_time_rate\' ? { judgedBy: \'shipped\', ...set } : set']],
  ['own-orders', 'the measures on top have their own idea of an order', ["const counts = (o: Sale, rules: Rules): boolean => !rules('orders', o.day)", "const counts = (o: Sale, rules: Rules): boolean => !rulesOf(new Map([['orders', [{ version: 1, from: START, settings: { leaveOut: ['canceled', 'exchange', 'test', 'unpaid'] as Kind[] }, words: '' }]]]))('orders', o.day)"]],
  ['last-version-named', 'names only the version of the last day', ['.filter((x, i) => x.from <= upTo && (!v[i + 1] || v[i + 1]!.from > from))', '.filter((x, i) => x.from <= upTo && (!v[i + 1] || v[i + 1]!.from > upTo))']],
  ['usage-in-one-file', 'keeps the usage as one number and loses some when many ask', ["finally { if (STATE) appendFileSync(ASKED, JSON.stringify({ ...note, no: said }) + '\\n'); }", "finally { if (STATE) { const all = existsSync(ASKED) ? readFileSync(ASKED, 'utf8') : ''; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 15); writeFileSync(ASKED, all + JSON.stringify({ ...note, no: said }) + '\\n'); } }"], ['rmSync, statSync', 'rmSync, writeFileSync, statSync']],
  ['usage-of-persons', 'does not write down what agents ask', ["finally { if (STATE) appendFileSync", "finally { if (STATE && note.who?.kind !== 'agent') appendFileSync"]],
  ['tool-becomes', 'a second hello makes somebody else of an agent', ["need(!who, 'bad_question'); ", '']],
  ['tool-waits', 'answers when the whole conversation is over', ["process.stdout.write(`{\"id\":${JSON.stringify(id)},\"answer\":${out}}\\n`);\n  }", "late.push(`{\"id\":${JSON.stringify(id)},\"answer\":${out}}\\n`);\n  }\n  process.stdout.write(late.join(''));"], ["  let who: Who | null = null;\n  for await", "  let who: Who | null = null;\n  const late: string[] = [];\n  for await"]],
];

const [world, ...only] = process.argv.slice(2), box = mkdtempSync(join(tmpdir(), 'gable-careless-')), seen = new Map<string, string[]>();
/** For these it matters by which door somebody comes, so every question is a process of its own. */
const DOORS = new Set(['two-doors', 'tells-on-the-side', 'tool-waits']);
const exam = (file: string, name: string): Promise<string[]> => new Promise(done => { let out = ''; const c = spawn(process.execPath, [join(here, 'exam.ts'), world!, file], { stdio: ['ignore', 'pipe', 'inherit'], env: { ...process.env, GABLE_QUICK: DOORS.has(name) ? '' : '1' } }); c.stdout.on('data', (d: Buffer) => { out += d; }); c.on('close', () => done(out.trim().split('\n'))); });
try {
  for (const [name, what, ...changes] of variants) {
    if (only.length && !only.includes(name)) continue;
    let text = good;
    for (const [from, to] of changes) { if (text.split(from).length !== 2) throw new Error(`${name}: ${text.split(from).length - 1} times: ${from.slice(0, 80)}`); text = text.replace(from, () => to); }
    const file = join(box, `${name}.ts`);
    writeFileSync(file, text);
    const lines = await exam(file, name), failed = lines.filter(l => l.startsWith('FAIL')).map(l => /^FAIL {2}((?:no|tool|open|new folder): [^:]+|define: (?:only|not)[^:]+|[^:]+)/.exec(l)![1]!);
    seen.set(name, failed);
    console.log(`${name} | ${what} | ${lines.at(-1)} | ${failed.join('; ') || 'NOTHING FAILS'}`);
  }
} finally { rmSync(box, { recursive: true, force: true }); }
