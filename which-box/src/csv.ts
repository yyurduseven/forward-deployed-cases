// Lines and columns, as real exports have them: a mark at the start, quotes, commas and line breaks inside of quotes, spaces around everything.

/** There is no answer, and this is why. */
export class Refused extends Error {}
export type Row = Record<string, string>;

export function rows(text: string, name: string, need: readonly string[]): Row[] {
  const lines: string[][] = [[]]; let cell = '', quoted = false; const s = text.replace(/^\uFEFF/, '');
  const push = (): void => { lines.at(-1)!.push(cell.trim()); cell = ''; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]!;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else { quoted = false; if (cell.includes('\n') && !/^[ \t]*(,|\r?\n|$)/.test(s.slice(i + 1, i + 40))) throw new Refused(`${name}: a quotation mark is never closed, before or in line ${s.slice(0, i).split('\n').length}`); } }
    else if (c === '"' && cell.trim() === '') { quoted = true; cell = ''; } else if (c === ',') push(); else if (c === '\n') { push(); lines.push([]); } else if (c !== '\r') cell += c;
  }
  if (quoted) throw new Refused(`${name}: the last quotation mark is never closed`); push(); const head = lines[0]!, missing = need.find(n => !head.includes(n)); if (missing !== undefined) throw new Refused(`${name} has no column "${missing}"`);
  return lines.slice(1).filter(l => l.some(c => c !== '')).map(l => Object.fromEntries(head.map((h, i) => [h, l[i] ?? ''])));
}

const DAY = 86_400_000;
/** A day as a number, or null if there is no such day. */
export function dayOf(text: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text); if (!m) return null; const ms = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])); return new Date(ms).toISOString().slice(0, 10) === text ? ms / DAY : null;
}
export const textOf = (day: number): string => new Date(day * DAY).toISOString().slice(0, 10);
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'], two = (n: string | number): string => String(n).padStart(2, '0');
/** `3/8/2026` from the service desk, `Mar 4, 2026` from the web shop, and our own. */
export function anyDay(text: string): number | null {
  const us = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text), word = /^([a-z]{3})[a-z]*\.? (\d{1,2}), (\d{4})$/i.exec(text);
  return us ? dayOf(`${us[3]}-${two(us[1]!)}-${two(us[2]!)}`) : word ? dayOf(`${word[3]}-${two(MONTHS.indexOf(word[1]!.toLowerCase()) + 1)}-${two(word[2]!)}`) : dayOf(text);
}
