// The command of the contract: node src/main.ts <input.json>
import { readFileSync } from 'node:fs';
import { Refused, read } from './books.ts';
import { divide } from './divide.ts';

try {
  const file = process.argv[2]; if (file === undefined) throw new Refused('which file?');
  let text: string; try { text = readFileSync(file, 'utf8'); } catch { throw new Refused(`the file ${file} cannot be read`); }
  console.log(JSON.stringify(divide(read(text)).output, null, 2));
} catch (e) {
  if (!(e instanceof Refused)) throw e;
  console.error(e.message.replace(/\s+/g, ' ')); process.exitCode = 2;
}
