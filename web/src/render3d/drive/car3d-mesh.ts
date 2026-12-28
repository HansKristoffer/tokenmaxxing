/** From loose coloured triangles to a geometry: where each corner is on the car's sheet, and how the light falls on it. */
import * as THREE from "three";
import type { P2 } from "../../art/car-lines.ts";
import { ROOFED } from "../town/snow3d.ts";
import type { Sheet } from "./car3d-sheet.ts";

export type P3 = [number, number, number];

export interface Facet {
  /** Tiles, wound counter-clockwise seen from outside. */
  p: [P3, P3, P3];
  color: string;
  region: string;
  uv: [P2, P2, P2];
  /** What it mirrors (`car3d-paint.ts`). */
  shine: number;
  /** In the cabin, or its glass: it is not snowed on (`town/snow3d.ts`). */
  roofed: boolean;
  /** The shading never runs smooth from one patch into another. */
  patch: number;
  /** How much it says in the shading of its corners: a panel meant to be flat outweighs the rounding beside it. */
  weight: number;
  /** Laid on another facet: whose shading it takes, and where its corners lie on it. */
  on?: { facet: Facet; at: [P3, P3, P3] };
}

/** Facets that meet at less than this (radians) are one curve, at more an edge. */
const CREASE = 0.72;
/** Corners this near are the same one, parts of a tile; and one number for where a corner is and of which patch. */
const SAME = 2500;
const whole = (k: number) => Math.round(k * SAME) + 8192;
const keyOf = (patch: number, [x, y, z]: P3): number =>
  ((patch * 16384 + whole(x)) * 16384 + whole(y)) * 16384 + whole(z);

export function geometryOf(facets: readonly Facet[], sheet: Sheet, crease = CREASE): THREE.BufferGeometry {
  const corners = facets.length * 3;
  const position = new Float32Array(corners * 3);
  const normal = new Float32Array(corners * 3);
  const color = new Float32Array(corners * 3);
  const uv = new Float32Array(corners * 2);
  const shine = new Float32Array(corners);
  const roofed = new Float32Array(corners);
  const paint = new THREE.Color();
  /** Each facet's own normal, and how big it is: where several meet the big ones count for more. */
  const facing = new Float64Array(corners);
  const size = new Float64Array(facets.length);
  const place = new Map<Facet, number>();
  const meet = new Map<number, number[]>();
  const round: number[][] = [];
  facets.forEach((f, i) => {
    place.set(f, i);
    const [a, b, c] = f.p;
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(x, y, z) || 1;
    facing[i * 3] = x / l;
    facing[i * 3 + 1] = y / l;
    facing[i * 3 + 2] = z / l;
    size[i] = l * f.weight;
    paint.set(f.color);
    for (let k = 0; k < 3; k++) {
      const v = i * 3 + k;
      const p = f.p[k]!;
      position.set(p, v * 3);
      paint.toArray(color, v * 3);
      uv.set(sheet.uv(f.region, f.uv[k]!), v * 2);
      shine[v] = f.shine;
      roofed[v] = f.roofed ? 1 : 0;
      const key = keyOf(f.patch, p);
      let list = meet.get(key);
      if (!list) {
        list = [];
        meet.set(key, list);
      }
      list.push(i);
      round.push(list);
    }
  });
  const cos = Math.cos(crease);
  const put = (v: number, x: number, y: number, z: number) => {
    const l = Math.hypot(x, y, z) || 1;
    normal[v * 3] = x / l;
    normal[v * 3 + 1] = y / l;
    normal[v * 3 + 2] = z / l;
  };
  for (let v = 0; v < corners; v++) {
    const i = Math.floor(v / 3) * 3;
    if (facets[i / 3]!.on) continue;
    const [nx, ny, nz] = [facing[i]!, facing[i + 1]!, facing[i + 2]!];
    let [x, y, z] = [0, 0, 0];
    for (const j of round[v]!) {
      const [mx, my, mz] = [facing[j * 3]!, facing[j * 3 + 1]!, facing[j * 3 + 2]!];
      if (nx * mx + ny * my + nz * mz <= cos) continue;
      x += mx * size[j]!;
      y += my * size[j]!;
      z += mz * size[j]!;
    }
    put(v, x, y, z);
  }
  facets.forEach(({ on }, i) => {
    if (!on) return;
    const under = on.facet.on ? undefined : place.get(on.facet);
    for (let k = 0; k < 3; k++) {
      let [x, y, z] = [facing[i * 3]!, facing[i * 3 + 1]!, facing[i * 3 + 2]!];
      if (under !== undefined) {
        const w = on.at[k]!;
        const mix = (axis: number) => {
          let n = 0;
          for (let q = 0; q < 3; q++) n += normal[(under * 3 + q) * 3 + axis]! * w[q]!;
          return n;
        };
        // Laid on the other flank, which is the same skin mirrored, it is mirrored too.
        const side = mix(2);
        [x, y, z] = [mix(0), mix(1), side * z < 0 ? -side : side];
      }
      put(i * 3 + k, x, y, z);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  g.setAttribute("color", new THREE.BufferAttribute(color, 3));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("shine", new THREE.BufferAttribute(shine, 1));
  g.setAttribute(ROOFED, new THREE.BufferAttribute(roofed, 1));
  return g;
}

/** Just where the facets are: a lamp burning needs no shading. */
export function outlineOf(facets: readonly Facet[]): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(
      facets.flatMap((f) => f.p.flat()),
      3,
    ),
  );
  return g;
}

/** A block with its edges cut at a slant, plain where `r` is nothing. */
export function slab(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const cut = Math.min(r, w / 2.2, h / 2.2, d / 2.2);
  if (cut < 0.003) return new THREE.BoxGeometry(w, h, d);
  const half = [w / 2, h / 2, d / 2] as const;
  const out: number[] = [];
  /** The corner at `s` (signs) as the face across `axis` has it. */
  const corner = (s: P3, axis: number): P3 => {
    const reach = (i: 0 | 1 | 2) => s[i] * (half[i] - (i === axis ? 0 : cut));
    return [reach(0), reach(1), reach(2)];
  };
  const signs = (axis: number, value: number, p: number, q: number): P3 => {
    const s: P3 = [0, 0, 0];
    s[axis] = value;
    s[(axis + 1) % 3] = p;
    s[(axis + 2) % 3] = q;
    return s;
  };
  const [u, v, n] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const tri = (a: P3, b: P3, c: P3) => {
    n.crossVectors(
      u.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]),
      v.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]),
    );
    const outward = n.x * (a[0] + b[0] + c[0]) + n.y * (a[1] + b[1] + c[1]) + n.z * (a[2] + b[2] + c[2]) >= 0;
    out.push(...a, ...(outward ? b : c), ...(outward ? c : b));
  };
  const quad = (a: P3, b: P3, c: P3, e: P3) => {
    tri(a, b, c);
    tri(a, c, e);
  };
  for (const axis of [0, 1, 2]) {
    for (const s of [1, -1]) {
      const face = (p: number, q: number) => corner(signs(axis, s, p, q), axis);
      quad(face(1, 1), face(-1, 1), face(-1, -1), face(1, -1));
      // The strip along the edge between this face and the next one round.
      for (const t of [1, -1]) {
        const edge = (on: number, k: number) => corner(signs(axis, s, t, k), on);
        const next = (axis + 1) % 3;
        quad(edge(axis, 1), edge(axis, -1), edge(next, -1), edge(next, 1));
      }
    }
  }
  for (const x of [1, -1])
    for (const y of [1, -1])
      for (const z of [1, -1]) tri(corner([x, y, z], 0), corner([x, y, z], 1), corner([x, y, z], 2));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return g;
}

