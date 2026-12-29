// The scheduler of Wrenfield House. world/contract.md says what the commands mean; the ones after `list` are for Mags.
//   schedule.ts run | add '<job>' | cancel <id> | answer <question> yes|no [who] | list
//   schedule.ts answer <question> by-hand <who> | hand <id> <who> | mistake <id> <who> | change <id> '<job>' | gone <animal> | heard
// HOUSE_BY_HAND=dispenser: this machine is never started. The bell asks a person to do it. For the first month.
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { now, realMs } from '../world/clock.ts';
import { Attempt, thisBoot, tidy } from './attempt.ts';
import { Book, onlyOne } from './book.ts';
import type { Run, Try } from './brain.ts';
import { AWAY, HANGS } from './policy.ts';
import * as wishes from './wishes.ts';
import type { Pen } from './wishes.ts';

const env = process.env, data = env['HOUSE_DATA'] ?? '.', hands = env['HOUSE_HANDS'] ?? join(import.meta.dirname, '..', 'world', 'hands'), zone = env['HOUSE_ZONE'] ?? 'America/Chicago', people = new Set((env['HOUSE_BY_HAND'] ?? '').split(/[\s,]+/).filter(Boolean));
const iso = (ms: number): string => new Date(ms).toISOString().replace('.000Z', 'Z');
const attempt = (t: Try, run: Run, startedHere = false): Attempt => new Attempt(data, t.n, t.boot, [`${run.what.machine}.ts`, `--for ${iso(run.for)}`], startedHere);

/** Waits for the pen, and only then looks at the clock and at the facts. */
const wish = <T>(book: Book, what: (pen: Pen) => T): T => book.write((brain, put, at) => what({ brain, put, at, machine: name => existsSync(join(hands, `${name}.ts`)), takeBack: (t, run) => { const a = attempt(t, run); if (a.void()) return true; a.begun(); return false; } }));
const commands: Record<string, (book: Book, ...words: string[]) => object> = {
  add: (book, text) => wish(book, pen => wishes.add(pen, text)),
  cancel: (book, id = '') => wish(book, pen => wishes.cancel(pen, id)),
  answer: (book, id = '', word, who = 'somebody') => wish(book, pen => wishes.answer(pen, id, word, who)),
  list: book => book.brain.list(now(), book.pulse()),
  hand: (book, id = '', who = '') => wish(book, pen => wishes.hand(pen, id, who)),
  mistake: (book, id = '', who = '') => wish(book, pen => wishes.mistake(pen, id, who)),
  change: (book, id = '', text) => wish(book, pen => wishes.change(pen, id, text)),
  gone: (book, ...words) => wish(book, pen => wishes.gone(pen, words.join(' ').trim())),
  heard: book => wish(book, ({ put, at }) => { put({ at, fact: 'heard' }); return { ok: true }; }),
  /** Only for bell.ts. */ rang: book => wish(book, ({ put, at }) => { put({ at, fact: 'rang' }); return { ok: true }; }),
};

// ---- the scheduler itself

