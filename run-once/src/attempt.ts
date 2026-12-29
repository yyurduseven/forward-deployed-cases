// One attempt with one machine: how it is started, and what can be found out about it later, also by a scheduler that was not there.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readlinkSync, symlinkSync } from 'node:fs';
import { uptime } from 'node:os';
import { join } from 'node:path';

// The claim is a link that only one can make, and it says who made it. The shell ends if it comes second. Every word after `--` reaches the machine as it is.
const SHELL = `
ln -s machine "$0/claim" 2>/dev/null || exit 0
end() { echo "$1" > "$0/writing" && mv "$0/writing" "$0/code"; exit 0; }
[ "$(date +%s)" -le "$1" ] || end late
shift
"$@" </dev/null >/dev/null 2>&1 &
echo $! > "$0/number" && mv "$0/number" "$0/pid"
wait $!
end $?
`;
/** The second in which this computer was started. After a power cut the last links may be gone, and a missing claim proves nothing. */
export const bootTime = (): number => Math.round(Date.now() / 1000 - uptime());
const sameBoot = (then: number): boolean => Math.abs(bootTime() - then) < 90;

const alive = (pid: number): boolean => { try { process.kill(pid, 0); return true; } catch { return false; } };

export class Attempt {
  private readonly dir: string;
  private readonly startedHere: number | null;
  private readonly marks: string[];
  private firstSeenDead: number | null = null;
  private readonly boot: number;
  /** We have looked, and this process is our machine. */ private known: number | null = null;
  constructor(folder: string, n: number, boot: number, marks: string[], startedHere = false) { this.dir = join(folder, 'attempts', String(n)); this.boot = boot; this.marks = marks; this.startedHere = startedHere ? Date.now() : null; }

  start(words: string[], untilReal: number): void {
    mkdirSync(this.dir, { recursive: true });
    spawn('/bin/sh', ['-c', SHELL, this.dir, String(Number.isFinite(untilReal) ? Math.floor(untilReal / 1000) : 99999999999), ...words], { stdio: 'ignore' }).on('error', () => {}).unref();
  }
  private readClaim(): 'machine' | 'void' | null { try { return readlinkSync(join(this.dir, 'claim')) === 'machine' ? 'machine' : 'void'; } catch { return null; } }
  /** Takes the claim, if it is still there to be taken. Then this attempt has never begun, and never will. */
  void(): boolean {
    mkdirSync(this.dir, { recursive: true });
    try { symlinkSync('void', join(this.dir, 'claim')); return true; } catch { return this.readClaim() === 'void'; }
  }
  private pid(): number | null { try { const n = Number(readFileSync(join(this.dir, 'pid'), 'utf8').trim() || NaN); return Number.isInteger(n) && n > 1 ? n : null; } catch { return null; } }
  /** Whether this process is really our machine. Numbers are used again. */
  private ours(pid: number): boolean {
    if (!alive(pid)) return false;
    try { const line = execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8' }); return this.marks.every(m => line.includes(m)); } catch { return false; }
  }
  /** The shell has died before it could write down the number. Then the machine may still be there, without a name tag. */
  private search(): number | null {
    if (this.firstSeenDead !== null) return null;
    try { const line = execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', maxBuffer: 1 << 26 }).split('\n').find(l => !l.includes(this.dir) && this.marks.every(m => l.includes(m))); return line ? Number(line.trim().split(/\s/)[0]) : null; } catch { return null; }
  }
  /** What we know now. `null`: it is still at work, or we have to look again. */
  look(): number | 'never' | 'nobody knows' | null {
    const file = join(this.dir, 'code');
    if (existsSync(file)) { const text = readFileSync(file, 'utf8').trim(); return text === 'late' ? 'never' : /^\d+$/.test(text) ? Number(text) : 'nobody knows'; }
    const claim = this.readClaim();
    if (claim === 'void') return 'never';
    if (claim === null) {
      if (this.startedHere !== null && Date.now() - this.startedHere < 3000) return null; // the shell is on its way
      if (!this.void()) return null; // it has come in this very moment
      return sameBoot(this.boot) ? 'never' : 'nobody knows';
    }
    const pid = this.pid() ?? this.search();
    if (pid !== null && (this.known === pid ? alive(pid) : this.ours(pid))) { this.known = pid; this.firstSeenDead = null; return null; }
    // The shell needs a moment to write the number, and another one to write the code.
    this.firstSeenDead ??= Date.now();
    return Date.now() - this.firstSeenDead > 400 ? 'nobody knows' : null;
  }
  /** Ends it: before it begins if that is still possible, otherwise with the signal that nobody can ignore. What came of it, `look` will say. */
  halt(): void { if (!this.void()) this.stop(); }
  private stop(): void { const pid = this.pid(); if (pid !== null && this.ours(pid)) try { process.kill(pid, 'SIGKILL'); } catch { /* it was faster */ } }
}
