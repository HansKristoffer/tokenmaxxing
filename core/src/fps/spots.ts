/** Where in town one can come (back) into the fight: any open tile with room to stand, off the doorsteps. */
import type { GameMap } from "../maps.ts";
import { isClear } from "./body.ts";
import type { Solids } from "./solids.ts";

export function spawnSpots(map: GameMap, solids: Solids): [number, number][] {
  const out: [number, number][] = [];
  for (let y = map.y0 + 1; y < map.y0 + map.height - 1; y++)
    for (let x = map.x0 + 1; x < map.x0 + map.width - 1; x++) {
      const kind = map.kind(x, y);
      if (!kind.walk || kind.portal) continue;
      if (isClear(x + 0.5, y + 0.5, solids, 0.42)) out.push([x + 0.5, y + 0.5]);
    }
  return out;
}
