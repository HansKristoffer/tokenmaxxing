/**
 * The 3D town's view of the game's town map (`core/src/maps.ts` `townMap`): walkable tiles and portals, and the
 * blocks that are parks.
 */

import { JULE_GATE_DOOR } from "@tokenmaxxing/core/julemarked.ts";
import {
  BLOCK_H,
  BLOCK_W,
  CORE_BLOCKS,
  townMap as coreTown,
  julemarkedBlock,
  plotId,
  shopBlocks,
} from "@tokenmaxxing/core/maps.ts";
import { SHOP_DOOR_CHAR } from "@tokenmaxxing/core/shoprooms.ts";
import type { Brand } from "@tokenmaxxing/core/world.ts";

/** Tile kinds the 3D town cares about: walkable ground, and portals (stepping in changes room). */
const WALK = new Set([".", ",", ":", '"']);
const PORTAL = new Set([
  "I",
  "D",
  "G",
  "S",
  "u",
  "x",
  "R",
  "A",
  JULE_GATE_DOOR,
  ...Object.values(SHOP_DOOR_CHAR),
]);

/** The town's tiles. `rows[0][0]` is tile (x0, y0): they can be negative. */
export class TownMap {
  readonly width: number;
  readonly height: number;
  constructor(
    readonly rows: readonly string[],
    readonly x0: number,
    readonly y0: number,
    /** The blocks that are parks (no company on them). */
    readonly parks: readonly [number, number][],
  ) {
    this.width = rows[0]!.length;
    this.height = rows.length;
  }
  contains(x: number, y: number): boolean {
    return x >= this.x0 && y >= this.y0 && x < this.x0 + this.width && y < this.y0 + this.height;
  }
  /** Tile character; outside the map reads as a tree. */
  at(x: number, y: number): string {
    return this.rows[y - this.y0]?.[x - this.x0] ?? "T";
  }
  walkable(x: number, y: number): boolean {
    const c = this.at(x, y);
    return WALK.has(c) || PORTAL.has(c);
  }
  find(ch: string): [number, number][] {
    const out: [number, number][] = [];
    this.rows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === ch) out.push([x + this.x0, y + this.y0]);
    });
    return out;
  }
}

const isCore = (bx: number, by: number) => CORE_BLOCKS.some(([cx, cy]) => cx === bx && cy === by);

/**
 * The town for these company plots: the game's own (`core/src/maps.ts`: the core, the four shop blocks, a lot per
 * company, small parks in the gaps, trees round it), with the blocks that are parks listed for the arcade.
 */
export function townMap(plots: readonly number[]): TownMap {
  const m = coreTown(plots);
  const taken = new Set(plots);
  const shops = new Set(Object.values(shopBlocks(plots)).map(([x, y]) => plotId(x, y)));
  shops.add(plotId(...julemarkedBlock(plots)));
  const parks: [number, number][] = [];
  for (let by = Math.floor(m.y0 / BLOCK_H); by * BLOCK_H < m.y0 + m.height; by++) {
    for (let bx = Math.floor(m.x0 / BLOCK_W); bx * BLOCK_W < m.x0 + m.width; bx++) {
      const id = plotId(bx, by);
      const isOnMap = m.contains(bx * BLOCK_W + 1, by * BLOCK_H + 1);
      const isCompanyOrShop = taken.has(id) || shops.has(id);
      if (!isOnMap || isCore(bx, by) || isCompanyOrShop) continue;

      // The ring of trees and the closing road are not blocks.
      const isOuterRing =
        bx * BLOCK_W + BLOCK_W > m.x0 + m.width - 2 || by * BLOCK_H + BLOCK_H > m.y0 + m.height - 2;
      if (isOuterRing) continue;

      parks.push([bx, by]);
    }
  }
  return new TownMap(m.rows, m.x0, m.y0, parks);
}

/** The part of `CompanyInfo` the town draws. */
export interface Company {
  id: number;
  name: string;
  plot: number;
  members: number;
  tokens30d: number;
  /** What its five heaviest users made in 30 days; the house follows this. Absent from older servers. */
  topTokens30d?: number;
  brand: Brand | null;
  /** The house-wide desk tier the wallet bought (`DESKS`). */
  deskFleet?: number;
  /** The company building's dropped furniture and posters (`Placed`), if known. */
  placed?: { ch: string; x: number; y: number }[];
}
