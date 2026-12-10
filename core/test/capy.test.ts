import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  type CapyAccount,
  capyEvent,
  capyKeyPath,
  capyOnThisComputer,
  capyWindow,
  checkCapyKey,
  localCapyAccounts,
  saveCapyKey,
} from "../src/sources/capy.ts";
import { emptyState } from "../src/sync/state.ts";
import { sync } from "../src/sync/sync.ts";
import type { Source, TokenEvent } from "../src/types.ts";

const HOUR = 3_600_000;
const t0 = Date.UTC(2026, 11, 10, 12, 30);
const enabled = new Set<Source>(["capy"]);

let dir: string;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "tm-capy-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const row = (start: number, over: Record<string, unknown> = {}) => ({
  start: new Date(start).toISOString(),
  end: new Date(start + HOUR).toISOString(),
  dimensions: {
    threadId: "jam_1",
    itemType: "llm",
    itemId: "anthropic/claude-opus-5-5",
    model: "anthropic/claude-opus-5-5",
  },
  tokens: { inputTokens: 1300, outputTokens: 20, cacheReadTokens: 1000, cacheWriteTokens: 200 },
  ...over,
});

/** A fake Capy API: answers each request from `pages` in turn, and records what was asked. */
function capyApi(pages: (Response | (() => Response))[]) {
  const asked: URL[] = [];
  const auth: string[] = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    asked.push(new URL(url));
    auth.push((init.headers as Record<string, string>).authorization ?? "");
    const next = pages.shift();
    if (!next) throw new Error(`unexpected request ${url}`);
    return typeof next === "function" ? next() : next;
  }) as unknown as typeof fetch;
  return { asked, auth, fetchImpl };
}

