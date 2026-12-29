// One attempt with one machine: how it is started, and what can be found out about it later, also by a scheduler that was not there.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, symlinkSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

// The claim is a link that only one can make, and it says who made it: the shell writes its own number into it. The shell ends if it comes second. If the machine is not there, it says so itself, with a 4: nothing was done. Every word reaches the machine as it is.
const SHELL = `
ln -s "shell $$" "$0/claim" 2>/dev/null || exit 0
end() { echo "$1" > "$0/writing" && mv "$0/writing" "$0/code"; exit 0; }
[ "$(date +%s)" -le "$1" ] || end late
shift
[ -r "$2" ] || end 4
"$@" </dev/null >/dev/null 2>&1 &
echo $! > "$0/number" && mv "$0/number" "$0/pid"
wait $!
end $?
`;
/** Throws away the folders of attempts that are over since long ago. What came of them is in the diary. */
export function tidy(folder: string, over: (n: number) => boolean): void { const all = join(folder, 'attempts'); if (existsSync(all)) for (const n of readdirSync(all)) if (over(Number(n))) rmSync(join(all, n), { recursive: true, force: true }); }

/** The second in which this computer was started. After a power cut the last links may be gone, and a missing claim proves nothing. */
export const bootTime = (): number => Math.round(Date.now() / 1000 - uptime());
const sameBoot = (then: number): boolean => Math.abs(bootTime() - then) < 90;

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };

export class Attempt {
  private readonly dir: string;
  private readonly startedHere: number | null;
  private readonly marks: string[];
  private readonly boot: number;
  /** Processes of which we know that they are ours. */ private readonly seen = new Set<number>();
  constructor(folder: string, n: number, boot: number, marks: string[], startedHere = false) { this.dir = join(folder, 'attempts', String(n)); this.boot = boot; this.marks = marks; this.startedHere = startedHere ? Date.now() : null; }

  start(words: string[], untilReal: number): void {
    mkdirSync(this.dir, { recursive: true });
    spawn('/bin/sh', ['-c', SHELL, this.dir, String(Number.isFinite(untilReal) ? Math.floor(untilReal / 1000) : 99999999999), ...words], { stdio: 'ignore' }).on('error', () => {}).unref();
  }
  /** The number of the shell that has it, or 0 if a scheduler has taken it back, or null if nobody has it. */
  private claim(): number | null { try { return Number(/^shell (\d+)$/.exec(readlinkSync(join(this.dir, 'claim')))?.[1] ?? 0); } catch { return null; } }
  /** Takes the claim, if it is still there to be taken. Then this attempt has never begun, and never will. */
  void(): boolean {
    mkdirSync(this.dir, { recursive: true });
    try { symlinkSync('void', join(this.dir, 'claim')); return true; } catch { return this.claim() === 0; }
  }
  private pid(): number | null { try { const n = Number(readFileSync(join(this.dir, 'pid'), 'utf8').trim() || NaN); return Number.isInteger(n) && n > 1 ? n : null; } catch { return null; } }
  /** Whether this process is alive, and really the one that we mean: numbers are used again. We look at its words once, and then only if it is still there. */
  private isIt(pid: number, words: string[]): boolean {
    if (!alive(pid)) { this.seen.delete(pid); return false; }
    if (this.seen.has(pid)) return true;
    let line: string;
    // `ps` ends with 1 if there is no such process. Any other trouble with `ps` says nothing about the machine, and then we take it for alive: waiting is safe, a second start is not.
    try { line = execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }); } catch (e) { return (e as { status?: number }).status !== 1; }
    if (!words.every(w => line.includes(w))) return false; this.seen.add(pid); return true;
  }
  /** The shell has died before it could write down the number. Then the machine may still be there, without a name tag. */
  private search(): number | 'cannot look' | null {
    let all: string; try { all = execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }); } catch { return 'cannot look'; }
    const line = all.split('\n').find(l => !l.includes(this.dir) && this.marks.every(m => l.includes(m))); return line ? Number(line.trim().split(/\s/)[0]) : null;
  }
  /** What the shell has written at its end, if it came to that. */
  private code(): number | 'never' | 'nobody knows' | null {
    const file = join(this.dir, 'code'); if (!existsSync(file)) return null;
    const text = readFileSync(file, 'utf8').trim(); return text === 'late' ? 'never' : /^\d+$/.test(text) ? Number(text) : 'nobody knows';
  }
  /** What we know now. `null`: it is still at work, or we have to look again. */
  look(): number | 'never' | 'nobody knows' | null {
    const code = this.code(); if (code !== null) return code;
    const shell = this.claim();
    if (shell === 0) return 'never';
    if (shell === null) {
      if (this.startedHere !== null && Date.now() - this.startedHere < 3000) return null; // the shell is on its way
      if (!this.void()) return null; // it has come in this very moment
      return sameBoot(this.boot) ? 'never' : 'nobody knows';
    }
    // No guessing about how long something should take: as long as the shell lives, the machine is at work, or about to be.
    if (this.isIt(shell, [this.dir])) return null;
    const last = this.code(); if (last !== null) return last; // it has ended while we were looking
    const pid = this.pid() ?? this.search();
    if (pid === 'cannot look') return Date.now() - statSync(this.dir).mtimeMs < 180_000 ? null : 'nobody knows'; // no machine works for longer than three minutes
    return pid !== null && this.isIt(pid, this.marks) ? null : 'nobody knows';
  }
  /** How many real milliseconds ago the exit code was written. */
  ago(): number { try { return Math.max(0, Date.now() - statSync(join(this.dir, 'code')).mtimeMs); } catch { return 0; } }
  /** Ends it: before it begins if that is still possible, otherwise with the signal that nobody can ignore. What came of it, `look` will say. */
  halt(): void { if (!this.void()) this.stop(); }
  private stop(): void {
    const pid = this.pid(), shell = this.claim();
    for (const [n, words] of [[pid, this.marks], [pid === null ? shell : null, [this.dir]]] as const) if (n && this.isIt(n, [...words])) { this.seen.delete(n); if (this.isIt(n, [...words])) try { process.kill(n, 'SIGKILL'); } catch { /* it was faster */ } }
  }
}
