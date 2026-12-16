import { expect, test } from "bun:test";
import { as, event, signUp } from "./rivet.ts";

const overlap = { inserted: 0, duplicates: 1, skipped: 0, routerOverlaps: 1 };
const replay = { inserted: 0, duplicates: 1, skipped: 0 };

test("native usage takes precedence in separate batches in either order", async () => {
  for (const routerFirst of [false, true]) {
    const u = await signUp("router-order");
    const player = as(u.token).player(u.userId);
    const native = event({ source: "codex", timestamp: Date.now(), cacheReadTokens: 20 });
    const router = event({
      source: "omniroute",
      timestamp: native.timestamp,
      inputTokens: 120,
      sessionId: "router-session",
    });
    const [first, second] = routerFirst ? [router, native] : [native, router];
    const inserted = { inserted: 1, duplicates: 0, skipped: 0 };
    expect(await player.ingest([first])).toEqual(inserted);
    expect(await player.ingest([second])).toEqual(routerFirst ? inserted : overlap);
    expect(await player.ingest([router])).toEqual(replay);
    expect(await player.todayBySource()).toEqual({ sources: [{ source: "codex", tokens: 170 }], prs: 0 });
    const profile = await u.town.profile(u.userId, "all");
    expect(profile.totals.tokens).toBe(170);
    expect(profile.models[0]?.turns).toBe(1);
  }
});

test("mixed batches preserve distinct same-source events and ignore router copies one for one", async () => {
  for (const reverse of [false, true]) {
    const u = await signUp("router-multi");
    const player = as(u.token).player(u.userId);
    const timestamp = Date.now();
    const batch = [
      event({ source: "9router", timestamp }),
      event({ source: "omniroute", timestamp }),
      event({ source: "9router", timestamp }),
      event({ source: "codex", timestamp }),
      event({ source: "omniroute", timestamp }),
      event({ source: "claude_code", timestamp }),
      event({ source: "9router", timestamp }),
    ];
    expect(await player.ingest(reverse ? batch.toReversed() : batch)).toEqual({
      inserted: 3,
      duplicates: 4,
      skipped: 0,
      routerOverlaps: 4,
    });
    expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(450);
    expect(await player.ingest([event({ source: "9router", timestamp })])).toEqual({
      inserted: 1,
      duplicates: 0,
      skipped: 0,
    });
    expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(600);
  }
});

test("router copies across batches do not reuse a match or count on replay", async () => {
  const u = await signUp("router-pairs");
  const player = as(u.token).player(u.userId);
  const timestamp = Date.now();
  const router = () => event({ source: "9router", timestamp });
  const inserted = { inserted: 1, duplicates: 0, skipped: 0 };
  expect(await player.ingest([event({ source: "omniroute", timestamp })])).toEqual(inserted);
  const copy = router();
  expect(await player.ingest([copy])).toEqual(overlap);
  expect(await player.ingest([copy])).toEqual(replay);
  expect(await player.ingest([router()])).toEqual(inserted);
  expect(await player.ingest([router()])).toEqual(inserted);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(450);
});

test("overlap requires exact timestamp, known matching model, equal token sums and an assistant turn", async () => {
  const u = await signUp("router-exact");
  const player = as(u.token).player(u.userId);
  const timestamp = Date.now();
  const events = [
    event({ source: "codex", timestamp }),
    event({ source: "claude_code", timestamp }),
    event({ source: "omniroute", timestamp: timestamp - 1 }),
    event({ source: "omniroute", timestamp, model: "other-model" }),
    event({ source: "omniroute", timestamp, inputTokens: 101 }),
    event({ source: "omniroute", timestamp, outputTokens: 51 }),
    event({ source: "omniroute", timestamp, inputTokens: 0, outputTokens: 0 }),
    event({ source: "omniroute", timestamp, messageType: "user" }),
    event({ source: "9router", timestamp, model: "unknown" }),
    event({ source: "omniroute", timestamp, model: "unknown" }),
  ];
  expect(await player.ingest(events)).toEqual({ inserted: events.length, duplicates: 0, skipped: 0 });
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(1202);
});

test("router token or reasoning corrections fail atomically, including after overlap suppression", async () => {
  const u = await signUp("router-conflict");
  const player = as(u.token).player(u.userId);
  const timestamp = Date.now();
  const original = event({ source: "omniroute", timestamp });
  const native = event({ source: "codex", timestamp });
  const other = event({ source: "9router", timestamp: timestamp - 1 });
  await expect(player.ingest([original, other, { ...original, outputTokens: 51 }])).rejects.toThrow(
    "Router usage conflict",
  );
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(0);
  expect(await player.ingest([original])).toEqual({ inserted: 1, duplicates: 0, skipped: 0 });
  expect(await player.ingest([original])).toEqual(replay);
  await expect(
    player.ingest([other, { ...original, inputTokens: 90, cacheCreationTokens: 10 }]),
  ).rejects.toThrow("Router usage conflict");
  await player.ingest([native]);
  await expect(player.ingest([other, { ...original, reasoningTokens: 1 }])).rejects.toThrow(
    "Router usage conflict",
  );
  expect(await player.ingest([original])).toEqual(replay);
  expect(await player.todayBySource()).toEqual({ sources: [{ source: "codex", tokens: 150 }], prs: 0 });
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(150);
});

test("a native counter update rechecks the affected router match", async () => {
  const u = await signUp("router-grow");
  const player = as(u.token).player(u.userId);
  const timestamp = Date.now();
  const native = event({ timestamp, outputTokens: 49 });
  const router = event({ source: "9router", timestamp });
  await player.ingest([native, router]);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(299);
  const final = { ...native, outputTokens: 50 };
  expect(await player.ingest([final])).toEqual(replay);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(150);
  expect(await player.ingest([{ ...final, outputTokens: 51 }])).toEqual(replay);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(301);
});

test("Cursor replacing its old estimate restores a previously matched router event", async () => {
  const u = await signUp("router-cursor");
  const player = as(u.token).player(u.userId);
  const timestamp = Date.now();
  const router = event({ source: "9router", timestamp });
  const estimate = event({ source: "cursor_local", timestamp });
  await player.ingest([router, estimate]);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(150);
  await player.ingest([
    event({
      source: "cursor_local",
      messageId: "cursor-api:replaces-estimate:0",
      timestamp,
      inputTokens: 200,
    }),
  ]);
  expect(await player.ingest([router])).toEqual(replay);
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(400);
});

test("a full sync batch counts overlaps across SQL chunks", async () => {
  const u = await signUp("router-chunks");
  const player = as(u.token).player(u.userId);
  const start = Date.now() - 60_000;
  const native = Array.from({ length: 1_000 }, (_, i) => event({ timestamp: start + i }));
  const router = native.map((e) => event({ source: "omniroute", timestamp: e.timestamp }));
  expect(await player.ingest(native)).toEqual({ inserted: 1_000, duplicates: 0, skipped: 0 });
  expect(await player.ingest(router)).toEqual({
    inserted: 0,
    duplicates: 1_000,
    skipped: 0,
    routerOverlaps: 1_000,
  });
  expect(await player.ingest(router)).toEqual({ inserted: 0, duplicates: 1_000, skipped: 0 });
  expect((await u.town.profile(u.userId, "all")).totals.tokens).toBe(150_000);
});
