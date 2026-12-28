// The diagnosis of this one week, as numbers. `npm start` prints it; the documents quote it and a test compares them.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { explained, onset, split, suspect } from './drop.ts';
import { load, longest, wall, type Talk } from './load.ts';
import { count, gap, groupBy, range, rate, type Count } from './rates.ts';

/** The order lookup never returns more than this. Found by counting lengths, not by reading a manual. */
export const LIMIT = 8000;
export const FIRST_DAY = '2026-10-12', LAST_GOOD_DAY = '2026-11-07', BAD_MONDAY = '2026-11-09';

export const looked = (t: Talk) => t.calls.some(c => c.tool === 'order_lookup');
export const cut = (t: Talk) => longest(t, 'order_lookup') >= LIMIT;
const refundLike = (t: Talk) => t.topic === 'refund' || t.topic === 'missing_or_damaged';

export function read(root = join(import.meta.dirname, '..')) {
  return load(readFileSync(join(root, 'data', 'conversations.csv'), 'utf8'), readFileSync(join(root, 'data', 'tool_calls.csv'), 'utf8'));
}

export function diagnose(talks: Talk[]) {
  // Sunday 8 November is left out of both sides: the change happened in the middle of that evening.
  const before = talks.filter(t => t.day <= LAST_GOOD_DAY), after = talks.filter(t => t.day >= BAD_MONDAY);
  const r = (rows: Talk[]) => count(rows), kind = (t: Talk) => `${t.customer} ${t.topic}`;
  const change = split(before, after, () => '').change;

  // 1. when did answers start to be cut, among subscribers whose orders were looked up
  const cutAt = onset(talks.filter(t => t.customer === 'subscriber' && looked(t)).map(t => ({ solved: !cut(t), at: t.at })))!;
  // 2. what a cut answer does, before and after, and on both releases
  const cutShare = [before, after].map(g => g.filter(cut).length / g.length) as [number, number];
  // 3. size. High: every cut answer against all others. Low: against the same customers with the same topic.
  const sizes = [explained(before, after, cut), explained(before, after, cut, kind)];
  // 4. the refund limit: refunds and damaged goods against everything else, without the cut answers. An upper limit.
  const whole = (g: Talk[]) => g.filter(t => !cut(t)), limit = suspect(whole(before), whole(after), refundLike);
  const refunds = limit.points * whole(after).length / after.length;
  // The agent's own reason "policy limit", day by day: did it move on the day the limit did?
  const limitDay = '2026-11-10', byLimit = (g: Talk[]) => ({ n: g.length, k: g.filter(t => t.reason === 'policy_limit').length });
  const reason = [byLimit(whole(before).filter(refundLike)), byLimit(after.filter(t => !cut(t) && refundLike(t) && t.day < limitDay)), byLimit(after.filter(t => !cut(t) && refundLike(t) && t.day >= limitDay))];
  // The same subscribers, ranked into fifths by the length of their list, before and after.
  const fifths = [before, after].map(g => {
    const s = g.filter(t => t.customer === 'subscriber' && longest(t, 'order_lookup') > 0).sort((x, y) => longest(x, 'order_lookup') - longest(y, 'order_lookup'));
    return [0, 1, 2, 3, 4].map(i => { const part = s.slice(Math.floor(s.length * i / 5), Math.floor(s.length * (i + 1) / 5)); return { solved: r(part), cut: part.filter(cut).length / part.length }; });
  }) as [{ solved: Count; cut: number }[], { solved: Count; cut: number }[]];
  const middle = (g: Talk[]) => { const n = g.filter(t => t.customer === 'new' && longest(t, 'order_lookup') > 0).map(t => longest(t, 'order_lookup')).sort((x, y) => x - y); return n[n.length >> 1]!; };
  // 5. the queue: more conversations, or a higher share of them
  const weeks = 27 / 7, queue = [...groupBy(after, t => t.customer)].map(([customer, now]) => {
    const old = before.filter(t => t.customer === customer), perWeek = old.length / weeks, was = 1 - rate(r(old)), is = 1 - rate(r(now));
    return { customer, perWeek, now: now.length, more: (now.length - perWeek) * was, higher: now.length * (is - was) };
  });
  const lookups = (t: Talk) => t.calls.filter(c => c.tool === 'order_lookup').map(c => c.chars);
  const asked = talks.filter(t => cut(t) && lookups(t).length > 1), oneOrder = asked.filter(t => lookups(t).slice(1).some(n => n > 0 && n < LIMIT)); // 0 means the call failed
  const unfinished = (g: Talk[]) => { const s = g.filter(t => t.solved && t.back !== '' && (t.day <= LAST_GOOD_DAY || t.day <= '2026-11-12')); return s.filter(t => t.back === 'yes').length / s.length; };

  return {
    rows: { talks: talks.length }, change, before: r(before), after: r(after),
    newCustomers: [r(before.filter(t => t.customer === 'new')), r(after.filter(t => t.customer === 'new'))] as [Count, Count],
    cutAt: { from: wall(cutAt.from).toISOString().slice(0, 16), to: wall(cutAt.to).toISOString().slice(0, 16) },
    cutShare, cutSolved: [r(before.filter(cut)), r(after.filter(cut))] as [Count, Count], wholeSolved: [r(whole(before)), r(whole(after))] as [Count, Count],
    byRelease: Object.fromEntries(['3.7', '3.8'].map(v => [v, { cut: r(after.filter(t => t.release === v && cut(t))), whole: r(after.filter(t => t.release === v && looked(t) && !cut(t))) }])),
    size: { low: Math.min(...sizes), high: Math.max(...sizes) }, refundsAtMost: -refunds, refundsGap: gap(r(whole(before).filter(refundLike)), r(whole(after).filter(refundLike))),
    queue: { before: queue.reduce((n, q) => n + q.perWeek * (1 - rate(r(before.filter(t => t.customer === q.customer)))), 0), after: after.filter(t => !t.solved).length, more: queue.reduce((n, q) => n + q.more, 0), higher: queue.reduce((n, q) => n + q.higher, 0), newMore: queue.find(q => q.customer === 'new')!.more },
    reason, fifths, newList: [middle(before), middle(after)] as [number, number],
    rescue: { again: r(asked.filter(t => !oneOrder.includes(t))), oneOrder: r(oneOrder) },
    cameBack: { cut: unfinished(after.filter(cut)), whole: unfinished(whole(after)) },
  };
}

