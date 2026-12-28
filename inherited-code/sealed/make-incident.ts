// Writes incident/log.ndjson and incident/metrics.csv.
//
//   node make-incident.ts <code folder> <output folder>
//
// It runs the real code of that folder through four hours of virtual time:
// a Friday evening from 18:00 to 22:00 with bands at the doors, visitors on
// the web page, a card provider that repeats events, and a text gateway that
// stops answering at 18:27. Every log line comes from the code itself, apart
// from the two lines of the server start.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [codeDir = '', outDir = ''] = process.argv.slice(2);
if (!codeDir || !outDir) throw new Error('node make-incident.ts <code folder> <output folder>');

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;
const house = (local: string): number => Date.parse(`${local}-06:00`);

const BEGIN = house('2026-11-20T18:00:00');
const END = house('2026-11-20T22:00:00');
const GATEWAY_STOPS = house('2026-11-20T18:27:20');
const GATEWAY_BACK = house('2026-11-20T21:38:10');
const PROVIDER_LATE = house('2026-11-20T18:50:00');
const PROVIDER_FINE = house('2026-11-20T21:36:00');
const RESTART = house('2026-11-20T20:31:05');
const EVENTS_OFF = house('2026-11-20T20:50:00');
const EVENTS_ON = house('2026-11-20T21:00:00');

// ---------------------------------------------------------------------------
// Chance, always the same one
// ---------------------------------------------------------------------------

let seed = 20261120;
function chance(): number {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
const between = (low: number, high: number): number => low + chance() * (high - low);
const whole = (low: number, high: number): number => Math.floor(between(low, high + 1));
const pick = <T>(list: readonly T[]): T => list[Math.floor(chance() * list.length)] as T;

Object.defineProperty(globalThis.crypto, 'getRandomValues', {
  value: (bytes: Uint8Array) => {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = whole(0, 255);
    return bytes;
  },
});

// ---------------------------------------------------------------------------
// Virtual time. Timers that the code sets belong to the server process and
// die with it at the restart, `later` belongs to the world outside.
// ---------------------------------------------------------------------------

interface Timer {
  at: number;
  order: number;
  work: () => void;
  every: number | null;
  inServer: boolean;
}

const breathe = globalThis.setImmediate;
let now = BEGIN - 47 * MINUTE + 17 * SECOND;
let order = 0;
let timers: Timer[] = [];

function add(ms: number, work: () => void, every: number | null, inServer: boolean): Timer {
  order += 1;
  const timer = { at: now + Math.max(0, Math.round(ms)), order, work, every, inServer };
  timers.push(timer);
  return timer;
}
const later = (ms: number, work: () => void): Timer => add(ms, work, null, false);
const at = (moment: number, work: () => void): Timer => later(moment - now, work);
const remove = (timer: unknown): void => {
  timers = timers.filter((other) => other !== timer);
};
const wait = (ms: number): Promise<void> => new Promise((done) => later(ms, done));

const world = globalThis as any;
world.setTimeout = (work: () => void, ms = 0) => add(ms, work, null, true);
world.setInterval = (work: () => void, ms = 0) => add(ms, work, ms, true);
world.clearTimeout = remove;
world.clearInterval = remove;
const inServer = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));

async function runUntil(moment: number): Promise<void> {
  for (;;) {
    let next: Timer | undefined;
    for (const t of timers) {
      if (!next || t.at < next.at || (t.at === next.at && t.order < next.order)) next = t;
    }
    if (!next || next.at > moment) break;
    now = next.at;
    if (next.every === null) remove(next);
    else next.at += next.every;
    next.work();
    await new Promise((done) => breathe(done));
  }
  now = moment;
}

// ---------------------------------------------------------------------------
// The server
// ---------------------------------------------------------------------------

const code: any = await import(pathToFileURL(join(resolve(codeDir), 'src/index.ts')).href);
const clock = { now: () => now };
const lines: any[] = [];
const databaseTimes: { at: number; ms: number }[] = [];

