/**
 * What stands in the way in the shooter: the town's houses, fences, trunks, walls and boulders as boxes and posts,
 * worked out from the same map everyone walks on. Coordinates are tiles, going on inside them: tile (3, 4) runs from
 * 3 to 4 along x and from 4 to 5 along z, and y is up. The sizes are the 3D models' (`render3d/town/`), measured, not
 * guessed: move one with the other, or bullets stop in thin air.
 */
import { type GameMap, lotOf } from "../maps.ts";
import { CART } from "../street.ts";
import type { Front } from "../town-plan.ts";
import { BOULDER, CAMPFIRE, LOG_SEAT, SHELTER, STONE_WALL, STREET_LAMP, WOODPILE } from "../town-tiles.ts";
import { WINDMILL } from "../windmill.ts";
import { FIXED_FRONTS } from "./fronts.ts";

/** What a bullet hits: what flies off it, and what it sounds like. */
export const STUFF = ["dirt", "stone", "wood", "metal", "plaster", "leaf", "water"] as const;
export type Stuff = (typeof STUFF)[number];

export interface Solid {
  /** A post is a round one: its middle is the box's, and `r` its radius. */
  r?: number;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y0: number;
  y1: number;
  stuff: Stuff;
  /** Stops people but not bullets: the pond, the thicket's gaps. */
  clip?: true;
}

/** The floor plan a fight has: its solids, and how far one may go. */
export interface Ground {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** Nothing in town is taller than this, so nothing above it needs looking at. */
export const CEILING = 9;

export class Solids {
  private readonly cells = new Map<number, Solid[]>();
  constructor(
    readonly list: readonly Solid[],
    readonly ground: Ground,
  ) {
    for (const s of list)
      for (let z = Math.floor(s.z0); z <= Math.floor(s.z1); z++)
        for (let x = Math.floor(s.x0); x <= Math.floor(s.x1); x++) {
          const key = Solids.key(x, z);
          const cell = this.cells.get(key);
          if (cell) cell.push(s);
          else this.cells.set(key, [s]);
        }
  }

  private static key(x: number, z: number): number {
    return (z + 4096) * 8192 + (x + 4096);
  }

  /** What may be on tile (x, z). */
  at(x: number, z: number): readonly Solid[] {
    return this.cells.get(Solids.key(x, z)) ?? NONE;
  }
}
const NONE: readonly Solid[] = [];

/** A building's own frame: `x` along its front, `z` out of it, from the middle of its front wall. */
type Local = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, stuff: Stuff) => void;

/** A company's house by tier: how wide, how deep, its storeys. The cellar (0) has none, and its own plan. */
export const HOUSES: readonly { w: number; d: number; floors: number }[] = [
  { w: 0, d: 0, floors: 0 },
  { w: 3, d: 2.1, floors: 1 },
  { w: 5, d: 2.8, floors: 1 },
  { w: 5, d: 3, floors: 2 },
  { w: 7, d: 3.3, floors: 2 },
  { w: 7, d: 3.5, floors: 3 },
];
/** From this tier on a house has hedges and columns in place of a fence. */
const GRAND = 4;
const FENCE = 0.46;

/** A gable roof over a `w` by `d` house with its eaves at `y`: two steps of box, which is as near as a bullet needs. */
function roof(put: Local, w: number, d: number, y: number): void {
  const rise = Math.min(1.25, d * 0.42);
  put(-w / 2 - 0.15, -d * 0.86, w / 2 + 0.15, -d * 0.14, y, y + rise * 0.42, "stone");
  put(-w / 2 - 0.15, -d * 0.66, w / 2 + 0.15, -d * 0.34, y + rise * 0.42, y + rise * 0.92, "stone");
}

