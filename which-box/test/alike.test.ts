// The same question in a second way, without a model: put baths next to each other that are alike in workshop, carrier and season, and compare box with box.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { open } from '../src/box.ts';
import { decide, evidence } from '../src/rule.ts';
import type { Settings } from '../world/types.ts';

const world = join(import.meta.dirname, '..', 'world'), s = JSON.parse(readFileSync(join(world, 'settings.json'), 'utf8')) as Settings, h = open(join(world, 'data'));
/** In each group both boxes are weighed with all baths of the group. Groups in which one box was hardly used say nothing. */
export function alike(size: string): { worth: number; used: number } {
  const { cells, targets } = evidence(h, size, s), season = (m: string): string => (['11', '12', '01', '02'].includes(m.slice(5)) ? 'cold' : 'warm'), key = (c: { workshop: string; carrier: string; month: string }): string => `${c.workshop}|${c.carrier}|${season(c.month)}`, groups = new Map<string, { n: [number, number]; hurt: [number, number]; all: number }>();
  const at = (k: string) => groups.get(k) ?? groups.set(k, { n: [0, 0], hurt: [0, 0], all: 0 }).get(k)!; for (const c of cells) { const g = at(key(c)), i = c.roomy ? 1 : 0; g.n[i]! += c.n; g.hurt[i]! += c.hurt; } let freight = 0, total = 0; for (const t of targets) { at(key(t)).all += t.n; freight += t.n * (t.roomy - t.compact); total += t.n; }
  const good = [...groups.values()].filter(g => Math.min(...g.n) >= 8), used = good.reduce((n, g) => n + g.all, 0); return { worth: s.hurtCost * good.reduce((x, g) => x + (g.all / used) * (g.hurt[0] / g.n[0] - g.hurt[1] / g.n[1]), 0) - freight / total, used: used / total };
}
test('baths that are alike, box against box, say the same as the comparison', () => {
  const d = decide(h, s); for (const size of ['wren', 'robin', 'starling', 'magpie', 'crow']) { const a = alike(size), w = d.sizes[size]!.roomyWorth; assert.ok(a.used > 0.9, `${size}: ${a.used} of the baths have somebody to be compared with`); assert.ok(a.worth > w.low! && a.worth < w.high!, `${size}: ${a.worth} is not between ${w.low} and ${w.high}`); assert.ok(Math.abs(a.worth - w.value!) < 1.25, `${size}: ${a.worth}, and we say ${w.value}`); }
});
