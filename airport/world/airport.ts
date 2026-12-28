// The airport in numbers: runways, holding places, speeds, gaps and wind limits. rules.md says the same in words.
// Meters, seconds and meters per second; wind in knots. x points east, y points north, and 0,0 is the crossing.

export type Size = 'light' | 'medium' | 'heavy';
export type Runway = '09' | '27' | '15' | '33';
export type Strip = 'long' | 'short';
export type Hold = 'ALDER' | 'BIRCH' | 'CEDAR';
export type Point = { x: number; y: number };
export type Wind = { from: number; knots: number };
/** One use of a runway. A go-around over the runway counts as a landing. */
export type Use = { kind: 'landing' | 'take-off'; size: Size; runway: Runway };

export const SIZES: readonly Size[] = ['light', 'medium', 'heavy'];
export const RUNWAYS: readonly Runway[] = ['09', '27', '15', '33'];
export const STRIP: Readonly<Record<Runway, Strip>> = { '09': 'long', '27': 'long', '15': 'short', '33': 'short' };
export const OTHER_END: Readonly<Record<Runway, Runway>> = { '09': '27', '27': '09', '15': '33', '33': '15' };
export const HEADING: Readonly<Record<Runway, number>> = { '09': 90, '27': 270, '15': 150, '33': 330 };
/** From the threshold to the crossing. The long runway has 3000 m, the short one 1700 m. */
export const TO_CROSSING: Readonly<Record<Runway, number>> = { '09': 1200, '27': 1800, '15': 700, '33': 1000 };

export const FINAL = 12000;          // length of the final
export const DECISION = 2000;        // no clearance read back when this far out: the pilot goes around
export const LAST_LOOK = 10;         // seconds before the threshold: runway not free or wind too strong: the pilot goes around
export const HOLD_RADIUS = 2000;
export const READBACK = [3, 8] as const;     // seconds from a command to its read-back
export const NOT_HEARD = 10;                 // no read-back after this long: the plane did not hear it
export const THINK = 6;                      // seconds from the read-back until the pilot acts
export const ENTRY = [20, 35] as const;      // seconds from entering the runway to the start of the roll
export const LATE_AT_MOST = 30;              // seconds
export const SPREAD = 0.03;                  // a pilot flies up to this much faster or slower than the table
export const TAXI_SPEED = 12;

export const HOLDS: Readonly<Record<Hold, Point>> = {
  ALDER: { x: -15000, y: 15000 }, BIRCH: { x: 19000, y: 10000 }, CEDAR: { x: -2000, y: -21000 },
};
/** `way`: from the hold to the final. `final`: on the final. */
export const SPEED: Readonly<Record<Size, { way: number; final: number }>> = {
  light: { way: 60, final: 45 }, medium: { way: 90, final: 65 }, heavy: { way: 100, final: 75 },
};
/** Landing: from the threshold until it has left the runway (4 more or less). `roll` is how far it rolls. */
export const LANDING: Readonly<Record<Size, { seconds: number; roll: number }>> = {
  light: { seconds: 45, roll: 900 }, medium: { seconds: 55, roll: 1500 }, heavy: { seconds: 70, roll: 2200 },
};
/** Take-off: from the start of the roll until it is off the ground. */
export const TAKE_OFF: Readonly<Record<Size, { seconds: number; push: number; climb: number }>> = {
  light: { seconds: 30, push: 2, climb: 50 }, medium: { seconds: 40, push: 2.2, climb: 80 }, heavy: { seconds: 50, push: 1.8, climb: 85 },
};
export const WIND_LIMIT: Readonly<Record<Size, { tail: number; cross: number }>> = {
  light: { tail: 5, cross: 15 }, medium: { tail: 10, cross: 25 }, heavy: { tail: 10, cross: 30 },
};

type Table = Readonly<Record<Size, Readonly<Record<Size, number>>>>;
const table = (light: number[], medium: number[], heavy: number[]): Table => {
  const row = (r: number[]) => ({ light: r[0] ?? 0, medium: r[1] ?? 0, heavy: r[2] ?? 0 });
  return { light: row(light), medium: row(medium), heavy: row(heavy) };
};
/** Seconds between two uses of the same runway in the same direction. Row: who was first. Column: light, medium, heavy behind it. */
export const SAME_RUNWAY: Readonly<Record<Use['kind'], Readonly<Record<Use['kind'], Table>>>> = {
  landing: { landing: table([70, 70, 70], [120, 80, 80], [180, 130, 100]), 'take-off': table([60, 60, 60], [90, 75, 75], [120, 100, 90]) },
  'take-off': { landing: table([60, 60, 60], [100, 70, 70], [150, 110, 80]), 'take-off': table([60, 60, 60], [120, 70, 70], [180, 120, 90]) },
};
export const CROSSING: Table = table([50, 50, 50], [80, 50, 50], [120, 90, 60]);
export const TURN_AROUND = 300;