const memory = new code.MemoryStore();
/** The database is a few milliseconds away, all night long. */
const store = new Proxy(memory, {
  get(target, name) {
    const value = Reflect.get(target, name, target);
    if (typeof value !== 'function') return value;
    return async (...args: unknown[]) => {
      const ms = whole(4, 19);
      databaseTimes.push({ at: now, ms });
      await inServer(ms);
      return value.apply(target, args);
    };
  },
});

const textsReceived = new Map<string, number>();
const textTimes: string[] = [];
const messages = {
  async send(phone: string): Promise<void> {
    const count = () => {
      const times = (textsReceived.get(phone) ?? 0) + 1;
      textsReceived.set(phone, times);
      textTimes.push(`${new Date(now - 6 * HOUR).toISOString().slice(11, 16)} ${phone} no. ${times}`);
    };
    if (now < GATEWAY_STOPS || now >= GATEWAY_BACK) {
      await inServer(between(280, 900));
      count();
      return;
    }
    const luck = chance();
    if (luck < 0.012) {
      await inServer(between(11 * SECOND, 27 * SECOND));
      count();
      return;
    }
    // it takes the text and never says so, and some of them do arrive
    if (luck < 0.075) later(between(20 * SECOND, 90 * SECOND), count);
    await new Promise(() => {});
  },
};

const provider = {
  async createPayment(order: any) {
    await inServer(between(210, 640));
    return { payUrl: `https://pay.example/${order.reference}` };
  },
  async refund(order: any) {
    await inServer(between(240, 700));
    later(between(4 * SECOND, 20 * SECOND), () =>
      sendEvent('refund.succeeded', order.reference, order.amountCents),
    );
  },
};

let app: any;
let stopJobs = (): void => {};
function startServer(): void {
  app = code.createApp({
    provider,
    messages,
    store,
    clock,
    log: (line: any) => {
      if (line.level !== 'debug') lines.push(line);
    },
  });
  stopJobs = code.startJobs(app);
}
function serverLine(op: string, more: object = {}): void {
  lines.push({ t: new Date(now).toISOString(), level: 'info', req: 'server', op, ...more });
}

/** What a caller outside sees: an answer, an error, or nothing for too long. */
async function call<T>(patience: number, ask: () => Promise<T>): Promise<T | 'error' | 'no answer'> {
  if (!app) return 'error';
  let timer: Timer | null = null;
  const tooLong = new Promise<'no answer'>((done) => {
    timer = later(patience, () => done('no answer'));
  });
  const answer = await Promise.race([
    ask().catch((err: any) => (err?.code === 'store-busy' ? ('error' as const) : Promise.reject(err))),
    tooLong,
  ]);
  remove(timer);
  return answer;
}

// ---------------------------------------------------------------------------
// The card provider's events
// ---------------------------------------------------------------------------

function hex(length: number): string {
  return Array.from({ length }, () => whole(0, 15).toString(16)).join('');
}

function sendEvent(type: string, reference: string, amountCents: number): void {
  const event = { id: `evt-${hex(8)}`, type, reference, amountCents, at: now };
  const again = [45, 90, 180, 300, 600, 900].map((s) => s * SECOND);
  const deliver = async (): Promise<void> => {
    const off = now >= EVENTS_OFF && now < EVENTS_ON;
    const answer = off
      ? 'error'
      : await call(10 * SECOND, () => app.cardEvent({ ...event, delivery: `dlv-${hex(8)}` }));
    if (answer !== 'error' && answer !== 'no answer') return;
    const pause = again.shift();
    if (pause !== undefined) later(pause * between(0.9, 1.15), () => void deliver());
  };
  const late = now >= PROVIDER_LATE && now < PROVIDER_FINE;
  later(late ? between(35, 170) * SECOND : between(0.8, 4) * SECOND, () => void deliver());
}

