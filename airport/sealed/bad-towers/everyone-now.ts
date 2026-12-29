// Bad on purpose: whoever asks may go at once, on the runway against the wind. No gaps, no read-backs, no closings.
import type { Command, Report, Tower } from '../../world/types.ts';
export default (): Tower => {
  let out: Command[] = [];
  const long = new Map<string, '27' | '33'>();
  return {
    hear(r: Report) {
      if (r.kind === 'arrival') { const runway = r.size === 'heavy' ? '27' : '33'; long.set(r.flight, runway); out.push({ kind: 'approach', flight: r.flight, runway }); }
      if (r.kind === 'departure') out.push({ kind: 'line', flight: r.flight, runway: '27' });
      if (r.kind === 'on-final') out.push({ kind: 'land', flight: r.flight, runway: r.runway });
      if (r.kind === 'at-line' || r.kind === 'ready') out.push({ kind: 'take-off', flight: r.flight, runway: '27' });
    },
    tick() { const now = out; out = []; return now; },
  };
};
