import { expect, test } from "bun:test";
import { ALL_CASE_ITEMS } from "@tokenmaxxing/core/cases.ts";
import { FURNITURE } from "@tokenmaxxing/core/office.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const { JUL_ASSETS } = await import("../src/render3d/furniture/jul3d.ts");
const { Placer } = await import("../src/render3d/furniture/placer.ts");
const { ticks, withTicks } = await import("../src/render3d/kit/kit.ts");

const geometries = (root: THREE.Object3D) => {
  const out = new Set<THREE.BufferGeometry>();
  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) out.add((o as THREE.Mesh).geometry);
  });
  return out;
};

test("cancelling a placement leaves no animation and no geometry of its own behind", () => {
  const before = ticks.length;
  const scene = new THREE.Scene();
  const placer = new Placer();
  const ids = [
    ...FURNITURE.map((p) => `furn.${p.ch}`),
    ...ALL_CASE_ITEMS.filter((i) => i.slot === "furniture").map((i) => i.id),
  ];
  let own = 0;
  let freed = 0;
  for (const id of ids) {
    expect(placer.begin(id, scene), id).toBe(true);
    for (const g of geometries(scene)) {
      if (g.userData.shared) continue;
      own++;
      g.addEventListener("dispose", () => freed++);
    }
    placer.cancel();
  }
  expect(own).toBeGreaterThan(0);
  expect(freed).toBe(own);
  expect(ticks.length).toBe(before);
  expect(scene.children).toHaveLength(0);
});

test("the Christmas tree's shared geometry is the same on every build", () => {
  const tree = JUL_ASSETS.find((a) => a.id === "jul-tree")!;
  const build = () => geometries(withTicks(() => tree.build()).value);
  const first = build();
  const again = [...build()].filter((g) => g.userData.shared && !first.has(g));
  expect(again).toHaveLength(0);
});
