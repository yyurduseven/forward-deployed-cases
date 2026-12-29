// Reads the books, and says no: a wrong division is worse than none. The numbers are those of contract.md, "When it must refuse".
import type { Distribution, Input } from '../fund/types.ts';
import { dayOf } from './days.ts';

/** There is no answer, and this is why. */
export class Refused extends Error {}
const no = (why: string): never => { throw new Refused(why); };
type Fields = Record<string, unknown>;

const KINDS = ['sale', 'audit', 'legal', 'tax', 'bank', 'management_fee', 'office', 'travel'], FROM = ['contributions', 'proceeds'], MOST = 1_000_000_000_000;

/** JSON.parse takes the last of two equal names and says nothing. In a list of who was paid what, that is a person who is lost. */
function twice(text: string): string | null {
  const open: (Set<string> | null)[] = []; let name: string | null = null;
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"|[{}[\],:]/gs)) {
    if (token === '{') open.push(new Set()); else if (token === '[') open.push(null); else if (token === '}' || token === ']') open.pop();
    else if (token === ':') { const names = open.at(-1); if (names && name !== null) { if (names.has(name)) return name; names.add(name); } }
    name = token.startsWith('"') ? (JSON.parse(token) as string) : null;
  }
  return null;
}

export function read(text: string): Input {
  let raw: unknown; try { raw = JSON.parse(text); } catch { no('the file is not JSON'); }
  const double = twice(text); if (double !== null) no(`"${double}" stands twice in the same place`);
  const object = (x: unknown, what: string): Fields => (typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Fields) : no(`${what} is missing or is not an object`));
  const list = (x: unknown, what: string): Fields[] => (Array.isArray(x) ? x.map((y, i) => object(y, `${what}[${i}]`)) : no(`${what} is missing or is not a list`));
  const word = (x: unknown, what: string): string => (typeof x === 'string' ? x : no(`${what} is missing or is not a text`));
  const whole = (x: unknown, what: string, most = MOST): number => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= most ? x : no(`${what} has to be a whole number from 0 to ${most}`));
  const day = (x: unknown, what: string): number => dayOf(word(x, what)) ?? no(`${what}: there is no day ${JSON.stringify(x)}`);
  const one = (x: unknown, of: string[], what: string): void => { if (!of.includes(word(x, what))) no(`${what}: ${JSON.stringify(x)} is not one of ${of.join(', ')}`); };
  const once = (names: string[], what: string): Set<string> => { const seen = new Set<string>(); for (const n of names) { if (seen.has(n)) no(`${what} ${JSON.stringify(n)} stands twice`); seen.add(n); } return seen; };

  const top = object(raw, 'the file'), fund = object(top['fund'], 'fund'), ledger = object(top['ledger'], 'ledger'); word(fund['name'], 'fund.name');
  const register = list(fund['register'], 'fund.register');
  const codes = once(register.map((p, i) => {
    const code = word(p['code'], `fund.register[${i}].code`); if (!/^[A-Z]{2,8}$/.test(code)) no(`${JSON.stringify(code)} is not a code of two to eight capital letters`);
    word(p['name'], `the name of ${code}`); whole(p['commitment_cents'], `the commitment of ${code}`);
    if (p['side_letter'] !== undefined) { const letter = object(p['side_letter'], `the side letter of ${code}`); whole(letter['carry_bps'], `the rate in the side letter of ${code}`, 2000); day(letter['from'], `the first day of the side letter of ${code}`); }
    return code;
  }), 'the code');
  const known = (x: unknown, what: string): void => { if (!codes.has(word(x, what))) no(`${what}: nobody has the code ${JSON.stringify(x)}`); }; known(fund['manager'], 'fund.manager');

  const calls = once(list(ledger['calls'], 'ledger.calls').map((c, i) => { day(c['due'], `the due date of call ${i + 1}`); return word(c['id'], `the id of call ${i + 1}`); }), 'the call');
  for (const [i, p] of list(ledger['payments'], 'ledger.payments').entries()) {
    const what = `payment ${i + 1}`; if (!calls.has(word(p['call'], `the call of ${what}`))) no(`${what}: there is no call ${JSON.stringify(p['call'])}`);
    known(p['person'], what); day(p['received'], `${what}, received`); if (whole(p['late_charge_cents'], `the late charge of ${what}`) > whole(p['amount_cents'], `the amount of ${what}`)) no(`${what}: the late charge is greater than the transfer`);
  }
  once(list(ledger['expenses'], 'ledger.expenses').map((e, i) => { const id = word(e['id'], `the id of bill ${i + 1}`); day(e['date'], `the date of bill ${id}`); one(e['kind'], KINDS, `the kind of bill ${id}`); whole(e['amount_cents'], `the amount of bill ${id}`); one(e['paid_from'], FROM, `paid_from of bill ${id}`); return id; }), 'the bill');

  const distribution = (d: Fields, what: string): { id: string; at: number } => { const id = word(d['id'], `the id of ${what}`); day(d['notice_date'], `the notice_date of ${id}`); whole(d['proceeds_cents'], `the proceeds of ${id}`); return { id, at: day(d['pay_date'], `the pay_date of ${id}`) }; };
  const old = list(ledger['distributions'], 'ledger.distributions').map((d, i) => { const x = distribution(d, `distribution ${i + 1}`); for (const [code, cents] of Object.entries(object(d['paid'], `paid of ${x.id}`))) { known(code, `paid of ${x.id}`); whole(cents, `what ${code} was paid in ${x.id}`); } return x; });
  const now = distribution(object(top['distribution'], 'distribution') as unknown as Fields & Distribution, 'the new distribution'); once([...old, now].map(d => d.id), 'the distribution');
  const days = new Set<number>(); for (const d of old) { if (days.has(d.at)) no(`${d.id} has the same pay_date as another distribution`); days.add(d.at); if (d.at >= now.at) no(`the new distribution ${now.id} has to be later than ${d.id}`); }
  return raw as Input;
}
