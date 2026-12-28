/**
 * What Nusantara Mini is built with, over the game's own kit: curved roofs, poles that bend, thatch, painted boards, and
 * its colours. Sixty things stand in the quarter, most of them smaller than a hand, so its `Kit` draws them lean.
 */
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import {
  canvasTexture,
  geometryDetail,
  Model,
  type Paint,
  painted,
  seeded,
  textureCap,
  tint,
  toon,
  type V3,
} from "../kit/kit.ts";
import { nightGlow } from "./props.ts";

// The Nusantara case's palette (`furniture/nusantara3d.ts`), and what the houses add to it.
export const TEAK = "#8a5a2b";
export const TEAK_DARK = "#5a3a1c";
export const TEAK_LIGHT = "#b07a42";
export const TURQUOISE = "#1fb5b0";
export const SAFFRON = "#f2b632";
export const HIBISCUS = "#d6343a";
export const CREAM = "#f1e3c2";
export const INDIGO = "#243a73";
export const SOGA = "#6b4226";
export const GOLD = "#e0a93a";
export const RED = "#a8262c";
export const BAMBOO = "#cbb064";
export const BAMBOO_DARK = "#9c8244";
export const STRAW = "#e6cd8a";
export const STEEL = "#c9ced6";
export const WHITE = "#f4efe2";
/** Sugar-palm fibre, and the long grass of the hills: two kinds of thatch. */
export const IJUK = "#4a4038";
export const ALANG = "#b89c62";
export const PAPER_LIGHT = "#ffd28a";

/** Medium draws the lean set. */
export const isLean = (): boolean => geometryDetail() === 0;

const pictures = new Map<string, THREE.CanvasTexture>();
/**
 * A picture painted once and kept, by its name: the town is built again when the season turns or a company moves in, and
 * a carving does not change with it.
 */