function house(put: Local, tier: number): void {
  const { w, d, floors } = HOUSES[tier]!;
  if (tier < GRAND) {
    put(-3.3, -4, 3.3, -3.9, 0, FENCE, "wood");
    put(-3.3, 0.35, -0.75, 0.45, 0, FENCE, "wood");
    put(0.625, 0.35, 3.3, 0.45, 0, FENCE, "wood");
    put(-3.35, -3.95, -3.25, 0.4, 0, FENCE, "wood");
    put(3.25, -3.95, 3.35, 0.4, 0, FENCE, "wood");
  }
  if (floors === 0) {
    // The cellar: its stone rim, the window box beside it, the two leaves thrown open, and the board behind.
    put(-1.15, -1.1, 1.15, 0.4, 0, 0.2, "stone");
    put(-2.75, -0.48, -1.75, 0.08, 0, 0.45, "stone");
    put(-2.5, -0.72, -1.45, 0.02, 0, 0.5, "wood");
    put(1.45, -0.72, 2.5, 0.02, 0, 0.5, "wood");
    put(-1.26, -2.75, 1.26, -2.6, 0.75, 1.97, "wood");
    return;
  }
  const eave = floors + 0.25;
  put(-w / 2, -d, w / 2, 0, 0, eave, "plaster");
  roof(put, w, d, eave);
  if (tier < GRAND) return;
  for (const x of [-0.62, 0.62]) put(x - 0.12, 0.16, x + 0.12, 0.4, 0, 1.4, "stone");
  for (const x of [-2.4, 2.4]) put(x - 1, 0.3, x + 1, 0.7, 0, 0.45, "leaf");
  if (tier === 5) put(-0.85, -3.45, 0.85, -1.75, eave, eave + 3.1, "plaster");
}

/** `n` is where a wall's own coordinates land in town, for a front that faces south or east. */
function framed(x: number, z: number, front: Front, out: Solid[]): Local {
  return (x0, z0, x1, z1, y0, y1, stuff) => {
    out.push(
      front === "down"
        ? { x0: x + x0, z0: z + z0, x1: x + x1, z1: z + z1, y0, y1, stuff }
        : { x0: x + z0, z0: z - x1, x1: x + z1, z1: z - x0, y0, y1, stuff },
    );
  };
}

/** A company's house as the fight sees it: where, and how grand (`houseTier`). */
export interface HouseAt {
  plot: number;
  tier: number;
}

const box = (x: number, z: number, hw: number, hd: number, y1: number, stuff: Stuff, y0 = 0): Solid => ({
  x0: x - hw,
  z0: z - hd,
  x1: x + hw,
  z1: z + hd,
  y0,
  y1,
  stuff,
});
const post = (x: number, z: number, r: number, y1: number, stuff: Stuff, y0 = 0): Solid => ({
  ...box(x, z, r, r, y1, stuff, y0),
  r,
});

