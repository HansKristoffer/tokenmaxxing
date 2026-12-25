import { expect, test } from "bun:test";
import * as THREE from "three";
import { setLook } from "../src/render3d/engine/shade.ts";
import { Model } from "../src/render3d/kit/kit.ts";
import { bakeStatic, staticShadowEpoch, trackAdditions } from "../src/render3d/perf/bake.ts";
import { updateDetails } from "../src/render3d/perf/details.ts";
import { sceneStats } from "../src/render3d/perf/stats.ts";

trackAdditions();

test("a shared material that changes between samples keeps all its meshes live", () => {
  const model = new Model();
  const paint = new THREE.MeshBasicMaterial({ transparent: true });
  const left = model.box([1, 1, 1], paint);
  const right = model.box([1, 1, 1], paint, [2, 0, 0]);
  model.userData.sample = (time: number) => {
    paint.opacity = (Math.sin(time) + 1) / 2;
  };
  expect(bakeStatic(model)).toBeNull();
  expect(left.visible && right.visible).toBe(true);
  paint.dispose();
});

for (const full of [false, true]) {
  test(`${full ? "full look" : "classic"} batches drop subpixel trim without extra draws and restore it on zoom`, () => {
    const scene = new THREE.Scene();
    const model = new Model();
    model.box([2, 2, 2], "#887766", [0, 0, 0], 0);
    const rail = model.box([1, 0.05, 0.05], "#ccaa88", [0, 2, 0], 0);
    rail.scale.x = -1;
    rail.userData.detailSize = 0.05;
    const bar = model.box([0.025, 0.5, 0.025], "#eeccaa", [0, 2, 0], 0);
    bar.geometry = bar.geometry.toNonIndexed();
    bar.userData.detailSize = 0.025;
    scene.add(model);
    const layer = bakeStatic(model)!;
    setLook(full);
    layer.show();
    setLook(false);
    updateDetails(scene, 100);
    const batch = layer.group.getObjectByProperty("isMesh", true) as THREE.Mesh;
    expect(batch.geometry.index!.count).toBe(36 * 3);
    expect(batch.geometry.getAttribute("position").count).toBe(24 + 24 + 36);
    expect(batch.geometry.hasAttribute("surf")).toBe(full);
    expect(bar.geometry.index).toBeNull();
    const points = batch.geometry.getAttribute("position");
    const normals = batch.geometry.getAttribute("normal");
    for (let i = 0; i < batch.geometry.index!.count; i += 3) {
      const index = batch.geometry.index!;
      const [a, b, c] = [i, i + 1, i + 2].map((j) =>
        new THREE.Vector3().fromBufferAttribute(points, index.getX(j)),
      );
      const normal = new THREE.Vector3().fromBufferAttribute(normals, index.getX(i));
      expect(b!.sub(a!).cross(c!.sub(a!)).dot(normal)).toBeGreaterThan(0);
    }
    expect(sceneStats(scene).triangles).toBe(36);
    expect(sceneStats(scene).drawables).toBe(1);

    const shadowBefore = staticShadowEpoch();
    updateDetails(scene, 30);
    expect(sceneStats(scene).triangles).toBe(24);
    expect(sceneStats(scene).drawables).toBe(1);
    expect(staticShadowEpoch()).toBeGreaterThan(shadowBefore);
    updateDetails(scene, 40);
    expect(sceneStats(scene).triangles).toBe(24);
    updateDetails(scene, 10);
    expect(sceneStats(scene).triangles).toBe(12);
    updateDetails(scene, 20);
    expect(sceneStats(scene).triangles).toBe(12);
    updateDetails(scene, 60);
    expect(sceneStats(scene).triangles).toBe(36);
    expect(sceneStats(scene).drawables).toBe(1);

    layer.suspend();
    expect(sceneStats(scene).triangles).toBe(36);
    expect(sceneStats(scene).drawables).toBe(3);
    layer.show();
    updateDetails(scene, 1);
    expect(sceneStats(scene).triangles).toBe(12);
    layer.dispose();
    expect(sceneStats(scene).triangles).toBe(36);
  });
}