export function picture(
  name: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
  isSmooth = false,
): THREE.CanvasTexture {
  // The big smooth ones are painted at the size the tier has room for.
  const key = isSmooth ? `${name}|${textureCap()}` : name;
  let t = pictures.get(key);
  if (!t) {
    t = canvasTexture(w, h, draw, isSmooth);
    t.userData.shared = true;
    pictures.set(key, t);
  }
  return t;
}
/** The same, laid side by side over and over. */
export function pattern(
  name: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D) => void,
): THREE.CanvasTexture {
  const t = picture(name, w, h, draw);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Thatch in some colour. It is all one material: the colour goes on the corners of whatever wears it. */
class Thatch {
  constructor(readonly color: string) {}
}
export const thatch = (color: string): Thatch => new Thatch(color);
/** What a piece is made of. */
export type Cover = Paint | Thatch;

const covered = new Map<string, THREE.BufferGeometry>();
const hue = new THREE.Color();
/** `g` with `color` on every corner: a copy, kept, when `g` itself is shared. */
function coloured(g: THREE.BufferGeometry, color: string): THREE.BufferGeometry {
  const isShared = g.userData.shared === true;
  const key = `${g.uuid}|${color}`;
  let out = isShared ? covered.get(key) : g;
  if (!out) {
    out = g.clone();
    out.userData.shared = true;
    covered.set(key, out);
  }
  if (!out.getAttribute("color")) {
    const n = out.getAttribute("position").count;
    const col = new Float32Array(n * 3);
    hue.set(color);
    for (let i = 0; i < n; i++) hue.toArray(col, i * 3);
    out.setAttribute("color", new THREE.BufferAttribute(col, 3));
  }
  return out;
}
let straw: THREE.MeshToonMaterial | null = null;
/** Strands down the slope, in courses; they run along v. */
function strawPaint(): THREE.MeshToonMaterial {
  if (!straw) {
    const strands = pattern("thatch", 64, 64, (g) => {
      const rnd = seeded(77);
      g.fillStyle = "#d8d8d8";
      g.fillRect(0, 0, 64, 64);
      for (let c = 0; c < 4; c++)
        for (let x = 0; x < 64; x++) {
          const v = 176 + Math.floor(rnd() * 79);
          g.fillStyle = `rgb(${v},${v},${v})`;
          const drop = Math.floor(rnd() * 5);
          g.fillRect(x, c * 16, 1, 16 + drop);
          g.fillStyle = `rgba(20,14,8,${0.28 + rnd() * 0.25})`;
          g.fillRect(x, c * 16 + drop, 1, 2);
        }
    });
    straw = painted(strands);
    straw.vertexColors = true;
    straw.userData.shared = true;
  }
  return straw;
}
/** A mesh of `g` in `p`. */
function made(g: THREE.BufferGeometry, p: Cover): THREE.Mesh {
  if (p instanceof Thatch) return new THREE.Mesh(coloured(g, p.color), strawPaint());
  return new THREE.Mesh(g, typeof p === "string" ? toon(p) : p);
}

const shapes = new Map<string, THREE.BufferGeometry>();
function shared(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  const full = `${key}|${geometryDetail()}`;
  let g = shapes.get(full);
  if (!g) {
    g = make();
    g.userData.shared = true;
    shapes.set(full, g);
  }
  return g;
}

/** What is smaller than this in every way is left out on Medium, whose pixels are bigger. */
const TRIM = 0.3;
/** And so is what is no thicker than this either way: cords, sticks and laths. */
const LATH = 0.055;
/** A round thing smaller than this is a bead of twenty triangles. */
const BEAD = 0.125;

/**
 * The kit's model, drawn leaner: boxes are plain unless asked for a bevel one can see, rounds have as many sides as show,
 * and what one cannot see at all is not there on Medium.
 */
export class Kit extends Model {
  private small(mesh: THREE.Mesh, at: V3, size: V3): THREE.Mesh {
    // Left out, it is still handed back, for whoever turns it or hangs it from something.
    const [, middling, most] = [...size].sort((a, b) => a - b) as V3;
    if (isLean() && (most < TRIM || middling < LATH)) {
      mesh.position.set(...at);
      return mesh;
    }
    return this.put(mesh, at);
  }
  override box(size: V3, p: Cover, at: V3 = [0, 0, 0], r = 0): THREE.Mesh {
    if (r >= 0.025) return super.box(size, p as Paint, at, r);
    const [w, h, d] = size;
    const g = shared(`box${w},${h},${d}`, () => new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0));
    return this.small(made(g, p), at, size);
  }
  override cyl(radius: number, h: number, p: Cover, at: V3 = [0, 0, 0], top = radius, seg = 12): THREE.Mesh {
    const wide = Math.max(radius, top);
    const n = Math.min(
      seg,
      isLean() ? Math.max(4, Math.round(wide * 22)) : Math.max(5, Math.round(4 + wide * 30)),
    );
    const g = shared(`cyl${radius},${h},${top},${n}`, () =>
      new THREE.CylinderGeometry(top, radius, h, n).translate(0, h / 2, 0),
    );
    return this.small(made(g, p), at, [wide * 2, h, wide * 2]);
  }
  override ball(radius: number, p: Cover, at: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], seg = 9): THREE.Mesh {
    const wide = radius * Math.max(...scale);
    const g = shared(`ball${radius},${wide < BEAD},${seg}`, () =>
      wide < BEAD
        ? new THREE.IcosahedronGeometry(radius, 0)
        : new THREE.SphereGeometry(radius, isLean() ? 6 : seg, isLean() ? 4 : 5),
    );
    const m = this.small(made(g, p), at, [wide * 2, wide * 2, wide * 2]);
    m.scale.set(...scale);
    return m;
  }
  override part(at: V3 = [0, 0, 0], turn = 0): Kit {
    const m = new Kit();
    m.position.set(...at);
    m.rotation.y = turn;
    this.add(m);
    return m;
  }
}

