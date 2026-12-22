/**
 * The town as tiles: the square, then every building and lane where `town-plan.ts` puts them, then what grows and
 * stands on the ground that is left. Like the plan, a tile's scenery hangs on where it is and what is near it, not on
 * chance, so it is the same for everyone. In the shooter it is cover, so it comes in the sizes a fight wants: things
 * to hide behind (trees, sheds of logs) and things to shoot over (walls, boulders).
 */

import { JULE_GATE_BODY, JULE_GATE_DOOR } from "./julemarked.ts";
import { SHOP_BODY_CHAR, SHOP_DOOR_CHAR, type ShopId } from "./shoprooms.ts";
import {
  drift,
  fixedLots,
  GLADE,
  inWoods,
  type Lot,
  lanesOf,
  MEADOW,
  SQUARE,
  siteLot,
  speck,
} from "./town-plan.ts";

/** What only the town outside the square has (`LEGEND` in maps.ts says what each is). */
export const BOULDER = "●";
export const WOODPILE = "▤";
export const STONE_WALL = "▦";
export const STREET_LAMP = "ŀ";
export const LOG_SEAT = "▬";
export const CAMPFIRE = "☼";
export const SHELTER = "⌂";

/**
 * The square and what stands round it: the green in the north, the square south of it.
 *
 * The game looks at the town from the south-east, so what is tall stands at the back: the Inn with its front to
 * the square and the windmill (`Ŵ`) beside it, the pond with its jetty in the north-west corner. A path runs
 * from the north road between the pond and the Inn to the Inn's door, and on down across the Inn's lawn into
 * the square.
 *
 * The square fills the rest. Along its north edge a row of trees, hedges and flower beds in planters holds the
 * raid dungeon's gate and the coffee stand west of the middle, the star counter and the leaderboard east of
 * it (the middle is open). The fountain stands in its north half with a bench either side, the #1 model's
 * statue west of it. South of the fountain the paving is open: the holidays build there and the snail crosses
 * it. At the south end two lawns flank the way in from the south road: the picnic lawn in the west, the
 * graveyard in the east, low, so nothing stands between them and the camera.
 */
const CORE = [
  ",,,,,,,,,,,,,,,,,,,,",
  ",T.~~~~,..HHHHHHH...",
  ',.~~~~~,""HHHHHHH...',
  ',.~~~,,,."HHHHHHH...',
  ",T.~~~^,..HHHIHHH.ŴŴ",
  ',.""...,,,,,,,.K."ŴŴ',
  ',...........",......',
  ",L:::::::::::::::::L",
  ',:T^G^oT"::★"N"T::::',
  ",::::::B:FF:B:::::::",
  ",::::::B:FF:B:::::::",
  ",::::♛::::::::::::::",
  ",:::::::::::::::::::",
  ",:::::::::::::::::::",
  ",:::::::::::::::::::",
  ",L:::::::::::::::::L",
  ',......."::.......".',
  ',........::.".......',
];

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Grass kept round the outermost building or lane, before the ring of trees. */
const HEM = 2;
/** A building's front stays clear of anything tall this many tiles out, so its sign and its door show. */
const FRONT_CLEAR = 4;
/** No tree this many tiles from a building towards the camera (south-east): its crown would hang over the house. */
const VIEW_CLEAR = 4;
/** Lamps stand along the lanes about this far apart. */
const LAMP_EVERY = 8;

/** The tiles you can walk on, or step into, among those this file puts down. */
const OPEN = new Set([".", ",", ":", '"', "D", "I", "G", JULE_GATE_DOOR, ...Object.values(SHOP_DOOR_CHAR)]);

/** A building as its tiles: all wall but its door (the Julemarked's gate has three). */
function buildingTiles(id: ShopId | "julemarked" | null, lot: Lot): (x: number, y: number) => string {
  const [dx, dy] = lot.door;
  if (id === "julemarked")
    return (x, y) => (y === dy && Math.abs(x - dx) <= 1 ? JULE_GATE_DOOR : JULE_GATE_BODY);
  const [body, door] = id ? [SHOP_BODY_CHAR, SHOP_DOOR_CHAR[id]] : ["H", "D"];
  return (x, y) => (x === dx && y === dy ? door : body);
}

