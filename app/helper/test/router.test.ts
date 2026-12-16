import { Database } from "bun:sqlite";
import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { MAX_EVENTS_PER_REQUEST, type TokenEvent } from "@tokenmaxxing/core/types.ts";
import { importRouter } from "../src/router.ts";

let dir: string;
let path: string;
const date = "2025-03-09T01:02:03.000Z";
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "router-"));
  path = join(dir, "usage.sqlite");
  const db = new Database(path);
  db.run(
    "CREATE TABLE usage_history(id INTEGER PRIMARY KEY, timestamp, model, success, tokens_input, tokens_output, tokens_cache_read, tokens_cache_creation, tokens_reasoning, account_key)",
  );
  db.run(
    "CREATE TABLE usageHistory(id INTEGER PRIMARY KEY, timestamp, model, status, promptTokens, completionTokens, tokens, apiKey)",
  );
  db.run("INSERT INTO usage_history VALUES(1, ?, 'model-a', 1, 100, 25, 30, 10, 12, 'private')", [date]);
  db.run("INSERT INTO usageHistory VALUES(1, ?, 'model-a', 'ok', 100, 25, ?, 'private')", [
    date,
    JSON.stringify({ cached_tokens: 30, cache_creation_input_tokens: 10, reasoning_tokens: 12 }),
  ]);
  db.close();
});
afterEach(() => rm(dir, { recursive: true, force: true }));

test("preview is local, reads only successful requests and keeps cache and reasoning within totals", async () => {
  const db = new Database(path);
  db.run("INSERT INTO usage_history VALUES(2, ?, 'model-a', 0, 20, 10, 0, 0, 0, 'private')", [date]);
  db.close();
  const events: TokenEvent[] = [];
  const send = async (batch: TokenEvent[]) => {
    events.push(...batch);
    return { inserted: batch.length, duplicates: 0, skipped: 0 };
  };
  expect(await importRouter("omniroute", path, {})).toMatchObject({ requests: 1, tokens: 125, inserted: 0 });
  for (const source of ["omniroute", "9router", "omniroute"] as const) {
    await importRouter(source, path, {}, send);
  }
  expect(events).toHaveLength(3);
  for (const e of events) {
    expect(e).toMatchObject({
      inputTokens: 60,
      outputTokens: 25,
      cacheReadTokens: 30,
      cacheCreationTokens: 10,
      reasoningTokens: 12,
    });
    expect(JSON.stringify(e)).not.toContain("private");
  }
  expect(events[0]).toEqual(events[2]);
  expect(events[0]?.messageId).not.toBe(events[1]?.messageId);
});

test("preview counts successful empty rows, failed rows and matching distinct IDs inside the window", async () => {
  const db = new Database(path);
  db.run("INSERT INTO usageHistory VALUES(2, ?, NULL, 'success', 0, 0, NULL, 'private')", [date]);
  db.run("INSERT INTO usageHistory VALUES(3, ?, NULL, 'failed', 20, 10, 'bad json', 'private')", [date]);
  db.run("INSERT INTO usageHistory VALUES(4, ?, NULL, NULL, 20, 'unknown', NULL, 'private')", [date]);
  db.run("INSERT INTO usageHistory VALUES(5, 'unknown', NULL, 'failed', 20, 10, NULL, 'private')");
  db.run("INSERT INTO usageHistory VALUES(6, ?, 'model-a', 'ok', 100, 25, '{}', 'private')", [
    date.replace(".000", ""),
  ]);
  db.run(
    "INSERT INTO usageHistory VALUES(7, '2025-03-09T01:02:03.001Z', NULL, 'failed', 20, 10, NULL, 'private')",
  );
  db.run("INSERT INTO usage_history VALUES(2, ?, NULL, 1, 0, 0, NULL, NULL, NULL, 'private')", [date]);
  db.close();
  const window = { from: date, until: "2025-03-09T01:02:03.001Z" };
  const result = await importRouter("9router", path, window);
  expect(result).toMatchObject({
    requests: 2,
    tokens: 250,
    nonSuccessRequests: 2,
    nonSuccessTokens: 30,
    nonSuccessUnknownTokens: 1,
    excludedUnknownTimestamps: 1,
    zeroTokenRequests: 1,
    potentialDuplicates: 1,
    ...window,
  });
  expect(await importRouter("omniroute", path, {})).toMatchObject({ requests: 1, zeroTokenRequests: 1 });
  const sent: TokenEvent[] = [];
  await importRouter("9router", path, window, async (events) => {
    sent.push(...events);
    return { inserted: 1, duplicates: 1, routerOverlaps: 1, skipped: 0 };
  });
  expect(sent).toHaveLength(2);
  expect(sent[0]?.messageId).not.toBe(sent[1]?.messageId);
});