let corners: THREE.MeshToonMaterial | null = null;
/** Plain paint that takes its colours from the corners. */
export function cornerPaint(): THREE.MeshToonMaterial {
  if (!corners) {
    corners = toon("#ffffff").clone();
    corners.vertexColors = true;
    corners.userData = { shared: true };
  }
  return corners;
}
/** The plainly painted parts of `m` in one geometry, their colours on its corners, in `m`'s own frame. */
export function inOne(
  m: THREE.Object3D,
  isPart: (o: THREE.Mesh) => boolean = () => true,
): THREE.BufferGeometry {
  m.updateMatrixWorld(true);
  const home = m.matrixWorld.clone().invert();
  const [pos, nor, col]: [number[], number[], number[]] = [[], [], []];
  const v = new THREE.Vector3();
  const at = new THREE.Matrix4();
  const turn = new THREE.Matrix3();
  m.traverse((o) => {
    const part = o as THREE.Mesh;
    if (!part.isMesh || !isPart(part)) return;
    at.multiplyMatrices(home, part.matrixWorld);
    turn.getNormalMatrix(at);
    const g = part.geometry;
    const [p, n] = [g.getAttribute("position"), g.getAttribute("normal")];
    const c = (part.material as THREE.MeshToonMaterial).color;
    // Turned inside out by a mirrored part, its corners go the other way round.
    const isMirrored = at.determinant() < 0;
    const count = g.index?.count ?? p.count;
    for (let k = 0; k < count; k++) {
      const j = isMirrored ? k - (k % 3) + (2 - (k % 3)) : k;
      const i = g.index ? g.index.getX(j) : j;
      pos.push(...v.fromBufferAttribute(p, i).applyMatrix4(at).toArray());
      nor.push(...v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize().toArray());
      col.push(c.r, c.g, c.b);
    }
  });
  const out = new THREE.BufferGeometry();
  for (const [name, a] of [
    ["position", pos],
    ["normal", nor],
    ["color", col],
  ] as const)
    out.setAttribute(name, new THREE.Float32BufferAttribute(a, 3));
  return out;
}
/**
 * What moves as one piece is one mesh, not one for each of its colours: a moving thing is in nobody's batch. Pictures and
 * what is lit after dark stay beside it.
 */
export function fused(m: Kit): Kit {
  const isPlain = (o: THREE.Mesh) => {
    const mat = o.material as THREE.MeshToonMaterial;
    return mat.isMeshToonMaterial && !mat.map && !mat.transparent && !o.userData.nightGlow;
  };
  const whole = inOne(m, isPlain);
  const parts: THREE.Object3D[] = [];
  m.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && isPlain(o as THREE.Mesh)) parts.push(o);
  });
  for (const p of parts) p.removeFromParent();
  mesh(m, whole, cornerPaint());
  m.userData.live = true;
  return m;
}

/**
 * Lit after dark: `night` is what it glows with then. It shines on what is near by its size, `lamp` times that, as far as
 * `reach`; false when it is only to be seen.
 */
export function lit(
  m: THREE.Mesh,
  night: string | THREE.Material = PAPER_LIGHT,
  shines: { lamp: number; reach: number } | false = false,
): void {
  // Trim that Medium left out has nothing to light.
  if (!m.parent) return;
  nightGlow(m, night);
  Object.assign(m.userData, shines || { noLamp: true });
}

/** A mesh of `geo` in `m`, throwing and taking shade. */
export function mesh(m: THREE.Object3D, geo: THREE.BufferGeometry, p: Cover, at: V3 = [0, 0, 0]): THREE.Mesh {
  const o = made(geo, p);
  o.position.set(...at);
  o.castShadow = o.receiveShadow = true;
  m.add(o);
  return o;
}

/** Turned about x, y and z. */
export function turned(o: THREE.Mesh, x: number, y: number, z: number): THREE.Mesh {
  o.rotation.set(x, y, z);
  return o;
}

/** Paint and nothing else, whatever the colour would be taken for: a warm brown is otherwise given a grain. */
export function plain<T extends THREE.Mesh>(o: T): T {
  o.userData.plain = true;
  return o;
}
/** Marks what is painted in these colours as metal, which has no grain. */
export function metal(m: THREE.Object3D, ...colours: string[]): void {
  const metals = new Set(colours.map((c) => new THREE.Color(c).getHex()));
  m.traverse((o) => {
    const c = ((o as THREE.Mesh).material as THREE.MeshToonMaterial | undefined)?.color;
    if (c && metals.has(c.getHex())) o.userData.plain = true;
  });
}

