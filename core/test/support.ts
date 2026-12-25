/** What more than one core test file needs. */
import type { GameMap } from "../src/maps.ts";

const AROUND = [
  [0, 1],
  [0, -1],
  [1, 0],
  [-1, 0],
] as const;

/** Tiles you can walk onto or stand next to (to sit, read or open a door) from (x, y). `blocked` tiles are walls. */
export function reachable(map: GameMap, x: number, y: number, blocked = new Set<string>()): Set<string> {
  const seen = new Set([`${x},${y}`]);
  const queue = [[x, y] as [number, number]];
  while (queue.length) {
    const [cx, cy] = queue.shift()!;
    for (const [dx, dy] of AROUND) {
      const nx = cx + dx;
      const ny = cy + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (map.walkable(nx, ny) && !blocked.has(key)) queue.push([nx, ny]);
    }
  }
  return seen;
}

/** Whether a tile the walk reached lies beside (x, y), so someone can stand there and face it. */
export const reachableBeside = (map: GameMap, seen: Set<string>, x: number, y: number) =>
  AROUND.some(([dx, dy]) => seen.has(`${x + dx},${y + dy}`) && map.walkable(x + dx, y + dy));