/** The least number of seconds from the moment of `first` to the moment of `second`. */
export const gap = (first: Use, second: Use): number =>
  first.runway === second.runway ? SAME_RUNWAY[first.kind][second.kind][first.size][second.size]
    : first.runway === OTHER_END[second.runway] ? TURN_AROUND
    : CROSSING[first.size][second.size];

/** Wind from behind (negative: from the front) and from the side, in knots. */
export const windOn = (runway: Runway, wind: Wind): { tail: number; cross: number } => {
  const a = ((wind.from - HEADING[runway]) * Math.PI) / 180;
  return { tail: -wind.knots * Math.cos(a), cross: Math.abs(wind.knots * Math.sin(a)) };
};
export const windAllows = (size: Size, runway: Runway, wind: Wind): boolean => {
  const w = windOn(runway, wind), limit = WIND_LIMIT[size];
  return w.tail <= limit.tail + 1e-9 && w.cross <= limit.cross + 1e-9;
};

const ahead = (runway: Runway): Point => ({ x: Math.sin((HEADING[runway] * Math.PI) / 180), y: Math.cos((HEADING[runway] * Math.PI) / 180) });
/** The point `meters` past the threshold; negative: on the final, before the threshold. */
export const along = (runway: Runway, meters: number): Point => {
  const d = ahead(runway), s = meters - TO_CROSSING[runway];
  return { x: d.x * s, y: d.y * s };
};
export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** The taxiway is one road around the field. Every line and the apron lie on it, in this order. */
const ROAD: readonly (Point & { place?: Runway | 'APRON' })[] = [
  { x: 640, y: -1010, place: '33' }, { x: 1950, y: -260 }, { x: 1900, y: 130, place: '27' }, { x: 700, y: 500, place: 'APRON' },
  { x: -330, y: 770, place: '15' }, { x: -900, y: 600 }, { x: -1310, y: 120, place: '09' },
];
const roadAt = (i: number): number => { let s = 0; for (let k = 1; k <= i; k++) s += distance(ROAD[k - 1]!, ROAD[k]!); return s; };
/** Where a line or the apron lies on the road, in meters from the line of 33. */
export const onRoad = (place: Runway | 'APRON'): number => roadAt(ROAD.findIndex(p => p.place === place));
export const roadPoint = (s: number): Point => {
  for (let i = 1; i < ROAD.length; i++) {
    const a = ROAD[i - 1]!, b = ROAD[i]!, from = roadAt(i - 1), to = roadAt(i);
    if (s <= to || i === ROAD.length - 1) { const k = Math.min(1, Math.max(0, (s - from) / (to - from))); return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }; }
  }
  return ROAD[0]!;
};
/** Seconds of taxi between two places, without the few seconds a pilot adds (up to 30). */
export const taxiSeconds = (from: Runway | 'APRON', to: Runway): number => Math.round(Math.abs(onRoad(from) - onRoad(to)) / TAXI_SPEED);

/** The wait of a plane is counted from here: the best time from its first call to its moment. */
export const bestCase = (size: Size, hold: Hold | null): number => {
  if (!hold) return 180;
  const way = Math.min(...RUNWAYS.map(r => distance(HOLDS[hold], along(r, -FINAL))));
  return Math.round((12 + way / SPEED[size].way + FINAL / SPEED[size].final) / 10) * 10;
};

/** "Pebble 412" and "Pebble 421" sound alike, and so do "Pebble 412" and "Pebble 417". */
export const soundAlike = (a: string, b: string): boolean => {
  const [wordA = '', numberA = ''] = a.split(' '), [wordB = '', numberB = ''] = b.split(' ');
  if (a === b || wordA !== wordB || numberA.length !== numberB.length) return false;
  const different = [...numberA].filter((digit, i) => digit !== numberB[i]).length;
  return different === 1 || [...numberA].sort().join('') === [...numberB].sort().join('');
};
