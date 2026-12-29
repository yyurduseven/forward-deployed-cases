// "They told me to buy four more." The same days with fewer robots and with more of them:   node tools/turtles.ts <from> <to>
import { judge } from '../src/judge.ts';
import ours from '../src/steering.ts';
import { made, run } from '../test/made.ts';

const [from = 1, to = 40] = process.argv.slice(2).map(Number), counts = [6, 8, 10, 12, 14, 16];
for (const busy of [0.6, 0.9]) {
  console.log(`\nthe main floor, ${busy === 0.6 ? 'a full day' : 'a day like the first warm Saturday, and more'}`);
  for (const n of counts) {
    let orders = 0, inTime = 0, standing = 0, bad = 0; for (let s = from; s <= to; s++) { const day = made(s, { map: 'main-floor', robots: 16, trouble: 1, busy }), v = judge(run({ ...day, robots: day.robots.slice(0, n), breakdowns: day.breakdowns.filter(b => !b.robot || Number(b.robot.slice(1)) <= n) }, ours)); orders += v.orders; inTime += v.inTime; standing += v.standing; if (v.broken.length) bad++; }
    console.log(`${String(n).padStart(3)} robots   ${((100 * inTime) / orders).toFixed(1)}% of ${orders} in time   standing in aisles ${Math.round(standing / (to - from + 1))} steps a day   bad days ${bad}`);
  }
}
