// The shapes that go in and out. contract.md says what they mean.

/** A date in the house, `2027-03-13`. */
export type HouseDate = string;
/** A time on the clock in the house, `07:00`, from 00:00 to 23:59. */
export type HouseTime = string;
/** A moment that means the same everywhere, `2027-03-13T13:00:00Z`. */
export type Moment = string;

export type When =
  | { on: HouseDate; at: HouseTime }
  | { every: 'day'; at: HouseTime }
  | { every: 'month'; day: number; at: HouseTime };

export type Job = {
  /** Small letters, digits and dashes, at most 40. */
  id: string;
  /** The name of a file in the folder of the machines, without `.ts`. */
  machine: string;
  /** Handed to the machine exactly as they are. */
  args: string[];
  when: When;
};

/** One time of one job. */
export type RunState = 'waiting' | 'working' | 'done' | 'missed' | 'unsure';
export type Run = { job: string; for: Moment; state: RunState };

export type Question = { id: string; job: string; for: Moment; since: Moment; text: string };

/** What `list` prints. */
export type Listing = {
  jobs: (Job & { next: Moment })[];
  runs: Run[];
  questions: Question[];
};

/** What `add`, `cancel` and `answer` print. */
export type Reply = { ok: true } | { error: string };

/** One line of the house diary, written by a machine when it has really acted. */
export type DiaryLine = { at: Moment; machine: string; args: string[]; for: Moment | null; key?: string };

/** A file in jobs/. */
export type Night = { title: string; zone: string; from: Moment; to: Moment; seed: string; jobs: Job[] };
