// The door. ask | list | explain | used | define | tool     world/contract.md says what they mean.
//   news '<who>'   is ours: final numbers that somebody was told, and that are not the same any more.
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Answer, Reason, Who } from '../world/types.ts';
import { ask, caught, change, explain, list, no, readQuestion, readWho, rolesOf, sees, stop } from './answer.ts';
import { facts } from './facts.ts';
import type { Facts } from './facts.ts';
import { ENTRIES, ENTRY, isMeasure, on, written } from './measures.ts';
import type { Book } from './measures.ts';
import { tables } from './tables.ts';

const DATA = process.env['GABLE_DATA'] || join(import.meta.dirname, '..', 'world', 'data'), STATE = process.env['GABLE_STATE'] || join(import.meta.dirname, '..', 'dist', 'state');
const FILES = ['orders.csv', 'order_lines.csv', 'payments.csv', 'refunds.csv', 'returns.csv', 'shipments.jsonl', 'customers.csv', 'products.csv', 'product_costs.csv', 'staff.csv', 'export.json'];
const nap = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const patiently = <T>(what: () => T): T => { for (let i = 0; ; i++) try { return what(); } catch (e) { if (i >= 200 || !/locked|busy/i.test(String(e))) throw e; nap(10 + Math.random() * 40); } };

// ---- the tables, as they are in this moment

let known: { mark: string; facts: Facts } | null = null;
const mark = (): string => FILES.map(f => { const s = statSync(join(DATA, f)); return `${s.size} ${s.mtimeMs} ${s.ino}`; }).join('|');
/** They are copied every night into the same folder. Half a copy looks like a normal one: orders of today with payments of yesterday. So we look before and after, and read again if anything has moved. */
function now(): Facts {
  for (let i = 0; ; i++) {
    try { const before = mark(); if (known?.mark === before) return known.facts; const read = facts(tables(name => readFileSync(join(DATA, name), 'utf8'))); if (mark() === before) { known = { mark: before, facts: read }; return read; } } catch (e) { if (i >= 20) throw e; }
    if (i >= 60) throw new Error('the tables do not come to rest'); nap(50);
  }
}

// ---- what we keep: changes of definitions, who has asked what, and the final numbers that somebody was told. Nothing that somebody typed.

let db: DatabaseSync | null = null;
function store(): DatabaseSync {
  if (db) return db; mkdirSync(STATE, { recursive: true }); const d = patiently(() => new DatabaseSync(join(STATE, 'door.db'))); d.exec('PRAGMA busy_timeout = 8000'); patiently(() => d.exec('PRAGMA journal_mode = WAL'));
  patiently(() => d.exec('CREATE TABLE IF NOT EXISTS versions (measure TEXT NOT NULL, version INTEGER NOT NULL, day TEXT NOT NULL, settings TEXT NOT NULL, PRIMARY KEY (measure, version)); CREATE TABLE IF NOT EXISTS asked (n INTEGER PRIMARY KEY AUTOINCREMENT, measure TEXT, kind TEXT, name TEXT, role TEXT, reason TEXT); CREATE TABLE IF NOT EXISTS told (question TEXT PRIMARY KEY, measure TEXT NOT NULL, period TEXT NOT NULL, value TEXT NOT NULL, asOf TEXT NOT NULL); CREATE TABLE IF NOT EXISTS changed (n INTEGER PRIMARY KEY AUTOINCREMENT, measure TEXT NOT NULL, period TEXT NOT NULL, filter TEXT NOT NULL, was TEXT NOT NULL, told TEXT NOT NULL, now TEXT NOT NULL, asOf TEXT NOT NULL)')); return db = d;
}
function book(): Book { const b = written(); for (const r of store().prepare('SELECT measure, version, day, settings FROM versions ORDER BY measure, version').all() as { measure: string; version: number; day: string; settings: string }[]) if (isMeasure(r.measure)) b[r.measure].push({ version: r.version, from: r.day, settings: JSON.parse(r.settings) }); return b; }

/** Something of ours is broken: a table that did not arrive whole, or the place where the definitions are. Then nobody gets a number, and nobody gets to read what was in it. */
const CLOSED = { no: 'days_missing' as Reason, words: no('days_missing').words };

