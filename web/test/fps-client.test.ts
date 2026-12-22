import { describe, expect, test } from "bun:test";
import { GUN_IDS } from "@tokenmaxxing/core/fps/guns.ts";
import { edgeAt } from "../src/fps/keys.ts";
import { heightOf } from "../src/fps/look.ts";
import { LEAST_SCALE, Pace } from "../src/fps/pace.ts";
import { BANK, type SoundName } from "../src/fps/sound-bank.ts";
import { FOV, parseSettings } from "../src/fps/store.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const { facingOf } = await import("../src/game/fighters.ts");

describe("a mouse the browser won't hand over", () => {
  const at = (x: number, y = 300) => edgeAt(x, y, 1000, 600);

  test("goes on turning you at the edges, never past full, and not in between", () => {
    expect(at(500)).toBe(0);
    expect(at(0)).toBe(-1);
    expect(at(1000)).toBe(1);
    expect(at(30)).toBeCloseTo(-at(970));
    for (let x = 0; x <= 1000; x += 5) expect(Math.abs(at(x))).toBeLessThanOrEqual(1);
  });

  test("turns nobody from outside the window, where a held button still has it heard of", () => {
    for (const x of [-1, -4000, 1001, 4000]) expect(at(x), String(x)).toBe(0);
    for (const y of [-1, 601]) expect(at(990, y), String(y)).toBe(0);
  });
});

describe("the shooter's sounds", () => {
  const RATE = 24_000;
  const made = Object.fromEntries(
    (Object.keys(BANK) as SoundName[]).map((name) => [name, BANK[name](RATE)]),
  ) as Record<SoundName, Float32Array>;
  const loudest = (s: Float32Array) => s.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  /** How much there is of it, squared and summed: what an ear calls loud, not what a meter does. */
  const energy = (s: Float32Array) => s.reduce((sum, v) => sum + v * v, 0) / RATE;

  test("every gun has one, and none is silent, clipped or cut off with a click", () => {
    for (const id of GUN_IDS) expect(made[id], id).toBeDefined();
    for (const [name, s] of Object.entries(made)) {
      expect(s.every(Number.isFinite), name).toBe(true);
      expect(loudest(s), name).toBeGreaterThan(0.2);
      expect(loudest(s), name).toBeLessThanOrEqual(1);
      expect(Math.abs(s.at(-1)!), name).toBeLessThan(0.02);
    }
  });

  test("a bigger gun sounds bigger", () => {
    expect(energy(made.smg)).toBeLessThan(energy(made.m4));
    expect(energy(made.m4)).toBeLessThan(energy(made.shotgun));
    expect(energy(made.pistol)).toBeLessThan(energy(made.revolver));
    expect(energy(made.shotgun)).toBeLessThan(energy(made.sniper));
  });
});

describe("the pace", () => {
  /** Frames of `ms` for `secs`, from `at`. Returns when it is then. */
  const run = (p: Pace, ms: number, secs: number, at: number): number => {
    let now = at;
    while (now < at + secs * 1000) {
      now += ms;
      p.push(ms, now);
    }
    return now;
  };

  test("draws less within a couple of seconds of a slow picture, and no less than there is a point to", () => {
    const p = new Pace();
    let now = run(p, 12, 5, 0);
    expect(p.scale).toBe(1);
    now = run(p, 28, 3, now);
    expect(p.scale).toBeLessThan(0.85);
    run(p, 60, 30, now);
    expect(p.scale).toBe(LEAST_SCALE);
  });

  test("gives a little back once it has been calm for a while, not all of what was too much", () => {
    const p = new Pace();
    let now = run(p, 24, 2, 0);
    const low = p.scale;
    now = run(p, 14, 40, now);
    expect(p.scale).toBeGreaterThan(low);
    expect(p.scale).toBeLessThan(1);
  });

  test("a hidden tab or one long stall is nothing to it", () => {
    const p = new Pace();
    for (let i = 1; i < 50; i++) p.push(900, i * 900);
    expect(p.scale).toBe(1);
  });
});

describe("how somebody likes to play", () => {
  test("anything odd that was saved falls back on the usual", () => {
    const usual = parseSettings(null);
    expect(usual.fov).toBe(FOV.usual);
    expect(parseSettings("not json")).toEqual(usual);
    expect(
      parseSettings('{"fov":999,"sensitivity":"x","guns":["m4","bazooka",3],"crosshair":"red"}'),
    ).toEqual({
      ...usual,
      fov: FOV.max,
      guns: ["m4"],
    });
    expect(parseSettings("null")).toEqual(usual);
  });

  test("a narrower picture is a nearer one", () => {
    expect(heightOf(90, 1)).toBeCloseTo(58.7, 1);
    expect(heightOf(90, 0.2)).toBeLessThan(13);
  });
});

test("from above, a fighter faces the nearest of four ways", () => {
  expect(facingOf(0)).toBe("down");
  expect(facingOf(Math.PI / 2)).toBe("right");
  expect(facingOf(Math.PI)).toBe("up");
  expect(facingOf(-1.4)).toBe("left");
});
