import type { Hold, Runway, Size, Strip } from '../world/airport.ts';
import type { Command, Day, Flight, Log, LogEvent, Report, Tower } from '../world/types.ts';
import { World, run } from '../world/world.ts';
import { withPerson } from '../src/person.ts';
import type { Manner } from '../src/person.ts';
import { judge } from '../src/judge.ts';
import type { Plane } from '../src/sight.ts';
import type { Line } from '../src/tower.ts';

/** A day without trouble, on which the planes are the ones that you name. */
export const day = (flights: Flight[], more: Partial<Day> = {}): Day => ({
  id: 'test', title: 'Test', startsAt: '09:00', seed: 7, wind: [{ at: 0, from: 300, knots: 6 }], closures: [],
  radio: { lost: 0, wrongRunway: 0, wrongPlane: 0 }, line: { late: 0, twice: 0 }, flights, ...more,
});
export const arrival = (id: string, at: number, size: Size = 'medium', hold: Hold = 'ALDER', more: Partial<Flight> = {}): Flight => ({ id, size, kind: 'arrival', at, hold, fuel: 80, ...more });
export const departure = (id: string, at: number, size: Size = 'medium', more: Partial<Flight> = {}): Flight => ({ id, size, kind: 'departure', at, ...more });

/** Copies, not the things themselves: the desk goes on and changes its planes. */
export interface Second { now: number; planes: Map<string, Plane>; lines: Line[]; said: Command[] }
/** Runs a day with our tower and keeps every second of the screen. */
export function fly(d: Day, manner: Manner = {}) {
  const seconds: Second[] = [], log = run(d, withPerson({ ...manner, watch: (now, desk, lines, said) => { seconds.push({ now, planes: new Map([...desk.sight.planes].map(([id, p]) => [id, { ...p }])), lines: lines.map(l => ({ ...l })), said }); manner.watch?.(now, desk, lines, said); } }));
  return { log, v: judge(log), seconds };
}
export const said = (log: Log, flight?: string): { t: number; command: Command }[] => log.events.flatMap(e => (e.kind === 'said' && (!flight || e.command.flight === flight) ? [{ t: e.t, command: e.command }] : []));
export const events = <K extends LogEvent['kind']>(log: Log, kind: K, flight?: string): (LogEvent & { kind: K })[] => log.events.filter((e): e is LogEvent & { kind: K } => e.kind === kind && (!flight || ('flight' in e && e.flight === flight)));

/** A record that never happened, for the referee. */
export function record(flights: Flight[], list: [t: number, kind: string, more: Record<string, unknown>][], tracks: Log['tracks'] = {}): Log {
  return { day: day(flights), events: list.map(([t, kind, more]) => ({ t, kind, x: 0, y: 0, ...more }) as unknown as LogEvent).sort((a, b) => a.t - b.t), tracks, end: 3000, unfinished: [] };
}
let next = 1;
export const report = (more: Record<string, unknown> & { kind: Report['kind']; at: number }): Report => ({ id: next++, ...more }) as unknown as Report;
export const strips: readonly Strip[] = ['long', 'short'];
export const ends: readonly Runway[] = ['09', '27', '15', '33'];
export const sizes: readonly Size[] = ['light', 'medium', 'heavy'];
export { World };
export type { Tower };
