// How it has been until now: three departments, three ways to count, and the same name for all of them.
// This program answers in the way of the department that is asking. It keeps to the shape of contract.md and to little else.
//
//   node three-answers.ts ask '{"measure":"orders","period":{"month":"2026-11"},"who":{"kind":"person","name":"Wren Abernathy","role":"sales"}}'
//
// The numbers in reports/ come from the functions below.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import type { No, Question, Reason, ToolLine, Who } from './types.ts';

type Row = Record<string, string>;
/** A table as rows with names. Fields in quotes can hold commas and new lines. */
export const readCsv = (file: string): Row[] => {
  const rows = [...readFileSync(file, 'utf8').matchAll(/(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r?\n|$)/g)].reduce<string[][]>((all, [whole, quoted, plain, end]) => {
    if (!whole) return all;
    all.at(-1)!.push(quoted === undefined ? plain ?? '' : quoted.replaceAll('""', '"'));
    if (end !== ',') all.push([]);
    return all;
  }, [[]]).filter(r => r.length > 1);
  const [head = [], ...rest] = rows;
  return rest.map(r => Object.fromEntries(head.map((name, i) => [name, r[i] ?? ''])));
};
const dollars = (text: string | undefined): number => Number((text ?? '').replace(/[$,]/g, ''));
const sum = (list: number[]): number => Math.round(list.reduce((n, x) => n + x, 0) * 100) / 100;
const different = (list: (string | undefined)[]): number => new Set(list).size;

export type Way = { orders: number; back: number; money: number };
export type Department = 'sales' | 'warehouse' | 'finance';
/** What each department gets for the same days. */
export const ways: Record<Department, (data: string, from: string, to: string) => Way> = {
  /** Whatever came in, with everything that stands on the bill. Who asks to return something has returned it. */
  sales: (data, from, to) => {
    const within = (r: Row, name: string): boolean => r[name]!.slice(0, 10) >= from && r[name]!.slice(0, 10) <= to, table = (name: string): Row[] => readCsv(join(data, `${name}.csv`));
    const orders = table('orders').filter(r => within(r, 'placed_at'));
    return { orders: different(orders.map(r => r['order_id'])), back: different(table('returns').filter(r => within(r, 'asked_at')).map(r => r['return_id'])), money: sum([...new Map(orders.map(r => [r['order_id'], r])).values()].map(r => dollars(r['total']))) };
  },
  /** What left the house, and every box that stood at the desk again. */
  warehouse: (data, from, to) => {
    const parcels = readFileSync(join(data, 'shipments.jsonl'), 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l) as Row).filter(r => r['shipped']!.slice(0, 10) >= from && r['shipped']!.slice(0, 10) <= to);
    return { orders: different(parcels.map(r => r['order'])), back: different(readCsv(join(data, 'returns.csv')).filter(r => r['received_at']!.slice(0, 10) >= from && r['received_at']!.slice(0, 10) <= to).map(r => r['return_id'])), money: 0 };
  },
  /** What is on the bank account. */
  finance: (data, from, to) => {
    const booked = (name: string, state: string): Row[] => readCsv(join(data, `${name}.csv`)).filter(r => r['state'] === state && r['at']!.slice(0, 10) >= from && r['at']!.slice(0, 10) <= to), paid = booked('payments', 'ok'), back = booked('refunds', 'paid');
    return { orders: paid.length, back: back.length, money: sum([...paid.map(r => dollars(r['amount'])), ...back.map(r => -dollars(r['goods']) - dollars(r['shipping']) - dollars(r['tax']))]) };
  },
};
const wayOf = (role: string): Department => role === 'warehouse' || role === 'finance' ? role : 'sales';

// ---- the shape of the contract, as far as a spreadsheet can follow it
const DATA = process.env['GABLE_DATA'] ?? join(import.meta.dirname, 'data');
const no = (reason: Reason): No => ({ no: reason, words: reason.replaceAll('_', ' ') });
const NAMES = { orders: 'Orders', returned_orders: 'Orders that came back', net_sales: 'Net sales' } as const;
const known = (m: string): m is keyof typeof NAMES => Object.hasOwn(NAMES, m);
const last = (month: string): string => new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0)).toISOString().slice(0, 10);

const ask = (q: Partial<Question>): object => {
  if (!q || !q.measure || !q.who || !q.period || !('month' in q.period || 'from' in q.period)) return no('bad_question');
  if (!known(q.measure)) return no('unknown_measure');
  if (q.split || q.filter) return no('not_that_way');
  const { from, to } = 'month' in q.period ? { from: `${q.period.month}-01`, to: last(q.period.month) } : q.period as { from: string; to: string };
  const way = ways[wayOf(q.who.role)](DATA, from, to), about = JSON.parse(readFileSync(join(DATA, 'export.json'), 'utf8')) as { takenAt: string };
  const value = q.measure === 'orders' ? way.orders : q.measure === 'returned_orders' ? way.back : way.money;
  return { measure: q.measure, value, unit: q.measure === 'net_sales' ? 'USD' : 'orders', period: { from, to }, split: null, filter: {}, definitions: [`${q.measure}@1`], words: `${NAMES[q.measure]}, the way ${wayOf(q.who.role)} counts them.`, canChange: false, finalOn: to, asOf: about.takenAt };
};
const list = (_: Who): object => ({ measures: Object.entries(NAMES).map(([measure, name]) => ({ measure, name, unit: measure === 'net_sales' ? 'USD' : 'orders', splits: [], filters: [] })), values: { shop: [], type: [], product: [] } });
const parse = (text: string | undefined): unknown => { try { return JSON.parse(text ?? ''); } catch { return null; } };

if (process.argv[1] === import.meta.filename) {
  const [command, arg] = process.argv.slice(2);
  if (command === 'tool') {
    let who: Who | undefined;
    for await (const text of createInterface({ input: process.stdin })) {
      const line = parse(text) as ToolLine | null;
      if (line?.do === 'hello') who = line.who;
      const answer = !line ? no('bad_question') : !who ? no('who_are_you') : line.do === 'ask' ? ask({ ...line.question, who }) : line.do === 'hello' || line.do === 'list' ? list(who) : no('bad_question');
      console.log(JSON.stringify({ id: line?.id ?? null, answer }));
    }
  } else {
    const answer = command === 'ask' ? ask(parse(arg) as Partial<Question>) : command === 'list' ? list(parse(arg) as Who) : no('bad_question');
    console.log(JSON.stringify(answer));
    process.exitCode = 'no' in answer ? 1 : 0;
  }
}
