// The same storage in one SQLite file, with the guards written as rules of the database.
import { DatabaseSync, type SQLOutputValue } from 'node:sqlite';
import { Taken, type Store } from './store.ts';
import type { Entry, Leg, LegState, Link, Order, Refund, Unit } from './types.ts';

const SCHEMA = `
  PRAGMA journal_mode = WAL;
  PRAGMA synchronous = FULL;
  PRAGMA foreign_keys = ON;
  PRAGMA busy_timeout = 5000;
  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY, customer TEXT NOT NULL, email TEXT NOT NULL,
    promised TEXT NOT NULL, frostFrom TEXT, frostTo TEXT, handed TEXT NOT NULL, lastSeen TEXT, arrived TEXT, checked TEXT NOT NULL,
    card INTEGER NOT NULL CHECK (card >= 0), voucher INTEGER NOT NULL CHECK (voucher >= 0)) STRICT;
  CREATE TABLE IF NOT EXISTS units (
    id TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), name TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('plant', 'other', 'fee')), cents INTEGER NOT NULL CHECK (cents >= 0)) STRICT;
  CREATE TABLE IF NOT EXISTS refunds (
    id TEXT PRIMARY KEY, request TEXT NOT NULL UNIQUE, order_id TEXT NOT NULL REFERENCES orders(id),
    cents INTEGER NOT NULL CHECK (cents > 0), who TEXT NOT NULL, at INTEGER NOT NULL,
    status TEXT NOT NULL CHECK (status IN ('waiting', 'going', 'declined')), decidedBy TEXT, what TEXT NOT NULL, body TEXT NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS taken (
    unit TEXT PRIMARY KEY REFERENCES units(id), refund TEXT NOT NULL REFERENCES refunds(id)) STRICT;
  CREATE TABLE IF NOT EXISTS legs (
    id TEXT PRIMARY KEY, refund TEXT NOT NULL REFERENCES refunds(id), order_id TEXT NOT NULL REFERENCES orders(id),
    dest TEXT NOT NULL CHECK (dest IN ('card', 'voucher')), cents INTEGER NOT NULL CHECK (cents > 0),
    key TEXT NOT NULL UNIQUE, state TEXT NOT NULL, version INTEGER NOT NULL, firstSent INTEGER, lastSent INTEGER, next INTEGER NOT NULL,
    doneAt INTEGER, maybe INTEGER NOT NULL, proof TEXT, why TEXT NOT NULL, UNIQUE (refund, dest)) STRICT;
  CREATE INDEX IF NOT EXISTS legs_state ON legs (state, next);
  CREATE INDEX IF NOT EXISTS units_order ON units (order_id);
  CREATE INDEX IF NOT EXISTS refunds_order ON refunds (order_id);
  CREATE INDEX IF NOT EXISTS legs_order ON legs (order_id);
  CREATE TABLE IF NOT EXISTS links (
    payment TEXT PRIMARY KEY, order_id TEXT NOT NULL REFERENCES orders(id), leg TEXT REFERENCES legs(id), who TEXT NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS journal (at INTEGER NOT NULL, order_id TEXT NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS journal_order ON journal (order_id);
  CREATE TRIGGER IF NOT EXISTS journal_keeps BEFORE DELETE ON journal BEGIN SELECT RAISE(ABORT, 'the journal is only added to'); END;
  CREATE TRIGGER IF NOT EXISTS journal_stays BEFORE UPDATE ON journal BEGIN SELECT RAISE(ABORT, 'the journal is only added to'); END;
`;

type Row = Record<string, SQLOutputValue>;

export class SqliteStore implements Store {
  private db: DatabaseSync;
  private depth = 0;

  constructor(file: string) {
    this.db = new DatabaseSync(file);
    this.db.exec(SCHEMA);
  }
  close() { this.db.close(); }

  tx<T>(work: () => T): T {
    if (this.depth) return work();
    this.db.exec('BEGIN IMMEDIATE');
    this.depth++;
    try { const r = work(); this.db.exec('COMMIT'); return r; }
    catch (e) { this.db.exec('ROLLBACK'); throw e; }
    finally { this.depth--; }
  }
  private all(sql: string, ...v: (string | number | null)[]): Row[] { return this.db.prepare(sql).all(...v); }
  private one(sql: string, ...v: (string | number | null)[]): Row | undefined { return this.db.prepare(sql).get(...v); }
  private run(sql: string, ...v: (string | number | null)[]) { return this.db.prepare(sql).run(...v).changes; }

