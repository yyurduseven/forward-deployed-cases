// Every word that goes back and forth between the floor and the steering, a day, and the record of a day.

export type Cell = readonly [x: number, y: number];
export type Facing = 'N' | 'E' | 'S' | 'W';

// ---- the building ----

export type FloorMap = {
  name: string;
  width: number;
  height: number;
  /** One text per row, one letter per cell: # wall, . aisle, S shelf place with a shelf, s shelf place without, P packing table, C charging place. */
  rows: readonly string[];
};

export type Shelf = { id: string; x: number; y: number };
export type Table = { id: string; x: number; y: number };
export type RobotStart = { id: string; x: number; y: number; facing: Facing; battery: number };

/** What the steering knows before the first step. */
export type Start = {
  map: FloorMap;
  robots: readonly RobotStart[];
  shelves: readonly Shelf[];
  tables: readonly Table[];
  /** The number of steps of this day. */
  steps: number;
};

export type Order = { id: string; shelf: string; table: string; due: number };

// ---- what the steering says ----

export type Command =
  /** Drive over these cells, one after the other. 1 to 8 cells, each next to the one before. */
  | { kind: 'go'; robot: string; n: number; cells: readonly Cell[] }
  | { kind: 'lift'; robot: string; n: number }
  | { kind: 'put'; robot: string; n: number }
  /** Forget everything on the list that has not begun. */
  | { kind: 'stop'; robot: string; n: number }
  /** Ask a person to look at a robot, or at a blocked cell. Not by radio, never lost. */
  | { kind: 'call'; robot: string }
  | { kind: 'call'; cell: Cell }
  /** Tell the people that this order will not be packed. Not by radio, never lost. */
  | { kind: 'cannot'; order: string; why: string };

export type RobotCommand = Extract<Command, { n: number }>;

// ---- what the steering hears ----

export type Refusal =
  /** A number is missing: an earlier command was not heard. */
  | 'gap'
  /** This number was heard before. */
  | 'old'
  /** The first cell is not next to the cell where the list ends. */
  | 'not-next'
  | 'wall'
  /** The list would get longer than 12. */
  | 'full'
  /** Lift without a shelf there, or with one on its back. Put without a shelf on its back. */
  | 'no-shelf'
  /** Put somewhere else than on a free shelf place. */
  | 'no-place';

/** `broken` is only in the record. A broken robot does not say so. */
export type Doing = 'stands' | 'drives' | 'turns' | 'lifts' | 'puts' | 'charges' | 'blocked' | 'broken';

export type Report =
  /** A robot says how it is. `at` is the step in which this was true. */
  | {
      kind: 'robot'; at: number; robot: string; x: number; y: number; facing: Facing;
      shelf: string | null; battery: number; doing: Doing;
      /** The number of the last command that it took. */
      heard: number;
      /** How many things are still on its list. */
      left: number;
    }
  /** It heard a command and does not take it. Its list stays as it was. */
  | { kind: 'refused'; at: number; robot: string; n: number; why: Refusal; heard: number }
  /** It stands before this cell, wants to drive in, and something is there. */
  | { kind: 'blocked'; at: number; robot: string; x: number; y: number }
  | { kind: 'order'; at: number; order: Order }
  | { kind: 'packed'; at: number; order: string; table: string }
  /** A person says that these cells are closed, or free again. */
  | { kind: 'closed'; at: number; cells: readonly Cell[]; why: string }
  | { kind: 'free'; at: number; cells: readonly Cell[] }
  /** A person came to look at a robot. `shelf` is the shelf that now stands alone in cell x, y. */
  | { kind: 'visit'; at: number; robot: string; found: 'restarted' | 'taken-away' | 'nothing'; x: number; y: number; shelf: string | null }
  /** A person came to look at a cell. */
  | { kind: 'visit-cell'; at: number; x: number; y: number; found: 'cleared' | 'stays' | 'nothing' };

/** Called once after every step, with the reports that arrived in it. What it returns reaches the robots in the next step. */
export type Steering = (now: number, reports: readonly Report[]) => readonly Command[];
export type MakeSteering = (start: Start) => Steering;

// ---- a day ----

/** Begins at `step`, or, if `entered` is there, as soon as a robot has driven into that cell in this step or later. */
export type When = {
  step: number;
  entered?: Cell;
  /** Only a robot that carries a shelf counts. */
  carrying?: boolean;
};

export type Blockage = {
  what: 'box' | 'closed';
  why: string;
  cells: readonly Cell[];
  begins: When;
  /** How many steps it lasts. Without it, it lasts to the end of the day, unless it is a box and somebody is called. */
  lasts?: number;
  /** A person says so this many steps after the beginning. Without it, nobody says anything. */
  told?: number;
  /** A person also says so when it is free again. */
  toldFree?: boolean;
};

export type Breakdown = {
  /** Which robot. With `begins.entered` it can be left out: then it is the one that drives in. */
  robot?: string;
  begins: When;
  /** What the person who is called can do. */
  help: 'restart' | 'take-away';
};

export type Day = {
  id: string;
  title: string;
  /** Name of the file in maps/, without .txt */
  map: string;
  steps: number;
  seed: number;
  radio: {
    /** How many of 100 commands get lost. */
    lost: number;
    /** How many of 100 reports come one step late, and how many two steps late. */
    late: readonly [one: number, two: number];
  };
  robots: readonly RobotStart[];
  orders: readonly (Order & { at: number })[];
  blockages: readonly Blockage[];
  breakdowns: readonly Breakdown[];
};

// ---- the record ----

/** What really happened, whether anybody heard of it or not. `t` is the step. */
export type FloorEvent =
  | { t: number; kind: 'order'; order: Order }
  | { t: number; kind: 'packed'; order: string; table: string; shelf: string; late: number }
  | { t: number; kind: 'lifted' | 'put'; robot: string; shelf: string; x: number; y: number }
  | { t: number; kind: 'crash'; how: 'one-cell' | 'swap' | 'shelf'; robots: readonly string[]; x: number; y: number }
  | { t: number; kind: 'flat' | 'broke'; robot: string; x: number; y: number }
  | { t: number; kind: 'restarted' | 'taken-away'; robot: string; shelf: string | null; x: number; y: number }
  | { t: number; kind: 'cell-blocked' | 'cell-free'; x: number; y: number; why: string }
  | { t: number; kind: 'said'; command: Command; lost: boolean }
  | { t: number; kind: 'refused'; robot: string; n: number; why: Refusal }
  | { t: number; kind: 'visit-in-vain'; robot?: string; cell?: Cell };

/** A robot at the end of a step. A new row only when something changed. The last field is the shelf on its back. */
export type TrackRow = [t: number, x: number, y: number, facing: Facing, battery: number, doing: Doing, shelf: string | null];

export type DayRecord = {
  day: Day;
  map: FloorMap;
  /** The last step. */
  end: number;
  events: FloorEvent[];
  tracks: Record<string, TrackRow[]>;
  /** Every report with the step in which it arrived. */
  reports: [t: number, report: Report][];
};
