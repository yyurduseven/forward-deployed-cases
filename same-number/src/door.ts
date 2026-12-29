// The door. ask | list | explain | used | define | tool     world/contract.md says what they mean.
// These are ours:
//   news '<who>'            final numbers that somebody was told, and that are not the same any more
//   history '<question>'    what this question has got before, copy by copy
//   planned '<who>'         definitions that change later
//   holes '<who>'           which order in which table keeps a number away
//   stamp <folder>          for whoever copies the tables: the paper copy.json that belongs next to them
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type { Answer, No, Reason, Who } from '../world/types.ts';
import { ask, caught, change, explain, list, no, readQuestion, readWho, rolesOf, stop } from './answer.ts';
import { NOT_SENT, facts } from './facts.ts';
import type { Facts } from './facts.ts';
import { ENTRIES, ENTRY, isMeasure, on, written } from './measures.ts';
import type { Book } from './measures.ts';
import { Broken, tables } from './tables.ts';
import type { Texts } from './tables.ts';

const DATA = process.env['GABLE_DATA'] || join(import.meta.dirname, '..', 'world', 'data'), STATE = process.env['GABLE_STATE'] || join(import.meta.dirname, '..', 'dist', 'state');
const FILES = ['orders.csv', 'order_lines.csv', 'payments.csv', 'refunds.csv', 'returns.csv', 'shipments.jsonl', 'customers.csv', 'products.csv', 'product_costs.csv', 'staff.csv', 'export.json'], PAPER = 'copy.json';
const nap = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
const patiently = <T>(what: () => T): T => { for (let i = 0; ; i++) try { return what(); } catch (e) { if (i >= 200 || !/locked|busy/i.test(String(e))) throw e; nap(10 + Math.random() * 40); } };

// ---- the tables, as they are in this moment

let known: { mark: string; facts: Facts } | null = null;
const mark = (): string => [...FILES, PAPER].map(f => { const s = statSync(join(DATA, f), { throwIfNoEntry: f !== PAPER }); return s ? `${s.size} ${s.mtimeMs} ${s.ino}` : 'none'; }).join('|');
const stamp = (raw: Buffer): string => createHash('sha256').update(raw).digest('hex');
/** Whoever copies the tables can put a paper next to them that says what each file was when it left. With it, nothing is cut off and nothing comes from another evening without being noticed. */
function texts(): Texts {
  const paper = existsSync(join(DATA, PAPER)) ? (JSON.parse(readFileSync(join(DATA, PAPER), 'utf8')) as Record<string, string>) : null;
  return name => { const raw = readFileSync(join(DATA, name)); if (paper && paper[name] !== stamp(raw)) throw new Broken(name); return raw.toString('utf8'); };
}
/** They are copied every night into the same folder. Half a copy looks like a normal one: orders of today with payments of yesterday. So we look before and after, and read again if anything has moved. */
function now(): Facts {
  for (let i = 0; ; i++) {
    try { const before = mark(); if (known?.mark === before) return known.facts; const read = facts(tables(texts())); if (mark() === before) { known = { mark: before, facts: read }; return read; } } catch (e) { if (i >= 20) throw e; }
    if (i >= 60) throw new Error('the tables do not come to rest'); nap(50);
  }
}

// ---- what we keep: changes of definitions, who has asked what, and the final numbers that somebody was told. Nothing that somebody typed.

let db: DatabaseSync | null = null;
function store(): DatabaseSync {
  if (db) return db; mkdirSync(STATE, { recursive: true }); const d = patiently(() => new DatabaseSync(join(STATE, 'door.db'))); d.exec('PRAGMA busy_timeout = 8000'); patiently(() => d.exec('PRAGMA journal_mode = WAL'));
  patiently(() => d.exec('CREATE TABLE IF NOT EXISTS versions (measure TEXT NOT NULL, version INTEGER NOT NULL, day TEXT NOT NULL, settings TEXT NOT NULL, PRIMARY KEY (measure, version)); CREATE TABLE IF NOT EXISTS asked (n INTEGER PRIMARY KEY AUTOINCREMENT, measure TEXT, kind TEXT, name TEXT, role TEXT, reason TEXT); CREATE TABLE IF NOT EXISTS told (n INTEGER PRIMARY KEY AUTOINCREMENT, question TEXT NOT NULL, asOf TEXT NOT NULL, value TEXT NOT NULL, parts TEXT, final INTEGER NOT NULL, definitions TEXT NOT NULL); CREATE INDEX IF NOT EXISTS told_question ON told (question)')); return db = d;
}
function book(): Book { const b = written(); for (const r of store().prepare('SELECT measure, version, day, settings FROM versions ORDER BY measure, version').all() as { measure: string; version: number; day: string; settings: string }[]) if (isMeasure(r.measure)) b[r.measure].push({ version: r.version, from: r.day, settings: JSON.parse(r.settings) }); return b; }

/** Something of ours is broken: a table that did not arrive whole, or the place where the definitions are. Then nobody gets a number, and nobody gets to read what was in it. */
const CLOSED = { no: 'days_missing' as Reason, words: no('days_missing').words };