type Bytes = string;
const safeLine = (what: () => Bytes): Bytes => { try { return what(); } catch { return line(CLOSED); } };
const line = (x: object): Bytes => JSON.stringify(x), isNo = (x: object): x is { no: Reason; words: string } => 'no' in x && !('measure' in x);
/** Philippa: "I want to be told, and not find out by asking." A final number that somebody was told is kept. If the same question gets another number later, that is news. The answer itself says nothing of it, because it has to be the same line for everybody. */
function remember(a: Answer): void {
  if (a.canChange) return; const d = store(), key = JSON.stringify([a.measure, a.period, a.filter]), value = String(a.value);
  patiently(() => { d.exec('BEGIN IMMEDIATE'); try { const old = d.prepare('SELECT value, asOf FROM told WHERE question = ?').get(key) as { value: string; asOf: string } | undefined; if (old && old.value !== value && old.asOf < a.asOf) d.prepare('INSERT INTO changed (measure, period, filter, was, told, now, asOf) VALUES (?, ?, ?, ?, ?, ?, ?)').run(a.measure, JSON.stringify(a.period), JSON.stringify(a.filter), old.value, old.asOf, value, a.asOf); if (!old || old.asOf < a.asOf) d.prepare('INSERT INTO told (question, measure, period, value, asOf) VALUES (?, ?, ?, ?, ?) ON CONFLICT (question) DO UPDATE SET value = excluded.value, asOf = excluded.asOf').run(key, a.measure, JSON.stringify(a.period), value, a.asOf); d.exec('COMMIT'); } catch (e) { if (d.isTransaction) d.exec('ROLLBACK'); throw e; } });
}
/** Who may see the measure hears about it. Two amounts next to each other can be one customer's bill, so outside finance money is only named. Who has corrected the table is not in the tables. */
function news(x: unknown): object {
  const roles = rolesOf(now(), readWho(x)); if (roles === null) return no('who_are_you'); const open = roles.every(r => r === 'finance');
  return { news: (store().prepare('SELECT measure, period, filter, was, told, now, asOf FROM changed ORDER BY n').all() as { measure: string; period: string; filter: string; was: string; told: string; now: string; asOf: string }[]).flatMap(r => { if (!isMeasure(r.measure) || !sees(ENTRY[r.measure], roles)) return []; const amounts = ENTRY[r.measure].unit !== 'USD' || open; return [{ measure: r.measure, period: JSON.parse(r.period) as object, filter: JSON.parse(r.filter) as object, ...(amounts ? { was: Number(r.was), now: Number(r.now) } : {}), told: r.told, changed: r.asOf }]; }) };
}
/** One question, answered and written down. `who`: in a conversation it was settled at the beginning. */
function question(x: unknown, who?: Who | null): Bytes {
  const f = now(), a = caught(() => { const q = readQuestion(x, who === undefined); return ask(f, book(), q, who === undefined ? q.who : who); }); if (!isNo(a)) remember(a as Answer);
  // Who and what, as far as it can be read, and only if it is somebody of ours and something that we have.
  const field = (k: string): unknown => (typeof x === 'object' && x !== null ? (x as Record<string, unknown>)[k] : undefined), m = field('measure'), asker = who === undefined ? caught(() => readWho(field('who'))) : who, sure = asker && !('no' in asker) && rolesOf(f, asker) ? asker : null;
  patiently(() => store().prepare('INSERT INTO asked (measure, kind, name, role, reason) VALUES (?, ?, ?, ?, ?)').run(typeof m === 'string' && isMeasure(m) ? m : null, sure?.kind ?? null, sure?.name ?? null, sure?.role ?? null, isNo(a) ? a.no : null)); return line(a);
}
const parsed = (text: string | undefined): unknown => { try { return JSON.parse(text ?? ''); } catch { return stop('bad_question'); } };

