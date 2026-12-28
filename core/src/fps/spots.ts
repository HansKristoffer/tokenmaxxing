/**
 * Where in town one can come (back) into the fight, and where the bots go looking for one: any open tile with room to
 * stand, off the doorsteps, inside the ring road round the old town. One may fight anywhere, but a fight that began all
 * over the island would be a long walk.
 */
import type { GameMap } from "../maps.ts";
import type { Box } from "../old-town.ts";
import { isClear } from "./body.ts";
import type { Solids } from "./solids.ts";

/** Inside the ring road, its near pavement included. */
const WITHIN: Box = [-20, -19, 42, 34];

export function spawnSpots(map: GameMap, solids: Solids): [number, number][] {
  const out: [number, number][] = [];
  const [x0, y0, x1, y1] = WITHIN;
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const kind = map.kind(x, y);
      if (!kind.walk || kind.portal) continue;
      if (isClear(x + 0.5, y + 0.5, solids, 0.42)) out.push([x + 0.5, y + 0.5]);
    }
  return out;
}
