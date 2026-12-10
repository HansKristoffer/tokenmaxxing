import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { chmod, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { type TokenEvent, tokenEvent } from "../types.ts";

/**
 * Capy (capy.ai) runs its agents in its own cloud, even for threads on this computer, so it keeps no
 * usage on disk: the only ledger is its public API's usage series. It needs an API key the user
 * mints in Capy (Settings → API), read from `CAPY_API_KEY` or `capyKeyPath()`.
 */

const API = "https://api.capy.ai/api/v1";

/** Hourly buckets reach back at most 31 days: the first sync asks for a little less. */
const FIRST_WINDOW_MS = 30 * 24 * 3_600_000;

/** Capy says recent buckets still change while usage settles: each sync reads these again. */
const SETTLE_MS = 48 * 3_600_000;

const HOUR_MS = 3_600_000;
const PAGE_LIMIT = 1000;

/**
 * Capy names models `<provider>/<model>`. For these providers the bare name is what Claude Code, Codex
 * and Antigravity log, so a model counts as one whichever tool ran it; pricing knows both forms.
 */
const BARE_PROVIDERS = /^(?:anthropic|openai|google)\//;

/** A Capy API key, and whose usage to count with it. */
export interface CapyAccount {
  key: string;
  /** The Capy user (`user_…`) whose usage counts. Null: the organization's only member. */
  userId: string | null;
}

/** The file holding Capy API keys, one per line: `$XDG_CONFIG_HOME/tokenmaxxing/capy-api-key`. */
export const capyKeyPath = (env: NodeJS.ProcessEnv = process.env): string =>
  join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "tokenmaxxing", "capy-api-key");

/** Where the Capy desktop app keeps its data, unless `CAPY_DATA_DIR` says. */
function capyDataDir(env: NodeJS.ProcessEnv): string {
  if (env.CAPY_DATA_DIR) return env.CAPY_DATA_DIR;
  if (process.platform === "darwin") return join(homedir(), "Library", "Application Support", "Capy");
  if (process.platform === "win32") return join(env.APPDATA || join(homedir(), "AppData", "Roaming"), "Capy");
  return join(env.XDG_CONFIG_HOME || join(homedir(), ".config"), "Capy");
}

/**
 * Capy on this computer, for the menu bar: `connected` with a key, `no_key` when the Capy app is here but
 * there's no key yet, and null when there's no sign of Capy (nothing to offer).
 */
export async function capyOnThisComputer(
  env: NodeJS.ProcessEnv = process.env,
): Promise<"connected" | "no_key" | null> {
  if ((await localCapyAccounts(env)).length) return "connected";
  return existsSync(capyDataDir(env)) ? "no_key" : null;
}

/**
 * Who I am in Capy: `CAPY_USER_ID`, else the user id the desktop app saves beside its (encrypted)
 * session. Only that id is read; the credential stays where it is.
 */
async function capyUserId(env: NodeJS.ProcessEnv): Promise<string | null> {
  if (env.CAPY_USER_ID) return env.CAPY_USER_ID;
  try {
    const raw = await readFile(join(capyDataDir(env), "session-credential.json"), "utf8");
    const userId = (JSON.parse(raw) as { userId?: unknown }).userId;
    return typeof userId === "string" && userId.startsWith("user_") ? userId : null;
  } catch {
    return null;
  }
}

/** The keys in some text: whitespace-separated words starting `capy_`, each once. */
const keysIn = (text: string): string[] => [
  ...new Set(text.split(/\s+/).filter((k) => k.startsWith("capy_"))),
];

/** The key file's keys, or none without one. */
async function savedKeys(env: NodeJS.ProcessEnv): Promise<string[]> {
  try {
    return keysIn(await readFile(capyKeyPath(env), "utf8"));
  } catch {
    return [];
  }
}

/** Every Capy API key this computer has, from `CAPY_API_KEY` and the key file, each once. */
export async function localCapyAccounts(env: NodeJS.ProcessEnv = process.env): Promise<CapyAccount[]> {
  const keys = keysIn(`${env.CAPY_API_KEY ?? ""}\n${(await savedKeys(env)).join("\n")}`);
  if (!keys.length) return [];
  const userId = await capyUserId(env);
  return keys.map((key) => ({ key, userId }));
}

