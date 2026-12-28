import { freeSlots } from './availability.ts';
import * as bookings from './booking.ts';
import { Cache } from './cache.ts';
import { systemClock } from './clock.ts';
import type { Clock } from './clock.ts';
import { checkDoor } from './doors.ts';
import { HOUSES } from './houses.ts';
import { Locks, RANK, Sessions } from './locks.ts';
import { addMember } from './members.ts';
import { handleCardEvent } from './payments.ts';
import { sendReminders, unsureTexts } from './reminders.ts';
import { monthReport } from './report.ts';
import { DEFAULT_SETTINGS } from './settings.ts';
import type { Settings } from './settings.ts';
import { MemoryStore, newId } from './store.ts';
import type { Store } from './store.ts';
import { BookingError } from './types.ts';
import type { BookRequest, CardEvent, CardProvider, Ctx, DoorRequest, Fields } from './types.ts';
import type { House, LogLine, Member, MessageGateway, QuoteRequest } from './types.ts';

// The front of the whole thing. The web page and the door system only ever
// call what createApp hands out, see the list in the README.

export * from './audit.ts';
export * from './clock.ts';
export * from './report.ts';
export * from './settings.ts';
export * from './types.ts';
export { startJobs } from './jobs.ts';
export { MemoryStore } from './store.ts';
export type { Store } from './store.ts';

export interface AppOptions {
  provider: CardProvider;
  messages: MessageGateway;
  store?: Store;
  clock?: Clock;
  settings?: Partial<Settings>;
  /** Gets every log line. Without it nothing is logged. */
  log?: (line: LogLine) => void;
}

export type App = ReturnType<typeof createApp>;

export function createApp(options: AppOptions) {
  const settings: Settings = { ...DEFAULT_SETTINGS, ...options.settings };
  const clock = options.clock ?? systemClock;
  const write = options.log ?? (() => {});
  const sessions = new Sessions(settings.sessions, settings.sessionWait);
  const locks = new Locks();
  const shared: Omit<Ctx, 'log' | 'outside' | 'locks'> = {
    store: options.store ?? new MemoryStore(),
    clock,
    provider: options.provider,
    messages: options.messages,
    settings,
    days: new Cache(clock, settings.slotsKeptFor),
  };

  /**
   * Every call goes through here. It gets a request id and a database
   * session, and leaves one line in the log when it is over: `wait` is the
   * time in line for a session, `ms` the whole time.
   */
  async function run<T>(
    caller: 'web' | 'door' | 'card' | 'job',
    op: string,
    about: Fields,
    work: (ctx: Ctx) => Promise<T>,
    tell: (result: T) => Fields | null = () => ({}),
  ): Promise<T> {
    const req = newId(caller);
    const came = clock.now();
    let began: number | null = null;
    let out = 0;

    const log: Ctx['log'] = (level, what, fields = {}) =>
      write({ t: new Date(clock.now()).toISOString(), level, req, op: what, ...fields });
    // `out` is the part of `ms` without a session: waiting for somebody else, or for a turn.
    const times = () => ({ wait: (began ?? clock.now()) - came, ms: clock.now() - came, ...(out && { out }) });

    try {
      const result = await sessions.use((leave) => {
        began = clock.now();
        const outside: Ctx['outside'] = async (wait) => {
          const left = clock.now();
          try {
            return await leave(wait);
          } finally {
            out += clock.now() - left;
          }
        };
        const inLine = { run: <R>(key: string, job: () => Promise<R>) => locks.run(key, job, outside) };
        return work({ ...shared, log, outside, locks: inLine });
      }, caller === 'door' ? RANK.door : RANK.other);
      const told = tell(result);
      log(told ? 'info' : 'debug', op, { ...about, ...told, ...times() });
      return result;
    } catch (err) {
      // "taken" or "closed" is an answer, not a failure
      const answer = err instanceof BookingError && err.code !== 'store-busy';
      const msg = answer ? err.code : err instanceof Error ? err.message : String(err);
      log(answer ? 'info' : 'error', op, { ...about, msg, ...times() });
      throw err;
    }
  }

  /** A job never meets itself. Whoever calls it while it is running gets the answer of that round. */
  const running = new Map<string, Promise<unknown>>();
  function once<T>(name: string, job: () => Promise<T>): Promise<T> {
    const now = running.get(name) as Promise<T> | undefined;
    if (now) return now;
    const mine = job().finally(() => running.delete(name));
    running.set(name, mine);
    return mine;
  }

  return {
    settings,

    // --- web page ---
    listHouses: (): House[] => structuredClone([...HOUSES]),

    freeSlots: (room: string, day: string) =>
      run('web', 'freeSlots', { room, day }, (ctx) => freeSlots(ctx, room, day)),

    quote: (request: QuoteRequest) => {
      const { roomId: room, start } = request;
      return run('web', 'quote', { room, start }, (ctx) => bookings.quote(ctx, request));
    },

    book: (request: BookRequest) => {
      const { roomId: room, start } = request;
      const work = (ctx: Ctx) => bookings.book(ctx, request);
      return run('web', 'book', { room, start }, work, (made) => ({ booking: made.id }));
    },

    getBooking: (booking: string) =>
      run('web', 'getBooking', { booking }, (ctx) => bookings.getBooking(ctx, booking)),

    moveBooking: (booking: string, to: { roomId: string; start: string }) => {
      const about = { booking, room: to.roomId, start: to.start };
      return run('web', 'moveBooking', about, (ctx) => bookings.moveBooking(ctx, booking, to));
    },

    cancelBooking: (id: string, by: 'band' | 'house') =>
      run('web', 'cancelBooking', { booking: id, by }, (c) => bookings.cancelBooking(c, id, by)),

    addMember: (person: Omit<Member, 'id'>) =>
      run('web', 'addMember', { plan: person.plan }, (ctx) => addMember(ctx, person)),

    monthReport: (month: string) =>
      run('web', 'monthReport', { month }, (ctx) => monthReport(ctx, month)),

    /** The web page passes on what the card provider sends. */
    cardEvent: (event: CardEvent) => {
      const { id, delivery, type, reference: booking } = event;
      const about = { event: id, delivery, type, booking };
      return run('card', 'cardEvent', about, (ctx) => handleCardEvent(ctx, event));
    },

    // --- door system ---
    checkDoor: (request: DoorRequest) => {
      const about = { house: request.houseId, door: request.door };
      return run('door', 'checkDoor', about, (ctx) => checkDoor(ctx, request), (answer) =>
        answer.open ? { open: true } : { open: false, reason: answer.reason },
      );
    },

    // --- timers, see jobs.ts ---
    releaseHolds: () =>
      once('releaseHolds', () =>
        run('job', 'releaseHolds', {}, bookings.releaseHolds, (n) => (n ? { released: n } : null)),
      ),

    runReminders: () =>
      once('runReminders', () =>
        run('job', 'runReminders', {}, sendReminders, (done) => (done.due ? { ...done } : null)),
      ),

    retryRefunds: () =>
      once('retryRefunds', () =>
        run('job', 'retryRefunds', {}, bookings.retryRefunds, (n) => (n ? { sent: n } : null)),
      ),

    /** New: who comes on that day, with codes. For the list on paper, in case the doors fail. */
    dayList: (house: string, day: string) =>
      run('web', 'dayList', { house, day }, (ctx) => bookings.dayList(ctx, house, day)),

    /** New: bands that may not have got their text. Somebody should call them. */
    unsureTexts: () => run('web', 'unsureTexts', {}, unsureTexts),

    /** For the metrics, once a minute. Does not need a session. */
    health: () => sessions.count(),
  };
}
