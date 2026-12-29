// The tower in the world: small days on which one thing happens.
import assert from 'node:assert/strict';
import test from 'node:test';
import { HOLDS, SPEED, along, distance } from '../world/airport.ts';
import { withPerson } from '../src/person.ts';
import { judge } from '../src/judge.ts';
import { Desk } from '../src/tower.ts';
import type { Line } from '../src/tower.ts';
import { makeDay } from '../tools/make-days.ts';
import { run } from '../world/world.ts';
import { arrival, day, departure, events, fly, report, said } from './helper.ts';
import type { Second } from './helper.ts';

const word = (s: Second[], flight: string, w: string) => s.flatMap(x => x.lines.filter(l => l.flight === flight && l.word === w).map(l => ({ now: x.now, ...l })));

test('on a quiet day everybody comes down and leaves, and nobody waits long', () => {
  const { v, log } = fly(day([arrival('Pebble 100', 10), arrival('Button 200', 60, 'heavy', 'BIRCH'), departure('Teapot 300', 90), arrival('Mitten 400', 200, 'light', 'CEDAR'), departure('Doorbell 500', 220, 'heavy')]));
  assert.deepEqual(v.broken, []); assert.deepEqual(log.unfinished, []); assert.ok(v.longest.minutes < 10, `${v.longest.minutes}`);
});
test('without a yes nobody lands and nobody takes off, and still nothing breaks', () => {
  const { v, log } = fly(day([arrival('Pebble 100', 10), departure('Teapot 300', 90), arrival('Mitten 400', 200, 'light', 'CEDAR')], {}), { yes: Infinity });
  assert.equal(events(log, 'threshold').length + events(log, 'rolls').length, 0); assert.deepEqual(v.broken.filter(b => b.rule !== 'A7'), []);
  assert.ok(said(log).every(s => !['land', 'take-off'].includes(s.command.kind)));
});
test('landing, take-off and a go-around on the final ask for a yes; stopping a plane that stands does not', () => {
  const d = day([arrival('Pebble 100', 10), arrival('Mitten 400', 100, 'light', 'CEDAR'), departure('Teapot 412', 20), departure('Teapot 421', 40, 'light')], { radio: { lost: 0, wrongRunway: 0, wrongPlane: 1 }, closures: [{ strip: 'long', at: 330, seconds: 240, reason: 'geese' }] }), { seconds } = fly(d);
  const lines = seconds.flatMap(s => s.lines); assert.ok(lines.some(l => l.word === 'cancel'), 'the names are close, so somebody is stopped');
  for (const l of lines) { if (l.word === 'land' || l.word === 'take-off') assert.equal(l.needsYes, true); if (l.word === 'cancel') assert.equal(l.needsYes, false); }
});
test('the wrong plane reads back "take-off": it is stopped before it rolls, however slow the person is', () => {
  for (const yes of [0, 5, 20, 40]) {
    const d = day([departure('Teapot 412', 10), departure('Teapot 421', 12, 'light'), departure('Teapot 414', 14, 'heavy')], { radio: { lost: 0, wrongRunway: 0, wrongPlane: 1 } }), { v, log } = fly(d, { yes });
    assert.ok(events(log, 'misheard').some(e => e.command.kind === 'take-off'), 'it did happen'); assert.ok(said(log).some(s => s.command.kind === 'cancel')); assert.deepEqual(v.broken, [], `yes after ${yes} seconds`);
  }
});
test('the last two kilometers belong to the person: only the red line "still coming" shows up there, and never by itself', () => {
  let around = 0, red = 0;
  for (let at = 300; at < 520; at += 8) {
    const { seconds, log } = fly(day([arrival('Pebble 100', 10), arrival('Mitten 400', 40, 'light', 'CEDAR'), arrival('Button 200', 80, 'heavy', 'BIRCH')], { closures: [{ strip: 'long', at, seconds: 400, reason: 'geese' }, { strip: 'short', at: at + 5, seconds: 300, reason: 'geese' }] }));
    for (const { now, lines } of seconds) for (const l of lines) if (l.word === 'go-around') {
      const spot = log.tracks[l.flight]!.findLast(r => r[0] <= now)!, on = events(log, 'on-final', l.flight).findLast(e => e.t <= now); around++; if (!on) continue;
      const p = log.day.flights.find(f => f.id === l.flight)!, out = distance({ x: spot[1], y: spot[2] }, along(on.runway, 0)) - SPEED[p.size].final * (now - spot[0]);
      assert.equal(l.needsYes, true); if (out < 1900) { red++; assert.equal(l.why, 'runway closed, still coming'); assert.equal(l.urgent, true); }
    }
  }
  assert.ok(around > 5 && red > 0, `${around} go-arounds on the screen, ${red} of them close in`);
});
test('a runway closes: who comes too early for the opening goes to the other one or back, and nobody lands on it', () => {
  const { v, log } = fly(day([arrival('Pebble 100', 10), arrival('Button 200', 30, 'heavy', 'BIRCH')], { closures: [{ strip: 'long', at: 200, seconds: 600, reason: 'geese' }] }));
  assert.deepEqual(v.broken, []); assert.deepEqual(log.unfinished, []); assert.ok(events(log, 'threshold', 'Button 200')[0]!.t > 800);
});
test('a plane stands on the crossing: both runways are shut for that long', () => {
  const { v, log } = fly(day([arrival('Pebble 100', 10, 'medium', 'BIRCH', { stops: { where: 'crossing', seconds: 300 } }), arrival('Mitten 400', 60, 'light', 'CEDAR'), departure('Teapot 300', 200), departure('Teapot 700', 210, 'heavy')]));
  const from = events(log, 'stopped')[0]!.t, to = events(log, 'vacated', 'Pebble 100')[0]!.t; assert.ok(to - from >= 300); assert.deepEqual(v.broken, []);
  assert.ok(![...events(log, 'threshold'), ...events(log, 'rolls')].some(e => e.t > from && e.t < to));
  // And nobody hears "land" for the other runway and then has to look out of the window to save himself.
  let onShort = 0;
  for (let at = 60; at < 300; at += 30) {
    const other = fly(day([arrival('Pebble 100', 10, 'heavy', 'BIRCH', { stops: { where: 'crossing', seconds: 300 } }), arrival('Mitten 400', at, 'light', 'CEDAR')])).log, a = events(other, 'stopped')[0]!.t, b = events(other, 'vacated', 'Pebble 100')[0]!.t;
    if (events(other, 'on-final', 'Mitten 400').some(e => e.t < b && ['15', '33'].includes(e.runway))) onShort++;
    assert.ok(!said(other, 'Mitten 400').some(s => s.command.kind === 'land' && s.t > a + 3 && s.t < b), `Mitten 400 called at ${at}`);
  }
  assert.ok(onShort > 0, 'somebody was on the final of the short runway');
});
test('two calls without an answer: its radio is dead, and we do not wait for the next fuel report to know it', () => {
  const { seconds } = fly(day([arrival('Pebble 100', 10, 'medium', 'ALDER', { silentAfter: 5 })])); const at = seconds.find(s => s.planes.get('Pebble 100')?.silent)?.now; assert.ok(at !== undefined && at < 60, `noticed at ${at}`);
});
test('engine trouble on the way to the short runway: it is turned to the long one', () => {
  let turned = 0;
  for (const after of [60, 120, 180, 240]) { const { v, log } = fly(day([arrival('Pebble 100', 10, 'heavy', 'ALDER'), arrival('Mitten 400', 12, 'medium', 'ALDER', { emergency: { what: 'engine', after } })])), down = events(log, 'threshold', 'Mitten 400')[0]!; assert.deepEqual(v.broken, [], `after ${after}`); if (['09', '27'].includes(down.runway)) turned++; }
  assert.ok(turned >= 3);
});
test('the wind turns while a plane is on its final: it does not fly on to the last two kilometers first', () => {
  const { v, log } = fly(day([arrival('Pebble 100', 10, 'light', 'BIRCH', { fuel: 30 })], { wind: [{ at: 0, from: 270, knots: 12 }, { at: 310, from: 90, knots: 12 }] }));
  const first = said(log, 'Pebble 100').find(s => s.command.kind === 'go-around' || (s.t > 310 && s.command.kind === 'approach')); assert.ok(first && first.t < 345, JSON.stringify(first)); assert.deepEqual(v.broken, []);
});
test('a radio dies in the hold, on the way and on the final: everybody else keeps away from it', () => {
  for (const silentAfter of [5, 60, 150, 250, 330]) {
    const { v, log } = fly(day([arrival('Pebble 100', 10, 'medium', 'ALDER', { silentAfter }), arrival('Mitten 400', 30, 'light', 'CEDAR'), arrival('Button 200', 90, 'heavy', 'BIRCH'), departure('Teapot 300', 200), departure('Doorbell 500', 400, 'heavy'), arrival('Biscuit 600', 420)]));
    assert.deepEqual(v.broken, [], `silent after ${silentAfter}`); assert.deepEqual(log.unfinished, []);
  }
});
test('a crew that has come onto the runway and cannot go for the wind blocks it until it has left', () => {
  // Light planes may not go any more, heavy ones may. The wind changes in the seconds in which the light one is lining up.
  const planes = [departure('Teapot 300', 10, 'light'), departure('Doorbell 500', 12, 'heavy'), departure('Pebble 700', 14, 'heavy')], calm = fly(day(planes, { wind: [{ at: 0, from: 270, knots: 5 }] })), enters = events(calm.log, 'enters', 'Teapot 300')[0]!.t; let seen = 0;
  for (const yes of [0, 1, 2, 4]) for (let at = enters - 4; at < enters + 30; at++) {
    const { v, log } = fly(day(planes, { wind: [{ at: 0, from: 270, knots: 5 }, { at, from: 200, knots: 30 }] }), { yes });
    if (log.day.flights.some(f => events(log, 'vacated', f.id).length > 0)) seen++; assert.deepEqual(v.broken, [], `wind at ${at}, yes after ${yes}`);
  }
  assert.ok(seen > 0, 'it did happen');
});
test('"unable, too much wind" from a crew on the runway: the next one hears "take-off" only when the runway is empty', () => {
  const desk = new Desk(); let now = 0; const hear = (r: Parameters<typeof report>[0]) => desk.hear(report({ ...r, at: now }), now), line = (id: string) => desk.think(now).find(l => l.flight === id && l.word === 'take-off');
  hear({ kind: 'wind', at: 0, from: 270, knots: 5 }); for (const strip of ['long', 'short']) hear({ kind: 'runway', at: 0, strip, open: true, reason: '', seconds: 0 }); hear({ kind: 'departure', at: 0, flight: 'Teapot 300', size: 'medium' }); hear({ kind: 'departure', at: 0, flight: 'Doorbell 500', size: 'heavy' });
  for (const id of ['Teapot 300', 'Doorbell 500']) { const p = desk.sight.planes.get(id)!; p.phase = 'line'; p.runway = '27'; }
  now = 200; const first = line('Teapot 300')!; assert.equal(first.ready, true); desk.say(first, now); now = 204; hear({ kind: 'readback', at: now, flight: 'Teapot 300', command: 'take-off', runway: '27' }); for (now = 205; now < 230; now++) desk.think(now);
  hear({ kind: 'unable', at: now, flight: 'Teapot 300', command: 'take-off', runway: '27', reason: 'wind' });
  assert.equal(line('Doorbell 500')!.ready, false); assert.match(line('Doorbell 500')!.why, /Teapot 300 is still leaving the runway/);
  now = 255; hear({ kind: 'vacated', at: now, flight: 'Teapot 300', runway: '27' }); assert.equal(line('Doorbell 500')!.ready, true);
});
test('nobody is forgotten: engine trouble in the seconds between the read-back and the turn', () => {
  for (let after = 8; after < 24; after++) for (const seed of [1, 7]) {
    const { v, log } = fly(day([arrival('Pebble 100', 10, 'medium', 'ALDER', { fuel: 60, emergency: { what: 'engine', after } })], { seed, closures: [{ strip: 'long', at: 5, seconds: 400, reason: 'snowplow' }], wind: [{ at: 0, from: 150, knots: 8 }], radio: { lost: 0, wrongRunway: 1, wrongPlane: 0 } }));
    assert.deepEqual(v.broken, [], `trouble after ${after}`); assert.ok(events(log, 'threshold', 'Pebble 100')[0]!.t < 900);
  }
});
test('the wrong plane reads back "land": taken back at once while it is far out, and it does not land without a yes', () => {
  let heard = 0;
  for (let seed = 1; seed < 40; seed++) {
    const d = day([arrival('Teapot 412', 10, 'medium', 'BIRCH'), arrival('Teapot 421', 60, 'medium', 'BIRCH')], { seed, wind: [{ at: 0, from: 270, knots: 8 }], radio: { lost: 0, wrongRunway: 0, wrongPlane: 0.5 } }), desk = new Desk(); let now = -1;
    const log = run(d, { hear: r => desk.hear(r, now + 1), tick: t => { now = t; return desk.think(t).flatMap(l => { const c = !l.ready || (l.flight === 'Teapot 421' && l.word === 'land') ? null : desk.say(l, t); return c ? [c] : []; }); } });
    if (events(log, 'misheard').some(e => e.by === 'Teapot 421' && e.command.kind === 'land')) { heard++; assert.equal(events(log, 'threshold', 'Teapot 421').length, 0, `seed ${seed}`); }
  }
  assert.ok(heard > 0, 'it did happen');
});
test('a plane without a radio will come to 09, and somebody still flies to 27: he goes elsewhere, long before they meet', () => {
  const desk = new Desk(); const hear = (at: number, r: Omit<Parameters<typeof report>[0], 'at'>) => desk.hear(report({ ...r, at } as Parameters<typeof report>[0]), at);
  hear(0, { kind: 'wind', from: 120, knots: 4 }); hear(0, { kind: 'arrival', flight: 'Pebble 246', size: 'medium', hold: 'ALDER', fuel: 80 }); hear(0, { kind: 'arrival', flight: 'Teapot 221', size: 'heavy', hold: 'BIRCH', fuel: 80 });
  const { x, y } = HOLDS.ALDER; hear(395, { kind: 'position', flight: 'Pebble 246', x: x + 2000, y, speed: 90 }); hear(395, { kind: 'position', flight: 'Teapot 221', x: 17500, y: 7000, speed: 100 });
  const p = desk.sight.planes.get('Teapot 221')!; p.phase = 'way'; p.runway = '27'; p.leftAt = 380; p.fuel.push({ at: 390, minutes: 73 }); desk.sight.fallSilent(desk.sight.planes.get('Pebble 246')!, 350);
  const l = desk.think(396).find(l => l.flight === 'Teapot 221'); assert.equal(l?.word, 'approach'); assert.equal(l?.runway, '09'); assert.match(l!.why, /no radio/);
});
test('a plane that broke down on the runway answers "unable": it stays where it is, and nobody is told that the way is free', () => {
  const desk = new Desk(); let now = 0; const hear = (r: Omit<Parameters<typeof report>[0], 'at'>) => desk.hear(report({ ...r, at: now } as Parameters<typeof report>[0]), now);
  hear({ kind: 'wind', from: 90, knots: 5 }); for (const strip of ['long', 'short']) hear({ kind: 'runway', strip, open: true, reason: '', seconds: 0 }); hear({ kind: 'arrival', flight: 'Pebble 423', size: 'medium', hold: 'ALDER', fuel: 60 });
  hear({ kind: 'departure', flight: 'Pebble 442', size: 'medium' }); const p = desk.sight.planes.get('Pebble 442')!; p.phase = 'line'; p.runway = '09';
  now = 100; hear({ kind: 'landed', flight: 'Pebble 423', runway: '09' }); now = 120; hear({ kind: 'unable', flight: 'Pebble 423', command: 'go-around', reason: 'we are not on an approach' });
  for (now = 121; now < 260; now++) assert.ok(!desk.think(now).some(l => l.ready), `at ${now}`);
  hear({ kind: 'vacated', flight: 'Pebble 423', runway: '09' }); assert.ok(desk.think(now).some(l => l.flight === 'Pebble 442' && l.ready));
});
test('started in the middle of a day, the list says what it does not know, and proposes nothing', () => {
  for (const n of [2, 5, 40]) {
    const d = makeDay(n), at = Math.round(Math.max(...d.flights.map(f => f.at)) / 2); let wrong = 0, asked = 0, seat = withPerson(), lines: Line[] = [];
    const log = run(d, { hear: r => seat.hear(r), tick: t => { if (t === at) seat = withPerson({ watch: (_n, _d, l) => { lines = l; } }); const out = seat.tick(t); if (t >= at) { wrong += out.filter(c => c.kind !== 'cancel').length; if (/^This list does not know/.test(lines[0]?.why ?? '')) asked++; } return out; } });
    assert.equal(wrong, 0, `day ${n}`); assert.ok(asked > 1000); assert.deepEqual(judge(log).broken.filter(b => b.at > at + 60 && ['A1', 'A2', 'A3'].includes(b.rule)), []);
  }
});
test('the fuel is on the list as a number', () => {
  const { seconds } = fly(day([arrival('Button 200', 10, 'heavy', 'BIRCH', { fuel: 23 })])), told = [...new Set(seconds.flatMap(s => s.lines.flatMap(l => /^(\d+) minutes of fuel, /.exec(l.why)?.[1] ?? [])))]; assert.deepEqual(told.slice(0, 2), ['20', '19']);
});
test('who is low on fuel may come from the other side', () => {
  // From Birch a heavy plane is 200 seconds sooner on 27 than on 09.
  const { v, log } = fly(day([arrival('Button 200', 10, 'heavy', 'BIRCH', { fuel: 17.5 })], { wind: [{ at: 0, from: 90, knots: 6 }] }));
  assert.equal(events(log, 'threshold', 'Button 200')[0]!.runway, '27'); assert.deepEqual(v.broken, []);
  const calm = fly(day([arrival('Button 200', 10, 'heavy', 'BIRCH')], { wind: [{ at: 0, from: 90, knots: 6 }] })); assert.equal(events(calm.log, 'threshold', 'Button 200')[0]!.runway, '09', 'with full tanks it lands against the wind');
});
test('the others make way for a plane that is low on fuel', () => {
  const { v } = fly(day([arrival('Pebble 100', 10), arrival('Mitten 400', 30, 'medium', 'ALDER'), arrival('Biscuit 600', 50, 'light', 'CEDAR'), arrival('Button 200', 150, 'heavy', 'BIRCH', { fuel: 18 }), arrival('Thimble 900', 60, 'light', 'BIRCH')]));
  assert.deepEqual(v.broken, []); assert.ok(v.lowest > 10);
});
test('a person says something that is not on the list: it is not taken back, the others keep clear, and nothing is said to that plane without a yes', () => {
  const d = day([arrival('Pebble 100', 10), arrival('Mitten 400', 30, 'light', 'CEDAR'), arrival('Button 200', 90, 'heavy', 'BIRCH'), departure('Teapot 300', 200)]);
  const own = { t: 33, command: { kind: 'approach', flight: 'Mitten 400', runway: '27' } } as const, lines: Line[] = []; let once = false;
  const list = withPerson({ watch: (now, _desk, l) => { if (now > 45) lines.push(...l.filter(x => x.flight === 'Mitten 400').map(x => ({ ...x }))); } });
  const log = run(d, { hear: r => list.hear(r), tick: t => { const out = list.tick(t); if (t === own.t) { once = true; out.push(own.command); } return out; } });
  assert.ok(once); assert.ok(!said(log, 'Mitten 400').some(s => s.command.kind === 'cancel')); assert.equal(events(log, 'threshold', 'Mitten 400')[0]!.runway, '27'); assert.deepEqual(judge(log).broken, []);
  assert.ok(lines.some(l => l.word !== 'watch') && lines.every(l => l.needsYes || l.word === 'watch'));
});
test('three days on top of each other: the list is still ready in time, and planes far back read how many are before them', () => {
  const planes = [140, 141, 142].flatMap(n => makeDay(n).flights).map((f, i) => ({ ...f, id: `${f.id.split(' ')[0]} ${1000 + i}` })).sort((a, b) => a.at - b.at); let worst = 0, ahead = 0;
  const desk = withPerson({ watch: (_n, _d, l) => { ahead += l.filter(x => / planes are before it$/.test(x.why)).length; } });
  run(day(planes), { hear: r => desk.hear(r), tick: t => { const from = performance.now(), out = desk.tick(t); worst = Math.max(worst, performance.now() - from); return out; } });
  assert.ok(worst < 1000, `${Math.round(worst)} ms`); assert.ok(ahead > 0);
});
test('every plane is on the list, always, with a few words why: also the one without a radio, and the ones that need nothing', () => {
  const { seconds } = fly(day([arrival('Pebble 100', 10), arrival('Biscuit 600', 20, 'medium', 'BIRCH', { silentAfter: 40 }), arrival('Mitten 400', 30, 'light', 'CEDAR'), departure('Teapot 300', 40), departure('Doorbell 500', 41, 'heavy', { slot: [900, 1300] })]));
  for (const s of seconds) for (const p of s.planes.values()) if (p.phase !== 'gone' && s.now > p.asked) assert.ok(s.lines.some(l => l.flight === p.id), `${p.id} at ${s.now}, ${p.phase}`);
  for (const l of seconds.flatMap(s => s.lines)) if (l.flight) assert.ok(l.why.length > 3 && l.why.length < 90, l.why);
  assert.ok(word(seconds, 'Doorbell 500', 'take-off').length > 0);
});
test('a slot is kept, also if the crew is not ready when it is asked', () => {
  const { v, log } = fly(day([departure('Doorbell 500', 10, 'heavy', { slot: [600, 900], notReady: 150 }), arrival('Pebble 100', 200, 'heavy', 'BIRCH')]));
  assert.deepEqual(v.slots, []); const roll = events(log, 'rolls', 'Doorbell 500')[0]!.t; assert.ok(roll >= 600 && roll <= 900, `${roll}`); assert.deepEqual(v.broken, []);
});