/** The town for companies on these sites. `rows[0][0]` is tile (x0, y0). */
export function townTiles(sites: readonly number[]): { rows: string[]; x0: number; y0: number } {
  const n = sites.length ? Math.max(...sites) + 1 : 0;
  const lanes = lanesOf(n);
  const built: [ShopId | "julemarked" | null, Lot][] = [...fixedLots()];
  for (const k of [...sites].sort((a, b) => a - b)) built.push([null, siteLot(k)]);

  // The box round all of it, the woods and the meadow included.
  let left: number = MEADOW.x;
  let top: number = GLADE.y - 6;
  let right: number = SQUARE.w - 1;
  let bottom: number = SQUARE.h - 1;
  const reach = (x: number, y: number) => {
    left = Math.min(left, x);
    top = Math.min(top, y);
    right = Math.max(right, x);
    bottom = Math.max(bottom, y);
  };
  for (const [x, y] of lanes) reach(x, y);
  for (const [, l] of built) {
    reach(l.x, l.y);
    reach(l.x + l.w - 1, l.y + l.h - 1);
  }
  const x0 = left - HEM - 1;
  const y0 = top - HEM - 1;
  const width = right + HEM + 1 - x0 + 1;
  const height = bottom + HEM + 1 - y0 + 1;

  const tiles = Array<string>(width * height).fill("");
  const slot = (x: number, y: number) => (y - y0) * width + (x - x0);
  const holds = (x: number, y: number) => x >= x0 && y >= y0 && x < x0 + width && y < y0 + height;
  const get = (x: number, y: number) => (holds(x, y) ? tiles[slot(x, y)]! : "T");
  const put = (x: number, y: number, ch: string) => {
    if (holds(x, y)) tiles[slot(x, y)] = ch;
  };
  const isFree = (x: number, y: number) => holds(x, y) && tiles[slot(x, y)] === "";

  for (const [x, y] of lanes) put(x, y, ",");
  CORE.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) put(x, y, row[x]!);
  });
  /** Lawn that nothing may be put on: doorsteps, and a building's view of the street. */
  const clear = new Uint8Array(width * height);
  for (const [id, lot] of built) {
    const tileAt = buildingTiles(id, lot);
    for (let y = lot.y; y < lot.y + lot.h; y++)
      for (let x = lot.x; x < lot.x + lot.w; x++) put(x, y, tileAt(x, y));
    const down = lot.front === "down";
    const wide = down ? lot.w : lot.h;
    for (let d = 1; d <= FRONT_CLEAR; d++)
      for (let i = 0; i < wide; i++) {
        const [x, y] = down ? [lot.x + i, lot.y + lot.h - 1 + d] : [lot.x + lot.w - 1 + d, lot.y + i];
        if (holds(x, y)) clear[slot(x, y)] = 1;
      }
  }

  // How far every tile is from the nearest building and the nearest lane, in steps.
  const from = (is: (ch: string) => boolean): Uint8Array => {
    const out = new Uint8Array(width * height).fill(99);
    const queue: number[] = [];
    tiles.forEach((ch, i) => {
      if (!is(ch)) return;
      out[i] = 0;
      queue.push(i);
    });
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k]!;
      const [x, y] = [(i % width) + x0, Math.floor(i / width) + y0];
      for (const [dx, dy] of SIDES) {
        if (!holds(x + dx, y + dy)) continue;
        const j = slot(x + dx, y + dy);
        if (out[j]! <= out[i]! + 1) continue;
        out[j] = out[i]! + 1;
        queue.push(j);
      }
    }
    return out;
  };
  const bodies = new Set([
    "H",
    "D",
    SHOP_BODY_CHAR,
    JULE_GATE_BODY,
    JULE_GATE_DOOR,
    ...Object.values(SHOP_DOOR_CHAR),
  ]);
  const toBuilding = from((ch) => bodies.has(ch));
  const toLane = from((ch) => ch === ",");
  const hidesHouse = (x: number, y: number) => {
    for (let k = 1; k <= VIEW_CLEAR; k++)
      for (const [dx, dy] of [
        [k, k],
        [k, k - 1],
        [k - 1, k],
      ] as const)
        if (bodies.has(get(x - dx, y - dy))) return true;
    return false;
  };
  const nearSquare = (x: number, y: number) => x >= -2 && y >= -2 && x < SQUARE.w + 2 && y < SQUARE.h + 2;

  // A thicket round it all that nobody walks through: a tree every third tile, bushes, stones and bits of old wall between.
  const thicket = (x: number, y: number) => {
    const roll = speck(x, y, 33);
    put(x, y, roll < 0.3 ? "T" : roll < 0.62 ? "^" : roll < 0.8 ? BOULDER : STONE_WALL);
  };
  for (let x = x0; x < x0 + width; x++) for (const y of [y0, y0 + height - 1]) thicket(x, y);
  for (let y = y0; y < y0 + height; y++) for (const x of [x0, x0 + width - 1]) thicket(x, y);
  glade(put);
  streetLamps(lanes, isFree, put, (x, y) => clear[slot(x, y)] === 1);
  walls(x0, y0, width, height, put, (x, y) => {
    if (!isFree(x, y)) return false;
    const i = slot(x, y);
    return (
      toBuilding[i]! >= 2 &&
      toLane[i]! >= 1 &&
      !clear[i] &&
      !inWoods(x, y) &&
      !inMeadow(x, y) &&
      !nearSquare(x, y)
    );
  });

  // The rest grows by itself.
  for (let y = y0; y < y0 + height; y++) {
    for (let x = x0; x < x0 + width; x++) {
      if (!isFree(x, y)) continue;
      const i = slot(x, y);
      const ch = growth(x, y, toBuilding[i]!, toLane[i]!, clear[i] === 1, nearSquare(x, y));
      put(x, y, ch === "T" && hidesHouse(x, y) ? (speck(x, y, 32) < 0.3 ? "^" : ".") : ch);
    }
  }
  // Behind some houses, the winter's firewood, against the wall.
  built.forEach(([id, lot], k) => {
    if (id || speck(lot.x, lot.y, 61) < 0.35) return;
    const [x, y] = lot.front === "down" ? [lot.x + 1 + (k % 3), lot.y - 1] : [lot.x - 1, lot.y + 1 + (k % 3)];
    for (const [px, py] of lot.front === "down"
      ? ([
          [x, y],
          [x + 1, y],
        ] as const)
      : ([
          [x, y],
          [x, y + 1],
        ] as const))
      if (get(px, py) !== "," && holds(px, py)) put(px, py, WOODPILE);
  });

  fillPockets(tiles, width, slot(9, 11));
  const rows: string[] = [];
  for (let y = 0; y < height; y++) rows.push(tiles.slice(y * width, (y + 1) * width).join(""));
  return { rows, x0, y0 };
}

