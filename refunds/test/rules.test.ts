import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decide, decideNeverCame, parcel, split, workingDaysBetween } from '../src/rules.ts';
import { euro, type Order, type Unit } from '../src/types.ts';

// March 2026: the 2nd is a Monday, the 6th a Friday.
const fern: Unit = { id: 'f', name: 'Fern', kind: 'plant', cents: 1900 };
const pot: Unit = { id: 'p', name: 'Pot', kind: 'other', cents: 900 };
const fee: Unit = { id: 'd', name: 'Delivery', kind: 'fee', cents: 490 };
const order = (o: Partial<Order> = {}): Order => ({
  id: '1', customer: 'A', email: 'a@example.com', promised: '2026-03-03', frostFrom: null, frostTo: null, handed: '2026-03-02',
  lastSeen: '2026-03-05', arrived: '2026-03-05', checked: '2026-03-06', card: 3290, voucher: 0, units: [fern, pot, fee], ...o,
});

test('working days skip the weekend', () => {
  assert.equal(workingDaysBetween('2026-03-06', '2026-03-09'), 1); // Friday to Monday
  assert.equal(workingDaysBetween('2026-03-06', '2026-03-08'), 0);
  assert.equal(workingDaysBetween('2026-03-03', '2026-03-05'), 2);
  assert.equal(workingDaysBetween('2026-03-05', '2026-03-03'), 0);
});

test('late is two working days past the promised day, not one', () => {
  assert.deepEqual(parcel(order({ arrived: '2026-03-04' }), '2026-03-06'), { state: 'arrived', on: '2026-03-04', late: false });
  assert.deepEqual(parcel(order({ arrived: '2026-03-05' }), '2026-03-06'), { state: 'arrived', on: '2026-03-05', late: true });
  // promised Friday, came Monday: one working day
  assert.equal((parcel(order({ promised: '2026-03-06', arrived: '2026-03-09' }), '2026-03-10') as { late: boolean }).late, false);
});

test('working days held back for frost move the promise, a frosty weekend does not', () => {
  const late = (o: Partial<Order>) => (parcel(order(o), '2026-03-12') as { late: boolean }).late;
  assert.equal(late({ frostFrom: '2026-03-04', frostTo: '2026-03-04' }), false); // one working day held
  // promised Friday, held Saturday and Sunday, came Tuesday
  assert.equal(late({ promised: '2026-03-06', frostFrom: '2026-03-07', frostTo: '2026-03-08', arrived: '2026-03-10' }), true);
  // promised Friday, held Monday and Tuesday, came Wednesday
  assert.equal(late({ promised: '2026-03-06', frostFrom: '2026-03-09', frostTo: '2026-03-10', arrived: '2026-03-11' }), false);
});

test('a parcel is lost ten ordinary days after it last moved', () => {
  const o = order({ arrived: null, lastSeen: '2026-03-05', checked: '2026-03-15' });
  assert.deepEqual(parcel(o, '2026-03-14'), { state: 'moving', lostOn: '2026-03-15' });
  assert.deepEqual(parcel(o, '2026-03-15'), { state: 'lost', since: '2026-03-05' });
});

test('a parcel that never moved is counted from the day it was handed over', () => {
  assert.deepEqual(parcel(order({ arrived: null, lastSeen: null, checked: '2026-03-12' }), '2026-03-12'), { state: 'lost', since: '2026-03-02' });
});

test('a dead plant is paid within 14 days of a late arrival', () => {
  assert.equal(decide(order(), fern, 'died', '2026-03-19', '2026-03-19').what, 'pay');
  assert.equal(decide(order(), fern, 'died', '2026-03-20', '2026-03-20').what, 'no');
});

test('a dead plant is paid within 3 days of a punctual arrival', () => {
  const o = order({ arrived: '2026-03-03' });
  assert.equal(decide(o, fern, 'died', '2026-03-06', '2026-03-06').what, 'pay');
  assert.equal(decide(o, fern, 'died', '2026-03-07', '2026-03-07').what, 'no');
});

test('the day the customer wrote counts, not the day support reads it', () => {
  assert.equal(decide(order(), fern, 'died', '2026-03-19', '2026-03-25').what, 'pay');
});

test('a sad plant waits a week, but never past the last day to report', () => {
  assert.equal(decide(order(), fern, 'sad', '2026-03-06', '2026-03-06').what, 'wait');
  assert.match(decide(order(), fern, 'sad', '2026-03-06', '2026-03-06').why, /by 13 March/);
  assert.match(decide(order(), fern, 'sad', '2026-03-17', '2026-03-17').why, /by 19 March/);
  assert.match(decide(order({ arrived: '2026-03-03' }), fern, 'sad', '2026-03-04', '2026-03-04').why, /by 6 March/);
});

test('a pot is never paid for being late, only for being broken', () => {
  assert.equal(decide(order(), pot, 'died', '2026-03-06', '2026-03-06').what, 'no');
  assert.equal(decide(order(), pot, 'sad', '2026-03-06', '2026-03-06').what, 'no');
  assert.equal(decide(order(), pot, 'broken', '2026-03-06', '2026-03-06').what, 'pay');
});

test('the delivery fee is never paid for a damaged item', () => {
  assert.equal(decide(order(), fee, 'broken', '2026-03-06', '2026-03-06').what, 'no');
});

test('nothing can be damaged before it arrives', () => {
  assert.equal(decide(order(), fern, 'died', '2026-03-04', '2026-03-06').what, 'no');
  assert.equal(decide(order({ arrived: null }), fern, 'died', '2026-03-06', '2026-03-06').what, 'no');
});

test('"it never came" pays only when tracking agrees', () => {
  assert.equal(decideNeverCame(order(), '2026-03-06').what, 'no');
  assert.equal(decideNeverCame(order({ arrived: null }), '2026-03-06').what, 'wait');
  assert.equal(decideNeverCame(order({ arrived: null, checked: '2026-03-13' }), '2026-03-15').what, 'pay');
});

test('old tracking does not make a parcel lost', () => {
  const v = decideNeverCame(order({ arrived: null, checked: '2026-03-12' }), '2026-03-15');
  assert.equal(v.what, 'wait');
  assert.match(v.why, /last read on 12 March/);
});

test('the card is paid back first, and nothing gets more than it gave', () => {
  assert.deepEqual(split(3800, 2500, 2000), { card: 2500, voucher: 1300 });
  assert.deepEqual(split(1000, 2500, 2000), { card: 1000, voucher: 0 });
  assert.throws(() => split(4600, 2500, 2000));
});

test('money is shown to the cent', () => {
  assert.equal(euro(1900), '€19.00');
  assert.equal(euro(5), '€0.05');
});
