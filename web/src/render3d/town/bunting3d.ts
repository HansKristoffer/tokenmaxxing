import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { toon } from "../kit/kit.ts";

/** One string of bunting: both ends (world units) and how far the middle sags. */
export interface Bunting {
  a: readonly [number, number, number];
  b: readonly [number, number, number];
  sag: number;
}

/** How a town's bunting looks: its pennants, in turn along the string, and its cord. */
export interface BuntingStyle {
  colours: readonly string[];
  /** Units between pennants. */
  every: number;
  /** A pennant's half width and its drop. */
  pennant: readonly [number, number];
  cord: { thick: number; colour: string };
}

/** The square's party bunting (the picnic). */
const PARTY: BuntingStyle = {
  colours: ["#e2443a", "#f5d14a", "#6f7fc9", "#a5d977", "#fbf7ef", "#f2a6c8"],
  every: 0.36,
  pennant: [0.1, 0.26],
  cord: { thick: 0.02, colour: "#5e3d28" },
};

/** Point `f` (0 to 1) of a string from `a` to `b` that sags `sag` at its middle. */
export function sagAt(a: THREE.Vector3, b: THREE.Vector3, sag: number, f: number): THREE.Vector3 {
  return a
    .clone()
    .lerp(b, f)
    .setY(a.y + (b.y - a.y) * f - 4 * sag * f * (1 - f));
}

/** A string through `points` as a chain of thin boxes (one merged geometry), world space. */
export function cordGeometry(points: readonly THREE.Vector3[], thick: number): THREE.BufferGeometry {
  const out: THREE.BufferGeometry[] = [];
  const e = new THREE.Euler();
  const q = new THREE.Quaternion();
  const mat = new THREE.Matrix4();
  const one = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const g = new THREE.BoxGeometry(a.distanceTo(b), thick, thick);
    e.set(
      0,
      -Math.atan2(b.z - a.z, b.x - a.x),
      Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)),
      "YXZ",
    );
    mat.compose(a.clone().add(b).multiplyScalar(0.5), q.setFromEuler(e), one);
    g.applyMatrix4(mat);
    out.push(g);
  }
  const merged = mergeGeometries(out);
  for (const g of out) g.dispose();
  return merged;
}

/**
 * Strings of bunting as two meshes in all: the cords, and every pennant with its colour in the vertices. The
 * strings hang still, so one merged mesh per kind is enough. Decoration: a click passes through, and it blocks
 * no tile.
 */
export function buntingMeshes(strings: readonly Bunting[], style: BuntingStyle = PARTY): THREE.Group {
  const cords: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[] = [];
  const tri = new THREE.Shape();
  const [half, drop] = style.pennant;
  tri.moveTo(-half, 0);
  tri.lineTo(half, 0);
  tri.lineTo(0, -drop);
  const flag = new THREE.ShapeGeometry(tri);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);

  for (const s of strings) {
    const start = new THREE.Vector3(...s.a);
    const end = new THREE.Vector3(...s.b);
    const len = start.distanceTo(end);
    const segs = Math.max(6, Math.round(len * 3));
    cords.push(
      cordGeometry(
        Array.from({ length: segs + 1 }, (_, i) => sagAt(start, end, s.sag, i / segs)),
        style.cord.thick,
      ),
    );
    // A pennant every `every` units, the colours in turn, hung from the string's yaw.
    const count = Math.max(2, Math.round(len / style.every));
    const yaw = Math.atan2(end.x - start.x, end.z - start.z);
    for (let i = 1; i < count; i++) {
      const g = flag.clone();
      const c = new THREE.Color(style.colours[i % style.colours.length]!);
      const colours = new Float32Array(g.attributes.position!.count * 3);
      for (let k = 0; k < colours.length; k += 3) colours.set([c.r, c.g, c.b], k);
      g.setAttribute("color", new THREE.BufferAttribute(colours, 3));
      m.compose(sagAt(start, end, s.sag, i / count), q.setFromEuler(e.set(0, yaw, 0)), one);
      g.applyMatrix4(m);
      flags.push(g);
    }
  }
  flag.dispose();
  const group = new THREE.Group();
  const cord = mergeGeometries(cords);
  const pennants = mergeGeometries(flags);
  for (const g of [...cords, ...flags]) g.dispose();

  if (cord) group.add(new THREE.Mesh(cord, toon(style.cord.colour)));
  if (pennants) {
    const mesh = new THREE.Mesh(
      pennants,
      new THREE.MeshToonMaterial({
        vertexColors: true,
        side: THREE.DoubleSide,
        gradientMap: toon("#fff").gradientMap,
      }),
    );
    mesh.castShadow = true;
    group.add(mesh);
  }
  for (const mesh of group.children) {
    mesh.userData.nopick = true;
    mesh.userData.noBlock = true;
  }
  return group;
}
