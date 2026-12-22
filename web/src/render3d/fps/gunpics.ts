/**
 * Pictures of the guns, taken from the models themselves: seen from the side, muzzle to the right. A white shape for
 * the kill feed and the slots, and the real colours for the shop and the locker; a painted one with its paint on.
 */
import { GUN_IDS, type GunId } from "@tokenmaxxing/core/fps/guns.ts";
import { SKINS } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import { finishMaterial, finishSheet, SHEET } from "./finishes.ts";
import { type Dressed, gunModel } from "./guns3d.ts";

/** Pixels to a tile, and the edge left round it. */
const SCALE = 420;
const EDGE = 4;

export interface GunPictures {
  shape: string;
  color: string;
}

interface Face {
  at: [number, number][];
  x: number;
  shade: string;
  /** How lit it is, for a face with paint on it. */
  coat: number | null;
  transform?: DOMMatrix;
}

function picture(id: GunId, skin?: Dressed): GunPictures {
  const { root } = gunModel(id, skin);
  const coat = skin && finishMaterial(skin.finish);
  root.updateMatrixWorld(true);
  const faces: Face[] = [];
  const box = new THREE.Box3().setFromObject(root);
  const w = Math.ceil((box.max.z - box.min.z) * SCALE) + EDGE * 2;
  const h = Math.ceil((box.max.y - box.min.y) * SCALE) + EDGE * 2;
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] as const;
  const [u, v] = [new THREE.Vector3(), new THREE.Vector3()];
  const c = new THREE.Color();
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const pos = g.attributes.position!;
    for (let i = 0; i + 2 < pos.count; i += 3) {
      for (const [k, q] of p.entries()) q.fromBufferAttribute(pos, i + k).applyMatrix4(mesh.matrixWorld);
      const n = u.subVectors(p[1], p[0]).cross(v.subVectors(p[2], p[0])).normalize();
      // Seen from the gun's own right (its -x), which has the muzzle to the right.
      if (n.x >= -0.01) continue;
      const light = 0.55 + 0.35 * -n.x + 0.45 * Math.max(0, n.y);
      c.copy((mesh.material as THREE.MeshToonMaterial).color).multiplyScalar(light);
      const at = p.map((q): [number, number] => [
        (q.z - box.min.z) * SCALE + EDGE,
        (box.max.y - q.y) * SCALE + EDGE,
      ]);
      faces.push({
        at,
        ...(mesh.material === coat ? { transform: projection(g.attributes.uv!, i, at) } : {}),
        x: (p[0].x + p[1].x + p[2].x) / 3,
        shade: `#${c.getHexString()}`,
        coat: mesh.material === coat ? light : null,
      });
    }
  });
  faces.sort((a, b) => b.x - a.x);
  const draw = (paint: (f: Face, g: CanvasRenderingContext2D) => string | CanvasPattern): string => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const g = canvas.getContext("2d");
    if (!g) return "";
    g.lineWidth = 1.2;
    g.imageSmoothingEnabled = false;
    const put = (f: Face, style: string | CanvasPattern) => {
      g.fillStyle = g.strokeStyle = style;
      g.beginPath();
      for (const [x, y] of f.at) g.lineTo(x, y);
      g.closePath();
      g.fill();
      g.stroke();
    };
    for (const f of faces) {
      const style = paint(f, g);
      put(f, style);
      // Lit and shaded over the paint, as the light would.
      if (f.coat !== null && typeof style !== "string")
        put(f, f.coat > 1 ? `rgba(255,255,255,${(f.coat - 1) * 0.8})` : `rgba(0,0,0,${(1 - f.coat) * 0.8})`);
    }
    return canvas.toDataURL();
  };
  const sheet = skin ? finishSheet(skin.finish) : null;
  let pattern: CanvasPattern | null = null;
  return {
    shape: draw(() => "#ffffff"),
    color: draw((f, g) => {
      if (!sheet || !f.transform) return f.shade;
      pattern ??= g.createPattern(sheet, "no-repeat");
      pattern?.setTransform(f.transform);
      return pattern ?? f.shade;
    }),
  };
}

// The two edges out of the first vertex form a basis. Undo that basis on the atlas and apply
// its counterpart on screen, so even the facets around a curved edge use their own piece of paint.
function projection(
  uv: THREE.BufferAttribute | THREE.InterleavedBufferAttribute,
  i: number,
  at: [number, number][],
): DOMMatrix {
  const from = (j: number): [number, number] => [uv.getX(j) * SHEET.w, (1 - uv.getY(j)) * SHEET.h];
  const basis = ([x, y]: number[], b: number[], c: number[]) =>
    new DOMMatrix([b[0]! - x!, b[1]! - y!, c[0]! - x!, c[1]! - y!, x!, y!]);
  const source = basis(from(i), from(i + 1), from(i + 2));
  return basis(at[0]!, at[1]!, at[2]!).multiply(source.inverse());
}

let made: Record<GunId, GunPictures> | null = null;
export function gunPictures(): Record<GunId, GunPictures> {
  made ??= Object.fromEntries(GUN_IDS.map((id) => [id, picture(id)])) as Record<GunId, GunPictures>;
  return made;
}

const skins = new Map<number, GunPictures>();
/** A skin's own, by its index: drawn the first time somebody has it to show. */
export function skinPictures(index: number): GunPictures | null {
  const skin = SKINS[index];
  if (!skin) return null;
  let p = skins.get(index);
  if (!p) {
    p = picture(skin.gun, skin);
    skins.set(index, p);
  }
  return p;
}
