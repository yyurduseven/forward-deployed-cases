// What stands on Winnie's page, without a screen. "When all is well I do not want to hear about it."
import type { Steering } from './steering.ts';

export type Part = { title: string; items: string[]; /** One line below them, in small print. */ more: string };
/** For how long somebody stands before it is on the page. A minute has 30 steps. */
const LONG = 45;
/** So many sad ones are there with their time. The others with their name. */
const NEXT = 4;
export const minutes = (steps: number): string => { const n = Math.max(1, Math.round(steps / 30)); return `${n} ${n === 1 ? 'minute' : 'minutes'}`; };

export function page(s: Steering): Part[] {
  const { sight, work, keeper, now } = s, w = sight.width, place = (cell: number): string => `row ${Math.floor(cell / w)}, cell ${cell % w}`;
  const look = [
    ...sight.turtles.filter(t => t.state === 'dead').map(t => `${t.id} is dead, in ${s.place(t.id)}`),
    ...sight.closures.filter(c => c.sent).map(c => (c.by === 'eye' ? `Something is in the way, in ${place(c.cells[0]!)}` : `Is it still closed in ${place(c.cells[0]!)}? (${c.why})`)),
  ];
  const stands = sight.turtles.filter(t => t.state === 'works' && !keeper.pushed.has(t.id) && s.stands(t.id) > LONG).map(t => `${t.id} ${s.says.get(t.id)}`);
  const said = [...work.sad.values()].filter(x => x.said !== null), open = said.filter(x => x.after === null && sight.orders.has(x.order)).map(x => ({ id: x.order, left: sight.orders.get(x.order)!.due - now, late: work.late(x.order) })).sort((a, b) => a.left - b.left), still = open.filter(x => x.left > 0), over = open.length - still.length;
  const sad = still.slice(0, NEXT).map(x => `${x.id}, promised in ${minutes(x.left)}. ${x.late === null ? 'Nobody can bring it now' : x.late <= 0 ? 'It looks good again' : `It would be ${minutes(x.late)} late`}`), later = still.slice(NEXT).map(x => x.id).join(', ');
  return [
    { title: 'Tobias, please go and look', items: look, more: '' },
    { title: 'Pushed', items: [...keeper.pushed].map(id => `${id}, in ${s.place(id)}. Nobody drives near it until it is back`), more: '' },
    { title: 'Stands for more than a minute', items: stands, more: '' },
    { title: 'Sad ones', items: sad, more: [later && `Later: ${later}`, over > 0 && `${over} ${over === 1 ? 'is' : 'are'} past the promised time`].filter(Boolean).join('. ') },
    { title: 'Packed after all', items: [], more: said.filter(x => x.after !== null).map(x => x.order).join(', ') },
  ].filter(p => p.items.length > 0 || p.more !== '');
}
