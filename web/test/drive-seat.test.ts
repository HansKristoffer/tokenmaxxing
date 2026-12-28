/** From the pavement into a car or onto a bycykel: it stays where it stood, and whoever got in goes with it. */
import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { BAYS, type Car, carModel, TOWN_BIKE, TOWN_CAR } from "@tokenmaxxing/core/cars.ts";
import { carFree, NARROWEST } from "@tokenmaxxing/core/drive.ts";
import type { Race } from "@tokenmaxxing/core/races.ts";
import type { PlayerView } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
// On the line, and what is reported down it is taken as said.
const real = await import("../src/net.ts");
mock.module("../src/net.ts", () => ({
  ...real,
  conn: { isConnected: true, carReport: async () => null },
}));
const { fleet, takeCarNews } = await import("../src/drive/fleet.ts");
const { live } = await import("../src/drive/live.ts");
const { driveFrame, unstick } = await import("../src/drive/session.ts");
const { townGround } = await import("../src/drive/ground.ts");
const { carSounds } = await import("../src/drive/sound.ts");
const { drive } = await import("../src/drive/store.ts");
const { world } = await import("../src/game/world.ts");
const { hud } = await import("../src/store.ts");
const { Cars3D } = await import("../src/render3d/drive/cars3d.ts");
const { syncBaked } = await import("../src/render3d/perf/bake.ts");
const { sweep, watchAll } = await import("../src/render3d/perf/freeze.ts");

const ME = 1;
const { what, ...bay } = BAYS.find((b) => b.what === TOWN_CAR)!;
const parked = (seats: Car["seats"], more: Partial<Car> = {}): Car => ({
  id: 7,
  kind: "town",
  owner: 0,
  ...what,
  ...bay,
  speed: 0,
  steer: 0,
  flags: 0,
  seats,
  ...more,
});

const room = world.room;
beforeAll(() => {
  carSounds.run = () => {};
  Object.assign(world, { room: "town", selfId: ME });
  const info = { id: ME, name: "Ada", look: { style: 1, skin: 0, hair: 2, outfit: 5 }, level: 4 };
  world.avatars.set(ME, {
    info: info as unknown as PlayerView,
    x: Math.floor(bay.x) - 1,
    y: Math.floor(bay.y),
    facing: "right",
    state: "idle",
    from: null,
    queue: [],
  } as never);
});
afterAll(() => {
  fleet.clear();
  live.cars.clear();
  world.avatars.clear();
  world.room = room;
});

test("getting in leaves the car where it stood", () => {
  takeCarNews(parked([null, null, null, null, null]), 0);
  for (let now = 0; now < 200; now += 16) driveFrame(now);
  expect(live.cars.get(7)).toMatchObject({ x: bay.x, y: bay.y, mine: false });
  takeCarNews(parked([ME, null, null, null, null]), 200);
  for (let now = 200; now < 600; now += 16) driveFrame(now);
  const car = live.cars.get(7)!;
  expect(car.mine).toBe(true);
  expect(car.x).toBeCloseTo(bay.x, 3);
  expect(car.y).toBeCloseTo(bay.y, 3);
  expect(car.a).toBeCloseTo(bay.a, 3);
});

