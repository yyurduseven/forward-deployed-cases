// Made-up orders. Dates are counted back from "today", so the demo never gets old.
import { addDays } from './rules.ts';
import type { Day, Order, Unit } from './types.ts';
import type { Person } from './desk.ts';

export const PEOPLE: Person[] = [
  { name: 'Lea', maySayYes: false },
  { name: 'Kofi', maySayYes: false },
  { name: 'Tom (senior support)', maySayYes: true },
  { name: 'Ines (owner)', maySayYes: true },
];

const units = (id: string, ...list: [string, Unit['kind'], number][]): Unit[] =>
  list.map(([name, kind, cents], i) => ({ id: `${id}-${i + 1}`, name, kind, cents }));

export function madeUpOrders(today: Day): Order[] {
  const ago = (n: number) => addDays(today, -n);
  const all: Order[] = [
    {
      id: '4101', customer: 'Marta Oduya', email: 'marta@example.com',
      handed: ago(9), promised: ago(8), frostFrom: null, frostTo: null, lastSeen: ago(2), arrived: ago(2), checked: today, card: 6100, voucher: 0,
      units: units('4101', ['Boston fern', 'plant', 1900], ['Boston fern', 'plant', 1900], ['Clay pot', 'other', 1810], ['Delivery', 'fee', 490]),
    },
    {
      id: '4102', customer: 'Jonas Pell', email: 'jonas@example.com',
      handed: ago(9), promised: ago(8), frostFrom: null, frostTo: null, lastSeen: ago(1), arrived: ago(1), checked: today, card: 2500, voucher: 2000,
      units: units('4102', ['Maidenhair fern, large', 'plant', 3800], ['Delivery', 'fee', 700]),
    },
    {
      id: '4103', customer: 'Aiko Brandt', email: 'aiko@example.com',
      handed: ago(15), promised: ago(13), frostFrom: null, frostTo: null, lastSeen: ago(12), arrived: null, checked: today, card: 9490, voucher: 0,
      units: units('4103', ['Calathea', 'plant', 3000], ['Calathea', 'plant', 3000], ['Monstera, small', 'plant', 3000], ['Delivery', 'fee', 490]),
    },
    {
      id: '4104', customer: 'Sam Whitlock', email: 'sam@example.com',
      handed: ago(8), promised: ago(6), frostFrom: ago(6), frostTo: ago(2), lastSeen: ago(1), arrived: ago(1), checked: today, card: 3380, voucher: 0,
      units: units('4104', ['Lemon balm', 'plant', 890], ['Fertiliser', 'other', 2000], ['Delivery', 'fee', 490]),
    },
    {
      id: '4105', customer: 'Priya Lindqvist', email: 'priya@example.com',
      handed: ago(5), promised: ago(3), frostFrom: null, frostTo: null, lastSeen: ago(3), arrived: null, checked: today, card: 4290, voucher: 0,
      units: units('4105', ['Peace lily', 'plant', 2300], ['Watering can', 'other', 1500], ['Delivery', 'fee', 490]),
    },
  ];
  for (const o of all) {
    const sum = o.units.reduce((n, u) => n + u.cents, 0);
    if (sum !== o.card + o.voucher) throw new Error(`order ${o.id}: items are ${sum}, paid ${o.card + o.voucher}`);
  }
  return all;
}
