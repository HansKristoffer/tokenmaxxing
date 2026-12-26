import { expect, test } from "bun:test";
import { capyKeyId } from "../src/sources/capy.ts";
import { ghRunner } from "../src/sources/github.ts";
import { type CollectOptions, collect } from "../src/sync/collect.ts";
import { emptyState } from "../src/sync/state.ts";
import type { SyncState, TokenEvent } from "../src/types.ts";

const now = Date.UTC(2026, 11, 10, 12);

/** One collection of GitHub or Capy alone: what it counted, the state after it and what went wrong. */
async function run(opts: CollectOptions) {
  const errors: string[] = [];
  let state: SyncState = emptyState();
  const events: TokenEvent[] = [];
  for await (const batch of collect(state, {
    ...opts,
    now: () => now,
    onError: (err) => errors.push(err instanceof Error ? err.message : String(err)),
  })) {
    events.push(...batch.events);
    state = batch.commit(state);
  }
  return { events, state, errors };
}

const stub = (answer: (url: URL, headers: Headers) => Response) =>
  (async (url: string, init?: RequestInit) =>
    answer(new URL(url), new Headers(init?.headers))) as unknown as typeof fetch;

const github = (hosts: string[]) =>
  run({
    enabled: new Set(["github"]),
    githubAccounts: async () => hosts.map((host) => ({ host, login: "me", token: "t" })),
    githubFetch: stub((url) =>
      url.host === "api.github.com"
        ? Response.json({
            items: [{ html_url: "https://github.com/acme/app/pull/1", created_at: "2026-12-01T00:00:00Z" }],
          })
        : new Response("", { status: 403 }),
    ),
  });

test("a GitHub account that fails does not stop the others", async () => {
  for (const hosts of [
    ["github.com", "ghe.acme.com"],
    ["ghe.acme.com", "github.com"],
  ]) {
    const { events, state, errors } = await github(hosts);
    expect(events).toHaveLength(1);
    expect(state.github).toEqual({ cursors: { "github.com/me": "2026-12-01T00:00:00Z" }, checkedAt: now });
    expect(errors).toEqual(["GitHub search failed: 403"]);
  }
});

test("GitHub failing for every account is asked again on the next sync", async () => {
  const { state, errors } = await github(["ghe.acme.com"]);
  expect(state.github).toBeUndefined();
  expect(errors).toEqual(["GitHub search failed: 403"]);
});

const capy = (keys: string[]) =>
  run({
    enabled: new Set(["capy"]),
    capyAccounts: async () => keys.map((key) => ({ key, userId: "user_me" })),
    capyFetch: stub((_, headers) =>
      headers.get("authorization") === "Bearer capy_good"
        ? Response.json({
            items: [
              {
                start: "2026-12-10T09:00:00Z",
                dimensions: { threadId: "jam_1", itemType: "llm", model: "gpt-5.5" },
                tokens: { inputTokens: 5, outputTokens: 5, cacheReadTokens: 0, cacheWriteTokens: 0 },
              },
            ],
          })
        : new Response("", { status: 500 }),
    ),
  });

test("a Capy key that fails does not stop the others", async () => {
  for (const keys of [
    ["capy_good", "capy_bad"],
    ["capy_bad", "capy_good"],
  ]) {
    const { events, state, errors } = await capy(keys);
    expect(events).toHaveLength(1);
    expect(state.capy).toEqual({ to: { [capyKeyId("capy_good")]: now }, checkedAt: now });
    expect(errors).toEqual(["Capy usage failed: 500"]);
  }
  expect((await capy(["capy_bad"])).state.capy).toBeUndefined();
});

test("a gh that hangs is stopped and reported, not taken for signed out", async () => {
  await expect(ghRunner("sleep", 50)(["30"])).rejects.toThrow("gh took too long");
});