const pct = (c: Count) => { const [lo, hi] = range(c); return `${(rate(c) * 100).toFixed(1)}% of ${c.n} (${(lo * 100).toFixed(0)} to ${(hi * 100).toFixed(0)})`; };

if (import.meta.main) {
  const { talks, doubles, empty, lostCalls } = read(), d = diagnose(talks);
  console.log(`${talks.length} conversations. Dropped: ${doubles} double rows, ${lostCalls} calls without a conversation. Empty: ${Object.entries(empty).map(([k, n]) => `${k} ${n}`).join(', ')}.\n`);
  console.log(`Solved without a human     ${pct(d.before)}  ->  ${pct(d.after)}   ${d.change.toFixed(1)} points`);
  console.log(`New customers              ${pct(d.newCustomers[0])}  ->  ${pct(d.newCustomers[1])}`);
  console.log(`\nOrder answers cut at ${LIMIT} characters: ${(d.cutShare[0] * 100).toFixed(1)}% of all conversations  ->  ${(d.cutShare[1] * 100).toFixed(1)}%`);
  console.log(`  it began between ${d.cutAt.from} and ${d.cutAt.to}, local time`);
  console.log(`  solved when cut          ${pct(d.cutSolved[0])}  ->  ${pct(d.cutSolved[1])}`);
  console.log(`  solved when not cut      ${pct(d.wholeSolved[0])}  ->  ${pct(d.wholeSolved[1])}`);
  for (const [v, x] of Object.entries(d.byRelease)) console.log(`  release ${v}: cut ${pct(x.cut)}, not cut ${pct(x.whole)}`);
  console.log(`  explains ${d.size.low.toFixed(1)} to ${d.size.high.toFixed(1)} of ${Math.abs(d.change).toFixed(1)} points`);
  console.log('  subscribers by length of their list, shortest fifth first:');
  d.fifths[0].forEach((x, i) => { const y = d.fifths[1][i]!; console.log(`    ${i + 1}  ${(rate(x.solved) * 100).toFixed(1)}% solved, ${(x.cut * 100).toFixed(0)}% cut  ->  ${(rate(y.solved) * 100).toFixed(1)}% solved, ${(y.cut * 100).toFixed(0)}% cut`); });
  console.log(`\nRefund limit: at most ${d.refundsAtMost.toFixed(1)} points (${d.refundsGap.toFixed(1)} standard errors)`);
  console.log(`  handed over with the reason "policy limit": ${d.reason.map(x => `${x.k} of ${x.n}`).join('  ->  ')} (before, 9 November, from 10 November)`);
  console.log(`\nHandovers per week: ${d.queue.before.toFixed(0)} -> ${d.queue.after}. More conversations: +${d.queue.more.toFixed(0)}, of which new customers +${d.queue.newMore.toFixed(0)}. Higher share: +${d.queue.higher.toFixed(0)}`);
  console.log(`\nAfter a cut answer: asking for the list again ${pct(d.rescue.again)}, asking for one order ${pct(d.rescue.oneOrder)}`);
  console.log(`"Solved" but back within three days: ${(d.cameBack.cut * 100).toFixed(0)}% when cut, ${(d.cameBack.whole * 100).toFixed(0)}% when not`);
}
