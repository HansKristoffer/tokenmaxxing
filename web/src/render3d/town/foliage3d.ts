/**
 * Trees, bushes and hedges on High and Ultra: a trunk that forks into boughs, a dark heart, and a coat of leaves
 * laid over it like shingles. Each kind is modelled once or twice and instanced over the town; the shader turns each
 * tree its own way through the year, a leaf at a time, and moves it in the wind.
 *
 * Builders put down a marker (`plant`), wherever they are in a model; `growPlants` finds them all once the town
 * stands and draws them in a few instanced meshes per patch of ground.
 */

import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { FLAT_FRAGMENT, FLAT_VERTEX, flatMaterial } from "../engine/flatlit.ts";
import { seeded, toon } from "../kit/kit.ts";
import { STATIC_LAYER } from "../perf/bake.ts";

export type PlantKind =
  | "beech"
  | "oak"
  | "birch"
  | "cherry"
  | "apple"
  | "spruce"
  | "bush"
  | "bloom"
  | "hedge"
  /** A long clipped hedge, a unit at a time: a solid body under one sparse coat, where a whole street of it is wanted. */
  | "clipped"
  /** A flower bed a tile wide, and a window box's worth, half a unit long. */
  | "bed"
  | "sill";

interface PlantMark {
  kind: PlantKind;
  seed: number;
  size: number;
}

/** A plant to be drawn where this object ends up. `size` scales its model. */
export function plant(kind: PlantKind, seed: number, size = 1): THREE.Object3D {
  const o = new THREE.Object3D();
  o.userData.plant = { kind, seed, size } satisfies PlantMark;
  o.scale.setScalar(size);
  return o;
}

/** What each kind is painted with: shade, body and lit tip of a leaf, spring's colour, its bark. */
interface Paint {
  tones: [string, string, string];
  fresh: string;
  bloom?: [string, string];
  bark: string;
  barkMark?: string;
  /** Which of the autumn colours it turns: weights for yellow, orange, red; null for an evergreen. */
  turns: [number, number, number] | null;
  thin: number;
}
const PAINT: Record<PlantKind, Paint> = {
  beech: {
    tones: ["#2b5638", "#547c42", "#b9c578"],
    fresh: "#a3c65a",
    bark: "#7d6a58",
    turns: [0.35, 0.5, 0.15],
    thin: 0.5,
  },
  oak: {
    tones: ["#254a34", "#466c3c", "#a0b068"],
    fresh: "#93b350",
    bark: "#5f4a3a",
    turns: [0.5, 0.4, 0.1],
    thin: 0.4,
  },
  birch: {
    tones: ["#44693f", "#77964e", "#ccd48a"],
    fresh: "#b9d268",
    bark: "#e6e1d6",
    barkMark: "#3a3431",
    turns: [0.9, 0.1, 0],
    thin: 0.7,
  },
  cherry: {
    tones: ["#355c38", "#5a8243", "#a0b161"],
    fresh: "#a8bf60",
    bloom: ["#f08fb8", "#fbd3e2"],
    bark: "#6b4540",
    turns: [0.05, 0.35, 0.6],
    thin: 0.55,
  },
  apple: {
    tones: ["#325b3a", "#5a8445", "#a6b567"],
    fresh: "#a9c260",
    bloom: ["#f3d5dc", "#fffaf5"],
    bark: "#6e5644",
    turns: [0.45, 0.25, 0.3],
    thin: 0.5,
  },
  spruce: {
    tones: ["#173a33", "#2a5546", "#668a6a"],
    fresh: "#74a06c",
    bark: "#54402f",
    turns: null,
    thin: 0.12,
  },
  bush: {
    tones: ["#2b5736", "#4b7a40", "#94a95c"],
    fresh: "#93b356",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.3,
  },
  bloom: {
    tones: ["#2a5438", "#466f44", "#839a5c"],
    fresh: "#89a657",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.3,
  },
  bed: {
    tones: ["#2d5a39", "#4b7c46", "#90a862"],
    fresh: "#93b35c",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.35,
  },
  sill: {
    tones: ["#2d5a39", "#4d7f47", "#93ab63"],
    fresh: "#93b35c",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.35,
  },
  hedge: {
    tones: ["#275033", "#426c3a", "#87994f"],
    fresh: "#8aa853",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.22,
  },
  clipped: {
    tones: ["#275033", "#426c3a", "#8b9d50"],
    fresh: "#8aa853",
    bark: "#5e4a3a",
    turns: null,
    thin: 0.22,
  },
};
const AUTUMN = ["#eab437", "#e07a2c", "#c23a2b"];
/** A flowering bush's flowers, one kind to a bush. */
const FLOWERS = ["#e8588f", "#f6f0ea", "#d84a4a", "#8f86e0", "#f2b04a"];

/** Parts of a plant's mesh, as its `part` attribute says. */
const LEAF = 0;
const HEART = 1;
const BARK = 2;
const PETAL = 3;

/** Builds one model: `solid` triangles (wood, heart) come first, then the leaves in random order. */
class Shaper {
  private readonly pos: number[] = [];
  private readonly nor: number[] = [];
  private readonly leaf: number[] = [];
  private readonly part: number[] = [];
  private readonly index: number[] = [];
  private readonly slips: number[][] = [];
  tall = 1;

  constructor(readonly rnd: () => number) {}

  private put(
    p: THREE.Vector3,
    n: THREE.Vector3,
    c: THREE.Vector3,
    r: number,
    part: number,
    deep: number,
  ): number {
    this.pos.push(p.x, p.y, p.z);
    this.nor.push(n.x, n.y, n.z);
    this.leaf.push(c.x, c.y, c.z, r);
    this.part.push(part, deep);
    return this.pos.length / 3 - 1;
  }

