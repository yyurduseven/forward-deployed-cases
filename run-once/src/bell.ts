// The bell by the bed. A program of its own: a scheduler that is dead cannot ring for its own death.
//   node src/bell.ts [seconds between two looks]          HOUSE_BELL=<program> is started with the words, instead of the beep
import { execFile, spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { realMs } from '../world/clock.ts';

const every = Math.max(200, realMs(Number(process.argv[2] ?? 60) * 1000)), program = process.env['HOUSE_BELL'], diary = join(process.env['HOUSE_DATA'] ?? '.', 'diary.db'), schedule = join(import.meta.dirname, 'schedule.ts');
const ring = (text: string): void => { process.stdout.write(`\x07${text}\n`); if (program) spawn(program, [text], { stdio: 'ignore' }).on('error', () => {}).unref(); };
/** What had begun when we last rang. */ let known = '';
const look = (): void => {
  // Without this, a bell in the wrong folder would make an empty list there, and be silent for ever.
  if (!existsSync(diary)) { ring(`There is no list in ${diary}. Take the paper`); setTimeout(look, every); return; }
  execFile(process.execPath, [schedule, 'list'], { maxBuffer: 1 << 28, timeout: 30_000 }, (error, out) => {
    let bell: { since: string; text: string }[] | null = null; try { bell = (JSON.parse(out) as { bell: { since: string; text: string }[] }).bell; } catch { /* said below */ }
    if (error || !bell) ring('The list cannot be read. Take the paper'); else for (const b of bell) ring(b.text);
    const now = JSON.stringify(bell?.map(b => [b.since, b.text])), next = (): void => { setTimeout(look, every); };
    // Whoever says "heard" has heard what has rung, and nothing that begins a second later.
    if (bell?.length && now !== known) { known = now!; execFile(process.execPath, [schedule, 'rang'], { timeout: 30_000 }, next); } else next();
  });
};
look();