type Bytes = string;
const safeLine = (what: () => Bytes): Bytes => { try { return what(); } catch { return line(CLOSED); } };
const line = (x: object): Bytes => JSON.stringify(x), isNo = (x: object): x is { no: Reason; words: string } => 'no' in x && !('measure' in x);
/** What somebody was told, once for each copy of the tables. Not who, and not what they typed. */
type Told = { question: string; asOf: string; value: string; parts: string | null; final: number; definitions: string };
const keyOf = (a: Pick<Answer, 'measure' | 'period' | 'split' | 'filter'>): string => JSON.stringify([a.measure, a.period, a.split, a.filter]), partsOf = (a: Answer): string | null => (a.parts ? JSON.stringify(a.parts) : null), told = (question?: string): Told[] => (question === undefined ? store().prepare('SELECT * FROM told ORDER BY n').all() : store().prepare('SELECT * FROM told WHERE question = ? ORDER BY n').all(question)) as Told[];
function remember(a: Answer): void {
  const key = keyOf(a), row = [key, a.asOf, String(a.value), partsOf(a), a.canChange ? 0 : 1, a.definitions.join(' ')] as const;
  patiently(() => store().prepare('INSERT INTO told (question, asOf, value, parts, final, definitions) SELECT ?1, ?2, ?3, ?4, ?5, ?6 WHERE NOT EXISTS (SELECT 1 FROM told WHERE question = ?1 AND asOf = ?2 AND value = ?3 AND parts IS ?4 AND final = ?5)').run(...row));
}
/** Reasons that are about the asker. Whoever gets one of these may not even hear that the question exists. */
const PRIVATE: Reason[] = ['who_are_you', 'not_for_you', 'not_that_way', 'whole_months_only', 'too_small'], money = (measure: string): boolean => isMeasure(measure) && ENTRY[measure].unit === 'USD';
/** Philippa: "I want to be told, and not find out by asking." Every final number that somebody was told is worked out again, and whatever is not the same any more is news, also if nobody has asked again. Only questions that this asker could ask. Two amounts next to each other can be one customer's bill, so outside finance money is only named. */
function news(x: unknown): object {
  const f = now(), b = book(), who = readWho(x), roles = rolesOf(f, who); if (roles === null) return no('who_are_you'); const open = roles.every(r => r === 'finance'), today = new Map<string, Answer | No>();
  return { news: told().filter(r => r.final === 1).flatMap(r => {
    const [measure, period, split, filter] = JSON.parse(r.question) as [string, { from: string; to: string }, string | null, Record<string, string[]>], a = today.get(r.question) ?? today.set(r.question, ask(f, b, { measure, period, split, filter, who })).get(r.question)!, gone = isNo(a) ? a.no : null; if (gone ? PRIVATE.includes(gone) : (a as Answer).value === Number(r.value) && partsOf(a as Answer) === r.parts) return [];
    const show = !money(measure) || open; return [{ measure, period, split, filter, told: r.asOf, ...(show ? { was: Number(r.value), ...(r.parts ? { wasParts: JSON.parse(r.parts) as object } : {}) } : {}), ...(gone ? { now: null, no: gone } : show ? { now: (a as Answer).value, ...(r.parts ? { nowParts: (a as Answer).parts } : {}) } : {}), asOf: f.tables.asOf }];
  }) };
}
/** Where did this number come from? What the same question has got, copy by copy, for whoever may ask it. Money outside finance is not in it: a running month, evening by evening, is one bill after the other. */
function history(x: unknown): object {
  const f = now(), q = readQuestion(x), a = ask(f, book(), q); if (isNo(a) && [...PRIVATE, 'unknown_measure', 'unknown_value', 'before_records', 'not_yet'].includes(a.no)) return a; if (money(q.measure) && !rolesOf(f, q.who!)!.every(r => r === 'finance')) return no('not_for_you');
  const { measure, period, split } = q, filter = Object.fromEntries(Object.entries(q.filter).sort(([m], [n]) => (m < n ? -1 : 1))); return { measure, period, split, filter, told: told(JSON.stringify([measure, period, split, filter])).map(r => ({ asOf: r.asOf, value: Number(r.value), ...(r.parts ? { parts: JSON.parse(r.parts) as object } : {}), final: r.final === 1, definitions: r.definitions.split(' ') })) };
}
const staff = (x: unknown, what: (f: Facts) => object): object => { const f = now(); return rolesOf(f, readWho(x)) === null ? no('who_are_you') : what(f); };
/** Changes of definitions that have not begun. Definitions are no secret. */
const coming = (x: unknown): object => staff(x, f => { const b = book(); return { planned: ENTRIES.flatMap(e => b[e.measure].filter(v => v.from > f.tables.today).map(v => ({ measure: e.measure, version: v.version, from: v.from, words: e.words(v) }))) }; });
/** For whoever repairs the tables: which table, which day, which order, and why. The no itself cannot say it, because it is always the same line. */
const holes = (x: unknown): object => staff(x, f => ({ tables: [...f.tables.broken].sort(), holes: f.holes.filter(h => !NOT_SENT.some(k => f.byId.get(h.order)?.kinds.has(k))) }));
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
    const out = safeLine((): Bytes => { try { return command === 'ask' ? question(((): unknown => { const x = caught(() => parsed(one)); return x; })()) : line(command === 'list' ? list(now(), readWho(parsed(one))) : command === 'explain' && one !== undefined ? explain(book(), one) : command === 'used' ? usage(parsed(one)) : command === 'define' ? define(parsed(one)) : command === 'news' ? news(parsed(one)) : command === 'history' ? history(parsed(one)) : command === 'planned' ? coming(parsed(one)) : command === 'holes' ? holes(parsed(one)) : command === 'stamp' && one !== undefined ? Object.fromEntries(FILES.map(n => [n, stamp(readFileSync(join(one, n)))])) : no('bad_question')); } catch (e) { return line(caught(() => { throw e; }) as object); } });
    process.stdout.write(`${out}\n`); process.exitCode = isNo(JSON.parse(out) as object) ? 1 : 0;
  }
}