  /** A tapering limb through `pts`, `r0` thick at its foot and `r1` at its end. */
  limb(pts: THREE.Vector3[], r0: number, r1: number, sides: number, flare = 0): void {
    const curve = pts.length > 2 ? new THREE.CatmullRomCurve3(pts) : new THREE.LineCurve3(pts[0]!, pts[1]!);
    const segs = Math.max(1, (pts.length - 1) * 2);
    const side = new THREE.Vector3();
    const up = new THREE.Vector3();
    const rows: number[][] = [];
    for (let i = 0; i <= segs; i++) {
      const f = i / segs;
      const at = curve.getPoint(f);
      const dir = curve.getTangent(f).normalize();
      side.set(1, 0, 0).cross(dir);
      if (side.lengthSq() < 0.01) side.set(0, 0, 1).cross(dir);
      side.normalize();
      up.crossVectors(dir, side);
      const r = r0 + (r1 - r0) * f + flare * Math.max(0, 1 - f * 5) ** 2;
      const row: number[] = [];
      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        // Roots: the foot spreads in lobes.
        const lobed = r * (1 + (flare > 0 ? 0.28 * Math.max(0, 1 - f * 5) * Math.cos(a * 3 + 0.4) : 0));
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        row.push(this.put(at.clone().addScaledVector(n, lobed), n, at, k / sides, BARK, f));
      }
      rows.push(row);
    }
    for (let i = 0; i < segs; i++)
      for (let k = 0; k < sides; k++) {
        const [a, b] = [rows[i]![k]!, rows[i]![(k + 1) % sides]!];
        const [c, d] = [rows[i + 1]![k]!, rows[i + 1]![(k + 1) % sides]!];
        this.index.push(a, b, c, b, d, c);
      }
  }

  /**
   * A dark lump of the crown's inside, so no daylight shows between the leaves; a box for a clipped hedge. `lit` is how
   * light it is at a height in it (-1 to 1), where the coat is too thin to hide it.
   */
  heart(
    c: THREE.Vector3,
    r: THREE.Vector3,
    box = false,
    lit: (y: number, up: number) => number = () => 0,
  ): void {
    const g = box ? new THREE.BoxGeometry(2, 2, 2).toNonIndexed() : new THREE.IcosahedronGeometry(1, 1);
    const p = g.getAttribute("position");
    const flat = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) {
      const at = new THREE.Vector3().fromBufferAttribute(p, i);
      const n = box ? new THREE.Vector3().fromBufferAttribute(flat, i) : at.clone().normalize();
      const deep = lit(at.y, n.y);
      this.index.push(this.put(at.multiply(r).add(c), n, c, 0.5, HEART, deep));
    }
    g.dispose();
  }

  /**
   * One leaf: a slip `long` by `wide` at `at`, lying along the crown's skin (`out`) with its tip towards `tip`,
   * lifted off it by `lift`.
   */
  slip(
    at: THREE.Vector3,
    out: THREE.Vector3,
    tip: THREE.Vector3,
    long: number,
    wide: number,
    deep: number,
    part = LEAF,
  ): void {
    const along = tip.clone().addScaledVector(out, -tip.dot(out)).normalize();
    const lift = 0.15 + this.rnd() * 0.55;
    along.addScaledVector(out, lift).normalize();
    const across = new THREE.Vector3().crossVectors(along, out).normalize();
    across.addScaledVector(out, (this.rnd() - 0.5) * 0.7).normalize();
    const r = this.rnd();
    const v = (l: number, w: number) =>
      at
        .clone()
        .addScaledVector(along, l * long)
        .addScaledVector(across, w * wide);
    const from = this.pos.length / 3;
    // A pointed leaf, widest a third of the way up: four corners, two triangles.
    this.put(v(-0.45, 0), out, at, r, part, deep);
    this.put(v(-0.02, 0.5), out, at, r, part, deep);
    this.put(v(0.55, 0), out, at, r, part, deep);
    this.put(v(-0.02, -0.5), out, at, r, part, deep);
    this.slips.push([from, from + 1, from + 2, from, from + 2, from + 3]);
  }

  /** Lays `n` leaves over the outside of `lobes`. */
  coat(
    lobes: { c: THREE.Vector3; r: THREE.Vector3 }[],
    n: number,
    long: number,
    wide: number,
    droop: number,
  ): void {
    const mid = lobes.reduce((a, l) => a.addScaledVector(l.c, 1 / lobes.length), new THREE.Vector3());
    const [lo, hi] = [
      Math.min(...lobes.map((l) => l.c.y - l.r.y)),
      Math.max(...lobes.map((l) => l.c.y + l.r.y)),
    ];
    const area = lobes.map((l) => l.r.x * l.r.y + l.r.y * l.r.z + l.r.x * l.r.z);
    const total = area.reduce((a, b) => a + b, 0);
    let made = 0;
    for (let tries = 0; made < n && tries < n * 9; tries++) {
      let pick = this.rnd() * total;
      let k = 0;
      while (k < lobes.length - 1 && pick > area[k]!) pick -= area[k++]!;
      const l = lobes[k]!;
      const y = this.rnd() * 1.72 - 0.72;
      const a = this.rnd() * Math.PI * 2;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const d = new THREE.Vector3(Math.cos(a) * flat, y, Math.sin(a) * flat);
      const depth = this.rnd() ** 2;
      const at = d
        .clone()
        .multiply(l.r)
        .multiplyScalar(1.02 - depth * 0.22)
        .add(l.c);
      // Not inside another lobe; and darker the nearer to one, so the crown reads as clumps.
      let gap = 9;
      for (const o of lobes) if (o !== l) gap = Math.min(gap, at.clone().sub(o.c).divide(o.r).length());
      if (gap < 0.9) continue;
      const crease = Math.min(1, Math.max(0, (1.32 - gap) / 0.42));
      const out = d.clone().divide(l.r).normalize();
      // The light reads the whole crown's roundness first, each lobe's second.
      const round = at.clone().sub(mid).normalize();
      out.lerp(round, 0.58).normalize();
      const tip = new THREE.Vector3(this.rnd() - 0.5, -droop, this.rnd() - 0.5).addScaledVector(round, 0.35);
      const size = 0.78 + this.rnd() * 0.5;
      const low = (at.y - lo) / Math.max(0.01, hi - lo);
      // A clump is lit on its top and dark underneath, whatever its place in the crown.
      const under = Math.min(1, Math.max(0, (d.y + 0.62) / 1.15));
      const open = (0.45 + 0.55 * low) * (0.38 + 0.62 * under) * (1 - depth * 0.5) * (1 - crease * 0.5);
      this.slip(at, out, tip, long * size, wide * size, open);
      made++;
    }
  }

  build(): PlantModel {
    const g = new THREE.BufferGeometry();
    // Any share of the leaves is an even thinning of all of them.
    for (let i = this.slips.length - 1; i > 0; i--) {
      const j = Math.floor(this.rnd() * (i + 1));
      [this.slips[i], this.slips[j]] = [this.slips[j]!, this.slips[i]!];
    }
    const solid = this.index.length;
    const all = this.index;
    for (const s of this.slips) all.push(...s);
    g.setIndex(all);
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute("leaf", new THREE.Float32BufferAttribute(this.leaf, 4));
    g.setAttribute("part", new THREE.Float32BufferAttribute(this.part, 2));
    g.computeBoundingBox();
    g.computeBoundingSphere();
    return { geometry: g, solid, leaves: this.slips.length, tall: this.tall };
  }
}

