/**
 * What the town has round its square, drawn by hand: the old town with its cobbled streets, terraces, town hall and
 * walls; the ring road and the car parks; the garage; the coast and the harbour. Everything here is fixed, whoever
 * lives in town. `town-plan.ts` keeps this ground free and puts the companies on what is left, `town-tiles.ts` writes
 * it into the map, and both renderers draw their models from the same lists, so the tiles, the walls a car runs into
 * and the picture are one thing.
 *
 * The camera looks from the south-east, so what is tall stands in the north and west: in the south and east the old
 * wall is a ruin one can see over.
 *
 * Pure data, no imports but types: tiles are town tiles, a rectangle's corners are both in it.
 */

import type { ShopId } from "./shoprooms.ts";
import type { Front } from "./town-plan.ts";

/** What only the old town, the roads and the coast have (`LEGEND` in maps.ts says what each is). */
export const ROAD = "░";
export const CROSSING = "╫";
export const COBBLE = "▒";
export const PLANKS = "≣";
export const SAND = "∴";
export const SEA = "≈";
export const TOWN_WALL = "▓";
export const TOWNHOUSE = "⌗";
export const TOWN_HALL = "⌘";
export const GARAGE = "⍟";
export const GARAGE_DOOR = "⍗";
export const CAFE_TABLE = "⊕";
export const CAFE_CHAIR = "⊔";
export const LIGHTHOUSE = "◬";
/** The lamp of the lanes and the old town's streets (the square's own are `L`: the bunting hangs between those). */
export const STREET_LAMP = "ŀ";

/** `[x0, y0, x1, y1]`, both corners in it. */
export type Box = readonly [number, number, number, number];

/** Tiles across a roadway, two lanes of it; the pavement is one more on either side. */
export const ROAD_WIDTH = 4;

/** The ring road, and the loop east of it round the two quarters (`district.ts`). */
export const ROADS: readonly { name: string; box: Box }[] = [
  { name: "North Road", box: [-24, -23, 77, -20] },
  { name: "East Road", box: [43, -23, 46, 38] },
  { name: "Coast Road", box: [-24, 35, 77, 38] },
  { name: "West Road", box: [-24, -23, -21, 38] },
  { name: "Outer Road", box: [74, -23, 77, 38] },
  { name: "Fælledvej", box: [43, 3, 77, 6] },
];
/** Off the road, and paved like it: places to leave a car. */
export const CAR_PARKS: readonly { name: string; box: Box }[] = [
  { name: "West Gate car park", box: [-20, 11, -14, 16] },
  { name: "East Gate lay-by", box: [41, 4, 42, 13] },
  { name: "Garage forecourt", box: [-9, 31, 0, 34] },
  { name: "Harbour car park", box: [36, 39, 45, 41] },
];
/** Zebra crossings, over the whole roadway: where the streets of the old town come out, and by the houses across. */
export const CROSSINGS: readonly Box[] = [
  [8, -23, 9, -20],
  [43, 8, 46, 9],
  [9, 35, 10, 38],
  [30, 35, 31, 38],
  [-24, 9, -21, 9],
  [-24, 24, -21, 25],
  [43, -9, 46, -8],
  [43, 20, 46, 21],
  [60, 3, 61, 6],
  [60, 35, 61, 38],
];

/** Cobbled streets and places. A later one lies over an earlier one; the names are for the signs and the map. */
export const STREETS: readonly { name: string; box: Box }[] = [
  { name: "Nørregade", box: [8, -19, 9, -1] },
  { name: "Nørregade", box: [7, -12, 7, -1] },
  { name: "Møllestien", box: [10, -9, 18, -7] },
  { name: "Rådhuspladsen", box: [19, -8, 29, -1] },
  { name: "Møllestien", box: [30, -9, 36, -7] },
  { name: "Møllestien", box: [37, -8, 37, -7] },
  { name: "Klokkegade", box: [21, 0, 37, 1] },
  { name: "Vestergade", box: [-19, 9, -15, 9] },
  { name: "Smedegyden", box: [28, 2, 29, 7] },
  { name: "Østergade", box: [21, 8, 42, 9] },
  { name: "Klostergården", box: [23, 14, 36, 14] },
  { name: "Klostergården", box: [26, 15, 36, 18] },
  { name: "Munkeporten", box: [29, 10, 30, 13] },
  { name: "Munkeporten", box: [29, 19, 30, 24] },
  { name: "Voldgade", box: [37, -8, 37, 30] },
  { name: "Havnegade", box: [11, 24, 37, 25] },
  { name: "Havnegade", box: [27, 26, 37, 27] },
  { name: "Strandgade", box: [7, 19, 10, 30] },
  { name: "Strandgade", box: [11, 26, 11, 30] },
  { name: "Havnefronten", box: [3, 31, 37, 33] },
];

