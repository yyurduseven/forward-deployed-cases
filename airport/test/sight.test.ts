// What the tower makes of its reports: late, twice, in the wrong order, from the wrong plane, or not at all.
import assert from 'node:assert/strict';
import test from 'node:test';
import { FINAL, HOLDS, HOLD_RADIUS, along } from '../world/airport.ts';
import type { Command } from '../world/types.ts';
import { Sight } from '../src/sight.ts';
import { report } from './helper.ts';

function one(more: Record<string, unknown> = {}) {
  const s = new Sight(); s.hear(report({ kind: 'arrival', at: 0, flight: 'P 1', size: 'medium', hold: 'ALDER', fuel: 60, ...more }), 0);
  const p = s.planes.get('P 1')!, tell = (command: Command, at: number) => { p.out = { command, at }; }, hear = (r: Record<string, unknown> & { kind: never | string; at: number }, now = r.at) => s.hear(report({ flight: 'P 1', ...r } as never), now);
  return { s, p, tell, hear };
}
const circle = (angle: number) => ({ x: HOLDS.ALDER.x + HOLD_RADIUS * Math.cos(angle), y: HOLDS.ALDER.y + HOLD_RADIUS * Math.sin(angle) });

test('the same report twice counts once', () => {
  const { s, p } = one(), r = report({ kind: 'fuel', flight: 'P 1', at: 300, minutes: 55 }); s.hear(r, 300); s.hear(r, 310); assert.equal(p.fuel.length, 2);
});
test('an old wind that comes late does not replace a newer one', () => {
  const { s } = one(); s.hear(report({ kind: 'wind', at: 100, from: 90, knots: 9 }), 101); s.hear(report({ kind: 'wind', at: 80, from: 270, knots: 5 }), 110); assert.equal(s.wind.from, 90);
});
test('"closed" that is heard after "open" does not close the runway', () => {
  const { s } = one(); s.hear(report({ kind: 'runway', at: 500, strip: 'long', open: true, reason: 'x', seconds: 0 }), 501); s.hear(report({ kind: 'runway', at: 480, strip: 'long', open: false, reason: 'x', seconds: 300 }), 509); assert.equal(s.shut.long, null);
});
test('"landed" that is heard after "vacated" does not bring the plane back', () => {
  const { s, p, hear } = one(); hear({ kind: 'vacated', at: 700, runway: '27' }); hear({ kind: 'landed', at: 645, runway: '27' }, 702); hear({ kind: 'stopped', at: 660, runway: '27', onCrossing: true }, 703);
  assert.equal(p.phase, 'gone'); assert.equal(p.moment, 645, 'but the moment is written down'); assert.equal(s.stuck.size, 0);
});
test('the right read-back is followed after six seconds', () => {
  const { s, p, tell, hear } = one(); tell({ kind: 'approach', flight: 'P 1', runway: '27' }, 20); hear({ kind: 'readback', at: 25, command: 'approach', runway: '27' });
  s.tick(30); assert.equal(p.phase, 'hold'); s.tick(31); assert.equal(p.phase, 'way'); assert.equal(p.runway, '27');
});
test('the wrong runway, or a plane with nearly the same name, is noticed and not believed', () => {
  const a = one(); a.tell({ kind: 'approach', flight: 'P 1', runway: '27' }, 20); a.hear({ kind: 'readback', at: 25, command: 'approach', runway: '09' }); assert.equal(a.p.wrong?.command.kind, 'approach'); assert.equal(a.p.acting, null);
  const b = one(); b.s.hear(report({ kind: 'departure', at: 1, flight: 'P 2', size: 'medium' }), 1); b.s.told = [{ command: { kind: 'take-off', flight: 'P 2', runway: '27' }, at: 20 }];
  b.hear({ kind: 'readback', at: 25, command: 'take-off', runway: '27' }); assert.equal(b.p.wrong?.command.kind, 'take-off'); assert.equal(b.p.byHand, false);
});
test('nobody with such a name was told anything like it: a person has said it, and the person counts', () => {
  const { s, p, hear } = one(); s.hear(report({ kind: 'arrival', at: 1, flight: 'Q 2', size: 'medium', hold: 'ALDER', fuel: 60 }), 1); s.told = [{ command: { kind: 'approach', flight: 'Q 2', runway: '27' }, at: 20 }];
  hear({ kind: 'readback', at: 25, command: 'approach', runway: '15' }); assert.equal(p.wrong, null); assert.equal(p.byHand, true); s.tick(31); assert.equal(p.phase, 'way'); assert.equal(p.runway, '15');
});
test('fuel is counted from the reports, faster if it goes faster', () => {
  const { s, p, hear } = one(); assert.equal(s.fuelNow(p, 600), 50); hear({ kind: 'fuel', at: 300, minutes: 50 }); assert.equal(s.fuelNow(p, 600), 40); assert.equal(s.fuelUntil(p, 10), 1500);
  hear({ kind: 'fuel', at: 600, minutes: 45 }); assert.equal(Math.round(s.fuelNow(p, 1000) * 10) / 10, 35);
});
test('twenty minutes left is low fuel, also if the pilot does not say a word about it', () => {
  const { s, p } = one({ fuel: 24 }); s.tick(239); assert.equal(p.lowSince, null); s.tick(240); assert.equal(p.lowSince, 240);
});
test('a fuel report that does not come means a dead radio, but not before it can no longer be late', () => {
  const { s, p } = one(); s.tick(331); assert.equal(p.silent, null); s.tick(332); assert.ok(p.silent);
  const b = one(); b.hear({ kind: 'fuel', at: 300, minutes: 55 }, 330); b.s.tick(332); b.s.tick(600); assert.equal(b.p.silent, null); b.s.tick(632); assert.ok(b.p.silent);
});
test('a silent plane that leaves its circle is on its way', () => {
  const { s, p, hear } = one(); for (let i = 0; i < 4; i++) hear({ kind: 'position', at: 100 + 5 * i, ...circle(0.225 * i), speed: 90 });
  assert.equal(p.circled, true); assert.equal(s.hasLeft(p), false); hear({ kind: 'position', at: 125, x: HOLDS.ALDER.x + 2300, y: HOLDS.ALDER.y, speed: 90 }); assert.equal(s.hasLeft(p), true);
});
test('it read back "approach 15" and flies somewhere else: we believe the dot', () => {
  const { s, p, tell, hear } = one(); hear({ kind: 'position', at: 5, ...circle(0), speed: 90 }); tell({ kind: 'approach', flight: 'P 1', runway: '15' }, 10); hear({ kind: 'readback', at: 14, command: 'approach', runway: '15' }); s.tick(20);
  const from = circle(0), goal = along('09', -FINAL), d = Math.hypot(goal.x - from.x, goal.y - from.y);
  for (let i = 1; i <= 4; i++) { hear({ kind: 'position', at: 20 + 5 * i, x: from.x + ((goal.x - from.x) * 450 * i) / d, y: from.y + ((goal.y - from.y) * 450 * i) / d, speed: 90 }); s.tick(20 + 5 * i); }
  assert.ok(p.silent); assert.equal(p.runway, '09');
});
test('it is on the final by its speed and has not said so for half a minute: its radio is dead', () => {
  const { s, p, tell, hear } = one(); tell({ kind: 'approach', flight: 'P 1', runway: '15' }, 10); hear({ kind: 'readback', at: 14, command: 'approach', runway: '15' }); s.tick(20);
  const dot = (t: number) => hear({ kind: 'position', at: t, ...along('15', -FINAL + 65 * (t - 200)), speed: 65 }); dot(200); s.tick(232); assert.equal(p.silent, null); dot(230); s.tick(233); assert.ok(p.silent); assert.equal(p.phase, 'final');
});
test('the prediction uses its own speed, not the table', () => {
  const { s, p, hear } = one(); p.phase = 'final'; p.runway = '27'; hear({ kind: 'position', at: 400, ...along('27', -6500), speed: 63 }); const w = s.arrivesAt(p, '27', 400);
  assert.ok(w.lo <= 400 + 6500 / 63 && 400 + 6500 / 63 <= w.hi && w.hi - w.lo <= 4);
  const far = one(); far.p.phase = 'way'; far.p.runway = '27'; far.p.leftAt = 300; far.hear({ kind: 'position', at: 400, ...along('27', -FINAL - 9000), speed: 87.3 });
  const slower = 0.97, at = 400 + 9000 / (90 * slower) + FINAL / (65 * slower), v = far.s.arrivesAt(far.p, '27', 400); assert.ok(v.lo <= at && at <= v.hi && v.hi - v.lo <= 4, `${JSON.stringify(v)} for ${at}`);
});
test('a plane that we had given up speaks again: it is alive, wherever we believed it to be', () => {
  for (const kind of ['fuel', 'emergency', 'unable'] as const) {
    const { s, p, hear } = one(); p.phase = 'way'; p.runway = '15'; p.leftAt = 20; hear({ kind: 'position', at: 100, ...circle(1), speed: 90 }); s.fallSilent(p, 110); assert.ok(p.silent);
    hear({ kind, at: 300, minutes: 55, what: 'fuel', command: 'approach', runway: '15', reason: 'x' }); assert.equal(p.silent, null, kind); assert.equal(p.phase, 'hold', 'its dot circles, so it is in its hold');
  }
  const old = one(); old.s.fallSilent(old.p, 332); old.hear({ kind: 'fuel', at: 330, minutes: 55 }, 350); assert.ok(old.p.silent, 'a late report from before proves nothing');
  old.hear({ kind: 'position', at: 400, ...circle(1), speed: 90 }); assert.ok(old.p.silent, 'and a dot is no radio');
});
test('engine trouble right after "approach 15": he drops it and stays where he is', () => {
  const { s, p, tell, hear } = one(); tell({ kind: 'approach', flight: 'P 1', runway: '15' }, 20); hear({ kind: 'readback', at: 25, command: 'approach', runway: '15' }); hear({ kind: 'emergency', at: 28, what: 'engine' }); s.tick(32); assert.equal(p.phase, 'hold');
});
test('a dot from before the go-around that comes late does not put the plane on its next final', () => {
  const { s, p, hear } = one(); p.phase = 'way'; p.runway = '15'; p.leftAt = 200; hear({ kind: 'position', at: 180, ...along('15', -9000), speed: 65 }, 205); s.tick(240); assert.equal(p.silent, null); assert.equal(p.phase, 'way');
});
