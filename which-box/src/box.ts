// The command of the contract:  decide <data> <settings.json> | check <data> <rule.json> <invoice> | scorecard <data> <rule.json> <week>
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Refused } from './csv.ts';
import { house, invoice } from './parcels.ts';
import { check, decide, rule, scorecard, settings } from './rule.ts';

export const read = (file: string): string => { try { return readFileSync(file, 'utf8'); } catch { throw new Refused(`${basename(file)} cannot be read`); } };
export const json = (file: string): unknown => { const text = read(file); try { return JSON.parse(text.replace(/^\uFEFF/, '')); } catch { throw new Refused(`${basename(file)} is not JSON`); } };
/** One folder of exports. */
export function open(folder: string, reports = true) {
  if (!statSync(folder, { throwIfNoEntry: false })?.isDirectory()) throw new Refused(`there is no folder ${basename(folder)}`);
  return house({ get: name => read(join(folder, name)), invoices: () => { let names: string[]; try { names = readdirSync(join(folder, 'invoices')); } catch { throw new Refused('there is no folder with invoices'); } return names.filter(n => n.toLowerCase().endsWith('.csv')).sort().map(n => ({ name: n, text: read(join(folder, 'invoices', n)) })); } }, reports);
}
const COMMANDS: Record<string, [number, (...words: string[]) => object]> = {
  decide: [2, (folder, file) => { const s = settings(json(file!)); return decide(open(folder!), s); }],
  /** Only the parcel list, the boxes, the prices and who may sign. A broken list of reviews does not stop an invoice. */ check: [3, (folder, file, bill) => { const h = open(folder!, false), r = rule(json(file!), h); return check(h, r, invoice(basename(bill!), read(bill!))); }],
  scorecard: [3, (folder, file, week) => { const h = open(folder!); return scorecard(h, rule(json(file!), h), week!); }],
};
if (import.meta.main) {
  const [command = '', ...words] = process.argv.slice(2);
  try {
    const found = Object.hasOwn(COMMANDS, command) ? COMMANDS[command]! : undefined; if (!found || words.length !== found[0]) throw new Refused('decide <data> <settings.json>, check <data> <rule.json> <invoice>, or scorecard <data> <rule.json> <week>');
    process.stdout.write(`${JSON.stringify(found[1](...words), null, 2)}\n`);
  } catch (e) { if (!(e instanceof Refused)) throw e; process.stderr.write(`${e.message.replace(/\s+/g, ' ')}\n`); process.exitCode = 2; }
}
