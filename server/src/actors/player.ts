import { parseReport } from "@tokenmaxxing/core/agents-now.ts";
import { BURN_WINDOW_MS } from "@tokenmaxxing/core/cop.ts";
import { MINUTE_CAP } from "@tokenmaxxing/core/games/tokenmaxxing.ts";
import type { Usage } from "@tokenmaxxing/core/games/types.ts";
import { HOUR_MS } from "@tokenmaxxing/core/grid.ts";
import { formatPhoneCode, parsePhoneCode, phoneSecret } from "@tokenmaxxing/core/pairing.ts";
import type { TodayBySource } from "@tokenmaxxing/core/protocol.ts";
import { dayKey, worldClock } from "@tokenmaxxing/core/range.ts";
import type { Trophy } from "@tokenmaxxing/core/trophies.ts";
import {
  type IngestResponse,
  MAX_EVENTS_PER_REQUEST,
  type Source,
  type TokenEvent,
} from "@tokenmaxxing/core/types.ts";
import { chunkArray, sumBy } from "hanzio";
import { actor, UserError } from "rivetkit";
import type { Client } from "rivetkit/client";
import { db } from "rivetkit/db";
import { reconcileCursorUsage } from "../cursor-usage.ts";
import { RateLimiter } from "../rate-limit.ts";
import {
  hasRouterUsage,
  isRouterSource,
  reconcileRouterUsage,
  requireUnchangedRouterUsage,
} from "../router-usage.ts";
import { AGENT_BUCKET_MS } from "../stats.ts";
import {
  backfillTrophies,
  clearTrophies,
  migrateTrophies,
  trophiesOf,
  trophyHoursChanged,
} from "../trophies.ts";
import { coalesceBattleUpdates, drainUsageReports, reportUsageDays } from "../usage-reports.ts";
import { parseEvent } from "../validate.ts";
import { KEPT_TABLE, Kept, saveAfterActions } from "./kept.ts";
import type { registry } from "./registry.ts";
import {
  addColumns,
  background,
  type Caller,
  type ConnParams,
  callerOf,
  fromInside,
  INTERNAL_KEY,
  main,
  makeToken,
  requireInternal,
  type Sql,
  serial,
  sha256,
  splitToken,
  unauthorized,
  type Via,
  waitForTick,
} from "./shared.ts";
import type { ActivityDay, UsageDay } from "./town.ts";

const LOGIN_CODE_MS = 2 * 60_000;
const LINK_CODE_MS = 10 * 60_000;
/** The app plus linked computers. */
const MAX_DEVICES = 10;
/** `lastSeenAt` is written at most this often per device. */
const SEEN_EVERY_MS = 60_000;
const SESSION_MS = 30 * 86_400_000;
const LIVE_AGENTS_MS = 10 * 60_000;
const INSERT_CHUNK = 100;
/** Live login codes and browser sessions kept per player; minting more drops the oldest. */
const MAX_LOGIN_CODES = 5;
const MAX_SESSIONS = 20;
/**
 * Per player: a first sync's backfill still goes through at full speed (1,000 events a request),
 * a script can't fill the volume. Past either, the app's sync fails and resumes on its next run.
 */
const INGESTS_PER_MIN = 60;
const EVENTS_PER_DAY = 500_000;
/** Per computer: the helper sends one when a turn begins or ends, and a repeat now and then. */
const AGENT_REPORTS_PER_MIN = 30;
/**
 * The most tokens a minute counts for, on the leaderboards and for coins: far past any real burst
 * (a busy day is ~1.5B, about 1M a minute), so it only stops made-up numbers. Battles cap harder
 * (`MINUTE_CAP`).
 */
export const USAGE_MINUTE_CAP = 200_000_000;

interface Expiring {
  hash: string;
  expiresAt: number;
}

/** A token that syncs: the desktop app's (from sign-up) or a linked computer's (from a link code). */
interface Device {
  id: number;
  hash: string;
  kind: "app" | "linked";
  /** The computer's name, as it gave it when linking. */
  name: string;
  /** `process.platform` of the computer: darwin, linux, … */
  platform: string;
  createdAt: number;
  lastSeenAt: number;
}

/** A device as its player sees it. */
export type DeviceInfo = Omit<Device, "hash"> & { current: boolean };

interface PlayerState {
  userId: number;
  devices: Device[];
  nextDeviceId: number;
  /** Browser sessions made from login codes. */
  sessions: Expiring[];
  loginCodes: Expiring[];
  /** Codes the app makes for linking another computer. */
  linkCodes: Expiring[];
  /** Events stored on a world day, for `EVENTS_PER_DAY`. Optional: players from before have none. */
  stored?: { day: string; events: number };
}

const COLUMNS = [
  "source",
  "session_id",
  "agent_id",
  "message_id",
  "request_id",
  "timestamp",
  "day",
  "model",
  "message_type",
  "input_tokens",
  "output_tokens",
  "cache_creation_tokens",
  "cache_read_tokens",
  "reasoning_tokens",
  "cost_cents",
];

const eventRow = (e: TokenEvent) => [
  e.source,
  e.sessionId,
  e.agentId,
  e.messageId,
  e.requestId,
  e.timestamp,
  dayKey(e.timestamp),
  e.model,
  e.messageType,
  e.inputTokens,
  e.outputTokens,
  e.cacheCreationTokens,
  e.cacheReadTokens,
  e.reasoningTokens,
  e.costCents ?? null,
];

const live = (list: Expiring[], now: number) => list.filter((e) => e.expiresAt > now);

