// A real house: the real scheduler and the real machines as processes, on a clock that runs faster. And ways to kill them.
import { execFile, execFileSync, spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DiaryLine, Listing } from '../world/types.ts';
import type { House } from '../src/brain.ts';
import { next } from '../src/when.ts';
import { judge } from './referee.ts';

export const SCHEDULER = join(import.meta.dirname, '..', 'src', 'schedule.ts'), ZONE = 'America/Chicago';
export const nap = (ms: number): Promise<void> => new Promise(done => setTimeout(done, ms));
type List = Listing & { bell: { since: string; text: string }[] };

export class RealHouse {
  readonly folder = mkdtempSync(join(tmpdir(), 'wrenfield-test-'));
  readonly speed: number; readonly from: number; readonly seed: string;
  /** Time stands still until the scheduler is started, so it does not matter how long it takes to add the jobs. */
  private realFrom: number | null = null; private skipped = 0;
  runner: ChildProcess | null = null; readonly up: [number, number][] = []; readonly jobs: { job: House; added: number; canceled: number | null }[] = [];
  constructor(from: string, speed = 60, seed = '') { this.from = Date.parse(from); this.speed = speed; this.seed = seed; mkdirSync(join(this.folder, 'data')); }
  now(): number { return this.from + (this.realFrom === null ? 0 : (Date.now() - this.realFrom) * this.speed) + this.skipped; }
  /** Hours go by in no time. Only while nobody is running. */
  skip(ms: number): void { this.skipped += ms; }
  /** Another PATH for this house. */ path: string | undefined = process.env['PATH'];
  get env(): NodeJS.ProcessEnv { return { ...process.env, PATH: this.path, HOUSE_DATA: join(this.folder, 'data'), HOUSE_DIARY: join(this.folder, 'diary.jsonl'), HOUSE_ZONE: ZONE, HOUSE_SEED: this.seed, HOUSE_CLOCK: `${new Date(this.from + this.skipped).toISOString()}|${this.realFrom ?? Date.now()}|${this.realFrom === null ? 0.0001 : this.speed}`, HOUSE_HANDS: join(import.meta.dirname, '..', 'world', 'hands') }; }
  tell(...words: string[]): Promise<{ code: number; says: Record<string, unknown> }> { return new Promise(done => execFile(process.execPath, [SCHEDULER, ...words], { env: this.env, maxBuffer: 1 << 26, timeout: 20_000, killSignal: 'SIGKILL' }, (e, out) => { let says = {}; try { says = JSON.parse(out) as object; } catch { /* nothing */ } done({ code: e ? Number(e.code) : 0, says: says as Record<string, unknown> }); })); }
  async add(job: House): Promise<void> { const r = await this.tell('add', JSON.stringify(job)); if (r.code !== 0) throw new Error(JSON.stringify(r)); this.jobs.push({ job, added: this.now(), canceled: null }); }
  async list(): Promise<List> { return (await this.tell('list')).says as unknown as List; }
  start(): ChildProcess { this.realFrom ??= Date.now(); const c = spawn(process.execPath, [SCHEDULER, 'run'], { env: this.env, stdio: ['ignore', 'ignore', 'pipe'] }); this.runner = c; this.up.push([this.now(), Infinity]); return c; }
  kill(): void { if (!this.runner) return; this.runner.kill('SIGKILL'); this.up.at(-1)![1] = this.now(); this.runner = null; }
  /** Every process of this house, and only of this one. */
  processes(): number[] {
    const mine = new Set<number>(), rows = execFileSync('ps', ['-axww', '-o', 'pid=,ppid=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').map(l => /^\s*(\d+)\s+(\d+)\s+(.*)$/.exec(l)).filter(m => m !== null);
    for (const [, pid, , command] of rows) if (command!.includes(this.folder)) mine.add(Number(pid)); // the shells have the folder in their name
    for (const n of this.attempts()) { const pid = this.mark(n, 'pid'); if (pid) mine.add(Number(pid)); }
    for (const [, pid, ppid] of rows) if (mine.has(Number(ppid))) mine.add(Number(pid));
    const alive = new Set(rows.map(m => Number(m[1]))); return [...mine].filter(p => alive.has(p));
  }
  /** Waits until no machine and no shell of this house is left, only the scheduler. */
  async empty(): Promise<void> { for (const end = Date.now() + 20_000; ;) { const left = this.processes().filter(p => p !== this.runner?.pid); if (left.length === 0) return; if (Date.now() > end) throw new Error(`still there: ${execFileSync('ps', ['-ww', '-o', 'pid=,ppid=,stat=,command=', '-p', left.join()], { encoding: 'utf8' })}`); await nap(100); } }
  /** The power goes: the scheduler and all machines stop in the same moment. */
  cut(): void { const all = this.processes(); this.kill(); for (const p of all) try { process.kill(p, 'SIGKILL'); } catch { /* it was over */ } }
  attempts(): string[] { const d = join(this.folder, 'data', 'attempts'); return existsSync(d) ? readdirSync(d) : []; }
  mark(attempt: string, name: 'pid' | 'code'): string | null { const f = join(this.folder, 'data', 'attempts', attempt, name); return existsSync(f) ? readFileSync(f, 'utf8').trim() : null; }
  /** A shell has the claim: the machine has begun, or will. */
  running(attempt: string): boolean { try { return readlinkSync(join(this.folder, 'data', 'attempts', attempt, 'claim')).startsWith('shell'); } catch { return false; } }
  /** Waits until everything that has come is over, however slow this computer is today. */
  async settled(meanwhile: () => Promise<void> = async () => {}): Promise<void> {
    for (const end = Date.now() + 45_000; ;) { await meanwhile(); const { runs } = await this.list(); if (runs.length > 0 && runs.every(r => !['waiting', 'working'].includes(r.state)) && (await this.list()).questions.length === 0) return; if (Date.now() > end) throw new Error(`it does not settle: ${JSON.stringify(runs)}`); await nap(150); }
  }
  /** Waits for a question. */
  async asks(): Promise<List['questions'][number]> { for (const end = Date.now() + 30_000; ;) { const [q] = (await this.list()).questions; if (q) return q; if (Date.now() > end) throw new Error('nobody is asked'); await nap(100); } }
  claimed(attempt: string): boolean { try { return readdirSync(join(this.folder, 'data', 'attempts', attempt)).includes('claim'); } catch { return false; } }
  diary(): DiaryLine[] { const f = this.env['HOUSE_DIARY']!; return existsSync(f) ? readFileSync(f, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as DiaryLine) : []; }
  async until(what: () => boolean, realMs = 20_000): Promise<void> { const end = Date.now() + realMs; while (!what()) { if (Date.now() > end) throw new Error('it did not come to that'); await nap(1); } }
  /** The person looks into the drawer, and says what is there. */
  async answerAll(): Promise<number> { const { questions } = await this.list(); for (const q of questions) { const job = this.jobs.find(j => j.job.id === q.job)!.job; await this.tell('answer', q.id, this.diary().some(d => d.machine === job.machine && d.args[0] === job.args[0] && Date.parse(d.for!) === Date.parse(q.for)) ? 'yes' : 'no', 'Dale'); } return questions.length; }
  async judge(settle = 12): Promise<string[]> {
    const list = await this.list(), now = this.now(); if (this.runner) this.up.at(-1)![1] = now;
    const times = this.jobs.flatMap(j => { const out: { job: string; for: number }[] = []; for (let t = next(j.job.when, j.added, ZONE); t && t.at <= now && t.at < (j.canceled ?? Infinity); t = next(j.job.when, t.at, ZONE)) out.push({ job: j.job.id, for: t.at }); return out; });
    return judge({ jobs: this.jobs, times, diary: this.diary(), list, now, up: this.up.map(([a, b]) => [a, Math.min(b, now)]), settle });
  }
  end(): void { this.cut(); }
}
export const daily = (id: string, machine: string, args: string[], at = '07:00', more: Partial<House> = {}): House => ({ id, machine, args, when: { every: 'day', at }, ...more });
