// bun web/scripts/zfight.ts [room ...] [--blocks] [--max=N] [--gap=G] [--json=file]: finds surfaces that z-fight, in every room, built headlessly.
//
// Two triangles z-fight when they face the camera, lie in (nearly) the same plane and overlap: the GPU can't tell which is
// in front, so each pixel picks one or the other, and the picks change with the camera (a flicker as you walk). Seen in
// the game as the striped back wall of the company house (two walls on one plane) and the fountain's water (level with
// the stone it fills). Gap is how far apart the two planes are, in world units along the normal: 0 is a certain fight;
// a few thousandths of a unit can fight too where the depth buffer is coarse (the desktop app's WebKit) or far away.
// Pieces of one mesh next to each other are not reported, nor faces that point down (the camera is always above).
import * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
// kit.ts records where each piece was made only while this is set, which is what lets the report name a file and line.
(globalThis as { __traceSrc?: boolean }).__traceSrc = true;
// Dynamic so that it runs after installHeadlessGlobals(); a static import would be hoisted above it.
const { buildSampleRoom, loadSampleWorld, SAMPLE_ROOMS } = await import("../src/render3d/perf/headless.ts");
await loadSampleWorld();

const args = process.argv.slice(2);
const flag = (n: string) => args.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const rooms = args.filter((a) => !a.startsWith("--"));
const MAX = Number(flag("max") ?? 25);
// Planes this close can fight (see the header). --gap overrides the default.
const GAP = Number(flag("gap") ?? 0.004);
// Gaps up to this count as exactly coplanar in the report and sort first. Larger gaps can still fight.
const COPLANAR_GAP = 0.0005;
// Size of the hash grid cells, in world units. A triangle is listed in every cell it touches, so cells about the size
// of a typical triangle keep each list short.
const CELL = 1.5;

interface Tri {
  a: THREE.Vector3;
  b: THREE.Vector3;
  c: THREE.Vector3;
  n: THREE.Vector3;
  area: number;
  mesh: THREE.Mesh;
  /** The facing(s) this triangle is drawn with: +1 its normal, -1 the opposite (a double-sided material has both). */
  sides: number[];
  min: THREE.Vector3;
  max: THREE.Vector3;
}

const label = (o: THREE.Object3D): string => {
  const path: string[] = [];
  for (let p: THREE.Object3D | null = o; p && path.length < 4; p = p.parent) {
    // A const, so the filter's callback below keeps the node's type; a let would lose the narrowing inside it.
    const node = p;
    const tags = Object.keys(node.userData).filter((k) => node.userData[k] === true || k === "actor");
    const n = node.name || (node as THREE.Mesh).geometry?.type?.replace("Geometry", "") || node.type;
    path.push(tags.length ? `${n}{${tags.join(",")}}` : n);
  }
  return path.join("<");
};

const matOf = (m: THREE.Mesh): THREE.Material =>
  (Array.isArray(m.material) ? m.material[0]! : m.material) as THREE.Material;
const describe = (m: THREE.Mesh): string => {
  const mat = matOf(m) as THREE.MeshBasicMaterial;
  const color = mat.color ? ` #${mat.color.getHexString()}` : "";
  const glass = mat.transparent ? " glass" : "";
  const texture = (mat as { map?: unknown }).map ? " tex" : "";
  const src = m.userData.src as string | undefined;
  const origin = src ? ` @ ${src}` : "";
  const kind = `${label(m)} ${mat.type.replace("Material", "")}`;
  return `${kind}${color}${glass}${texture}${origin}`;
};

/** The facings a material is drawn with: a double-sided one both ways, a back-only one the reverse. */
const facingsOf = (side: THREE.Side): number[] => {
  if (side === THREE.DoubleSide) return [1, -1];
  if (side === THREE.BackSide) return [-1];
  return [1];
};

