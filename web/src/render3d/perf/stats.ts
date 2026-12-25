import type * as THREE from "three";

/** Hardware-independent facts about a scene: what the GPU is asked to draw. */
interface SceneStats {
  /** Meshes that would each cost a draw call (visible, counted once per material). */
  drawables: number;
  triangles: number;
  materials: number;
  lights: number;
}

export function sceneStats(scene: THREE.Object3D): SceneStats {
  const mats = new Set<THREE.Material>();
  const s: SceneStats = { drawables: 0, triangles: 0, materials: 0, lights: 0 };
  scene.traverseVisible((o) => {
    if ((o as THREE.Light).isLight) s.lights++;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    const g = m.geometry;
    const available = (g.index?.count ?? g.getAttribute("position")?.count ?? 0) - g.drawRange.start;
    const tris = Math.max(0, Math.min(available, g.drawRange.count)) / 3;
    const instanced = m as THREE.InstancedMesh;
    if (tris > 0) s.drawables += list.length;
    s.triangles += tris * (instanced.isInstancedMesh ? instanced.count : 1);
    for (const mat of list) mats.add(mat);
  });
  s.materials = mats.size;
  return s;
}