// ---------------------------------------------------------------------------
// Bookings that were there before
// ---------------------------------------------------------------------------

interface Slot {
  room: string;
  start: number;
  minutes: number;
}
const roomIds: string[] = code
  .createApp({ provider, messages })
  .listHouses()
  .flatMap((h: any) => h.rooms.map((r: any) => r.id));

const taken: Slot[] = [];
function findRoom(start: number, minutes: number): string | null {
  const free = roomIds.filter(
    (room) =>
      !taken.some(
        (t) => t.room === room && t.start < start + minutes * MINUTE && t.start + t.minutes * MINUTE > start,
      ),
  );
  return free.length > 0 ? pick(free) : null;
}

let phones = 0;
async function seedBooking(start: number, minutes: number, reminded: boolean): Promise<any> {
  const room = findRoom(start, minutes);
  if (!room) throw new Error('no room left');
  taken.push({ room, start, minutes });
  phones += 1;
  const digits = '12346789';
  const booking = {
    id: `b-${hex(8)}`,
    houseId: room.split('-')[0],
    roomId: room,
    start,
    end: start + minutes * MINUTE,
    firstStart: start,
    band: `Band ${phones}`,
    phone: `555-01${String(phones).padStart(2, '0')}`,
    memberId: null,
    status: 'paid',
    priceCents: 5280,
    paidCents: 5280,
    createdAt: start - between(4, 20) * 24 * HOUR,
    holdUntil: 0,
    doorCode: Array.from({ length: 5 }, () => digits[whole(0, 7)]).join(''),
    remindedAt: reminded ? start - 24 * HOUR : null,
    refund: null,
  };
  await memory.putBooking(booking);
  return booking;
}

const friday = (time: string): number => house(`2026-11-20T${time}:00`);
const saturday = (time: string): number => house(`2026-11-21T${time}:00`);
const repeat = (time: string, count: number): string[] => Array.from({ length: count }, () => time);

const tonight = [
  ...repeat('17:00', 2),
  ...repeat('18:00', 5),
  ...repeat('18:30', 1),
  ...repeat('19:00', 6),
  ...repeat('19:30', 1),
  ...repeat('20:00', 4),
  ...repeat('20:30', 2),
  ...repeat('21:00', 4),
];
const tomorrow = [
  ...repeat('18:00', 4),
  ...repeat('18:30', 2),
  ...repeat('19:00', 6),
  ...repeat('19:30', 1),
  ...repeat('20:00', 4),
  ...repeat('20:30', 2),
  ...repeat('21:00', 3),
  ...repeat('21:30', 1),
];

// ---------------------------------------------------------------------------
// People
// ---------------------------------------------------------------------------

/** What the bands went through, for the messages of that night. */
const doorStories: { house: string; start: string; arrived: string; minutes: number }[] = [];

async function personAtDoor(booking: any, arrive: number): Promise<void> {
  const came = now;
  for (const door of ['front', booking.roomId]) {
    for (let tries = 0; ; tries += 1) {
      // The door system gives up after five seconds and shows red.
      const answer: any = await call(5 * SECOND, () =>
        app.checkDoor({ houseId: booking.houseId, door, code: booking.doorCode }),
      );
      if (answer.open) break;
      if (now > arrive + 25 * MINUTE) return;
      const early = answer.reason === 'too-early';
      await wait((early ? between(60, 170) : between(9, 40 + tries * 14)) * SECOND);
    }
    await wait(between(12, 45) * SECOND);
  }
  const waited = Math.round((now - Math.max(came, booking.start)) / MINUTE);
  if (waited >= 4) {
    const clockTime = (t: number) => new Date(t - 6 * HOUR).toISOString().slice(11, 16);
    doorStories.push({
      house: booking.houseId,
      start: clockTime(booking.start),
      arrived: clockTime(came),
      minutes: waited,
    });
  }
}

const stuckPayments: { booking: string; paidAt: string; seenAt: string }[] = [];

