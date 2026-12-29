// The page that is signed, as text: node src/page.ts
import { because, shown } from '../demo/demo.ts';
import { screenData } from '../demo/make-data.ts';

const d = screenData(), cost = d.settings.hurtCost;
type Size = Parameters<typeof because>[0];
console.log(`WHICH BOX\n\nFrom the exports of ${d.takenOn}. One hurt bath costs $${cost}. Reports count for ${d.settings.windowDays} days.\n`);
for (const s of d.sizes as unknown as Size[]) console.log(`${s.size.toUpperCase()}: ${shown(s, 4, cost).pack}\n${because(s, cost).map(t => `  ${t}`).join('\n')}\n`);
console.log('Not in any of these numbers: the garden centers, who do not write but deduct, and the $1.10 and ten minutes that a roomy box costs the workshop.\n\nBegins on: __________   Approved by: ______________________   on: __________');