// MARK: flat sums

export function area(p: readonly P2[]): number {
  let twice = 0;
  p.forEach(([x, y], i) => {
    const [u, v] = p[(i + 1) % p.length]!;
    twice += x * v - u * y;
  });
  return Math.abs(twice) < 1e-6 ? 0 : twice / 2;
}

/** How much of each corner of triangle `t` there is in a point, or null where the triangle is a line. */
export function shares(t: readonly P2[], [x, y]: P2): P3 | null {
  const [a, b, c] = t as [P2, P2, P2];
  const d = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
  if (Math.abs(d) < 1e-7) return null;
  const u = ((b[1] - c[1]) * (x - c[0]) + (c[0] - b[0]) * (y - c[1])) / d;
  const v = ((c[1] - a[1]) * (x - c[0]) + (a[0] - c[0]) * (y - c[1])) / d;
  return [u, v, 1 - u - v];
}

/** What of `shape` (convex) lies inside triangle `t`. */
export function inside(shape: readonly P2[], t: readonly P2[]): P2[] {
  const sign = area(t) > 0 ? 1 : -1;
  let out = [...shape];
  for (let i = 0; i < 3 && out.length; i++) {
    const [a, b] = [t[i]!, t[(i + 1) % 3]!];
    const side = (p: P2) => sign * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
    const next: P2[] = [];
    out.forEach((p, k) => {
      const q = out[(k + 1) % out.length]!;
      const [sp, sq] = [side(p), side(q)];
      if (sp >= 0) next.push(p);
      if (sp >= 0 === sq >= 0) return;
      const f = sp / (sp - sq);
      next.push([p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]);
    });
    out = next;
  }
  return out.length >= 3 && area(out) !== 0 ? out : [];
}

/** A flat shape cut into triangles. */
export const triangles = (shape: readonly P2[], holes: readonly (readonly P2[])[] = []): number[][] =>
  THREE.ShapeUtils.triangulateShape(
    shape.map(([x, y]) => new THREE.Vector2(x, y)),
    holes.map((h) => h.map(([x, y]) => new THREE.Vector2(x, y))),
  );