/**
 * Shared by desktop sign-in and phone pairing: only hashes are persisted, never the code. A phone's code is
 * short enough to type (`42-K7QF-M2XP`); the desktop's goes in a link, so it stays long.
 */
function loginCode(state: PlayerState, phone = false): { code: string; expiresAt: number } {
  const now = Date.now();
  const secret = phone ? phoneSecret() : null;
  const { token, hash } = secret
    ? { token: formatPhoneCode(state.userId, secret), hash: sha256(secret) }
    : makeToken(state.userId);
  const expiresAt = now + LOGIN_CODE_MS;
  state.loginCodes = [...live(state.loginCodes, now), { hash, expiresAt }].slice(-MAX_LOGIN_CODES);
  return { code: token, expiresAt };
}

/** Which kind of credential `secret` is for this player (and which device), if any. */
function credential(s: PlayerState, secret: string, now: number): { via: Via; deviceId?: number } | null {
  const hash = sha256(secret);
  const device = s.devices.find((d) => d.hash === hash);
  if (device) return { via: device.kind === "app" ? "device" : "linked", deviceId: device.id };
  if (s.sessions.some((x) => x.hash === hash && x.expiresAt > now)) return { via: "session" };
  return null;
}

/** Every call from a device counts as it being around, for the list of computers. */
function seen(s: PlayerState, deviceId: number | undefined, now: number): void {
  const device = s.devices.find((d) => d.id === deviceId);
  if (device && now - device.lastSeenAt > SEEN_EVERY_MS) device.lastSeenAt = now;
}

/** A computer's name, as it'll be listed: printable, trimmed, at most 40 characters. */
function deviceName(raw: unknown): string {
  // `\p{C}` is every control, format and unassigned character: a pasted newline or a zero-width space.
  const printable = typeof raw === "string" ? raw.replace(/[\p{C}]/gu, "") : "";
  const name = printable.trim().slice(0, 40);
  if (!name) throw new UserError("Give the computer a name.", { code: "invalid_name" });
  return name;
}

const platformOf = (raw: unknown): string =>
  typeof raw === "string" && /^[a-z0-9]{1,16}$/.test(raw) ? raw : "unknown";

/** Before linked computers, a player kept only the app's token hashes. */
function upgraded(state: PlayerState): PlayerState {
  const old = state as PlayerState & { tokens?: string[] };
  if (old.tokens) {
    state.devices = old.tokens.map((hash, i) => ({
      id: i + 1,
      hash,
      kind: "app",
      name: "Desktop app",
      platform: "darwin",
      createdAt: 0,
      lastSeenAt: 0,
    }));
    state.nextDeviceId = old.tokens.length + 1;
    delete old.tokens;
  }
  state.linkCodes ??= [];
  return state;
}

/** Who a connection to this player is: another actor, the player by one of their tokens, or nobody yet. */
function callerFor(state: PlayerState, params: ConnParams | undefined): Caller {
  if (params?.internal === INTERNAL_KEY) return { kind: "internal" };
  if (params?.token === undefined) return { kind: "anonymous" };
  const t = splitToken(params.token);
  const cred = t && t.userId === state.userId ? credential(state, t.secret, Date.now()) : null;
  if (!cred) throw unauthorized();
  seen(state, cred.deviceId, Date.now());
  return { kind: "user", userId: state.userId, ...cred };
}