/**
 * Granite slabs down the middle of the streets, for heels and handcarts: runs of them, each from a point to a point along
 * one axis. Not tiles: they lie on the cobbles.
 */
export const FOOTWAYS: readonly (readonly [number, number, number, number])[] = [
  // Nørregade, Møllestien and Rådhuspladsen.
  [9, -19, 9, -8],
  [9, -6, 9, 0],
  [8.7, -7, 24.2, -7],
  [24.8, -7, 37.5, -7],
  [24.5, -1.4, 24.5, 1],
  // Klokkegade, Smedegyden, Østergade.
  [21, 1, 37.5, 1],
  [29, 2, 29, 8],
  [21, 9, 38, 9],
  // Munkeporten, and down to the water.
  [30, 10, 30, 24.6],
  [10, 19, 10, 31],
  [10.3, 25, 37.5, 25],
];
/** A building's ground: where, how big, and which way its front looks. */
interface Site {
  x: number;
  y: number;
  w: number;
  h: number;
  front: Front;
}

/** The shops and the Julemarked's gate, on the old town's streets. All look south, their door mid-front. */
export const FIXED_SITES: Readonly<Record<ShopId | "julemarked", Site>> = {
  clothes: { x: 11, y: -5, w: 5, h: 4, front: "down" },
  furniture: { x: 31, y: -5, w: 5, h: 4, front: "down" },
  market: { x: 23, y: 3, w: 5, h: 4, front: "down" },
  barber: { x: 31, y: 3, w: 5, h: 4, front: "down" },
  julemarked: { x: 13, y: 20, w: 7, h: 3, front: "down" },
  pets: { x: 22, y: 20, w: 5, h: 4, front: "down" },
  guns: { x: 31, y: 20, w: 5, h: 4, front: "down" },
  natmarked: { x: 12, y: 27, w: 5, h: 4, front: "down" },
};

/** The town hall under its clock tower, at the head of its own square. E on it tells the time. */
export const HALL: Site = { x: 20, y: -13, w: 9, h: 5, front: "down" };
/** Where cars are taken out: the garage on the coast road, its door mid-front. */
export const GARAGE_SITE: Site = { x: -8, y: 27, w: 7, h: 4, front: "down" };

/** A house in one of the old terraces, three tiles by three. `paint` and `gable` are for whoever draws it. */
export interface Townhouse extends Site {
  /** The wall's colour, and the woodwork's. */
  paint: readonly [string, string];
  /** `timber`: half-timbered under a tiled roof. `gable`: a tall stepped gable of the merchants. `cottage`: low and crooked. */
  style: "timber" | "gable" | "cottage";
  /** What it says over its door, and what E on it says. */
  name: string;
  text: string;
}
const row = (
  sites: readonly (readonly [number, number])[],
  front: Front,
  houses: readonly Omit<Townhouse, keyof Site>[],
): Townhouse[] => sites.map(([x, y], i) => ({ x, y, w: 3, h: 3, front, ...houses[i]! }));