const inMeadow = (x: number, y: number): boolean =>
  x >= MEADOW.x && y >= MEADOW.y - 1 && x < MEADOW.x + MEADOW.w && y <= MEADOW.y + MEADOW.h;

/** What grows on a free tile. */
function growth(
  x: number,
  y: number,
  toBuilding: number,
  toLane: number,
  clear: boolean,
  nearSquare: boolean,
): string {
  const roll = speck(x, y, 31);
  const bloom = drift(x * 0.33, y * 0.33, 23);
  // Mown for Easter's animals and their farmer: the flowers keep to its hem.
  if (inMeadow(x, y)) return (y < MEADOW.y || y >= MEADOW.y + MEADOW.h) && roll < 0.6 ? '"' : ".";
  if (clear) return bloom > 0.7 && roll < 0.35 && toLane > 1 ? '"' : ".";
  if (Math.hypot(x - GLADE.x, y - GLADE.y) < GLADE.r + 0.6) return roll < 0.12 ? '"' : ".";

  // Woods: the ones round the glade, and wild ground out where nobody has built.
  const wild = Math.min(toBuilding, toLane) >= 4;
  const woods = inWoods(x, y);
  if (woods || wild) {
    // Never more than a third of it shut, or the open ground falls apart into pockets. Thicker behind the town than
    // between it and the camera.
    const behind = Math.min(1, Math.max(-1, (SQUARE.w + SQUARE.h - 2 * (x + y)) / 90));
    if (roll < (woods ? (toLane <= 1 ? 0.12 : 0.22) : 0.09 + 0.05 * behind)) return "T";
    if (roll > 0.965) return "^";
    if (roll > 0.93) return BOULDER;
    return roll > 0.86 ? '"' : ".";
  }
  if (nearSquare) return bloom > 0.68 && roll < 0.4 ? '"' : ".";

  // In among the houses: groves here and there, a tree on its own, hedges by the walls.
  const grove = drift(x * 0.17, y * 0.17, 21);
  if (toBuilding >= 2 && toLane >= 1) {
    if (roll < (grove > 0.58 ? 0.3 : 0.05)) return "T";
    if (roll > 0.975) return BOULDER;
  }
  if (roll > (toBuilding === 1 ? 0.86 : 0.94) && toLane >= 1) return "^";
  return bloom > 0.62 && roll > 0.35 ? '"' : ".";
}