/** Adds `key` to the key file, keeping the keys already in it; only this user can read the file. */
export async function saveCapyKey(key: string, env: NodeJS.ProcessEnv = process.env): Promise<string> {
  const path = capyKeyPath(env);
  const keys = keysIn(`${(await savedKeys(env)).join("\n")}\n${key}`);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${keys.join("\n")}\n`, { mode: 0o600 });
  await chmod(path, 0o600);
  return path;
}

/** A key's id in sync state: never the key itself. */
export const capyKeyId = (key: string): string => createHash("sha256").update(key).digest("hex").slice(0, 16);

/** The window to read: the last 30 days the first time, then from two days before the last read. */
export function capyWindow(lastTo: number | undefined, now: number): { from: number; to: number } {
  const earliest = now - FIRST_WINDOW_MS;
  const from = lastTo === undefined ? earliest : Math.max(earliest, lastTo - SETTLE_MS);
  return { from: Math.floor(from / HOUR_MS) * HOUR_MS, to: now };
}

interface UsageRow {
  start: string;
  dimensions: { threadId?: string | null; itemType?: string; model?: string | null };
  tokens: { inputTokens: number; outputTokens: number; cacheReadTokens: number; cacheWriteTokens: number };
}

const count = (n: unknown): number =>
  typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.round(n) : 0;

/** A stable number in [0, n) for a string. */
const spread = (s: string, n: number): number => createHash("sha256").update(s).digest().readUInt32BE(0) % n;

/**
 * One hour of one model in one thread, as an event. The id is the bucket, so a bucket that grows
 * while it settles comes back with the same id and the server keeps the larger numbers. Capy's
 * `inputTokens` includes the cache reads and writes; ours doesn't. A bucket is stamped at a stable
 * second inside its hour, not all on the hour, so the hour's threads don't share one minute.
 * The model loses its provider prefix where `BARE_PROVIDERS` says.
 */
export function capyEvent(row: UsageRow, now: number): TokenEvent | null {
  const start = Date.parse(row.start);
  const model = row.dimensions.model;
  if (row.dimensions.itemType !== "llm" || !model || !Number.isFinite(start)) return null;
  const thread = row.dimensions.threadId ?? "none";
  const cacheRead = count(row.tokens.cacheReadTokens);
  const cacheWrite = count(row.tokens.cacheWriteTokens);
  const input = Math.max(0, count(row.tokens.inputTokens) - cacheRead - cacheWrite);
  const output = count(row.tokens.outputTokens);
  if (input + output + cacheRead + cacheWrite === 0) return null;
  const id = `capy:${start}:${thread}:${model}`;
  return tokenEvent({
    source: "capy",
    sessionId: thread,
    messageId: createHash("sha256").update(id).digest("hex"),
    timestamp: Math.min(start + spread(id, HOUR_MS / 1000) * 1000, now),
    messageType: "assistant",
    model: model.replace(BARE_PROVIDERS, ""),
    inputTokens: input,
    outputTokens: output,
    cacheCreationTokens: cacheWrite,
    cacheReadTokens: cacheRead,
  });
}

export type CapyResult =
  | { events: TokenEvent[]; to: number }
  /** The key was refused, can't read usage, or Capy asked us to wait: try again next time. */
  | { events: TokenEvent[]; problem: string };

const REJECTED = "Capy rejected the API key";

/** The organization's only member, or why it can't be told (several members, none, or a bad key). */
async function soleMember(key: string, fetchImpl: typeof fetch): Promise<string | { problem: string }> {
  const res = await fetchImpl(`${API}/users`, { headers: headers(key) });
  if (res.status === 401) return { problem: REJECTED };
  const items = res.ok ? (((await res.json()) as { items?: { id?: unknown }[] }).items ?? []) : [];
  return items.length === 1 && typeof items[0]?.id === "string"
    ? items[0].id
    : { problem: "can't tell which Capy user you are: set CAPY_USER_ID" };
}

/**
 * Whether `key` can read my usage, by asking for the last hour of it: null when it can, else why not.
 * Throws when Capy can't be reached.
 */
export async function checkCapyKey(
  key: string,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl: typeof fetch = fetch,
  now = Date.now(),
): Promise<string | null> {
  const r = await fetchCapyUsage(
    { key, userId: await capyUserId(env) },
    { from: now - HOUR_MS, to: now },
    fetchImpl,
  );
  return "problem" in r ? r.problem : null;
}

const headers = (key: string) => ({ authorization: `Bearer ${key}`, "user-agent": "tokenmaxxing" });

/**
 * My model usage between `from` and `to`, per hour, thread and model, from `GET /usage/series`.
 * Only my own user's rows are asked for, so teammates' usage is never counted. Machine time,
 * images and Capy's PR reviews carry no model turns of mine and are skipped.
 */
export async function fetchCapyUsage(
  account: CapyAccount,
  window: { from: number; to: number },
  fetchImpl: typeof fetch = fetch,
): Promise<CapyResult> {
  const userId = account.userId ?? (await soleMember(account.key, fetchImpl));
  if (typeof userId !== "string") return { events: [], problem: userId.problem };

  const events: TokenEvent[] = [];
  let cursor: string | null = null;
  do {
    const params = new URLSearchParams({
      from: new Date(window.from).toISOString(),
      to: new Date(window.to).toISOString(),
      granularity: "hour",
      userIds: userId,
      limit: String(PAGE_LIMIT),
    });
    params.append("groupBy", "thread");
    params.append("groupBy", "item");
    if (cursor) params.set("cursor", cursor);
    const res = await fetchImpl(`${API}/usage/series?${params}`, { headers: headers(account.key) });

    if (res.status === 401) return { events, problem: REJECTED };
    if (res.status === 403) return { events, problem: "this Capy API key can't read usage" };
    // Rate limited, or usage analytics briefly down: the window is read again next time.
    if (res.status === 429 || res.status === 503)
      return { events, problem: `Capy usage unavailable (${res.status})` };
    if (!res.ok) throw new Error(`Capy usage failed: ${res.status}`);

    const page = (await res.json()) as { items?: UsageRow[]; cursor?: string | null };
    for (const row of page.items ?? []) {
      const e = capyEvent(row, window.to);
      if (e) events.push(e);
    }
    cursor = page.cursor ?? null;
  } while (cursor);
  return { events, to: window.to };
}
