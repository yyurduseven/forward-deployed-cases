import { argv, env, exit, stdout } from 'node:process';
import { FileStore } from './file-store.ts';
import { BookingError, createApp, reportAsText } from './index.ts';
import { dollars } from './pricing.ts';

// For the office: look at the data file without the web page. Read only.
const HELP = `node src/cli.ts houses
node src/cli.ts slots canal-2 2026-11-20
node src/cli.ts report 2026-11`;

const nothing = async (): Promise<never> => {
  throw new Error('The command line does not touch cards or phones');
};

async function main(command?: string, first = '', second = ''): Promise<string> {
  const app = createApp({
    store: await FileStore.open(env['ROOMS_DATA'] ?? 'rooms.json'),
    provider: { createPayment: nothing, refund: nothing },
    messages: { send: nothing },
  });
  switch (command) {
    case 'houses':
      return app
        .listHouses()
        .flatMap((house) => house.rooms.map((r) => `${r.id.padEnd(9)} ${dollars(r.centsPerHour)}`))
        .join('\n');
    case 'slots': {
      const slots = await app.freeSlots(first, second);
      return slots.map((slot) => slot.slice(11)).join('\n') || 'nothing free';
    }
    case 'report':
      return reportAsText(await app.monthReport(first));
    default:
      return HELP;
  }
}

try {
  stdout.write(`${await main(...argv.slice(2))}\n`);
} catch (err) {
  if (!(err instanceof BookingError)) throw err;
  stdout.write(`${err.message}\n`);
  exit(1);
}
