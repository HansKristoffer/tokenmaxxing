/** How the tests of the town's ground get about it: on foot over the tiles, and in a car through what is solid. */
import { isClear } from "../src/fps/body.ts";
import { townSolids } from "../src/fps/solids.ts";
import { type GameMap, TOWN_SPAWN } from "../src/maps.ts";
import { ROADS } from "../src/old-town.ts";

export const AROUND = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

/** Every tile one can walk to from the spawn. */
export function walked(map: GameMap): Set<string> {
  const seen = new Set([TOWN_SPAWN.join(",")]);
  const queue: (readonly [number, number])[] = [TOWN_SPAWN];
  for (let i = 0; i < queue.length; i++)
    for (const [dx, dy] of AROUND) {
      const [x, y] = [queue[i]![0] + dx, queue[i]![1] + dy];
      if (seen.has(`${x},${y}`) || !map.walkable(x, y)) continue;
      seen.add(`${x},${y}`);
      queue.push([x, y]);
    }
  return seen;
}

/** Half the width of the narrowest car, and a little; and of the widest thing on two wheels. */
export const CAR = 0.5;
export const BIKE = 0.24;
/** Points per tile the flood goes by. */
const FINE = 4;

/** Whether something `r` round can get to (x, y) from the north-west corner of the ring road. */
export function driven(map: GameMap, r = CAR): (x: number, y: number) => boolean {
  const solids = townSolids(map, []);
  const key = (i: number, j: number) => (j - map.y0 * FINE) * map.width * FINE + i - map.x0 * FINE;
  const start: [number, number] = [(ROADS[0]!.box[0] + 2) * FINE, (ROADS[0]!.box[1] + 2) * FINE];
  const seen = new Set([key(...start)]);
  const queue = [start];
  for (let k = 0; k < queue.length; k++)
    for (const [dx, dy] of AROUND) {
      const [i, j] = [queue[k]![0] + dx, queue[k]![1] + dy];
      if (seen.has(key(i, j)) || !isClear(i / FINE, j / FINE, solids, r)) continue;
      seen.add(key(i, j));
      queue.push([i, j]);
    }
  return (x, y) => seen.has(key(Math.round(x * FINE), Math.round(y * FINE)));
}