export const TOWNHOUSES: readonly Townhouse[] = [
  // Møllestien: low, crooked and full of hollyhocks.
  ...row(
    [
      [10, -12],
      [13, -12],
      [16, -12],
    ],
    "down",
    [
      {
        paint: ["#e8b45a", "#3f5b4c"],
        style: "cottage",
        name: "The Printer's",
        text: "The Printer's, 1688. Hello, world has been hanging in the window since.",
      },
      {
        paint: ["#d98873", "#4b3a34"],
        style: "cottage",
        name: "Weaver's Cottage",
        text: "Weaver's Cottage. The first loom here took punch cards. So did the second.",
      },
      {
        paint: ["#8fb3c4", "#33475a"],
        style: "cottage",
        name: "The Clockmaker's",
        text: "The Clockmaker's. Every clock inside is right, in some time zone.",
      },
    ],
  ),
  ...row(
    [
      [30, -12],
      [33, -12],
    ],
    "down",
    [
      {
        paint: ["#f1e3c0", "#8c3a2c"],
        style: "timber",
        name: "The Apothecary",
        text: "The Apothecary. Something for every bug, take with water.",
      },
      {
        paint: ["#b9c58a", "#4a4733"],
        style: "timber",
        name: "The Bell Founder's",
        text: "The Bell Founder's. He only ever had one alert, and everybody heard it.",
      },
    ],
  ),
  // Along Nørregade, looking at the street.
  ...row(
    [
      [4, -12],
      [4, -9],
      [4, -6],
    ],
    "right",
    [
      {
        paint: ["#c9553f", "#2f2a2a"],
        style: "gable",
        name: "The Toll House",
        text: "The Toll House. It rate-limited the whole north road.",
      },
      {
        paint: ["#efd9a5", "#5a3d2b"],
        style: "timber",
        name: "The Cooper's",
        text: "The Cooper's. Containers since 1621.",
      },
      {
        paint: ["#7f9f86", "#2f4438"],
        style: "timber",
        name: "The Bookbinder's",
        text: "The Bookbinder's. Strongly bound, loosely typed.",
      },
    ],
  ),
  // Klostergården: the friars' yard, in through Munkeporten.
  ...row(
    [
      [23, 11],
      [26, 11],
      [31, 11],
      [34, 11],
    ],
    "down",
    [
      {
        paint: ["#f3ead6", "#6b4a35"],
        style: "timber",
        name: "The Friary",
        text: "The Friary. They took a vow of silence, then discovered chat.",
      },
      {
        paint: ["#e2a66b", "#4d3527"],
        style: "timber",
        name: "The Brewhouse",
        text: "The Brewhouse. It says it can be installed from here.",
      },
      {
        paint: ["#dfc9a0", "#7a3e2b"],
        style: "timber",
        name: "The Scriptorium",
        text: "The Scriptorium. Copying by hand, with citations.",
      },
      {
        paint: ["#c7d0c0", "#50604f"],
        style: "timber",
        name: "The Herb House",
        text: "The Herb House. Organic tokens, dried in bundles.",
      },
    ],
  ),
  ...row([[23, 15]], "right", [
    {
      paint: ["#d8794f", "#3a2f2b"],
      style: "cottage",
      name: "The Gatekeeper's",
      text: "The Gatekeeper's. He lets everybody in, but he does log it.",
    },
  ]),
  // Strandgade, down to the water.
  ...row(
    [
      [4, 20],
      [4, 23],
      [4, 26],
    ],
    "right",
    [
      {
        paint: ["#5f86a8", "#23364a"],
        style: "gable",
        name: "The Pilot's",
        text: "The Pilot's. He brought ships in with a co-pilot before it was a product.",
      },
      {
        paint: ["#ead08c", "#74512f"],
        style: "timber",
        name: "The Net Maker's",
        text: "The Net Maker's. A hundred layers, and every one tied by hand.",
      },
      {
        paint: ["#b8503d", "#33292a"],
        style: "gable",
        name: "The Customs House",
        text: "The Customs House. Anything to declare? Types, at least.",
      },
    ],
  ),
  // Havnefronten: the merchants' gables, looking out over the water.
  ...row(
    [
      [18, 28],
      [21, 28],
      [24, 28],
      [27, 28],
      [30, 28],
      [33, 28],
    ],
    "down",
    [
      {
        paint: ["#d9a642", "#5a3a22"],
        style: "gable",
        name: "The Yellow Merchant",
        text: "The Yellow Merchant. Made a fortune in tokens, before anybody knew what they were.",
      },
      {
        paint: ["#a8483a", "#f1e6d0"],
        style: "gable",
        name: "The Red Warehouse",
        text: "The Red Warehouse. Still full of data nobody has cleaned.",
      },
      {
        paint: ["#4f7f9b", "#eadfc8"],
        style: "gable",
        name: "The Captain's",
        text: "The Captain's. His last log entry reads: works on my ship.",
      },
      {
        paint: ["#efe6d2", "#3e5a50"],
        style: "gable",
        name: "The Chandler's",
        text: "The Chandler's. Ropes, lanterns and long context.",
      },
      {
        paint: ["#6d8f5a", "#f0e4c6"],
        style: "gable",
        name: "The Spice Trader",
        text: "The Spice Trader. Temperature 1.0 in every dish.",
      },
      {
        paint: ["#d9826a", "#4a2f2a"],
        style: "gable",
        name: "The Widow's House",
        text: "The Widow's House. She outlived three frameworks.",
      },
    ],
  ),
];

