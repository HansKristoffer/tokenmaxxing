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

const S = new THREE.Vector3();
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
  const m = matrix.elements;
  // Numbers all the way down: a town has a million corners, and a vector for each was most of what this cost.
  if (LAID.has(material)) {
    const f = nm.getNormalMatrix(matrix).elements;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const px = m[0]! * x + m[4]! * y + m[8]! * z + m[12]!;
      const py = m[1]! * x + m[5]! * y + m[9]! * z + m[13]!;
      const pz = m[2]! * x + m[6]! * y + m[10]! * z + m[14]!;
      const a = nor.getX(i);
      const b = nor.getY(i);
      const c = nor.getZ(i);
      const nx = f[0]! * a + f[3]! * b + f[6]! * c;
      const ny = f[1]! * a + f[4]! * b + f[7]! * c;
      const nz = f[2]! * a + f[5]! * b + f[8]! * c;
      const o = i * 3;
      const flat = Math.sqrt(nx * nx + nz * nz);
      const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      out[o + 2] = layer;
      if (Math.abs(ny) > 0.97 * long) {
        out[o] = px;
        out[o + 1] = pz;
        continue;
      }
      // Along the wall or slope, and up it.
      const ux = nz / flat;
      const uz = -nx / flat;
      out[o] = px * ux + pz * uz;
      out[o + 1] = (px * ny * uz + py * (nz * ux - nx * uz) - pz * ny * ux) / long;
    }
    return out;
  }
  if (!src.boundingBox) src.computeBoundingBox();
  const { min, max } = src.boundingBox!;
  S.setFromMatrixScale(matrix);
  const [wide, high, deep] = [(max.x - min.x) * S.x, (max.y - min.y) * S.y, (max.z - min.z) * S.z];
  // A place of its own on the sheet, by where it stands: no two planks alike.
  const seed = Math.abs(Math.sin(m[12]! * 12.99 + m[13]! * 78.23 + m[14]! * 37.72) * 43758.5);
  const [du, dv] = [(seed % 1) * 4, ((seed * 7.13) % 1) * 4];
  const round = src.type === "CylinderGeometry" || src.type === "ConeGeometry";
  const uv = src.getAttribute("uv");
  const girth = round ? Math.PI * (wide + deep) * 0.5 : 0;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) * S.x;
    const y = pos.getY(i) * S.y;
    const z = pos.getZ(i) * S.z;
    const nx = Math.abs(nor.getX(i));
    const ny = Math.abs(nor.getY(i));
    const nz = Math.abs(nor.getZ(i));
    const o = i * 3;
    out[o + 2] = layer;
    if (round && uv && ny < 0.8) {
      out[o] = y + du;
      out[o + 1] = uv.getX(i) * girth + dv;
      continue;
    }
    // The face it is on: its two sides, the longer of them along the grain.
    const face = nx > ny && nx > nz ? 0 : ny > nz ? 1 : 2;
    const a = face === 0 ? y : x;
    const b = face === 2 ? y : z;
    const isAlong = face === 0 ? high >= deep : face === 1 ? wide >= deep : wide >= high;
    out[o] = (isAlong ? a : b) + du;
    out[o + 1] = (isAlong ? b : a) + dv + face * 1.3;
  }
  return out;
}