test("acknowledgements separate router overlaps from exact replays and reject invalid counts", async () => {
  const valid = { inserted: 0, duplicates: 1, routerOverlaps: 1, skipped: 0 };
  expect(await importRouter("9router", path, {}, async () => valid)).toMatchObject({
    inserted: 0,
    duplicates: 0,
    routerOverlaps: 1,
  });
  expect(
    await importRouter("9router", path, {}, async () => ({ inserted: 0, duplicates: 1, skipped: 0 })),
  ).toMatchObject({ inserted: 0, duplicates: 1, routerOverlaps: 0 });
  for (const bad of [
    { ...valid, routerOverlaps: -1 },
    { ...valid, routerOverlaps: 0.5 },
    { ...valid, routerOverlaps: 2 },
    { ...valid, routerOverlaps: NaN },
    { ...valid, skipped: 1 },
    { ...valid, inserted: 1 },
    { ...valid, duplicates: 0 },
  ]) {
    await expect(importRouter("9router", path, {}, async () => bad)).rejects.toThrow("acknowledge");
  }
});

test("bounds are half open, a rejected batch fails loudly", async () => {
  expect((await importRouter("9router", path, { from: date })).tokens).toBe(125);
  expect((await importRouter("9router", path, { until: date })).requests).toBe(0);
  await expect(importRouter("9router", path, { from: "yesterday" })).rejects.toThrow();
  await expect(
    importRouter("9router", path, {}, async () => ({ inserted: 0, duplicates: 0, skipped: 1 })),
  ).rejects.toThrow("acknowledge");
});

test("invalid input or a missing database cannot send anything", async () => {
  const db = new Database(path);
  db.run("UPDATE usageHistory SET tokens='not json'");
  db.run("UPDATE usage_history SET tokens_cache_read=101");
  db.close();
  let calls = 0;
  const send = async () => {
    calls++;
    return { inserted: 1, duplicates: 0, skipped: 0 };
  };
  await expect(importRouter("9router", path, {}, send)).rejects.toThrow();
  await expect(importRouter("omniroute", path, {}, send)).rejects.toThrow();
  await expect(importRouter("omniroute", `${path}.missing`, {}, send)).rejects.toThrow();
  expect(await Bun.file(`${path}.missing`).exists()).toBe(false);
  expect(calls).toBe(0);
});

test("a malformed token-bearing row after a full batch prevents even the first send", async () => {
  const db = new Database(path);
  db.run(
    `WITH RECURSIVE ids(id) AS (
      SELECT 2 UNION ALL SELECT id + 1 FROM ids WHERE id <= ${MAX_EVENTS_PER_REQUEST}
    ) INSERT INTO usageHistory SELECT id, ?, 'model', 'ok', 1, 1, CASE
      WHEN id <= ${MAX_EVENTS_PER_REQUEST} THEN '{}' ELSE NULL END, 'private' FROM ids`,
    [date],
  );
  db.close();
  let calls = 0;
  await expect(
    importRouter("9router", path, {}, async (events) => {
      calls++;
      return { inserted: events.length, duplicates: 0, skipped: 0 };
    }),
  ).rejects.toThrow("Invalid 9Router token data");
  expect(calls).toBe(0);
});

test("validate 9Router token JSON only inside the requested window", async () => {
  const db = new Database(path);
  try {
    for (const bad of ["bad json", "[]", '{"cached_tokens":true}']) {
      db.run("UPDATE usageHistory SET tokens = ?", [bad]);
      await expect(importRouter("9router", path, {})).rejects.toThrow();
      expect((await importRouter("9router", path, { until: date })).requests).toBe(0);
    }
  } finally {
    db.close();
  }
});