async function visitor(): Promise<void> {
  const patient = chance() < 0.65;
  /** Asks the page, and presses reload a time or two when it fails. */
  const page = async (ask: () => Promise<any>): Promise<any> => {
    for (let tries = 0; ; tries += 1) {
      const answer = await call(15 * SECOND, ask);
      if (answer !== 'error' && answer !== 'no answer') return answer;
      if (tries >= (patient ? 2 : 0)) return null;
      await wait(between(4, 20) * SECOND);
    }
  };

  const ahead = whole(1, 13);
  const day = new Date(BEGIN - 6 * HOUR + ahead * 24 * HOUR).toISOString().slice(0, 10);
  const looks = whole(1, 3);
  let slot: { room: string; start: string } | null = null;
  for (let i = 0; i < looks; i += 1) {
    const room = pick(roomIds);
    const slots: string[] | null = await page(() => app.freeSlots(room, day));
    if (!slots) return;
    if (slots.length > 0) slot = { room, start: pick(slots) };
    await wait(between(6, 40) * SECOND);
  }
  if (!slot || chance() < 0.35) return;
  const minutes = pick([60, 120, 120, 180]);
  const request = { roomId: slot.room, start: slot.start, minutes };
  if (!(await page(() => app.quote(request)))) return;
  await wait(between(8, 50) * SECOND);
  if (chance() < 0.55) return;

  phones = phones >= 98 ? 1 : phones + 1;
  const phone = `555-01${String(phones).padStart(2, '0')}`;
  let made: any;
  try {
    made = await page(() => app.book({ ...request, band: 'Somebody', phone }));
  } catch {
    return; // closed or taken
  }
  if (!made) return;
  await wait(between(35, 170) * SECOND);
  if (chance() < 0.14) return; // thought better of it
  if (chance() < 0.08) {
    sendEvent('payment.failed', made.id, made.priceCents);
    await wait(between(30, 80) * SECOND);
  }
  sendEvent('payment.succeeded', made.id, made.priceCents);
  const paidAt = now;
  for (let looksAgain = 0; looksAgain < 6; looksAgain += 1) {
    await wait(between(6, 15) * SECOND * (1 + looksAgain * 2));
    const booking: any = await call(15 * SECOND, () => app.getBooking(made.id));
    if (booking?.status === 'paid') {
      if (now - paidAt > 4 * MINUTE) {
        stuckPayments.push({
          booking: made.id,
          paidAt: new Date(paidAt).toISOString(),
          seenAt: new Date(now).toISOString(),
        });
      }
      return;
    }
  }
}

async function canceler(booking: any): Promise<void> {
  if (!(await call(15 * SECOND, () => app.getBooking(booking.id)))) return;
  await wait(20 * SECOND);
  await call(15 * SECOND, () => app.cancelBooking(booking.id, 'band'));
}

// ---------------------------------------------------------------------------
// The evening
// ---------------------------------------------------------------------------

const metrics = new Map<number, { used: number; waiting: number }>();
function sample(): void {
  if (app && now >= BEGIN) {
    const { sessionsUsed, sessionsWaiting } = app.health();
    const minute = Math.floor(now / MINUTE);
    const seen = metrics.get(minute) ?? { used: 0, waiting: 0 };
    seen.used = Math.max(seen.used, sessionsUsed);
    seen.waiting = Math.max(seen.waiting, sessionsWaiting);
    metrics.set(minute, seen);
  }
  later(2 * SECOND, sample);
}