interface PlantModel {
  geometry: THREE.BufferGeometry;
  /** Indices that are always drawn (wood and heart); the leaves follow. */
  solid: number;
  leaves: number;
  tall: number;
}

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

interface TreeShape {
  /** Height of the fork, the crown's reach, its height, how many boughs. */
  fork: number;
  reach: number;
  rise: number;
  boughs: number;
  lobe: number;
  trunk: number;
  leaves: number;
  long: number;
  wide: number;
  droop: number;
  flat: number;
}
const SHAPES: Record<"beech" | "oak" | "birch" | "cherry" | "apple", TreeShape> = {
  beech: {
    fork: 0.78,
    reach: 0.5,
    rise: 0.62,
    boughs: 5,
    lobe: 0.5,
    trunk: 0.085,
    leaves: 3100,
    long: 0.112,
    wide: 0.072,
    droop: 0.9,
    flat: 0.86,
  },
  oak: {
    fork: 1.05,
    reach: 0.98,
    rise: 0.85,
    boughs: 7,
    lobe: 0.72,
    trunk: 0.17,
    leaves: 5600,
    long: 0.133,
    wide: 0.088,
    droop: 0.7,
    flat: 0.8,
  },
  birch: {
    fork: 1.0,
    reach: 0.36,
    rise: 0.98,
    boughs: 6,
    lobe: 0.4,
    trunk: 0.06,
    leaves: 2500,
    long: 0.098,
    wide: 0.056,
    droop: 1.8,
    flat: 1.12,
  },
  cherry: {
    fork: 0.66,
    reach: 0.6,
    rise: 0.46,
    boughs: 5,
    lobe: 0.46,
    trunk: 0.09,
    leaves: 2800,
    long: 0.105,
    wide: 0.07,
    droop: 0.8,
    flat: 0.8,
  },
  apple: {
    fork: 0.6,
    reach: 0.52,
    rise: 0.46,
    boughs: 5,
    lobe: 0.46,
    trunk: 0.085,
    leaves: 2600,
    long: 0.105,
    wide: 0.072,
    droop: 0.8,
    flat: 0.86,
  },
};

function broadleaf(shape: TreeShape, seed: number, bare: boolean): PlantModel {
  const rnd = seeded(seed);
  const s = new Shaper(rnd);
  const lean = v3((rnd() - 0.5) * 0.16, shape.fork, (rnd() - 0.5) * 0.16);
  const knee = v3((rnd() - 0.5) * 0.12, shape.fork * 0.5, (rnd() - 0.5) * 0.12);
  s.limb([v3(0, -0.06, 0), knee, lean], shape.trunk, shape.trunk * 0.72, 8, shape.trunk * 0.8);
  const lobes: { c: THREE.Vector3; r: THREE.Vector3 }[] = [];
  const top = lean.clone().add(v3((rnd() - 0.5) * 0.1, shape.rise, (rnd() - 0.5) * 0.1));
  s.limb(
    [
      lean,
      lean
        .clone()
        .lerp(top, 0.5)
        .add(v3((rnd() - 0.5) * 0.1, 0, (rnd() - 0.5) * 0.1)),
      top,
    ],
    shape.trunk * 0.7,
    0.014,
    6,
  );
  lobes.push({ c: top.clone().add(v3(0, -0.02, 0)), r: v3(shape.lobe, shape.lobe * shape.flat, shape.lobe) });
  const turn = rnd() * 6.28;
  const twigs: [THREE.Vector3, THREE.Vector3][] = [];
  for (let i = 0; i < shape.boughs; i++) {
    const a = turn + (i / shape.boughs) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const low = (i * 0.618) % 1;
    const from = lean.clone().lerp(top, low * 0.35 - 0.06);
    const reach = shape.reach * (0.86 + rnd() * 0.3) * (1 - low * 0.22);
    const end = v3(
      Math.cos(a) * reach,
      from.y + shape.rise * (0.12 + low * 0.62 + rnd() * 0.1),
      Math.sin(a) * reach,
    );
    const mid = from
      .clone()
      .lerp(end, 0.5)
      .add(v3(0, -0.05 + rnd() * 0.08, 0));
    s.limb([from, mid, end], shape.trunk * 0.46, 0.018, 5);
    const r = shape.lobe * (0.74 + rnd() * 0.3);
    lobes.push({ c: end.clone().add(v3(0, r * 0.16, 0)), r: v3(r, r * shape.flat, r) });
    for (let k = 0; k < 4; k++) {
      const b = a + (k - 1.5) * 0.55 + (rnd() - 0.5) * 0.3;
      const start = from.clone().lerp(end, 0.45 + k * 0.16);
      twigs.push([
        start,
        start.clone().add(v3(Math.cos(b) * r * 0.95, r * (0.35 + rnd() * 0.75), Math.sin(b) * r * 0.95)),
      ]);
    }
  }
  for (let k = 0; k < 6; k++) {
    const b = (k / 6) * 6.28 + rnd();
    const start = lean.clone().lerp(top, 0.5 + (k % 3) * 0.2);
    twigs.push([
      start,
      start
        .clone()
        .add(
          v3(
            Math.cos(b) * shape.lobe * 0.8,
            shape.lobe * (0.5 + rnd() * 0.5),
            Math.sin(b) * shape.lobe * 0.8,
          ),
        ),
    ]);
  }
  // Twigs only show once the leaves are thinning.
  if (bare) {
    for (const [a, b] of twigs) {
      const mid = a
        .clone()
        .lerp(b, 0.55)
        .add(v3((rnd() - 0.5) * 0.06, -0.03, (rnd() - 0.5) * 0.06));
      s.limb([a, mid, b], 0.017 + shape.trunk * 0.04, 0.005, 4);
      const c = mid.clone().add(v3((rnd() - 0.5) * 0.34, 0.12 + rnd() * 0.16, (rnd() - 0.5) * 0.34));
      s.limb([mid, c], 0.01, 0.004, 3);
    }
  }
  for (const l of lobes) s.heart(l.c, l.r.clone().multiplyScalar(0.8));
  s.coat(lobes, shape.leaves, shape.long, shape.wide, shape.droop);
  s.tall = top.y + shape.lobe;
  return s.build();
}