function triangles(root: THREE.Object3D): Tri[] {
  root.updateMatrixWorld(true);
  const out: Tri[] = [];
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.InstancedMesh).isInstancedMesh || !m.visible) return;
    // A hidden ancestor hides the mesh too.
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) return;
    const g = m.geometry;
    const pos = g.getAttribute("position");
    if (!pos) return;
    const idx = g.index;
    const count = idx ? idx.count : pos.count;
    // A mirroring transform (negative determinant) reverses the winding, so the normal is flipped back below.
    const flip = m.matrixWorld.determinant() < 0;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const sides = facingsOf((mats[0] as THREE.Material).side);
    const vertex = (i: number) => {
      const index = idx ? idx.getX(i) : i;
      return new THREE.Vector3().fromBufferAttribute(pos, index).applyMatrix4(m.matrixWorld);
    };
    for (let i = 0; i + 2 < count; i += 3) {
      const a = vertex(i);
      const b = vertex(i + 1);
      const c = vertex(i + 2);
      // e1 and e2 are reused for every triangle, so the normal is copied out of them with clone().
      const n = e1.subVectors(b, a).cross(e2.subVectors(c, a));
      const area = n.length() / 2;
      if (area < 2e-5) continue;
      n.normalize();
      if (flip) n.negate();
      const min = new THREE.Vector3(
        Math.min(a.x, b.x, c.x),
        Math.min(a.y, b.y, c.y),
        Math.min(a.z, b.z, c.z),
      );
      const max = new THREE.Vector3(
        Math.max(a.x, b.x, c.x),
        Math.max(a.y, b.y, c.y),
        Math.max(a.z, b.z, c.z),
      );
      out.push({ a, b, c, n: n.clone(), area, mesh: m, sides, min, max });
    }
  });
  return out;
}

// Barycentric points across a triangle: its centre, and points near each corner and along the edges.
const SAMPLES: [number, number][] = [
  [1 / 3, 1 / 3],
  [0.6, 0.2],
  [0.2, 0.6],
  [0.2, 0.2],
  [0.45, 0.45],
  [0.08, 0.08],
  [0.84, 0.08],
  [0.08, 0.84],
];
const tmp = new THREE.Vector3();

/** What share of `s`'s sample points lie inside `t` (and on its plane, within `gap`). */
function inside(s: Tri, t: Tri, gap: number): number {
  const e0 = new THREE.Vector3().subVectors(t.b, t.a);
  const e1 = new THREE.Vector3().subVectors(t.c, t.a);
  const d00 = e0.dot(e0);
  const d01 = e0.dot(e1);
  const d11 = e1.dot(e1);
  const den = d00 * d11 - d01 * d01;
  // A zero-area target has no inside to test against.
  if (Math.abs(den) < 1e-12) return 0;
  let hit = 0;
  const q = new THREE.Vector3();
  for (const [u, v] of SAMPLES) {
    q.copy(s.a);
    q.addScaledVector(tmp.subVectors(s.b, s.a), u);
    q.addScaledVector(tmp.subVectors(s.c, s.a), v);
    const w = tmp.subVectors(q, t.a);
    if (Math.abs(w.dot(t.n)) > gap) continue;
    const d20 = w.dot(e0);
    const d21 = w.dot(e1);
    const bv = (d11 * d20 - d01 * d21) / den;
    const bw = (d00 * d21 - d01 * d20) / den;
    // Inside when both coordinates are non-negative and sum to at most 1. The 1e-6 slack counts a point on an edge as inside.
    if (bv >= -1e-6 && bw >= -1e-6 && bv + bw <= 1 + 1e-6) hit++;
  }
  return hit / SAMPLES.length;
}

interface Finding {
  key: string;
  a: string;
  b: string;
  gap: number;
  area: number;
  pairs: number;
  at: [number, number, number];
  facing: string;
}

