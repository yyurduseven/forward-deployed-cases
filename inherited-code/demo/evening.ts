// Friday evening in small: the real code, a text gateway that does not answer, and a clock that runs 200 times faster.
// A minute takes 300 milliseconds. Used by the tests and by the screen.
import type { Lib } from './scenes.ts';

export const FASTER = 200;
export interface Tick { minute: number; used: number; waiting: number; door: 'green' | 'red'; texts: number }
/** `longest`: how many seconds of the evening one call kept a connection, at the most. */
export interface Evening { ticks: Tick[]; texts: Map<string, number>; red: number; doors: number; longest: number }

export interface Options {
  /** How long it lasts, in minutes of the evening. */ minutes: number;
  /** Bands that play tomorrow and are due for a text. */ due: number;
  /** From this minute on the gateway takes the text, delivers it, and never answers. */ slowFrom: number; slowTo: number;
  watch?: (t: Tick) => void; /** A call that is over: at which minute, and for how many seconds it had a connection. */ call?: (minute: number, seconds: number) => void; stop?: () => boolean;
}

const sleep = (ms: number) => new Promise<void>(r => setTimeout(r, ms));

export async function evening(lib: Lib, o: Options): Promise<Evening> {
  const scale = (ms: number) => ms / FASTER, minute = scale(60_000), began = performance.now();
  // At seven sharp. Before that, the old code keeps this door shut for another reason: the ten minutes.
  const start = Date.parse('2026-11-20T19:00:00-06:00'), passed = () => (performance.now() - began) / minute;
  let base = start;
  const clock = { now: () => base + passed() * 60_000 };
  const texts = new Map<string, number>(), ticks: Tick[] = [];
  const setup = lib.settableClock(start - 10 * 24 * 3600_000), store = new lib.MemoryStore();
  const provider = { createPayment: async (x: { reference: string }) => ({ payUrl: x.reference }), refund: async () => {} };
  // The bookings are made ten days before, with a clock that stands still.
  const desk = lib.createApp({ clock: setup, store, provider, messages: { send: async () => {} } });
  const rooms = ['canal-1', 'canal-2', 'canal-3', 'canal-4', 'canal-5', 'mill-1', 'mill-2', 'mill-3', 'mill-4', 'mill-5'];
  const book = async (roomId: string, when: string, band: string) => {
    const b = await desk.book({ roomId, start: when, minutes: 120, band, phone: '555-0142' });
    await desk.cardEvent({ id: `e-${b.id}`, delivery: `d-${b.id}`, type: 'payment.succeeded', reference: b.id, amountCents: b.priceCents, at: setup.now() });
    return (await desk.getBooking(b.id))!;
  };
  const tonight = await book('mill-3', '2026-11-20T19:00', 'Tonight');
  for (let i = 0; i < o.due; i++) await book(rooms[i % rooms.length]!, '2026-11-21T19:00', `Band ${i + 1}`);

  const settings = { messageTimeout: scale(30_000), sessionWait: scale(8_000) };
  base = start - passed() * 60_000;
  const zero = passed(), at = () => passed() - zero;
  let longest = 0;
  const app = lib.createApp({
    clock, store, settings, provider,
    log: l => {
      if (l['ms'] === undefined || l.op === 'text' || String(l['msg'] ?? '').startsWith('store busy')) return;
      const seconds = (Number(l['ms']) - Number(l['wait'] ?? 0) - Number(l['out'] ?? 0)) / 1000;
      longest = Math.max(longest, seconds); o.call?.(at(), seconds);
    },
    messages: { send: (_, text) => { const band = text.split(':')[0]!; texts.set(band, (texts.get(band) ?? 0) + 1); return at() >= o.slowFrom && at() < o.slowTo ? new Promise(() => {}) : sleep(1); } },
  });
  const timer = setInterval(() => void app.runReminders().catch(() => {}), minute);
  let red = 0, doors = 0;
  // Every twenty seconds somebody types the right code at Mill Yard.
  while (at() < o.minutes && !o.stop?.()) {
    const mine = at();
    let door: Tick['door'] = 'red';
    try { if ((await app.checkDoor({ houseId: 'mill', door: 'front', code: tonight.doorCode! })).open) door = 'green'; } catch { /* no free connection */ }
    doors++; if (door === 'red') red++;
    const h = app.health(), t = { minute: mine, used: h.sessionsUsed, waiting: h.sessionsWaiting, door, texts: Math.max(0, ...texts.values()) };
    ticks.push(t); o.watch?.(t);
    await sleep(Math.max(1, minute / 3 - (at() - mine) * minute));
  }
  clearInterval(timer);
  return { ticks, texts, red, doors, longest };
}