export const player = actor({
  // Building the new partial index can take longer for players with a large backfill.
  // The app syncs every 2 minutes. Asleep in between (the default is 30s), every sync woke the
  // player cold and read its database back from storage a page at a time.
  options: { onMigrateTimeout: 120_000, sleepTimeout: 5 * 60_000 },
  onCreate: async (c, raw: { userId: number; tokenHash: string; internal: string }) => {
    const input = fromInside<{ userId: number; tokenHash: string }>(raw);
    const now = Date.now();
    const first: PlayerState = {
      userId: input.userId,
      devices: [
        {
          id: 1,
          hash: input.tokenHash,
          kind: "app",
          name: "Desktop app",
          platform: "darwin",
          createdAt: now,
          lastSeenAt: now,
        },
      ],
      nextDeviceId: 2,
      sessions: [],
      loginCodes: [],
      linkCodes: [],
    };
    await Kept.create(c.db, first);
  },
  createVars: async (c) => {
    const kept = await Kept.load<PlayerState>(c.db);
    return {
      /** Who the player is and how they sign in: saved after every action (`saveAfterActions`). */
      state: upgraded(kept.value),
      kept,
      callers: new Map<string, Caller>(),
      loop: null as Promise<void> | null,
      serial: serial(),
      hasRouterEvents: await hasRouterUsage(c.db),
      ingests: new RateLimiter(INGESTS_PER_MIN, 60_000),
      agentReports: new RateLimiter(AGENT_REPORTS_PER_MIN, 60_000),
      phoneCodes: new RateLimiter(5, 60_000),
      /** Guesses at a short phone code: 10 a minute against 40 bits and at most 5 live codes. */
      phoneRedeems: new RateLimiter(10, 60_000),
      battleUpdate: coalesceBattleUpdates(),
      /** Trophies keep to their own lock: working them out must never hold up a sync. */
      trophyLock: serial(),
    };
  },
  db: db({
    onMigrate: async (d) => {
      await d.execute(KEPT_TABLE);
      await migrateEvents(d);
    },
  }),
  onConnect: (c, conn) => {
    c.vars.callers.set(conn.id, callerFor(c.vars.state, conn.params as ConnParams | undefined));
  },
  onDisconnect: (c, conn) => {
    c.vars.callers.delete(conn.id);
  },
  // A wake also repairs totals from requests interrupted before the client could retry.
  onWake: (c) => {
    const signal = c.abortSignal;
    c.vars.loop = background("player", async () => {
      while (!signal.aborted) {
        try {
          await c.keepAwake(cleanExcludedEvents(c.db, signal));
          await c.keepAwake(requeueEveryDay(c.db, signal));
          await c.keepAwake(backfillTrophies(c.db, c.vars.trophyLock, signal));
          await c.keepAwake(
            drainUsageReports(c.db, c.vars.serial, signal, (days) => {
              signal.throwIfAborted();
              return report(c.db, c.client<typeof registry>(), c.vars.state.userId, days, Date.now());
            }),
          );
          return;
        } catch (err) {
          if (signal.aborted) return;
          console.warn(`[usage] report retry failed: ${String(err)}`);
          if (!(await waitForTick(signal, 5_000))) return;
        }
      }
    });
  },
  onSleep: async (c) => {
    await c.vars.loop;
    await c.vars.kept.save();
  },
  actions: {
    /** For other actors checking a token: which credential it is, or null. */
    verify: (c, secret: string): Via | null => {
      requireInternal(callerOf(c));
      return credential(c.vars.state, secret, Date.now())?.via ?? null;
    },

    /** The menu bar app's "Open world": a code the browser trades for a session. */
    mintLoginCode: (c): string => {
      requireDevice(callerOf(c));
      return loginCode(c.vars.state).code;
    },

    /** An explicitly requested phone sign-in, authorized by the app or an existing game session. */
    mintPhoneLoginCode: (c): { code: string; expiresAt: number } => {
      const caller = callerOf(c);
      if (caller.kind !== "user" || caller.via === "linked") throw unauthorized();
      if (!c.vars.phoneCodes.take("pair", Date.now()))
        throw new UserError("Too many pairing codes. Try again in a minute.", { code: "rate_limited" });
      return loginCode(c.vars.state, true);
    },

    /** Single use. Returns a 30-day browser session token. */
    redeemLoginCode: (c, code: string): string => {
      const now = Date.now();
      // A desktop code is a token. Anything else may be a phone code, which has its own rate limit.
      const phone = splitToken(code) ? null : parsePhoneCode(code);
      if (phone && !c.vars.phoneRedeems.take("redeem", now))
        throw new UserError("Too many tries. Wait a minute, then make a new code.", { code: "rate_limited" });
      const t = splitToken(code) ?? phone;
      const hash = t && t.userId === c.vars.state.userId ? sha256(t.secret) : null;
      const codes = live(c.vars.state.loginCodes, now);
      if (!hash || !codes.some((x) => x.hash === hash))
        throw new UserError("That link has expired. Open the world from the menu bar again.", {
          code: "expired",
        });
      c.vars.state.loginCodes = codes.filter((x) => x.hash !== hash);
      const session = makeToken(c.vars.state.userId);
      c.vars.state.sessions = [
        ...live(c.vars.state.sessions, now),
        { hash: session.hash, expiresAt: now + SESSION_MS },
      ].slice(-MAX_SESSIONS);
      return session.token;
    },

    /** The app's "Link a computer": a code the other computer trades for its own token. */
    mintLinkCode: (c): string => {
      requireDevice(callerOf(c));
      const now = Date.now();
      const { token, hash } = makeToken(c.vars.state.userId);
      c.vars.state.linkCodes = [
        ...live(c.vars.state.linkCodes, now),
        { hash, expiresAt: now + LINK_CODE_MS },
      ].slice(-MAX_LOGIN_CODES);
      return token;
    },

    /** Single use. Returns a token for the new computer, which can only sync. */
    redeemLinkCode: (
      c,
      code: string,
      rawName: unknown,
      rawPlatform: unknown,
    ): { token: string; deviceId: number } => {
      const name = deviceName(rawName);
      const now = Date.now();
      const t = splitToken(code);
      const hash = t && t.userId === c.vars.state.userId ? sha256(t.secret) : null;
      const codes = live(c.vars.state.linkCodes, now);
      if (!hash || !codes.some((x) => x.hash === hash))
        throw new UserError("That code has expired. Make a new one in the app: Link a computer.", {
          code: "expired",
        });
      if (c.vars.state.devices.length >= MAX_DEVICES) {
        const message = `At most ${MAX_DEVICES} computers. Remove one in the game first.`;
        throw new UserError(message, { code: "too_many_devices" });
      }

      c.vars.state.linkCodes = codes.filter((x) => x.hash !== hash);
      const device = makeToken(c.vars.state.userId);
      const id = c.vars.state.nextDeviceId++;
      c.vars.state.devices.push({
        id,
        hash: device.hash,
        kind: "linked",
        name,
        platform: platformOf(rawPlatform),
        createdAt: now,
        lastSeenAt: now,
      });
      return { token: device.token, deviceId: id };
    },

    /** My app and linked computers. */
    devices: (c): DeviceInfo[] => {
      const s = callerOf(c);
      if (s.kind !== "user" || s.via === "linked") throw unauthorized();
      return c.vars.state.devices.map(({ hash: _, ...d }) => ({ ...d, current: d.id === s.deviceId }));
    },

    /**
     * Unlinks a computer: the player can remove any linked one, a linked computer only itself. The app's
     * own device stays, as losing it would lose the account.
     */
    revokeDevice: (c, id: number): void => {
      const s = callerOf(c);
      if (s.kind !== "user" || (s.via === "linked" && s.deviceId !== id)) throw unauthorized();
      const device = c.vars.state.devices.find((d) => d.id === id);
      if (!device) throw new UserError("That computer isn't linked.", { code: "not_found" });
      if (device.kind === "app") throw new UserError("The app can't be removed.", { code: "forbidden" });
      c.vars.state.devices = c.vars.state.devices.filter((d) => d.id !== id);
    },

    /** From `town`, when an admin deletes the account: every token and session stops working. */
    close: (c): void => {
      requireInternal(callerOf(c));
      c.destroy();
    },

    /** From `town`, when an admin wipes someone's usage: every raw event goes, and the days they were on. */
    wipe: (c): Promise<string[]> => {
      requireInternal(callerOf(c));
      return c.vars.serial(async () => {
        const days = (await c.db.execute("SELECT DISTINCT day FROM events")) as { day: string }[];
        await c.db.execute("DELETE FROM events");
        c.vars.hasRouterEvents = false;
        await c.db.execute("DELETE FROM pending_usage_days");
        await c.vars.trophyLock(() => clearTrophies(c.db));
        return days.map((d) => d.day);
      });
    },

    /**
     * My tokens today by source (Claude Code, Codex, …) and PRs opened today, for the menu bar: shows
     * which apps' usage arrived. Raw sums, so a minute over the cap reads higher here than in the total.
     */
    todayBySource: async (c): Promise<TodayBySource> => {
      requireSyncingDevice(callerOf(c));
      const rows = (await c.db.execute(
        `SELECT source, SUM(${EVENT_TOKENS}) AS tokens, SUM(message_type = 'pr') AS prs FROM counted_events
         WHERE day = ? AND message_type IN ('assistant', 'pr') GROUP BY source ORDER BY tokens DESC`,
        dayKey(Date.now()),
      )) as { source: Source; tokens: number; prs: number }[];
      return {
        sources: rows.filter((r) => r.tokens > 0).map(({ source, tokens }) => ({ source, tokens })),
        prs: sumBy(rows, "prs"),
      };
    },

    /** For `town`: the trophies on my office shelf. */
    trophies: (c): Promise<Trophy[]> => {
      requireInternal(callerOf(c));
      return c.vars.trophyLock(() => trophiesOf(c.db, Date.now()));
    },

    /** A usage game's score (Tokenmaxxing). */
    tokensBetween: (c, from: number, to: number): Promise<Usage> => {
      requireInternal(callerOf(c));
      return tokensBetween(c.db, from, to);
    },

    /**
     * What this computer's agents are at (`core/agents-now.ts`), passed straight on to my own game tabs.
     * Nothing of it is written down.
     */
    agentsNow: (c, raw: unknown): Promise<void> => {
      const computer = requireComputer(callerOf(c));
      const now = Date.now();
      if (!c.vars.agentReports.take(String(computer), now))
        throw new UserError("Too many reports. Try again in a minute.", { code: "rate_limited" });
      const report = parseReport(raw, now);
      if (!report) throw new UserError("That isn't a report.", { code: "invalid_body" });
      return main(c.client()).world.agentsNow(c.vars.state.userId, computer, report);
    },

    ingest: (c, events: unknown): Promise<IngestResponse & { skipped: number }> => {
      requireSyncingDevice(callerOf(c));
      if (!Array.isArray(events) || events.length > MAX_EVENTS_PER_REQUEST)
        throw new UserError("Too many events.", { code: "invalid_body" });
      const now = Date.now();
      if (!c.vars.ingests.take("sync", now))
        throw new UserError("Syncing too often. Try again in a minute.", { code: "rate_limited" });

      // Malformed events are dropped here and counted as `skipped` in the response.
      const valid: TokenEvent[] = [];
      for (const raw of events) {
        const e = parseEvent(raw, now);
        if (typeof e !== "string") valid.push(e);
      }

      const ingested = c.vars.serial(async () => {
        const today = dayKey(now);
        const stored = c.vars.state.stored?.day === today ? c.vars.state.stored.events : 0;
        if (stored >= EVENTS_PER_DAY) {
          const message = "That's a lot of events for one day. The rest syncs tomorrow.";
          throw new UserError(message, { code: "rate_limited" });
        }

        const routerEvents = valid.filter((e) => isRouterSource(e.source));
        const checkRouterOverlaps = routerEvents.length > 0 || c.vars.hasRouterEvents;
        const { written, routerOverlaps, days } = await c.db.transaction(
          async (tx) => {
            await requireUnchangedRouterUsage(tx, routerEvents);
            let written = 0;
            const insertedIds = new Set<number>();
            const changedAt = new Set<number>();
            const { events: reconciled, deletedAt } = await reconcileCursorUsage(tx, valid);
            for (const chunk of chunkArray(reconciled, INSERT_CHUNK)) {
              const row = `(${COLUMNS.map(() => "?").join(",")})`;
              const rows = (await tx.execute(
                `INSERT OR IGNORE INTO events (${COLUMNS.join(",")}) VALUES ${chunk.map(() => row).join(",")} RETURNING id`,
                ...chunk.flatMap(eventRow),
              )) as { id: number }[];
              written += rows.length;
              if (routerEvents.length) for (const { id } of rows) insertedIds.add(id);
              // Replay old Cursor IDs to enrich their cost without inserting tokens again.
              // A missing cost from an older client must not erase an already reported value.
              const costs = chunk.filter(
                (e) => (e.source === "cursor_local" || e.source === "grok_bot") && e.costCents != null,
              );
              if (costs.length)
                await tx.execute(
                  `INSERT INTO events (${COLUMNS.join(",")}) VALUES ${costs.map(() => row).join(",")}
                 ON CONFLICT DO UPDATE SET cost_cents = excluded.cost_cents
                 WHERE events.cost_cents IS NOT excluded.cost_cents`,
                  ...costs.flatMap(eventRow),
                );
              // Claude logs a response once per content block and only the last line has its final
              // usage, so one split across two syncs arrives twice; a Capy event is an hour's bucket
              // that grows while Capy settles it. Both keep the larger numbers.
              const growing = chunk.filter(
                (e) =>
                  (e.source === "claude_code" || e.source === "claude_cowork" || e.source === "capy") &&
                  e.messageType === "assistant",
              );
              if (growing.length) {
                const updated = (await tx.execute(
                  `INSERT INTO events (${COLUMNS.join(",")}) VALUES ${growing.map(() => row).join(",")}
                 ON CONFLICT DO UPDATE SET
                   input_tokens = MAX(events.input_tokens, excluded.input_tokens),
                   output_tokens = MAX(events.output_tokens, excluded.output_tokens),
                   cache_creation_tokens = MAX(events.cache_creation_tokens, excluded.cache_creation_tokens),
                   cache_read_tokens = MAX(events.cache_read_tokens, excluded.cache_read_tokens)
                 WHERE excluded.input_tokens > events.input_tokens
                    OR excluded.output_tokens > events.output_tokens
                    OR excluded.cache_creation_tokens > events.cache_creation_tokens
                    OR excluded.cache_read_tokens > events.cache_read_tokens
                 ${checkRouterOverlaps ? "RETURNING timestamp" : ""}`,
                  ...growing.flatMap(eventRow),
                )) as { timestamp: number }[];
                for (const { timestamp } of updated) changedAt.add(timestamp);
              }
            }
            let routerOverlaps = 0;
            const touchedAt = valid.map((e) => e.timestamp);
            const days = new Set(touchedAt.map(dayKey));
            if (checkRouterOverlaps) {
              const assistantTimestamps = reconciled
                .filter((e) => e.messageType === "assistant")
                .map((e) => e.timestamp);
              const changes = await reconcileRouterUsage(tx, [
                ...assistantTimestamps,
                ...deletedAt,
                ...changedAt,
              ]);
              for (const { id, timestamp, router_suppressed } of changes) {
                if (router_suppressed && insertedIds.has(id)) routerOverlaps++;
                days.add(dayKey(timestamp));
                touchedAt.push(timestamp);
              }
            }
            // Also queue duplicate-only retries: the previous request may have saved events but
            // failed to report them. Keeping this with the inserts survives crashes and partial sends.
            for (const day of days)
              await tx.execute("INSERT OR IGNORE INTO pending_usage_days VALUES (?)", day);
            await trophyHoursChanged(tx, [...touchedAt, ...deletedAt]);
            return { written, routerOverlaps, days: [...days] };
          },
          { name: "ingest-events" },
        );
        c.vars.hasRouterEvents ||= routerEvents.length > 0;
        c.vars.state.stored = { day: today, events: stored + written };
        // Only this request's days. Older pending ones drain after it, a batch per turn of the lock.
        if (days.length)
          await reportUsageDays(c.db, days, (d) =>
            report(c.db, c.client<typeof registry>(), c.vars.state.userId, d, now),
          );
        const inserted = written - routerOverlaps;
        return {
          inserted,
          duplicates: valid.length - inserted,
          skipped: events.length - valid.length,
          ...(routerOverlaps > 0 ? { routerOverlaps } : {}),
        };
      });
      return ingested.then((result) => {
        if (valid.length > 0) {
          const signal = c.abortSignal;
          // A failed drain leaves its days in `pending_usage_days`, so the next wake or sync picks them up.
          c.waitUntil(
            drainUsageReports(c.db, c.vars.serial, signal, (days) =>
              report(c.db, c.client<typeof registry>(), c.vars.state.userId, days, Date.now()),
            ).catch(() => {}),
          );

          const arcade = main(c.client()).arcade;
          const userId = c.vars.state.userId;
          // The raw events and totals are already acknowledged. A slow match must not keep the
          // ingest lock or delay this response, and backfills must not queue a call for every batch.
          // A failed battle update is sent again by the next sync.
          c.waitUntil(
            c.vars
              .battleUpdate(async () => {
                if (!signal.aborted) await arcade.usage(userId);
              })
              .catch(() => {}),
          );
        }
        return result;
      });
    },
  },
});

