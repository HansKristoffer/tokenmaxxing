import { type GameMap, MAPS, tileBounds } from "./maps.ts";
import { SEATS } from "./poker.ts";
import { SPOTS } from "./roulette.ts";
import type { Facing } from "./world.ts";

/**
 * The tables in the Tavern's basement net cafe, read off the map (`maps.ts`) so the server, the 2D room and the
 * 3D one agree: the poker table is one run of `♠` with its chairs `♣`; the roulette table a block of `♦`, with
 * the `♥` spots round it where players stand.
 */
export const TABLE_CHAR = "♠";
export const CHAIR_CHAR = "♣";

export interface TableSpot {
  /** The table's top-left tile and its size in tiles. */
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ChairSpot {
  x: number;
  y: number;
  /** The way a sitter faces: towards the table. */
  facing: Facing;
}

/** The table's tiles as a rectangle, or null if the map has none. */
export function pokerTable(map: GameMap = MAPS.basement): TableSpot | null {
  return tileBounds(map.find(TABLE_CHAR));
}

/**
 * The chairs round the table, clockwise from the top left: seat `i` of the engine (`poker.ts`) is `[i]`. Read
 * off the map, so the server, the 2D room and the 3D one agree on where everyone sits.
 */
export function pokerChairs(map: GameMap = MAPS.basement): ChairSpot[] {
  const table = pokerTable(map);
  if (!table) return [];
  const cx = table.x + table.w / 2;
  const cy = table.y + table.h / 2;
  // A chair faces the table from whichever side of it the chair stands on.
  const facingTable = (x: number, y: number): Facing => {
    if (y < table.y) return "down";
    if (y >= table.y + table.h) return "up";
    if (x < table.x) return "right";
    return "left";
  };

  return map
    .find(CHAIR_CHAR)
    .map(([x, y]) => {
      const facing = facingTable(x, y);
      return { x, y, facing, angle: Math.atan2(y + 0.5 - cy, x + 0.5 - cx) };
    })
    .sort((a, b) => a.angle - b.angle)
    .slice(0, SEATS)
    .map(({ x, y, facing }) => ({ x, y, facing }));
}

/** The chair at tile (x, y): its seat number, or -1. */
export const chairAt = (x: number, y: number, map: GameMap = MAPS.basement): number =>
  pokerChairs(map).findIndex((c) => c.x === x && c.y === y);

export const ROULETTE_TABLE_CHAR = "♦";
export const ROULETTE_SPOT_CHAR = "♥";

/** The table's tiles as a rectangle, or null if the map has none. */
export function rouletteTable(map: GameMap = MAPS.basement) {
  return tileBounds(map.find(ROULETTE_TABLE_CHAR));
}

/**
 * The spots, left to right, the one above the table before the one below it in each column. Spot `i` of a
 * `RouletteSeat` is `[i]`.
 */
export function rouletteSpots(map: GameMap = MAPS.basement): [number, number][] {
  return map
    .find(ROULETTE_SPOT_CHAR)
    .map(([x, y]): [number, number] => [x, y])
    .sort((a, b) => a[0] - b[0] || a[1] - b[1])
    .slice(0, SPOTS);
}

/** The spot at tile (x, y): its index, or -1. */
export const spotAt = (x: number, y: number, map: GameMap = MAPS.basement): number =>
  rouletteSpots(map).findIndex(([sx, sy]) => sx === x && sy === y);
