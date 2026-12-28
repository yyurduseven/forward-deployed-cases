// The simplest safe tower: one movement at a time in the whole airport, in the order in which planes ask, with wide gaps.
// Only a declared emergency goes to the front. It never tries to be clever. It is the thing to beat.
import { FINAL, HOLD_RADIUS, HOLDS, NOT_HEARD, OTHER_END, RUNWAYS, SPEED, STRIP, along, distance, gap, windAllows, windOn } from './airport.ts';
import type { Hold, Runway, Size, Use, Wind } from './airport.ts';
import type { Command, Report, Tower } from './types.ts';

const SPARE = 70; // seconds added to every gap that the rules ask for

type Seen = {
  flight: string; size: Size; arrival: boolean; hold: Hold | null; asked: number; urgent: boolean; engine: boolean;
  spot: { x: number; y: number; speed: number; at: number } | null;
  runway: Runway | null; going: boolean; cleared: boolean; moved: boolean; atLine: boolean; notBefore: number; silent: boolean; misses: number;
  circling: boolean; strays: number; due: number;  // seen in its circle; then seen outside it; when it should be down
  out: { command: Command; at: number } | null; // said, not yet read back
};

export default (): Tower => {
  const planes = new Map<string, Seen>(), heard = new Set<number>(), closed = { long: false, short: false };
  const turns: { plane: Seen; expected: number }[] = [];       // who is on the way to a runway, in order
  const past: { at: number; use: Use }[] = [];                 // moments that have been
  const undo = new Set<string>();                              // wrong read-backs to take back
  let wind: Wind & { at: number } = { from: 0, knots: 0, at: -1 }, main: Runway = '27';
  const newest = { long: -1, short: -1 };

  const use = (p: Seen, runway: Runway): Use => ({ kind: p.arrival ? 'landing' : 'take-off', size: p.size, runway });
  const need = (a: Use, b: Use): number => gap(a, b) + SPARE;
  const drop = (p: Seen): void => { const i = turns.findIndex(x => x.plane === p); if (i >= 0) turns.splice(i, 1); p.going = false; p.cleared = false; p.moved = false; };

  /** The long runway against the wind. When it is closed, or the wind keeps this plane off it, the short one. */
  const runwayFor = (p: Seen): Runway | null => {
    if (windAllows(p.size, main, wind) && !closed.long) return main;
    const short = RUNWAYS.filter(r => STRIP[r] === 'short' && windAllows(p.size, r, wind)).sort((a, b) => windOn(a, wind).tail - windOn(b, wind).tail)[0];
    return p.size === 'heavy' || p.engine || closed.short ? null : short ?? null;
  };

  /** When this arrival will be over the threshold. */
  const eta = (p: Seen, runway: Runway, now: number): number => {
    if (!p.spot) return now + 600;
    const left = p.spot, onFinal = left.speed < SPEED[p.size].final * 1.04, start = along(runway, -FINAL);
    if (onFinal) return left.at + distance(left, along(runway, 0)) / left.speed;
    const pace = left.speed / SPEED[p.size].way, inHold = p.hold !== null && distance(left, HOLDS[p.hold]) < HOLD_RADIUS + 300;
    return (inHold ? now + 6 : left.at) + distance(left, start) / left.speed + FINAL / (SPEED[p.size].final * pace);
  };

  const hear = (r: Report): void => {
    if (heard.has(r.id)) return; // the same report again
    heard.add(r.id);
    if (r.kind === 'wind') {
      if (r.at < wind.at) return;
      wind = { from: r.from, knots: r.knots, at: r.at };
      if (windOn(main, wind).tail > 4) main = OTHER_END[main];
      return;
    }
    if (r.kind === 'runway') { if (r.at >= newest[r.strip]) { newest[r.strip] = r.at; closed[r.strip] = !r.open; } return; }
    if (r.kind === 'arrival' || r.kind === 'departure') {
      planes.set(r.flight, {
        flight: r.flight, size: r.size, arrival: r.kind === 'arrival', hold: r.kind === 'arrival' ? r.hold : null, asked: r.at, urgent: false, engine: false, spot: null,
        runway: null, going: false, cleared: false, moved: false, atLine: false, notBefore: 0, silent: false, misses: 0, circling: false, strays: 0, due: 0, out: null,
      });
      return;
    }
    const p = planes.get(r.flight);
    if (!p) return;
    switch (r.kind) {
      case 'position': {
        if (p.spot && r.at <= p.spot.at) break;
        p.spot = r;
        const off = p.hold && !p.going ? Math.abs(distance(r, HOLDS[p.hold]) - HOLD_RADIUS) : 0;
        if (p.hold && !p.going && off < 60) { p.circling = true; p.strays = 0; } else if (p.circling && off > 200) p.strays++;
        break;
      }
      case 'emergency': p.urgent = true; if (r.what === 'engine') p.engine = true; break;
      case 'readback': {
        const said = p.out?.command;
        if (!said || said.kind !== r.command || ('runway' in said && said.runway !== r.runway)) { undo.add(p.flight); p.out = null; break; }
        p.out = null; p.misses = 0; p.silent = false;
        if (said.kind === 'approach') p.circling = false;
        if (said.kind === 'land') p.cleared = true;
        if (said.kind === 'line') { p.runway = said.runway; p.atLine = false; }
        if (said.kind === 'go-around') drop(p);
        break;
      }
      case 'unable': p.out = null; p.misses = 0; if (r.command === 'take-off') drop(p); break;
      case 'not-ready': p.out = null; p.misses = 0; p.notBefore = r.at + r.seconds; drop(p); break;
      case 'at-line': if (p.runway === r.runway) p.atLine = true; break;
      case 'new-slot': p.notBefore = r.from; break;
      case 'went-around': p.circling = false; past.push({ at: r.at + 60, use: use(p, r.runway) }); drop(p); break;
      case 'landed': case 'rolling': p.moved = true; past.push({ at: r.at, use: use(p, r.runway) }); break;
      case 'lost': drop(p); planes.delete(p.flight); break;
      case 'vacated': if (p.arrival) { drop(p); planes.delete(p.flight); } break;
      case 'airborne': drop(p); planes.delete(p.flight); break;
    }
  };

  const tick = (now: number): Command[] => {
    const out: Command[] = [];
    const say = (p: Seen, command: Command): void => { if (!p.out) { p.out = { command, at: now }; out.push(command); } };
    for (const id of undo) { const p = planes.get(id); if (p) { p.out = null; say(p, { kind: 'cancel', flight: id }); } }
    undo.clear();
    for (const p of planes.values()) {
      if (p.out && now - p.out.at >= NOT_HEARD) {
        if (p.out.command.kind === 'approach' || p.out.command.kind === 'take-off') drop(p);
        p.out = null; if (++p.misses >= 2) p.silent = true;
      }
      // a plane that leaves its hold without being told has a dead radio: it comes to the long runway, against the wind
      if (p.arrival && !p.going && p.strays >= 2) {
        p.silent = true; p.circling = false; p.strays = 0; p.due = Infinity; p.runway = windOn('09', wind).tail < windOn('27', wind).tail ? '09' : '27'; p.going = true; p.cleared = true; turns.push({ plane: p, expected: 0 });
      }
    }
    for (const t of [...turns]) if (t.plane.arrival && t.plane.runway && !t.plane.moved) {
      const p = t.plane; t.expected = eta(p, t.plane.runway, now);
      if (p.silent) { p.due = Math.min(p.due, t.expected); if (now > p.due + 60) drop(p); } // it went around and will try again
    }

    // the planes that are on the way: clear them to land, or send them back while there is time
    for (const { plane: p, expected } of [...turns]) {
      if (!p.arrival || !p.runway || p.silent || p.moved) continue;
      const mine = use(p, p.runway), before = turns.filter(o => o.plane !== p && o.expected <= expected), left = expected - now;
      const bad = closed[STRIP[p.runway]] || !windAllows(p.size, p.runway, wind)
        || turns.some(o => o.plane.silent && o.plane.runway && Math.abs(o.expected - expected) < need(use(o.plane, o.plane.runway), mine))
        || (left < 400 && (past.some(m => expected - m.at < gap(m.use, mine) + 5) || before.some(o => o.plane.runway && expected - o.expected < gap(use(o.plane, o.plane.runway), mine) + 5)))
        || (left < 80 && before.length > 0);
      if (bad) say(p, { kind: 'go-around', flight: p.flight });
      else if (!p.cleared && before.length === 0 && left * SPEED[p.size].final < FINAL * 0.9) say(p, { kind: 'land', flight: p.flight, runway: p.runway });
    }
    // departures wait at the line of the runway in use
    for (const p of planes.values()) {
      const r = p.arrival || p.going ? null : runwayFor(p);
      if (r && p.runway !== r) say(p, { kind: 'line', flight: p.flight, runway: r });
    }
    // a take-off, when everything before it is over
    const first = turns[0];
    if (first && !first.plane.arrival && first.plane.runway) {
      const p = first.plane, r = runwayFor(p), mine = use(p, first.plane.runway);
      const tight = turns.some(o => o !== first && o.plane.runway && o.expected - (now + 50) < gap(mine, use(o.plane, o.plane.runway)) + 10); // an arrival would come too close behind it
      const waits = past.some(m => now + 28 - m.at < gap(m.use, mine) + 20);
      if (!p.cleared && !p.out) {
        if (r !== p.runway || now < p.notBefore || tight) drop(p);
        else if (waits) first.expected = Math.max(first.expected, now + 30);
        else if (r) { say(p, { kind: 'take-off', flight: p.flight, runway: r }); p.cleared = true; first.expected = now + 40; }
      } else if (closed[STRIP[first.plane.runway]]) { p.out = null; say(p, { kind: 'cancel', flight: p.flight }); drop(p); }
    }
    // the next in line: emergencies, then who asked first. While a plane is silent, nobody new.
    if ([...planes.values()].some(p => p.silent)) return out;
    const next = [...planes.values()].filter(p => !p.going && !p.out && (p.arrival ? p.spot !== null : p.atLine && now >= p.notBefore))
      .sort((a, b) => Number(b.urgent) - Number(a.urgent) || a.asked - b.asked)[0];
    const runway = next ? next.arrival ? runwayFor(next) : next.runway : null;
    if (!next || !runway || turns.length > 6) return out;
    const mine = use(next, runway);
    const free = Math.max(0, ...past.slice(-8).map(m => m.at + need(m.use, mine)), ...turns.map(t => t.plane.runway ? t.expected + need(use(t.plane, t.plane.runway), mine) : 0));
    if (next.arrival) {
      if (eta(next, runway, now) + 6 < free) return out;
      next.runway = runway; next.cleared = false; next.going = true;
      turns.push({ plane: next, expected: eta(next, runway, now) + 6 }); say(next, { kind: 'approach', flight: next.flight, runway });
    } else if (runwayFor(next) === runway) { next.going = true; next.cleared = false; turns.push({ plane: next, expected: Math.max(free, now + 40) }); }
    return out;
  };
  return { hear, tick };
};
