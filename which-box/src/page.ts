// What people get on paper. Nobody has to be able to program for it: four commands, and the four numbers are in settings.json.
//   node src/page.ts                                                     the page to sign, from world/data and world/settings.json
//   node src/page.ts page <data folder> <settings.json>
//   node src/page.ts rule <data folder> <settings.json> <from> <name> <signed on> [one in]     the signed page as a rule file
//   node src/page.ts questions <data folder> <rule.json> <invoice>       what to ask the workshops when an invoice has come
//   node src/page.ts card <data folder> <rule.json>                      the card for Monday
import { basename, join } from 'node:path';
import type { Settings } from '../world/types.ts';
import { json, open, read } from './box.ts';
import { Refused, textOf } from './csv.ts';
import { monday, questions, sizeLine } from './pages.ts';
import { invoice } from './parcels.ts';
import type { House } from './parcels.ts';
import { check, rule, settings } from './rule.ts';
import type { OurRule } from './rule.ts';
import { ask, because, card, count, rest, shops, shown } from './says.ts';

const under = (l: readonly string[]): string => l.map(t => `  ${t}`).join('\n');
/** What the numbers rest on. Whoever made the export sees at once if a part of it is missing. */
export function restsOn(h: House): string[] {
  const list = (name: string, one: string): string => { const l = h.came.filter(c => c.list === name), n = l.reduce((s, c) => s + c.n, 0), kinds = l.filter(c => c.kind !== '').map(c => `${c.n} ${c.kind}`).join(', '); return `${count(n, one)}${kinds ? ` (${kinds})` : ''}`; };
  const odd = [...h.unread], somebody = [...h.parcels.values()].filter(p => p.delivered !== null && p.supplier === null).length;
  return [
    `${list('complaints', 'complaint')}, ${list('returns', 'return')}, ${list('reviews', 'review')}. Is that all of them? If one kind is missing, the lines above are wrong, and nothing here can notice it.`,
    ...h.quiet.map(q => `There are no ${q.list} from ${q.month}, or none about a hurt bath. The baths of that time are not in the numbers.`),
    ...(somebody ? [`For ${count(somebody, 'bath')} the parcel list does not say who packed them. They count, as if they were from a third workshop.`] : []),
    odd.length === 0 ? 'Every sentence that customers wrote has been read before.' : `${count(odd.length, 'sentence')} that nobody has read before. We took them like this: ${odd.slice(0, 20).map(([t, v]) => `"${t.replace(/\s+/g, ' ')}" (${v.hurt ? 'hurt' : 'not hurt'})`).join(', ')}${odd.length > 20 ? ', and so on' : ''}.`,
  ];
}
export function page(h: House, s: Settings): string {
  const lines = h.sizes.map(z => sizeLine(h, z, s)), work = shops(lines, s.hurtCost, s);
  return [
    `WHICH BOX\n\nFrom the exports of ${textOf(h.takenOn)}. One hurt bath costs $${s.hurtCost}. A report counts for ${s.windowDays} days.`,
    ...lines.map(l => `${l.size.toUpperCase()}: ${shown(l, s.hurtCost, s)?.pack ?? 'undecided'}\n${under(because(l, s.hurtCost, s))}`),
    ...(work.length ? [`WHAT IT MEANS FOR THE WORKSHOPS\n${under([...work, 'At Slow River a roomy box costs $1.10 more in cardboard and ten minutes. That is in no number here.'])}`] : []),
    `WHAT THIS RESTS ON\n${under(restsOn(h))}`,
    `WHAT IS NOT IN IT\n${under(['Why somebody at the bench took one box and not the other. If the weak baths get the roomy box, it looks worse than it is, and no file says so. Only baths whose box is chosen by their number can tell.', 'The garden centers, who do not write but deduct. Lionel has the slips.', 'What a size costs. A hurt wren is cheaper for you than a hurt goose, and here both cost the same.', 'The next morning. The carriers send one invoice a month, so nobody can see on Tuesday what was packed on Monday. Lionel would have to ask them for a daily file.'])}`,
    `IF SOMEBODY HOLDS UP A PHOTO\n${under([`"This is one bath. If it arrived more than ${s.windowDays} days before this page was made, it is already in its line, together with all the others. If the line is wrong, the number will tell us, and not the photo."`])}`,
    'Begins on: __________   Approved by: ______________________   on: __________',
  ].join('\n\n');
}
/** The page, once it is signed, as the file that the other commands need. */
export const signed = (h: House, s: Settings, from: string, approvedBy: string, approvedOn: string, oneIn?: number): OurRule => rule({ from, approvedBy, approvedOn, settings: s, packs: Object.fromEntries(h.sizes.map(z => [z, shown(sizeLine(h, z, s), s.hurtCost, s)?.pack ?? 'undecided'])), ...(oneIn === undefined ? {} : { oneIn }) }, h);
export function asked(h: House, r: OurRule, name: string, text: string): string {
  const c = check(h, r, invoice(name, text)), lines = new Map(h.sizes.map(z => [z, sizeLine(h, z, r.settings)])), q = questions(h, r, c, lines);
  return [`${name}: ${count(c.lines, 'line')}, ${count(c.judged, 'bath')} judged, ${c.wrong.length} not in the box of the rule.`, ...q.ask.map(x => `${x.supplier}, ${x.size}\n${under([...ask(x), x.parcels.join(' ')])}`), rest(q.rest)].join('\n\n');
}
export const onMonday = (h: House, r: OurRule): string => card(monday(h, r, new Map(h.sizes.map(z => [z, sizeLine(h, z, r.settings)]))).complete).join('\n');

if (import.meta.main) {
  const [command = 'page', ...w] = process.argv.slice(2), world = join(import.meta.dirname, '..', 'world');
  try {
    if (command === 'page' && (w.length === 0 || w.length === 2)) console.log(page(open(w[0] ?? join(world, 'data')), settings(json(w[1] ?? join(world, 'settings.json')))));
    else if (command === 'rule' && (w.length === 5 || w.length === 6)) console.log(JSON.stringify(signed(open(w[0]!), settings(json(w[1]!)), w[2]!, w[3]!, w[4]!, w[5] === undefined ? undefined : Number(w[5])), null, 2));
    else if (command === 'questions' && w.length === 3) { const h = open(w[0]!); console.log(asked(h, rule(json(w[1]!), h), basename(w[2]!), read(w[2]!))); }
    else if (command === 'card' && w.length === 2) { const h = open(w[0]!); console.log(onMonday(h, rule(json(w[1]!), h))); }
    else throw new Refused('page <data> <settings.json>, rule <data> <settings.json> <from> <name> <signed on> [one in], questions <data> <rule.json> <invoice>, or card <data> <rule.json>');
  } catch (e) { if (!(e instanceof Refused)) throw e; process.stderr.write(`${e.message.replace(/\s+/g, ' ')}\n`); process.exitCode = 2; }
}
