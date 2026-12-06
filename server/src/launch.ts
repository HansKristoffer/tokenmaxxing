import {
  type Launch,
  launchesOf,
  OPENROUTER_MODELS,
  type PoolModel,
  poolModels,
} from "@tokenmaxxing/core/launch.ts";
import { feedOff, readJson } from "./feeds.ts";

/** One read for the whole world, not per player: OpenRouter's model list (~800 KB) every 10 minutes. */
export const LAUNCHES_EVERY_MS = 10 * 60_000;
const TIMEOUT_MS = 15_000;

/**
 * One read of OpenRouter's list at `now`, for the stand and the graveyard: the launches it says are
 * recent, and every pool model in it (`pool`). When it can't be read (offline, an error page, a list
 * that changed shape) the launches are `prev` and `pool` is null, so a bad read never takes a stand
 * down or buries anyone. `LAUNCH_FEED=off` is the kill switch for a feed gone wrong: no launches at
 * all, and the graveyard stays as it is.
 */
export async function checkModels(
  prev: Launch[],
  now: number,
): Promise<{ launches: Launch[]; pool: PoolModel[] | null }> {
  if (feedOff("LAUNCH_FEED")) return { launches: [], pool: null };
  const pool = await readJson(OPENROUTER_MODELS, poolModels, TIMEOUT_MS);
  return pool ? { launches: launchesOf(pool, now), pool } : { launches: prev, pool: null };
}
