/**
 * Voxel (Plethora) style geometry: a swap table that turns every smooth primitive into a block, applied to a
 * scene on the fly. Each replacement keeps the original's bounding box (so pivots, scales and rotations of the
 * owning mesh stay valid), nothing in the assets is edited.
 *
 *  sphere / capsule      -> box of the same bounding box (partial domes too)
 *  rounded box           -> box with a hairline bevel (just enough to catch a highlight)
 *  cylinder              -> square prism (thin) or octagonal prism (wide), flat-shaded
 *  wide cone / taper     -> stepped pyramid of boxes
 *  torus                 -> square-section octagonal ring
 * Flat things (circles, planes), 4-sided cones (roofs), open tubes and anything see-through stay as they are.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { markMiddle } from "../engine/seethrough.ts";
import { chamferBox } from "./kit.ts";

const BEVEL = 0.014;
/** Per original geometry (and whether it carries a texture): its blocky stand-in, or null to leave it be. */
const table = new WeakMap<THREE.BufferGeometry, Map<string, THREE.BufferGeometry | null>>();

interface Saved {
  geometry: THREE.BufferGeometry;
}
const SAVED = "voxelSaved";

function bounds(g: THREE.BufferGeometry): THREE.Box3 {
  if (!g.boundingBox) g.computeBoundingBox();
  return g.boundingBox!;
}

function blockOf(box: THREE.Box3, textured: boolean, bevel = BEVEL): THREE.BufferGeometry {
  const s = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const r = Math.min(bevel, s.x / 2 - 0.001, s.y / 2 - 0.001, s.z / 2 - 0.001);
  const g =
    r > 0.004 && !textured
      ? chamferBox(s.x, s.y, s.z, r)
      : new THREE.BoxGeometry(Math.max(s.x, 0.001), Math.max(s.y, 0.001), Math.max(s.z, 0.001));
  return g.translate(c.x, c.y, c.z);
}

/** A prism with flat faces, axis-aligned sides, circumscribing the same width as the cylinder. */
function prism(top: number, bottom: number, h: number, sides: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(top, bottom, h, sides, 1);
  g.rotateY(Math.PI / sides);
  // Stretch the flats out to the cylinder's radius, so the faces (not the corners) touch it. A square is stretched half as far.
  const exponent = sides === 4 ? 0.5 : 1;
  const stretch = 1 / Math.cos(Math.PI / sides) ** exponent;
  g.scale(stretch, 1, stretch);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  g.dispose();
  return flat;
}

/** Stacked boxes narrowing from `bottom` radius to `top` radius over `h`. */
function steps(top: number, bottom: number, h: number, n: number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < n; i++) {
    const r = bottom + ((top - bottom) * (i + 0.5)) / n;
    const p = new THREE.BoxGeometry(Math.max(r * 1.9, 0.01), h / n, Math.max(r * 1.9, 0.01));
    p.translate(0, ((i + 0.5) * h) / n - h / 2, 0);
    parts.push(p.toNonIndexed());
  }
  const m = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return m;
}

function ring(g: THREE.TorusGeometry): THREE.BufferGeometry {
  const { radius, tube, arc } = g.parameters;
  const tubular = radius > 0.5 ? 16 : 8;
  const t = new THREE.TorusGeometry(
    radius,
    tube,
    4,
    Math.max(2, Math.round((tubular * arc) / (Math.PI * 2))),
    arc,
  );
  // Square section: turn the tube's diamond by 45 degrees.
  const p = t.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const u = Math.atan2(p.getY(i), p.getX(i));
    const d = Math.hypot(p.getX(i), p.getY(i)) - radius;
    const z = p.getZ(i);
    const a = Math.atan2(z, d) + Math.PI / 4;
    const rr = Math.hypot(d, z) * 0.85;
    const nr = radius + Math.cos(a) * rr;
    p.setXYZ(i, Math.cos(u) * nr, Math.sin(u) * nr, Math.sin(a) * rr);
  }
  const flat = t.toNonIndexed();
  flat.computeVertexNormals();
  t.dispose();
  return flat;
}

function convert(mesh: THREE.Mesh, textured: boolean): THREE.BufferGeometry | null {
  const g = mesh.geometry;
  switch (g.type) {
    case "SphereGeometry":
      return textured ? null : blockOf(bounds(g), false);
    case "CapsuleGeometry":
      return blockOf(bounds(g), textured);
    case "BoxGeometry":
      return null;
    case "RoundedBoxGeometry":
      return blockOf(bounds(g), textured);
    case "CylinderGeometry":
    case "ConeGeometry": {
      const p = (g as THREE.CylinderGeometry).parameters;
      const mat = mesh.material as THREE.Material;
      // Open, partial and see-through pieces keep their own shape, and so do four-sided ones (roofs).
      const isOpenOrPartial = p.openEnded || p.thetaLength < Math.PI * 2 - 0.01;
      if (isOpenOrPartial || mat.transparent || p.radialSegments <= 4) return null;

      const big = Math.max(p.radiusTop, p.radiusBottom);
      const small = Math.min(p.radiusTop, p.radiusBottom);
      const taper = small / Math.max(big, 1e-6);
      // A wide, tall-enough taper becomes a stepped pyramid; anything narrower becomes a prism.
      if (big >= 0.18 && taper < 0.4 && p.height > big * 0.5) {
        const s = steps(p.radiusTop, p.radiusBottom, p.height, big > 0.5 ? 4 : 3);
        return s.translate(0, p.height / 2, 0);
      }
      return prism(p.radiusTop, p.radiusBottom, p.height, big >= 0.12 ? 8 : 4).translate(0, p.height / 2, 0);
    }
    case "TorusGeometry":
      return (g as THREE.TorusGeometry).parameters.tube < 0.003 ? null : ring(g as THREE.TorusGeometry);
    default:
      return null;
  }
}

/** Whether a mesh belongs to someone drawn in blocks: under an actor, or flagged so by its builder. */
function voxelled(mesh: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = mesh; p; p = p.parent)
    if (p.userData.actor || p.userData.voxel) return true;
  return false;
}

/** The block geometry a static mesh gets in the Voxel style, or null when it keeps its own. */
export function blockStandIn(mesh: THREE.Mesh): THREE.BufferGeometry | null {
  const mat = mesh.material;
  // People, pets and what they wear are the voxel ones; the world round them keeps the shapes it was modelled in.
  if (!voxelled(mesh)) return null;
  if (Array.isArray(mat) || mesh.userData.noBlock) return null;
  const textured = !!(mat as THREE.MeshToonMaterial).map;
  let per = table.get(mesh.geometry);
  if (!per) {
    per = new Map();
    table.set(mesh.geometry, per);
  }
  const key = textured ? "t" : "p";
  const known = per.get(key);
  if (known !== undefined) return known;

  const made = convert(mesh, textured);
  // Its own middle for the see-through cut, as the smooth geometry it stands in for has (`markMiddle`).
  if (made) markMiddle(made);
  // A block made from a shared geometry is shared too: freeing one room's must not free the others'.
  if (made && mesh.geometry.userData.shared) made.userData.shared = true;
  per.set(key, made);
  return made;
}

/** Swaps every smooth primitive in `scene` for its block (new meshes are picked up on later calls). */
export function blockify(scene: THREE.Object3D): void {
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.userData[SAVED] || m.userData.bakedSource) return;
    const g = blockStandIn(m);
    if (!g) return;
    const saved: Saved = { geometry: m.geometry };
    m.userData[SAVED] = saved;
    m.geometry = g;
  });
}
