import { dayOf, minutesOf, timeOf, toLocal, weekdayOf } from './time.ts';
import { BookingError } from './types.ts';
import type { Hours, House, Ms, Room } from './types.ts';

// The three houses. This changes about once a year, so it lives in the code.

const late: Hours = { open: '10:00', close: '24:00' };
const usual: Hours = { open: '10:00', close: '23:00' };
const sunday: Hours = { open: '10:00', close: '22:00' };
const afternoon: Hours = { open: '14:00', close: '23:00' };

const room = (id: string, name: string, people: number, centsPerHour: number): Room => {
  return { id, name, people, centsPerHour };
};

export const HOUSES: readonly House[] = [
  {
    id: 'canal',
    name: 'Canal Street',
    hours: [sunday, usual, usual, usual, usual, late, late],
    rooms: [
      room('canal-1', 'Room 1', 3, 1800),
      room('canal-2', 'Room 2', 5, 2200),
      room('canal-3', 'Room 3', 5, 2200),
      room('canal-4', 'Room 4', 7, 2600),
      room('canal-5', 'Big Room', 12, 3400),
    ],
  },
  {
    id: 'mill',
    name: 'Mill Yard',
    hours: [sunday, usual, usual, usual, usual, late, late],
    eveningPercent: 30, // next to the tram, everybody wants the evenings
    rooms: [
      room('mill-1', 'Room 1', 3, 1600),
      room('mill-2', 'Room 2', 4, 2000),
      room('mill-3', 'Room 3', 6, 2400),
      room('mill-4', 'Room 4', 6, 2400),
      room('mill-5', 'Attic', 10, 3000),
    ],
  },
  {
    id: 'depot',
    name: 'The Depot',
    hours: [sunday, null, afternoon, afternoon, afternoon, late, late],
    rooms: [
      room('depot-1', 'Room 1', 3, 1500),
      room('depot-2', 'Room 2', 5, 1900),
      room('depot-3', 'Room 3', 7, 2500),
      room('depot-4', 'Loading Bay', 14, 2800),
    ],
  },
];

export function findHouse(houseId: string): House | undefined {
  return HOUSES.find((house) => house.id === houseId);
}

export function findRoom(roomId: string): { house: House; room: Room } {
  for (const house of HOUSES) {
    const found = house.rooms.find((one) => one.id === roomId);
    if (found) return { house, room: found };
  }
  throw new BookingError('unknown-room', `There is no room ${roomId}`);
}

/** Thanksgiving, Christmas Day, New Year's Day. Every other holiday is a normal day, says Dee. */
export function closedForAll(day: string): boolean {
  const [, month, date] = day.split('-').map(Number);
  if (month === 11) return weekdayOf(day) === 4 && Math.ceil(date! / 7) === 4;
  return (month === 12 && date === 25) || (month === 1 && date === 1);
}

export function hoursOn(house: House, day: string): Hours | null {
  if (closedForAll(day)) return null;
  return house.hours[weekdayOf(day)] ?? null;
}

/** True if the house is open for the whole time. No house is open past midnight. */
export function isOpen(house: House, start: Ms, minutes: number, zone: string): boolean {
  const local = toLocal(start, zone);
  const hours = hoursOn(house, dayOf(local));
  if (!hours) return false;
  const from = minutesOf(timeOf(local));
  return from >= minutesOf(hours.open) && from + minutes <= minutesOf(hours.close);
}
