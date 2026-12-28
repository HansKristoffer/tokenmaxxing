/** From the pavement into a car and off in it: the car stays where it stood, and whoever got in goes with it. */
import { afterAll, beforeAll, expect, mock, test } from "bun:test";
import { BAYS, type Car, TOWN_CAR } from "@tokenmaxxing/core/cars.ts";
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
const { driveFrame } = await import("../src/drive/session.ts");
const { carSounds } = await import("../src/drive/sound.ts");
const { world } = await import("../src/game/world.ts");
const { Cars3D } = await import("../src/render3d/drive/cars3d.ts");
const { syncBaked } = await import("../src/render3d/perf/bake.ts");
const { sweep, watchAll } = await import("../src/render3d/perf/freeze.ts");

const ME = 1;
const bay = BAYS[3]!;
const parked = (seats: Car["seats"]): Car => ({
  id: 7,
  kind: "town",
  owner: 0,
  ...TOWN_CAR,
  ...bay,
  speed: 0,
  steer: 0,
  flags: 0,
  seats,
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
