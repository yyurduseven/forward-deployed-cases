/** One message. `n` is given by the message system, one after the other, when the message is sent. */
export interface Message { n: number; id: string; at: string; from: string; text: string; edited?: string }

export type Role = 'tenant' | 'partner' | 'neighbor' | 'manager' | 'senior' | 'technician' | 'office' | 'owner' | 'unknown';
export const role = (m: Message): Role => {
  const r = /\(([^)]*)\)\s*$/.exec(m.from)?.[1] ?? '';
  return r === 'tenant' ? 'tenant' : r.includes('partner') ? 'partner' : r === 'neighbor' ? 'neighbor' : r.includes('manager') ? 'manager'
    : r.startsWith('senior') ? 'senior' : r === 'technician' ? 'technician' : r === 'office' ? 'office' : r === 'owner' ? 'owner' : 'unknown';
};
export const name = (m: Message) => m.from.replace(/\s*\([^)]*\)\s*$/, '');
export const inTheFlat = (r: Role) => r === 'tenant' || r === 'partner';
export const ourSide = (r: Role) => r === 'senior' || r === 'technician' || r === 'office' || r === 'owner';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** The day as the writer saw it: the offset is part of the time stamp. */
export const day = (at: string) => at.slice(0, 10);
export const nice = (at: string) => `${Number(at.slice(8, 10))} ${MONTHS[Number(at.slice(5, 7)) - 1]} ${at.slice(0, 4)}`;
/** Nights between two moments, by the calendar. */
export const nights = (from: string, to: string) => Math.round((Date.parse(day(to)) - Date.parse(day(from))) / 864e5);
/** Days between two moments that fall into the heating months, October to April. Silence in summer proves nothing. */
export const coldDays = (from: string, to: string) => {
  let n = 0;
  for (let t = Date.parse(day(from)) + 864e5; t <= Date.parse(day(to)); t += 864e5) { const m = new Date(t).getUTCMonth() + 1; if (m >= 10 || m <= 4) n++; }
  return n;
};
export const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
