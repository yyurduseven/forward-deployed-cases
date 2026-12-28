import { HOUSES } from './houses.ts';
import { dollars } from './pricing.ts';
import { monthRange } from './time.ts';
import type { Cents, Ctx } from './types.ts';

export interface HouseReport {
  houseId: string;
  name: string;
  payments: number;
  incomeCents: Cents;
  refundCents: Cents;
  netCents: Cents;
}

export interface MonthReport {
  month: string;
  houses: HouseReport[];
  netCents: Cents;
}

/** What came in and went out in one month, like '2026-11', by house. */
export async function monthReport(ctx: Ctx, month: string): Promise<MonthReport> {
  const { from, to } = monthRange(month, ctx.settings.zone);
  const entries = await ctx.store.ledgerBetween(from, to);

  const houses = HOUSES.map(({ id, name }) => {
    const row = { houseId: id, name, payments: 0, incomeCents: 0, refundCents: 0, netCents: 0 };
    for (const entry of entries) {
      if (entry.houseId !== id) continue;
      if (entry.kind === 'payment') {
        row.payments += 1;
        row.incomeCents += entry.cents;
      } else {
        row.refundCents += entry.cents;
      }
    }
    row.netCents = row.incomeCents - row.refundCents;
    return row;
  });
  return { month, houses, netCents: houses.reduce((sum, row) => sum + row.netCents, 0) };
}

/** The same as a small table, for the mail to the owner. */
export function reportAsText({ month, houses, netCents }: MonthReport): string {
  const line = (name: string, ...cells: string[]) =>
    name.padEnd(14) + cells.map((cell) => cell.padStart(12)).join('');
  return [
    `Oddmeter Rehearsal Rooms, ${month}`,
    line('House', 'Payments', 'Income', 'Refunds', 'Net'),
    ...houses.map((row) => {
      const money = [row.incomeCents, row.refundCents, row.netCents].map(dollars);
      return line(row.name, String(row.payments), ...money);
    }),
    line('All', '', '', '', dollars(netCents)),
  ].join('\n');
}
