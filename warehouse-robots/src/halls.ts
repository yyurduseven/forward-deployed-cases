// What people know about a hall and no map says: what they call the aisles, and where nobody may stand.
// Winnie, Marge and Lin walk around once and fill this in. Cells are [x, y], counted from the wall on the left and the wall at the top, both 0.
import type { Cell } from '../floor/types.ts';

export type Hall = {
  /** Cells that may be driven through and never used for standing: a fire exit, a door. */
  keepFree: Cell[];
  /** Names with the first and the last cell of the area. The first one that fits counts. */
  names: [name: string, from: Cell, to: Cell][];
};
export const HALLS: Record<string, Hall> = {
  // the names and the green door are made up by us, like everything else here: the map that we were given does not show them
  'main-floor': {
    keepFree: [[38, 20], [38, 21]],
    names: [['front of the green door', [38, 19], [38, 22]], ['the aisle at the chargers', [1, 1], [38, 3]], ['Tomato Row', [1, 6], [38, 6]], ['the Beans', [1, 9], [38, 9]], ['Sweet Peas', [1, 12], [38, 12]], ['the Lettuce', [1, 15], [38, 15]], ['the space before the tables', [1, 18], [38, 23]]],
  },
  // these two doors are the way to the tables. Nobody stays in them anyway, and on this list they would only make jams
  'two-doors': { keepFree: [], names: [['the upper door', [21, 4], [21, 4]], ['the lower door', [21, 13], [21, 13]], ['the packing room', [22, 1], [31, 16]]] },
};
export const nameOf = (hall: Hall | undefined, x: number, y: number): string | null => hall?.names.find(([, a, b]) => x >= a[0] && x <= b[0] && y >= a[1] && y <= b[1])?.[0] ?? null;
