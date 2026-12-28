// Tests the tests. Breaks one line at a time in a copy of a case and runs its tests; a break that nobody notices "survives".
//   node tools/mutants.ts <case> [word]
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn, spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Break = [what: string, file: string, from: string, to: string];

const [name, only] = process.argv.slice(2);
if (!name) { console.error('usage: node tools/mutants.ts <case> [word]'); process.exit(1); }
const root = join(import.meta.dirname, '..');
const all = (await import(join(root, name, 'test', 'breaks.ts')) as { default: Break[] }).default;
const source = (dir: string, file: string) => join(dir, name, 'src', file + '.ts');

const lost = all.filter(([, file, from]) => readFileSync(source(root, file), 'utf8').split(from).length !== 2);
if (lost.length) throw new Error('cannot place: ' + lost.map(m => m[0]).join('; '));

if (spawnSync('node', ['--test', `${name}/test/*.test.ts`], { cwd: root }).status !== 0) throw new Error('the tests fail without any break, so they would "catch" everything');

const survivors: string[] = [], todo = all.filter(m => !only || m[0].includes(only));

/** One copy of the code, working through the list. */
async function worker() {
  const work = mkdtempSync(join(tmpdir(), 'mutants-'));
  cpSync(join(root, name!), join(work, name!), { recursive: true, filter: f => !/dist|\.db/.test(f) });
  cpSync(join(root, 'tools'), join(work, 'tools'), { recursive: true });
  cpSync(join(root, 'package.json'), join(work, 'package.json'));
  symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
  for (let m = todo.shift(); m; m = todo.shift()) {
    const [what, file, from, to] = m, path = source(work, file), good = readFileSync(path, 'utf8');
    writeFileSync(path, good.replace(from, () => to));
    const code = await new Promise(done => {
      spawn('node', ['--test', '--test-timeout=60000', `${name}/test/*.test.ts`], { cwd: work, stdio: 'ignore' }).on('exit', done);
    });
    writeFileSync(path, good);
    if (code === 0) survivors.push(what);
    console.log(`${code === 0 ? 'SURVIVED' : 'caught  '}  ${what}`);
  }
}
await Promise.all([1, 2, 3, 4].map(worker));
if (!only) writeFileSync(join(root, name, 'test', 'mutants.json'), JSON.stringify({ made: all.length, caught: all.length - survivors.length, survivors }, null, 2) + '\n');
console.log(only ? `${survivors.length} survived` : `${all.length - survivors.length} of ${all.length} caught`);
if (survivors.length) process.exitCode = 1;