saveAfterActions(player);

/** Upgrade existing player databases without re-enqueuing history on each wake. */
export async function migrateEvents(d: Sql): Promise<void> {
  await d.execute(`CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY,
    source TEXT NOT NULL,
    session_id TEXT NOT NULL,
    agent_id TEXT,
    message_id TEXT NOT NULL,
    request_id TEXT,
    timestamp INTEGER NOT NULL,
    day TEXT NOT NULL,
    model TEXT NOT NULL,
    message_type TEXT NOT NULL,
    input_tokens INTEGER NOT NULL,
    output_tokens INTEGER NOT NULL,
    cache_creation_tokens INTEGER NOT NULL,
    cache_read_tokens INTEGER NOT NULL,
    reasoning_tokens INTEGER
  )`);
  await addColumns(d, "events", { cost_cents: "REAL", router_suppressed: "INTEGER NOT NULL DEFAULT 0" });
  // Router observations remain deduped in the ledger even while another source supplies their usage.
  await d.execute(
    "CREATE VIEW IF NOT EXISTS counted_events AS SELECT * FROM events WHERE router_suppressed = 0",
  );
  // Re-sent events are dropped here; the app relies on it after a crash or reinstall.
  await d.execute(`CREATE UNIQUE INDEX IF NOT EXISTS events_dedup
    ON events (source, message_id, COALESCE(request_id, ''), message_type)`);
  await d.execute("CREATE INDEX IF NOT EXISTS events_day ON events (day, message_type)");
  await d.execute("CREATE INDEX IF NOT EXISTS events_time ON events (timestamp)");
  // Recent activity and MAX(timestamp) must not read a player's entire history.
  await d.execute(`CREATE INDEX IF NOT EXISTS events_assistant_time
    ON events (timestamp, session_id, agent_id) WHERE message_type = 'assistant'`);
  await d.execute("CREATE TABLE IF NOT EXISTS pending_usage_days (day TEXT PRIMARY KEY)");
  // Reconcile old totals once when upgrading: earlier versions acknowledged duplicate retries
  // without reporting their days. A failed repair remains in the persistent queue.
  await d.execute("CREATE TABLE IF NOT EXISTS usage_report_migrations (version INTEGER PRIMARY KEY)");
  if (!(await d.execute("SELECT 1 FROM usage_report_migrations WHERE version = 1")).length) {
    await d.execute("INSERT OR IGNORE INTO pending_usage_days SELECT DISTINCT day FROM events");
    await d.execute("INSERT OR IGNORE INTO usage_report_migrations VALUES (1)");
  }
  // Where the excluded-bots cleanup and card v2's re-queue have got to (`cleanExcludedEvents`,
  // `requeueEveryDay`), by event id.
  await d.execute("CREATE TABLE IF NOT EXISTS excluded_cleanup (last_id INTEGER NOT NULL)");
  await d.execute("CREATE TABLE IF NOT EXISTS requeue_cursor (last_id INTEGER NOT NULL)");
  await migrateTrophies(d);
}

