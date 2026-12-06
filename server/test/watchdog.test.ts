import { expect, test } from "bun:test";
import { coalescedProbe } from "../src/health.ts";
import { diagnose, failureWindow, watchdogConfig } from "../src/watchdog.ts";

test("config: production defaults, env overrides, and bad values are refused", () => {
  expect(watchdogConfig({})).toEqual({
    intervalMs: 30_000,
    timeoutMs: 20_000,
    failures: 5,
    windowMs: 120_000,
  });
  expect(
    watchdogConfig({ HEALTH_FAILURES: "8", HEALTH_INTERVAL_MS: "1000", HEALTH_WINDOW_MS: "0" }),
  ).toMatchObject({
    failures: 8,
    intervalMs: 1000,
    windowMs: 0,
  });
  expect(() => watchdogConfig({ HEALTH_FAILURES: "0" })).toThrow("HEALTH_FAILURES");
  expect(() => watchdogConfig({ HEALTH_TIMEOUT_MS: "soon" })).toThrow("HEALTH_TIMEOUT_MS");
});

test("exits only after enough failures in a row that span the window", () => {
  const w = failureWindow({ failures: 3, windowMs: 60_000 });
  expect([w.record(false, 0), w.record(false, 30_000)]).toEqual([false, false]);
  expect(w.record(false, 45_000)).toBe(false); // 3 failures, but only 45 s
  expect(w.record(false, 60_000)).toBe(true);
});

test("one success starts the count over", () => {
  const w = failureWindow({ failures: 3, windowMs: 0 });
  w.record(false, 0);
  w.record(false, 1);
  expect(w.streak).toBe(2);
  expect(w.record(true, 2)).toBe(false);
  expect(w.streak).toBe(0);
  expect([w.record(false, 3), w.record(false, 4), w.record(false, 5)]).toEqual([false, false, true]);
});

test("diagnose says a lagging event loop apart from an unreachable actor", () => {
  expect(diagnose("no answer in 20000 ms", 4_200)).toContain("event loop lagging 4200 ms");
  expect(diagnose("no answer in 20000 ms", 12)).toContain("event loop fine");
});

test("a probe says how it went and how long it took", async () => {
  expect(await coalescedProbe(async () => {}, 50)()).toBeNull();
  expect(await coalescedProbe(() => Promise.reject(new Error("db closed")), 50)()).toMatch(
    /^error after \d+ ms: db closed$/,
  );
  expect(await coalescedProbe(() => new Promise(() => {}), 5)()).toMatch(/^no answer in \d+ ms$/);
});
