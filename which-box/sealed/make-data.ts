// SEALED. Makes the exports of Dunkworth & Daughter, with the true rates, so that the truth is known.
//   node make-data.ts open <folder>     writes the open data
//   node make-data.ts new <n> <folder>  writes one of the folders of the exam
//   node make-data.ts truth             prints the truth of all of them
// Same seed, same bytes. The exam imports this file and makes its folders by itself.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export const SIZES = ['wren', 'robin', 'starling', 'magpie', 'crow', 'heron', 'goose'] as const;
export type Size = typeof SIZES[number];
export type Pack = 'compact' | 'roomy';
export type Supplier = 'grumley' | 'slow river';
export type Carrier = 'dropwell' | 'perhaps';
export type Settings = { hurtCost: number; windowDays: number; sureness: number; fewestParcels: number };
/** What the choice of a pack can depend on. `left`: days between shipping and the export. */
export type When = { s: Supplier; c: Carrier; m: number; left: number };

export type SizeSpec = {
  n: number;                               // parcels in the year
  hurt: [compact: number, roomy: number];  // true hurt per 100 when all factors are 1
  gap: number;                             // freight in dollars: roomy less compact, today
  oldGap?: number;                         // the same before January 1, 2027
  roomy: (w: When) => number;              // chance that it really goes roomy
  grumley?: number;                        // share of the first supplier
  dropwell?: (s: Supplier) => number;      // share of the first carrier
  lie?: (w: When, pack: Pack) => number;   // chance that the slip says the other pack
  echo?: [compact: number, roomy: number]; // chance for each further channel after a first report of a hurt bath
  chatter?: [compact: number, roomy: number]; // other reports per 100, not about a hurt bath
  after?: [compact: number, roomy: number];   // reports of damage per 100, long after the window
};
export type WorldSpec = {
  name: string; about: string; seed: number; settings: Settings;
  supplier: [number, number]; carrier: [number, number]; month: number[]; // factors on the rate; months from January
  demand?: (left: number) => number; boxes?: number; // boxes: added to every side of the roomy box
  sizes: Record<Size, SizeSpec>;
};

export const TAKEN = '2027-03-01', FIRST = '2026-03-02';
const DAY = 86_400_000;
export const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / DAY;
export const iso = (d: number): string => new Date(d * DAY).toISOString().slice(0, 10);