/** A spruce: whorls of drooping boughs over a dark cone, each a fan of needles, shorter towards the tip. */
function spruce(seed: number): PlantModel {
  const rnd = seeded(seed);
  const s = new Shaper(rnd);
  const tall = 2.3;
  s.limb([v3(0, -0.06, 0), v3(0.02, tall * 0.5, 0.01), v3(0, tall, 0)], 0.075, 0.008, 7, 0.05);
  const tiers = 14;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const y = 0.34 + (tall - 0.46) * f;
    // The lowest boughs are old and short, shaded out by those above: spread to a point, they lay on the path like arms.
    const skirt = 0.74 + 0.26 * Math.min(1, f / 0.16);
    const reach = (0.62 * (1 - f) ** 0.84 + 0.05) * skirt * (0.93 + rnd() * 0.14);
    if (i < tiers - 2) s.heart(v3(0, y - 0.05, 0), v3(reach * 0.78, 0.17, reach * 0.78));
    const n = Math.max(7, Math.round(7 + reach * 21));
    const turn = rnd() * 6.28;
    const sag = 0.3 - 0.12 * f;
    for (let k = 0; k < n; k++) {
      const a = turn + (k / n) * Math.PI * 2 + (rnd() - 0.5) * 0.2;
      const long = reach * (0.84 + rnd() * 0.24);
      const out = v3(Math.cos(a), 0, Math.sin(a));
      const steps = Math.max(2, Math.round(long / 0.11));
      for (let q = 0; q < steps; q++) {
        const g = (q + 0.6) / steps;
        // A bough sags along its length, more the lower it hangs, and lifts a little at its end.
        const at = out
          .clone()
          .multiplyScalar(long * g)
          .add(v3(0, y - sag * g * g + 0.05 * g ** 4, 0));
        const n0 = out
          .clone()
          .multiplyScalar(0.62)
          .add(v3(0, 0.78, 0))
          .normalize();
        for (const side of [-1, 1]) {
          const b = a + side * (0.3 + rnd() * 0.3);
          const tip = v3(Math.cos(b), -0.62, Math.sin(b));
          s.slip(at, n0, tip, 0.19 * (1.1 - g * 0.32), 0.056, 0.25 + 0.75 * g * (0.55 + 0.45 * f));
        }
      }
    }
  }
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * 6.28;
    s.slip(v3(0, tall - 0.02, 0), v3(Math.cos(a), 0.5, Math.sin(a)).normalize(), v3(0, 1, 0), 0.24, 0.05, 1);
  }
  s.tall = tall;
  return s.build();
}

function shrub(seed: number, flowers: boolean): PlantModel {
  const rnd = seeded(seed);
  const s = new Shaper(rnd);
  const lobes: { c: THREE.Vector3; r: THREE.Vector3 }[] = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4 + rnd();
    const far = i ? 0.17 + rnd() * 0.06 : 0;
    const r = (i ? 0.2 : 0.27) + rnd() * 0.05;
    lobes.push({
      c: v3(Math.cos(a) * far, r * 0.72 + (i ? 0 : 0.05), Math.sin(a) * far),
      r: v3(r, r * 0.9, r),
    });
  }
  for (const l of lobes) s.heart(l.c, l.r.clone().multiplyScalar(0.8));
  s.coat(lobes, 620, 0.105, 0.066, 0.5);
  if (flowers) blossoms(s, lobes, 34);
  s.tall = 0.5;
  return s.build();
}

/** Flower heads standing off the skin of `lobes`: four petals each. */
function blossoms(s: Shaper, lobes: { c: THREE.Vector3; r: THREE.Vector3 }[], n: number): void {
  for (let i = 0; i < n; i++) {
    const l = lobes[Math.floor(s.rnd() * lobes.length)]!;
    const a = s.rnd() * 6.28;
    const y = 0.15 + s.rnd() * 0.8;
    const d = v3(Math.cos(a) * Math.sqrt(1 - y * y), y, Math.sin(a) * Math.sqrt(1 - y * y));
    const at = d.clone().multiply(l.r).multiplyScalar(1.1).add(l.c);
    if (lobes.some((o) => o !== l && at.clone().sub(o.c).divide(o.r).lengthSq() < 0.98)) continue;
    for (let k = 0; k < 4; k++) {
      const b = (k / 4) * 6.28 + a;
      const side = v3(Math.cos(b), 0.15, Math.sin(b));
      s.slip(at.clone().addScaledVector(side, 0.02), d, side, 0.062, 0.055, 1, PETAL);
    }
  }
}

