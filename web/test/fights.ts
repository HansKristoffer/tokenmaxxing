/**
 * Where two surfaces of different paint lie on one plane and face the same way: a GPU cannot say which is in front, and
 * they flicker as the camera moves (z-fighting), unless their ranks do (`engine/front.ts`). Worked out from the models, so
 * nobody has to be looking.
 */
import * as THREE from "three";
import { SAME_RANK } from "../src/render3d/engine/front.ts";

/** Nearer than this (in world units) two surfaces are one to a depth buffer, across a room or a street. */
const NEAR = 0.0005;
/** What stands this close in front of both hides them. */
const HIDDEN = 0.2;
/** Higher than this, one sees the underside of things. */
const OVERHEAD = 1.2;

export interface Fight {
  /** The overlap, in square centimetres, and how far apart the two are, in millimetres. */
  cm2: number;
  mm: number;
  at: [number, number, number];
  normal: [number, number, number];
  a: string;
  b: string;
}

interface Tri {
  mesh: number;
  paint: string;
  rank: number;
  d: number;
  n: THREE.Vector3;
  p: [THREE.Vector3, THREE.Vector3, THREE.Vector3];
}
type Flat = readonly [number, number];

const nameOf = (o: THREE.Object3D): string => {
  const names: string[] = [];
  for (let a: THREE.Object3D | null = o; a; a = a.parent) if (a.name) names.push(a.name);
  return names.slice(0, 3).join(" < ") || "?";
};

/** The part of `poly` on the left of the line from `p` to `q`. */
function cut(poly: Flat[], p: Flat, q: Flat): Flat[] {
  const side = ([x, y]: Flat) => (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]);
  const out: Flat[] = [];
  poly.forEach((s, i) => {
    const e = poly[(i + 1) % poly.length]!;
    const [ds, de] = [side(s), side(e)];
    if (ds >= 0) out.push(s);
    if (ds >= 0 !== de >= 0) {
      const k = ds / (ds - de);
      out.push([s[0] + (e[0] - s[0]) * k, s[1] + (e[1] - s[1]) * k]);
    }
  });
  return out;
}
const areaOf = (poly: readonly Flat[]): number =>
  Math.abs(
    poly.reduce((s, [x, y], i) => {
      const [u, v] = poly[(i + 1) % poly.length]!;
      return s + x * v - u * y;
    }, 0),
  ) / 2;

