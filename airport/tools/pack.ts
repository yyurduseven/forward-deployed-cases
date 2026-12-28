// Puts the five open days where the browser can load them.
//   npm run pack
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
export const pack = (): string => `// Made from world/days/ by "npm run pack". Do not edit.\nimport type { Day } from '../world/types.ts';\nexport const DAYS = ${JSON.stringify([1, 2, 3, 4, 5].map(n => JSON.parse(readFileSync(join(root, 'world', 'days', `day-${n}.json`), 'utf8')) as unknown))} as unknown as Day[];\n`;
if (import.meta.main) writeFileSync(join(root, 'demo', 'days.ts'), pack());
