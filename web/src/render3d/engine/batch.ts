import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

/** Meshes closer together than this (world units, in x and z) can share a draw call. */
const CHUNK = 100;

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true;

/**
 * Whether `o` or anything above it (up to `root`) is set to stay out of the batches (`userData.nobatch`): a boss,
 * a crowd, a gate's boards.
 */
function kept(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (p.userData.nobatch === true) return true;
    if (p === root) break;
  }
  return false;
}

/** Whether `o` and everything above it (up to `root`) is visible. */
function visibleThroughout(o: THREE.Object3D, root: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) {
    if (!p.visible) return false;
    if (p === root) break;
  }
  return true;
}

type PlainMat = THREE.MeshToonMaterial & { flatShading?: boolean; fog?: boolean };

function plainFoldable(m: THREE.Material): m is PlainMat {
  const a = m as PlainMat;
  if (m.type !== "MeshToonMaterial" && m.type !== "MeshBasicMaterial") return false;
  if (a.map || m.alphaTest || m.opacity !== 1 || m.transparent || a.vertexColors) return false;
  return !a.emissive || a.emissive.getHex() === 0;
}

function plainKey(m: PlainMat): string {
  return [
    "vc",
    m.type,
    m.gradientMap?.uuid ?? "-",
    m.side,
    m.flatShading ? 1 : 0,
    m.fog ? 1 : 0,
    m.depthWrite ? 1 : 0,
    m.customProgramCacheKey?.() ?? "",
  ].join(":");
}

function foldedPlain(m: PlainMat): THREE.Material {
  const c = m.clone() as PlainMat;
  // The clone is this batch's own, though the kit's material it came from is everyone's.
  c.userData.shared = false;
  c.vertexColors = true;
  c.color.set(0xffffff);
  c.onBeforeCompile = m.onBeforeCompile;
  c.customProgramCacheKey = m.customProgramCacheKey;
  if (m.gradientMap) (c as THREE.MeshToonMaterial).gradientMap = m.gradientMap;
  return c;
}

/**
 * Merges the visible meshes of `root` into a few big meshes: one per material per patch of floor, plain solid-colour
 * materials folded into one vertex-coloured batch. Meshes the caller says to `keep` (they move or change), see-through
 * ones (they sort one by one), instanced, skinned and mirrored ones stay as they are.
 */
export function batchStatic(root: THREE.Object3D, keep: (mesh: THREE.Mesh) => boolean): void {
  root.updateMatrixWorld(true);
  const all: THREE.Mesh[] = [];
  root.traverse((n) => {
    if (isMesh(n)) all.push(n);
  });
  const candidates = all.filter((m) => {
    if (Array.isArray(m.material) || (m.material as THREE.Material).transparent) return false;
    const isInstancedOrSkinned =
      (m as unknown as THREE.InstancedMesh).isInstancedMesh ||
      (m as unknown as THREE.SkinnedMesh).isSkinnedMesh;
    if (isInstancedOrSkinned) return false;
    if (m.userData.nopick || m.userData.nobatch || keep(m) || kept(m, root)) return false;
    // A mirrored mesh (negative determinant) would turn its faces inside out when merged.
    return m.matrixWorld.determinant() > 0 && m.geometry.attributes.position !== undefined;
  });

  // Group the visible ones by material, shadow flags and patch of floor.
  const groups = new Map<string, { list: THREE.Mesh[]; fold: boolean }>();
  const centre = new THREE.Vector3();
  const boxCenter = new THREE.Vector3();
  for (const m of candidates) {
    if (!visibleThroughout(m, root)) continue;
    const mat = m.material as THREE.Material;
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
    centre.copy(m.geometry.boundingBox!.getCenter(boxCenter)).applyMatrix4(m.matrixWorld);
    const shadows = `${+m.castShadow}${+m.receiveShadow}`;
    const patch = `${Math.floor(centre.x / CHUNK)},${Math.floor(centre.z / CHUNK)}`;
    const fold = plainFoldable(mat);
    const matId = fold ? plainKey(mat as PlainMat) : mat.uuid;
    const key = [matId, shadows, m.renderOrder, patch].join("|");
    const entry = groups.get(key);
    if (entry) entry.list.push(m);
    else groups.set(key, { list: [m], fold });
  }

  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const localMat = new THREE.Matrix4();
  const out = new THREE.Group();
  out.name = "batched";
  for (const { list, fold } of groups.values()) {
    if (list.length < 2) continue;
    const lead = list[0]!;
    // Only bake vertex colours when multiple plain materials actually share this batch.
    const bakeColor = fold && list.some((m) => m.material !== lead.material);
    const parts: THREE.BufferGeometry[] = [];
    for (const m of list) {
      const src = m.geometry;
      const g = src.index ? src.toNonIndexed() : src.clone();
      // The vertex colours stay when the material reads them (the voxel people's bodies are painted that way).
      const colours = bakeColor || (m.material as THREE.MeshStandardMaterial).vertexColors === true;
      // Only position, normal and uv survive, and the colour attribute only where it is read and not baked.
      const keepColour = !bakeColor && colours;
      for (const name of Object.keys(g.attributes)) {
        const isKept =
          name === "position" || name === "normal" || name === "uv" || (keepColour && name === "color");
        if (!isKept) g.deleteAttribute(name);
      }
      const n = g.attributes.position!.count;
      if (bakeColor) {
        const col = (m.material as PlainMat).color;
        const c = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          const j = i * 3;
          c[j] = col.r;
          c[j + 1] = col.g;
          c[j + 2] = col.b;
        }
        g.setAttribute("color", new THREE.BufferAttribute(c, 3));
      } else if (colours && !g.attributes.color) {
        g.setAttribute("color", new THREE.BufferAttribute(new Float32Array(n * 3).fill(1), 3));
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
      g.applyMatrix4(localMat.multiplyMatrices(inverse, m.matrixWorld));
      parts.push(g);
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    if (!merged) continue;
    merged.computeBoundingSphere();
    merged.computeBoundingBox();
    const mesh = new THREE.Mesh(merged, bakeColor ? foldedPlain(lead.material as PlainMat) : lead.material);
    mesh.castShadow = lead.castShadow;
    mesh.receiveShadow = lead.receiveShadow;
    mesh.renderOrder = lead.renderOrder;
    mesh.userData.batched = list.length;
    out.add(mesh);
    for (const m of list) {
      m.removeFromParent();
      const g = m.geometry;
      if (!g.userData.shared) g.dispose();
      const saved = m.userData.voxelSaved as { geometry?: THREE.BufferGeometry } | undefined;
      if (saved?.geometry && !saved.geometry.userData.shared) saved.geometry.dispose();
    }
  }
  root.add(out);
}
