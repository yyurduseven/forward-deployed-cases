// Everything the website shows about a case, taken from the files and never typed by hand:
// minutes from the stopwatch, test counts from a real run, findings counted from the documents.
//   npm run export -- refunds <folder>
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { LOG, parse, report, spans } from './clock.ts';
import { bundle } from './demo.ts';

const root = join(import.meta.dirname, '..');
const [name, target] = process.argv.slice(2);
if (!name || !target) { console.error('usage: npm run export -- <case> <folder>'); process.exit(1); }
const dir = join(root, name);
const text = (...p: string[]) => readFileSync(join(dir, ...p), 'utf8');

const run = spawnSync('node', ['--test', '--test-reporter=tap', `${name}/test/*.test.ts`], { cwd: root, encoding: 'utf8' });
const count = (what: string) => Number(new RegExp(`^# ${what} (\\d+)`, 'm').exec(run.stdout)?.[1] ?? NaN);
const tests = { total: count('tests'), passed: count('pass'), failed: count('fail') };
if (tests.failed || !tests.total) { console.error('the tests do not pass, nothing is exported'); process.exit(1); }

const docs = Object.fromEntries(readdirSync(join(dir, 'docs')).filter(f => /^\d\d-.+\.md$/.test(f)).sort().map(f => [Number(f.slice(0, 2)), text('docs', f)]));
/** A numbered heading is one finding, one question, one objection. */
const numbered = (step: number) => ((docs[step] as string | undefined)?.match(/^#{2,3} \d+\. /gm) ?? []).length;
const lines = (folder: string) => readdirSync(join(dir, folder)).filter(f => f.endsWith('.ts')).reduce((n, f) => n + text(folder, f).split('\n').filter(l => l.trim()).length, 0);
const log = parse(text(LOG));

const out = {
  ...JSON.parse(text('case.json')) as object,
  time: report(log), spans: spans(log),
  notes: log.filter(e => e.event === 'note').map(({ at, step, note }) => ({ at, step, note })),
  tests, mutants: existsSync(join(dir, 'test', 'mutants.json')) ? JSON.parse(text('test', 'mutants.json')) as object : null,
  counts: { questions: numbered(1), objections: numbered(2), broke: numbered(7), findings: numbered(8), defended: numbered(10) },
  lines: { src: lines('src'), test: lines('test') },
  docs,
};
mkdirSync(join(target, 'demo'), { recursive: true });
writeFileSync(join(target, 'case.json'), JSON.stringify(out, null, 1) + '\n');
for (const [file, body] of await bundle(dir)) if (/\.(js|css)$/.test(file) && file !== 'page.css') writeFileSync(join(target, 'demo', file), body);
console.log(`${name}: ${tests.total} tests, ${out.spans.length} stretches of time, ${Object.keys(docs).length} documents`);