/** Every such place under `root` that shows, no smaller than `least` cm² for a pair of pieces, the biggest first. */
export function fights(root: THREE.Object3D, least = 20): Fight[] {
  root.updateMatrixWorld(true);
  const meshes: THREE.Mesh[] = [];
  const walk = (o: THREE.Object3D): void => {
    if (!o.visible || o.userData.grass || o.name === "ground") return;
    const m = o as THREE.Mesh;
    const isPlain = m.isMesh && !(m as THREE.InstancedMesh).isInstancedMesh && !Array.isArray(m.material);
    if (isPlain && m.geometry.getAttribute("position")) meshes.push(m);
    for (const c of o.children) walk(c);
  };
  walk(root);

  const planes = new Map<string, Tri[]>();
  const [ab, ac] = [new THREE.Vector3(), new THREE.Vector3()];
  meshes.forEach((m, mesh) => {
    const mat = m.material as THREE.MeshToonMaterial;
    if (!mat.visible || mat.polygonOffset || (mat.transparent && !mat.depthWrite)) return;
    const { index } = m.geometry;
    const place = m.geometry.getAttribute("position");
    const colors = mat.vertexColors ? m.geometry.getAttribute("color") : null;
    const middles = m.geometry.getAttribute("seeAt");
    const isRanked = ((mat.userData.patches as string[] | undefined) ?? []).includes("front");
    const flat = `${mat.color?.getHexString() ?? "?"}${mat.map ? `+${mat.map.id}` : ""}`;
    const turned = m.matrixWorld.determinant() < 0;
    const corner = (i: number) =>
      new THREE.Vector3().fromBufferAttribute(place, i).applyMatrix4(m.matrixWorld);
    for (let i = 0; i < (index?.count ?? place.count); i += 3) {
      const [i0, j, k] = [0, 1, 2].map((o) => index?.getX(i + o) ?? i + o) as [number, number, number];
      const p: Tri["p"] = turned ? [corner(i0), corner(k), corner(j)] : [corner(i0), corner(j), corner(k)];
      const n = new THREE.Vector3().crossVectors(ab.subVectors(p[1], p[0]), ac.subVectors(p[2], p[0]));
      const area = n.length() / 2;
      // Nobody sees a crumb, nor what faces down, unless it is over their head.
      if (area < 0.0004) continue;
      n.multiplyScalar(0.5 / area);
      if (n.y < -0.8 && p[0].y < OVERHEAD) continue;
      let own = colors
        ? [colors.getX(i0), colors.getY(i0), colors.getZ(i0)].map((c) => Math.round(c * 60)).join(".")
        : "";
      // Two pieces with a picture each may share the sheet it is on.
      if (mat.map && middles) own += `@${middles.getX(i0).toFixed(2)},${middles.getZ(i0).toFixed(2)}`;
      const rank = isRanked && middles ? Math.max(0, middles.getW(i0) - 2) : 0;
      const t: Tri = { mesh, paint: `${flat}${own && `/${own}`}`, rank, d: n.dot(p[0]), n, p };
      const way = [n.x, n.y, n.z].map((c) => Math.round(c * 100)).join();
      const slot = Math.floor(t.d / (NEAR * 3));
      for (const s of [slot, slot + 1]) {
        const key = `${way}|${s}`;
        const list = planes.get(key);
        if (list) list.push(t);
        else planes.set(key, [t]);
      }
    }
  });

  const pairs = new Map<
    string,
    Fight & { big: number; spots: Tri[]; ids: [number, number]; ways: THREE.Vector3[] }
  >();
  const done = new Set<string>();
  const ids = new Map<Tri, number>();
  const idOf = (t: Tri) => ids.get(t) ?? (ids.set(t, ids.size), ids.size - 1);
  for (const list of planes.values()) {
    if (list.length < 2 || new Set(list.map((t) => t.paint)).size < 2) continue;
    const n = list[0]!.n;
    const u = new THREE.Vector3()
      .crossVectors(Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0), n)
      .normalize();
    const v = new THREE.Vector3().crossVectors(n, u);
    const flats = list
      .map((t) => {
        const f = t.p.map((q): Flat => [q.dot(u), q.dot(v)]);
        const [xs, ys] = [f.map(([x]) => x), f.map(([, y]) => y)];
        return { t, f, x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
      })
      .sort((p, q) => p.x0 - q.x0);
    for (let i = 0; i < flats.length; i++)
      for (let j = i + 1; j < flats.length && flats[j]!.x0 < flats[i]!.x1; j++) {
        const [p, q] = [flats[i]!, flats[j]!];
        if (Math.abs(p.t.rank - q.t.rank) > SAME_RANK) continue;
        if (p.t.paint === q.t.paint || q.y0 >= p.y1 || q.y1 <= p.y0) continue;
        const apart = Math.abs(p.t.d - q.t.d);
        if (apart > NEAR) continue;
        let poly = p.f;
        for (let k = 0; k < 3 && poly.length; k++) poly = cut(poly, q.f[k]!, q.f[(k + 1) % 3]!);
        const s = poly.length > 2 ? areaOf(poly) : 0;
        if (s < 0.0003) continue;
        const [one, two] = [idOf(p.t), idOf(q.t)].sort((x, y) => x - y);
        if (done.has(`${one}|${two}`)) continue;
        done.add(`${one}|${two}`);
        const [first, second] = p.t.mesh <= q.t.mesh ? [p.t, q.t] : [q.t, p.t];
        const key = `${first.mesh}|${second.mesh}|${first.mesh === second.mesh ? [first.paint, second.paint].sort() : ""}`;
        const [mx, my] = poly.reduce(([x, y], [a, b]) => [x + a / poly.length, y + b / poly.length], [0, 0]);
        const spot = new THREE.Vector3()
          .addScaledVector(u, mx)
          .addScaledVector(v, my)
          .addScaledVector(p.t.n, p.t.d);
        const e = pairs.get(key) ?? {
          cm2: 0,
          mm: 0,
          big: 0,
          at: [0, 0, 0],
          normal: [0, 0, 0],
          a: `${nameOf(meshes[first.mesh]!)} #${first.paint}`,
          b: `${nameOf(meshes[second.mesh]!)} #${second.paint}`,
          spots: [],
          ways: [],
          ids: [first.mesh, second.mesh],
        };
        e.cm2 += s * 1e4;
        if (e.ways.length < 6) e.ways.push(spot, p.t.n);
        if (s > e.big)
          Object.assign(e, { big: s, mm: apart * 1000, at: spot.toArray(), normal: p.t.n.toArray() });
        pairs.set(key, e);
      }
  }

  // Not what something else covers: only what shows can flicker.
  const balls = meshes.map((m) => {
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
    return m.geometry.boundingSphere!.clone().applyMatrix4(m.matrixWorld);
  });
  const ray = new THREE.Raycaster();
  ray.layers.enableAll();
  const isHidden = (e: { ways: THREE.Vector3[]; ids: [number, number] }): boolean => {
    for (let i = 0; i < e.ways.length; i += 2) {
      const [from, way] = [e.ways[i]!, e.ways[i + 1]!];
      const by = meshes.filter(
        (_, k) => !e.ids.includes(k) && balls[k]!.center.distanceTo(from) < balls[k]!.radius + HIDDEN,
      );
      // Something's front between here and a hand's breadth away, or its back: then this is inside it.
      ray.near = 0;
      ray.far = HIDDEN - 0.002;
      ray.set(from.clone().addScaledVector(way, HIDDEN), way.clone().negate());
      if (ray.intersectObjects(by, false).length) continue;
      ray.set(from.clone().addScaledVector(way, 0.002), way);
      ray.far = 4;
      const met = ray.intersectObjects(by, false)[0];
      const isInside =
        met?.face && met.face.normal.clone().transformDirection(met.object.matrixWorld).dot(way) > 0.01;
      if (!isInside) return false;
    }
    return true;
  };
  return [...pairs.values()]
    .filter((e) => e.cm2 >= least && !isHidden(e))
    .map(({ cm2, mm, at, normal, a, b }) => ({ cm2: Math.round(cm2), mm, at, normal, a, b }))
    .sort((p, q) => q.cm2 - p.cm2);
}
