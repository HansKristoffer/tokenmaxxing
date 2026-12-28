/**
 * The town as a car is driven into it, here: the same solids the server checks against, built once per town and shared
 * with the follow camera. With them what the season has put on the square, which only a bycykel or a motorcycle gets to:
 * the server doesn't mind anybody riding through the Christmas tree, but it would look odd.
 */
import { type DriveGround, groundOf } from "@tokenmaxxing/core/drive.ts";
import { propSolids } from "@tokenmaxxing/core/fps/props.ts";
import { type Solid, townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { houseTier, mapOf } from "@tokenmaxxing/core/world.ts";
import { festiveNow } from "../game/festive.ts";
import { world } from "../game/world.ts";

let built: {
  map: GameMap;
  companies: typeof world.companies;
  props: string;
  key: string;
  ground: Omit<DriveGround, "others">;
} | null = null;

/** What stands on the square, asked once a minute. */
let out: { minute: number; festive: ReturnType<typeof festiveNow>; solids: Solid[]; key: string } | null =
  null;
function props(): { solids: Solid[]; key: string } {
  const now = Date.now();
  const minute = Math.floor(now / 60_000);
  const festive = festiveNow();
  if (out?.minute === minute && out.festive === festive) return out;
  const solids = propSolids(now, festive);
  out = { minute, festive, solids, key: solids.map((s) => `${s.x0}.${s.z0}`).join() };
  return out;
}

export function townGround(): Omit<DriveGround, "others"> {
  const map = mapOf("town");
  const { solids, key: today } = props();
  if (built?.map === map && built.companies === world.companies && built.props === today) return built.ground;
  const houses = [...world.companies.values()].map((c) => ({
    plot: c.plot,
    tier: houseTier(c.topTokens30d ?? c.tokens30d, c.members),
  }));
  const key = `${houses.map((h) => `${h.plot}.${h.tier}`).join()}|${today}`;
  const ground =
    built?.map === map && built.key === key ? built.ground : groundOf(map, townSolids(map, houses, solids));
  built = { map, companies: world.companies, props: today, key, ground };
  return ground;
}