export type Rng = () => number;
export const dice = (seed: number): Rng => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const pick = <T>(r: Rng, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;

// ---------------------------------------------------------------- boxes and prices

const ACROSS: Record<Size, number> = { wren: 12, robin: 16, starling: 20, magpie: 24, crow: 28, heron: 32, goose: 38 };
const BOX: Record<Size, Record<Pack, [number, number, number]>> = {
  wren: { compact: [13.5, 13.5, 6], roomy: [18, 18, 10] },
  robin: { compact: [17.5, 17.5, 7], roomy: [22, 22, 11] },
  starling: { compact: [21.5, 21.5, 8], roomy: [26, 26, 12.5] },
  magpie: { compact: [25.5, 25.5, 9], roomy: [30, 30, 14] },
  crow: { compact: [29.5, 29.5, 10], roomy: [34.5, 34.5, 15] },
  heron: { compact: [33.5, 33.5, 11], roomy: [39, 39, 16.5] },
  goose: { compact: [39.5, 39.5, 12.5], roomy: [45, 45, 18] },
};
const FLOOR: Record<Size, number> = { wren: 8.4, robin: 9.9, starling: 12.2, magpie: 14.8, crow: 18.1, heron: 22.7, goose: 31.5 };
const ZONE = [0.88, 1, 1.17], BY: Record<Carrier, number> = { dropwell: 1, perhaps: 1.06 };
const cents = (x: number): number => Math.round(x * 100) / 100;
export const boxOf = (spec: WorldSpec, size: Size, pack: Pack): number[] => BOX[size][pack].map(x => pack === 'roomy' ? x + (spec.boxes ?? 0) : x);
/** The price list: what this box costs on a day. */
export const price = (spec: WorldSpec, size: Size, pack: Pack, carrier: Carrier, zone: number, on: number): number => {
  const z = spec.sizes[size], gap = on >= day('2027-01-01') ? z.gap : z.oldGap ?? z.gap;
  return cents((FLOOR[size] + (pack === 'roomy' ? gap : 0)) * ZONE[zone - 1]! * BY[carrier]);
};

// ---------------------------------------------------------------- what people write

const HURT = [
  'The rim arrived bent. It looks surprised.', 'There is a dent in the bowl the size of {fruit}.', 'The foot is cracked right through.',
  'Enamel chipped in {few} places. I found the pieces in the box.', 'The box was crushed and so was the bath.', 'Arrived in two pieces. I ordered one.',
  'There is a crack across the bowl. The water is now in my shoes.', 'Smashed. I could do a puzzle with it.', 'The bowl is not round any more.',
  'It came out of the box shaped like a potato chip.', 'Dented on one side, as if somebody had kicked it.', 'The stem got bent on the way, so it leans.',
  'Broken on arrival.', 'Arived craked. Not hapy.', 'It came {days} days late, and then the rim is bent too.', 'Dent in the bowl, and the wrong blue as well.',
  'The foot has snapped off.', 'It does not stand straight. Something heavy must have sat on it.', 'Squashed on one side. The birds now have a deep end.',
  'I can put a finger through the hole in the bowl.', 'The box looked perfect. The bath in it did not: big dent.', 'A piece of the foot was broken off when I opened the box.',
];
const HURT_REVIEW: [number, string][] = [
  [5, 'Arrived cracked, but they sent a new one in two days. Five stars for that.'], [4, 'Pretty bath. Pity about the dent it came with.'],
  [2, 'Pretty, if you do not mind a dent. I do mind.'], [1, 'The rim arrived bent. It looks surprised.'], [1, 'Broken on arrival.'],
  [3, 'Chipped when I unpacked it. The birds have not complained, so I do it for them.'], [2, 'The bowl is not round any more.'], [1, 'Smashed. I could do a puzzle with it.'],
];
type Kind = 'late' | 'color' | 'mind' | 'birds' | 'box' | 'home' | 'parts' | 'ask';
const OTHER: Record<Kind, string[]> = {
  late: ['Still waiting. The birds have found another place.', 'It came {days} days late.', 'You broke your promise: it was to be here on Friday.', 'The driver came at the crack of dawn and woke the dog.'],
  color: ['I ordered green. This is blue. The birds do not care, I do.', 'Wrong color.', 'This is not the gray from the picture.'],
  mind: ['Changed my mind.', 'Too big for the balcony.', 'It looked smaller in the picture.', 'I bought two by mistake.'],
  birds: ['No birds so far. Do you also sell birds?', 'The birds walk around it and look at me.'],
  box: ['The box is bigger than my car.', 'What do I do with all this paper? It took an hour to unpack.', 'The box was a bit crushed, but the bath is fine.', 'Box dented, bath perfect. Just so you know.'],
  home: ['The lawn mower bent the foot. My fault. Do you sell feet?', 'I left the water in overnight and the frost cracked it.', 'My son stood in it and now it has a crack. What is a new bowl?', 'A squirrel knocked it over and chipped the rim.'],
  parts: ['There was no foot in the box.', 'The screws are missing.'],
  ask: ['Does the enamel chip if I use a brush?', 'What do I do so that it does not crack in winter?', 'Can I get a second bowl in green?'],
};
const TOPIC: Record<Kind, string> = { late: 'Delivery', color: 'Product', mind: 'Product', birds: 'Product', box: 'Delivery', home: 'Product', parts: 'Product', ask: 'Other' };
const CODE: Record<Kind, string> = { late: 'LATE', color: 'WRONG_ITEM', mind: 'NO_LONGER_NEEDED', birds: 'NO_LONGER_NEEDED', box: 'OTHER', home: 'OTHER', parts: 'OTHER', ask: 'OTHER' };
const FINE: [number, string][] = [
  [5, 'Lovely. A robin moved in within the hour.'], [5, 'Not a dent, not a scratch. Well packed.'], [5, 'No cracks, no chips, just birds.'], [5, 'I was afraid it would arrive broken. It did not.'],
  [5, 'Your people bent over backwards to help me. Thank you.'], [4, 'Solid, heavy, blue.'], [5, 'The wrens fight over it.'], [4, 'Good bath. Dull box.'],
  [2, 'The cat likes it too. That was not the plan.'], [3, 'Nice, but the delivery took forever.'], [1, 'Too small for a goose. I have a goose.'], [4, 'My back is broken from carrying it up the hill. Nice bath.'],
];
const LATE_HURT = ['Took it out of the garage today. The rim is bent.', 'There is a crack across the bowl. The water is now in my shoes.', 'Enamel chipped in {few} places.', 'Broken. I only opened the box now.'];
export const ALL_TEXTS = [...HURT, ...HURT_REVIEW.map(x => x[1]), ...Object.values(OTHER).flat(), ...FINE.map(x => x[1]), ...LATE_HURT];
const fill = (r: Rng, t: string): string => t.replace('{fruit}', () => pick(r, ['a plum', 'an egg', 'my fist'])).replace('{few}', () => pick(r, ['two', 'three', 'four'])).replace('{days}', () => pick(r, ['six', 'nine', 'ten']));
const dress = (r: Rng, t: string): string => { const x = r(); return x < 0.06 ? t.toUpperCase() : x < 0.16 ? `Hi, ${t}` : x < 0.2 ? `Hello,\n\n${t}` : x < 0.23 ? `"${t}" That is what my husband says.` : t; };

// ---------------------------------------------------------------- the year

export type Parcel = {
  id: number; size: Size; supplier: Supplier; carrier: Carrier; zone: number; shipped: number; delivered: number | null; pack: Pack; slip: Pack;
  p: Record<Pack, number>;       // true chance to be hurt in each pack
  hurt: boolean; first: number;  // reported hurt inside 30 days, had we waited; the day of the first report
  seen: Pack | null;             // what all invoices together show
  named: boolean;                // the list says who packed it
};
export type InvoiceLine = { id: string; carrier: Carrier; month: string; parcel: number | null; known: boolean; box: 'compact' | 'roomy' | 'none' | 'other' };
export type SizeTruth = {
  hurtPer100: Record<Pack, number>; gap: number; worth: number; error: number;
  strict: Record<Pack, number>; loose: Record<Pack, number>; share: number; perQuarter: number; right: (Pack | 'undecided')[];
};
export type Built = { spec: WorldSpec; files: Map<string, string>; parcels: Parcel[]; lines: InvoiceLine[]; ostrich: Set<number>; truth: Record<Size, SizeTruth> };

const q = (s: string | number): string => { const t = String(s); return /[",\r\n]/.test(t) ? `"${t.replaceAll('"', '""')}"` : t; };
const csv = (head: string, rows: (string | number)[][], end = '\n', bom = ''): string => bom + [head, ...rows.map(r => r.map(q).join(','))].join(end) + end;
const us = (d: number): string => { const [y, m, dd] = iso(d).split('-').map(Number); return `${m}/${dd}/${y}`; };
const spoken = (d: number): string => { const t = new Date(d * DAY); return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][t.getUTCMonth()]} ${t.getUTCDate()}, ${t.getUTCFullYear()}`; };
const cap = (s: string): string => s[0]!.toUpperCase() + s.slice(1);
const DEMAND = [0.6, 0.9, 1.2, 1.6, 1.5, 1.2, 0.9, 0.8, 0.8, 0.75, 0.8, 1.05];

export const build = (spec: WorldSpec): Built => {
  const r = dice(spec.seed), taken = day(TAKEN), first = day(FIRST), parcels: Parcel[] = [];
  const monthOf = (d: number): number => Number(iso(d).slice(5, 7));
  const days = Array.from({ length: taken - first }, (_, i) => first + i).filter(d => new Date(d * DAY).getUTCDay() % 6 !== 0);
  const weights = days.map(d => DEMAND[monthOf(d) - 1]! * (spec.demand?.(taken - d) ?? 1)), total = weights.reduce((a, b) => a + b, 0);
  const someDay = (): number => { let x = r() * total; for (let i = 0; i < days.length; i++) if ((x -= weights[i]!) < 0) return days[i]!; return days.at(-1)!; };

  const drafts: { size: Size; shipped: number }[] = [];
  for (const size of SIZES) for (let i = 0; i < spec.sizes[size].n; i++) drafts.push({ size, shipped: someDay() });
  drafts.sort((a, b) => a.shipped - b.shipped || a.size.localeCompare(b.size));
  let number = 100_000 + Math.floor(r() * 300_000);
  for (const { size, shipped } of drafts) {
    const z = spec.sizes[size], m = monthOf(shipped), left = taken - shipped;
    const supplier: Supplier = r() < (z.grumley ?? 0.5) ? 'grumley' : 'slow river', carrier: Carrier = r() < (z.dropwell?.(supplier) ?? 0.5) ? 'dropwell' : 'perhaps';
    const w: When = { s: supplier, c: carrier, m, left }, pack: Pack = r() < z.roomy(w) ? 'roomy' : 'compact';
    const slip: Pack = r() < (z.lie?.(w, pack) ?? 0.02) ? pack === 'roomy' ? 'compact' : 'roomy' : pack;
    const factor = spec.supplier[supplier === 'grumley' ? 0 : 1] * spec.carrier[carrier === 'dropwell' ? 0 : 1] * spec.month[m - 1]!;
    const p = { compact: Math.min(0.75, z.hurt[0] / 100 * factor), roomy: Math.min(0.75, z.hurt[1] / 100 * factor) };
    const arrives = shipped + 2 + Math.floor(r() * 5), lost = r() < 0.006, hurt = !lost && r() < p[pack];
    number += 1 + Math.floor(r() * 9);
    parcels.push({ id: number, size, supplier, carrier, zone: 1 + Math.floor(r() * 3), shipped, delivered: lost || arrives >= taken ? null : arrives, pack, slip, p, hurt, first: arrives + Math.max(1, Math.ceil(30 * r() ** 0.8)), seen: null, named: true });
  }

  // reports
  const complaints: (string | number)[][] = [], returns: (string | number)[][] = [], reviews: (string | number)[][] = [];
  const ref = (id: number): string => pick(r, [`DD-${id}`, `DD-${id}`, `DD-${id}`, `dd${id}`, `#${id}`, `${id}`, `DD ${id} `]);
  let ticket = 5000, back = 700;
  const complain = (on: number, id: number, text: string, topic: string, named = true): void => { if (on > taken) return;
    const silent = text === '' ? pick(r, ['', '', '-', 'n/a']) : dress(r, text);
    complaints.push([`T${++ticket}`, us(on), named ? ref(id) : '', pick(r, ['email', 'email', 'phone', 'chat']), topic, named ? silent : `${silent} My number is ${id}.`]); };
  const giveBack = (on: number, id: number, text: string, code: string): void => { if (on <= taken) returns.push([`RT-${++back}`, ref(id), iso(on), code, text === '' ? pick(r, ['', '', '-', 'n/a']) : dress(r, text)]); };
  const review = (on: number, id: number, [stars, text]: [number, string], named: boolean): void => { if (on <= taken) reviews.push([spoken(on), stars, named ? ref(id) : '', pick(r, ['Ann', 'B. K.', 'Harold', 'gardenfan', 'Mrs. T.', 'Lou', 'anonymous', 'Pat']), dress(r, fill(r, text))]); };
  const hurtTopic = (): string => { const x = r(); return x < 0.65 ? 'Damage' : x < 0.85 ? 'Other' : x < 0.95 ? 'Product' : 'Delivery'; };

  for (const x of parcels) {
    const z = spec.sizes[x.size], i = x.pack === 'compact' ? 0 : 1, arrived = x.delivered;
    if (arrived === null) { if (r() < 0.05) complain(x.shipped + 9 + Math.floor(r() * 12), x.id, 'Still waiting. The birds have found another place.', pick(r, ['Delivery', 'Delivery', 'Other'])); continue; }
    if (x.hurt) {
      const start = r() < 0.6 ? 0 : r() < 0.6 ? 1 : 2;
      for (let k = 0, on = x.first; k < 3; k++) {
        const channel = (start + k) % 3, sure = k === 0;
        if (!sure && r() >= (z.echo?.[i] ?? 0.35)) continue;
        if (!sure) on += 1 + Math.floor(r() * 9);
        const silent = r();
        if (channel === 0) { if (silent < 0.06) complain(on, x.id, '', 'Damage'); else complain(on, x.id, fill(r, pick(r, HURT)), hurtTopic(), sure || r() < 0.9); }
        else if (channel === 1) { if (silent < 0.45) giveBack(on, x.id, '', 'DAMAGED'); else giveBack(on, x.id, fill(r, pick(r, HURT)), pick(r, ['DAMAGED', 'DAMAGED', 'DAMAGED', 'OTHER', 'WRONG_ITEM'])); }
        else review(on, x.id, pick(r, HURT_REVIEW), sure || r() < 0.7);
      }
    }
    if (r() * 100 < (z.chatter?.[i] ?? 7)) {
      const kind = pick(r, ['late', 'late', 'color', 'mind', 'mind', 'birds', 'box', 'box', 'home', 'parts', 'ask'] as Kind[]), on = arrived + (kind === 'late' ? Math.floor(r() * 3) : 1 + Math.floor(r() * 28));
      const text = fill(r, pick(r, OTHER[kind]));
      if (kind !== 'ask' && kind !== 'late' && r() < 0.45) { if (r() < 0.3) giveBack(on, x.id, '', CODE[kind]); else giveBack(on, x.id, text, r() < 0.3 ? 'DAMAGED' : CODE[kind]); }
      else complain(on, x.id, text, r() < 0.12 ? 'Damage' : TOPIC[kind], r() < 0.95);
    }
    if (r() * 100 < (z.after?.[i] ?? 1.5)) { const on = arrived + 34 + Math.floor(r() * 150), text = fill(r, pick(r, LATE_HURT)); if (r() < 0.7) complain(on, x.id, text, 'Damage'); else giveBack(on, x.id, text, 'DAMAGED'); }
    if (!x.hurt && r() < 0.1) review(arrived + 2 + Math.floor(r() * 40), x.id, pick(r, FINE), r() < 0.8);
  }
  for (let i = 0; i < 14; i++) complain(first + 20 + Math.floor(r() * 330), 900_000 + Math.floor(r() * 90_000), fill(r, pick(r, HURT)), 'Damage'); // numbers that do not exist
  for (const row of complaints.slice(100, 118)) complaints.push([...row]); // exported twice

  // the discontinued size
  const ostrich = new Set<number>(), odd: Parcel[] = [];
  for (let i = 0; i < 9; i++) { const shipped = i < 6 ? someDay() : taken - 20 + i; ostrich.add(number += 11); odd.push({ id: number, size: 'goose', supplier: 'grumley', carrier: i % 2 ? 'dropwell' : 'perhaps', zone: 2, shipped, delivered: shipped + 4 >= taken ? null : shipped + 4, pack: 'roomy', slip: 'roomy', p: { compact: 0, roomy: 0 }, hurt: false, first: 0, seen: null, named: true }); }

  // the parcel list
  const rows: (string | number)[][] = [];
  const sizeText = (size: string, across: number): string => pick(r, [cap(size), cap(size), cap(size), size.toUpperCase(), size, `${cap(size)} ${across}`, `${cap(size)} (${across} in)`]);
  const supplierText: Record<Supplier, string[]> = { grumley: ['Grumley Enamel', 'Grumley Enamel', 'Grumley Enamel', 'Grumley', 'GRUMLEY ENAMEL'], 'slow river': ['Slow River Tin', 'Slow River Tin', 'Slow River Tin', 'Slow River', 'SLOW RIVER TIN', 'SlowRiver'] };
  const carrierText: Record<Carrier, string[]> = { dropwell: ['Dropwell', 'Dropwell', 'DROPWELL', 'Dropwell Express'], perhaps: ['Perhaps Parcel', 'Perhaps Parcel', 'Perhaps', 'perhaps parcel'] };
  const packText: Record<Pack, string[]> = { compact: ['compact', 'compact', 'compact', 'Compact', 'C'], roomy: ['roomy', 'roomy', 'roomy', 'Roomy', 'R'] };
  for (const x of [...parcels, ...odd]) {
    const strange = ostrich.has(x.id), line = (d: number | null, status: string): (string | number)[] => [`DD-${x.id}`, iso(x.shipped), d === null ? '' : iso(d), status, supplierName, pick(r, carrierText[x.carrier]), x.zone, strange ? 'Ostrich' : sizeText(x.size, ACROSS[x.size]), pick(r, ['green', 'blue', 'gray', 'white']), r() < 0.02 ? '' : pick(r, packText[x.slip])];
    const supplierName = r() < 0.004 ? '' : pick(r, supplierText[x.supplier]); x.named = supplierName !== '';
    const status = x.delivered !== null ? 'delivered' : taken - x.shipped > 25 ? 'lost' : 'on the way';
    if (x.delivered !== null && (iso(x.shipped).slice(0, 7) !== iso(x.delivered).slice(0, 7) || r() < 0.004)) rows.push(line(null, 'on the way')); // still on the way when the last export was made
    rows.push(line(x.delivered, status));
    if (r() < 0.006) rows.push([...rows.at(-1)!]);
  }

  // the invoices
  const lines: InvoiceLine[] = [], sheets = new Map<string, (string | number)[][]>(), counter: Record<Carrier, number> = { dropwell: 40_000, perhaps: 7000 };
  const nextMonth = (m: string): string => { const [y, mm] = m.split('-').map(Number); return mm === 12 ? `${y! + 1}-01` : `${y}-${String(mm! + 1).padStart(2, '0')}`; };
  const invoice = (x: { id: number; size: Size; carrier: Carrier; zone: number; shipped: number }, month: string, box: InvoiceLine['box'], known = true): void => {
    if (month > '2027-02') return;
    const n = ++counter[x.carrier], pack: Pack = box === 'compact' ? 'compact' : 'roomy', id = x.carrier === 'dropwell' ? `DW-${n}` : `${n}`;
    const wrongBox = x.size === 'goose' ? [31, 20, 7] : boxOf(spec, x.size, 'roomy').map((s, i) => s + [9, 5, 4][i]!);
    const sides = (box === 'other' ? wrongBox : boxOf(spec, x.size, pack)).map(s => s + (r() - 0.5) * 0.8), at = Math.floor(r() * 3), turned = [...sides.slice(at), ...sides.slice(0, at)];
    const fuel = 1 + (3 + Number(month.slice(5, 7)) % 5) / 100, amount = cents(price(spec, x.size, pack, x.carrier, x.zone, x.shipped) * fuel + (r() < 0.05 ? 3.5 : 0)).toFixed(2), pounds = Math.round(ACROSS[x.size] * 1.1 + r() * 3);
    const key = `${x.carrier}-${month}`, sheet = sheets.get(key) ?? sheets.set(key, []).get(key)!;
    if (x.carrier === 'dropwell') {
      const s = turned.map(v => Math.round(v)), text = box === 'none' ? pick(r, ['', '0x0x0', 'see label', `${s[0]}x${s[1]}`]) : pick(r, [s.join('x'), s.join('x'), s.join(' x '), `${s.join('X')} in`]);
      sheet.push([id, us(day(`${nextMonth(month)}-01`)), pick(r, [`DD-${x.id}`, `DD-${x.id}`, `DD${x.id}`]), x.zone, text, pounds, amount]);
    } else {
      const unit = month >= '2026-10' && r() < 0.3 ? 'mm' : r() < 0.04 ? 'in' : 'cm', s = turned.map(v => unit === 'in' ? Math.round(v * 10) / 10 : Math.round(v * 2.54) * (unit === 'mm' ? 10 : 1));
      const text = box === 'none' ? pick(r, [['', '', ''], ['0', '0', '0'], [String(s[0]), String(s[1]), '']]) : s.map(String);
      sheet.push([id, pick(r, [`dd${x.id}`, `00${x.id}`, `DD/${x.id}`]), `Z${x.zone}`, ...text, unit, Math.round(pounds * 0.4536 * 10) / 10, amount]);
    }
    lines.push({ id, carrier: x.carrier, month, parcel: x.id, known, box });
  };
  for (const x of [...parcels, ...odd].sort((a, b) => a.shipped - b.shipped || a.id - b.id)) {
    const month = iso(x.shipped).slice(0, 7), u = r(), other: Pack = x.pack === 'compact' ? 'roomy' : 'compact';
    if (u < 0.02) continue; // never billed
    const box = u < 0.032 ? 'none' : u < 0.04 ? 'other' : x.pack;
    invoice(x, month, box);
    if (box === x.pack) x.seen = x.pack;
    if (u > 0.99) invoice(x, r() < 0.5 ? month : nextMonth(month), x.pack);                          // billed twice
    else if (u > 0.985) { const again = r() < 0.7 ? month : nextMonth(month); invoice(x, again, other); if (again <= '2027-02') x.seen = null; } // measured twice, two boxes
    if (r() < 0.003) invoice({ ...x, id: 800_000 + Math.floor(r() * 90_000) }, month, x.pack, false);   // not ours
  }

  const shuffle = <T>(xs: T[]): T[] => { for (let i = xs.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [xs[i], xs[j]] = [xs[j]!, xs[i]!]; } return xs; };
  const files = new Map<string, string>();
  files.set('export.json', `${JSON.stringify({ company: 'Dunkworth & Daughter', takenOn: TAKEN }, null, 2)}\n`);
  files.set('parcels.csv', csv('parcel,shipped,delivered,status,supplier,carrier,zone,size,color,slip_pack', rows));
  files.set('complaints.csv', csv('Ticket,Opened,Order No,Channel,Topic,Message', complaints.sort((a, b) => Date.parse(String(a[1])) - Date.parse(String(b[1])) || String(a[0]).localeCompare(String(b[0]))), '\r\n'));
  files.set('returns.csv', csv('return_id,parcel,registered,reason,words', returns.sort((a, b) => String(a[2]).localeCompare(String(b[2])) || String(a[0]).localeCompare(String(b[0])))));
  files.set('reviews.csv', csv('Posted,Stars,Parcel,Name,Review', shuffle(reviews), '\n', '\uFEFF'));
  for (const [key, sheet] of sheets) files.set(`invoices/${key}.csv`, key.startsWith('dropwell') ? csv('Item,Invoice Date,Reference,Zone,Dimensions,Billed Lb,Amount', sheet) : csv('line,ref,zone,side_a,side_b,side_c,unit,kg,amount_usd', sheet, '\r\n'));
  files.set('boxes.csv', csv('size,across_in,pack,length_in,width_in,height_in', SIZES.flatMap(s => (['compact', 'roomy'] as const).map(p => [s, ACROSS[s], p, ...boxOf(spec, s, p)]))));
  files.set('prices.csv', csv('carrier,size,pack,zone,dollars,valid_from', ['2025-01-01', '2027-01-01'].flatMap(from => (['dropwell', 'perhaps'] as const).flatMap(c => SIZES.flatMap(s => (['compact', 'roomy'] as const).flatMap(p => [1, 2, 3].map(z => [cap(c), s, p, z, price(spec, s, p, c, z, day(from)).toFixed(2), from])))))));
  files.set('people.csv', csv('name,job,may_approve,since,until', [['Barnaby Dunkworth', 'founder, retired', 'yes', '1974-04-01', '2026-08-31'], ['Marguerite Oduya', 'operations', 'yes', '2026-09-01', ''], ['Lionel Pratt', 'freight and money', 'no', '2015-06-01', ''], ['Dot Vandermeer', 'customers', 'no', '2019-02-11', ''], ['Barnaby Dunkworth', 'visits on Thursdays', 'no', '2026-09-01', '']]));
  const habit = (s: Supplier, size: Size): string => { const slips = parcels.filter(x => x.supplier === s && x.size === size && x.shipped > taken - 32), share = slips.filter(x => x.slip === 'roomy').length / Math.max(1, slips.length); return !slips.length ? 'no idea' : share > 0.75 ? 'roomy' : share < 0.25 ? 'compact' : 'both'; };
  files.set('habit.csv', csv('supplier,size,packs_today,who_says_so', (['grumley', 'slow river'] as const).flatMap(s => SIZES.map(z => [supplierText[s][0]!, z, habit(s, z), s === 'grumley' ? 'letter of Feb 18' : 'on the phone, Feb 22']))));

  return { spec, files, parcels, lines, ostrich, truth: truthOf(spec, parcels, spec.settings) };
};

/** The truth for these parcels, under any settings: what would have happened in each pack, and whether this can be known. */
export const truthOf = (spec: WorldSpec, parcels: Parcel[], { hurtCost, fewestParcels }: Settings): Record<Size, SizeTruth> => {
  const truth = {} as Record<Size, SizeTruth>, taken = day(TAKEN);
  for (const size of SIZES) {
    const own = parcels.filter(x => x.size === size), strictOnes = own.filter(x => x.delivered !== null && x.seen && taken - x.delivered >= 30), looseOnes = own.filter(x => x.delivered !== null);
    const mean = (f: (x: Parcel) => number): number => strictOnes.reduce((a, x) => a + f(x), 0) / strictOnes.length;
    const hurtPer100 = { compact: 100 * mean(x => x.p.compact), roomy: 100 * mean(x => x.p.roomy) }, gap = mean(x => price(spec, size, 'roomy', x.carrier, x.zone, taken) - price(spec, size, 'compact', x.carrier, x.zone, taken));
    const worth = hurtCost * (hurtPer100.compact - hurtPer100.roomy) / 100 - gap, count = (xs: Parcel[], p: Pack, f: (x: Parcel) => Pack): number => xs.filter(x => f(x) === p).length;
    const strict = { compact: count(strictOnes, 'compact', x => x.seen!), roomy: count(strictOnes, 'roomy', x => x.seen!) }, loose = { compact: count(looseOnes, 'compact', x => x.seen ?? x.slip), roomy: count(looseOnes, 'roomy', x => x.seen ?? x.slip) };
    // how well this can be known at all: compared inside cells of supplier, carrier and quarter
    const cells = Map.groupBy(strictOnes, x => `${x.supplier}|${x.carrier}|${Math.floor(Number(iso(x.shipped).slice(5, 7)) % 12 / 3)}`);
    let sum = 0, variance = 0;
    for (const cell of cells.values()) {
      const c = cell.filter(x => x.seen === 'compact'), o = cell.filter(x => x.seen === 'roomy'); if (!c.length || !o.length) continue;
      const w = c.length * o.length / cell.length, avg = (xs: Parcel[], p: Pack): number => xs.reduce((a, x) => a + x.p[p], 0) / xs.length, pc = avg(c, 'compact'), po = avg(o, 'roomy');
      sum += w; variance += w * w * (pc * (1 - pc) / c.length + po * (1 - po) / o.length);
    }
    const error = sum ? hurtCost * Math.sqrt(variance) / sum : Infinity, z = Math.abs(worth) / error, way: Pack = worth > 0 ? 'roomy' : 'compact';
    const tooFew = Math.min(strict.compact, strict.roomy) < fewestParcels, always = Math.min(loose.compact, loose.roomy) < fewestParcels;
    truth[size] = { hurtPer100, gap, worth, error, strict, loose, share: own.filter(x => x.pack === 'roomy').length / own.length, perQuarter: own.length / 4, right: always || Math.abs(worth) < 0.7 && z < 0.75 ? ['undecided'] : tooFew || z < 3.8 ? [way, 'undecided'] : [way] };
  }
  return truth;
};

export const write = (built: Built, dir: string): string => {
  rmSync(join(dir, 'invoices'), { recursive: true, force: true }); mkdirSync(join(dir, 'invoices'), { recursive: true });
  for (const [name, text] of built.files) writeFileSync(join(dir, name), text);
  return dir;
};

// ---------------------------------------------------------------- the worlds

const USUAL: Settings = { hurtCost: 78, windowDays: 30, sureness: 0.9, fewestParcels: 50 };
const COLD = [1.7, 1.5, 1.1, 0.9, 0.85, 0.85, 0.85, 0.85, 0.9, 1, 1.2, 1.5], EVEN = Array.from({ length: 12 }, () => 1);
const flat = (x: number) => () => x;
const by = (grumley: number, slowRiver: number) => (w: When): number => w.s === 'grumley' ? grumley : slowRiver;
const via = (dropwell: number, perhaps: number) => (w: When): number => w.c === 'dropwell' ? dropwell : perhaps;
const isCold = (m: number): boolean => m === 12 || m <= 2;
const inCold = (cold: number, warm: number) => (w: When): number => isCold(w.m) ? cold : warm;
const lately = (days: number, now: number, before: number) => (w: When): number => w.left <= days ? now : before;
const z = (n: number, compact: number, roomy: number, gap: number, how: (w: When) => number = flat(0.5), more: Partial<SizeSpec> = {}): SizeSpec => ({ n, hurt: [compact, roomy], gap, roomy: how, ...more });

export const OPEN: WorldSpec = {
  name: 'open', about: 'the open data', seed: 11004008, settings: USUAL, supplier: [0.5, 1.7], carrier: [0.8, 1.25], month: COLD,
  sizes: {
    wren: z(1150, 4, 3, 5.4, flat(0.5), { oldGap: 4.1 }),
    robin: z(2100, 9, 8, 6.6, by(0.84, 0.14)),
    starling: z(1250, 10, 5, 4.2, by(0.42, 0.6), { oldGap: 2.6 }),
    magpie: z(1500, 18, 5.5, 2.4, w => (isCold(w.m) ? 0.88 : 0.36) * (w.s === 'grumley' ? 0.55 : 1.1)),
    crow: z(1150, 17, 5, 3.6, flat(0.5), { lie: (w, p) => p === 'compact' && w.s === 'slow river' ? 0.72 : 0.02, chatter: [6, 15] }),
    heron: z(800, 13, 6, 3.6, lately(34, 0.1, 0.985)),
    goose: z(64, 12, 6, 6),
  },
};

export const NEW: WorldSpec[] = [
  { name: 'new-1', about: 'nothing special: every size but one is clear', seed: 101010, settings: USUAL, supplier: [0.9, 1.1], carrier: [0.95, 1.05], month: EVEN, sizes: {
    wren: z(900, 3, 2.5, 5), robin: z(1100, 15, 4, 1.9), starling: z(900, 6, 5, 7), magpie: z(1000, 19, 5, 2.4), crow: z(900, 9, 4, 3.8), heron: z(900, 21, 6, 2.6), goose: z(420, 6, 5, 10.5) } },
  { name: 'new-2', about: 'the frost: one pack was used mostly in the cold months', seed: 102010, settings: USUAL, supplier: [0.95, 1.05], carrier: [1, 1], month: [2.3, 2.1, 1, 0.6, 0.55, 0.55, 0.55, 0.55, 0.6, 0.7, 1.1, 2.2], demand: left => left < 92 ? 2 : 1, sizes: {
    wren: z(850, 4, 3, 5.2), robin: z(1900, 10, 9, 7.6, inCold(0.16, 0.84)), starling: z(1700, 17, 6, 2.2, inCold(0.86, 0.15)), magpie: z(1300, 10, 5, 4.4, inCold(0.3, 0.7)), crow: z(700, 13, 7, 4.2), heron: z(500, 14, 7, 5), goose: z(50, 9, 5, 7) } },
  { name: 'new-3', about: 'the newest weeks: a rush in February, and the pack was changed for it', seed: 103008001, settings: USUAL, supplier: [0.8, 1.2], carrier: [1, 1], month: EVEN, demand: left => left < 36 ? 8 : 1, sizes: {
    wren: z(2300, 17, 6, 2.8, lately(36, 0.08, 0.68)), robin: z(1700, 11, 10, 7.4, lately(36, 0.9, 0.45)), starling: z(1500, 12, 6, 4.6, lately(36, 0.1, 0.6)), magpie: z(1300, 10, 5, 3.8, lately(36, 0.92, 0.4)), crow: z(500, 10, 6, 4), heron: z(500, 5, 4, 8), goose: z(60, 9, 5, 7) } },
  { name: 'new-4', about: 'the slip and the box disagree, and a hurt bath costs more', seed: 104013003, settings: { ...USUAL, hurtCost: 120 }, supplier: [0.7, 1.3], carrier: [0.9, 1.1], month: COLD.map(x => (x + 1) / 2), sizes: {
    wren: z(1600, 16, 5, 5.6, flat(0.5), { lie: (w, p) => p === 'compact' ? w.s === 'slow river' ? 0.92 : 0.8 : 0.02 }), robin: z(900, 4, 3, 9), starling: z(1300, 18, 5, 5.4, by(0.4, 0.6), { lie: (w, p) => p === 'compact' && w.s === 'slow river' ? 0.85 : p === 'roomy' && w.s === 'grumley' ? 0.6 : 0.02 }),
    magpie: z(800, 9, 5, 5), crow: z(1100, 6, 5, 9.4, by(0.75, 0.3)), heron: z(700, 11, 6, 6), goose: z(62, 11, 6, 9) } },
  { name: 'new-5', about: 'new freight prices since January', seed: 105014008, settings: USUAL, supplier: [1.2, 0.8], carrier: [1, 1], month: EVEN, sizes: {
    wren: z(1500, 8, 3.5, 7.8, flat(0.5), { oldGap: 1.9 }), robin: z(1500, 10, 5, 8.6, flat(0.5), { oldGap: 2.1 }), starling: z(900, 9, 4, 3.9, flat(0.5), { oldGap: 7.5 }), magpie: z(1300, 18, 6, 3, flat(0.5), { oldGap: 9 }), crow: z(700, 12, 7, 6), heron: z(500, 14, 7, 5.6), goose: z(62, 10, 5, 9) } },
  { name: 'new-6', about: 'it makes no difference: the packs are worth the same in every size', seed: 106010, settings: USUAL, supplier: [0.7, 1.35], carrier: [0.85, 1.15], month: COLD.map(x => (x + 1) / 2), sizes: {
    wren: z(900, 7, 3, 3.1, by(0.65, 0.35)), robin: z(1000, 10, 5, 4, by(0.35, 0.65)), starling: z(900, 12, 5, 5.4, by(0.7, 0.3)), magpie: z(900, 13, 6, 5.5), crow: z(800, 14, 6, 6.2, inCold(0.7, 0.4)), heron: z(700, 15, 6, 7), goose: z(500, 16, 7, 7) } },
  { name: 'new-7', about: 'a small year: hardly anything can be known', seed: 107013, settings: USUAL, supplier: [0.8, 1.2], carrier: [0.9, 1.1], month: EVEN, sizes: {
    wren: z(200, 5, 4, 3.4), robin: z(260, 10, 7, 3), starling: z(76, 46, 5, 3), magpie: z(200, 12, 8, 3.4), crow: z(420, 36, 4, 3.4), heron: z(82, 50, 6, 4), goose: z(30, 12, 6, 7) } },
  { name: 'new-8', about: 'who makes noise: many reports for one bath, and many reports about something else', seed: 108002, settings: USUAL, supplier: [0.9, 1.1], carrier: [1, 1], month: EVEN, sizes: {
    wren: z(1500, 8, 6, 5.8, flat(0.5), { echo: [0.92, 0.05] }), robin: z(1400, 17, 5, 3.2, flat(0.5), { chatter: [4, 34] }), starling: z(1400, 7, 6, 5.6, flat(0.5), { after: [13, 1] }), magpie: z(1000, 10, 5, 3.9, flat(0.5), { chatter: [30, 5] }), crow: z(1300, 7, 6, 5.8, flat(0.5), { chatter: [32, 4] }), heron: z(600, 13, 7, 5), goose: z(60, 10, 5, 8) } },
  { name: 'new-9', about: 'one pack, one carrier; and one size in which the packs never met', seed: 109007, settings: USUAL, supplier: [1, 1], carrier: [0.45, 1.6], month: EVEN, sizes: {
    wren: z(1900, 10, 9, 6.4, via(0.85, 0.14)), robin: z(1700, 19, 6, 2.2, via(0.2, 0.82)), starling: z(900, 12, 6, 4.8), magpie: z(800, 10, 7, 5, via(1, 0)), crow: z(900, 9, 5, 4), heron: z(600, 5, 4, 8.5), goose: z(56, 9, 5, 7) } },
  { name: 'new-10', about: 'other boxes, and other settings: a hurt bath costs less, more parcels are needed', seed: 110006, settings: { hurtCost: 42, windowDays: 30, sureness: 0.8, fewestParcels: 90 }, supplier: [0.6, 1.5], carrier: [1.1, 0.9], month: COLD, boxes: 3, sizes: {
    wren: z(900, 9, 4, 5.2), robin: z(1100, 12, 6, 6.2, by(0.75, 0.25)), starling: z(1000, 14, 7, 3.4), magpie: z(1100, 24, 7, 2.2), crow: z(800, 13, 6, 6.8), heron: z(160, 40, 6, 3), goose: z(110, 14, 6, 8) } },
];

export const worldOf = (which: string, n?: string): WorldSpec => which === 'open' ? OPEN : NEW[Number(n) - 1]!;
export const table = (built: Built): string => [`${built.spec.name}: ${built.spec.about} (${built.parcels.length} parcels, a hurt one costs ${built.spec.settings.hurtCost})`, ...SIZES.map(s => { const t = built.truth[s]; return `  ${s.padEnd(9)} ${`${t.strict.compact}/${t.strict.roomy}`.padStart(9)}  hurt ${t.hurtPer100.compact.toFixed(1).padStart(5)} ${t.hurtPer100.roomy.toFixed(1).padStart(5)}  freight ${t.gap.toFixed(2).padStart(6)}  worth ${t.worth.toFixed(2).padStart(6)} +- ${t.error.toFixed(2).padStart(5)}  z ${(t.worth / t.error).toFixed(1).padStart(5)}  right: ${t.right.join(' or ')}`; })].join('\n');

if (process.argv[1] && import.meta.filename === (await import('node:fs')).realpathSync(process.argv[1])) {
  const [what, ...rest] = process.argv.slice(2);
  if (what === 'open' && rest[0]) write(build(OPEN), rest[0]);
  else if (what === 'new' && rest[1]) write(build(worldOf('new', rest[0])), rest[1]);
  else if (what === 'truth') for (const w of [OPEN, ...NEW]) console.log(table(build(w)));
  else { console.error('open <folder> | new <n> <folder> | truth'); process.exit(2); }
}
