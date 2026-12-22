import { expect, test } from "bun:test";
import * as THREE from "three";
import { type Mood, moodOf, type SkyState } from "../src/render3d/engine/lightscript.ts";

const sky = (o: Partial<SkyState> = {}): SkyState => ({
  elevation: 50,
  dark: 0,
  cloud: 0.1,
  tint: new THREE.Color(),
  tintK: 0,
  flash: 0,
  ...o,
});
/** Copies the shared answer, so two can be compared. */
const at = (o: Partial<SkyState>): Mood => {
  const m = moodOf(sky(o));
  return {
    ...m,
    key: m.key.clone(),
    fill: m.fill.clone(),
    ground: m.ground.clone(),
    low: m.low.clone(),
    high: m.high.clone(),
  };
};
const warmth = (c: THREE.Color) => c.r / Math.max(c.b, 1e-3);

const HOURS = {
  noon: { elevation: 50, dark: 0 },
  golden: { elevation: 5, dark: 0 },
  dusk: { elevation: -2, dark: 0.35 },
  night: { elevation: -15, dark: 1 },
};

test("at every hour the key light is warmer than the sky that fills its shade", () => {
  for (const h of Object.values(HOURS)) {
    const m = at(h);
    expect(warmth(m.key)).toBeGreaterThan(warmth(m.fill));
  }
});

test("a low sun is warmer than noon's, its shade bluer against it, and the night far darker than either", () => {
  const [noon, golden, night] = [at(HOURS.noon), at(HOURS.golden), at(HOURS.night)];
  expect(warmth(golden.key)).toBeGreaterThan(warmth(noon.key) * 2);
  expect(golden.keyK / golden.fillK).toBeGreaterThan(noon.keyK / noon.fillK);
  expect(night.keyK + night.fillK).toBeLessThan((noon.keyK + noon.fillK) * 0.2);
  // Shade is a colour at night too: blue, not black.
  expect(night.fill.b).toBeGreaterThan(night.fill.r * 3);
});

test("the sky the water mirrors glows at the horizon when the sun is low, and is blue overhead at any hour", () => {
  for (const h of Object.values(HOURS)) expect(at(h).high.b).toBeGreaterThan(at(h).high.r);
  expect(warmth(at(HOURS.golden).low)).toBeGreaterThan(2);
  expect(warmth(at(HOURS.noon).low)).toBeLessThan(1);
});

test("under a lid of cloud the light comes from the sky, not the sun", () => {
  const [clear, grey] = [at(HOURS.noon), at({ ...HOURS.noon, cloud: 1 })];
  expect(grey.keyK).toBeLessThan(clear.keyK * 0.5);
  expect(grey.fillK).toBeGreaterThan(clear.fillK);
});

test("the light moves smoothly: no jump anywhere as the sun goes down", () => {
  let last = at({ elevation: 30, dark: 0 });
  for (let e = 30; e >= -18; e -= 0.25) {
    const m = at({ elevation: e, dark: THREE.MathUtils.smoothstep(-e, -2, 16) });
    expect(Math.abs(m.keyK - last.keyK)).toBeLessThan(0.45);
    expect(Math.abs(m.fillK - last.fillK)).toBeLessThan(0.08);
    last = m;
  }
});