const buffer = (pos: number[], uv: number[]): THREE.BufferGeometry => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  return g;
};

/**
 * A curved sheet `thick` through: `f(s, t)` is its top, s and t from 0 to 1. Its picture runs `reps` times over it. It has
 * an underside and a rim, so an eave seen from below is a roof and not a hole.
 */
export function sheet(
  f: (s: number, t: number) => V3,
  ns: number,
  nt: number,
  thick: number,
  reps: [number, number] = [1, 1],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const at = (i: number, j: number) => i * (nt + 1) + j;
  for (let i = 0; i <= ns; i++)
    for (let j = 0; j <= nt; j++) {
      pos.push(...f(i / ns, j / nt));
      uv.push((i / ns) * reps[0], (j / nt) * reps[1]);
    }
  for (let i = 0; i < ns; i++)
    for (let j = 0; j < nt; j++)
      idx.push(at(i, j), at(i, j + 1), at(i + 1, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1));
  const top = buffer(pos, uv);
  top.setIndex(idx);
  top.computeVertexNormals();
  if (thick <= 0) return top;
  const nor = top.getAttribute("normal");
  const n = pos.length / 3;
  const all = [...pos];
  const allUv = [...uv];
  const allNor = [...(nor.array as Float32Array)];
  for (let k = 0; k < n; k++) {
    const up = [nor.getX(k), nor.getY(k), nor.getZ(k)] as const;
    for (const [axis, x] of up.entries()) all.push(pos[k * 3 + axis]! - x * thick);
    allUv.push(uv[k * 2]!, uv[k * 2 + 1]!);
    allNor.push(-up[0], -up[1], -up[2]);
  }
  const tris = [...idx];
  for (let k = 0; k < idx.length; k += 3) tris.push(idx[k]! + n, idx[k + 2]! + n, idx[k + 1]! + n);
  // The rim: a strip of its own down each side, with its own normals, so the edge is crisp.
  const strip = (from: number[]) => {
    for (let k = 0; k + 1 < from.length; k++) {
      const q = [from[k]!, from[k + 1]!, from[k + 1]! + n, from[k]! + n].map(
        (i) => new THREE.Vector3(all[i * 3]!, all[i * 3 + 1]!, all[i * 3 + 2]!),
      );
      const face = q[1]!.clone().sub(q[0]!).cross(q[3]!.clone().sub(q[0]!)).normalize();
      const b = all.length / 3;
      for (const p of q) {
        all.push(p.x, p.y, p.z);
        allUv.push(0, 0);
        allNor.push(face.x, face.y, face.z);
      }
      tris.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  };
  const run = (count: number, g: (k: number) => number) => Array.from({ length: count + 1 }, (_, k) => g(k));
  strip(run(ns, (k) => at(k, nt)).reverse());
  strip(run(nt, (k) => at(0, k)).reverse());
  strip(run(nt, (k) => at(ns, k)));
  const g = buffer(all, allUv);
  g.setAttribute("normal", new THREE.Float32BufferAttribute(allNor, 3));
  g.setIndex(tris);
  return g;
}

const doubled = new Map<THREE.Material, THREE.Material>();
/** A curved roof, a tarp, a hull: `sheet` in `p`. On Medium it has no thickness, and one paint for both its sides. */
export function curved(
  m: THREE.Object3D,
  f: (s: number, t: number) => V3,
  [ns, nt]: readonly [number, number],
  thick: number,
  p: Cover,
  reps: [number, number] = [1, 1],
): THREE.Mesh {
  if (!isLean()) return mesh(m, sheet(f, ns, nt, thick, reps), p);
  const o = mesh(m, sheet(f, ns, nt, 0, reps), p);
  const one = o.material as THREE.Material;
  let both = doubled.get(one);
  if (!both) {
    both = one.clone();
    both.side = THREE.DoubleSide;
    both.userData = { ...one.userData, shared: true };
    doubled.set(one, both);
  }
  o.material = both;
  return o;
}

/** A pole through `pts`, `r0` thick at its foot and `r1` at its tip. */
export function pole(m: THREE.Object3D, pts: V3[], r0: number, r1: number, p: Paint, sides = 5): THREE.Mesh {
  if (isLean()) sides = Math.min(sides, 3);
  const v = pts.map((a) => new THREE.Vector3(...a));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  v.forEach((at, i) => {
    const dir = v[Math.min(i + 1, v.length - 1)]!.clone()
      .sub(v[Math.max(0, i - 1)]!)
      .normalize();
    side.set(1, 0, 0).cross(dir);
    if (side.lengthSq() < 0.02) side.set(0, 0, 1).cross(dir);
    side.normalize();
    up.crossVectors(dir, side);
    const r = r0 + ((r1 - r0) * i) / (v.length - 1);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
      pos.push(at.x + n.x * r, at.y + n.y * r, at.z + n.z * r);
      nor.push(n.x, n.y, n.z);
      uv.push(k / sides, i / (v.length - 1));
    }
  });
  for (let i = 0; i + 1 < v.length; i++)
    for (let k = 0; k < sides; k++) {
      const [a, b] = [i * sides + k, i * sides + ((k + 1) % sides)];
      idx.push(a, b, a + sides, b, b + sides, a + sides);
    }
  const g = buffer(pos, uv);
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return mesh(m, g, p);
}