/** The town's solids for these houses. `props`: whatever else stands about today (`props.ts`). */
export function townSolids(map: GameMap, houses: readonly HouseAt[], props: readonly Solid[] = []): Solids {
  const out: Solid[] = [...props];
  for (const { plot, tier } of houses) {
    const { door, front } = lotOf(plot);
    // The front wall stands a quarter of a tile in on the door's own row, or column.
    const [x, z] = front === "down" ? [door[0] + 0.5, door[1] + 0.25] : [door[0] + 0.25, door[1] + 0.5];
    house(framed(x, z, front, out), Math.min(5, Math.max(0, tier)));
  }
  for (const { ch, at, wall } of FIXED_FRONTS) {
    const door = map.find(ch)[at];
    if (door) wall(framed(door[0] + 0.5, door[1], "down", out));
  }

  const isPaved = (x: number, y: number) =>
    [map.at(x - 1, y), map.at(x + 1, y), map.at(x, y + 1), map.at(x, y - 1)].includes(":");
  for (let ty = map.y0 + 1; ty < map.y0 + map.height - 1; ty++)
    for (let tx = map.x0 + 1; tx < map.x0 + map.width - 1; tx++) {
      const ch = map.at(tx, ty);
      const [x, z] = [tx + 0.5, ty + 0.5];
      switch (ch) {
        case "T":
          // On the square a tree stands in a planter, dead in the middle; elsewhere a little off it (`trunkAt`).
          if (isPaved(tx, ty)) out.push(box(x, z, 0.46, 0.46, 0.38, "wood"), post(x, z, 0.13, 1.7, "wood"));
          else out.push(post(...trunkAt(tx, ty), 0.17, 1.6, "wood"));
          break;
        case "^":
          // Round the square, clipped hedges. Out in the grass a bush is nothing to a bullet, or to you.
          if (isPaved(tx, ty)) out.push(box(x, z, 0.48, 0.31, 0.5, "leaf"));
          break;
        case "~":
          out.push({ ...box(x, z, 0.5, 0.5, CEILING, "water"), clip: true });
          break;
        case BOULDER:
          out.push(post(x, z, 0.42, 0.66, "stone"));
          break;
        case WOODPILE: {
          const alongZ = map.at(tx, ty - 1) === ch || map.at(tx, ty + 1) === ch;
          out.push(alongZ ? box(x, z, 0.33, 0.5, 0.88, "wood") : box(x, z, 0.5, 0.33, 0.88, "wood"));
          break;
        }
        case STONE_WALL: {
          const upright = map.at(tx, ty - 1) === ch || map.at(tx, ty + 1) === ch;
          out.push(upright ? box(x, z, 0.18, 0.5, 0.5, "stone") : box(x, z, 0.5, 0.18, 0.5, "stone"));
          break;
        }
        case STREET_LAMP:
          out.push(post(x, z, 0.08, 2.3, "metal"));
          break;
        case "L":
          out.push(box(x, z, 0.24, 0.24, 1.4, "stone"));
          break;
        case "B":
          out.push(box(x, z, 0.5, 0.24, 0.4, "wood"));
          break;
        case LOG_SEAT:
          out.push(post(x, z, 0.3, 0.33, "wood"));
          break;
        case CAMPFIRE:
          out.push(post(x, z, 0.45, 0.17, "stone"));
          break;
        case SHELTER:
          if (map.at(tx - 1, ty) === ch) break;
          // Three walls and a roof, open to the fire: the one house in town you may walk into.
          out.push(
            box(x + 1, z - 0.5, 1.45, 0.07, 1.06, "wood"),
            box(x - 0.4, z - 0.02, 0.07, 0.5, 1.2, "wood"),
            box(x + 2.4, z - 0.02, 0.07, 0.5, 1.2, "wood"),
            box(x + 1, z, 1.6, 0.74, 1.4, "wood", 1.2),
          );
          break;
        case "F":
          if (map.at(tx - 1, ty) === ch || map.at(tx, ty - 1) === ch) break;
          out.push(post(tx + 1, ty + 1, 1.2, 0.42, "stone"), post(tx + 1, ty + 1, 0.34, 1.7, "stone"));
          break;
        case WINDMILL:
          if (map.at(tx - 1, ty) === ch || map.at(tx, ty - 1) === ch) break;
          out.push(post(tx + 1, ty + 1, 1, 4.4, "stone"));
          break;
        case "N":
          out.push(box(x, z + 0.2, 0.8, 0.12, 2.1, "wood"));
          break;
        case "★":
          out.push(box(x, z + 0.2, 0.58, 0.08, 2, "wood"));
          break;
        case "♛":
          out.push(box(x, z, 0.4, 0.4, 2.1, "stone"));
          break;
        case "K":
          out.push(box(x, z, 0.4, 0.22, 1, "wood"));
          break;
        case "o":
          out.push(box(x, z + 0.1, 0.55, 0.36, 1.75, "wood"));
          break;
        case "G":
          out.push(box(x, z + 0.25, 1, 0.3, 2.3, "stone"));
          break;
      }
    }
  const [cx, cz] = CART[0]!;
  out.push(box(cx + 1, cz + 0.5, 0.75, 0.42, 1.1, "metal"));

  // The thicket round the town: nobody gets through it.
  return new Solids(out, {
    x0: map.x0 + 1,
    z0: map.y0 + 1,
    x1: map.x0 + map.width - 1,
    z1: map.y0 + map.height - 1,
  });
}

/** Where a tree on tile (x, y) stands, off the middle: the 3D town's own jitter (`buildTown3d`) reads it from here. */
export function trunkAt(x: number, y: number): [number, number] {
  return [x + 0.5 + (jitter(x, y, 77) - 0.5) * 0.5, y + 0.5 + (jitter(x, y, 5) - 0.5) * 0.5];
}
function jitter(x: number, y: number, k: number): number {
  let h = (Math.imul(x, 7919) + Math.imul(y, 104729) + Math.imul(k, 31)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}
