import { afterAll, beforeAll, expect, setSystemTime, test } from "bun:test";
import { BUDGETS, budgetFor } from "../src/render3d/perf/budgets.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

type Mod = typeof import("../src/render3d/perf/headless.ts");
let h: Mod;
// An evening: rooms light their lamps and candles after dark, their most expensive hour.
beforeAll(async () => {
  setSystemTime(new Date("2026-12-06T21:00:00Z"));
  h = await import("../src/render3d/perf/headless.ts");
  await h.loadSampleWorld();
});
afterAll(() => setSystemTime());

// Building and batching the town is several seconds headless, the first time.
for (const room of Object.keys(BUDGETS.high)) {
  test(`${room} stays inside its draw-call and triangle budget`, () => {
    const s = h.measureRoom(room);
    const b = budgetFor(room);
    expect(s.drawCalls).toBeLessThanOrEqual(b.drawCalls);
    expect(s.triangles).toBeLessThanOrEqual(b.triangles);
    expect(s.materials).toBeLessThanOrEqual(b.materials);
    expect(s.textureMB).toBeLessThanOrEqual(b.textureMB);
  }, 30_000);
}

test("the town stays inside its budget all year round: in leaf, turning, in blossom and bare", async () => {
  const { hud } = await import("../src/store.ts");
  const { pinnedDay } = await import("@tokenmaxxing/core/seasons.ts");
  const b = budgetFor("town");
  try {
    for (const pin of ["summer", "10-10", "autumn", "winter", "spring"]) {
      hud.set({ seasonDay: pinnedDay(pin) });
      const s = h.measureRoom("town");
      expect(s.drawCalls).toBeLessThanOrEqual(b.drawCalls);
      expect(s.triangles).toBeLessThanOrEqual(b.triangles);
      expect(s.materials).toBeLessThanOrEqual(b.materials);
    }
  } finally {
    hud.set({ seasonDay: null });
  }
}, 60_000);

test("a chamfered box shares vertices except at texture seams and keeps its outward normals", async () => {
  const { chamferBox } = await import("../src/render3d/kit/kit.ts");
  const g = chamferBox(1, 2, 3, 0.03);
  expect(g.index!.count / 3).toBe(44);
  const p = g.getAttribute("position");
  const n = g.getAttribute("normal");
  const uv = g.getAttribute("uv");
  expect(p.count).toBeLessThan(g.index!.count / 2);
  const corners = new Set<string>();
  const projected = new Set<string>();
  for (let i = 0; i < n.count; i++) {
    expect(Math.hypot(n.getX(i), n.getY(i), n.getZ(i))).toBeCloseTo(1, 5);
    expect(p.getX(i) * n.getX(i) + p.getY(i) * n.getY(i) + p.getZ(i) * n.getZ(i)).toBeGreaterThan(0);
    const corner = `${p.getX(i)},${p.getY(i)},${p.getZ(i)}`;
    corners.add(corner);
    projected.add(`${corner},${uv.getX(i)},${uv.getY(i)}`);
  }
  expect(corners.size).toBe(24);
  expect(projected.size).toBe(p.count);
  expect(projected.size).toBeGreaterThan(corners.size);
});

test("tiers get lighter going down: Medium has no shadows or AO, Ultra has the most", async () => {
  const { resolveSettings } = await import("../src/settings/graphics.ts");
  const { pipelineOptions } = await import("../src/render3d/perf/tiers.ts");
  const m = pipelineOptions(resolveSettings("medium"));
  const hi = pipelineOptions(resolveSettings("high"));
  const u = pipelineOptions(resolveSettings("ultra"));
  expect(m.shadowSize).toBe(0);
  expect(m.crease).toBe(0);
  expect(hi.aoSamples!).toBeLessThan(u.aoSamples!);
  expect(hi.shadowSize!).toBeLessThan(u.shadowSize!);
  expect(hi.msaa!).toBeGreaterThan(0);
  expect(hi.msaa!).toBeLessThan(u.msaa!);
  expect(u.dprCap! * u.renderScale!).toBeLessThanOrEqual(2.0001);
});

test("medium never budgets more than high", () => {
  for (const room of Object.keys(BUDGETS.high)) {
    const m = BUDGETS.medium[room]!;
    const hi = BUDGETS.high[room]!;
    expect(m.triangles).toBeLessThanOrEqual(hi.triangles);
    expect(m.drawCalls).toBeLessThanOrEqual(hi.drawCalls);
  }
});

test("live room measurements stay independent of earlier frozen measurements", () => {
  const live = h.measureRoom("shop-pets", { actors: "live" });
  const frozen = h.measureRoom("shop-pets");
  const again = h.measureRoom("shop-pets", { actors: "live" });
  expect(frozen.drawCalls).toBeLessThan(live.drawCalls);
  expect(again.drawCalls).toBe(live.drawCalls);
  expect(again.triangles).toBe(live.triangles);
});