/**
 * The town wall: standing (`TOWN_WALL`) in the north, a low ruin (`STONE_WALL`) where it would hide the town. Streets,
 * gates and lanes lie over it.
 */
export const WALLS: readonly { box: Box; low: boolean }[] = [
  { box: [3, -15, 38, -15], low: false },
  { box: [3, -14, 3, -2], low: false },
  { box: [-1, -2, 2, -2], low: true },
  { box: [-1, -1, -1, 19], low: true },
  { box: [0, 19, 2, 19], low: true },
  { box: [2, 20, 2, 33], low: true },
  { box: [38, -14, 38, 33], low: true },
];
/** Gaps in the low wall on the west side, for people: the avenue, the woods' path and the way out to the meadow. */
export const WALL_GAPS: readonly (readonly [number, number])[] = [
  [-1, 0],
  [-1, 4],
  [-1, 9],
  [1, 19],
];
/**
 * The gates: an arch over a street, `w` or `h` tiles of it open, a tower at either end on the wall's own tiles. `towers`
 * is how high those stand and `top` what is over the arch: Nørreport has a gable, and Østerport, on the camera's side,
 * is a ruin.
 */
export const GATES: readonly { name: string; box: Box; front: Front; towers: number; top: number }[] = [
  { name: "Nørreport", box: [7, -15, 10, -15], front: "down", towers: 3.4, top: 4.3 },
  { name: "Østerport", box: [38, 7, 38, 10], front: "right", towers: 2.9, top: 2.7 },
];
/** The tiles of the round towers at the standing wall's two northern corners. */
export const CORNER_TOWERS: readonly (readonly [number, number])[] = [
  [3, -15],
  [38, -15],
];
/** Munkeporten runs under the terrace here: a passage with rooms over it. */
export const PASSAGE: Box = [29, 11, 30, 13];

/** The tiles of the gates' towers: the two ends of each. */
export const GATE_TOWERS: readonly (readonly [number, number])[] = GATES.flatMap(
  ({ box: [x0, y0, x1, y1] }): [number, number][] => [
    [x0, y0],
    [x1, y1],
  ],
);

/** Iron posts nobody drives between, on the corners of tiles: `(x, y)` is a point, not a tile. */
export const BOLLARDS: readonly (readonly [number, number])[] = [
  [9, -15],
  [39, 9],
  // Either side of the gaps in the west wall: a tile is just wide enough for a car, and these make sure it is not.
  ...[0, 4, 9].flatMap((y): [number, number][] => [
    [0, y],
    [0, y + 1],
  ]),
  [1, 19],
  [2, 19],
  ...Array.from({ length: 36 }, (_, i): [number, number] => [3 + i, 34]),
];

/** The old town's own lamps, at its corners and along the water. */
const LAMPS: readonly (readonly [number, number])[] = [
  // The square and the streets into it.
  [19, -8],
  [29, -8],
  [22, 1],
  [7, -14],
  [10, -6],
  [36, -6],
  [30, 7],
  [23, 10],
  [36, 10],
  // The yard and the streets down to the water.
  [28, 14],
  [11, 23],
  [21, 26],
  [28, 23],
  [8, 26],
  [5, 33],
  [17, 33],
  [29, 33],
  [36, 31],
  // The quay and its piers.
  [29, 44],
  [36, 44],
  [45, 42],
  [47, 42],
  [30, 50],
  [44, 51],
  [42, 60],
];

/** What stands about in the streets, a character to a tile. What is bigger, or does something, is in `districts/old-town.ts`. */
export const FITTINGS: readonly (readonly [number, number, string])[] = [
  // Rådhuspladsen: a café under the limes.
  [19, -5, "T"],
  [19, -1, "T"],
  [20, -4, CAFE_CHAIR],
  [21, -4, CAFE_TABLE],
  [22, -4, CAFE_CHAIR],
  [20, -2, CAFE_CHAIR],
  [21, -2, CAFE_TABLE],
  [22, -2, CAFE_CHAIR],
  // Klostergården.
  [33, 18, "T"],
  [31, 18, "B"],
  [34, 18, "^"],
  // Havnefronten.
  [6, 32, "B"],
  [13, 33, "B"],
  [20, 33, "B"],
  [27, 33, "B"],
  [34, 33, "B"],
  [23, 32, CAFE_CHAIR],
  [24, 32, CAFE_TABLE],
  [25, 32, CAFE_CHAIR],
  [31, 32, CAFE_CHAIR],
  [32, 32, CAFE_TABLE],
  [33, 32, CAFE_CHAIR],
  // The quay: somewhere to sit and look at the boats, and one under the lighthouse.
  [34, 43, "B"],
  [30, 53, "B"],
  [46, 58, "B"],
  ...LAMPS.map(([x, y]) => [x, y, STREET_LAMP] as const),
];

