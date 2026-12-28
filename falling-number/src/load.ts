// Reads the two files, puts both on one clock, and says what it threw away.
import type { Row } from './drop.ts';

/** A small CSV reader: quotes, doubled quotes, commas inside quotes. */
export function csv(text: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (quoted) { if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else quoted = false; } else cell += c; }
    else if (c === '"') quoted = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  const [head, ...body] = rows;
  return body.filter(r => r.length === head!.length).map(r => Object.fromEntries(head!.map((h, i) => [h, r[i]!])));
}

const zone = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
const offsets = new Map<number, number>();
/** How far the wall clock is ahead of UTC at this moment. Asked once per hour, because the calendar is slow. */
function ahead(utc: number): number {
  const hour = Math.floor(utc / 3600_000);
  let o = offsets.get(hour);
  if (o === undefined) {
    const p = Object.fromEntries(zone.formatToParts(hour * 3600_000).map(x => [x.type, Number(x.value)]));
    o = Date.UTC(p['year']!, p['month']! - 1, p['day'], p['hour'], p['minute'], p['second']) - hour * 3600_000;
    offsets.set(hour, o);
  }
  return o;
}
export function toUtc(local: string): number {
  const asIf = Date.parse(local.replace(' ', 'T') + 'Z'), first = asIf - ahead(asIf);
  return asIf - ahead(first);
}
/** Back to the wall clock, for people. */
export const wall = (utc: number) => new Date(utc + ahead(utc));

export interface Call { at: number; tool: string; status: string; ms: number; chars: number }
export interface Talk extends Row {
  id: string; channel: string; language: string; region: string; topic: string; customer: string; release: string;
  messages: number; reason: string; back: string; rating: number | null;
  day: string; hour: number; weekday: number;
  calls: Call[]; tools: string;
}
export interface Loaded { talks: Talk[]; doubles: number; empty: Record<string, number>; lostCalls: number }

export function load(conversations: string, toolCalls: string): Loaded {
  const calls = new Map<string, Call[]>();
  for (const r of csv(toolCalls)) {
    const list = calls.get(r['conversation_id']!) ?? [];
    list.push({ at: Date.parse(r['called_at']!), tool: r['tool']!, status: r['status']!, ms: Number(r['latency_ms']), chars: Number(r['response_chars']) });
    calls.set(r['conversation_id']!, list);
  }
  const seen = new Set<string>(), empty: Record<string, number> = {}, talks: Talk[] = [];
  let doubles = 0;
  for (const r of csv(conversations)) {
    const id = r['conversation_id']!;
    if (seen.has(id)) { doubles++; continue; }
    seen.add(id);
    for (const [k, v] of Object.entries(r)) if (v === '' && !['handover_reason', 'came_back_3d', 'rating'].includes(k)) empty[k] = (empty[k] ?? 0) + 1;
    const at = toUtc(r['started_at']!), w = wall(at), mine = (calls.get(id) ?? []).sort((a, b) => a.at - b.at);
    talks.push({
      id, at, solved: r['handed_over'] === 'no', channel: r['channel'] || '?', language: (r['language'] || '?').toLowerCase(), region: r['region'] || '?',
      topic: (r['topic'] || '?').replace(/ /g, '_'), // some rows spell it "order status", some "order_status"
      customer: r['customer_type'] || '?', release: r['agent_release'] || '?', messages: Number(r['messages']),
      reason: r['handover_reason'] ?? '', back: r['came_back_3d'] ?? '', rating: r['rating'] ? Number(r['rating']) : null,
      day: w.toISOString().slice(0, 10), hour: w.getUTCHours(), weekday: (w.getUTCDay() + 6) % 7,
      calls: mine, tools: [...new Set(mine.map(c => c.tool))].sort().join('+') || 'none',
    });
  }
  const lostCalls = [...calls.keys()].filter(k => !seen.has(k)).length;
  return { talks: talks.sort((a, b) => a.at - b.at), doubles, empty, lostCalls };
}

export const longest = (t: Talk, tool: string) => Math.max(0, ...t.calls.filter(c => c.tool === tool).map(c => c.chars));
