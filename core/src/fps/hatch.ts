/** Arsenalet's hatch: where whoever is in the shooter buys and changes guns, since nobody goes in anywhere in a fight. */
import type { GameMap } from "../maps.ts";
import { SHOP_DOOR_CHAR } from "../shoprooms.ts";

/** From the middle of the hatch, this many tiles. */
export const HATCH_REACH = 2.2;

/** The middle of its counter, in the shooter's tiles; null when the town has no gun shop. */
export function hatchOf(map: GameMap): { x: number; z: number } | null {
  const door = map.find(SHOP_DOOR_CHAR.guns)[0];
  // As the shop's front is built (`render3d/shops/guns.ts`): to the right of the door, a step out.
  return door ? { x: door[0] + 2.12, z: door[1] + 1.3 } : null;
}

export const isAtHatch = (at: { x: number; z: number }, hatch: { x: number; z: number } | null): boolean =>
  hatch !== null && Math.hypot(at.x - hatch.x, at.z - hatch.z) <= HATCH_REACH;