/** Points along a curve through `pts`, `n` pieces of it. */
export const bend = (pts: V3[], n: number): V3[] =>
  new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
    .getPoints(n)
    .map((p): V3 => [p.x, p.y, p.z]);

/** Flat faces from lists of corners, each counter-clockwise seen from outside. */
export function facets(
  faces: V3[][],
  uvOf?: (p: V3, i: number, face: number) => readonly [number, number],
): THREE.BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  faces.forEach((f, n) => {
    for (let i = 1; i + 1 < f.length; i++)
      for (const k of [0, i, i + 1]) {
        pos.push(...f[k]!);
        uv.push(...(uvOf?.(f[k]!, k, n) ?? [0, 0]));
      }
  });
  const g = buffer(pos, uv);
  g.computeVertexNormals();
  return g;
}

export type Size = [w: number, d: number];
const cornersAt = ([w, d]: Size, y: number): V3[] => [
  [-w / 2, y, d / 2],
  [w / 2, y, d / 2],
  [w / 2, y, -d / 2],
  [-w / 2, y, -d / 2],
];
const SQUARE = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
] as const;
const between = (a: V3, b: V3, t: number): V3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/**
 * The sides of a box whose top is another size than its foot, each taking a whole picture: +z, +x, -z, -x. The long and
 * the short ones are in as many pieces as `bays` says: over a wide one that leans, a picture in two triangles has a kink.
 */
export function leaning(
  foot: Size,
  y0: number,
  top: Size,
  y1: number,
  bays: Size = [1, 1],
): THREE.BufferGeometry[] {
  const [a, b] = [cornersAt(foot, y0), cornersAt(top, y1)];
  return [0, 1, 2, 3].map((i) => {
    const j = (i + 1) % 4;
    const n = bays[i % 2]!;
    const quads = Array.from({ length: n }, (_, q) =>
      SQUARE.map(([u, v]) =>
        between(between(a[i]!, a[j]!, (q + u) / n), between(b[i]!, b[j]!, (q + u) / n), v),
      ),
    );
    return facets(quads, (_p, k, q) => [(q + SQUARE[k]![0]) / n, SQUARE[k]![1]]);
  });
}
/** Such a box in one piece, closed on top. */
export function flare(foot: Size, y0: number, top: Size, y1: number): THREE.BufferGeometry {
  const [a, b] = [cornersAt(foot, y0), cornersAt(top, y1)];
  const sides = [0, 1, 2, 3].map((i) => {
    const j = (i + 1) % 4;
    return [a[i]!, a[j]!, b[j]!, b[i]!];
  });
  return facets([...sides, b], (_p, k) => SQUARE[k % 4]!);
}