for (const time of tonight) {
  const booking = await seedBooking(friday(time), pick([120, 120, 90]), true);
  if (booking.start < friday('18:00')) continue;
  const people = whole(1, 3);
  for (let i = 0; i < people; i += 1) {
    const arrive = booking.start + between(-6, 7) * MINUTE;
    at(arrive, () => void personAtDoor(booking, arrive));
  }
  // somebody goes out for air
  if (chance() < 0.6) {
    const back = booking.start + between(30, 80) * MINUTE;
    at(back, () => void personAtDoor(booking, back));
  }
}
for (const time of tomorrow) await seedBooking(saturday(time), 120, false);
for (let i = 0; i < 3; i += 1) {
  const start = house(`2026-11-2${5 + i}T19:00:00`);
  const booking = await seedBooking(start, 120, false);
  at(pick([friday('18:12'), friday('18:47'), friday('21:47')]) + i * 9 * MINUTE, () => void canceler(booking));
}

for (let t = BEGIN - 5 * MINUTE; t < END; t += (HOUR / 27) * -Math.log(1 - chance())) {
  at(t, () => void visitor());
}

startServer();
sample();
await runUntil(RESTART);
serverLine('stop');
app = null;
stopJobs();
timers = timers.filter((timer) => !timer.inServer);
await runUntil(RESTART + 14 * SECOND);
startServer();
serverLine('start', { sessions: app.settings.sessions });
await runUntil(END);

// ---------------------------------------------------------------------------
// Writing it down
// ---------------------------------------------------------------------------

const kept = lines.filter((line) => Date.parse(line.t) >= BEGIN);
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'log.ndjson'), kept.map((line) => `${JSON.stringify(line)}\n`).join(''));

const columns = [
  'minute',
  'web_calls',
  'web_errors',
  'door_calls',
  'door_errors',
  'card_calls',
  'card_errors',
  'job_errors',
  'p50_ms',
  'p95_ms',
  'db_ms_avg',
  'sessions_used_max',
  'sessions_waiting_max',
  'texts_ok',
  'cpu_pct',
];
const rows = [columns.join(',')];
for (let t = BEGIN; t < END; t += MINUTE) {
  const here = kept.filter((line) => Date.parse(line.t) >= t && Date.parse(line.t) < t + MINUTE);
  const calls = (caller: string) =>
    here.filter((line) => line.req.startsWith(`${caller}-`) && line.wait !== undefined);
  const errors = (caller: string) => calls(caller).filter((line) => line.level === 'error').length;
  const times = [...calls('web'), ...calls('door'), ...calls('card')]
    .map((line) => line.ms as number)
    .sort((a, b) => a - b);
  const quantile = (q: number) =>
    times.length === 0 ? '' : times[Math.min(times.length - 1, Math.floor(q * times.length))];
  const database = databaseTimes.filter((d) => d.at >= t && d.at < t + MINUTE).map((d) => d.ms);
  const average =
    database.length === 0 ? '' : (database.reduce((a, b) => a + b, 0) / database.length).toFixed(1);
  const sessions = metrics.get(Math.floor(t / MINUTE)) ?? { used: 0, waiting: 0 };
  rows.push(
    [
      new Date(t).toISOString().slice(0, 16) + 'Z',
      calls('web').length,
      errors('web'),
      calls('door').length,
      errors('door'),
      calls('card').length,
      errors('card'),
      errors('job'),
      quantile(0.5),
      quantile(0.95),
      average,
      sessions.used,
      sessions.waiting,
      here.filter((line) => line.op === 'text').length,
      (3 + calls('web').length * 0.35 + between(0, 2.4)).toFixed(1),
    ].join(','),
  );
}
writeFileSync(join(outDir, 'metrics.csv'), `${rows.join('\n')}\n`);

const repeated = [...textsReceived.values()].filter((n) => n > 1).sort((a, b) => b - a);
process.stdout.write(
  `${JSON.stringify(
    {
      lines: kept.length,
      errors: kept.filter((line) => line.level === 'error').length,
      byOp: Object.fromEntries(
        [...new Set(kept.map((l) => l.op))].map((op) => [op, kept.filter((l) => l.op === op).length]),
      ),
      doorStories,
      stuckPayments,
      repeatedTexts: repeated,
      textTimes,
    },
    null,
    1,
  )}\n`,
);
process.exit(0);
