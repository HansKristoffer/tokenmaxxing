import { mondayOf } from "@tokenmaxxing/core/range.ts";

interface Config {
  port: number;
  host: string;
  version: string;
  development: boolean;
  /** Per client IP, at the gateway (`proxy.ts`). */
  gateway: { ipHeader: string; requestsPerMin: number; socketsPerMin: number };
}

/** An integer env var from `min` to `max`; unset or empty is `fallback`. A bad value throws, naming the var. */
export function envInt(
  env: Record<string, string | undefined>,
  name: string,
  fallback: number,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
): number {
  const raw = env[name];
  if (raw === undefined || raw === "") return fallback;
  const n = Number(raw);
  if (!Number.isSafeInteger(n) || n < min || n > max) throw new Error(`invalid ${name}: ${raw}`);
  return n;
}

/** Parsed once at boot; a bad value fails fast instead of surfacing mid-request. */
export function loadConfig(env: Record<string, string | undefined>, version: string): Config {
  // It opens every account to whoever has it, so no short ones.
  if (env.ADMIN_TOKEN && env.ADMIN_TOKEN.length < 32)
    throw new Error("ADMIN_TOKEN is too short: use at least 32 characters (openssl rand -hex 32)");
  // Read by `raidStart`; checked here so a typo fails at boot, not on the first raid poll.
  const raidStart = env.RAID_START_WEEK;
  const isRaidWeek = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && mondayOf(value) === value;
  if (raidStart && !isRaidWeek(raidStart))
    throw new Error(`invalid RAID_START_WEEK: ${raidStart} (a Monday, YYYY-MM-DD)`);

  // Read by `lootBoost`: dev and testing only, so a typo can't quietly hand out legendaries.
  const boost = env.RAID_LOOT_BOOST;
  const isBoostSet = boost !== undefined && boost !== "";
  const isBoostInRange = Number(boost) >= 1 && Number(boost) <= 1000;
  if (isBoostSet && !isBoostInRange) throw new Error(`invalid RAID_LOOT_BOOST: ${boost} (1 to 1000)`);
  return {
    port: envInt(env, "PORT", 8787, 1, 65535),
    host: env.TOKENMAXXING_HOST ?? "0.0.0.0",
    version,
    development: env.NODE_ENV !== "production",
    gateway: {
      // Railway's edge sets it to the client's address.
      ipHeader: (env.CLIENT_IP_HEADER ?? "x-real-ip").toLowerCase(),
      requestsPerMin: envInt(env, "GATEWAY_REQUESTS_PER_MIN", 1200),
      socketsPerMin: envInt(env, "GATEWAY_SOCKETS_PER_MIN", 300),
    },
  };
}