describe("Capy", () => {
  test("keys come from CAPY_API_KEY and the key file, each once; the user id from the desktop app", async () => {
    const env = {
      XDG_CONFIG_HOME: join(dir, "config"),
      CAPY_DATA_DIR: join(dir, "capy"),
      CAPY_API_KEY: "capy_a",
    };
    expect(await localCapyAccounts(env)).toEqual([{ key: "capy_a", userId: null }]);

    await mkdir(join(dir, "config", "tokenmaxxing"), { recursive: true });
    await writeFile(capyKeyPath(env), "capy_a\ncapy_b\n\nnot-a-key\n");
    await mkdir(join(dir, "capy"));
    await writeFile(
      join(dir, "capy", "session-credential.json"),
      JSON.stringify({ version: 1, userId: "user_me", sessionId: "sess_1", ciphertext: "djEw" }),
    );
    expect(await localCapyAccounts(env)).toEqual([
      { key: "capy_a", userId: "user_me" },
      { key: "capy_b", userId: "user_me" },
    ]);
    expect(await localCapyAccounts({ ...env, CAPY_USER_ID: "user_other" })).toContainEqual({
      key: "capy_a",
      userId: "user_other",
    });
    expect(await localCapyAccounts({ XDG_CONFIG_HOME: join(dir, "none"), CAPY_DATA_DIR: dir })).toEqual([]);
  });

  test("an hour of a model in a thread is one event: cache split out of input, stamped inside its hour", () => {
    const start = Date.UTC(2026, 11, 10, 9);
    const e = capyEvent(row(start), t0)!;
    expect(e).toMatchObject({
      source: "capy",
      sessionId: "jam_1",
      messageType: "assistant",
      model: "claude-opus-5-5",
      inputTokens: 100,
      outputTokens: 20,
      cacheReadTokens: 1000,
      cacheCreationTokens: 200,
      reasoningTokens: null,
    });
    expect(e.timestamp).toBeGreaterThanOrEqual(start);
    expect(e.timestamp).toBeLessThan(start + HOUR);
    // The same bucket, re-read with more tokens, keeps its id and time.
    const grown = capyEvent(
      row(start, {
        tokens: { inputTokens: 5000, outputTokens: 90, cacheReadTokens: 0, cacheWriteTokens: 0 },
      }),
      t0,
    )!;
    expect([grown.messageId, grown.timestamp]).toEqual([e.messageId, e.timestamp]);
    // Another thread in the same hour is another event.
    const other = capyEvent(row(start, { dimensions: { ...row(start).dimensions, threadId: "jam_2" } }), t0)!;
    expect(other.messageId).not.toBe(e.messageId);
    // Providers whose bare names local tools log lose the prefix; others keep it.
    const as = (model: string) =>
      capyEvent(row(start, { dimensions: { ...row(start).dimensions, model } }), t0)!.model;
    expect([as("openai/gpt-5.5"), as("google/gemini-3-pro"), as("xai/grok-4")]).toEqual([
      "gpt-5.5",
      "gemini-3-pro",
      "xai/grok-4",
    ]);
    // The hour still running is never stamped in the future.
    expect(capyEvent(row(Date.UTC(2026, 11, 10, 12)), t0)!.timestamp).toBeLessThanOrEqual(t0);
  });

  test("machine time, reviews, images and empty rows are not model turns", () => {
    const start = Date.UTC(2026, 11, 10, 9);
    const dims = (itemType: string, model: string | null) => ({
      dimensions: { threadId: "jam_1", itemType, model },
    });
    expect(capyEvent(row(start, dims("machine", null)), t0)).toBeNull();
    expect(capyEvent(row(start, dims("review", null)), t0)).toBeNull();
    expect(capyEvent(row(start, dims("image", null)), t0)).toBeNull();
    const none = { tokens: { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 } };
    expect(capyEvent(row(start, none), t0)).toBeNull();
  });

  test("the window is 30 days the first time, then two days before the last read, on the hour", () => {
    expect(capyWindow(undefined, t0)).toEqual({ from: Date.UTC(2026, 10, 10, 12), to: t0 });
    expect(capyWindow(t0 - HOUR, t0)).toEqual({ from: Date.UTC(2026, 11, 8, 11), to: t0 });
    expect(capyWindow(t0 - 90 * 24 * HOUR, t0).from).toBe(Date.UTC(2026, 10, 10, 12));
  });

  test("sync asks for my own usage by thread and model, follows pages, and re-reads only what settles", async () => {
    const sent: TokenEvent[] = [];
    const send = async (events: TokenEvent[]) => {
      sent.push(...events);
      return { inserted: events.length, duplicates: 0 };
    };
    const api = capyApi([
      Response.json({ items: [row(t0 - 5 * HOUR)], cursor: "1:abc" }),
      Response.json({ items: [row(t0 - 4 * HOUR)], cursor: null }),
      Response.json({ items: [], cursor: null }),
    ]);
    const accounts: CapyAccount[] = [{ key: "capy_secret", userId: "user_me" }];
    const opts = {
      statePath: join(dir, "state.json"),
      enabled,
      send,
      capyAccounts: async () => accounts,
      capyFetch: api.fetchImpl,
    };

    let state = (await sync(emptyState(), { ...opts, now: () => t0 })).state;
    expect(sent).toHaveLength(2);
    const first = api.asked[0]!;
    expect(first.origin + first.pathname).toBe("https://api.capy.ai/api/v1/usage/series");
    expect(first.searchParams.get("userIds")).toBe("user_me");
    expect(first.searchParams.get("granularity")).toBe("hour");
    expect(first.searchParams.getAll("groupBy")).toEqual(["thread", "item"]);
    expect(api.asked[1]!.searchParams.get("cursor")).toBe("1:abc");
    expect(api.auth[0]).toBe("Bearer capy_secret");
    // Only a hash of the key is in sync state.
    expect(JSON.stringify(state)).not.toContain("capy_secret");

    // Asked again within 10 minutes: nothing.
    state = (await sync(state, { ...opts, now: () => t0 + 5 * 60_000 })).state;
    expect(api.asked).toHaveLength(2);

    // Then from two days before the last read.
    state = (await sync(state, { ...opts, now: () => t0 + 10 * 60_000 })).state;
    expect(api.asked).toHaveLength(3);
    expect(api.asked[2]!.searchParams.get("from")).toBe(new Date(Date.UTC(2026, 11, 8, 12)).toISOString());
  });

  test("a refused key is logged and read again next time; a key without a user asks for the only member", async () => {
    const errors: string[] = [];
    const send = async (events: TokenEvent[]) => ({ inserted: events.length, duplicates: 0 });
    const api = capyApi([
      new Response(null, { status: 401 }),
      Response.json({ items: [{ id: "user_solo", email: null, firstName: null, lastName: null }] }),
      Response.json({ items: [row(t0 - HOUR)], cursor: null }),
      Response.json({ items: [{ id: "user_a" }, { id: "user_b" }] }),
    ]);
    const opts = {
      statePath: join(dir, "state.json"),
      enabled,
      send,
      capyFetch: api.fetchImpl,
      onError: (err: unknown) => errors.push(String(err)),
    };

    const refused = await sync(emptyState(), {
      ...opts,
      capyAccounts: async () => [{ key: "capy_old", userId: "user_me" }],
      now: () => t0,
    });
    expect(errors).toEqual(["Capy rejected the API key"]);
    expect(refused.state.capy?.to).toEqual({});

    const solo = await sync(emptyState(), {
      ...opts,
      capyAccounts: async () => [{ key: "capy_new", userId: null }],
      now: () => t0,
    });
    expect(api.asked[1]!.pathname).toBe("/api/v1/users");
    expect(api.asked[2]!.searchParams.get("userIds")).toBe("user_solo");
    expect(solo.sent).toBe(1);

    // Several members and no id: nobody's usage is guessed.
    await sync(emptyState(), {
      ...opts,
      capyAccounts: async () => [{ key: "capy_team", userId: null }],
      now: () => t0,
    });
    expect(api.asked).toHaveLength(4);
    expect(errors.at(-1)).toContain("CAPY_USER_ID");
  });

  test("a saved key joins the ones in the key file, which only you can read", async () => {
    const env = { XDG_CONFIG_HOME: join(dir, "config"), CAPY_DATA_DIR: join(dir, "capy") };
    const path = await saveCapyKey("capy_a", env);
    expect(path).toBe(capyKeyPath(env));
    await saveCapyKey("capy_b", env);
    await saveCapyKey("capy_a", env);
    expect(await readFile(path, "utf8")).toBe("capy_a\ncapy_b\n");
    expect((await stat(path)).mode & 0o777).toBe(0o600);
    expect((await localCapyAccounts(env)).map((a) => a.key)).toEqual(["capy_a", "capy_b"]);
  });

  test("a key is checked by asking for my last hour of usage", async () => {
    const env = { CAPY_USER_ID: "user_me" };
    const ok = capyApi([Response.json({ items: [], cursor: null })]);
    expect(await checkCapyKey("capy_a", env, ok.fetchImpl, t0)).toBeNull();
    expect(ok.auth).toEqual(["Bearer capy_a"]);
    expect(ok.asked[0]!.searchParams.get("userIds")).toBe("user_me");
    expect(Date.parse(ok.asked[0]!.searchParams.get("from")!)).toBe(t0 - HOUR);

    const refused = capyApi([new Response(null, { status: 403 })]);
    expect(await checkCapyKey("capy_a", env, refused.fetchImpl, t0)).toBe(
      "this Capy API key can't read usage",
    );

    // Without a user id, a bad key is still called a bad key.
    const bad = capyApi([new Response(null, { status: 401 })]);
    expect(await checkCapyKey("capy_x", { CAPY_DATA_DIR: dir }, bad.fetchImpl, t0)).toBe(
      "Capy rejected the API key",
    );
    expect(bad.asked[0]!.pathname).toBe("/api/v1/users");
  });

  test("the menu offers to connect only with the Capy app here and no key", async () => {
    const env = { XDG_CONFIG_HOME: join(dir, "config"), CAPY_DATA_DIR: join(dir, "capy") };
    expect(await capyOnThisComputer(env)).toBeNull();
    await mkdir(join(dir, "capy"));
    expect(await capyOnThisComputer(env)).toBe("no_key");
    await saveCapyKey("capy_a", env);
    expect(await capyOnThisComputer(env)).toBe("connected");
  });
});
