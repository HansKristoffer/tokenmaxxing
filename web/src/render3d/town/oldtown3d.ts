/**
 * The old town, the garage and the harbour, put together from the lists of `core/src/old-town.ts`: the 22 houses
 * (`oldtown3d-homes.ts`), the town hall, the walls, the garage and the quay, what stands about between them
 * (`OLD_TOWN_THINGS`), and what hangs over the streets. The lamps, benches, bollards and limes, each on a tile of its
 * own, are `town3d.ts`'s to place, and the ground is the terrain's.
 */
import { OLD_TOWN_THINGS } from "@tokenmaxxing/core/district.ts";
import {
  CAFE_CHAIR,
  CAFE_TABLE,
  FITTINGS,
  GARAGE_SITE,
  HALL,
  HARBOUR,
  TOWNHOUSES,
} from "@tokenmaxxing/core/old-town.ts";
import { clad } from "../kit/cladding.ts";
import { Model } from "../kit/kit.ts";
import type { LiveFrame } from "../rooms/rooms.ts";
import { garage, pumps } from "./garage3d.ts";
import { deck, harbour, QUAY_MODELS } from "./harbour3d.ts";
import { barrel, lightString, pigeon } from "./oldtown3d-bits.ts";
import { clockHands } from "./oldtown3d-clocks.ts";
import { townhouse } from "./oldtown3d-homes.ts";
import { block, full } from "./oldtown3d-kit.ts";
import { cafeChair, cafeTable } from "./oldtown3d-street.ts";
import { laundry, THING_MODELS } from "./oldtown3d-things.ts";
import { oldTownUses } from "./oldtown3d-uses.ts";
import { townWalls } from "./oldtown3d-walls.ts";
import { townHall } from "./townhall3d.ts";

export interface OldTown {
  /** All of it in tiles: x and z are the town's x and y, and tile (3, 4) runs from 3 to 4 along x. */
  model: Model;
  /** The brewhouse's benches, in tiles: where one sits, how high, and which way one looks. */
  seats: readonly { at: [number, number]; y: number; turn: number }[];
  /** Minutes since midnight in Aarhus, which the clocks show. */
  setClock: (minutes: () => number) => void;
  /** Once a frame while one is in town. */
  update: (f: LiveFrame) => void;
}

/** Sets a building down with its front in the middle of its ground's front side. */
function stand(root: Model, m: Model, s: typeof HALL): void {
  if (s.front === "down") m.position.set(s.x + s.w / 2, 0, s.y + s.h);
  else {
    m.position.set(s.x + s.w, 0, s.y + s.h / 2);
    m.rotation.y = Math.PI / 2;
  }
  root.add(m);
}
function put(root: Model, m: Model, x: number, z: number, turn = 0, y = 0): void {
  m.position.set(x, y, z);
  m.rotation.y = turn;
  root.add(m);
}

/** The cafés: green parasols on the square, red and blue ones by the water. */
function cafes(root: Model): void {
  const tables = FITTINGS.filter(([, , ch]) => ch === CAFE_TABLE);
  tables.forEach(([x, y], i) => {
    put(root, cafeTable(y < 0 ? "#3f7a5c" : i % 2 ? "#33699a" : "#c8453b"), x + 0.5, y + 0.5);
  });
  for (const [x, y, ch] of FITTINGS) {
    if (ch !== CAFE_CHAIR) continue;
    const [tx, ty] = tables.find(([a, b]) => Math.abs(a - x) + Math.abs(b - y) === 1)!;
    put(root, cafeChair(), x + 0.5, y + 0.5, Math.atan2(tx - x, ty - y));
  }
}