function scan(tris: Tri[]): Finding[] {
  const cells = new Map<string, number[]>();
  const keyOf = (x: number, y: number, z: number) => `${x},${y},${z}`;
  tris.forEach((t, i) => {
    // Never visible from the camera (always above): faces that look down.
    if (t.sides.every((s) => t.n.y * s < -0.5)) return;
    const x0 = Math.floor((t.min.x - GAP) / CELL);
    const x1 = Math.floor((t.max.x + GAP) / CELL);
    const y0 = Math.floor((t.min.y - GAP) / CELL);
    const y1 = Math.floor((t.max.y + GAP) / CELL);
    const z0 = Math.floor((t.min.z - GAP) / CELL);
    const z1 = Math.floor((t.max.z + GAP) / CELL);
    // A huge triangle (the ground) would cover too many cells to index, so it is left out of the scan.
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 4000) return;
    for (let x = x0; x <= x1; x++) {
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          const k = keyOf(x, y, z);
          const l = cells.get(k);
          if (l) l.push(i);
          else cells.set(k, [i]);
        }
      }
    }
  });
  const seen = new Set<string>();
  const found = new Map<string, Finding>();
  for (const list of cells.values()) {
    for (let ai = 0; ai < list.length; ai++) {
      const A = tris[list[ai]!]!;
      for (let bi = ai + 1; bi < list.length; bi++) {
        const B = tris[list[bi]!]!;
        if (A.mesh === B.mesh) continue;
        const pk = `${list[ai]},${list[bi]}`;
        if (seen.has(pk)) continue;
        // Facing the same way on screen: some drawn orientation of one equals one of the other. 0.9995 is the cosine of
        // about 1.8 degrees, so normals that close count as the same facing.
        let same = false;
        for (const sa of A.sides) {
          for (const sb of B.sides) {
            if (A.n.dot(B.n) * sa * sb > 0.9995) same = true;
          }
        }
        if (!same) continue;
        // The boxes are apart on some axis by more than GAP, so the triangles cannot touch.
        const boxesApart =
          A.min.x > B.max.x + GAP ||
          B.min.x > A.max.x + GAP ||
          A.min.y > B.max.y + GAP ||
          B.min.y > A.max.y + GAP ||
          A.min.z > B.max.z + GAP ||
          B.min.z > A.max.z + GAP;
        if (boxesApart) continue;
        const gap = Math.abs(tmp.subVectors(B.a, A.a).dot(A.n));
        if (gap > GAP) continue;
        // A pair counts when at least two of the eight sample points (a fifth) land in the other triangle.
        const share = Math.max(inside(A, B, GAP), inside(B, A, GAP));
        if (share < 0.2) continue;
        seen.add(pk);
        const ka = describe(A.mesh);
        const kb = describe(B.mesh);
        const key = [ka, kb].sort().join("  |  ");
        const f = found.get(key);
        const area = Math.min(A.area, B.area) * share;
        if (f) {
          f.pairs++;
          f.area += area;
          f.gap = Math.min(f.gap, gap);
        } else {
          const c = new THREE.Vector3().addVectors(A.min, A.max).multiplyScalar(0.5);
          found.set(key, {
            key,
            a: ka,
            b: kb,
            gap,
            area,
            pairs: 1,
            at: [+c.x.toFixed(2), +c.y.toFixed(2), +c.z.toFixed(2)],
            facing: `${A.n.x.toFixed(2)},${A.n.y.toFixed(2)},${A.n.z.toFixed(2)}`,
          });
        }
      }
    }
  }
  return [...found.values()];
}

const scenarios: { name: string; id: string }[] = [
  ...Object.entries(SAMPLE_ROOMS).map(([name, id]) => ({ name, id })),
  { name: "office, grown, with decor", id: "office:2" },
];

// Coplanar-first, then by area, so the worst fights are at the top of each room's list.
const offPlane = (f: Finding) => f.gap > COPLANAR_GAP;

const all: Record<string, Finding[]> = {};
const picked = rooms.length
  ? scenarios.filter((x) => rooms.some((r) => x.name.startsWith(r) || x.id === r))
  : scenarios;
for (const sc of picked) {
  const t0 = performance.now();
  let tris: Tri[];
  try {
    // The sample world's clock is fixed, so every run builds the same room.
    const view = buildSampleRoom(sc.id);
    // --blocks: as the High tier draws it (the Voxel style swaps each smooth primitive for its block).
    if (args.includes("--blocks")) {
      const { blockify } = await import("../src/render3d/kit/blocky.ts");
      blockify(view.group);
    }
    tris = triangles(view.group);
  } catch (e) {
    console.log(`\n== ${sc.name}: could not build (${String(e).slice(0, 120)})`);
    continue;
  }
  const f = scan(tris).sort((x, y) => Number(offPlane(x)) - Number(offPlane(y)) || y.area - x.area);
  all[sc.name] = f;
  const sure = f.filter((x) => x.gap <= COPLANAR_GAP);
  const ms = (performance.now() - t0).toFixed(0);
  console.log(
    `\n== ${sc.name}: ${tris.length} triangles · ${f.length} kinds of overlap (${sure.length} exactly coplanar) · ${ms} ms`,
  );
  for (const x of f.slice(0, MAX)) {
    const at = x.at.join(",");
    console.log(
      `  gap ${x.gap.toFixed(4)} area ${x.area.toFixed(2)} ×${x.pairs} at ${at} facing ${x.facing}\n    ${x.a}\n    ${x.b}`,
    );
  }
}
const out = flag("json");
if (out) await Bun.write(out, JSON.stringify(all, null, 1));
// The net client the rooms import keeps retrying a server that isn't there.
process.exit(0);
process.exit(0);
