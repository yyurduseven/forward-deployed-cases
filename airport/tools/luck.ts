// A plane landed with less than ten minutes of fuel. Was that the tower, or could nobody have known?
// We take the day as it really went and look for a moment at which this plane could still have landed after the last trouble had shown up.
//   node tools/luck.ts [from] [to]
import { bestCase, STRIP, windAllows } from '../world/airport.ts';
import type { Runway, Strip } from '../world/airport.ts';
import type { Day, Log } from '../world/types.ts';
import { many, range } from './days.ts';
import { withPerson } from '../src/person.ts';
import { makeDay } from './make-days.ts';

export interface Luck { flight: string; /** Seconds between the first possible landing after the trouble and the ten-minute limit. Below zero: there was none. */ spare: number; trouble: string; /** Its radio was dead: nobody can tell it anything. */ silent: boolean }
export function luck(day: Day, log: Log, flight: string): Luck {
  const f = day.flights.find(x => x.id === flight)!, limit = f.at + ((f.fuel ?? 0) - 10) * 60 / (f.burn ?? 1), first = f.at + bestCase(f.size, f.hold ?? null);
  const shut: { strip: Strip; from: number; to: number; why: string }[] = [];
  for (const e of log.events) {
    if (e.kind === 'closed') shut.push({ strip: e.strip, from: e.t, to: Infinity, why: `the ${e.strip} runway closed` });
    if (e.kind === 'opened') for (const s of shut) if (s.strip === e.strip) s.to = Math.min(s.to, e.t);
    if (e.kind === 'stopped') { const to = log.events.find(q => q.kind === 'vacated' && q.flight === e.flight && q.t > e.t)?.t ?? Infinity; for (const strip of ['long', 'short'] as const) if (e.onCrossing || strip === STRIP[e.runway]) shut.push({ strip, from: e.t, to, why: e.onCrossing ? 'a plane stood on the crossing' : 'a plane stood on the runway' }); }
  }
  const engine = f.emergency?.what === 'engine' ? f.at + f.emergency.after : Infinity, wind = (t: number) => day.wind.filter(w => w.at <= t).at(-1)!;
  const open = (t: number): boolean => (['09', '27', '15', '33'] as Runway[]).some(r => windAllows(f.size, r, wind(t)) && !(STRIP[r] === 'short' && (f.size === 'heavy' || t >= engine)) && !shut.some(s => s.strip === STRIP[r] && t >= s.from && t <= s.to));
  // From the first possible landing on: the last second at which no runway was open for it, before the limit.
  let blocked = -1; for (let t = Math.ceil(first); t <= limit; t++) if (!open(t)) blocked = t;
  const from = blocked < 0 ? first : blocked + 1, why = [...new Set(shut.filter(s => s.from <= limit && s.to >= first).map(s => s.why))];
  return { flight, spare: Math.round(limit - from), trouble: why.join(', ') || 'none', silent: f.silentAfter !== undefined && f.at + f.silentAfter < limit };
}

if (import.meta.main) {
  const [from = 1, to = 200] = process.argv.slice(2).map(Number), logs = new Map<number, Log>();
  const all = many(range(from, to), () => withPerson(), makeDay, (n, log) => logs.set(n, log));
  for (const r of all) for (const b of r.v.broken) if (b.rule === 'A7') { const l = luck(makeDay(r.n), logs.get(r.n)!, b.flights[0]!); console.log(`day ${r.n}  ${l.flight.padEnd(13)} ${l.silent ? 'no radio' : l.spare < 45 ? 'nobody could have known' : `${l.spare} seconds were left`}  (${l.trouble})`); }
}
