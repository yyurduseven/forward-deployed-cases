// Tests the tests. Each entry breaks one line on purpose in a copy of the code; a break that no test notices "survives".
//   npm run mutants        all of them, about five minutes
import { cpSync, mkdtempSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const MUTANTS: [what: string, file: string, from: string, to: string][] = [
  ['late from one working day', 'rules', 'lateAfterWorkingDays: 2', 'lateAfterWorkingDays: 1'],
  ['lost a day too late', 'rules', 'return today >= lostOn ?', 'return today > lostOn ?'],
  ['frost days ignored', 'rules', ' - held >= s.late', ' >= s.late'],
  ['frosty weekends move the promise', 'rules', 'workingDaysBetween(addDays(o.frostFrom, -1), o.frostTo)', '(daysBetween(o.frostFrom, o.frostTo) + 1)'],
  ['old tracking is trusted', 'rules', 'daysBetween(o.checked, today) > s.trackingGoodForDays', 'false'],
  ['weekends count as working days', 'rules', 'if (wd !== 0 && wd !== 6) n++', 'n++'],
  ['last day to report is one day longer', 'rules', 'if (reported > last)', 'if (reported > addDays(last, 1))'],
  ['a sad plant is paid', 'rules', "return { what: 'wait', why: `Water", "return { what: 'pay', why: `Water"],
  ['a sad plant can wait past the last day', 'rules', 'earlier(addDays(reported, s.sadWaitDays), last)', 'addDays(reported, s.sadWaitDays)'],
  ['voucher paid back first', 'rules', 'const card = Math.min(cents, cardLeft);', 'const card = Math.max(0, cents - voucherLeft);'],
  ['a repeated request is a new one', 'desk', 'if (same) {', 'if (same && false) {'],
  ['a repeated request may have other contents', 'desk', 'if (same.body !== body)', 'if (false)'],
  ['taken units are not checked in the preview', 'desk', 'let verdict: Verdict = takenBy', 'let verdict: Verdict = takenBy && false'],
  ['the €60 looks at this refund only', 'desk', 'before + cents > this.s.yesNeededOver', 'cents > this.s.yesNeededOver'],
  ['the €60 limit is included', 'desk', 'before + cents > this.s.yesNeededOver', 'before + cents >= this.s.yesNeededOver'],
  ['people may approve their own request', 'desk', 'if (r.by === by)', 'if (false)'],
  ['anybody may say yes', 'desk', 'if (!this.person(by).maySayYes) throw new DeskError(`${by} cannot say yes', 'if (false) throw new DeskError(`${by} cannot say yes'],
  ['a declined refund keeps the plants', 'desk', 'this.store.release(r.id);', ''],
  ['our own payment on the list is ignored', 'desk', 'if (this.foundOurs(leg, list)) return;', ''],
  ['our key with another amount is proof', 'desk', 'if (own.cents === leg.cents) this.done', 'if (own) this.done'],
  ['two plants of one name are never asked about', 'desk', "verdict.what === 'pay' && !ask.neverCame && !ask.second", 'false'],
  ['refunds from outside are ignored', 'desk', 'if (strange) return', 'if (false) return'],
  ['"not found" is believed at once', 'desk', 't - leg.lastSent < QUIET', 'false'],
  ['the key is trusted for ever', 'desk', 't - leg.firstSent > KEY_LIFE', 'false'],
  ['the first send time is forgotten on a retry', 'desk', 'firstSent: leg.firstSent ?? t', 'firstSent: t'],
  ['an unknown error counts as a no', 'desk', 'if (e instanceof Refused)', 'if (e instanceof Error)'],
  ['a lost answer is not marked as "may have left"', 'desk', "state: 'checking', maybe: true, next: this.now() + MINUTE", "state: 'checking', maybe: false, next: this.now() + MINUTE"],
  ['recovery forgets payments that were being sent', 'desk', "for (const l of this.store.legsIn('sending'))", "for (const l of this.store.legsIn('held'))"],
  ['a stuck call is recovered at once', 'desk', 'this.recover(STUCK);', 'this.recover(0);'],
  ['a stuck call is never recovered by the sweep', 'desk', 'this.recover(STUCK);', ''],
  ['an explained outside refund stops the next payment again', 'desk', 'this.store.addLink({ payment: p.id, order: leg.order, leg: null, by });', ''],
  ['a person may settle with a payment that does not fit', 'desk', 'if (p.cents !== leg.cents) throw', 'if (false) throw'],
  ['one outside payment can be used twice', 'desk', '&& !explained.has(p.id)', ''],
  ['"another way" hides an outside refund', 'desk', 'if (strange.length) throw', 'if (false) throw'],
  ['a person is not told that somebody was faster', 'desk', "if (!l) throw new DeskError('Somebody else", "if (false) throw new DeskError('Somebody else"],
  ['settling ignores our own payment on the list', 'desk', 'if (list.some(p => p.key === leg.key && p.cents === leg.cents))', 'if (false)'],
  ['one hanging call holds up the rest', 'desk', 'await Promise.all(this.store.legsIn(\'ready\', \'checking\').filter(l => l.next <= this.now()).map(l => this.forward(l.id)));', "for (const l of this.store.legsIn('ready', 'checking')) if (l.next <= this.now()) await this.forward(l.id);"],
  ['calls have no time limit', 'desk', "const t = setTimeout(() => no(new Error('no answer in time')), ms)", 'const t = setTimeout(() => {}, ms)'],
  ['the comparison skips finished payments', 'desk', "l.proof === 'ours' && all.find", "l.proof === 'word' && all.find"],
  ['the answer hides refunds from outside', 'answer', 'if (strange) return', 'if (false) return'],
  ['the answer says no without having looked', 'answer', 'if (!outside) return', 'if (false) return'],
  ['an old version can be saved (memory)', 'store', 'if (this.t.legs.get(before.id)?.version !== before.version) return null;', ''],
  ['an old version can be saved (SQLite)', 'sqlite', "WHERE id=? AND version=?',", "WHERE id=? AND version>=?-9',"],
  ['a failed transaction is kept (memory)', 'store', 'catch (e) { this.t = before; throw e; }', 'catch (e) { throw e; }'],
  ['a failed transaction is kept (SQLite)', 'sqlite', "this.db.exec('ROLLBACK'); throw e;", "this.db.exec('COMMIT'); throw e;"],
  ['an unknown harm gets through the door', 'ask', "if (typeof harm !== 'string' || !HARMS.includes(harm))", 'if (false)'],
  ['any text is a day', 'ask', '/^\\d{4}-\\d\\d-\\d\\d$/.test(x)', 'true'],
  ['a day that does not exist is a day', 'ask', ' && new Date(x).toISOString().startsWith(x)', ''],
  ['another website can press the button', 'server', "if (req.headers['content-type'] !== 'application/json')", 'if (false)'],
  ['the answer says yes too early', 'answer', 'paid.length === live.length', 'paid.length > 0'],
];

const root = join(import.meta.dirname, '..', '..');
const survivors: string[] = [];
/** `npm run mutants -- hanging` runs only the breaks with that word. */
const only = process.argv[2];
const todo = MUTANTS.filter(m => !only || m[0].includes(only));
const lost = MUTANTS.filter(([, file, from]) => readFileSync(join(root, 'refunds', 'src', file + '.ts'), 'utf8').split(from).length !== 2);
if (lost.length) throw new Error('cannot place: ' + lost.map(m => m[0]).join('; '));

/** One copy of the code, working through the list. */
async function worker() {
  const work = mkdtempSync(join(tmpdir(), 'mutants-'));
  cpSync(join(root, 'refunds'), join(work, 'refunds'), { recursive: true, filter: f => !/dist|\.db/.test(f) });
  cpSync(join(root, 'tools'), join(work, 'tools'), { recursive: true });
  cpSync(join(root, 'package.json'), join(work, 'package.json'));
  symlinkSync(join(root, 'node_modules'), join(work, 'node_modules'));
  for (let m = todo.shift(); m; m = todo.shift()) {
    const [what, file, from, to] = m;
    const path = join(work, 'refunds', 'src', file + '.ts'), good = readFileSync(path, 'utf8');
    writeFileSync(path, good.replace(from, () => to));
    const code = await new Promise(done => {
      spawn('node', ['--test', '--test-timeout=60000', 'refunds/test/*.test.ts'], { cwd: work, stdio: 'ignore' }).on('exit', done);
    });
    writeFileSync(path, good);
    if (code === 0) survivors.push(what);
    console.log(`${code === 0 ? 'SURVIVED' : 'caught  '}  ${what}`);
  }
}
await Promise.all([1, 2, 3, 4].map(worker));
if (!only) writeFileSync(join(import.meta.dirname, 'mutants.json'), JSON.stringify({ made: MUTANTS.length, caught: MUTANTS.length - survivors.length, survivors }, null, 2) + '\n');
console.log(only ? `${survivors.length} survived` : `${MUTANTS.length - survivors.length} of ${MUTANTS.length} caught`);
if (survivors.length) process.exitCode = 1;
