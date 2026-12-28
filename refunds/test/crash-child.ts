// The program that gets killed. Its payment company writes to a file, so what it did outlives the crash.
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { Desk } from '../src/desk.ts';
import { PEOPLE } from '../src/orders.ts';
import type { Payment, PaymentCompany } from '../src/payments.ts';
import { SqliteStore } from '../src/sqlite.ts';

export function filePayments(file: string, now: () => number, dieWhen?: string): PaymentCompany {
  const read = () => (existsSync(file) ? readFileSync(file, 'utf8').trim().split('\n').filter(Boolean).map(l => JSON.parse(l) as Payment) : []);
  const die = () => { process.kill(process.pid, 'SIGKILL'); };
  return {
    async list(order) { return read().filter(p => p.order === order); },
    async refund(p) {
      if (dieWhen === 'before the money leaves') die();
      if (!read().some(x => x.key === p.key)) appendFileSync(file, JSON.stringify({ id: 'p' + (read().length + 1), ...p, at: now() }) + '\n');
      if (dieWhen === 'after the money left') die();
    },
  };
}

if (import.meta.main) {
  const [db, bank, when] = process.argv.slice(2) as [string, string, string];
  const now = () => Date.parse('2026-03-06T09:00:00Z');
  const store = new SqliteStore(db);
  store.addOrder({
    id: 'A', customer: 'A', email: 'a@example.com', promised: '2026-03-02', frostFrom: null, frostTo: null, handed: '2026-02-27',
    lastSeen: '2026-03-05', arrived: '2026-03-05', checked: '2026-03-06', card: 1900, voucher: 0, units: [{ id: 'A1', name: 'Fern', kind: 'plant', cents: 1900 }],
  });
  const company = filePayments(bank, now, when);
  const desk = new Desk(store, { card: company, voucher: company }, now, PEOPLE);
  await desk.refund({ request: 'q', order: 'A', by: 'Lea', reported: '2026-03-06', neverCame: false, harms: { A1: 'died' }, second: false });
}
