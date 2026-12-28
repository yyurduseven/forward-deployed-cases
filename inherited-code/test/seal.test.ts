// The sealed answers: the fingerprints from before the work, and the hidden exam on both programs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const root = join(import.meta.dirname, '..'), file = (...p: string[]) => readFileSync(join(root, ...p));
const sit = (code: string) => {
  const { NODE_TEST_CONTEXT: _, ...env } = process.env, run = spawnSync('node', ['--test', '--test-reporter=tap', join(root, 'sealed', 'exam.test.ts')], { encoding: 'utf8', env: { ...env, CODE_DIR: join(root, code) } });
  const names = (word: string) => [...run.stdout.matchAll(new RegExp(`^${word} \\d+ - ([BK]\\d+):`, 'gm'))].map(m => m[1]!);
  return { right: names('ok'), wrong: names('not ok') };
};

test('the files are the ones that were sealed', () => {
  const seal = JSON.parse(file('data', 'seal.json').toString()) as { truth_sha256: string; exam_sha256: string }, sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');
  assert.deepEqual([sha(file('sealed', 'truth.json')), sha(file('sealed', 'exam.test.ts'))], [seal.truth_sha256, seal.exam_sha256]);
});

test('the hidden exam: 13 of 33 go wrong on the code as we got it, one on ours', () => {
  const old = sit('before'), ours = sit('.');
  assert.deepEqual([old.right.length, old.wrong.length, new Set(old.wrong).size], [20, 13, 9]);
  assert.ok(old.wrong.every(n => n.startsWith('B')));
  // K7 books a room on Thanksgiving. We closed that day, because the owner said so.
  assert.deepEqual([ours.right.length, ours.wrong], [32, ['K7']]);
});
