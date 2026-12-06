import type * as THREE from "three";
import { ticks } from "../kit/kit.ts";

/** Hardware-independent facts about a scene: what the CPU has to walk and what the GPU is asked to draw. */
export interface SceneStats {
  objects: number;
  meshes: number;
  instanced: number;
  instances: number;
  /** Meshes that would each cost a draw call (visible, not instanced, counted once per material). */
  drawables: number;
  triangles: number;
  geometries: number;
  materials: number;
  textures: number;
  lights: number;
  shadowCasters: number;
  transparent: number;
  ticks: number;
}

export function sceneStats(scene: THREE.Object3D): SceneStats {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();
  const s: SceneStats = {
    objects: 0,
    meshes: 0,
    instanced: 0,
    instances: 0,
    drawables: 0,
    triangles: 0,
    geometries: 0,
    materials: 0,
    textures: 0,
    lights: 0,
    shadowCasters: 0,
    transparent: 0,
    ticks: ticks.length,
  };
  scene.traverseVisible((o) => {
    s.objects++;
    if ((o as THREE.Light).isLight) s.lights++;
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    s.meshes++;
    const list = Array.isArray(m.material) ? m.material : [m.material];
    const g = m.geometry;
    geos.add(g);
    const available = (g.index?.count ?? g.getAttribute("position")?.count ?? 0) - g.drawRange.start;
    const tris = Math.max(0, Math.min(available, g.drawRange.count)) / 3;
    const instanced = m as THREE.InstancedMesh;
    const isInstanced = !!instanced.isInstancedMesh;
    const n = isInstanced ? instanced.count : 1;
    if (isInstanced) {
      s.instanced++;
      s.instances += n;
    }
    if (tris > 0) s.drawables += list.length;
    s.triangles += tris * n;
    if (m.castShadow) s.shadowCasters++;
    for (const mat of list) {
      mats.add(mat);
      if (mat.transparent) s.transparent++;
      for (const v of Object.values(mat)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture);
    }
  });
  s.geometries = geos.size;
  s.materials = mats.size;
  s.textures = texs.size;
  return s;
}
