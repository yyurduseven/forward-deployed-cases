// Stands in for the person with the microphone. Says yes to a line after so many seconds, if it still fits then.
// What the desk may decide alone goes out at once.
import type { Command, Report, Tower } from '../world/types.ts';
import { Desk } from './tower.ts';
import type { Line } from './tower.ts';

export interface Manner { /** Seconds from "now" on the screen to the word on the radio. */ yes?: number; watch?: (now: number, desk: Desk, lines: Line[], said: Command[]) => void }

export const withPerson = ({ yes = 2, watch }: Manner = {}): Tower => {
  const desk = new Desk(), seen = new Map<string, number>();
  let now = -1;
  return {
    hear(r: Report) { desk.hear(r, now + 1); },
    tick(t: number) {
      now = t;
      const lines = desk.think(t), said: Command[] = [], here = new Set<string>();
      for (const l of lines) {
        if (!l.ready) continue; // nobody says yes to something that is not possible yet, so the seconds do not run before that
        const key = `${l.flight} ${l.word} ${l.runway ?? ''}`; here.add(key);
        if (!seen.has(key)) seen.set(key, t);
        if (l.needsYes && t - seen.get(key)! < yes) continue;
        const c = desk.say(l, t); if (c) { said.push(c); seen.delete(key); }
      }
      for (const key of seen.keys()) if (!here.has(key)) seen.delete(key);
      watch?.(t, desk, lines, said);
      return said;
    },
  };
};
export default (): Tower => withPerson();
