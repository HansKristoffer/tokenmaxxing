import { expect, setSystemTime, test } from "bun:test";
import { clockMinutes } from "@tokenmaxxing/core/street.ts";
import type { Snapshot } from "@tokenmaxxing/core/world.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
Object.assign(globalThis.location, { search: "?sky=2026-10-21T22:30&clock=12:30" });
const { skyNow, townNow } = await import("../src/game/sky.ts");
const { loadSnapshot, serverNow } = await import("../src/game/world.ts");
const { hud } = await import("../src/store.ts");

test("?clock= sets the time of day, on the day ?sky= says", () => {
  expect(clockMinutes(townNow())).toBeCloseTo(12 * 60 + 30, 0);
  expect(new Date(townNow()).toDateString()).toBe(new Date(skyNow()).toDateString());
});

const snapshot = (now: number) =>
  ({
    room: "town",
    selfId: 1,
    players: [],
    companies: [],
    doors: [],
    drops: [],
    games: [],
    agents: { running: 0, done: [] },
    now,
  }) as unknown as Snapshot;

test("a snapshot sets a clock that is wrong, and leaves one that fits alone", () => {
  const T = Date.UTC(2026, 9, 22, 6);
  const MIN = 60_000;
  try {
    // Asked for at T, written 100 ms later, heard after another 2 s: nothing says my clock is off.
    setSystemTime(T + 2100);
    loadSnapshot(snapshot(T + 100), T);
    expect(hud.get().clockSkew).toBe(0);
    // Ten minutes fast, and ten minutes slow.
    loadSnapshot(snapshot(T - 10 * MIN + 100), T);
    expect(Math.abs(serverNow() - (T - 10 * MIN + 2100))).toBeLessThanOrEqual(2100);
    loadSnapshot(snapshot(T + 10 * MIN));
    expect(serverNow()).toBe(T + 10 * MIN);
  } finally {
    setSystemTime();
    hud.set({ clockSkew: 0 });
  }
});
