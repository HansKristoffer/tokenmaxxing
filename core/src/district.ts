/**
 * The town's quarters: small parts of it with a character of their own, on their own ground inside the roads. A
 * quarter is data: what its ground is, and the things that stand on it, a good many of which one can use. The map, the
 * walls a bullet or a car runs into, what E says and both renderers all read the same list, so a new quarter is one file
 * here and one that draws it.
 *
 * What a use does is for show: the server only passes on that somebody did it (`thingUsed`), and everybody in town sees
 * and hears it. Seats and coffee work as they do elsewhere (`LEGEND`).
 */

import { LILLE_BY } from "./districts/lille-by.ts";
import { NUSANTARA_MINI } from "./districts/nusantara-mini.ts";
import { OLD_TOWN_THINGS } from "./districts/old-town.ts";
import type { Stuff } from "./fps/solids.ts";
import type { Box } from "./old-town.ts";

export { OLD_TOWN_THINGS };

/** What a thing's tiles are on the map: something in the way, a seat, a counter that pours, or something to walk on. */
export const THING = "⟐";
export const THING_SEAT = "⟑";
export const THING_POURS = "⟒";
export const THING_FLOOR = "⟓";

/** Something that stands in a quarter, or in the old town: a house, a gong, a hen coop. `(x, y)` is its north-west tile. */
export interface Thing {
  /** Its own in all of town, `<quarter>.<name>` (`old-town.<name>` in the old town). */
  id: string;
  /** As in "Look at the gong", its article with it. */
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** What E on it says, when it has no use. */
  text: string;
  /** Its top, in tiles, for what runs into it. 0 lets cars and bullets over it; people walk round it still. */
  high: number;
  stuff: Stuff;
  /** Where it is solid, in tiles from its corner, when that is less than all its ground: posts, a gate's two halves. */
  solid?: readonly Box[];
  /** Something to sit on, to be poured a coffee from, or to walk over (a bridge, a stage). Otherwise it is in the way. */
  is?: "seat" | "pours" | "floor";
  /** One can use it: what the key says ("Strike the gong"), and how many ways there are (the notes of a gamelan). */
  use?: {
    verb: string;
    ways: number;
    /** What the one who does it is told; a line per way, or one for all. */ says: readonly string[];
    /**
     * It is left as somebody left it, for everybody and whoever comes later: a flag up or down. It stands at way 0
     * until it is used, and each use takes it on to the next. Anything else is over by itself.
     */
    stays?: true;
    /**
     * Its ways are a choice, not chance: what each is called on its key ("ji"), in the row of keys whoever stands at it
     * sees. One for each way.
     */
    keys?: readonly string[];
  };
}

export interface District {
  id: "lille-by" | "nusantara-mini";
  name: string;
  /** Its ground, all of it: nothing else in town stands or grows here. */
  box: Box;
  /** What lies on it, a later one over an earlier one: any walkable tile, water (`~`), hedges, trees. The rest is grass. */
  ground: readonly {
    ch: string;
    box: Box;
    /** It stands over what was laid there before it, and does not take its place: a bridge, a hall in a lake. */
    over?: true;
  }[];
  things: readonly Thing[];
  /** Posts nobody drives between, on the corners of tiles like the old town's `BOLLARDS`. */
  posts?: readonly (readonly [number, number])[];
}

export const DISTRICTS: readonly District[] = [LILLE_BY, NUSANTARA_MINI];

/** Every thing in town: the old town's, and each quarter's. */
export const THINGS: readonly Thing[] = [...OLD_TOWN_THINGS, ...DISTRICTS.flatMap((d) => d.things)];

const AT = new Map<string, Thing>();
const BY_ID = new Map<string, Thing>();
for (const t of THINGS) {
  BY_ID.set(t.id, t);
  for (let y = t.y; y < t.y + t.h; y++) for (let x = t.x; x < t.x + t.w; x++) AT.set(`${x},${y}`, t);
}

/** The thing on tile (x, y) of the town, if any. */
export const thingAt = (x: number, y: number): Thing | undefined => AT.get(`${x},${y}`);
export const thingById = (id: unknown): Thing | undefined =>
  typeof id === "string" ? BY_ID.get(id) : undefined;
export const districtAt = (x: number, y: number): District | undefined =>
  DISTRICTS.find(({ box }) => x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3]);

/** Whether a quarter's pond lies on (x, y): open, or running on under what stands `over` it. */
export function isPond(x: number, y: number): boolean {
  let wet = false;
  for (const { ch, box, over } of districtAt(x, y)?.ground ?? [])
    if (x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3] && !over) wet = ch === "~";
  return wet;
}

/** How a thing that stays as it is left (`stays`) was left: which way, and when, in the server's time. */
export interface ThingLeft {
  way: number;
  at: number;
}

/** Somebody used a thing: which way of it, and who. */
export interface ThingUsed {
  thing: string;
  way: number;
  userId: number;
}
/** How fast one may use things: a gamelan has to be playable. */
export const USES_PER_MIN = 240;