/** Events per batch of `cleanExcludedEvents`: each is a short scan, so the actor stays responsive. */
const CLEANUP_BATCH = 2_000;

/** The highest event id, 0 for none: the passes below walk the events table up to it. */
async function maxEventId(d: Sql): Promise<number> {
  const [row] = (await d.execute("SELECT COALESCE(MAX(id), 0) AS max FROM events")) as { max: number }[];
  return row?.max ?? 0;
}

/** Where a background pass has got to, by event id: a one-row table's `last_id`, 0 before it starts. */
async function cursorOf(d: Sql, table: "excluded_cleanup" | "requeue_cursor"): Promise<number> {
  const [row] = (await d.execute(`SELECT last_id AS last FROM ${table}`)) as { last: number }[];
  return row?.last ?? 0;
}

/**
 * Removes Cursor-tagged Grok Bot rows and re-reports their days, once. A later sync can store the
 * same dashboard rows as `grok_bot`; leaving the Cursor copies would count them twice. It runs in
 * the background, a range of ids at a time, picking up where it stopped: in `onMigrate`, one
 * statement over a big history outlived the 30 s startup limit and left the player unable to start.
 */
export async function cleanExcludedEvents(d: Sql, signal?: AbortSignal): Promise<void> {
  if ((await d.execute("SELECT 1 FROM usage_report_migrations WHERE version = 4")).length) return;
  // Version 3 finished on an exact model list and left its cursor at the end of the table.
  // Start over once so any other `grok-bot*` row still tagged as Cursor is removed, then resume
  // from `excluded_cleanup` if this pass is interrupted. `grok_bot` rows are the copy we keep.
  if ((await d.execute("SELECT 1 FROM usage_report_migrations WHERE version = 3")).length) {
    await d.execute("DELETE FROM excluded_cleanup");
    await d.execute("DELETE FROM usage_report_migrations WHERE version = 3");
  }
  // The unary `+` keeps SQLite on the id range: through the `source` index, every batch would scan
  // all of a player's Cursor events. The model test matches `isGrokBotModel`.
  const match = `+source = 'cursor_local' AND (+model = 'grok-bot' OR +model GLOB 'grok-bot-*') AND id > ? AND id <= ?`;
  const last = await cursorOf(d, "excluded_cleanup");
  const max = await maxEventId(d);
  for (let from = last; from < max; from += CLEANUP_BATCH) {
    signal?.throwIfAborted();
    const to = from + CLEANUP_BATCH;
    // Re-running a batch after a crash is harmless: the days are queued again and nothing is left to delete.
    await d.execute(
      `INSERT OR IGNORE INTO pending_usage_days SELECT DISTINCT day FROM events WHERE ${match}`,
      from,
      to,
    );
    await d.execute(
      `INSERT OR IGNORE INTO trophy_dirty SELECT DISTINCT timestamp / 3600000 FROM events WHERE ${match}`,
      from,
      to,
    );
    await d.execute(`DELETE FROM events WHERE ${match}`, from, to);
    await d.execute("DELETE FROM excluded_cleanup");
    await d.execute("INSERT INTO excluded_cleanup VALUES (?)", to);
  }
  await d.execute("INSERT OR IGNORE INTO usage_report_migrations VALUES (4)");
}