function usage(x: unknown): object {
  if (rolesOf(now(), readWho(x)) === null) return no('who_are_you'); const groups = new Map<string, { measure: string | null; kind: string | null; name: string | null; role: string | null; answered: number; refused: number; reasons: Record<string, number> }>(), asked = new Set<string>();
  for (const r of store().prepare('SELECT measure, kind, name, role, reason, count(*) AS n FROM asked GROUP BY measure, kind, name, role, reason ORDER BY measure, kind, name, role, reason').all() as { measure: string | null; kind: string | null; name: string | null; role: string | null; reason: string | null; n: number }[]) { const { measure, kind, name, role } = r, key = JSON.stringify([measure, kind, name, role]), g = groups.get(key) ?? groups.set(key, { measure, kind, name, role, answered: 0, refused: 0, reasons: {} }).get(key)!; if (measure) asked.add(measure); if (r.reason) { g.refused += r.n; g.reasons[r.reason] = r.n; } else g.answered += r.n; }
  return { used: [...groups.values()], never: ENTRIES.map(e => e.measure).filter(m => !asked.has(m)).sort() };
}
function define(x: unknown): object {
  const c = change(now(), x), d = store(); patiently(() => d.exec('BEGIN IMMEDIATE'));
  // From here on nobody else can write. Two owners at the same moment get two numbers, and the second one sees the first.
  try { const l = book()[c.measure], last = l.at(-1)!; if (c.from <= last.from) { d.exec('ROLLBACK'); return no('too_late'); } d.prepare('INSERT INTO versions (measure, version, day, settings) VALUES (?, ?, ?, ?)').run(c.measure, last.version + 1, c.from, JSON.stringify({ ...on(l, c.from).settings, ...c.set })); d.exec('COMMIT'); return { ok: true, measure: c.measure, version: last.version + 1, from: c.from }; } catch (e) { if (d.isTransaction) d.exec('ROLLBACK'); throw e; }
}

// ---- the conversation with an agent

/** The id exactly as it was written: a very large number would come back as another one. */
const idOf = (text: string): string => { const seen: [unknown, string][] = [], all: unknown = JSON.parse(text, function (this: unknown, k: string, v: unknown, c?: { source?: string }) { if (k === 'id' && typeof v === 'number') seen.push([this, c?.source ?? '']); return v; } as (k: string, v: unknown) => unknown); return seen.find(([o]) => o === all)?.[1] ?? ''; };

function tool(): void {
  let who: Who | null = null;
  const reply = (text: string): Bytes => {
    let id: unknown = null, raw = ''; const answer = safeLine((): Bytes => {
      try {
        const l = parsed(text) as Record<string, unknown>; raw = ''; if (typeof l !== 'object' || l === null || Array.isArray(l)) return line(no('bad_question')); if (typeof l['id'] === 'number' || typeof l['id'] === 'string') { id = l['id']; raw = idOf(text); } else return line(no('bad_question'));
        const only = (...keys: string[]): boolean => Object.keys(l).every(k => ['id', 'do', ...keys].includes(k)) && keys.every(k => k in l);
        if (l['do'] === 'hello' && only('who') && who === null) { const w = readWho(l['who']), a = list(now(), w); if (!('no' in a)) who = w; return line(a); }
        if (l['do'] === 'list' && only()) return line(who ? list(now(), who) : no('who_are_you'));
        if (l['do'] === 'ask' && only('question')) return question(l['question'], who);
        if (l['do'] === 'explain' && only('measure') && typeof l['measure'] === 'string') return line(explain(book(), l['measure'])); return line(no('bad_question'));
      } catch (e) { return line(caught(() => { throw e; }) as object); }
    }); return `{"id":${raw || JSON.stringify(id)},"answer":${answer}}`;
  };
  // Every line is answered when it is there. Nobody waits for the next one. A line ends where a line ends, and not at one of the rare characters that also mean "new line" to some programs.
  let rest = ''; process.stdin.setEncoding('utf8'); const each = (l: string): void => { process.stdout.write(`${reply(l.replace(/\r$/, ''))}\n`); };
  process.stdin.on('data', (chunk: string) => { const lines = (rest + chunk).split('\n'); rest = lines.pop()!; for (const l of lines) each(l); }).on('end', () => { if (rest !== '') each(rest); });
}

const [command, ...words] = process.argv.slice(2), one = words.length === 1 ? words[0] : undefined;
if (import.meta.main) {
  if (command === 'tool' && words.length === 0) tool();
  else {
    const out = safeLine((): Bytes => { try { return command === 'ask' ? question(((): unknown => { const x = caught(() => parsed(one)); return x; })()) : line(command === 'list' ? list(now(), readWho(parsed(one))) : command === 'explain' && one !== undefined ? explain(book(), one) : command === 'used' ? usage(parsed(one)) : command === 'define' ? define(parsed(one)) : command === 'news' ? news(parsed(one)) : no('bad_question')); } catch (e) { return line(caught(() => { throw e; }) as object); } });
    process.stdout.write(`${out}\n`); process.exitCode = isNo(JSON.parse(out) as object) ? 1 : 0;
  }
}
