// Reads the log of Friday, November 20, and answers three questions: who held the four connections,
// when were the doors red, and does the theory of the evening hold?   node tools/friday.ts
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Line { t: string; level: string; op: string; ms?: number; wait?: number; msg?: string; due?: number; sent?: number; house?: string; door?: string; open?: boolean; reason?: string; booking?: string; out?: number }
export interface Span { from: number; to: number }

const folder = join(import.meta.dirname, '..', 'incident');
export const readLog = (path = join(folder, 'log.ndjson')) => readFileSync(path, 'utf8').trim().split('\n').map(l => JSON.parse(l) as Line);
export const house = (at: number) => new Date(at - 6 * 3600_000).toISOString().slice(11, 16);

/** While a call has a connection: from the end of its wait to the end of the call. Our code also writes down the time without one, as `out`. */
export const held = (l: Line): Span => ({ from: Date.parse(l.t) - (l.ms ?? 0) + (l.wait ?? 0) + (l.out ?? 0), to: Date.parse(l.t) });
export const busy = (l: Line) => l.msg?.startsWith('store busy') === true;

export function holders(log: Line[]): Record<string, { calls: number; seconds: number; longest: number }> {
  const out: Record<string, { calls: number; seconds: number; longest: number }> = {};
  for (const l of log) {
    if (l.ms === undefined || l.op === 'text' || busy(l)) continue;
    const s = (held(l).to - held(l).from) / 1000, o = (out[l.op] ??= { calls: 0, seconds: 0, longest: 0 });
    o.calls++; o.seconds += s; o.longest = Math.max(o.longest, s);
  }
  return out;
}

/** The rounds of the reminder job. A round that takes longer than a minute meets the next one. */
export const rounds = (log: Line[]) => log.filter(l => l.op === 'runReminders' && !busy(l)).map(l => ({ ...held(l), due: l.due ?? 0, sent: l.sent ?? 0 }));

/** The most connections that one kind of call held at the same time, minute by minute. */
export function atOnce(spans: Span[], from: number, to: number): { at: number; n: number }[] {
  const out: { at: number; n: number }[] = [];
  for (let at = from; at < to; at += 60_000) {
    const inside = spans.filter(s => s.from < at + 60_000 && s.to > at), points = [at, ...inside.map(s => s.from).filter(t => t >= at)];
    out.push({ at, n: Math.max(0, ...points.map(p => inside.filter(s => s.from <= p && s.to > p).length)) });
  }
  return out;
}

export interface Red { house: string; door: string; from: number; to: number; tries: number; why: 'busy' | 'too-early'; opened: boolean }
/** Red lights without a break. A stretch ends when the door opens, or when nobody has tried for five minutes. */
export function red(log: Line[]): Red[] {
  const out: Red[] = [], open = new Map<string, Red>();
  for (const l of log) {
    if (l.op !== 'checkDoor') continue;
    const key = `${l.house} ${l.door}`, at = Date.parse(l.t), last = open.get(key), why = busy(l) ? 'busy' : l.reason === 'too-early' ? 'too-early' : null;
    if (last && (at - last.to > 5 * 60_000 || (why && why !== last.why))) open.delete(key);
    const now = open.get(key);
    if (why) {
      const r = now ?? { house: l.house!, door: l.door!, from: at - (l.ms ?? 0), to: at, tries: 0, why, opened: false };
      if (!now) { open.set(key, r); out.push(r); }
      r.to = at; r.tries++;
    } else if (l.open && now) { now.to = at; now.opened = true; open.delete(key); }
  }
  return out;
}
export const minutes = (r: Span) => (r.to - r.from) / 60_000;
/** What people asked for and did not get, apart from the doors. */
export const lost = (log: Line[]) => log.filter(l => busy(l) && (l.op === 'cancelBooking' || l.op === 'book'));

if (import.meta.main) {
  const log = readLog(), h = holders(log), all = Object.values(h).reduce((n, x) => n + x.seconds, 0);
  console.log('Who held a connection, in seconds:');
  for (const [op, x] of Object.entries(h).sort((a, b) => b[1].seconds - a[1].seconds)) console.log(`  ${op.padEnd(14)} ${String(x.calls).padStart(4)} calls ${x.seconds.toFixed(1).padStart(9)}  ${(x.seconds / all * 100).toFixed(2).padStart(6)} %   longest ${x.longest.toFixed(1)}`);
  const r = rounds(log), slow = r.filter(x => x.to - x.from > 60_000);
  console.log(`\nReminder rounds: ${r.length}, longer than a minute: ${slow.length}, first ${house(slow[0]!.from)}, last ${house(slow.at(-1)!.to)}. Texts tried: ${r.reduce((n, x) => n + x.due, 0)}, sent: ${r.reduce((n, x) => n + x.sent, 0)}`);
  console.log('\nRed lights of a minute or more, without a break:');
  for (const d of red(log).filter(d => minutes(d) >= 1)) console.log(`  ${d.why.padEnd(9)} ${d.house.padEnd(6)} ${d.door.padEnd(8)} ${house(d.from)} to ${house(d.to)}  ${minutes(d).toFixed(1).padStart(5)} min, ${d.tries} tries`);
  console.log(`\nCodes that were right and "too early": ${log.filter(l => l.reason === 'too-early').length}`);
  console.log('\nNot booked, not canceled:');
  for (const l of lost(log)) console.log(`  ${house(Date.parse(l.t))} ${l.op} ${l.booking ?? ''}`);
}
