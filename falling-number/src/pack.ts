// Packs the conversations into one short string per column, so the browser can load all of them.
//   npm run pack   writes demo/data.ts
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { cut, diagnose, looked, read } from './diagnose.ts';
import { csv, longest, type Talk } from './load.ts';

const B36 = '0123456789abcdefghijklmnopqrstuvwxyz';
const DAY0 = Date.parse('2026-10-12');
export const TOOLS = ['order_lookup', 'parcel_tracking', 'delivery_slots', 'delivery_update', 'refund_create', 'subscription_get', 'subscription_update', 'help_search', 'payment_status', 'account_check'];

/** Columns with a short list of values: each value becomes one letter, in the order of how often it appears. */
const NAMED: Record<string, (t: Talk) => string> = {
  customer: t => t.customer, channel: t => t.channel, topic: t => t.topic, language: t => t.language, region: t => t.region, release: t => t.release,
  length: t => { const n = longest(t, 'order_lookup'); return !looked(t) ? 'no order lookup' : cut(t) ? 'exactly 8,000' : n < 2000 ? 'under 2,000' : n < 4000 ? '2,000 to 3,999' : n < 6000 ? '4,000 to 5,999' : '6,000 to 7,999'; },
};

export function pack(root: string): string {
  const { talks, doubles } = read(root), d = diagnose(talks), columns: Record<string, { values: string[]; rows: string }> = {};
  for (const [name, of] of Object.entries(NAMED)) {
    const n = new Map<string, number>();
    for (const t of talks) n.set(of(t), (n.get(of(t)) ?? 0) + 1);
    const values = [...n].sort((a, b) => b[1] - a[1]).map(([v]) => v);
    columns[name] = { values, rows: talks.map(t => B36[values.indexOf(of(t))]).join('') };
  }
  const day = talks.map(t => B36[(Date.parse(t.day) - DAY0) / 864e5]).join(''), hour = talks.map(t => B36[t.hour]).join('');
  const solved = talks.map(t => Number(t.solved)).join('');
  const asked = talks.map(t => TOOLS.reduce((n, tool, i) => n + (t.calls.some(c => c.tool === tool) ? 2 ** i : 0), 0).toString(36).padStart(2, '0')).join('');
  const place = new Map(talks.map((t, i) => [t.id, i]));
  const transcripts = readFileSync(join(root, 'data', 'transcripts.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l) as { conversation_id: string; messages: { from: string; text: string }[] })
    .filter(x => place.has(x.conversation_id)).map(x => ({ row: place.get(x.conversation_id)!, lines: x.messages.map(m => (m.from === 'customer' ? 'c' : 'a') + m.text) }));
  const changes = csv(readFileSync(join(root, 'data', 'changes.csv'), 'utf8')).map(c => ({ day: (Date.parse(c['date']!) - DAY0) / 864e5, time: c['time']!, text: c['change']!, by: c['reported_by']! }));
  return `// Made by "npm run pack" from the files in data/. Do not edit.\nexport const DATA = ${JSON.stringify({ day, hour, solved, asked, columns, changes, transcripts, doubles, effects: d.effects })};\n`;
}

/** The sealed text, once it has been opened, for the button at the end of the screen. */
export function packSeal(root: string): string {
  const seal = JSON.parse(readFileSync(join(root, 'data', 'seal.json'), 'utf8')) as { cause_sha256: string; sealed_at: string }, file = join(root, 'sealed', 'cause.md');
  const open = existsSync(file), verdict = open ? (JSON.parse(readFileSync(join(root, 'case.json'), 'utf8')) as { verdict: string }).verdict : null;
  return `// Made by "npm run pack". Until the seal is opened there is only its fingerprint.\nexport const SEAL: { sha256: string; sealedAt: string; text: string | null; verdict: string | null } = ${JSON.stringify({ sha256: seal.cause_sha256, sealedAt: seal.sealed_at, text: open ? readFileSync(file, 'utf8') : null, verdict }, null, 1)};\n`;
}

if (import.meta.main) {
  const root = join(import.meta.dirname, '..'), text = pack(root);
  writeFileSync(join(root, 'demo', 'data.ts'), text);
  writeFileSync(join(root, 'demo', 'seal.ts'), packSeal(root));
  console.log(`demo/data.ts: ${Math.round(text.length / 1024)} KB`);
}
