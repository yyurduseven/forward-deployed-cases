// What stands on Winnie's page: everything that she has to know, and nothing that is not so.
import assert from 'node:assert/strict';
import test from 'node:test';
import type { Day, DayRecord } from '../floor/types.ts';
import { page } from '../src/page.ts';
import type { Part } from '../src/page.ts';
import { Steering } from '../src/steering.ts';
import { made, run } from './made.ts';

const watch = (day: Day, look: (now: number, s: Steering, parts: Part[]) => void): DayRecord => run(day, start => { const s = new Steering(start); return (now, reports) => { const out = s.step(now, reports); look(now, s, page(s)); return out; }; });
const room = (more: Partial<Day>): Day => ({ id: 'page', title: '', map: 'seed-room', steps: 500, seed: 5, radio: { lost: 0, late: [0, 0] }, robots: [{ id: 'R1', x: 1, y: 1, facing: 'E', battery: 500 }, { id: 'R2', x: 13, y: 9, facing: 'N', battery: 500 }], orders: [{ id: 'END', shelf: 'S20', table: 'P2', at: 499, due: 500 }], blockages: [], breakdowns: [], ...more });
const text = (parts: Part[], title: string): string => { const p = parts.find(p => p.title === title); return p ? [...p.items, p.more].filter(Boolean).join(' | ') : ''; };

test('a quiet morning: nothing stands there at all', () => { let lines = 0; watch(room({ orders: [{ id: 'O1', shelf: 'S1', table: 'P1', at: 1, due: 300 }] }), (_, __, parts) => { lines += parts.length; }); assert.equal(lines, 0); });
test('a dead one is there until somebody has been there, and a pushed one until it is back', () => {
  const seen = new Map<string, number[]>(); watch(room({ breakdowns: [{ robot: 'R1', begins: { step: 20 }, help: 'restart' }] }), (now, s, parts) => { if (now === 200) s.push('R2'); if (now === 230) s.back('R2'); for (const p of parts) for (const i of p.items.map(i => i.replace(/, for \d minutes?$/, ', for a while'))) if (!i.startsWith('END')) (seen.get(`${p.title}: ${i}`) ?? seen.set(`${p.title}: ${i}`, []).get(`${p.title}: ${i}`)!).push(now); });
  const lines = [...seen].map(([k, v]) => `${k} ${v[0]! < 60 ? 'early' : 'late'} ${v.at(-1)! - v[0]! + 1 === v.length}`); assert.equal(lines.length, 2, lines.join('\n')); assert.match(lines[0]!, /^Tobias, please go and look: R1 is dead, in row \d+, cell \d+, for a while early true$/); assert.match(lines[1]!, /^Pushed: R2, in row \d+, cell \d+\. Nobody drives near it until it is back late true$/); assert.deepEqual([...seen.values()][1]!.length, 30); assert.ok([...seen.values()][0]!.length > 55 && [...seen.values()][0]!.length < 75);
});
test('Tobias is asked to look, says "it stays closed", and is not asked again while he walks back', () => {
  const asked: number[] = [], answers: number[] = []; watch(room({ steps: 700, orders: [{ id: 'END', shelf: 'S20', table: 'P2', at: 699, due: 700 }], blockages: [{ what: 'closed', why: 'wet floor', cells: [[2, 1], [1, 2]], begins: { step: 2 }, lasts: 660, told: 3 }] }), (now, s, parts) => { if (text(parts, 'Tobias, please go and look')) asked.push(now); for (const c of s.sight.closures) if (c.asked !== null && !c.sent && !answers.includes(c.asked)) answers.push(c.asked); });
  assert.ok(answers.length >= 2 && asked.length > 100, `answers in ${answers}, asked for ${asked.length} steps`); for (const a of answers) assert.ok(!asked.some(n => n > a + 1 && n < a + 199), `he was there in step ${a}, and is asked in ${asked.filter(n => n > a && n < a + 199)}`);});
