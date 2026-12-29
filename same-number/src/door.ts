// The door. ask | list | explain | used | define | tool     world/contract.md says what they mean.
import { mkdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { DatabaseSync } from 'node:sqlite';
import type { Reason, Who } from '../world/types.ts';
import { ask, caught, change, explain, list, no, readQuestion, readWho, rolesOf, stop } from './answer.ts';
import { facts } from './facts.ts';
import type { Facts } from './facts.ts';
import { ENTRIES, isMeasure, on, written } from './measures.ts';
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

// ---- what we keep: changes of definitions, and who has asked what. Never a number, and nothing that somebody typed.

let db: DatabaseSync | null = null;
function store(): DatabaseSync {
  if (db) return db; mkdirSync(STATE, { recursive: true }); const d = patiently(() => new DatabaseSync(join(STATE, 'door.db'))); d.exec('PRAGMA busy_timeout = 8000'); patiently(() => d.exec('PRAGMA journal_mode = WAL'));
  patiently(() => d.exec('CREATE TABLE IF NOT EXISTS versions (measure TEXT NOT NULL, version INTEGER NOT NULL, day TEXT NOT NULL, settings TEXT NOT NULL, PRIMARY KEY (measure, version)); CREATE TABLE IF NOT EXISTS asked (n INTEGER PRIMARY KEY AUTOINCREMENT, measure TEXT, kind TEXT, name TEXT, role TEXT, reason TEXT)')); return db = d;
}
function book(): Book { const b = written(); for (const r of store().prepare('SELECT measure, version, day, settings FROM versions ORDER BY measure, version').all() as { measure: string; version: number; day: string; settings: string }[]) if (isMeasure(r.measure)) b[r.measure].push({ version: r.version, from: r.day, settings: JSON.parse(r.settings) }); return b; }

/** Something of ours is broken: a table that did not arrive whole, or the place where the definitions are. Then nobody gets a number, and nobody gets to read what was in it. */
const CLOSED = { no: 'days_missing' as Reason, words: no('days_missing').words };

type Bytes = string;
const safeLine = (what: () => Bytes): Bytes => { try { return what(); } catch { return line(CLOSED); } };
const line = (x: object): Bytes => JSON.stringify(x), isNo = (x: object): x is { no: Reason; words: string } => 'no' in x && !('measure' in x);
/** One question, answered and written down. `who`: in a conversation it was settled at the beginning. */
function question(x: unknown, who?: Who | null): Bytes {
  const f = now(), a = caught(() => { const q = readQuestion(x, who === undefined); return ask(f, book(), q, who === undefined ? q.who : who); });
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

function tool(): void {
  let who: Who | null = null;
  const reply = (text: string): Bytes => {
    let id: unknown = null; const answer = safeLine((): Bytes => {
      try {
        const l = parsed(text) as Record<string, unknown>; if (typeof l !== 'object' || l === null || Array.isArray(l)) return line(no('bad_question')); if (typeof l['id'] === 'number' || typeof l['id'] === 'string') id = l['id']; else return line(no('bad_question'));
        const only = (...keys: string[]): boolean => Object.keys(l).every(k => ['id', 'do', ...keys].includes(k)) && keys.every(k => k in l);
        if (l['do'] === 'hello' && only('who') && who === null) { const w = readWho(l['who']), a = list(now(), w); if (!('no' in a)) who = w; return line(a); }
        if (l['do'] === 'list' && only()) return line(who ? list(now(), who) : no('who_are_you'));
        if (l['do'] === 'ask' && only('question')) return question(l['question'], who);
        if (l['do'] === 'explain' && only('measure') && typeof l['measure'] === 'string') return line(explain(book(), l['measure'])); return line(no('bad_question'));
      } catch (e) { return line(caught(() => { throw e; }) as object); }
    }); return `{"id":${JSON.stringify(id)},"answer":${answer}}`;
  };
  // Every line is answered when it is there. Nobody waits for the next one.
  createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', l => process.stdout.write(`${reply(l)}\n`));
}

const [command, ...words] = process.argv.slice(2), one = words.length === 1 ? words[0] : undefined;
if (import.meta.main) {
  if (command === 'tool' && words.length === 0) tool();
  else {
    const out = safeLine((): Bytes => { try { return command === 'ask' ? question(((): unknown => { const x = caught(() => parsed(one)); return x; })()) : line(command === 'list' ? list(now(), readWho(parsed(one))) : command === 'explain' && one !== undefined ? explain(book(), one) : command === 'used' ? usage(parsed(one)) : command === 'define' ? define(parsed(one)) : no('bad_question')); } catch (e) { return line(caught(() => { throw e; }) as object); } });
    process.stdout.write(`${out}\n`); process.exitCode = isNo(JSON.parse(out) as object) ? 1 : 0;
  }
}
