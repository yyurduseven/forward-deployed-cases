// What the tower hears, what it can say, what a day is made of, and what is written down.
import type { Hold, Runway, Size, Strip, Wind } from './airport.ts';

// ---- what the tower hears ----

/** `id`: the same report heard twice has the same id. `at`: when it was true. It may be heard later than that. */
type Heard = { id: number; at: number };
export type CommandKind = Command['kind'];
export type Trouble = 'sick' | 'engine' | 'fuel';

export type Report = Heard & (
  // the radio: never late, never twice
  | { kind: 'readback'; flight: string; command: CommandKind; runway?: Runway }
  | { kind: 'unable'; flight: string; command: CommandKind; runway?: Runway; reason: string }
  | { kind: 'not-ready'; flight: string; seconds: number; reason: 'crew' | 'slot' }
  | { kind: 'emergency'; flight: string; what: Trouble }
  | { kind: 'arrival'; flight: string; size: Size; hold: Hold; fuel: number }
  | { kind: 'departure'; flight: string; size: Size; slot?: [number, number] }
  | { kind: 'ready'; flight: string }
  | { kind: 'lost'; flight: string }
  | { kind: 'went-around'; flight: string; runway: Runway; reason: AroundReason }
  // the data line: can be late, can come twice
  | { kind: 'position'; flight: string; x: number; y: number; speed: number }
  | { kind: 'fuel'; flight: string; minutes: number }
  | { kind: 'in-hold'; flight: string; hold: Hold }
  | { kind: 'on-final'; flight: string; runway: Runway }
  | { kind: 'landed'; flight: string; runway: Runway }
  | { kind: 'stopped'; flight: string; runway: Runway; onCrossing: boolean }
  | { kind: 'vacated'; flight: string; runway: Runway }
  | { kind: 'at-line'; flight: string; runway: Runway }
  | { kind: 'new-slot'; flight: string; from: number }
  | { kind: 'rolling'; flight: string; runway: Runway }
  | { kind: 'airborne'; flight: string; runway: Runway }
  | { kind: 'wind'; from: number; knots: number }
  | { kind: 'runway'; strip: Strip; open: boolean; reason: string; seconds: number }
);

// ---- what the tower can say ----

export type Command =
  | { kind: 'approach'; flight: string; runway: Runway }   // leave the hold, fly to the final of this runway
  | { kind: 'land'; flight: string; runway: Runway }       // cleared to land
  | { kind: 'line'; flight: string; runway: Runway }       // taxi to the line of this runway
  | { kind: 'take-off'; flight: string; runway: Runway }   // enter the runway and go
  | { kind: 'go-around'; flight: string }                  // break off, back to the hold
  | { kind: 'cancel'; flight: string };                    // forget the last command

export interface Tower {
  /** Called for each report, in the second in which it reaches the tower. */
  hear(report: Report): void;
  /** Called once a second, after the reports of that second. */
  tick(now: number): Command[];
}
/** What a tower file exports as its default: a new tower for a new day. */
export type MakeTower = () => Tower;

// ---- a day ----

export type AroundReason = 'told' | 'no-clearance' | 'not-free' | 'wind';
export type Flight = {
  id: string; size: Size; kind: 'arrival' | 'departure';
  at: number;                                         // first call
  hold?: Hold; fuel?: number;                         // arrivals: where, and minutes in the tanks at the first call
  burn?: number;                                      // minutes of fuel used in a minute; 1 if not given
  quiet?: boolean;                                    // the pilot never says that fuel is low
  emergency?: { what: 'sick' | 'engine'; after: number };
  silentAfter?: number;                               // the radio dies this long after the first call
  stops?: { where: 'crossing' | 'exit'; seconds: number }; // breaks down on the runway after landing
  slot?: [number, number];                            // departures: the roll must start in this window
  notReady?: number;                                  // departures: needs this long when it is first told to go
};
export type Day = {
  id: string; title: string; startsAt: string; seed: number;
  wind: (Wind & { at: number })[];
  closures: { strip: Strip; at: number; seconds: number; reason: string }[];
  radio: { lost: number; wrongRunway: number; wrongPlane: number };  // chances, 0 to 1
  line: { late: number; twice: number };
  flights: Flight[];
};

// ---- the record ----

export type LogEvent = { t: number } & (
  | { kind: 'called' | 'silent' | 'ran-dry' | 'slot-missed' | 'leaves-hold' | 'in-hold'; flight: string; x: number; y: number; fuel: number | null }
  | { kind: 'emergency'; flight: string; what: Trouble; fuel: number }
  | { kind: 'on-final' | 'at-line' | 'enters' | 'rolls' | 'airborne' | 'crossing' | 'vacated'; flight: string; runway: Runway; x: number; y: number }
  | { kind: 'threshold'; flight: string; runway: Runway; x: number; y: number; fuel: number }
  | { kind: 'stopped'; flight: string; runway: Runway; onCrossing: boolean; x: number; y: number }
  | { kind: 'broke-off' | 'around'; flight: string; runway: Runway; reason: AroundReason; x: number; y: number } // early, or when the pilot decided
  | { kind: 'over'; flight: string; runway: Runway; reason: AroundReason; x: number; y: number }                 // over the threshold, going around
  | { kind: 'wind'; from: number; knots: number }
  | { kind: 'closed' | 'opened'; strip: Strip; reason: string }
  | { kind: 'said'; command: Command }
  | { kind: 'missed'; flight: string; command: Command }                                   // nobody heard it
  | { kind: 'misheard'; flight: string; by: string; command: Command; as: Command }        // by whom, and as what
  | { kind: 'heard'; report: Report }                                                      // all but the positions
);
export type Log = {
  day: Day; events: LogEvent[];
  /** Every 5 seconds, for each plane: time, x, y, minutes of fuel (-1 for departures). */
  tracks: Record<string, [number, number, number, number][]>;
  end: number;
  /** Planes that were neither down nor gone when the day was cut off. */
  unfinished: string[];
};
