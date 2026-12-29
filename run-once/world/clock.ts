// The clock of the house. Everybody who wants to know the time asks here: the scheduler, the machines, the exam.
//   HOUSE_CLOCK="2027-03-13T12:55:00Z|1798500000000|60"
// means: when this computer's clock showed 1798500000000, it was 12:55 UTC in the house, and time there runs 60 times as fast.
// Without HOUSE_CLOCK it is the real time at the real speed.

const [house = '', real = '', speed = ''] = (process.env['HOUSE_CLOCK'] ?? '').split('|');
const start = house ? { house: Date.parse(house), real: Number(real), speed: Number(speed) } : { house: 0, real: 0, speed: 1 };
if (![start.house, start.real, start.speed].every(Number.isFinite) || start.speed <= 0) throw new Error(`HOUSE_CLOCK makes no sense: ${process.env['HOUSE_CLOCK']}`);

/** Milliseconds, like Date.now(), but in the house. */
export const now = (): number => start.house + (Date.now() - start.real) * start.speed;

/** How many real milliseconds it takes until so many milliseconds have gone by in the house. */
export const realMs = (houseMs: number): number => houseMs / start.speed;

/** A value for HOUSE_CLOCK: it is `moment` in the house now, and time runs `speed` times as fast from here on. */
export const clockAt = (moment: string | number, speed: number): string => `${new Date(moment).toISOString()}|${Date.now()}|${speed}`;
