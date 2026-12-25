/** What more than one core test file needs. */
import { afterEach } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { type GameMap, LEGEND } from "../src/maps.ts";
import type { TokenEvent } from "../src/types.ts";

/** Makes empty directories for the test file that calls it, each removed after its test. */
export function tempDirs(prefix: string): () => string {
  const dirs: string[] = [];
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
  });
  return () => {
    const dir = mkdtempSync(join(tmpdir(), prefix));
    dirs.push(dir);
    return dir;
  };
}

/** A `send` for `sync` that keeps what it is sent, and calls it all new. */
export const collector = () => {
  const sent: TokenEvent[] = [];
  return {
    sent,
    send: async (events: TokenEvent[]) => {
      sent.push(...events);
      return { inserted: events.length, duplicates: 0 };
    },
  };
};

/** The four tiles beside a tile, as `[dx, dy]`. */
export const AROUND = [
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

/** Every tile of `map` whose legend entry says `key`: its portals (doors and stairs), or its seats. */
export const tilesWith = (map: GameMap, key: "portal" | "seat") =>
  map.rows.flatMap((row, ry) =>
    Array.from(row, (_, rx) => row[rx]!).flatMap((ch, rx) =>
      LEGEND[ch]?.[key] ? [{ ch, x: rx + map.x0, y: ry + map.y0 }] : [],
    ),
  );