/**
 * Card v2's habit columns (sessions, subagents, hours, sources) are new on `activity_daily`: every
 * stored day is re-reported once, through the same drain, so history fills them in. In the
 * background, a range of ids at a time, picking up where it stopped: in `onMigrate`, reading a big
 * history cold outlived the 30 s startup limit, rolled back, and every start tried it again.
 */
export async function requeueEveryDay(d: Sql, signal?: AbortSignal): Promise<void> {
  if ((await d.execute("SELECT 1 FROM usage_report_migrations WHERE version = 5")).length) return;
  const last = await cursorOf(d, "requeue_cursor");
  const max = await maxEventId(d);
  for (let from = last; from < max; from += CLEANUP_BATCH) {
    signal?.throwIfAborted();
    const to = from + CLEANUP_BATCH;
    await d.execute(
      "INSERT OR IGNORE INTO pending_usage_days SELECT DISTINCT day FROM events WHERE id > ? AND id <= ?",
      from,
      to,
    );
    await d.execute("DELETE FROM requeue_cursor");
    await d.execute("INSERT INTO requeue_cursor VALUES (?)", to);
  }
  await d.execute("INSERT OR IGNORE INTO usage_report_migrations VALUES (5)");
}

const EVENT_TOKENS = "input_tokens + output_tokens + cache_creation_tokens + cache_read_tokens";