  addOrder(o: Order) {
    this.tx(() => {
      this.run('INSERT INTO orders VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', o.id, o.customer, o.email, o.promised, o.frostFrom, o.frostTo, o.handed, o.lastSeen, o.arrived, o.checked, o.card, o.voucher);
      for (const u of o.units) this.run('INSERT INTO units VALUES (?,?,?,?,?)', u.id, o.id, u.name, u.kind, u.cents);
    });
  }
  private toOrder(r: Row): Order {
    const units = this.all('SELECT id, name, kind, cents FROM units WHERE order_id = ? ORDER BY rowid', r['id'] as string).map(u => ({ ...u }) as unknown as Unit);
    return { ...r, units } as unknown as Order;
  }
  orders() { return this.all('SELECT * FROM orders ORDER BY id').map(r => this.toOrder(r)); }
  find(q: string, limit: number) {
    const like = `%${q.trim().replace(/[\\%_]/g, c => '\\' + c)}%`;
    return this.all(`SELECT * FROM orders WHERE id LIKE ?1 ESCAPE '\\' OR customer LIKE ?1 ESCAPE '\\' OR email LIKE ?1 ESCAPE '\\' ORDER BY id LIMIT ?2`, like, limit).map(r => this.toOrder(r));
  }
  order(id: string) { const r = this.one('SELECT * FROM orders WHERE id = ?', id); return r && this.toOrder(r); }

  addRefund(r: Refund, units: string[], legs: Leg[]) {
    this.tx(() => {
      try {
        this.run('INSERT INTO refunds VALUES (?,?,?,?,?,?,?,?,?,?)', r.id, r.request, r.order, r.cents, r.by, r.at, r.status, r.decidedBy, r.what, r.body);
        for (const u of units) this.run('INSERT INTO taken VALUES (?,?)', u, r.id);
      } catch (e) {
        if (/UNIQUE constraint failed/.test((e as Error).message)) throw new Taken((e as Error).message);
        throw e;
      }
      for (const l of legs) this.run('INSERT INTO legs VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)', l.id, l.refund, l.order, l.to, l.cents, l.key, l.state, l.version, l.firstSent, l.lastSent, l.next, l.doneAt, Number(l.maybe), l.proof, l.why);
    });
  }
  private toRefund(r: Row): Refund { const { order_id, who, ...x } = r; return { ...x, order: order_id, by: who } as unknown as Refund; }
  refund(id: string) { const r = this.one('SELECT * FROM refunds WHERE id = ?', id); return r && this.toRefund(r); }
  refundByRequest(q: string) { const r = this.one('SELECT * FROM refunds WHERE request = ?', q); return r && this.toRefund(r); }
  refundsOf(order: string) { return this.all('SELECT * FROM refunds WHERE order_id = ? ORDER BY rowid', order).map(r => this.toRefund(r)); }
  setRefund(r: Refund) { this.run('UPDATE refunds SET status = ?, decidedBy = ? WHERE id = ?', r.status, r.decidedBy, r.id); }
  release(refund: string) { this.run('DELETE FROM taken WHERE refund = ?', refund); }
  takenBy(unit: string) { return this.one('SELECT refund FROM taken WHERE unit = ?', unit)?.['refund'] as string | undefined; }
  unitsOf(refund: string) { return this.all('SELECT unit FROM taken WHERE refund = ?', refund).map(r => r['unit'] as string); }

  private toLeg(r: Row): Leg { const { order_id, dest, maybe, ...x } = r; return { ...x, order: order_id, to: dest, maybe: maybe === 1 } as unknown as Leg; }
  leg(id: string) { const r = this.one('SELECT * FROM legs WHERE id = ?', id); return r && this.toLeg(r); }
  legsOf(order: string) { return this.all('SELECT * FROM legs WHERE order_id = ? ORDER BY rowid', order).map(r => this.toLeg(r)); }
  legsIn(...states: LegState[]) {
    return this.all(`SELECT * FROM legs WHERE state IN (${states.map(() => '?').join(',')}) ORDER BY rowid`, ...states).map(r => this.toLeg(r));
  }
  move(before: Leg, change: Partial<Leg>) {
    const a: Leg = { ...before, ...change, version: before.version + 1 };
    const n = this.run('UPDATE legs SET state=?, version=?, firstSent=?, lastSent=?, next=?, doneAt=?, maybe=?, proof=?, why=? WHERE id=? AND version=?',
      a.state, a.version, a.firstSent, a.lastSent, a.next, a.doneAt, Number(a.maybe), a.proof, a.why, a.id, before.version);
    return n === 1 ? a : null;
  }

  links(order: string) {
    return this.all('SELECT * FROM links WHERE order_id = ?', order).map(({ order_id, who, ...x }) => ({ ...x, order: order_id, by: who }) as unknown as Link);
  }
  addLink(l: Link) {
    try { this.run('INSERT INTO links VALUES (?,?,?,?)', l.payment, l.order, l.leg, l.by); }
    catch (e) { throw /UNIQUE constraint failed/.test((e as Error).message) ? new Taken(`${l.payment} is already explained`) : e; }
  }
  write(e: Entry) { this.run('INSERT INTO journal VALUES (?,?,?,?)', e.at, e.order, e.who, e.text); }
  journal(order: string) {
    return this.all('SELECT * FROM journal WHERE order_id = ? ORDER BY rowid', order).map(({ order_id, ...x }) => ({ ...x, order: order_id }) as unknown as Entry);
  }
}
