/**
 * The town as a car is driven into it, here: the same solids the server checks against, built once per town and shared
 * with the follow camera.
 */
import { type DriveGround, groundOf } from "@tokenmaxxing/core/drive.ts";
import { townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { houseTier, mapOf } from "@tokenmaxxing/core/world.ts";
import { world } from "../game/world.ts";

let built: {
  map: GameMap;
  companies: typeof world.companies;
  key: string;
  ground: Omit<DriveGround, "others">;
} | null = null;

export function townGround(): Omit<DriveGround, "others"> {
  const map = mapOf("town");
  if (built?.map === map && built.companies === world.companies) return built.ground;
  const houses = [...world.companies.values()].map((c) => ({
    plot: c.plot,
    tier: houseTier(c.topTokens30d ?? c.tokens30d, c.members),
  }));
  const key = houses.map((h) => `${h.plot}.${h.tier}`).join();
  const ground =
    built?.map === map && built.key === key ? built.ground : groundOf(map, townSolids(map, houses));
  built = { map, companies: world.companies, key, ground };
  return ground;
}
