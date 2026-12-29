// What stands on Winnie's page, without a screen. "When all is well I do not want to hear about it."
import type { Turtle } from './sight.ts';
import type { Steering } from './steering.ts';

export type Part = { title: string; items: string[]; /** One line below them, in small print. */ more: string };
/** For how long somebody stands before it is on the page. A minute has 30 steps. */
const LONG = 45;
/** So many sad ones are there with their time. The others with their name. */
const NEXT = 4;
/** An order has to look good for so long before the page says so. A word that changes every half a minute is worth nothing on the phone. */
const SURE = 30;
export const minutes = (steps: number): string => { const n = Math.max(1, Math.round(steps / 30)); return `${n} ${n === 1 ? 'minute' : 'minutes'}`; };

export function page(s: Steering): Part[] {
  const { sight, work, keeper, now } = s, exit = (t: Turtle): string => (s.hasToBeFree(t.cell) ? '. This place has to be free: please go there first' : ''), first = (a: Turtle, b: Turtle): number => Number(s.hasToBeFree(b.cell)) - Number(s.hasToBeFree(a.cell));
  if (sight.lost) return [{ title: 'This box has started again, and it does not know where the shelves are', items: ['It moves nobody, because the first shelf would fall', 'Please start it with what it has saved, or put the hall back as it was in the morning'], more: '' }];
  const look = [
    ...sight.turtles.filter(t => t.state === 'dead').sort(first).map(t => `${t.id} is dead, in ${s.place(t.cell)}, for ${minutes(now - t.at)}${exit(t)}`),
    ...sight.closures.filter(c => c.sent).map(c => `${c.by === 'eye' ? `Something is in the way, in ${s.place(c.cells[0]!)}` : `Is it still closed in ${s.place(c.cells[0]!)}? (${c.why})`}, asked ${minutes(now - (c.asked ?? now))} ago`),
  ];
  if (sight.listens) return look.length > 0 ? [{ title: 'Tobias, please go and look', items: look, more: '' }] : [];
  const stands = sight.turtles.filter(t => t.state === 'works' && !keeper.pushed.has(t.id) && s.stands(t.id) > LONG).sort(first).map(t => `${t.id} ${s.says.get(t.id)}, for ${minutes(s.stands(t.id))}${exit(t)}`);
  const nobody = [...work.empty.keys()].filter(t => work.nobodyAt(t)).map(t => { const n = [...sight.orders.values()].filter(o => o.table === t).length; return `${t}: a robot has waited there for nothing. ${n} ${n === 1 ? 'order is' : 'orders are'} for this table`; });
  const said = [...work.sad.values()].filter(x => x.said !== null), open = said.filter(x => x.after === null && sight.orders.has(x.order)).map(x => ({ id: x.order, left: sight.orders.get(x.order)!.due - now, late: work.late(x.order), table: sight.orders.get(x.order)!.table, good: x.good !== null && now - x.good >= SURE })).sort((a, b) => a.left - b.left), still = open.filter(x => x.left > 0), over = open.length - still.length;
  const how = (x: (typeof open)[number]): string => (work.nobodyAt(x.table) ? `Nobody packs at ${x.table}` : x.late === null ? (sight.closures.some(c => c.sent) ? 'It waits until somebody has opened the aisle' : 'Nobody can bring it now') : x.good ? 'It probably makes it after all' : x.late <= 0 ? 'It is close' : `It would be ${minutes(x.late)} late`);
  const sad = still.slice(0, NEXT).map(x => `${x.id}, promised in ${minutes(x.left)}. ${how(x)}`), later = still.slice(NEXT).map(x => x.id).join(', ');
  return [
    { title: 'Tobias, please go and look', items: look, more: '' },
    { title: 'Nobody packs here', items: nobody, more: '' },
    { title: 'Pushed', items: [...keeper.pushed].map(id => `${id}, in ${s.place(sight.turtles.find(t => t.id === id)!.cell)}. Nobody drives near it until it is back`), more: '' },
    { title: 'Stands for more than a minute', items: stands, more: '' },
    { title: 'Sad ones', items: sad, more: [later && `Later: ${later}`, over > 0 && `${over} ${over === 1 ? 'is' : 'are'} past the promised time`].filter(Boolean).join('. ') },
    { title: 'Packed after all', items: [], more: said.filter(x => x.after !== null).map(x => x.order).join(', ') },
  ].filter(p => p.items.length > 0 || p.more !== '');
}
