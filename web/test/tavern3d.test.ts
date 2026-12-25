import { expect, test } from "bun:test";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
// Modules that reach the network client read the page origin on import.
Object.assign(globalThis.location, { origin: "http://localhost:1", href: "http://localhost:1/" });

const { withTicks } = await import("../src/render3d/kit/kit.ts");
const { buildTavernRoom } = await import("../src/render3d/rooms/tavern3d.ts");

test("Bent the barkeep polishes his mug", () => {
  const { value: inn, ticks } = withTicks(buildTavernRoom);
  const mugArm = inn.barkeep.avatar.arms[1];
  const at = (t: number) => {
    for (const tick of ticks) tick(t);
    return mugArm.rotation.z;
  };
  const first = at(1);
  expect(first).not.toBe(0);
  expect(at(1.5)).not.toBe(first);
});

test("the hearth's pool of light on the floor brightens at night", async () => {
  const { setTavernNight } = await import("../src/render3d/rooms/tavern3d.ts");
  const { value: inn, ticks } = withTicks(buildTavernRoom);
  const isPool = (o: object) =>
    (o as { geometry?: { parameters?: { width?: number } } }).geometry?.parameters?.width === 3.4;
  let pool: { material: { opacity: number } } | undefined;
  inn.room.group.traverse((o) => {
    if (isPool(o)) pool = o as unknown as typeof pool;
  });
  const opacity = (night: boolean) => {
    setTavernNight(night);
    for (const tick of ticks) tick(1);
    return pool!.material.opacity;
  };
  try {
    expect(opacity(true)).toBeGreaterThan(2 * opacity(false));
  } finally {
    setTavernNight(false);
  }
});
