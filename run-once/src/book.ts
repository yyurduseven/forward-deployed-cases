// The diary of the scheduler: one table that only grows. Whoever writes takes the pen first, reads what is new, decides, and writes.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { Brain } from './brain.ts';
import type { Fact, Run } from './brain.ts';

const nap = (ms: number): void => { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); };
/** Many programs may open the same new file at the same moment. */
const patiently = <T>(what: () => T): T => { for (let i = 0; ; i++) try { return what(); } catch (e) { if (i >= 200 || !/locked|busy/i.test(String(e))) throw e; nap(10 + Math.random() * 40); } };

export class Book {
  brain: Brain;
  private readonly db: DatabaseSync;
  private readonly zone: string;
  private readonly now: () => number;
  private readonly folder: string;
  private readonly people: ReadonlySet<string>;
  constructor(folder: string, zone: string, now: () => number, people: ReadonlySet<string> = new Set()) {
    this.folder = folder; this.now = now; this.zone = zone; this.people = people; this.brain = new Brain(zone, people);
    this.db = patiently(() => new DatabaseSync(join(folder, 'diary.db')));
    this.db.exec('PRAGMA busy_timeout = 10000');
    patiently(() => this.db.exec('PRAGMA journal_mode = WAL'));
    // A fact is on the disk before anybody acts on it, also if the power goes. `fullfsync` is for Macs, which otherwise only tell the disk to hurry.
    this.db.exec('PRAGMA synchronous = FULL; PRAGMA fullfsync = ON');
    patiently(() => this.db.exec('CREATE TABLE IF NOT EXISTS facts (n INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, fact TEXT NOT NULL); CREATE TABLE IF NOT EXISTS pulse (only INTEGER PRIMARY KEY CHECK (only = 1), at INTEGER NOT NULL)'));
    this.read();
  }
  /** Writes down that these machines are about to be started. Whoever has decided that has not held the pen: in the meantime somebody may have canceled it, or given it by hand. So every one is looked at again.
   *  The folder of the attempt is made while we hold the pen. If there is no room for it, nothing has begun. */
  begin(wanted: readonly { job: number; for: number }[], boot: string): { n: number; run: Run; until: number }[] {
    return this.write((brain, put, at) => wanted.flatMap(w => {
      const run = brain.run(w.job, w.for)!, until = brain.startable(run, at); if (until === null) return [];
      const n = put({ at, fact: 'begun', job: w.job, for: w.for, until: Number.isFinite(until) ? until : 0, boot }); this.room(n);
      return [{ n, run, until }];
    }));
  }
  /** An empty folder for this attempt. If there is one already, it belongs to a diary that was lost or put back, and what lies in it is not about us. */
  private room(n: number): void { const dir = join(this.folder, 'attempts', String(n)); if (existsSync(dir)) renameSync(dir, `${dir}-old-${Date.now()}`); mkdirSync(dir, { recursive: true }); }
  /** The scheduler says that it is alive, and that it can write. */
  beat(): void { this.db.prepare('INSERT INTO pulse (only, at) VALUES (1, ?) ON CONFLICT (only) DO UPDATE SET at = excluded.at').run(Math.round(this.now())); }
  pulse(): number | null { return (this.db.prepare('SELECT at FROM pulse').get() as { at: number } | undefined)?.at ?? null; }
  /** Everything that others have written since we last looked. */
  read(): void { for (const row of this.db.prepare('SELECT n, fact FROM facts WHERE n > ? ORDER BY n').all(this.brain.last) as { n: number; fact: string }[]) this.brain.read(row.n, JSON.parse(row.fact) as Fact); }

  /** `decide` sees the newest facts and may write. Nobody else can write until it is done. If it throws, nothing is written.
   *  `at` is the time at which we got the pen. Whoever looks at the clock before he waits for the pen decides with an old time. */
  write<T>(decide: (brain: Brain, put: (fact: Fact) => number, at: number) => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.read();
      const add = this.db.prepare('INSERT INTO facts (at, fact) VALUES (?, ?)');
      const out = decide(this.brain, fact => { const n = Number(add.run(Math.round(fact.at), JSON.stringify(fact)).lastInsertRowid); this.brain.read(n, fact); return n; }, this.now());
      this.db.exec('COMMIT');
      return out;
    } catch (e) {
      if (this.db.isTransaction) this.db.exec('ROLLBACK');
      this.brain = new Brain(this.zone, this.people); this.read(); // it has read facts that do not exist now
      throw e;
    }
  }
}

/** Only one may be the scheduler. The lock is held by the operating system, and it goes when we go, however we go. */
export function onlyOne(folder: string): boolean {
  try {
    const db = new DatabaseSync(join(folder, 'only-one.db'));
    db.exec('PRAGMA busy_timeout = 1000');
    db.exec('BEGIN EXCLUSIVE');
    held = db; return true;
  } catch { return false; }
}
let held: DatabaseSync | null = null;
export const isHeld = (): boolean => held !== null;
