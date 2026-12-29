// Mails an invoice. With --key it remembers the key for good and refuses to do the same key again.
import { work } from '../machine.ts';
await work({ name: 'invoice', usage: 'invoice <owner> <dollars> [--key <key>] --for <moment>', fits: a => a.length === 2 && Number(a[1]) > 0, acts: [2, 5], answers: [1, 4], keys: true });
