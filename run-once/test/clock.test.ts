// The clock on the wall, and the two days on which it is changed.
import assert from 'node:assert/strict';
import test from 'node:test';
import { moment, next, quietUntil, wall, wrongWhen } from '../src/when.ts';

const Z = 'America/Chicago', iso = (ms: number) => new Date(ms).toISOString().slice(0, 16), at = (s: string) => Date.parse(`${s}:00Z`);
test('an ordinary day, in winter and in summer', () => { assert.equal(iso(moment('2027-02-16', '07:00', Z)), '2027-02-16T13:00'); assert.equal(iso(moment('2027-07-01', '07:00', Z)), '2027-07-01T12:00'); });
test('in March the times from 2:00 to 2:59 become 3:00, and the times around them stay', () => {
  for (const [t, u] of [['01:59', '07:59'], ['02:00', '08:00'], ['02:30', '08:00'], ['02:59', '08:00'], ['03:00', '08:00'], ['03:01', '08:01']] as const) assert.equal(iso(moment('2027-03-14', t, Z)), `2027-03-14T${u}`, t);
});
test('in November the times from 1:00 to 1:59 come twice, and the first one counts', () => {
  for (const [t, u] of [['00:59', '05:59'], ['01:00', '06:00'], ['01:59', '06:59'], ['02:00', '08:00']] as const) assert.equal(iso(moment('2027-11-07', t, Z)), `2027-11-07T${u}`, t);
});
test('eleven times of every day for five years, and three other time zones, agree with the clock on the wall', () => {
  for (const [zone, days] of [[Z, 1826], ['Australia/Lord_Howe', 400], ['Europe/Berlin', 400], ['Asia/Kathmandu', 30]] as const) for (let d = 0; d < days; d++) {
    const date = new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10); let before = -Infinity;
    for (const time of ['00:00', '00:30', '01:00', '01:30', '01:45', '02:00', '02:15', '02:30', '03:00', '12:00', '23:59']) {
      const ms = moment(date, time, zone), shows = wall(ms, zone).slice(0, 16); assert.ok(ms >= before, `${date} ${time}`); before = ms;
      if (shows !== `${date}T${time}`) { assert.ok(shows > `${date}T${time}`, `${zone} ${date} ${time} shows ${shows}`); assert.ok(wall(ms - 1000, zone).slice(0, 16) < `${date}T${time}`, 'it is the very end of the gap'); }
      else assert.notEqual(wall(ms - 3600_000, zone).slice(0, 16), shows, 'it is the first of the two');
    }
  }
});
test('every day at 7:00 there are 23, 24 or 25 hours in between, and never two times or none', () => {
  let t = next({ every: 'day', at: '07:00' }, at('2027-01-01T00:00'), Z)!, days = 0; const gaps = new Set<number>();
  for (; days < 364; days++) { const n = next({ every: 'day', at: '07:00' }, t.at, Z)!; gaps.add((n.at - t.at) / 3600_000); assert.equal(wall(n.at, Z).slice(11, 16), '07:00'); t = n; }
  assert.deepEqual([...gaps].sort(), [23, 24, 25]);
});
test('2:30 every day comes once on both of these days', () => {
  for (const [from, to] of [['2027-03-13T12:00', '2027-03-16T12:00'], ['2027-11-06T12:00', '2027-11-09T12:00']] as const) for (const time of ['01:30', '02:30']) { let n = 0; for (let t = next({ every: 'day', at: time }, at(from), Z)!; t.at < at(to); t = next({ every: 'day', at: time }, t.at, Z)!) n++; assert.equal(n, 3, `${from} ${time}`); }
});
test('the first of every month, and a day that is over', () => {
  assert.equal(iso(next({ every: 'month', day: 1, at: '09:00' }, at('2027-02-28T23:00'), Z)!.at), '2027-03-01T15:00'); assert.equal(iso(next({ every: 'month', day: 28, at: '09:00' }, at('2027-12-28T15:00'), Z)!.at), '2028-01-28T15:00');
  assert.equal(next({ on: '2027-02-16', at: '07:00' }, at('2027-02-16T13:00'), Z), null); assert.equal(iso(next({ on: '2027-02-16', at: '07:00' }, at('2027-02-16T12:59'), Z)!.at), '2027-02-16T13:00');
  assert.equal(iso(next({ every: 'day', at: '07:00' }, at('2027-02-16T13:30'), Z)!.at), '2027-02-17T13:00', 'added at 7:30: tomorrow');
});
test('quiet hours over midnight', () => {
  const q = ['21:00', '08:00'] as const; assert.equal(quietUntil(at('2027-02-17T02:59'), q, Z), null); assert.equal(iso(quietUntil(at('2027-02-17T03:00'), q, Z)!), '2027-02-17T14:00'); assert.equal(iso(quietUntil(at('2027-02-17T08:00'), q, Z)!), '2027-02-17T14:00'); assert.equal(quietUntil(at('2027-02-17T14:00'), q, Z), null);
});
test('a time that makes no sense is refused', () => {
  for (const w of [null, {}, 'soon', { at: '07:00' }, { every: 'day', at: '7:00' }, { every: 'day', at: '24:00' }, { every: 'day', at: '07:60' }, { every: 'week', at: '07:00' }, { every: 'month', day: 29, at: '07:00' }, { every: 'month', day: 1.5, at: '07:00' }, { every: 'month', at: '07:00' }, { on: '2027-02-30', at: '07:00' }, { on: '27-02-03', at: '07:00' }, { on: '2027-02-03', every: 'day', at: '07:00' }]) assert.ok(wrongWhen(w), JSON.stringify(w));
  for (const w of [{ every: 'day', at: '00:00' }, { every: 'month', day: 28, at: '23:59' }, { on: '2028-02-29', at: '07:00' }]) assert.equal(wrongWhen(w), null);
});
