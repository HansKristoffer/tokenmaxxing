import { expect, test } from "bun:test";
import type * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const { TownLife } = await import("../src/render3d/town/life3d.ts");

test("the town's small life frees its instance buffers when the town goes", () => {
  const life = new TownLife({ meadows: [[1, 1]], pond: [[2, 2]], chimneys: [[3, 2, 3]], size: [9, 9] });
  const meshes = life.group.children as THREE.InstancedMesh[];
  // Butterflies, gulls, fireflies and smoke.
  expect(meshes).toHaveLength(4);
  let freed = 0;
  for (const m of meshes) m.addEventListener("dispose", () => freed++);
  life.dispose();
  expect(freed).toBe(4);
});