// MARK: The coast

/** No building and no lane from this row on: beach, then sea. The town grows every other way. */
export const COAST = 40;
/** The last row of dry sand. South of it is water, but for the harbour. */
export const BEACH_ENDS = 41;
/** The last row of the map. */
export const SEA_ENDS = 62;
/** The quay and its piers, planked, out over the water. */
export const HARBOUR: readonly Box[] = [
  [26, 40, 35, 44],
  [36, 42, 47, 44],
  [30, 45, 31, 54],
  [44, 45, 45, 56],
  [42, 57, 47, 60],
];
/** The lighthouse at the end of the long pier: its north-west tile of two by two. */
export const LIGHT = [44, 58] as const;
/** Boats on their moorings: where, and how they lie (radians). */
export const MOORINGS: readonly {
  x: number;
  y: number;
  turn: number;
  kind: "cutter" | "dinghy" | "rowing";
  paint: string;
}[] = [
  { x: 28.4, y: 47.5, turn: 1.45, kind: "cutter", paint: "#365688" },
  { x: 33.6, y: 48.5, turn: 1.62, kind: "dinghy", paint: "#c64427" },
  { x: 33.2, y: 52.6, turn: 1.5, kind: "rowing", paint: "#d9a642" },
  { x: 28.6, y: 52.4, turn: 1.7, kind: "rowing", paint: "#5f8f6b" },
  { x: 41.6, y: 49, turn: 1.55, kind: "dinghy", paint: "#f1e6d0" },
  { x: 48.3, y: 52, turn: 1.6, kind: "dinghy", paint: "#3f6f5a" },
];

/** Signposts by the road: where, what they say, and which way they look. */
export const SIGNS: readonly { x: number; y: number; text: string; front: Front }[] = [
  { x: 11, y: -18, text: "Old Town ↓", front: "down" },
  { x: 41, y: 11, text: "← Old Town", front: "right" },
  { x: 12, y: 34, text: "↑ Square", front: "down" },
  { x: -19, y: 18, text: "Companies →", front: "down" },
  { x: 35, y: 39, text: "Harbour ↓", front: "down" },
  { x: 47, y: -11, text: "Lille By →", front: "down" },
  { x: 47, y: 18, text: "Nusantara Mini →", front: "down" },
];

const within = (box: Box, x: number, y: number): boolean =>
  x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3];

/** Within the town wall (and under it): no company builds here, and nothing grows wild. */
export const inOldTown = (x: number, y: number): boolean =>
  within([3, -15, 38, 34], x, y) || within([-1, -2, 2, 19], x, y);

/** Asphalt: the ring road, its crossings and the car parks, but for where a street is laid across a car park. */
export const isRoadway = (x: number, y: number): boolean =>
  ROADS.some((r) => within(r.box, x, y)) ||
  (CAR_PARKS.some((p) => within(p.box, x, y)) && !STREETS.some((s) => within(s.box, x, y)));

/** The tile of pavement either side of the ring road. */
export const isPavement = (x: number, y: number): boolean =>
  y < COAST &&
  !isRoadway(x, y) &&
  ROADS.some(({ box: [x0, y0, x1, y1] }) => within([x0 - 1, y0 - 1, x1 + 1, y1 + 1], x, y));

/** The old house whose ground (x, y) is, or null. */
export const townhouseAt = (x: number, y: number): Townhouse | null =>
  TOWNHOUSES.find((h) => within([h.x, h.y, h.x + h.w - 1, h.y + h.h - 1], x, y)) ?? null;

/** The name of the street, road or place (x, y) is on, for the signs and the driver's screen; null off all of them. */
export function streetAt(x: number, y: number): string | null {
  for (let i = STREETS.length - 1; i >= 0; i--) if (within(STREETS[i]!.box, x, y)) return STREETS[i]!.name;
  return [...CAR_PARKS, ...ROADS].find((r) => within(r.box, x, y))?.name ?? null;
}
