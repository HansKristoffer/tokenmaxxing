import { describe, expect, test } from "bun:test";
import { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import { GameMap } from "@tokenmaxxing/core/maps.ts";
import * as THREE from "three";
import {
  ChaseCamera,
  type ChaseTarget,
  heightOn,
  isOuter,
  obstructedBy,
  outOf,
  roomObstructed,
} from "../src/render3d/engine/chase.ts";

const target: ChaseTarget = { x: 10, z: 10, a: 0, speed: 0, eye: 1.35, distance: 4.4, rise: 1.3, lead: 1 };
const open = () => false;

describe("the chase camera", () => {
  test("starts behind where the target points, and looks that way", () => {
    const c = new ChaseCamera();
    c.update(16, { ...target, a: Math.PI / 2 }, open, false);
    expect(c.yaw).toBeCloseTo(Math.PI / 2);
    expect(c.camera.position.z).toBeLessThan(target.z - 3);
  });

  test("swings in behind a walk, but not while being dragged, nor with reduced motion standing still", () => {
    const c = new ChaseCamera();
    c.update(16, target, open, false);
    for (let i = 0; i < 100; i++) c.update(16, { ...target, a: 0.4, speed: 4 }, open, false);
    expect(c.yaw).toBeGreaterThan(0.35);
    c.orbitBy(200, 0);
    const dragged = c.yaw;
    c.update(16, { ...target, speed: 4 }, open, false);
    expect(c.yaw).toBe(dragged);
  });

  test("pulls in before a wall, and never goes under the ground", () => {
    // A wall across x = 8, two tiles behind the target.
    const wall = { x0: 7.8, z0: 0, x1: 8, z1: 20, y0: 0, y1: 9, stuff: "stone" as const };
    const solids = new Solids([wall], { x0: 0, z0: 0, x1: 20, z1: 20 });
    const c = new ChaseCamera();
    c.update(16, target, obstructedBy(solids, [0, 0]), false);
    expect(c.camera.position.x).toBeGreaterThan(8);
    c.orbitBy(0, -10_000);
    c.update(16, target, open, false);
    expect(c.camera.position.y).toBeGreaterThan(0.3);
  });

  test("water stops no camera", () => {
    const sea = { x0: 0, z0: 0, x1: 20, z1: 20, y0: 0, y1: 9, stuff: "water" as const };
    const solids = new Solids([sea], { x0: 0, z0: 0, x1: 20, z1: 20 });
    expect(obstructedBy(solids, [0, 0])(5, 1, 5, 0.25)).toBe(false);
  });
});

test("with a house at one's back it starts to one side, where it can see from", () => {
  const house = { x0: -10, z0: -6, x1: 10, z1: -0.6, y0: 0, y1: 4, stuff: "plaster" as const };
  const solids = new Solids([house], { x0: -20, z0: -20, x1: 20, z1: 20 });
  const c = new ChaseCamera();
  const at = { x: 0, z: 0, a: Math.PI / 2, speed: 0, eye: 1.2, distance: 3, rise: 0.75, lead: 1, close: 2.4 };
  c.update(16, at, obstructedBy(solids, [0, 0]), false);
  expect(Math.hypot(c.camera.position.x, c.camera.position.z)).toBeGreaterThan(2.4);
  expect(c.camera.position.z).toBeGreaterThan(-0.6);
});

describe("a room's walls, to the camera", () => {
  const room = new GameMap("inn", "Test", ["WWWWW", "W_d_W", "W_k_W", "W___W", "WWxWW"], 0, 0);
  const obstructed = roomObstructed(room, (x, z) => [Math.floor(x), Math.floor(z)]);

  test("walls and doors to the top, furniture by kind, the floor not at all", () => {
    expect(heightOn(room, 0, 2)).toBeGreaterThan(2);
    expect(heightOn(room, 2, 4)).toBe(heightOn(room, 0, 2));
    expect(heightOn(room, 2, 1)).toBeLessThan(heightOn(room, 2, 2));
    expect(heightOn(room, 1, 1)).toBe(0);
  });

  test("an outer wall at one's back is stepped out through, and lowered; what stands in the room is not", () => {
    expect(isOuter(room, 0, 2)).toBe(true);
    expect(isOuter(room, 2, 4)).toBe(true);
    expect(isOuter(room, 2, 2)).toBe(false);
    expect(obstructed(-1, 1, 2, 0.25)).toBe(false);
    expect(obstructed(2.5, 0.5, 2.5, 0.25)).toBe(true);
    expect(obstructed(2.5, 0.5, 1.5, 0.25)).toBe(true);
    expect(obstructed(2.5, 1.5, 1.5, 0.25)).toBe(false);
    const bounds = { minX: 1, maxX: 4, minZ: 1, maxZ: 4, height: 2.6 };
    const cut = new THREE.Vector3();
    expect(outOf({ x: 2.5, z: 5 }, bounds, cut).toArray()).toEqual([0, 0, 1]);
    expect(outOf({ x: 2.5, z: 2.5 }, bounds, cut).toArray()).toEqual([0, 0, 0]);
    expect(outOf({ x: 0.5, z: 2.5 }, bounds, cut).toArray()).toEqual([-1, 0, 0]);
  });
});
