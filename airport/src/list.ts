// What the person sees: every plane once, the next one on top, the same order as a second ago unless there is a reason.
// The plan is new every second and its times move by a few seconds. The screen must not dance to that.
import type { Line } from './tower.ts';

const CALM = 15;

export class List {
  private shown = new Map<string, number>();
  private place = new Map<string, number>();

  /** Red lines first, then by time. A line keeps the time that it showed until the plan has moved by more than 15 seconds. */
  arrange(lines: readonly Line[], now: number): Line[] {
    const next = new Map<string, number>();
    for (const l of lines) {
      const before = this.shown.get(l.flight + l.word);
      next.set(l.flight + l.word, l.word === 'wait' ? 1e8 : l.word === 'watch' ? 1e9 : before !== undefined && Math.abs(before - Math.max(l.at, now)) <= CALM ? before : Math.max(l.at, now));
    }
    const at = (l: Line): number => next.get(l.flight + l.word)!, was = (l: Line): number => this.place.get(l.flight) ?? 1e6;
    const out = [...lines].sort((a, b) => Number(b.urgent) - Number(a.urgent) || (at(a) === at(b) ? 0 : at(a) - at(b)) || was(a) - was(b));
    this.shown = next; this.place = new Map(out.map((l, i) => [l.flight, i]));
    return out;
  }
}
