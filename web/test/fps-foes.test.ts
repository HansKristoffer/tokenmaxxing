import { describe, expect, test } from "bun:test";
import type { SeenFoe, SeenOrb } from "@tokenmaxxing/core/fps/breakout.ts";
import { ORB_MS } from "@tokenmaxxing/core/fps/breakout.ts";
import { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import type { Tick } from "@tokenmaxxing/core/fps/wire.ts";
import { Foes, type Orb } from "../src/fps/foes.ts";

const open = new Solids([], { x0: 0, z0: 0, x1: 100, z1: 100 });
const wall = new Solids([{ x0: 0, x1: 100, z0: 20, z1: 21, y0: 0, y1: 5, stuff: "stone" }], open.ground);

const boss = (over: Partial<SeenFoe> = {}): SeenFoe => ({
  id: 1,
  kind: "boss",
  x: 10,
  z: 10,
  yaw: 0,
  act: "walk",
  since: 0,
  hp: 1,
  ...over,
});
const tick = (t: number, foes: SeenFoe[], over: Partial<Tick> = {}): Tick => ({
  t,
  seen: [],
  shots: [],
  foes,
  orbs: [],
  popped: [],
  ...over,
});
const none: ReadonlySet<number> = new Set();
const orb = (over: Partial<SeenOrb> = {}): SeenOrb => ({
  id: 5,
  kind: "boss",
  t: 1000,
  x: 10,
  y: 1,
  z: 10,
  vx: 0,
  vy: 0,
  vz: 10,
  ...over,
});

describe("a breakout's foes", () => {
  test("ease their pace by the clock, whatever the screen's rate", () => {
    const after = (fps: number) => {
      const foes = new Foes();
      foes.hear(tick(1000, [boss()]), open);
      foes.update(1000, 1000, 0, 0, none, () => {});
      foes.hear(tick(2000, [boss({ x: 11.5 })]), open);
      for (let i = 1; i <= fps / 10; i++)
        foes.update(1000 + (i * 1000) / fps, 1100, 0, (i * 1000) / fps, none, () => {});
      return foes.foes.get(1)!.speed;
    };
    expect(after(60)).toBeGreaterThan(0.5);
    expect(after(240)).toBeCloseTo(after(30));
  });

  test("stand between where they were at two ticks, and are gone once a tick is without them", () => {
    const foes = new Foes();
    foes.hear(tick(1000, [boss()]), open);
    foes.hear(tick(1100, [boss({ x: 11 })]), open);
    foes.update(1050, 1100, 0, 0, none, () => {});
    expect(foes.foes.get(1)?.x).toBeCloseTo(10.5);
    foes.hear(tick(1200, []), open);
    foes.update(1210, 1210, 0, 16, none, () => {});
    expect(foes.foes.size).toBe(0);
  });

  test("one that blinks is not dragged across the town, and it is known when it did", () => {
    const foes = new Foes();
    foes.hear(tick(1000, [boss()]), open);
    foes.hear(tick(1033, [boss({ x: 20 })]), open);
    foes.update(1016, 1033, 0, 500, none, () => {});
    expect(foes.foes.get(1)?.x).toBe(10);
    foes.update(1040, 1057, 0, 524, none, () => {});
    expect(foes.foes.get(1)).toMatchObject({ x: 20, blinkedAt: 524 });
  });

  test("a blow is shown as it will be when your next step is heard, not as it was", () => {
    const foes = new Foes();
    foes.hear(tick(1000, [boss({ act: "slam", since: 300 })]), open);
    foes.update(900, 1010, 80, 0, none, () => {});
    // 10 ms since the tick, and 80 there and back.
    expect(foes.foes.get(1)).toMatchObject({ act: "slam", since: 390 });
  });

  test("less health than before is a hit", () => {
    const foes = new Foes();
    foes.hear(tick(1000, [boss()]), open);
    foes.update(1000, 1000, 0, 100, none, () => {});
    foes.hear(tick(1033, [boss({ hp: 0.9 })]), open);
    foes.update(1033, 1033, 0, 133, none, () => {});
    expect(foes.foes.get(1)).toMatchObject({ hp: 0.9, hitAt: 133 });
  });
});

describe("orbs", () => {
  test("fly straight and ahead of the line, and end on the wall by themselves", () => {
    const foes = new Foes();
    const ends: Orb[] = [];
    foes.hear(tick(1000, [boss()], { orbs: [orb()] }), wall);
    foes.update(900, 1100, 100, 0, none, (o) => ends.push(o));
    expect(foes.orbs[0]?.z).toBeCloseTo(12);
    // The wall is ten tiles on: a second's flight.
    foes.update(1900, 1990, 100, 0, none, (o) => ends.push(o));
    expect(foes.orbs).toHaveLength(0);
    expect(ends[0]?.z).toBeCloseTo(20);
    foes.update(2000, 2100, 100, 0, none, (o) => ends.push(o));
    expect(ends).toHaveLength(1);
  });

  test("one that burst on somebody is gone at once, and one that meets nothing is spent in time", () => {
    const foes = new Foes();
    const ends: number[] = [];
    foes.hear(tick(1000, [boss()], { orbs: [orb(), orb({ id: 6 })] }), open);
    foes.update(1000, 1200, 0, 0, new Set([5]), (o) => ends.push(o.id));
    expect(ends).toEqual([5]);
    expect(foes.orbs.map((o) => o.id)).toEqual([6]);
    foes.update(1000, 1000 + ORB_MS, 0, 0, none, (o) => ends.push(o.id));
    expect(ends).toEqual([5, 6]);
  });
});
