/**
 * What painted things are made of. A colour alone says a lot in this kit (browns are wood, warm greys are stone), so
 * most of it needs no asking; `clad` says it outright. The full tiers draw the material's grain and relief over the
 * paint (`engine/surfaces.ts`). Which one, and where on it a point lies, rides on each vertex of a static batch
 * (`surf`, added in `perf/bake.ts`), so a room of oak, brick and plaster is still one material and one draw.
 */
import * as THREE from "three";
import { LAYER } from "../engine/surfaces.ts";
import { toon } from "./kit.ts";

export type Cladding = keyof typeof LAYER | "pane";
/** Window glass is no layer of the sheet: the shader draws the sky in it. */
const PANE = 90;
/** What the kit paints its windows with by day. */
const GLASS = new Set([0xa8dcf7, 0x9fd3ef]);

/** Laid across a whole wall or floor, piece after piece: its pattern runs on from one mesh to the next. */
const LAID = new Set<Cladding>(["boards", "plaster", "brick", "tile", "clap", "cobble", "rock"]);

const claddings = new Map<string, THREE.MeshToonMaterial>();
/** A colour in a material: `clad("#f3e7cf", "plaster")`. */
export function clad(color: string, material: Cladding): THREE.MeshToonMaterial {
  const key = `${color}|${material}`;
  let m = claddings.get(key);
  if (!m) {
    m = toon(color).clone();
    m.userData = { shared: true, clad: material };
    claddings.set(key, m);
  }
  return m;
}

const hsl = { h: 0, s: 0, l: 0 };
const guesses = new Map<number, Cladding | null>();
/** What something painted this colour is most likely made of. */
function guess(c: THREE.Color): Cladding | null {
  const key = c.getHex();
  const known = guesses.get(key);
  if (known !== undefined) return known;
  if (GLASS.has(c.getHex(THREE.SRGBColorSpace))) {
    guesses.set(key, "pane");
    return "pane";
  }
  c.getHSL(hsl, THREE.SRGBColorSpace);
  const v = hsl.l + hsl.s * Math.min(hsl.l, 1 - hsl.l);
  const s = v === 0 ? 0 : 2 * (1 - hsl.l / v);
  const hue = hsl.h * 360;
  let out: Cladding | null = null;
  if (hue > 13 && hue < 43 && s > 0.27 && s < 0.7 && v > 0.17 && v < 0.88) out = "grain";
  else if (s < 0.15 && v > 0.5 && v < 0.94 && ((hue > 12 && hue < 75) || s < 0.02)) out = "stone";
  guesses.set(key, out);
  return out;
}

/** The material a mesh's paint stands for, or null for plain paint. */
export function claddingOf(mesh: THREE.Mesh, mat: THREE.Material): Cladding | null {
  if (mesh.userData.plain) return null;
  const said = mat.userData.clad as Cladding | undefined;
  if (said) return said;
  const m = mat as THREE.MeshToonMaterial;
  if (!m.isMeshToonMaterial || m.transparent || m.map) return null;
  return guess(m.color);
}

const P = new THREE.Vector3();
const N = new THREE.Vector3();
const U = new THREE.Vector3();
const V = new THREE.Vector3();
const S = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const nm = new THREE.Matrix3();

/**
 * Where on `material` each vertex of `src` lies once placed by `matrix`: (u, v, layer + 1) in world units. Things
 * laid across a room take their place in it; a piece of wood or stone gets a bit of its own, grain along its length.
 */
export function cladUv(
  src: THREE.BufferGeometry,
  matrix: THREE.Matrix4,
  material: Cladding | null,
): Float32Array {
  const pos = src.getAttribute("position");
  const out = new Float32Array(pos.count * 3);
  const nor = src.getAttribute("normal");
  if (!material || !nor) {
    // Plain paint, but still: it may be dappled. What moves has no `surf` at all, or the dapple would swim on it.
    for (let i = 2; i < out.length; i += 3) out[i] = -1;
    return out;
  }
  const layer = (material === "pane" ? PANE : LAYER[material]) + 1;
  if (LAID.has(material)) {
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < pos.count; i++) {
      P.fromBufferAttribute(pos, i).applyMatrix4(matrix);
      N.fromBufferAttribute(nor, i).applyMatrix3(nm).normalize();
      if (Math.abs(N.y) > 0.97) out.set([P.x, P.z, layer], i * 3);
      else {
        // Along the wall or slope, and up it.
        U.crossVectors(UP, N).normalize();
        V.crossVectors(N, U);
        out.set([P.dot(U), P.dot(V), layer], i * 3);
      }
    }
    return out;
  }
  if (!src.boundingBox) src.computeBoundingBox();
  const size = src.boundingBox!.getSize(new THREE.Vector3());
  S.setFromMatrixScale(matrix);
  size.multiply(S);
  const dims = [size.x, size.y, size.z];
  const scale = [S.x, S.y, S.z];
  // A place of its own on the sheet, by where it stands: no two planks alike.
  const e = matrix.elements;
  const seed = Math.abs(Math.sin(e[12]! * 12.99 + e[13]! * 78.23 + e[14]! * 37.72) * 43758.5);
  const [du, dv] = [(seed % 1) * 4, ((seed * 7.13) % 1) * 4];
  const round = src.type === "CylinderGeometry" || src.type === "ConeGeometry";
  const uv = src.getAttribute("uv");
  const girth = round ? Math.PI * (dims[0]! + dims[2]!) * 0.5 : 0;
  for (let i = 0; i < pos.count; i++) {
    P.fromBufferAttribute(pos, i);
    N.fromBufferAttribute(nor, i);
    const p = [P.x * scale[0]!, P.y * scale[1]!, P.z * scale[2]!];
    const n = [Math.abs(N.x), Math.abs(N.y), Math.abs(N.z)];
    if (round && uv && n[1]! < 0.8) {
      out.set([p[1]! + du, uv.getX(i) * girth + dv, layer], i * 3);
      continue;
    }
    const face = n[0]! > n[1]! && n[0]! > n[2]! ? 0 : n[1]! > n[2]! ? 1 : 2;
    const [a, b] = face === 0 ? [1, 2] : face === 1 ? [0, 2] : [0, 1];
    const along = dims[a]! >= dims[b]!;
    out.set([p[along ? a : b]! + du, p[along ? b : a]! + dv + face * 1.3, layer], i * 3);
  }
  return out;
}