/** Tokens in assistant events stamped from ≤ t < to, the same sum as the leaderboard, each minute capped (and flagged). */
export async function tokensBetween(sql: Sql, from: number, to: number): Promise<Usage> {
  const [r] = (await sql.execute(
    `SELECT COALESCE(SUM(MIN(t, ?)), 0) AS tokens, COALESCE(MAX(t > ?), 0) AS flagged FROM (
       SELECT SUM(${EVENT_TOKENS}) AS t
       FROM counted_events WHERE message_type = 'assistant' AND timestamp >= ? AND timestamp < ?
       GROUP BY timestamp / 60000)`,
    MINUTE_CAP,
    MINUTE_CAP,
    from,
    to,
  )) as [{ tokens: number; flagged: number }];
  return { tokens: r.tokens, flagged: r.flagged === 1 };
}

/** The desktop app's own token. */
function requireDevice(caller: Caller): void {
  if (caller.kind !== "user" || caller.via !== "device") throw unauthorized();
}

/** The app or a linked computer: a token that sends usage, never a browser session. */
function requireSyncingDevice(caller: Caller): void {
  if (caller.kind !== "user" || caller.via === "session") throw unauthorized();
}

/** The same, and which computer it is: to tell one player's apart. */
function requireComputer(caller: Caller): number {
  requireSyncingDevice(caller);
  if (caller.kind !== "user" || caller.deviceId === undefined) throw unauthorized();
  return caller.deviceId;
}

