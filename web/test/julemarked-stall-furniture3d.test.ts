import { expect, test } from "bun:test";
import { JULEPYNT_PIECES } from "@tokenmaxxing/core/home.ts";
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

test("each builds boxes only, fits its footprint, and wall pieces stay on the wall side", async () => {
  const { JST_ASSETS } = await import("../src/render3d/furniture/jst3d.ts");
  expect(JST_ASSETS.map((a) => a.id)).toEqual(JULEPYNT_PIECES.map((p) => p.art));
  for (const a of JST_ASSETS) {
    const m = a.build();
    let meshes = 0;
    m.traverse((o) => {
      if (!(o as THREE.Mesh).isMesh) return;
      meshes++;
      const g = (o as THREE.Mesh).geometry;
      expect(g instanceof THREE.SphereGeometry || g instanceof THREE.CylinderGeometry, a.id).toBe(false);
    });
    expect(meshes, a.id).toBeGreaterThan(8);
    const box = new THREE.Box3().setFromObject(m);
    expect(box.max.x - box.min.x, a.id).toBeLessThanOrEqual(1.25 * a.w);
    expect(box.max.x, a.id).toBeLessThanOrEqual(0.7);
    expect(box.min.x, a.id).toBeGreaterThanOrEqual(-0.7);
    if (a.wall) expect(box.min.z, a.id).toBeGreaterThanOrEqual(-0.011);
    else expect(box.min.y, a.id).toBeGreaterThanOrEqual(-0.001);
  }
});
