// Our own referee, from the rules page. It reads the record of a day, believes only where everybody was, and knows nothing of the steering.
import type { DayRecord, FloorEvent, TrackRow } from '../floor/types.ts';

export type Verdict = {
  /** What must never happen, each with its step. */
  broken: string[];
  orders: number; inTime: number; late: number; lateSteps: number;
  /** Not in time, and said before the promised time. */
  said: number; saidTooLate: number; never: string[];
  /** Said, and then packed in time after all. */
  saidForNothing: number;
  /** For each order that was not in time and could have been said five minutes before: how many steps before it was said. */
  notice: number[];
  /** Orders that were not in time and came too late for five minutes. */
  tooShort: number;
  /** Steps that robots that work stand still on an aisle cell. */
  standing: number;
  /** The longest time that somebody with a shelf on its back stood still somewhere else than at a table or a charger, and who and when. */
  longest: { robot: string; from: number; steps: number } | null;
  shelvesOut: number; calls: number; inVain: number; empty: number; loaded: number;
};
/** Five minutes. "I can do nothing with five minutes." */
export const FIVE = 150;

export function judge(r: DayRecord): Verdict {
  const { map, day } = r, w = map.width, of = <K extends FloorEvent['kind']>(kind: K) => r.events.filter((e): e is FloorEvent & { kind: K } => e.kind === kind), letter = (x: number, y: number): string => map.rows[y]?.[x] ?? '#', broken: string[] = [];
  // shelves that stand, step by step
  const shelves = new Map<string, string>(); { let n = 0; map.rows.forEach((row, y) => [...row].forEach((l, x) => { if (l === 'S') shelves.set(`${x},${y}`, `S${++n}`); })); }
  const byStep = new Map<number, FloorEvent[]>(); for (const e of r.events) (byStep.get(e.t) ?? byStep.set(e.t, []).get(e.t)!).push(e);
  const rows = Object.entries(r.tracks).map(([id, track]) => ({ id, track, i: 0, now: track[0]!, gone: false })); let standing = 0, empty = 0, loaded = 0, longest: Verdict['longest'] = null; const still = new Map<string, number>();
  for (let t = 1; t <= r.end; t++) {
    for (const e of byStep.get(t) ?? []) if (e.kind === 'taken-away') { rows.find(x => x.id === e.robot)!.gone = true; if (e.shelf) shelves.set(`${e.x},${e.y}`, e.shelf); }
    const was = new Map(rows.map(x => [x.id, x.now])); for (const x of rows) while (x.track[x.i + 1] && x.track[x.i + 1]![0] <= t) { x.i++; x.now = x.track[x.i]!; }
    const here = rows.filter(x => !x.gone), at = new Map<string, string>(), moved = (id: string): boolean => { const a = was.get(id)!, b = rows.find(x => x.id === id)!.now; return a[1] !== b[1] || a[2] !== b[2]; };
    for (const { id, now } of here) {
      const [, x, y, , battery, doing, shelf] = now, key = `${x},${y}`, a = was.get(id)!, other = at.get(key); if (other) broken.push(`step ${t}: ${other} and ${id} in one cell, ${key}`); at.set(key, id);
      if (Math.abs(a[1] - x) + Math.abs(a[2] - y) > 1) broken.push(`step ${t}: ${id} has jumped`); if (letter(x, y) === '#') broken.push(`step ${t}: ${id} is in a wall`);
      if (moved(id)) { shelf ? loaded++ : empty++; if (shelf && shelves.has(key)) broken.push(`step ${t}: ${id} carries ${shelf} into ${shelves.get(key)}`); }
      if (battery <= 0) { if (a[4] > 0) broken.push(`step ${t}: ${id} has run flat`); }
      if (doing === 'stands' || doing === 'blocked') { if (letter(x, y) === '.') standing++; }
      const quiet = shelf !== null && (doing === 'stands' || doing === 'blocked') && !'PC'.includes(letter(x, y)); if (!quiet) still.delete(id); else { const from = still.get(id) ?? t; still.set(id, from); if (!longest || t - from + 1 > longest.steps) longest = { robot: id, from, steps: t - from + 1 }; }
    }
    for (const a of here) for (const b of here) if (a.id < b.id && moved(a.id) && moved(b.id)) { const p = was.get(a.id)!, q = was.get(b.id)!; if (p[1] === b.now[1] && p[2] === b.now[2] && q[1] === a.now[1] && q[2] === a.now[2]) broken.push(`step ${t}: ${a.id} and ${b.id} change places`); }
    for (const e of byStep.get(t) ?? []) { if (e.kind === 'lifted') shelves.delete(`${e.x},${e.y}`); if (e.kind === 'put') shelves.set(`${e.x},${e.y}`, e.shelf); }
  }
  const packed = new Map(of('packed').map(e => [e.order, e.t])), saidAt = new Map<string, number>(); for (const e of of('said')) if (e.command.kind === 'cannot' && !saidAt.has(e.command.order)) saidAt.set(e.command.order, e.t);
  const v: Verdict = { broken: [...new Set(broken)], orders: day.orders.length, inTime: 0, late: 0, lateSteps: 0, said: 0, saidTooLate: 0, never: [], saidForNothing: 0, notice: [], tooShort: 0, standing, longest, shelvesOut: 0, calls: of('said').filter(e => e.command.kind === 'call').length, inVain: of('visit-in-vain').length, empty, loaded };
  for (const o of day.orders) {
    const p = packed.get(o.id), s = saidAt.get(o.id); if (p !== undefined && p <= o.due) { v.inTime++; if (s !== undefined) v.saidForNothing++; continue; }
    // the day can be over before the promised time. Then nobody could wait for it, and it counts as not packed
    if (p !== undefined) { v.late++; v.lateSteps += p - o.due; }
    if (s === undefined) v.never.push(o.id); else if (s < o.due) v.said++; else v.saidTooLate++;
    if (o.due - o.at < FIVE) v.tooShort++; else v.notice.push(s === undefined ? 0 : Math.max(0, o.due - s));
  }
  const carried = rows.filter(x => !x.gone && x.now[6] !== null).length; v.shelvesOut = carried + [...shelves.keys()].filter(k => { const [x, y] = k.split(',').map(Number); return !'Ss'.includes(letter(x!, y!)); }).length;
  return v;
}
export type { TrackRow };
