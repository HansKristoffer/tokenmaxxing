/**
 * One real server per test process (`server-process.ts`). `bun test` runs every file in one process and so one
 * server; `--parallel` runs each file in its own, with its own.
 */
import { dayStart } from "@tokenmaxxing/core/raid.ts";
import { dayKey } from "@tokenmaxxing/core/range.ts";
import type { TokenEvent } from "@tokenmaxxing/core/types.ts";
import { createClient } from "rivetkit/client";
import type { registry as Registry } from "../src/actors/registry.ts";
import { afterEveryTest } from "./cleanup.ts";
import { ADMIN_TOKEN, scratch, spawnServer } from "./server-process.ts";

/**
 * Starts the server; another try on fresh ports if it dies first (a port taken in the meantime, or a
 * machine too busy for the engine to come up).
 */
async function start(attempts = 5): Promise<string> {
  for (let attempt = 1; ; attempt++) {
    try {
      return (await spawnServer(scratch())).origin;
    } catch (err) {
      // On a saturated machine the engine can miss RivetKit's startup health check; if every file
      // fails at import, nothing after it runs. Give it room: a pause, then fresh ports.
      if (attempt >= attempts) throw err;
      await Bun.sleep(attempt * 2_000);
    }
  }
}

export const origin = await start();

export const client = createClient<typeof Registry>({ endpoint: `${origin}/api/rivet` });

/** A client that comes from `ip`, as Railway's edge would say (`x-real-ip`): sign-ups are limited per IP. */
export const from = (ip: string) =>
  createClient<typeof Registry>({ endpoint: `${origin}/api/rivet`, headers: { "x-real-ip": ip } });

let signUps = 0;
/** Tokens of users signed up during the current test. */
const fresh: string[] = [];

/** A fresh user; names are unique per run since `town` is shared by every test. */
export async function signUp(prefix = "u") {
  const name = `${prefix}${Date.now().toString(36)}${signUps++}`;
  const r = await from(`10.1.${Math.floor(signUps / 250)}.${signUps % 250}`)
    .town.getOrCreate(["main"])
    .signUp(name);
  fresh.push(r.token);
  return { ...r, town: client.town.getOrCreate(["main"], { params: { token: r.token } }) };
}

type User = Awaited<ReturnType<typeof signUp>>;

/** `member` applies to `owner`'s company and `owner` lets them in. */
export async function admit(owner: User, member: User, companyId: number) {
  await member.town.apply(companyId);
  return owner.town.approve(member.userId);
}

// Every test shares the town: after each test its users leave their companies, which closes them,
// so the town doesn't keep growing.
afterEveryTest.push(async () => {
  const tokens = fresh.splice(0);
  await Promise.all(
    tokens.map(
      (token) =>
        client.town
          .getOrCreate(["main"], { params: { token } })
          .leaveCompany()
          .catch(() => {}), // signed out during the test
    ),
  );
});

/** `town` as the admin page calls it. */
export const admin = () => client.town.getOrCreate(["main"], { params: { admin: ADMIN_TOKEN } });

export const as = (token: string) => ({
  town: client.town.getOrCreate(["main"], { params: { token } }),
  world: client.world.getOrCreate(["main"], { params: { token } }),
  player: (userId: number) => client.player.get([String(userId)], { params: { token } }),
  arcade: client.arcade.getOrCreate(["main"], { params: { token } }),
  arena: client.arena.getOrCreate(["main"], { params: { token } }),
  match: (id: number) => client.match.get([String(id)], { params: { token } }),
});

/** A fresh user with `coins` coins, given from the admin page (real usage that big would be capped). */
export async function rich(prefix = "rich", coins = 100) {
  const u = await signUp(prefix);
  await admin().adminSetCoins(u.userId, coins);
  return { ...u, ...as(u.token) };
}

/**
 * What today's daily quests have paid a player: each tier's draw is seeded by the date, so on some days
 * one of them (Warm up: use N tokens) is done by the usage a test ingests, and a wallet is a coin or
 * more over what the usage alone earns. Tests of what usage pays take this off.
 */
export const questCoins = (w: { quests: readonly { done: boolean; coins: number }[] }): number =>
  w.quests.reduce((n, q) => n + (q.done ? q.coins : 0), 0);

export const MIN = 60_000;
export const HOUR = 60 * MIN;
let seq = 0;

/** An hour ago, but never on yesterday: just after midnight in the world, today's boards would miss it. */
export const anHourAgoToday = () => Math.max(Date.now() - HOUR, dayStart(dayKey(Date.now())));

/**
 * Lifetime tokens past level 10 (`OFFICE_LEVEL`) and short of level 40 (the second office size): ~38B over
 * 191 minutes, each just under the per-minute cap, on a day from before signing up so it pays no coins.
 */
export async function veteran(u: { token: string; userId: number }) {
  const start = Date.UTC(2024, 0, 10, 12);
  await as(u.token)
    .player(u.userId)
    .ingest(Array.from({ length: 191 }, (_, i) => event({ inputTokens: 199e6, timestamp: start + i * MIN })));
}

export function event(overrides: Partial<TokenEvent> = {}): TokenEvent {
  seq++;
  return {
    source: "claude_code",
    sessionId: "s1",
    agentId: null,
    messageId: `m${seq}`,
    requestId: null,
    timestamp: anHourAgoToday(),
    model: "claude-haiku-4-5-20251001",
    messageType: "assistant",
    inputTokens: 100,
    outputTokens: 50,
    cacheCreationTokens: 0,
    cacheReadTokens: 0,
    reasoningTokens: null,
    ...overrides,
  };
}

/** One assistant event every 5 minutes from `start` for `durationMs`. */
export function activity(
  sessionId: string,
  start: number,
  durationMs: number,
  agentId: string | null = null,
) {
  const out: TokenEvent[] = [];
  for (let t = start; t < start + durationMs; t += 5 * MIN)
    out.push(event({ sessionId, agentId, timestamp: t }));
  return out;
}
