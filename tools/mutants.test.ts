import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { runTests } from './mutants.ts';

const file = (text: string): [string, string] => { const dir = mkdtempSync(join(tmpdir(), 'mutants-test-')); writeFileSync(join(dir, 'x.test.ts'), text); return [dir, 'x.test.ts']; };
test('a file of tests passes or fails', async () => {
  assert.equal((await runTests(...file("import test from 'node:test'; test('a', () => {});"), 20_000)).ok, true);
  assert.equal((await runTests(...file("import test from 'node:test'; test('a', () => { throw new Error('no'); });"), 20_000)).ok, false);
});
test('a test that starts a program which never ends: at the limit it is over, and nothing is left of it', async () => {
  const mark = `never-ends-${Date.now()}`, dir = mkdtempSync(join(tmpdir(), 'mutants-test-')); writeFileSync(join(dir, `${mark}.js`), 'for (;;) {}');
  writeFileSync(join(dir, 'x.test.ts'), `import test from 'node:test'; import { spawn } from 'node:child_process'; test('a', async () => { await new Promise(done => spawn('node', ['${join(dir, mark)}.js']).on('exit', done)); });`);
  const r = await runTests(dir, 'x.test.ts', 2500); assert.equal(r.ok, false); assert.ok(r.ms < 5000, `${r.ms} ms`);
  assert.ok(!execFileSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf8' }).split('\n').some(l => l.includes(`${mark}.js`)));
});