/** Recomputes `days` from raw events and hands them to `town`, then tells `world` how busy we are. */
export async function report(
  sql: Sql,
  client: Client<typeof registry>,
  userId: number,
  days: string[],
  now: number,
): Promise<void> {
  const inDays = `day IN (${days.map(() => "?").join(",")})`;
  // Each minute counts up to USAGE_MINUTE_CAP tokens: past it, that minute's events are scaled
  // down, and what didn't count is kept per day (`capped`) for the admin page to flag.
  const scaled = (col: string) =>
    `CAST(SUM(${col} * CASE WHEN t > ? THEN ? * 1.0 / t ELSE 1 END) AS INTEGER)`;
  const usage = (await sql.execute(
    `WITH minutes AS (
       SELECT day, model, timestamp / 60000 AS minute,
              SUM(input_tokens) AS input_tokens, SUM(output_tokens) AS output_tokens,
              SUM(cache_creation_tokens) AS cache_creation_tokens, SUM(cache_read_tokens) AS cache_read_tokens,
              SUM(COALESCE(cost_cents, 0)) AS reported_cost_cents,
              COUNT(*) AS turns
       FROM counted_events WHERE ${inDays} AND message_type = 'assistant' GROUP BY day, model, minute),
     capped AS (SELECT *, SUM(${EVENT_TOKENS}) OVER (PARTITION BY minute) AS t FROM minutes)
     SELECT day, model, ${scaled("input_tokens")} AS input, ${scaled("output_tokens")} AS output,
            ${scaled("cache_creation_tokens")} AS cacheCreation, ${scaled("cache_read_tokens")} AS cacheRead,
            SUM(turns) AS turns, SUM(reported_cost_cents) AS reportedCostCents
     FROM capped
     GROUP BY day, model`,
    ...days,
    // Two cap parameters for each of the four `scaled` columns.
    ...Array(4).fill([USAGE_MINUTE_CAP, USAGE_MINUTE_CAP]).flat(),
  )) as UsageDay[];
  const capped = (await sql.execute(
    `SELECT day, SUM(t - ?) AS tokens FROM (
       SELECT day, SUM(${EVENT_TOKENS}) AS t FROM counted_events
       WHERE ${inDays} AND message_type = 'assistant' GROUP BY day, timestamp / 60000)
     WHERE t > ? GROUP BY day`,
    USAGE_MINUTE_CAP,
    ...days,
    USAGE_MINUTE_CAP,
  )) as { day: string; tokens: number }[];
  const counts = (await sql.execute(
    `SELECT day, SUM(message_type = 'user') AS prompts, SUM(message_type = 'pr') AS prs
     FROM counted_events WHERE ${inDays} GROUP BY day`,
    ...days,
  )) as { day: string; prompts: number; prs: number }[];
  // ponytail: 5-minute buckets. Two sessions inside one bucket count as 2, and a
  // silent tool call over 5 min drops out. Merge activity intervals if people compare decimals.
  // One row per active bucket (at most 288 a day): the sums, the subagents and the hour of day are
  // worked out below, the hour on the world's clock (DST-correct, which SQL isn't).
  const bucketRows = (await sql.execute(
    `SELECT day, timestamp / ? AS bucket,
            COUNT(DISTINCT session_id || ':' || COALESCE(agent_id, '')) AS agents,
            COUNT(DISTINCT CASE WHEN COALESCE(agent_id, '') != '' THEN session_id || ':' || agent_id END) AS subs
     FROM counted_events WHERE ${inDays} AND message_type = 'assistant'
     GROUP BY day, bucket`,
    AGENT_BUCKET_MS,
    ...days,
  )) as { day: string; bucket: number; agents: number; subs: number }[];
  const sessions = (await sql.execute(
    `SELECT day, COUNT(DISTINCT session_id) AS n FROM counted_events
     WHERE ${inDays} AND message_type = 'assistant' GROUP BY day`,
    ...days,
  )) as { day: string; n: number }[];
  const sourceTokens = (await sql.execute(
    `SELECT day, source, SUM(${EVENT_TOKENS}) AS tokens FROM counted_events
     WHERE ${inDays} AND message_type = 'assistant' GROUP BY day, source`,
    ...days,
  )) as { day: string; source: string; tokens: number }[];
  // Tokens by UTC hour, each minute capped like `usage` (Danish offsets are whole hours, so a UTC hour
  // is a world hour): green hours pay on these (`town/grid.ts`).
  const hourRows = (await sql.execute(
    `SELECT day, minute / 60 AS hour, SUM(MIN(t, ?)) AS tokens FROM (
       SELECT day, timestamp / 60000 AS minute, SUM(${EVENT_TOKENS}) AS t FROM counted_events
       WHERE ${inDays} AND message_type = 'assistant' GROUP BY day, minute)
     GROUP BY day, hour`,
    USAGE_MINUTE_CAP,
    ...days,
  )) as { day: string; hour: number; tokens: number }[];
  const activity: ActivityDay[] = days.map((day) => {
    const n = counts.find((r) => r.day === day);
    const rows = bucketRows.filter((r) => r.day === day);
    const hours = Array<number>(24).fill(0);
    for (const r of rows) {
      hours[worldClock(r.bucket * AGENT_BUCKET_MS).hour]!++;
    }

    const hourTokens = Array<number>(24).fill(0);
    for (const r of hourRows) {
      if (r.day === day) hourTokens[worldClock(r.hour * HOUR_MS).hour]! += r.tokens;
    }

    const sources: Record<string, number> = {};
    for (const r of sourceTokens) {
      if (r.day === day && r.tokens > 0) sources[r.source] = r.tokens;
    }

    return {
      day,
      prompts: n?.prompts ?? 0,
      prs: n?.prs ?? 0,
      agentBuckets: rows.reduce((t, r) => t + r.agents, 0),
      activeBuckets: rows.length,
      peakAgents: rows.reduce((m, r) => Math.max(m, r.agents), 0),
      capped: capped.find((r) => r.day === day)?.tokens ?? 0,
      sessions: sessions.find((r) => r.day === day)?.n ?? 0,
      subBuckets: rows.reduce((t, r) => t + r.subs, 0),
      hours: hours.join(","),
      sources: rows.length ? JSON.stringify(sources) : "",
      hourTokens: hourTokens.some((n) => n > 0) ? hourTokens.join(",") : "",
    };
  });
  await main(client).town.report(userId, days, usage, activity);

  const [{ lastAt }] = (await sql.execute(
    "SELECT MAX(timestamp) AS lastAt FROM counted_events WHERE message_type = 'assistant'",
  )) as [{ lastAt: number | null }];
  const [{ agents }] = (await sql.execute(
    `SELECT COUNT(DISTINCT session_id || ':' || COALESCE(agent_id, '')) AS agents
     FROM counted_events WHERE message_type = 'assistant' AND timestamp > ?`,
    now - LIVE_AGENTS_MS,
  )) as [{ agents: number }];
  // How hard they're going (the dungeon fires their missiles at this rate), and the last hour's burn
  // for the 429 Cop (`core/src/cop.ts`): `tokensBetween` for both windows, in one pass.
  const [recent] = (await sql.execute(
    `SELECT COALESCE(SUM(MIN(live, ?)), 0) AS live, COALESCE(SUM(MIN(hour, ?)), 0) AS hour FROM (
       SELECT SUM(CASE WHEN timestamp >= ? AND timestamp < ? THEN ${EVENT_TOKENS} ELSE 0 END) AS live,
              SUM(CASE WHEN timestamp >= ? AND timestamp < ? THEN ${EVENT_TOKENS} ELSE 0 END) AS hour
       FROM counted_events WHERE message_type = 'assistant' AND timestamp >= ? AND timestamp < ?
       GROUP BY timestamp / 60000)`,
    MINUTE_CAP,
    MINUTE_CAP,
    now - LIVE_AGENTS_MS,
    now + 1,
    now - BURN_WINDOW_MS,
    now,
    Math.min(now - LIVE_AGENTS_MS, now - BURN_WINDOW_MS),
    now + 1,
  )) as [{ live: number; hour: number }];
  const burn = Math.round(recent.live / (LIVE_AGENTS_MS / 60_000));
  if (lastAt !== null) await main(client).world.activity(userId, lastAt, agents, burn, recent.hour);
}
