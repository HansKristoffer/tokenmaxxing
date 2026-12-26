/** Nothing in the game flickers for want of saying which of two surfaces is in front (`engine/front.ts`). */
import { afterAll, beforeAll, expect, setDefaultTimeout, setSystemTime, test } from "bun:test";
import { CAR_MODELS } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
setDefaultTimeout(60_000);

const { setGeometryDetail } = await import("../src/render3d/kit/kit.ts");
const { seeThrough } = await import("../src/render3d/engine/seethrough.ts");
const { rankOf, ranksFor, SAME_RANK } = await import("../src/render3d/engine/front.ts");
const { batchSampleRoom, buildSampleRoom, loadSampleWorld, SAMPLE_ROOMS } =
  await import("../src/render3d/perf/headless.ts");
const { car3d } = await import("../src/render3d/drive/car3d.ts");
const { fights } = await import("./fights.ts");

/** The smallest overlap told of, in square centimetres: a hand's breadth is seen across a street, a crumb is not. */
const LEAST = 100;
/** The hens stand one in the other while they are shut in, and are not shown then. */
const SHUT_IN = "batched < lille-by";

beforeAll(async () => {
  setSystemTime(new Date("2026-10-14T11:30:00Z"));
  await loadSampleWorld();
});
afterAll(() => {
  setSystemTime();
  setGeometryDetail(1);
});

const told = (root: THREE.Object3D, toTile?: (x: number, z: number) => [number, number]): string[] =>
  fights(root, LEAST)
    .filter((f) => !(f.a.startsWith(SHUT_IN) && f.b.startsWith(SHUT_IN)))
    .map(
      ({ cm2, at: [x, y, z], a, b }) =>
        `${cm2} cm² at ${toTile?.(x, z) ?? [x, z]}, ${y.toFixed(2)} up: ${a} = ${b}`,
    );

for (const detail of [1, 0] as const)
  for (const id of Object.keys(SAMPLE_ROOMS))
    test(`${id}: no two surfaces share a plane undecided, on ${detail ? "High" : "Medium"}`, () => {
      setGeometryDetail(detail);
      const view = buildSampleRoom(id);
      seeThrough(view.group);
      expect(told(batchSampleRoom(view), (x, z) => view.toTile(x, z))).toEqual([]);
      view.dispose();
    });

test("nor on any car, near or far", () => {
  setGeometryDetail(1);
  for (const model of CAR_MODELS)
    for (const lean of [false, true]) {
      const car = car3d(model, "#d8392f", { lean });
      expect({ [model.id]: told(car.root) }).toEqual({ [model.id]: [] });
      car.dispose();
    }
});

test("the smaller of two pieces is in front, and what is flat before what is not", () => {
  expect(rankOf(0.1, 0.1, 0.1, 5)).toBeGreaterThan(rankOf(3, 3, 0.2, 5));
  expect(rankOf(1, 1, 0, 5)).toBeGreaterThan(rankOf(1, 1, 0.05, 5));
  expect(rankOf(40, 40, 1, 5)).toBeLessThan(1);
});

test("pieces of one size that share a plane are told apart, however many; those that do not keep their ranks", () => {
  const cube = (x: number, y = 0) =>
    new THREE.Box3(new THREE.Vector3(x, y, 0), new THREE.Vector3(x + 1, y + 1, 1));
  // The same seed: nothing else would tell them apart.
  const row = [0, 0.2, 0.4, 0.6].map((x) => cube(x));
  const ranks = ranksFor([...row, cube(50)], [3, 3, 3, 3, 3]);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < i; j++) expect(Math.abs(ranks[i]! - ranks[j]!)).toBeGreaterThan(SAME_RANK);
  expect(ranks[4]).toBe(rankOf(1, 1, 1, 3));
});