/**
 * One round of a hipped roof, a shell lined with `lining`: its eave at `y0`, its top at `y1`. A side is a mesh of its own,
 * so that the town's cutaway opens only the one between you and the camera.
 */
export function hip(
  m: THREE.Object3D,
  eave: Size,
  y0: number,
  top: Size,
  y1: number,
  p: Paint,
  lining: Paint,
  trim: Paint,
): void {
  const THICK = 0.09;
  const [a, b] = [cornersAt(eave, y0), cornersAt(top, y1)];
  const [a2, b2] = [cornersAt(eave, y0 - THICK), cornersAt(top, y1 - THICK)];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    mesh(m, facets([[a[i]!, a[j]!, b[j]!, b[i]!]]), p);
    mesh(m, facets([[a2[j]!, a2[i]!, b2[i]!, b2[j]!]]), lining).castShadow = false;
    mesh(m, facets([[a2[i]!, a2[j]!, a[j]!, a[i]!]]), trim).castShadow = false;
  }
}

/** A plain gable roof, a slab, its ridge along x: `w` by `d`, `rise` high. */
export function gable(m: Kit, w: number, d: number, rise: number, p: Cover, trim: string): void {
  const [x, z, t] = [w / 2, d / 2, 0.06];
  mesh(
    m,
    facets(
      [
        [
          [-x, 0, z],
          [x, 0, z],
          [x, rise, 0],
          [-x, rise, 0],
        ],
        [
          [x, 0, -z],
          [-x, 0, -z],
          [-x, rise, 0],
          [x, rise, 0],
        ],
      ],
      (q) => [q[0], q[1]],
    ),
    p,
  );
  mesh(
    m,
    facets([
      [
        [-x, -t, z],
        [-x, rise - t, 0],
        [x, rise - t, 0],
        [x, -t, z],
      ],
      [
        [x, -t, -z],
        [x, rise - t, 0],
        [-x, rise - t, 0],
        [-x, -t, -z],
      ],
      [
        [-x, -t, z],
        [x, -t, z],
        [x, 0, z],
        [-x, 0, z],
      ],
      [
        [x, -t, z],
        [x, rise - t, 0],
        [x, rise, 0],
        [x, 0, z],
      ],
      [
        [x, rise - t, 0],
        [x, -t, -z],
        [x, 0, -z],
        [x, rise, 0],
      ],
      [
        [-x, rise - t, 0],
        [-x, -t, z],
        [-x, 0, z],
        [-x, rise, 0],
      ],
      [
        [-x, -t, -z],
        [-x, rise - t, 0],
        [-x, rise, 0],
        [-x, 0, -z],
      ],
    ]),
    trim,
  );
  m.box([w + 0.04, 0.09, 0.14], "#7a3b2c", [0, rise - 0.03, 0]);
}

/** A four-sided hat of thatch, thick at the eave, its crown bound with a pot on top. */
export function grassHat(m: Kit, w: number, y: number, peak: number, c: string): void {
  for (let i = 0; i < 4; i++) {
    const f = (s: number, t: number): V3 => [
      ((s * 2 - 1) * w * t) / 2,
      y + (peak - y) * (1 - t) ** 1.12,
      (w / 2) * t,
    ];
    curved(m, f, [1, isLean() ? 1 : 2], 0.13, thatch(c), [w * 0.8, 1.3]).rotation.y = (i * Math.PI) / 2;
  }
  m.cyl(0.14, 0.12, tint(c, -0.25), [0, peak - 0.08, 0], 0.1);
  m.cyl(0.075, 0.12, "#a85a3c", [0, peak + 0.03, 0], 0.05);
}

