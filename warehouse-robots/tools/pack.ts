// Puts the maps and the days of floor/ into one file that a browser can load. node tools/pack.ts
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Day } from '../floor/types.ts';

const root = join(import.meta.dirname, '..'), days = [5, 4, 3, 2].map(n => JSON.parse(readFileSync(join(root, 'floor', 'days', `day-${n}.json`), 'utf8')) as Day), maps = Object.fromEntries(days.map(d => [d.map, readFileSync(join(root, 'floor', 'maps', `${d.map}.txt`), 'utf8').split('\n').filter(r => r && !r.startsWith(';')).join('\n')]));
const text = `// Made by tools/pack.ts from floor/. Do not change it by hand.
import type { Day } from '../floor/types.ts';

export const MAPS: Record<string, string> = ${JSON.stringify(maps, null, 1)};
export const DAYS = ${JSON.stringify(days)} as unknown as Day[];
`;
writeFileSync(join(root, 'demo', 'data.ts'), text); console.log(`demo/data.ts, ${Math.round(text.length / 1024)} KB`);
