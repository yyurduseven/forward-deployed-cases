// Kills the real program with SIGKILL in the middle of a refund, then opens the same database again.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Desk } from '../src/desk.ts';
import { PEOPLE } from '../src/orders.ts';
import { SqliteStore } from '../src/sqlite.ts';
import { filePayments } from './crash-child.ts';

const child = join(import.meta.dirname, 'crash-child.ts');

for (const [when, leftBefore] of [['before the money leaves', 0], ['after the money left', 1]] as const) {
  test(`killed ${when}: paid exactly once after a restart`, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'refund-crash-')), db = join(dir, 'desk.db'), bank = join(dir, 'bank.jsonl');
    const run = spawnSync('node', [child, db, bank, when], { encoding: 'utf8' });
    assert.equal(run.signal, 'SIGKILL', run.stderr);
    const payments = () => (existsSync(bank) ? readFileSync(bank, 'utf8').trim().split('\n').filter(Boolean) : []);
    assert.equal(payments().length, leftBefore);

    let now = Date.parse('2026-03-06T09:05:00Z');
    const store = new SqliteStore(db);
    assert.equal(store.leg('A-R1-card')!.state, 'sending', 'the intention survived the crash');
    const company = filePayments(bank, () => now);
    const desk = new Desk(store, { card: company, voucher: company }, () => now, PEOPLE);
    desk.recover();
    for (let i = 0; i < 20; i++) { now += 60_000; await desk.sweep(); }
    assert.equal(store.leg('A-R1-card')!.state, 'paid');
    assert.equal(payments().length, 1);
    store.close();
  });
}