test("whoever sits in it is drawn in it, however far it goes", () => {
  const element = () => ({ style: {}, append() {}, remove() {} });
  const overlay = { layer: element(), make: element, place() {}, project: () => [0, 0] };
  const made = document.createElement;
  document.createElement = ((tag: string) =>
    Object.assign(made(tag), { style: {}, append() {}, remove() {} })) as never;
  const scene = new THREE.Scene();
  const cars = new Cars3D(overlay as never);
  scene.add(cars.group);
  const eye = new THREE.PerspectiveCamera();
  const car = live.cars.get(7)!;
  let now = 1000;
  /** A second of frames, in which somebody at rest is merged into one piece. */
  const second = () => {
    for (let i = 0; i < 60; i++, now += 16) {
      cars.update(now, 16, { toWorld: (x: number, y: number) => [x, y] } as never, eye as never, false);
      syncBaked(scene);
      watchAll();
      scene.updateMatrixWorld();
    }
    sweep();
  };
  /** Where everything drawn of the driver is. */
  const drawn = () => {
    const box = new THREE.Box3();
    cars.group.traverseVisible((o) => {
      const mesh = o as THREE.Mesh;
      let isRider = false;
      for (let p: THREE.Object3D | null = o; p; p = p.parent) isRider ||= p.userData.noBlob === true;
      if (!mesh.isMesh || !isRider) return;
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.matrixWorld));
    });
    return box;
  };
  second();
  const before = drawn();
  expect(before.isEmpty()).toBe(false);
  car.y += 9;
  second();
  const after = drawn();
  for (const [a, b] of [
    [before.min, after.min],
    [before.max, after.max],
  ] as const) {
    expect(b.x - a.x).toBeCloseTo(0, 1);
    expect(b.z - a.z).toBeCloseTo(9, 1);
  }
  cars.dispose();
  document.createElement = made;
});

test("getting on a bycykel leaves it in its rack, upright, and says what it is", () => {
  const { what, ...rack } = BAYS.find((b) => b.what === TOWN_BIKE)!;
  const bike = (seats: Car["seats"]) => parked(seats, { id: 8, ...what, ...rack });
  takeCarNews(parked([null, null, null, null, null]), 5000);
  takeCarNews(bike([null, null]), 5000);
  for (let now = 5000; now < 5200; now += 16) driveFrame(now);
  expect(live.cars.get(8)).toMatchObject({ ridden: false, lean: 0, dive: 0 });
  takeCarNews(bike([ME, null]), 5200);
  for (let now = 5200; now < 5600; now += 16) driveFrame(now);
  const on = live.cars.get(8)!;
  expect(on).toMatchObject({ mine: true, ridden: true });
  expect(on.x).toBeCloseTo(rack.x, 3);
  expect(on.y).toBeCloseTo(rack.y, 3);
  expect(on.a).toBeCloseTo(rack.a, 3);
  expect(on.lean).toBeCloseTo(0);
  expect(drive.get()).toMatchObject({ mode: "driver", build: "bicycle", gear: null, kmh: 0 });
  takeCarNews(bike([null, null]), 5600);
  driveFrame(5600);
});

test("stuck in a race, a motorcycle is put where a car could stand; else where it fits", () => {
  const r1 = carModel("r1")!;
  const wide = { ...r1, width: NARROWEST };
  const ground = { ...townGround(), others: [] };
  // The old town's square, which no car gets to.
  const rack = BAYS.find((b) => b.what === TOWN_BIKE)!;
  const put = () => {
    takeCarNews(
      parked([ME, null], { id: 9, model: "r1", kind: "own", owner: ME, x: rack.x, y: rack.y }),
      5700,
    );
    driveFrame(5700);
    unstick();
    driveFrame(5701);
    const { x, y, a } = live.cars.get(9)!;
    return { x, y, a, far: Math.hypot(x - rack.x, y - rack.y) };
  };
  expect(put().far).toBeLessThan(1);
  const race = { id: 1, course: "drag", route: null, tune: "open", phase: "racing", goAt: 1, bets: [] };
  const racer = { id: ME, name: "Ada", car: "r1", slot: 0, passed: 0, ms: null, isOut: false };
  hud.set({ races: [{ ...race, racers: [racer], result: null } as unknown as Race] });
  const { x, y, a, far } = put();
  hud.set({ races: [] });
  // Too far from any road a car gets to, it stays: better stuck than let through.
  if (far > 0) expect(carFree(ground, x, y, a, wide)).toBe(true);
  expect(far === 0 || far > 1).toBe(true);
  fleet.delete(9);
  driveFrame(5800);
});