/** A shape cut from a board: `pts` in the x-y plane, counter-clockwise, `depth` through, looking along +z. */
export function cutout(
  m: THREE.Object3D,
  pts: readonly (readonly [number, number])[],
  depth: number,
  p: Paint,
  at: V3 = [0, 0, 0],
): THREE.Mesh {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  return mesh(m, new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }), p, at);
}

/** Roof tiles of baked clay, brick, andesite and boards. */
export const genteng = (c: string): THREE.MeshToonMaterial => clad(c, "tile");
export const brick = (c = "#b4563a"): THREE.MeshToonMaterial => clad(c, "brick");
export const stone = (c = "#84827a"): THREE.MeshToonMaterial => clad(c, "stone");
export const boards = (c: string): THREE.MeshToonMaterial => clad(c, "boards");

const FONT = '"Arial Rounded MT Bold", "Trebuchet MS", system-ui, sans-serif';
/** A line on a painted board: what it says, its share of the board's height, its colour. */
export type Line = readonly [text: string, share: number, color: string];
/** A painted board, `w` by `h`: its lines in the middle, on `bg`, in a frame of `edge`. */
export function board(
  w: number,
  h: number,
  lines: readonly Line[],
  bg: string,
  edge?: string,
): THREE.MeshToonMaterial {
  const [W, H] = [w * 150, h * 150];
  return painted(
    picture(
      `board|${w}|${h}|${bg}|${lines.map((l) => l[0]).join("|")}`,
      Math.round(W),
      Math.round(H),
      (g) => {
        g.fillStyle = bg;
        g.fillRect(0, 0, W, H);
        if (edge) {
          g.strokeStyle = edge;
          g.lineWidth = 4.5;
          g.strokeRect(4.5, 4.5, W - 9, H - 9);
        }
        let y = (H - lines.reduce((a, l) => a + l[1], 0) * H) / 2;
        g.textAlign = "center";
        g.textBaseline = "middle";
        for (const [text, share, color] of lines) {
          const s = share * H;
          g.fillStyle = color;
          g.font = `900 ${Math.round(s * 0.84)}px ${FONT}`;
          g.fillText(text, W / 2, y + s * 0.54, W * 0.92);
          y += s;
        }
      },
      true,
    ),
  );
}
/** Outlined letters, as on a banner or the side of a bus. */
export function outlined(
  g: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  fill: string,
  edge: string,
  wide?: number,
): void {
  g.font = `900 ${size}px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.lineWidth = size * 0.2;
  g.strokeStyle = edge;
  g.strokeText(text, x, y, wide);
  g.fillStyle = fill;
  g.fillText(text, x, y, wide);
}

const floorless = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
const column = new THREE.Vector3();
const spot = new THREE.Vector3();
/** Nobody sees the underside of what stands lower than this; on Medium nobody minds a little more. */
const KNEE = { full: 0.45, lean: 1.4 };
/**
 * Leaves out the undersides of boxes and drums that stand upright near the ground: with so many of them that is a tenth
 * of everything drawn.
 */
export function leaveOutUndersides(root: THREE.Object3D): void {
  const knee = isLean() ? KNEE.lean : KNEE.full;
  root.updateMatrixWorld(true);
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || !m.geometry.index) return;
    const { type } = m.geometry;
    if (type !== "BoxGeometry" && type !== "CylinderGeometry") return;
    column.setFromMatrixColumn(m.matrixWorld, 1).normalize();
    if (column.y < 0.999 || spot.setFromMatrixPosition(m.matrixWorld).y > knee) return;
    let g = floorless.get(m.geometry);
    if (!g) {
      g = m.geometry.clone();
      const idx = [...m.geometry.index.array];
      if (type === "BoxGeometry") idx.splice(18, 6);
      else {
        const p = (m.geometry as THREE.CylinderGeometry).parameters;
        if (p.radiusBottom > 0 && !p.openEnded) idx.splice(-p.radialSegments * 3);
      }
      g.setIndex(idx);
      g.clearGroups();
      g.userData.shared = true;
      floorless.set(m.geometry, g);
    }
    m.geometry = g;
  });
}
export { clad, type Paint, painted, seeded, tint, toon, type V3 };