test('no sad one is hidden: each is there with its time or with its name, the next one first, and "packed after all" stays until the evening', () => {
  let most = 0, over = 0, after = 0; for (const s of [3, 8, 18, 62]) watch(made(s, { trouble: 1, busy: 1.4 }), (now, st, parts) => {
    const said = [...st.work.sad.values()].filter(x => x.said !== null), line = text(parts, 'Sad ones'), due = (id: string): number => st.sight.orders.get(id)!.due, open = said.filter(x => x.after === null && st.sight.orders.has(x.order)), still = open.filter(x => due(x.order) > now); most = Math.max(most, still.length);
    const there = [...line.matchAll(/O\d+/g)].map(m => m[0]); assert.deepEqual([...there].sort(), still.map(x => x.order).sort(), `day ${s}, step ${now}`); for (let i = 1; i < there.length; i++) assert.ok(due(there[i - 1]!) <= due(there[i]!), `day ${s}, step ${now}: ${there}`);
    const n = open.length - still.length; if (n > 0) { over++; assert.ok(line.includes(`${n} ${n === 1 ? 'is' : 'are'} past the promised time`), line); } const back = said.filter(x => x.after !== null).map(x => x.order); if (back.length) after++; assert.equal(text(parts, 'Packed after all'), back.join(', '));
  }); assert.ok(most > 6 && over > 50 && after > 50, `${most} at once, ${over} and ${after} steps`);
});
test('how late it would be: in minutes, or that nobody can bring it, and "it makes it after all" only when that has held for a minute', () => {
  const kinds = new Set<string>(); for (const s of [3, 8, 18, 62, 135]) { const good = new Map<string, number>(); watch(made(s, { trouble: 2 }), (now, st, parts) => {
    for (const id of st.sight.orders.keys()) { const late = st.work.late(id); if (late === null || late > 0) good.delete(id); else if (!good.has(id)) good.set(id, now); }
    for (const i of parts.find(p => p.title === 'Sad ones')?.items ?? []) { const m = /^(O\d+), promised in (\d+) minutes?\. (?:(Nobody can bring it now)|(It waits until somebody has opened the aisle)|(It probably makes it after all)|(It is close)|It would be (\d+) minutes? late)$/.exec(i); assert.ok(m, i); const late = st.work.late(m[1]!), left = st.sight.orders.get(m[1]!)!.due - st.now, sent = st.sight.closures.some(c => c.sent); assert.equal(Number(m[2]), Math.max(1, Math.round(left / 30)));
      assert.equal(m[3] !== undefined, late === null && !sent, i); assert.equal(m[4] !== undefined, late === null && sent, i); assert.equal(m[5] !== undefined || m[6] !== undefined, late !== null && late <= 0, i); if (m[5]) assert.ok(now - good.get(m[1]!)! >= 29, `day ${s}, step ${now}: ${i}, for ${now - good.get(m[1]!)!} steps`); if (m[7]) assert.equal(Number(m[7]), Math.max(1, Math.round(late! / 30))); kinds.add(m[3] ? 'nobody' : m[4] ? 'waits' : m[5] ? 'good' : m[6] ? 'close' : 'late'); }
  }); } assert.deepEqual([...kinds].sort(), ['close', 'good', 'late', 'nobody', 'waits']);
});
test('whoever stands for more than a minute is named, with the reason', () => {
  let named = 0; for (const [s, trouble] of [[5, 2], [170, 1], [105, 0]] as const) watch(made(s, { trouble }), (now, st, parts) => { const p = parts.find(p => p.title === 'Stands for more than a minute')?.items ?? []; for (const t of st.sight.turtles) { const there = p.some(i => i.startsWith(`${t.id} `)); assert.equal(there, st.stands(t.id) > 45, `day ${s}, step ${now}, ${t.id}`); if (there) named++; } for (const i of p) assert.match(i, /It waits|No way is open|too low/, i); }); assert.ok(named > 100);
});