/** Low cushions of leaves, thick with flowers: `n` across and deep over `w` by `d`. */
function cushion(
  seed: number,
  w: number,
  d: number,
  nx: number,
  nz: number,
  tall: number,
  heads: number,
): PlantModel {
  const rnd = seeded(seed);
  const s = new Shaper(rnd);
  const lobes: { c: THREE.Vector3; r: THREE.Vector3 }[] = [];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const r = Math.min(w / nx, d / nz) * (0.6 + rnd() * 0.12);
      const c = v3(
        ((i + 0.5) / nx - 0.5) * w * 0.9 + (rnd() - 0.5) * 0.05,
        tall * 0.32,
        ((j + 0.5) / nz - 0.5) * d * 0.9,
      );
      lobes.push({ c, r: v3(r, tall * (0.6 + rnd() * 0.25), r) });
    }
  for (const l of lobes) s.heart(l.c, l.r.clone().multiplyScalar(0.8));
  s.coat(lobes, Math.round(560 * w * d + 60), 0.09, 0.05, 0.3);
  blossoms(s, lobes, heads);
  s.tall = tall;
  return s.build();
}

/** Leaves on a clipped hedge's unit: all of it leaves, or a coat over a body that is itself painted as one. */
const HEDGE_LEAVES = { hedge: 900, clipped: 210 };

/** A clipped hedge, one unit long, its foot at 0: neat, but made of leaves. */
function hedgeBlock(seed: number, kind: keyof typeof HEDGE_LEAVES): PlantModel {
  const rnd = seeded(seed);
  const s = new Shaper(rnd);
  const [hx, hy, hz] = [0.5, 0.26, 0.245];
  const [thin, size] = kind === "clipped" ? [0.012, 1.45] : [0.035, 1];
  s.heart(
    v3(0, hy, 0),
    v3(hx - (kind === "clipped" ? 0 : 0.015), hy - thin, hz - thin),
    true,
    kind === "clipped" ? (y, up) => (up > 0.5 ? 0.66 : 0.42 + 0.18 * y) : undefined,
  );
  const faces: [THREE.Vector3, THREE.Vector3, THREE.Vector3, number][] = [
    [v3(0, 1, 0), v3(1, 0, 0), v3(0, 0, 1), 0.36],
    [v3(0, 0, 1), v3(1, 0, 0), v3(0, 1, 0), 0.24],
    [v3(0, 0, -1), v3(1, 0, 0), v3(0, 1, 0), 0.24],
    [v3(1, 0, 0), v3(0, 0, 1), v3(0, 1, 0), 0.08],
    [v3(-1, 0, 0), v3(0, 0, 1), v3(0, 1, 0), 0.08],
  ];
  const half = v3(hx, hy, hz);
  for (const [out, u, w, share] of faces) {
    for (let i = 0; i < HEDGE_LEAVES[kind] * share; i++) {
      const [a, b] = [rnd() * 2 - 1, rnd() * 2 - 1];
      const at = out.clone().addScaledVector(u, a).addScaledVector(w, b).multiply(half);
      const dent = 0.965 + rnd() * 0.05;
      at.multiplyScalar(dent).add(v3(0, hy, 0));
      const soft = out
        .clone()
        .addScaledVector(u, a ** 5 * 0.8)
        .addScaledVector(w, b ** 5 * 0.8)
        .normalize();
      const tip = v3(rnd() - 0.5, out.y > 0.5 ? 0.1 : 0.35, rnd() - 0.5);
      s.slip(at, soft, tip, 0.095 * size, 0.06 * size, 0.35 + 0.65 * (at.y / (hy * 2)));
    }
  }
  s.tall = 0.52;
  return s.build();
}

/** How far a leaf must face away from the camera (the cosine) to be left out of a full crown. */
const FAR_SIDE = -0.42;

