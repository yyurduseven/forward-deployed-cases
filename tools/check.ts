// npm run check: types, tests, complete documents, and logs that add up. Runs on this computer, not in the cloud.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOG, parse, report } from './clock.ts';
import { bundle } from './demo.ts';

const root = join(import.meta.dirname, '..'), wrong: string[] = [];
const run = (cmd: string, ...args: string[]) => { if (spawnSync(cmd, args, { cwd: root, stdio: 'inherit' }).status !== 0) wrong.push([cmd, ...args].join(' ')); };

run('npx', 'tsc', '--noEmit');
const cases = readdirSync(root, { withFileTypes: true }).filter(d => d.isDirectory() && existsSync(join(root, d.name, 'case.json'))).map(d => d.name);
run('node', '--test', '--test-reporter=dot', 'tools/*.test.ts', ...cases.map(c => `${c}/test/*.test.ts`));

for (const c of cases) {
  const log = parse(readFileSync(join(root, c, LOG), 'utf8')), r = report(log);
  if (r.open) wrong.push(`${c}: step ${r.open} is still open`);
  const counted = (JSON.parse(readFileSync(join(root, c, 'case.json'), 'utf8')) as { countedIn?: Record<string, number> }).countedIn ?? {};
  const docs = readdirSync(join(root, c, 'docs')).map(f => Number(f.slice(0, 2)));
  for (let step = 1; step <= 10; step++) {
    if (!docs.includes(step)) wrong.push(`${c}: step ${step} has no document`);
    const s = r.steps.find(x => x.step === step);
    // a step that was written inside another one says so in case.json. Nobody adds it to the log afterward
    if (!s) { if (!(String(step) in counted)) wrong.push(`${c}: step ${step} is not in the log`); }
    // work takes longer than this; the clock was switched after the work was done
    else if (s.workMs + s.waitMs < 5000 && !(String(step) in counted)) wrong.push(`${c}: step ${step} took ${s.workMs} ms, so the clock was switched too late`);
  }
  await bundle(join(root, c)).catch((e: Error) => wrong.push(`${c}: ${e.message}`));
}
for (const w of wrong) console.error('WRONG ', w);
console.log(wrong.length ? `${wrong.length} wrong` : `${cases.length} case${cases.length === 1 ? '' : 's'}, all fine`);
process.exitCode = wrong.length ? 1 : 0;
