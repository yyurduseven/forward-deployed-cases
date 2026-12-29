// The bell by the bed. A program of its own: a scheduler that is dead cannot ring for its own death.
//   node src/bell.ts [seconds between two looks]          HOUSE_BELL=<program> is started with the words, instead of the beep
import { execFile, spawn } from 'node:child_process';
import { join } from 'node:path';
import { realMs } from '../world/clock.ts';

const every = Math.max(200, realMs(Number(process.argv[2] ?? 60) * 1000)), program = process.env['HOUSE_BELL'];
const ring = (text: string): void => { process.stdout.write(`\x07${text}\n`); if (program) spawn(program, [text], { stdio: 'ignore' }).on('error', () => {}).unref(); };
const look = (): void => {
  execFile(process.execPath, [join(import.meta.dirname, 'schedule.ts'), 'list'], { maxBuffer: 1 << 28, timeout: 30_000 }, (error, out) => {
    let bell: { text: string }[] | null = null; try { bell = (JSON.parse(out) as { bell: { text: string }[] }).bell; } catch { /* said below */ }
    if (error || !bell) ring('The list cannot be read. Take the paper'); else for (const b of bell) ring(b.text);
    setTimeout(look, every);
  });
};
look();