const VERTEX = /* glsl */ `
attribute vec4 leaf;
attribute vec2 part;
varying vec3 vPaint;
varying float vCutZ;
${FLAT_VERTEX}
#ifdef LEAF_DEPTH
#include <packing>
#endif
uniform vec3 uTone0;
uniform vec3 uTone1;
uniform vec3 uTone2;
uniform vec3 uFresh;
uniform vec3 uBloom0;
uniform vec3 uBloom1;
uniform vec3 uBark;
uniform vec3 uBarkMark;
uniform vec3 uAutumn[3];
uniform vec3 uFlowers[5];
uniform vec3 uTurns;
/** On the day: leaves left, how far turned, blossom, fresh green. */
uniform vec4 uYear;
uniform float uGrow;
uniform float uTall;
uniform float uThin;
uniform float uMarked;
uniform float uFreshAt;
uniform float uPaired;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }

void main() {
  // Each tree's own numbers ride in its instance colour: a seed, how early it turns, its tint.
  float seed = instanceColor.r;
  float early = instanceColor.g;
  float r = fract(leaf.w * 7.13 + seed * 3.7);
  float r2 = h11(leaf.w * 913.0 + seed * 71.0);
  float r3 = h11(leaf.w * 377.0 + seed * 13.0 + 5.0);
  bool isLeaf = part.x < 0.5;
  bool isHeart = part.x > 0.5 && part.x < 1.5;
  bool isPetal = part.x > 2.5;
  vec3 at = position;
  float kept = 1.0;
  if (isLeaf) {
    kept = step(r * 0.94 + 0.03, uYear.x);
    at = leaf.xyz + (position - leaf.xyz) * uGrow * kept;
  } else if (isHeart) at = leaf.xyz + (position - leaf.xyz) * smoothstep(0.12, 0.8, uYear.x);
  else if (isPetal) at = leaf.xyz + (position - leaf.xyz) * mix(1.0, 1.5, smoothstep(1.0, 2.4, uGrow)) * uYear.w;
#ifndef LEAF_DEPTH
  // Round the player, when a crown hides them, the leaves draw back.
  if (isLeaf || isPetal) at = leaf.xyz + (at - leaf.xyz) * clearOf(viewMatrix * modelMatrix * instanceMatrix * vec4(leaf.xyz, 1.0));
#endif
  vec4 rest = modelMatrix * instanceMatrix * vec4(at, 1.0);
  vec4 centre = modelMatrix * instanceMatrix * vec4(isLeaf || isPetal ? leaf.xyz : at, 1.0);
  vec4 world = rest;
  float up = clamp(position.y / uTall, 0.0, 1.3);
#ifndef LEAF_DEPTH
  // The whole tree leans, and each leaf flutters on its stem.
  vec4 foot = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec3 push = windAt(foot.xyz + vec3(0.0, 0.0, seed));
  world.xyz += push * up * up * 0.075 * uTall;
  if (isLeaf || isPetal) {
    float beat = uTime * (3.6 + r2 * 3.0) + r * 40.0;
    world.xyz += vec3(sin(beat), cos(beat * 0.8) * 0.6, cos(beat * 1.1)) * (0.006 + 0.012 * length(push)) * (at == leaf.xyz ? 0.0 : 1.0);
  }
#endif
  vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
#ifndef LEAF_DEPTH
  // The far side of a full crown is behind its heart: no need to light it.
  if (isLeaf && uYear.x > 0.95 && dot(n, vec3(viewMatrix[0].z, viewMatrix[1].z, viewMatrix[2].z)) < ${FAR_SIDE.toFixed(2)}) {
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    vPaint = vec3(0.0);
    vCutZ = 1e6;
    return;
  }
#endif
  vec4 mv = viewMatrix * world;
  gl_Position = projectionMatrix * mv;
  // Leaves have shrunk away already; the wood and the heart are cut.
  vCutZ = isLeaf || isPetal ? 1e6 : -(viewMatrix * centre).z;
#ifdef LEAF_DEPTH
  vPaint = vec3(0.0);
#else
  vec3 paint;
  float deep = part.y;
  // A body that shows (a clipped hedge's) says how light it is; what is inside a crown is only dark.
  bool isInner = isHeart && deep < 0.01;
  if (part.x > 1.5 && part.x < 2.5) {
    // Bark: streaked, and on a birch white with dark bands.
    float streak = h11(floor(leaf.w * 16.0) + floor(at.y * 7.0) * 3.0 + seed * 9.0);
    paint = uBark * (0.72 + 0.42 * streak);
    if (uMarked > 0.5) paint = mix(paint, uBarkMark, step(0.80, h11(floor(at.y * 17.0) * 7.0 + floor(leaf.w * 4.0) + seed)) * step(0.012, 1.0 - part.y));
  } else if (isPetal) {
    // One colour to a bush; a bed is planted in two.
    float which = h11(seed * 37.0 + (uPaired > 0.5 ? step(0.55, r3) * 11.0 : 0.0));
    paint = uFlowers[int(floor(which * 4.99))] * (0.85 + 0.3 * r2);
  }
  else {
    float lit = clamp(deep * 1.12 + (r2 - 0.5) * 0.34, 0.0, 1.0);
    paint = mix(mix(uTone0, uTone1, smoothstep(0.06, 0.62, lit)), uTone2, smoothstep(0.60, 1.05, lit) * 0.8);
    paint = mix(paint, uFresh * (0.6 + 0.55 * lit), step(r3, uFreshAt));
    // Autumn: each tree turns towards its own colour, some leaves before others.
    float late = r2 * 0.7 + early * 0.3;
    float pick = h11(seed * 53.0);
    vec3 warm = pick < uTurns.x ? uAutumn[0] : pick < uTurns.x + uTurns.y ? uAutumn[1] : uAutumn[2];
    warm = mix(warm, uAutumn[int(floor(r3 * 2.99))], 0.28) * (0.58 + 0.62 * lit);
    paint = mix(paint, warm, step(0.001, uTurns.x + uTurns.y + uTurns.z) * step(late, uYear.y - 0.001));
    // Spring: blossom over the new leaves.
    paint = mix(paint, mix(uBloom0, uBloom1, clamp(lit * 1.1 + r3 * 0.4 - 0.2, 0.0, 1.0)), step(r3, uYear.z));
    paint *= mix(vec3(0.93, 0.98, 1.07), vec3(1.07, 1.02, 0.92), instanceColor.b);
    // Seen between the leaves: more of them, further in. In their own colour, or a crown reads as paper on a black ball.
    if (isInner) {
      paint = mix(uTone0, uTone1, 0.45);
      paint = mix(paint, warm * 1.3, step(0.5, uYear.y) * step(0.001, uTurns.x + uTurns.y + uTurns.z));
      paint = mix(paint, uBloom0 * 0.7, uYear.z);
    }
  }
  vec3 p = isLeaf || isPetal ? centre.xyz : rest.xyz;
  vec3 light = litAt(p + n * 0.05, n, isLeaf || isPetal ? 0.32 : 0.05, isLeaf || isPetal ? uThin : 0.0);
  // The crown shades its own inside.
  if (isLeaf || (isHeart && !isInner)) light *= mix(0.56, 1.08, smoothstep(0.05, 0.85, deep));
  else if (isInner) light *= 0.52;
  float snow = uSnowE * smoothstep(0.30, 0.75, n.y + (r2 - 0.5) * 0.35) * (isInner ? 0.4 : 1.0);
  paint = mix(paint, vec3(0.90, 0.94, 0.99), snow);
  // A leaf is a touch lighter at its tip.
  float tip = isLeaf ? dot(position - leaf.xyz, position - leaf.xyz) * 14.0 : 0.0;
  vPaint = paint * light * (0.95 + min(tip, 0.16));
#endif
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vPaint;
${FLAT_FRAGMENT}
void main() {
  cutaway();
  gl_FragColor = vec4(vPaint, 0.0);
}`;