/** The glade in the woods: a fire with logs round it, and a shelter to sleep in with its back to the wind. */
function glade(put: (x: number, y: number, ch: string) => void): void {
  const { x, y } = GLADE;
  put(x, y, CAMPFIRE);
  put(x - 1, y - 1, LOG_SEAT);
  put(x + 1, y - 1, LOG_SEAT);
  put(x + 1, y + 1, LOG_SEAT);
  for (const [dx, dy] of [
    [-3, -3],
    [-2, -3],
    [-1, -3],
  ] as const)
    put(x + dx, y + dy, SHELTER);
  put(x + 2, y - 3, WOODPILE);
}

/** Lamps along the lanes, on the verge, and by every third one a bench. */
function streetLamps(
  lanes: readonly (readonly [number, number])[],
  isFree: (x: number, y: number) => boolean,
  put: (x: number, y: number, ch: string) => void,
  clear: (x: number, y: number) => boolean,
): void {
  const lamps: (readonly [number, number])[] = [];
  const onLane = new Set(lanes.map(([x, y]) => `${x},${y}`));
  for (const [x, y] of lanes) {
    if (inWoods(x, y) || inMeadow(x, y)) continue;
    if (lamps.some(([a, b]) => Math.hypot(a - x, b - y) < LAMP_EVERY)) continue;
    const verge = SIDES.map(([dx, dy]) => [x + dx, y + dy] as const).find(
      ([a, b]) => isFree(a, b) && !clear(a, b) && !onLane.has(`${a},${b}`),
    );
    if (!verge) continue;
    lamps.push(verge);
    put(...verge, STREET_LAMP);
    if (lamps.length % 3) continue;
    const seat = SIDES.map(([dx, dy]) => [verge[0] + dx, verge[1] + dy] as const).find(
      ([a, b]) => isFree(a, b) && !clear(a, b) && SIDES.some(([dx, dy]) => onLane.has(`${a + dx},${b + dy}`)),
    );
    if (seat) put(...seat, "B");
  }
}

/** Low stone walls, three to five tiles long, one to a patch of ground where there is room for one. */
function walls(
  x0: number,
  y0: number,
  width: number,
  height: number,
  put: (x: number, y: number, ch: string) => void,
  room: (x: number, y: number) => boolean,
): void {
  const EVERY = 8;
  for (let j = Math.floor(y0 / EVERY); j * EVERY < y0 + height; j++)
    for (let i = Math.floor(x0 / EVERY); i * EVERY < x0 + width; i++) {
      const long = 3 + Math.floor(speck(i, j, 41) * 3);
      const across = speck(i, j, 42) < 0.5;
      const x = i * EVERY + Math.floor(speck(i, j, 43) * EVERY);
      const y = j * EVERY + Math.floor(speck(i, j, 44) * EVERY);
      const run = Array.from({ length: long }, (_, k): [number, number] =>
        across ? [x + k, y] : [x, y + k],
      );
      if (run.every(([a, b]) => room(a, b))) for (const [a, b] of run) put(a, b, STONE_WALL);
    }
}

/** Grass that scenery has shut in is planted over: nothing (an Easter egg, a player) can be where nobody can walk. */
function fillPockets(tiles: string[], width: number, start: number): void {
  const seen = new Uint8Array(tiles.length);
  const queue = [start];
  seen[start] = 1;
  for (let k = 0; k < queue.length; k++) {
    const i = queue[k]!;
    for (const j of [i + 1, i - 1, i + width, i - width]) {
      if (j < 0 || j >= tiles.length || seen[j] || !OPEN.has(tiles[j]!)) continue;
      seen[j] = 1;
      queue.push(j);
    }
  }
  tiles.forEach((ch, i) => {
    if ((ch === "." || ch === '"') && !seen[i]) tiles[i] = "^";
  });
}
