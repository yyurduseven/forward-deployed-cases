import { argv, env, exit, stdout } from 'node:process';
import { FileStore } from './file-store.ts';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { BookingError, DEFAULT_SETTINGS, audit, createApp, reportAsText } from './index.ts';
import { dollars } from './pricing.ts';
import { emptyData } from './store.ts';

// For the office: look at the data file without the web page. Read only.
const HELP = `node src/cli.ts houses
node src/cli.ts slots canal-2 2026-11-20
node src/cli.ts report 2026-11
node src/cli.ts wronged
node src/cli.ts texts
node src/cli.ts day canal 2026-11-27
node src/cli.ts booking b-208d8e8f`;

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
    case 'day': {
      const list = await app.dayList(first, second);
      const line = (b: (typeof list)[number]) => `${b.start.slice(11)} to ${b.end.slice(11)}  ${b.roomId.padEnd(8)} code ${b.doorCode}  ${b.band}`;
      return list.map(line).join('\n') || 'nobody has paid for that day';
    }
    case 'booking': {
      const b = await app.getBooking(first);
      if (!b) return `There is no booking ${first}`;
      const back = b.refund ? `${dollars(b.refund.cents)} back, ${b.refund.state}` : 'nothing back';
      return `${b.id}  ${b.status}  ${b.roomId}  ${b.start.replace('T', ' ')} to ${b.end.slice(11)}  ${dollars(b.priceCents)}, ${back}`;
    }
    case 'texts': {
      const list = await app.unsureTexts();
      const line = (t: (typeof list)[number]) => `${t.start.replace('T', ' ')}  ${t.roomId.padEnd(8)} ${t.band}  (${t.why})`;
      return list.map(line).join('\n') || 'every band has its text';
    }
    case 'wronged': {
      const path = env['ROOMS_DATA'] ?? 'rooms.json';
      if (!existsSync(path)) return `There is no file ${path}`;
      const data = JSON.parse(await readFile(path, 'utf8'));
      const found = audit({ ...emptyData(), ...data }, Date.now(), DEFAULT_SETTINGS.zone);
      const line = (f: (typeof found)[number]) => `${f.kind.padEnd(16)} ${f.booking} ${f.house.padEnd(6)} ${dollars(f.cents).padStart(9)}  ${f.why}`;
      return found.map(line).join('\n') || 'nobody, as far as this file can tell';
    }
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