const DEPTH_FRAGMENT = /* glsl */ `
#include <packing>
void main() { gl_FragColor = packDepthToRGBA(gl_FragCoord.z); }`;

/** How much of every canopy is drawn: a share of its leaves, each grown to cover for the rest. */
const GROW = { value: 1 };
/** The same for the shadow maps, whose soft edge hides that they are cast by fewer and bigger leaves. */
const SHADOW_GROW = { value: 1 };
const SHADOW_LEAVES = 0.4;
const grown = (share: number): number => Math.min(2.6, share ** -0.5);
const rangeOf = (m: PlantModel, share: number): number => m.solid + Math.ceil(m.leaves * share) * 6;
/** Every model made so far: a town built again (a new house, a new season) grows from the same ones. */
const models = new Map<string, PlantModel>();
let keep = 1;
export function setLeafKeep(k: number): void {
  if (Math.abs(k - keep) < 0.02 && k !== 1) return;
  keep = k;
  GROW.value = grown(k);
  SHADOW_GROW.value = grown(Math.min(k, SHADOW_LEAVES));
  for (const m of models.values()) m.geometry.setDrawRange(0, rangeOf(m, k));
}
export const leafKeep = (): number => keep;

/**
 * From eye level what counts is how far off a tree is, not the zoom: each patch gets a share of its leaves by its
 * distance from (`x`, `z`). `growth` is the tier's. Without an eye they all go by the zoom again.
 */
export function plantsFrom(
  plants: THREE.Object3D,
  eye: { x: number; z: number } | null,
  growth: number,
): void {
  for (const o of plants.children) {
    if (!o.userData.plants) continue;
    if (!eye) {
      o.userData.leaves = undefined;
      continue;
    }
    const s = (o as THREE.InstancedMesh).boundingSphere!;
    const far = Math.max(0, Math.hypot(s.center.x - eye.x, s.center.z - eye.z) - s.radius * 0.6);
    const share = Math.max(0.13, (0.55 + 0.4 * growth) / (1 + (far / 11) ** 1.5));
    // In steps, and only when it is a step's worth: a tree doesn't shiver as you walk.
    const was = o.userData.leaves as number | undefined;
    if (was === undefined || Math.abs(was - share) > 0.06) o.userData.leaves = share;
  }
}

/** The side of a patch of ground whose plants of a kind are one draw, in world units; the small ones' are wider. */
const PATCH = 14;
const SMALL_PATCH = 28;
/** A layer no camera draws. */
const UNSEEN_LAYER = 10;
const SMALL = new Set<PlantKind>(["bush", "bloom", "bed", "sill", "hedge", "clipped", "birch", "apple"]);
/** How many models of each kind there are. */
const MODELS: Partial<Record<PlantKind, number>> = { oak: 2, beech: 2, spruce: 2, birch: 1, bush: 2 };

/**
 * Grows every plant marked under `root`: instanced leaves and wood, and simple stand-ins (never drawn) for what looks
 * for things in the way: the player's cutaway and clicks.
 */
