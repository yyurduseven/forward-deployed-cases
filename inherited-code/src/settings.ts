// All of the numbers somebody may want to change one day. Times are in
// milliseconds, unless the name says minutes.
export const DEFAULT_SETTINGS = {
  zone: 'America/Chicago',

  // booking
  shortestMinutes: 60,
  longestMinutes: 8 * 60,
  stepMinutes: 30,
  holdFor: 15 * 60_000,
  moveUntil: 2 * 60 * 60_000,

  // doors
  codeLength: 5,
  doorEarly: 10 * 60_000,
  doorLate: 15 * 60_000,

  // reminders. It was 3 hours until May, Dee wants the day before.
  remindBefore: 24 * 60 * 60_000,
  // How long we wait for the gateway. No connection is held in the meantime.
  messageTimeout: 30_000,

  // How long we wait for the card provider. After that a refund stays open and is tried
  // again with the same key, which moves the money only once.
  cardTimeout: 30_000,

  // free slots on the web page
  slotsKeptFor: 30 * 60_000,

  // the database plan we pay for lets us have four sessions at a time
  sessions: 4,
  sessionWait: 8_000,

  // timers, see jobs.ts
  holdsEvery: 60_000,
  remindersEvery: 60_000,
  refundsEvery: 10 * 60_000,
};

export type Settings = Readonly<typeof DEFAULT_SETTINGS>;