function run(): void {
  if (!onlyOne(data)) { console.error('Somebody else is the scheduler.'); process.exit(3); }
  const book = new Book(data, zone, now, people), attempts = new Map<number, Attempt>(), awake = new Map<number, number>(), asking = new Set<number>(), rest = Math.min(250, Math.max(15, realMs(1000)));
  let last = now();

  const words = (r: Run): string[] => { const { machine, args, id } = r.what; return [process.execPath, join(hands, `${machine}.ts`), ...args, '--for', iso(r.for), ...(machine === 'invoice' ? ['--key', `${id} ${iso(r.for)}`] : [])]; };
  /** The feeder knows whether it has filled the bowl. */
  const ask = (t: Try, r: Run): void => {
    if (asking.has(t.n)) return; asking.add(t.n);
    execFile(process.execPath, [join(hands, `${r.what.machine}.ts`), 'asked', r.what.args[0] ?? '', '--for', iso(r.for)], { timeout: 20_000 }, (error, stdout) => {
      let did: unknown; try { did = (JSON.parse(stdout) as { did: unknown }).did; } catch { /* it has said something else */ }
      const again = (): void => { setTimeout(() => asking.delete(t.n), realMs(20_000)); };
      if (error || typeof did !== 'boolean') again();
      else try { book.write((_brain, put, at) => put({ at, fact: 'looked', try: t.n, did })); } catch { again(); }
    });
  };

  let back = false, tidied = -Infinity, beaten = -Infinity, beatenReal = 0;
  /** True if there is more to do at once. */
  const round = (): boolean => {
    const at = now(), slept = at - last > 60_000 && realMs(at - last) > 3000, step = slept ? 0 : at - last; last = at;
    book.read();
    // 0. Was anybody at work? Otherwise people have taken the paper, and what they have done is not in the diary.
    if (!back) { const since = book.pulse(); if (since !== null && at - since > AWAY) book.write((_brain, put, then) => put({ at: then, fact: 'back', since })); back = true; }
    if (slept) back = false;
    // 1. What has ended?
    const over: { n: number; code: number | 'never' | 'nobody knows'; when: number }[] = [];
    for (const { t, run: r } of book.brain.tries.values()) {
      if (t.ended !== null) { attempts.delete(t.n); awake.delete(t.n); continue; }
      const a = attempts.get(t.n) ?? attempt(t, r); attempts.set(t.n, a);
      awake.set(t.n, (awake.get(t.n) ?? Math.min(at - t.at, HANGS - 40_000)) + step);
      if (slept && awake.get(t.n)! > 0) awake.set(t.n, 0);
      const code = a.look(); if (code !== null) over.push({ n: t.n, code, when: Math.round(Math.max(t.at, at - a.ago() / realMs(1))) });
    }
    if (over.length > 0) book.write((brain, put, then) => { for (const o of over) if (brain.tries.get(o.n)!.t.ended === null) put({ at: then, fact: 'ended', try: o.n, code: o.code, when: o.when }); });
    // 2. What is to do?
    const todo = book.brain.todo(at, t => awake.get(t.n) ?? 0), come = todo.some(d => d.do === 'write down'), start = todo.filter(d => d.do === 'start');
    for (const d of todo) {
      if (d.do === 'look') ask(d.try, d.run);
      if (d.do === 'stop') attempts.get(d.try.n)?.halt();
    }
    if (come) wish(book, wishes.writeDown);
    if (start.length > 0) {
      for (const { n, run: r, until } of book.begin(start.map(d => ({ job: d.run.kept.n, for: d.run.for })), thisBoot())) { const a = attempt(r.tries.at(-1)!, r, true); attempts.set(n, a); awake.set(n, 0); a.start(words(r), Date.now() + realMs(until - now())); }
    }
    if (at - tidied > 3600_000) { tidied = at; tidy(data, n => { const t = book.brain.tries.get(n)?.t; return t !== undefined && t.ended !== null && at - t.ended > 24 * 3600_000; }); }
    // Alive is who has come to the end of a round, not who has begun one.
    if (at - beaten > 30_000 && Date.now() - beatenReal > 200) { book.beat(); beaten = at; beatenReal = Date.now(); }
    return come;
  };
  /** Whatever goes wrong in a round, a full disk for example: what cannot be written down is not begun, and the next round tries again. The list says that nobody is at work. */
  const go = (): void => { let soon = false; try { soon = round(); } catch (e) { console.error(new Date().toISOString(), String(e)); setTimeout(go, 1000); return; } setTimeout(go, soon ? 0 : rest); };
  go();
}

const [, , command = '', ...rest] = process.argv;
if (command === 'run') run();
else {
  const say = (what: object, code: number): void => { process.stdout.write(`${JSON.stringify(what)}\n`, () => process.exit(code)); };
  const does = Object.hasOwn(commands, command) ? commands[command] : undefined;
  if (!does) say({ error: 'run, add, cancel, answer, list, hand, mistake, change, gone or heard' }, 1);
  else try { say(does(new Book(data, zone, now, people), ...rest), 0); } catch (e) { if (e instanceof wishes.No) say({ error: e.message }, 1); else throw e; }
}