export function growPlants(
  root: THREE.Object3D,
  look: SeasonLook,
): { group: THREE.Group; stand: { x: number; z: number; r: number; kind: PlantKind; size: number }[] } {
  root.updateMatrixWorld(true);
  const group = new THREE.Group();
  group.name = "plants";
  group.userData.live = true;
  const patches = new Map<string, { kind: PlantKind; model: number; at: THREE.Matrix4[]; seeds: number[] }>();
  const stand: { x: number; z: number; r: number; kind: PlantKind; size: number }[] = [];
  const p = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  const marks: THREE.Object3D[] = [];
  root.traverse((o) => {
    const m = o.userData.plant as PlantMark | undefined;
    if (!m) return;
    marks.push(o);
    const rnd = seeded(m.seed ^ 0x51f3);
    const model = Math.floor(rnd() * (MODELS[m.kind] ?? 1));
    const at = o.matrixWorld.clone();
    if (m.kind !== "hedge" && m.kind !== "clipped" && m.kind !== "sill") {
      const tall = 0.92 + rnd() * 0.2;
      turn.makeRotationY(rnd() * Math.PI * 2);
      at.multiply(turn).multiply(turn.makeScale(1, tall, 1));
    }
    p.setFromMatrixPosition(at);
    const side = SMALL.has(m.kind) ? SMALL_PATCH : PATCH;
    const key = `${m.kind}:${model}:${Math.floor(p.x / side)},${Math.floor(p.z / side)}`;
    let patch = patches.get(key);
    if (!patch) {
      patch = { kind: m.kind, model, at: [], seeds: [] };
      patches.set(key, patch);
    }
    patch.at.push(at);
    patch.seeds.push(rnd(), rnd(), rnd());
    stand.push({ x: p.x, z: p.z, r: m.size, kind: m.kind, size: m.size });
  });
  // Their work is done: hundreds of empty objects would be walked over every frame.
  for (const o of marks) o.removeFromParent();
  const bare = look.leaf < 0.95;
  const modelOf = (kind: PlantKind, i: number): PlantModel => {
    const key = `${kind}:${i}:${bare ? "bare" : ""}`;
    let m = models.get(key);
    if (!m) {
      const seed = 41 + i * 977;
      if (kind === "spruce") m = spruce(seed);
      else if (kind === "bush") m = shrub(seed, false);
      else if (kind === "bloom") m = shrub(seed + 5, true);
      else if (kind === "bed") m = cushion(seed, 0.76, 0.76, 3, 3, 0.2, 96);
      else if (kind === "sill") m = cushion(seed, 0.5, 0.15, 4, 1, 0.13, 20);
      else if (kind === "hedge" || kind === "clipped") m = hedgeBlock(seed, kind);
      else m = broadleaf(SHAPES[kind], seed, bare);
      m.geometry.userData.shared = true;
      models.set(key, m);
      m.geometry.setDrawRange(0, rangeOf(m, keep));
    }
    return m;
  };
  const mats = new Map<PlantKind, { mat: THREE.ShaderMaterial; depth: THREE.ShaderMaterial }>();
  const matOf = (kind: PlantKind, tall: number) => {
    let m = mats.get(kind);
    if (!m) {
      const paint = PAINT[kind];
      const col = (h: string) => ({ value: new THREE.Color(h) });
      const evergreen = !paint.turns;
      const uniforms = {
        uTone0: col(paint.tones[0]),
        uTone1: col(paint.tones[1]),
        uTone2: col(paint.tones[2]),
        uFresh: col(paint.fresh),
        uBloom0: col(paint.bloom?.[0] ?? "#ffffff"),
        uBloom1: col(paint.bloom?.[1] ?? "#ffffff"),
        uBark: col(paint.bark),
        uBarkMark: col(paint.barkMark ?? paint.bark),
        uMarked: { value: paint.barkMark ? 1 : 0 },
        uAutumn: { value: AUTUMN.map((h) => new THREE.Color(h)) },
        uFlowers: { value: FLOWERS.map((h) => new THREE.Color(h)) },
        uTurns: { value: new THREE.Vector3(...(paint.turns ?? [0, 0, 0])) },
        uYear: {
          value: new THREE.Vector4(
            evergreen ? 1 : look.leaf,
            evergreen ? 0 : look.turn,
            paint.bloom ? look.blossom * 0.96 : 0,
            1 - look.dormant,
          ),
        },
        uFreshAt: { value: look.fresh * (evergreen ? 0.35 : 0.9) },
        uPaired: { value: kind === "bed" || kind === "sill" ? 1 : 0 },
        uGrow: GROW,
        uTall: { value: tall },
        uThin: { value: paint.thin },
      };
      const mat = flatMaterial({ vertexShader: VERTEX, fragmentShader: FRAGMENT, uniforms });
      const depth = flatMaterial({
        vertexShader: VERTEX,
        fragmentShader: DEPTH_FRAGMENT,
        uniforms: { ...uniforms, uGrow: SHADOW_GROW },
      });
      depth.defines = { LEAF_DEPTH: "" };
      m = { mat, depth };
      mats.set(kind, m);
    }
    return m;
  };
  const tint = new THREE.Color();
  for (const patch of patches.values()) {
    const model = modelOf(patch.kind, patch.model);
    const { mat, depth } = matOf(patch.kind, model.tall);
    const mesh = new THREE.InstancedMesh(model.geometry, mat, patch.at.length);
    patch.at.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, tint.setRGB(patch.seeds[i * 3]!, patch.seeds[i * 3 + 1]!, patch.seeds[i * 3 + 2]!));
    });
    mesh.customDepthMaterial = depth;
    mesh.castShadow = true;
    mesh.onBeforeShadow = () => model.geometry.setDrawRange(0, rangeOf(model, Math.min(keep, SHADOW_LEAVES)));
    mesh.onAfterShadow = () => model.geometry.setDrawRange(0, rangeOf(model, keep));
    // A patch with leaves of its own number (`plantsFrom`) says so just before it is drawn: the model and the
    // material are every patch's.
    mesh.onBeforeRender = () => {
      const own = mesh.userData.leaves as number | undefined;
      const share = own ?? keep;
      const size = grown(share);
      if (own === undefined && GROW.value === size) return;
      model.geometry.setDrawRange(0, rangeOf(model, share));
      GROW.value = size;
      mat.uniformsNeedUpdate = true;
    };
    // Slips are cheap to paint: first, so that what they hide is never shaded.
    mesh.renderOrder = -5;
    mesh.matrixAutoUpdate = false;
    mesh.computeBoundingSphere();
    mesh.userData.nopick = true;
    mesh.userData.plants = patch.kind;
    mesh.name = `plants:${patch.kind}`;
    mesh.layers.set(STATIC_LAYER);
    group.add(mesh);
  }
  // What hides the player from view: a plain ball where each crown is, tested by the cutaway's probe
  // (`engine/seethrough.ts`) and drawn by no camera. The leaves themselves are far too many to test.
  const crowns = new Map<string, THREE.BufferGeometry[]>();
  const place = new THREE.Matrix4();
  for (const patch of patches.values()) {
    if (SMALL.has(patch.kind) && patch.kind !== "birch" && patch.kind !== "apple") continue;
    const box = modelOf(patch.kind, patch.model).geometry.boundingBox!;
    const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 0.4;
    const foot = patch.kind === "spruce" ? 0.12 : 0.36;
    const tall = box.max.y * (1 - foot);
    const ball = new THREE.IcosahedronGeometry(1, 0).applyMatrix4(
      place.makeScale(wide, tall / 2, wide).setPosition(0, box.max.y * foot + tall / 2, 0),
    );
    for (const m of patch.at) {
      p.setFromMatrixPosition(m);
      const key = `${Math.floor(p.x / PATCH)},${Math.floor(p.z / PATCH)}`;
      const list = crowns.get(key) ?? [];
      crowns.set(key, list);
      list.push(ball.clone().applyMatrix4(m));
    }
    ball.dispose();
  }
  for (const list of crowns.values()) {
    const mesh = new THREE.Mesh(mergeGeometries(list)!, toon("#2f6b34"));
    for (const g of list) g.dispose();
    mesh.layers.set(UNSEEN_LAYER);
    mesh.name = "crowns";
    mesh.userData.live = true;
    group.add(mesh);
  }
  group.userData.onDispose = () => {
    // The models stay for the next town: only what this one drew them with goes.
    for (const m of mats.values()) {
      m.mat.dispose();
      m.depth.dispose();
    }
  };
  return { group, stand };
}
