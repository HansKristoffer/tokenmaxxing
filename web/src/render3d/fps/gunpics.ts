/**
 * Pictures of the guns, taken from the models themselves: seen from the side, muzzle to the right. A white shape for
 * the kill feed and the slots, and the real colours for the shop and the locker.
 */
import { GUN_IDS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import * as THREE from "three";
import { gunModel } from "./guns3d.ts";

/** Pixels to a tile, and the edge left round it. */
const SCALE = 420;
const EDGE = 4;

export interface GunPictures {
  shape: string;
  color: string;
}

function picture(id: GunId): GunPictures {
  const { root } = gunModel(id);
  root.updateMatrixWorld(true);
  const faces: { at: [number, number][]; x: number; shade: string }[] = [];
  const box = new THREE.Box3().setFromObject(root);
  const w = Math.ceil((box.max.z - box.min.z) * SCALE) + EDGE * 2;
  const h = Math.ceil((box.max.y - box.min.y) * SCALE) + EDGE * 2;
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const [u, v] = [new THREE.Vector3(), new THREE.Vector3()];
  const c = new THREE.Color();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = g.attributes.position!;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      for (const [k, q] of p.entries()) q.fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld);
      const n = u.subVectors(p[1], p[0]).cross(v.subVectors(p[2], p[0])).normalize();
      // Seen from the gun's own right (its -x), which has the muzzle to the right.
      if (n.x >= -0.01) continue;
      const light = 0.55 + 0.35 * -n.x + 0.45 * Math.max(0, n.y);
      c.copy((mesh.material as THREE.MeshToonMaterial).color).multiplyScalar(light);
      faces.push({
        at: p.map((q) => [(q.z - box.min.z) * SCALE + EDGE, (box.max.y - q.y) * SCALE + EDGE]),
        x: (p[0].x + p[1].x + p[2].x) / 3,
        shade: `#${c.getHexString()}`,
      });
    }
  });
  faces.sort((a, b) => b.x - a.x);
  const draw = (paint: (f: (typeof faces)[number]) => string): string => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return "";
    g.lineWidth = 1.2;
    for (const f of faces) {
      g.fillStyle = g.strokeStyle = paint(f);
      g.beginPath();
      for (const [x, y] of f.at) g.lineTo(x, y);
      g.closePath();
      g.fill();
      g.stroke();
    }
    return canvas.toDataURL();
  };
  return { shape: draw(() => "#ffffff"), color: draw((f) => f.shade) };
}

let made: Record<GunId, GunPictures> | null = null;
export function gunPictures(): Record<GunId, GunPictures> {
  made ??= Object.fromEntries(GUN_IDS.map((id) => [id, picture(id)])) as Record<GunId, GunPictures>;
  return made;
}