/** Strings of light and washing, from house to house and from lamp to lamp. */
function overhead(root: Model): void {
  // Møllestien, from the houses' eaves to the tops of the shops behind.
  const [clothes, furniture] = [
    [2.36, -4.76],
    [2.2, -4.66],
  ] as const;
  for (const [x, y, to, [high, back]] of [
    [11.6, 1.5, 12.2, clothes],
    [14.4, 1.45, 13.9, clothes],
    [17.4, 1.5, 15.6, clothes],
    [31.2, 2.02, 31.8, furniture],
    [33.2, 2.02, 33.6, furniture],
    [35.6, 2.02, 35.2, furniture],
  ] as const)
    lightString(root, [x, y, -9.1], [to, high, back], 0.3);
  // Over Grisebrønden, from the limes and the lamp at the corner.
  const middle = [24.5, 1.95, -3.5] as const;
  lightString(root, [19.5, 1.75, -4.5], [...middle], 0.2);
  lightString(root, [19.5, 1.75, -0.5], [...middle], 0.2);
  lightString(root, [...middle], [29.5, 2.1, -7.5], 0.3);
  // The friars' yard, and along Havnefronten from lamp to lamp.
  lightString(root, [28.5, 2.1, 14.5], [33.5, 1.75, 18.5], 0.3);
  lightString(root, [17.5, 2.1, 33.5], [29.5, 2.1, 33.5], 0.5);
  lightString(root, [29.5, 2.1, 33.5], [36.5, 2.1, 31.5], 0.4);
  laundry(root, [26.1, 2.1, 14.9], [31.1, 2.2, 14.1], 3);
  laundry(root, [27.4, 1.85, 18.5], [31.2, 1.9, 19.9], 6);
}

/** What nobody has a line about: a ring of slabs round the fountain, the pigeons, two casks outside the Yellow Merchant. */
function odds(root: Model): void {
  if (full()) {
    const slabs = ["#d1c9ba", "#c2baab", "#cac2b2"];
    const n = 28;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = root.part([24.5 + Math.sin(a) * 1.75, 0, -3.5 + Math.cos(a) * 1.75], a);
      block(s, 0.36, 0.03, 0.42, clad(slabs[i % 3]!, "stone"), 0, -0.008, 0).castShadow = false;
    }
    for (const [x, z, turn, pecks] of [
      [23.4, -1.4, 0.4, true],
      [23.9, -1.1, 2, false],
      [24.2, -1.7, -1, true],
      [26.6, -2.6, 1.6, true],
      [22.9, -5.6, 4, false],
      [30.6, 15.6, 1, true],
      [31.1, 15.9, 2.2, false],
    ] as const)
      put(root, pigeon(pecks), x, z, turn);
  }
  barrel(root, 17.4, 0, 31.4);
  barrel(root, 17, 0, 31.7, { r: 0.17, h: 0.4 });
}

/** How high one sits at the long table. */
const BENCH_Y = 0.24;
/** A seat for every tile of the long table, each looking over it at the other row. */
const seats: OldTown["seats"] = OLD_TOWN_THINGS.filter((t) => t.is === "seat").flatMap(({ id, x, y, w }) =>
  Array.from({ length: w }, (_, i) => ({
    at: [x + i, y] as [number, number],
    y: BENCH_Y,
    turn: id.endsWith("north") ? 0 : Math.PI,
  })),
);

const onBoards = (x: number, y: number): boolean =>
  HARBOUR.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);

export function oldTown3d(): OldTown {
  const root = new Model();
  for (const h of TOWNHOUSES) stand(root, townhouse(h), h);
  const hall = townHall();
  stand(root, hall.model, HALL);
  stand(root, garage(), GARAGE_SITE);
  root.add(townWalls());
  const quay = harbour();
  root.add(quay.model);

  const models: Record<string, () => Model> = { ...THING_MODELS, ...QUAY_MODELS, pumps };
  const things = new Map<string, Model>();
  for (const { id, x, y, w, h } of OLD_TOWN_THINGS) {
    const name = id.slice("old-town.".length);
    const make = models[name];
    if (!make) throw new Error(`nobody has built ${id}`);
    const m = make();
    m.name = id;
    put(root, m, x + w / 2, y + h / 2, 0, onBoards(x, y) ? deck() : 0);
    things.set(name, m);
  }
  cafes(root);
  overhead(root);
  odds(root);

  const hands = clockHands(root);
  root.add(hands.mesh);
  const uses = oldTownUses({ root, hall, boats: quay.boats, thing: (name) => things.get(name)! });
  let clock: (() => number) | null = null;
  return {
    model: root,
    seats,
    setClock: (minutes) => {
      clock = minutes;
      hands.show(minutes());
    },
    update: (f) => {
      if (clock) hands.show(clock());
      uses(f);
    },
  };
}
