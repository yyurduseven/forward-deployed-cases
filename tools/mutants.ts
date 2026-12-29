// Tests the tests. Breaks one line at a time in a copy of a case and runs its tests; a break that nobody notices "survives".
//   node tools/mutants.ts <case> [word]          WORKERS=2 for tests that start many programs
import { closeSync, cpSync, mkdtempSync, openSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type Break = [what: string, file: string, from: string, to: string];

/** Runs one file of tests in a process group of its own. A break can make a program run for ever, and also the programs that a test has started.
 *  At the limit the whole group is killed, and it is killed at the end, too: nothing may be left of it. */
export function runTests(cwd: string, file: string, limitMs: number): Promise<{ ok: boolean; ms: number; late: boolean; says: string }> {
  return new Promise(done => {
    const log = join(mkdtempSync(join(tmpdir(), 'mutants-log-')), 'log'), out = openSync(log, 'w');
    const from = Date.now(), child = spawn('node', ['--test', `--test-timeout=${limitMs}`, file], { cwd, stdio: ['ignore', out, out], detached: true, env: { ...process.env, NODE_TEST_CONTEXT: undefined } });
    const end = (): void => { try { process.kill(-child.pid!, 'SIGKILL'); } catch { /* nobody is left */ } };
    groups.add(end); let late = false; const timer = setTimeout(() => { late = true; end(); }, limitMs);
    child.on('exit', code => { clearTimeout(timer); end(); groups.delete(end); closeSync(out); const ok = code === 0 && !late; done({ ok, ms: Date.now() - from, late, says: ok ? '' : readFileSync(log, 'utf8').split('failing tests:').at(-1)!.slice(0, 1500) }); });
  });
}
const groups = new Set<() => void>();
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, () => { for (const end of groups) end(); process.exit(130); });

if (import.meta.main) {
  const [name, only] = process.argv.slice(2), workers = Number(process.env['WORKERS'] ?? 4);
  if (!name) { console.error('usage: node tools/mutants.ts <case> [word]'); process.exit(1); }
  const root = join(import.meta.dirname, '..');
  const all = (await import(join(root, name, 'test', 'breaks.ts')) as { default: Break[] }).default;
  const source = (dir: string, file: string) => join(dir, name, 'src', file + '.ts');

  const lost = all.filter(([, file, from]) => readFileSync(source(root, file), 'utf8').split(from).length !== 2);
  if (lost.length) throw new Error('cannot place: ' + lost.map(m => m[0]).join('; '));

  // Without a break, one file after the other: they have to pass, and we learn how long each one takes. The quick ones go first from here on.
  const files: { file: string; ms: number }[] = [];
  for (const f of readdirSync(join(root, name, 'test')).filter(f => f.endsWith('.test.ts'))) {
    const r = await runTests(root, `${name}/test/${f}`, 600_000);
    if (!r.ok) throw new Error(`${f} fails without any break, so it would "catch" everything\n${r.says}`);
    files.push({ file: `${name}/test/${f}`, ms: r.ms });
  }
  files.sort((a, b) => a.ms - b.ms);

  const survivors: string[] = [], todo = all.filter(m => !only || m[0].includes(only)), count = todo.length;
  /** Null if all tests pass, or what has noticed the break. */
  const noticed = async (work: string): Promise<string | null> => {
    for (const { file, ms } of files) { const r = await runTests(work, file, Math.max(30_000, 5 * ms)); if (!r.ok) return r.late ? 'it never ends' : file.split('/').at(-1)!; }
    return null;
  };
  const copy = (): string => {
    const work = mkdtempSync(join(tmpdir(), 'mutants-'));
    cpSync(join(root, name), join(work, name), { recursive: true, filter: f => !/dist|\.db/.test(f) });
    cpSync(join(root, 'tools'), join(work, 'tools'), { recursive: true });
    cpSync(join(root, 'package.json'), join(work, 'package.json'));
    symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
    return work;
  };
  const places = Array.from({ length: Math.min(workers, count) }, copy);
  // The same crowd, and still no break. If somebody "notices" something now, it is only the crowd, and every catch would be worth nothing.
  const crowd = await Promise.all(places.map(noticed));
  if (crowd.some(c => c !== null)) throw new Error(`with ${places.length} at once, ${crowd.find(c => c)} fails without any break. Try WORKERS=${Math.max(1, places.length - 1)}`);

  await Promise.all(places.map(async work => {
    for (let m = todo.shift(); m; m = todo.shift()) {
      const [what, file, from, to] = m, path = source(work, file), good = readFileSync(path, 'utf8');
      writeFileSync(path, good.replace(from, () => to));
      const by = await noticed(work);
      writeFileSync(path, good);
      if (by === null) survivors.push(what);
      console.log(by === null ? `SURVIVED  ${what}` : `caught    ${what}   (${by})`);
    }
  }));
  if (!only) writeFileSync(join(root, name, 'test', 'mutants.json'), JSON.stringify({ made: count, caught: count - survivors.length, survivors }, null, 2) + '\n');
  console.log(only ? `${survivors.length} survived` : `${count - survivors.length} of ${count} caught`);
  if (survivors.length) process.exitCode = 1;
}
