// Plays one of the nights in jobs/ with a scheduler and prints the diary.
//   node world/try-night.ts <night> [scheduler file] [--speed 600] [--keep <folder>]
// It judges nothing: rules.md says what is right.
import { execFile, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { promisify } from 'node:util';
import { clockAt } from './clock.ts';
import type { DiaryLine, Listing, Night } from './types.ts';

const args = process.argv.slice(2);
const option = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args.splice(i, 2)[1]; };
const speed = Number(option('--speed') ?? 600), keep = option('--keep'), [name, file] = args;
const path = join(import.meta.dirname, 'jobs', `${name}.json`);
if (!name || !existsSync(path)) { console.error('node world/try-night.ts quiet-night|busy-night|clock-night [scheduler file] [--speed 600] [--keep <folder>]'); process.exit(2); }

const night = JSON.parse(readFileSync(path, 'utf8')) as Night, scheduler = resolve(file ?? join(import.meta.dirname, 'fridge.ts'));
const folder = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'wrenfield-')), data = join(folder, 'data'), diary = join(folder, 'diary.jsonl');
mkdirSync(data, { recursive: true });
const env = (clock: string): NodeJS.ProcessEnv => ({ ...process.env, HOUSE_DATA: data, HOUSE_DIARY: diary, HOUSE_ZONE: night.zone, HOUSE_SEED: night.seed, HOUSE_CLOCK: clock, HOUSE_HANDS: join(import.meta.dirname, 'hands') });
const tell = async (clock: string, ...words: string[]): Promise<string> => (await promisify(execFile)(process.execPath, [scheduler, ...words], { env: env(clock) })).stdout;
const hour = (moment: string): string => new Date(moment).toLocaleTimeString('en-US', { timeZone: night.zone, hourCycle: 'h23' });

// while the jobs are added, time stands almost still
for (const job of night.jobs) await tell(clockAt(night.from, 0.001), 'add', JSON.stringify(job));
const clock = clockAt(night.from, speed), long = (Date.parse(night.to) - Date.parse(night.from)) / speed;
console.log(`${night.title}, ${night.jobs.length} jobs, ${speed} times as fast, over in ${Math.round(long / 1000)} seconds`);
const run = spawn(process.execPath, [scheduler, 'run'], { env: env(clock), stdio: ['ignore', 'ignore', 'inherit'] });

let shown = 0;
const show = (): void => {
  const lines = existsSync(diary) ? readFileSync(diary, 'utf8').split('\n').filter(Boolean) : [];
  for (const line of lines.slice(shown)) { const d = JSON.parse(line) as DiaryLine; console.log(`${hour(d.at)}  ${d.machine.padEnd(10)}${d.args.join(' ')}${d.for ? `  (for ${hour(d.for)})` : ''}`); }
  shown = lines.length;
};
const timer = setInterval(show, 200);
await new Promise(done => setTimeout(done, long));
clearInterval(timer); show();
const list = JSON.parse(await tell(clock, 'list')) as Listing, count = (state: string): number => list.runs.filter(r => r.state === state).length;
run.kill('SIGKILL');
console.log(`list: ${['waiting', 'working', 'done', 'missed', 'unsure'].map(s => `${count(s)} ${s}`).join(', ')}; ${list.questions.length} open questions. Everything is in ${folder}`);
