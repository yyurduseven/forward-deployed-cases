// Asks a solution the questions of the example and shows what is different.
//
//   node try-example.ts <solution.ts>
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Answer, No, Question } from './types.ts';

export type Example = { shows: string; question: Question; answer: Omit<Answer, 'words'> | Pick<No, 'no'> };
/** What is not as it should be, field by field. The words of an answer are up to the solution. */
export const differences = (want: object, got: object | null): string[] => {
  if (!got) return ['this is not JSON'];
  const same = (a: unknown, b: unknown): boolean => a === b || typeof a === 'object' && typeof b === 'object' && a !== null && b !== null && Object.keys({ ...a, ...b }).every(k => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
  return Object.entries(want).filter(([k, v]) => !same(v, (got as Record<string, unknown>)[k])).map(([k, v]) => `${k}: ${JSON.stringify(v)} is right, and not ${JSON.stringify((got as Record<string, unknown>)[k])}`);
};

if (process.argv[1] === import.meta.filename) {
  const solution = process.argv[2];
  if (!solution) { console.error('node try-example.ts <solution.ts>'); process.exit(2); }
  const folder = join(import.meta.dirname, 'example'), state = mkdtempSync(join(tmpdir(), 'gable-example-')), all = JSON.parse(readFileSync(join(folder, 'answers.json'), 'utf8')) as Example[];
  let right = 0;
  for (const { shows, question, answer } of all) {
    const run = spawnSync(process.execPath, [resolve(solution), 'ask', JSON.stringify(question)], { encoding: 'utf8', env: { ...process.env, GABLE_DATA: join(folder, 'data'), GABLE_STATE: state } });
    let got: object | null = null;
    try { got = JSON.parse(run.stdout) as object; } catch { /* it says so below */ }
    const wrong = differences(answer, got);
    if (!wrong.length) right++;
    console.log(`${wrong.length ? 'no ' : 'yes'}  ${shows}`);
    for (const w of wrong) console.log(`       ${w}`);
  }
  rmSync(state, { recursive: true, force: true });
  console.log(`${right} of ${all.length}`);
  process.exitCode = right === all.length ? 0 : 1;
}
