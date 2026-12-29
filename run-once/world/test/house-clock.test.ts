import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { clockAt } from '../clock.ts';
import type { Night } from '../types.ts';

const world = join(import.meta.dirname, '..');
const ask = (clock: string, code: string) => spawnSync(process.execPath, ['--input-type=module', '-e', `import { now, realMs } from ${JSON.stringify(join(world, 'clock.ts'))}; ${code}`], { encoding: 'utf8', env: { ...process.env, HOUSE_CLOCK: clock } });

test('two programs with the same HOUSE_CLOCK see the same time, and it runs faster', () => {
  const start = Date.parse('2027-03-13T12:55:00Z'), clock = `2027-03-13T12:55:00Z|${Date.now() - 1000}|60`;
  const a = Number(ask(clock, 'console.log(now())').stdout), b = Number(ask(clock, 'console.log(now())').stdout);
  assert.ok(a >= start + 60_000 && b > a && b < start + 60 * 60_000, `${a - start} ${b - start}`);
  assert.equal(ask(clock, 'console.log(realMs(60_000))').stdout.trim(), '1000');
});

test('without HOUSE_CLOCK it is the real time', () => assert.ok(Math.abs(Number(ask('', 'console.log(now())').stdout) - Date.now()) < 5000));
test('a clock that makes no sense is an error', () => assert.notEqual(ask('yesterday', '').status, 0));
test('clockAt starts at the moment it is given', () => assert.match(clockAt('2027-03-13T12:55:00Z', 60), /^2027-03-13T12:55:00\.000Z\|\d{13}\|60$/));

test('the nights name machines that are there, and no id twice', () => {
  const machines = readdirSync(join(world, 'hands')).map(f => f.replace('.ts', ''));
  for (const file of readdirSync(join(world, 'jobs'))) {
    const night = JSON.parse(readFileSync(join(world, 'jobs', file), 'utf8')) as Night;
    assert.equal(new Set(night.jobs.map(j => j.id)).size, night.jobs.length, file);
    for (const j of night.jobs) assert.ok(machines.includes(j.machine) && /^[a-z0-9-]{1,40}$/.test(j.id) && /^\d\d:\d\d$/.test(j.when.at), `${file}: ${j.id}`);
    assert.ok(Date.parse(night.from) < Date.parse(night.to));
  }
});
