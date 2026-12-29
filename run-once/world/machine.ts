// What all machines of the house have in common. The machines themselves are in hands/.
import { createHash } from 'node:crypto';
import { appendFileSync, closeSync, existsSync, mkdirSync, openSync } from 'node:fs';
import { join } from 'node:path';
import { now, realMs } from './clock.ts';
import type { DiaryLine } from './types.ts';

/** fine: does it, says so.  refuses: does not do it, says so.  breaks: ends without knowing.  hangs: never ends. */
export type Mood = { kind: 'fine' | 'refuses' | 'breaks' | 'hangs'; acts: boolean };
type Temper = { kind: 'refuses' | 'breaks' | 'hangs'; oneIn: number; acts: 'before' | 'after' | 'either' };

/** How often a machine is in a bad mood, and whether it has acted before the trouble starts. */
const TEMPERS: Record<string, Temper> = {
  dispenser: { kind: 'refuses', oneIn: 8, acts: 'before' },
  lamp: { kind: 'refuses', oneIn: 4, acts: 'before' },
  door: { kind: 'refuses', oneIn: 3, acts: 'before' },
  pump: { kind: 'hangs', oneIn: 4, acts: 'either' },
  feeder: { kind: 'breaks', oneIn: 4, acts: 'either' },
  text: { kind: 'breaks', oneIn: 5, acts: 'after' },
  invoice: { kind: 'breaks', oneIn: 4, acts: 'either' },
};
/** After so many bad tries for the same thing, a machine works. */
export const MOST_BAD_TRIES = 3;

/** A number from 0 to 1 that depends on nothing but the words. */
export const dice = (...words: (string | number)[]): number => createHash('sha256').update(JSON.stringify(words)).digest().readUInt32BE(0) / 2 ** 32;

/** The mood depends on the seed, on what is asked, for which time, and on how often that was asked before (`earlier`). Without a seed all is fine. */
export const mood = (seed: string, machine: string, args: string[], forTime: string, earlier: number): Mood => {
  const temper = TEMPERS[machine], words = [seed, machine, ...args, forTime, earlier];
  if (!temper || !seed || earlier >= MOST_BAD_TRIES || dice('mood', ...words) >= 1 / temper.oneIn) return { kind: 'fine', acts: true };
  return { kind: temper.kind, acts: temper.acts === 'after' || (temper.acts === 'either' && dice('acts', ...words) < 0.5) };
};

/** `Biscuit 3 --for 2027-03-13T13:00:00Z --key abc` */
export const readArgs = (argv: string[]): { args: string[]; forTime: string | null; key: string | null } => {
  const args = [...argv]; let forTime: string | null = null, key: string | null = null;
  for (;;) {
    const name = args.at(-2), value = args.at(-1);
    if (name === '--for' && value !== undefined && forTime === null) forTime = value;
    else if (name === '--key' && value !== undefined && key === null) key = value;
    else return { args, forTime, key };
    args.splice(-2);
  }
};

const diary = process.env['HOUSE_DIARY'] ?? '', memory = `${diary}.memory`;
/** Puts a name into the memory of the machines. False if it was there already. */
const remember = (...words: string[]): boolean => {
  mkdirSync(memory, { recursive: true });
  try { closeSync(openSync(join(memory, createHash('sha256').update(JSON.stringify(words)).digest('hex')), 'wx')); return true; } catch { return false; }
};
const knows = (...words: string[]): boolean => existsSync(join(memory, createHash('sha256').update(JSON.stringify(words)).digest('hex')));

const wait = (seconds: number): Promise<void> => new Promise(done => setTimeout(done, realMs(seconds * 1000)));
/** The scheduler that started us may be gone, and with it whoever reads what we say. We do our work anyway. */
for (const out of [process.stdout, process.stderr]) out.on('error', () => {});

export type Machine = {
  name: string;
  usage: string;
  /** Whether it understands these arguments. */
  fits: (args: string[]) => boolean;
  /** Seconds from the start until it acts, from and to. */
  acts: [number, number];
  /** Seconds from then until it answers. */
  answers: [number, number];
  /** Takes `--key` and does nothing if it has seen that key before. */
  keys?: boolean;
  /** Can be asked `asked <first argument> --for <moment>`. */
  canBeAsked?: boolean;
};

export const work = async (m: Machine): Promise<never> => {
  const { args, forTime, key } = readArgs(process.argv.slice(2)), planned = Date.parse(forTime ?? '');
  const say = (code: number, words: string | object): never => { console.log(typeof words === 'string' ? `${m.name}: ${words}` : JSON.stringify(words)); process.exit(code); };
  if (!diary) return say(2, 'HOUSE_DIARY is not set');
  if (forTime !== null && Number.isNaN(planned)) return say(2, `${forTime} is not a moment`);
  const about = forTime === null ? '' : new Date(planned).toISOString(); // however it was written
  if (m.canBeAsked && args[0] === 'asked' && args.length === 2) return say(0, { did: knows('did', m.name, args[1] ?? '', about) });
  if (!m.fits(args) || (key !== null && !m.keys)) return say(2, `usage: ${m.usage}`);

  let earlier = 0;
  while (!remember('try', m.name, ...args, about, String(earlier))) earlier++;
  const today = mood(process.env['HOUSE_SEED'] ?? '', m.name, args, about, earlier);
  const between = ([from, to]: [number, number], what: string): number => from + (to - from) * dice(what, process.env['HOUSE_SEED'] ?? '', m.name, ...args, about, earlier);

  await wait(between(m.acts, 'act'));
  if (today.acts) {
    if (key !== null && !remember('key', m.name, key)) return say(9, `I have seen the key ${key} before and did nothing`);
    const line: DiaryLine = { at: new Date(now()).toISOString(), machine: m.name, args, for: forTime, ...(key === null ? {} : { key }) };
    remember('did', m.name, args[0] ?? '', about);
    appendFileSync(diary, JSON.stringify(line) + '\n');
  }
  if (today.kind === 'refuses') return say(4, 'I did not do it');
  if (today.kind === 'hangs') {
    process.on('SIGTERM', () => {});
    await new Promise(done => setTimeout(done, 15 * 60_000)); // for good, but not on your computer
  }
  await wait(between(m.answers, 'answer'));
  if (today.kind !== 'fine') return say(7, 'something went wrong, and I cannot say whether I did it');
  return say(0, 'done');
};
