/**
 * The island the town stands on, on High and Ultra: lawns, gravel paths, the paved square, a pond with banks and a
 * beach that runs out under the sea. The tiles still say what is where; what a tile is made of is worked out per
 * pixel from the shared materials (`engine/surfaces.ts`), so a path wanders at its edges and a paving stone is sharp
 * however close you look. The town itself stays flat at height 0: only the pond's bed and the shore leave it.
 *
 * The water is not here: the composite lays it over whatever is lower than `WATER_LEVEL` (`engine/post.ts`).
 */

import { PLAZA } from "@tokenmaxxing/core/maps.ts";
import { bakedLook, type SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { seasonGrass, seasonLookNow } from "../../game/seasons.ts";
import type { TownMap } from "../data/town.ts";
import { FLAT } from "../engine/flatlit.ts";
import { SHADE } from "../engine/shade.ts";
import { LAYER, SURFACE_GLSL, SURFACES } from "../engine/surfaces.ts";
import { toon } from "../kit/kit.ts";
import { addPatch, type Shader } from "../kit/patches.ts";
import { STATIC_LAYER } from "../perf/bake.ts";
import { MARGIN, type Surface, surfaceAt } from "./ground3d.ts";

/** Where the pond's and the sea's surface lies, a little under the lawns. */
export const WATER_LEVEL = -0.17;
/** How far the island runs past the slab the town is on, before its coast wanders. */
const OUT = 4.2;
/** How round the island's corners are, and how far the coast wanders in and out. */
const CORNER = 10;
const WANDER = 1.7;
/** Distances in from the coast line: the turf ends, and the waterline. */
export const TURF_ENDS = 2.7;
const WET = 0.9;
/** How far out the sea floor is drawn: by there nothing of it can be seen. */
const DEEP = -13;

/** A whole-number point's own number in 0..1. Called by the hundred thousand while a town is built: no closures. */
function speck(x: number, y: number, k: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth noise in -1..1, the same everywhere: coasts, clumps of trees. */
export function drift(x: number, z: number, k = 0): number {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const f = x - i;
  const g = z - j;
  const a = f * f * (3 - 2 * f);
  const b = g * g * (3 - 2 * g);
  const top = speck(i, j, k) * (1 - a) + speck(i + 1, j, k) * a;
  const low = speck(i, j + 1, k) * (1 - a) + speck(i + 1, j + 1, k) * a;
  return (top * (1 - b) + low * b) * 2 - 1;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** The island's shape: how far in from its coast a point is, and how high the ground there. */
export class Island {
  readonly width: number;
  readonly depth: number;
  private readonly pond: Set<number>;

  constructor(readonly map: TownMap) {
    this.width = map.width + MARGIN * 2;
    this.depth = map.height + MARGIN * 2;
    // The pond runs on under its jetty.
    const jetty = map.find(",").filter(([x, y]) => surfaceAt(map, x, y) === "jetty");
    this.pond = new Set(
      [...map.find("~"), ...jetty].map(([x, y]) => (y - map.y0 + MARGIN) * 4096 + x - map.x0 + MARGIN),
    );
  }

  private wander(x: number, z: number): number {
    return (drift(x * 0.11, z * 0.11, 1) * 0.75 + drift(x * 0.31, z * 0.31, 2) * 0.25) * WANDER;
  }

  /** How far (x, z) is in from the coast; negative out at sea. */
  shore(x: number, z: number): number {
    const hx = this.width / 2 + OUT;
    const hz = this.depth / 2 + OUT;
    const qx = Math.abs(x - this.width / 2) - hx + CORNER;
    const qz = Math.abs(z - this.depth / 2) - hz + CORNER;
    const out = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qz), 0) - CORNER;
    return -out + this.wander(x, z);
  }

  /** The ground's height `s` in from the coast. */
  static fall(s: number): number {
    if (s >= TURF_ENDS + 0.4) return 0;
    // The turf rounds over onto the sand, the sand slopes to the water, and on under it, faster and faster.
    const lip = -0.055 * smooth(TURF_ENDS + 0.4, TURF_ENDS - 0.25, s);
    if (s > WET) return lip + (WATER_LEVEL + 0.055) * smooth(TURF_ENDS, WET, s) ** 1.2;
    const o = WET - s;
    return WATER_LEVEL - o * 0.13 - o * o * 0.036;
  }

  private wet(i: number, j: number): boolean {
    return this.pond.has(j * 4096 + i);
  }

  /** How far inside the pond's tiles a point is, rounded at the corners; 0 on dry ground. */
  inPond(x: number, z: number): number {
    const i = Math.floor(x);
    const j = Math.floor(z);
    if (!this.wet(i, j)) return 0;
    let d = 3;
    for (let a = -3; a <= 3; a++)
      for (let b = -3; b <= 3; b++) {
        if (this.wet(i + a, j + b)) continue;
        const dx = Math.max(i + a - x, 0, x - (i + a + 1));
        const dz = Math.max(j + b - z, 0, z - (j + b + 1));
        d = Math.min(d, Math.hypot(dx, dz));
      }
    return d;
  }

  /** The height of the ground at (x, z). */
  height(x: number, z: number): number {
    const p = this.wet(Math.floor(x), Math.floor(z)) ? this.inPond(x, z) : 0;
    if (p > 0) {
      // The bank wanders in from the tiles' edge, never out: a player walks up to it.
      const edge =
        0.04 + 0.5 * clamp01(drift(x * 0.95, z * 0.95, 3) * 0.62 + drift(x * 2.3, z * 2.3, 4) * 0.2 + 0.42);
      return -0.98 * smooth(edge, 1.3 + edge, p) ** 0.72;
    }
    return Island.fall(this.shore(x, z));
  }

  /** The box round the pond, in world units: min x, min z, max x, max z. */
  pondBox(): THREE.Vector4 {
    const box = new THREE.Vector4(1e6, 1e6, -1e6, -1e6);
    for (const key of this.pond) {
      const [i, j] = [key % 4096, Math.floor(key / 4096)];
      box.set(Math.min(box.x, i), Math.min(box.y, j), Math.max(box.z, i + 1), Math.max(box.w, j + 1));
    }
    return box;
  }

  /** Points round the coast, evenly spaced, with the way out from each. */
  private outline(step: number): { x: number; z: number; nx: number; nz: number }[] {
    const [cx, cz] = [this.width / 2, this.depth / 2];
    const [sx, sz] = [cx + OUT - CORNER, cz + OUT - CORNER];
    const out: { x: number; z: number; nx: number; nz: number }[] = [];
    const side = (ax: number, az: number, bx: number, bz: number, nx: number, nz: number) => {
      const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step));
      for (let i = 0; i < n; i++)
        out.push({ x: ax + ((bx - ax) * i) / n, z: az + ((bz - az) * i) / n, nx, nz });
    };
    const bend = (px: number, pz: number, from: number) => {
      const n = Math.max(3, Math.round((CORNER * Math.PI) / 2 / step));
      for (let i = 0; i < n; i++) {
        const a = from + ((i / n) * Math.PI) / 2;
        out.push({
          x: px + Math.cos(a) * CORNER,
          z: pz + Math.sin(a) * CORNER,
          nx: Math.cos(a),
          nz: Math.sin(a),
        });
      }
    };
    side(cx + sx + CORNER, cz - sz, cx + sx + CORNER, cz + sz, 1, 0);
    bend(cx + sx, cz + sz, 0);
    side(cx + sx, cz + sz + CORNER, cx - sx, cz + sz + CORNER, 0, 1);
    bend(cx - sx, cz + sz, Math.PI / 2);
    side(cx - sx - CORNER, cz + sz, cx - sx - CORNER, cz - sz, -1, 0);
    bend(cx - sx, cz - sz, Math.PI);
    side(cx - sx, cz - sz - CORNER, cx + sx, cz - sz - CORNER, 0, -1);
    bend(cx + sx, cz - sz, Math.PI * 1.5);
    return out;
  }

  /** The point `s` in from the coast, straight out from an outline point. */
  private along(o: { x: number; z: number; nx: number; nz: number }, s: number): [number, number] {
    let k = -s;
    for (let i = 0; i < 6; i++) k = this.wander(o.x + o.nx * k, o.z + o.nz * k) - s;
    return [o.x + o.nx * k, o.z + o.nz * k];
  }

  /** Spots along the coast `s` in from it, `step` apart: for stones, reeds and driftwood. */
  spots(step: number, s: (i: number) => number): { x: number; z: number; turn: number }[] {
    return this.outline(step).map((o, i) => {
      const [x, z] = this.along(o, s(i));
      return { x, z, turn: Math.atan2(o.nx, o.nz) };
    });
  }

  /**
   * The ground's mesh: the flat inside (one sheet, with a hole for the pond), the pond's bowl on a fine grid, and
   * the shore as rings that follow the coast. `shore` on each vertex says how far in it is.
   */
  geometry(): THREE.BufferGeometry {
    const pos: number[] = [];
    const nor: number[] = [];
    const shore: number[] = [];
    const index: number[] = [];
    const put = (x: number, y: number, z: number, s: number, n: [number, number, number] = [0, 1, 0]) => {
      pos.push(x, y, z);
      nor.push(...n);
      shore.push(s);
      return pos.length / 3 - 1;
    };
    // The shore, ring by ring, closer together where it bends.
    const rings = [
      4.1,
      3.1,
      2.9,
      2.7,
      2.45,
      2.1,
      1.7,
      1.3,
      0.9,
      0.5,
      0,
      -0.7,
      -1.6,
      -2.8,
      -4.3,
      -6.2,
      -8.6,
      DEEP,
    ];
    const outline = this.outline(0.85);
    const n = outline.length;
    const first = pos.length / 3;
    const pts = rings.map((s) => outline.map((o) => this.along(o, s)));
    rings.forEach((s, r) => {
      pts[r]!.forEach(([x, z], i) => {
        const o = outline[i]!;
        const e = 0.12;
        const lean = (Island.fall(s - e) - Island.fall(s + e)) / (2 * e);
        const l = Math.hypot(lean, 1);
        put(x, Island.fall(s), z, s, [(-o.nx * lean) / l, 1 / l, (-o.nz * lean) / l]);
      });
    });
    for (let r = 0; r < rings.length - 1; r++)
      for (let i = 0; i < n; i++) {
        const a = first + r * n + i;
        const b = first + r * n + ((i + 1) % n);
        index.push(a, b, a + n, b, b + n, a + n);
      }
    // The inside, up to the first ring, round the pond's box.
    const box = this.pondBox();
    const hasPond = box.x < 1e5;
    const contour = pts[0]!.map(([x, z]) => new THREE.Vector2(x, z));
    const hole = hasPond
      ? [
          new THREE.Vector2(box.x, box.y),
          new THREE.Vector2(box.x, box.w),
          new THREE.Vector2(box.z, box.w),
          new THREE.Vector2(box.z, box.y),
        ]
      : null;
    const all = hole ? [...contour, ...hole] : contour;
    const base = pos.length / 3;
    for (const p of all) put(p.x, 0, p.y, 9);
    for (const f of THREE.ShapeUtils.triangulateShape(contour, hole ? [hole] : [])) {
      const [a, b, c] = f as [number, number, number];
      const [A, B, C] = [all[a]!, all[b]!, all[c]!];
      const up = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0;
      index.push(base + a, base + (up ? b : c), base + (up ? c : b));
    }
    // The pond's bowl.
    if (hasPond) {
      const fine = 8;
      const [w, d] = [(box.z - box.x) * fine, (box.w - box.y) * fine];
      const start = pos.length / 3;
      const e = 0.06;
      for (let j = 0; j <= d; j++)
        for (let i = 0; i <= w; i++) {
          const [x, z] = [box.x + i / fine, box.y + j / fine];
          const y = this.height(x, z);
          const sx = (this.height(x + e, z) - this.height(x - e, z)) / (2 * e);
          const sz = (this.height(x, z + e) - this.height(x, z - e)) / (2 * e);
          const l = Math.hypot(sx, 1, sz);
          put(x, y, z, 9, [-sx / l, 1 / l, -sz / l]);
        }
      for (let j = 0; j < d; j++)
        for (let i = 0; i < w; i++) {
          const a = start + j * (w + 1) + i;
          index.push(a, a + w + 1, a + 1, a + 1, a + w + 1, a + w + 2);
        }
    }
    const g = new THREE.BufferGeometry();
    g.setIndex(index);
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("shore", new THREE.Float32BufferAttribute(shore, 1));
    return g;
  }
}

/** What a tile is to the shader: 0 is soft ground (lawn or path, told apart by the mask). */
const KIND: Partial<Record<Surface, number>> = { plaza: 1, street: 2, bed: 3, jetty: 4, water: 5 };
/** Texels to a tile in the mask. */
const FINE = 8;

/** The lawns' colours on the day, linear: lush, sunny, dry, and how much is clover. */
export interface LawnTones {
  lush: THREE.Color;
  sunny: THREE.Color;
  dry: THREE.Color;
}
export function lawnTones(look: SeasonLook): LawnTones {
  const l = bakedLook(look);
  return {
    lush: new THREE.Color(seasonGrass(0, l, "#54803d")),
    sunny: new THREE.Color(seasonGrass(2, l, "#91a455")),
    dry: new THREE.Color(seasonGrass(1, l, "#ab9c60")),
  };
}

/** What the grass and the ground both read, so a blade's root is the colour of the soil it stands in. */
export const LAWN_GLSL = /* glsl */ `
uniform vec3 uLush;
uniform vec3 uSunny;
uniform vec3 uDry;
vec3 lawnTone(vec2 p, vec4 broad, vec4 near) {
  float sun = smoothstep(0.30, 0.78, broad.r * 0.75 + near.g * 0.25);
  vec3 c = mix(uLush, uSunny, sun * 0.72);
  c = mix(c, uDry, smoothstep(0.62, 0.92, broad.a) * 0.45);
  return c * (0.90 + 0.22 * near.r);
}`;

/** From eye level: how far off the blades start to sink into the ground, and where the last are gone. */
export const EYE_GRASS = { from: 15, to: 27 } as const;

const GROUND_PARS = /* glsl */ `
varying float vShore;
uniform sampler2D uKinds;
uniform sampler2D uMask;
uniform vec4 uTiles;
uniform vec4 uPlaza;
uniform vec4 uCentre;
uniform vec4 uLitter;
uniform float uGrassFar;
uniform vec4 uEyeAt;
uniform float uWaterAt;
uniform float uSnowE;
${LAWN_GLSL}
${SURFACE_GLSL}
// How high the snow has drifted, as it is put together from 'near' and 'fine' in the ground's own shader.
float driftAt(vec2 p, vec2 dx, vec2 dy) {
  return textureGrad(uNoise, p * 0.094 + 0.37, dx * 0.094, dy * 0.094).r * 0.6
    + textureGrad(uNoise, p * 0.43 + 0.11, dx * 0.43, dy * 0.43).r * 0.25;
}
int kindAt(vec2 tile) { return int(texture2D(uKinds, (tile + 0.5) / uTiles.zw).r * 255.0 + 0.5); }

// One stone of a course: which it is, how far in from its edge, and which way that edge faces.
struct Stone { vec2 id; float in1; vec2 out1; };
Stone course(vec2 p, vec2 size, float shift) {
  float row = floor(p.y / size.y);
  float x = p.x / size.x + mod(row, 2.0) * shift;
  vec2 f = vec2(fract(x), fract(p.y / size.y));
  vec2 e = min(f, 1.0 - f) * size;
  Stone s;
  s.id = vec2(floor(x), row);
  s.in1 = min(e.x, e.y);
  s.out1 = e.x < e.y ? vec2(f.x < 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, f.y < 0.5 ? -1.0 : 1.0);
  return s;
}
// Paving: a stone's own tone, its worn edge and its joint. Leans the light at the edges; far away it is one tone.
vec3 pave(Stone s, vec3 base, vec3 joint, float gap, float vary, float px, vec2 grit, inout vec2 lean, inout float gloss) {
  float r = dappleHash(vec3(s.id, 1.7));
  float q = dappleHash(vec3(s.id, 9.1));
  vec3 c = base * (1.0 + (r - 0.5) * vary);
  // Stones differ in hue as much as in tone: some warmer, some cooler.
  c *= mix(vec3(0.965, 0.995, 1.04), vec3(1.035, 1.0, 0.95), q);
  float far = smoothstep(gap * 1.2, gap * 6.0, px);
  float line = smoothstep(gap * 0.5 + px * 0.5, gap * 0.5 - px * 0.5, s.in1);
  float worn = smoothstep(gap * 2.6, gap * 0.5, s.in1);
  c *= 1.0 + 0.05 * worn * (1.0 - far);
  lean += s.out1 * worn * (1.0 - line) * (1.0 - far) * 0.42;
  gloss += (1.0 - line) * (grit.x - 0.5);
  return mix(c, joint, mix(line, gap * 2.2, far));
}

vec3 plazaTone(vec2 p, vec2 tile, float px, vec2 grit, inout vec2 lean, inout float gloss) {
  vec3 sett = vec3(0.565, 0.475, 0.375);
  vec3 slab = vec3(0.80, 0.735, 0.60);
  vec3 weave = vec3(0.56, 0.445, 0.295);
  vec3 brick = vec3(0.50, 0.215, 0.125);
  vec3 stone = vec3(0.42, 0.375, 0.315);
  vec3 dark = vec3(0.225, 0.185, 0.145);
  vec2 c = p - uCentre.xy;
  float r = length(c);
  // The rosette round the fountain: rings of wedges.
  if (r < 3.14) {
    float ring = r < 1.42 ? 0.0 : r < 1.66 ? 1.0 : r < 1.9 ? 2.0 : r < 2.36 ? 3.0 : r < 2.84 ? 4.0 : 5.0;
    vec2 span = ring < 0.5 ? vec2(0.0, 1.42) : ring < 1.5 ? vec2(1.42, 1.66) : ring < 2.5 ? vec2(1.66, 1.9) : ring < 3.5 ? vec2(1.9, 2.36) : ring < 4.5 ? vec2(2.36, 2.84) : vec2(2.84, 3.14);
    float count = ring < 0.5 ? 16.0 : ring < 1.5 ? 36.0 : ring < 2.5 ? 40.0 : ring < 3.5 ? 24.0 : ring < 4.5 ? 30.0 : 60.0;
    float a = atan(c.y, c.x) / 6.2831853 * count + ring * 0.5;
    float fa = fract(a);
    float side = min(fa, 1.0 - fa) * 6.2831853 * r / count;
    float rim = min(r - span.x, span.y - r);
    Stone s;
    s.id = vec2(mod(floor(a), count), ring + 40.0);
    s.in1 = min(side, rim);
    vec2 away = c / max(r, 1e-3);
    vec2 round1 = vec2(-away.y, away.x);
    s.out1 = side < rim ? round1 * (fa < 0.5 ? -1.0 : 1.0) : away * (r - span.x < span.y - r ? -1.0 : 1.0);
    vec3 base = ring < 0.5 ? slab * 0.97 : ring < 2.5 ? stone * 1.12 : ring < 4.5 ? slab : brick;
    return pave(s, base, dark, ring > 4.5 ? 0.022 : 0.026, ring > 4.5 ? 0.34 : 0.2, px, grit, lean, gloss);
  }
  // A border of bricks along the paving's edge, a light line inside it.
  float edge = 9.0;
  vec2 out1 = vec2(0.0);
  vec2 f = p - floor(p);
  for (int i = 0; i < 4; i++) {
    vec2 d = i == 0 ? vec2(-1.0, 0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
    int k = kindAt(tile + d);
    if (k == 1 || k == 3) continue;
    float e = i == 0 ? f.x : i == 1 ? 1.0 - f.x : i == 2 ? f.y : 1.0 - f.y;
    if (e < edge) { edge = e; out1 = d; }
  }
  if (edge < 0.25) {
    vec2 q = out1.x != 0.0 ? vec2(edge, p.y) : vec2(edge, p.x);
    Stone s = course(q.yx, vec2(0.125, 0.25), 0.0);
    return pave(s, brick, dark, 0.02, 0.36, px, grit, lean, gloss);
  }
  if (edge < 0.33) return slab * 1.02;
  // The axes: two tiles of pale slabs, edged in brick.
  vec2 o = abs(c);
  float axis = min(o.x, o.y);
  if (axis < 1.0) {
    Stone s = course(o.x < o.y ? c.yx : c, vec2(0.75, 0.5), 0.5);
    return pave(s, slab, dark * 1.5, 0.022, 0.17, px, grit, lean, gloss);
  }
  if (axis < 1.11) {
    Stone s = course(o.x < o.y ? p.yx : p, vec2(0.22, 1.0), 0.0);
    return pave(s, brick, dark, 0.02, 0.36, px, grit, lean, gloss);
  }
  // Basket weave in the quarters with room for it, in a brick frame.
  vec2 lo = c.x < 0.0 ? vec2(uPlaza.x, uCentre.x - 1.0) : vec2(uCentre.x + 1.0, uPlaza.z);
  vec2 hi = c.y < 0.0 ? vec2(uPlaza.y, uCentre.y - 1.0) : vec2(uCentre.y + 1.0, uPlaza.w);
  vec2 inX = vec2(p.x - lo.x - 1.0, lo.y - 1.0 - p.x);
  vec2 inY = vec2(p.y - hi.x - 1.0, hi.y - 1.0 - p.y);
  float panel = min(min(inX.x, inX.y), min(inY.x, inY.y));
  if (hi.y - hi.x > 3.5 && panel > 0.0) {
    if (panel < 0.11) {
      Stone s = course(min(inX.x, inX.y) < min(inY.x, inY.y) ? p.yx : p, vec2(0.22, 1.0), 0.0);
      return pave(s, brick, dark, 0.02, 0.36, px, grit, lean, gloss);
    }
    vec2 cell = floor(p * 2.0);
    bool turned = mod(cell.x + cell.y, 2.0) > 0.5;
    vec2 q = turned ? p.yx : p;
    Stone s = course(q, vec2(0.5, 0.25), 0.0);
    s.id += turned ? 77.0 : 0.0;
    return pave(s, weave, dark, 0.02, 0.3, px, grit, lean, gloss);
  }
  Stone s = course(p, vec2(0.5, 0.25), 0.5);
  return pave(s, sett, dark, 0.024, 0.32, px, grit, lean, gloss);
}`;

const GROUND_COLOR = /* glsl */ `
  vec2 gp = vAt.xz;
  vec2 gLean = vec2(0.0);
  float gGloss = 0.0;
  {
    vec2 gpx = dFdx(gp);
    vec2 gpy = dFdy(gp);
    float px = max(fwidth(gp.x), fwidth(gp.y));
    vec4 broad = texture2D(uNoise, gp * 0.021);
    vec4 near = texture2D(uNoise, gp * 0.094 + 0.37);
    vec4 fine = texture2D(uNoise, gp * 0.43 + 0.11);
    vec2 tile = floor(gp) - uTiles.xy;
    int kind = kindAt(tile);
    vec4 mask = texture2D(uMask, (gp - uTiles.xy) / uTiles.zw);
    float wander = (near.r - 0.5) * 0.42 + (fine.g - 0.5) * 0.36;
    vec3 c;
    vec4 s;
    float lay = -1.0;
    float amount = 0.0;
    if (kind == 1) {
      c = plazaTone(gp, tile, px, fine.ga, gLean, gGloss);
      // Dust and moss in the low spots.
      c *= 0.93 + 0.14 * broad.r + (near.a - 0.5) * 0.10 + (fine.g - 0.5) * 0.10;
      c = mix(c, c * vec3(0.72, 0.86, 0.58), smoothstep(0.66, 0.92, near.a * 0.7 + broad.g * 0.3) * 0.34);
    } else if (kind == 2) {
      s = surfaceOf(gp, ${LAYER.cobble}.0, gpx, gpy);
      lay = ${LAYER.cobble}.0;
      amount = 1.15;
      c = vec3(0.475, 0.435, 0.385) * s.rgb * (0.88 + 0.24 * broad.r);
    } else if (kind == 3) {
      s = surfaceOf(gp, ${LAYER.soil}.0, gpx, gpy);
      lay = ${LAYER.soil}.0;
      amount = 1.0;
      c = vec3(0.125, 0.072, 0.045) * s.rgb;
      // A kerb of small stones round the bed.
      vec2 f = fract(gp);
      float edge = 9.0;
      vec2 run = vec2(0.0);
      for (int i = 0; i < 4; i++) {
        vec2 d = i == 0 ? vec2(-1.0, 0.0) : i == 1 ? vec2(1.0, 0.0) : i == 2 ? vec2(0.0, -1.0) : vec2(0.0, 1.0);
        if (kindAt(tile + d) == 3) continue;
        float e = i == 0 ? f.x : i == 1 ? 1.0 - f.x : i == 2 ? f.y : 1.0 - f.y;
        if (e < edge) { edge = e; run = i < 2 ? vec2(gp.y, e) : vec2(gp.x, e); }
      }
      if (edge < 0.13) {
        c = pave(course(run, vec2(0.25, 0.13), 0.0), vec3(0.62, 0.57, 0.48), vec3(0.2, 0.17, 0.13), 0.02, 0.25, px, fine.ga, gLean, gGloss);
        lay = -1.0;
      }
    } else {
      // Soft ground: lawn, with paths worn through it. The mask is each one's share, blurred; the noise makes the
      // border wander, and the gravel gives way stone by stone.
      s = surfaceOf(gp, ${LAYER.turf}.0, gpx, gpy);
      float grassFar = max(uGrassFar, uEyeAt.w * smoothstep(${EYE_GRASS.from.toFixed(1)}, ${EYE_GRASS.to.toFixed(1)}, distance(vAt.xz, uEyeAt.xy)));
      vec3 lawn = lawnTone(gp, broad, near) * mix(vec3(0.62) * s.rgb, vec3(0.93), grassFar);
      lawn *= 1.0 - mask.a * 0.35;
      c = lawn;
      lay = ${LAYER.turf}.0;
      amount = 0.9 * (1.0 - grassFar);
      if (mask.r > 0.02) {
        vec4 g = surfaceOf(gp, ${LAYER.gravel}.0, gpx, gpy);
        float worn = mask.r + wander * 0.52 + (g.a - 0.5) * 0.22;
        float path = smoothstep(0.44, 0.44 + max(0.10, px * 1.5), worn);
        vec3 gravel = vec3(0.60, 0.475, 0.325) * g.rgb * (0.86 + 0.26 * broad.a + 0.12 * near.r);
        // Darker and greener at the verge, paler down the middle where people walk.
        gravel *= mix(vec3(0.66, 0.70, 0.52), vec3(1.04), smoothstep(0.42, 0.86, worn));
        c = mix(lawn, gravel, path);
        if (path > 0.5) { lay = ${LAYER.gravel}.0; s = g; amount = 0.95; }
      }
      // Fallen leaves, in drifts.
      if (uLitter.w > 0.0) {
        vec2 lp = gp * 7.0;
        vec2 li = floor(lp);
        float lr = dappleHash(vec3(li, 5.0));
        vec2 lf = fract(lp) - 0.5 - (vec2(dappleHash(vec3(li, 6.0)), dappleHash(vec3(li, 7.0))) - 0.5) * 0.5;
        float turn = lr * 40.0;
        lf = vec2(lf.x * cos(turn) + lf.y * sin(turn), -lf.x * sin(turn) + lf.y * cos(turn));
        float leaf = step(abs(lf.x) * 1.5 + abs(lf.y), 0.32) * step(1.0 - uLitter.w * (0.12 + 0.5 * mask.a + 0.2 * near.r), lr);
        vec3 tone = mix(uLitter.rgb, uLitter.rgb * vec3(1.15, 0.62, 0.35), dappleHash(vec3(li, 8.0)));
        c = mix(c, tone * (0.7 + 0.5 * dappleHash(vec3(li, 9.0))), leaf * smoothstep(0.10, 0.05, px));
      }
      // The pond's bank and bed: turf to mud to silt and pebbles.
      if (kind == 5 || kind == 4) {
        vec4 bed = surfaceOf(gp, ${LAYER.gravel}.0, gpx, gpy);
        float down = smoothstep(-0.03, -0.15, vAt.y + wander * 0.09);
        vec3 mud = mix(vec3(0.27, 0.20, 0.125), vec3(0.23, 0.235, 0.16), smoothstep(-0.25, -0.75, vAt.y)) * bed.rgb;
        c = mix(c, mud, down);
        if (down > 0.5) { lay = ${LAYER.gravel}.0; s = bed; amount = 0.9; }
      }
      // The beach.
      if (vShore < 4.0) {
        vec4 sand = surfaceOf(gp, ${LAYER.sand}.0, gpx, gpy);
        float beach = smoothstep(${(TURF_ENDS + 0.12).toFixed(2)}, ${(TURF_ENDS - 0.12).toFixed(2)}, vShore + wander * 0.9 + (s.a - 0.5) * 0.5);
        vec3 tone = vec3(0.80, 0.665, 0.455) * sand.rgb * (0.90 + 0.18 * broad.r);
        // Weed and foam left in a line by the last tide, wet sand below it.
        float clump = smoothstep(0.50, 0.72, near.a) * smoothstep(0.42, 0.62, fine.g);
        float line = smoothstep(0.03 + 0.13 * clump, 0.0, abs(vShore - 1.62 - (near.r - 0.5) * 0.9 - (fine.r - 0.5) * 0.2)) * clump;
        tone = mix(tone, vec3(0.20, 0.17, 0.10), line * 0.55);
        float soaked = smoothstep(uWaterAt + 0.075 + (near.g - 0.5) * 0.05, uWaterAt + 0.01, vAt.y);
        tone *= mix(vec3(1.0), vec3(0.62, 0.55, 0.45), soaked);
        c = mix(c, tone, beach);
        if (beach > 0.5) { lay = ${LAYER.sand}.0; s = sand; amount = 0.85 * (1.0 - soaked * 0.5); }
      }
    }
    // Snow: deep on the lawns and the sand, trodden on the paths, swept into the joints and corners of the square.
    if (uSnowE > 0.001 && vAt.y > uWaterAt - 0.02) {
      float grain = dappleHash(vec3(floor(gp * 22.0), 3.0));
      float lies = kind == 1 ? 0.30 + 0.75 * smoothstep(0.50, 0.80, near.r * 0.6 + broad.a * 0.4)
        : kind == 2 ? 0.42 + 0.7 * smoothstep(0.45, 0.75, near.a)
        : 1.0 - smoothstep(0.42, 0.85, mask.r + wander * 0.5) * (0.72 - 0.75 * smoothstep(0.45, 0.72, near.r));
      if (vShore < 1.5) lies *= smoothstep(0.75, 1.5, vShore);
      float cover = clamp(lies + (fine.g - 0.5) * 0.35, 0.0, 0.98) * uSnowE;
      vec3 snow = mix(vec3(0.74, 0.80, 0.90), vec3(0.90, 0.925, 0.96), smoothstep(0.25, 0.75, near.r * 0.6 + fine.r * 0.4)) + step(0.992, grain) * 0.25;
      c = mix(c, snow, cover);
      amount *= 1.0 - cover;
      // Drifts: the light finds their slopes.
      float h0 = near.r * 0.6 + fine.r * 0.25;
      float hx = driftAt(gp + vec2(0.22, 0.0), gpx, gpy);
      float hz = driftAt(gp + vec2(0.0, 0.22), gpx, gpy);
      gLean = mix(gLean, -vec2(hx - h0, hz - h0) * 2.6, cover);
    }
    if (lay >= 0.0) gLean -= surfaceLean(gp, lay, s.a, gpx, gpy) * amount * 2.6 * smoothstep(0.11, 0.03, px);
    diffuseColor.rgb = c;
  }`;

const GROUND_NORMAL = /* glsl */ `#include <normal_fragment_maps>
  {
    vec3 up = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
    up = normalize(up + vec3(gLean.x, 0.0, gLean.y));
    normal = normalize((viewMatrix * vec4(up, 0.0)).xyz);
  }`;

/** Shared by the ground and the grass of the town that is built: `terrain` sets the colours, `grass3d.ts` the rest. */
export const TERRAIN = {
  uLush: { value: new THREE.Color() },
  uSunny: { value: new THREE.Color() },
  uDry: { value: new THREE.Color() },
  /** 1 once the camera is so far out that the blades are not drawn: the ground takes on their tone. */
  uGrassFar: { value: 0 },
  /** From eye level: where the eye is (x, z), and 1 in w. The blades sink into the ground as they get far from it. */
  uEyeAt: { value: new THREE.Vector4(0, 0, 0, 0) },
  uLitter: { value: new THREE.Vector4(0.5, 0.2, 0.04, 0) },
};

/** The island's ground, lit and textured, for `map`. `shade` is a share of dark per point under fixed scenery. */
export interface Land {
  mesh: THREE.Mesh;
  /** Bare, damp ground under a tree or a house: the grass thins out there. */
  shade: (x: number, z: number, r: number) => void;
  /** The ground's own mask, 0 to 1: how much of it is path, and how shaded it is. */
  pathAt: (x: number, z: number) => number;
  shadeAt: (x: number, z: number) => number;
}
export function terrain(island: Island): Land {
  const { map, width: W, depth: D } = island;
  const { look } = seasonLookNow();
  const tones = lawnTones(look);
  TERRAIN.uLush.value.copy(tones.lush);
  TERRAIN.uSunny.value.copy(tones.sunny);
  TERRAIN.uDry.value.copy(tones.dry);
  TERRAIN.uLitter.value.w = bakedLook(look).litter;

  const kinds = new Uint8Array(W * D);
  const path = new Float32Array(W * D);
  for (let j = 0; j < D; j++)
    for (let i = 0; i < W; i++) {
      const s = surfaceAt(map, i - MARGIN + map.x0, j - MARGIN + map.y0);
      kinds[j * W + i] = KIND[s] ?? 0;
      path[j * W + i] = s === "path" ? 1 : 0;
    }
  const kindTex = new THREE.DataTexture(kinds, W, D, THREE.RedFormat);
  kindTex.needsUpdate = true;
  // The mask: how much of the ground round each point is path (a small blur, so corners round off), and shade.
  const [w, d] = [W * FINE, D * FINE];
  const data = new Uint8Array(w * d * 4);
  const pathAt = (x: number, z: number): number => {
    const i = Math.floor(x);
    const j = Math.floor(z);
    if (i < 0 || j < 0 || i >= W || j >= D) return 0;
    // Paving next door counts: a path runs up to it at its full width.
    return kinds[j * W + i] === 1 || kinds[j * W + i] === 2 || kinds[j * W + i] === 4 ? 1 : path[j * W + i]!;
  };
  // Blurred along the rows, then down the columns.
  const rows = new Float32Array(w * d);
  const REACH = 2;
  for (let y = 0; y < d; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let a = -REACH; a <= REACH; a++) sum += pathAt((x + a + 0.5) / FINE, (y + 0.5) / FINE);
      rows[y * w + x] = sum;
    }
  for (let y = 0; y < d; y++)
    for (let x = 0; x < w; x++) {
      let sum = 0;
      for (let b = -REACH; b <= REACH; b++) sum += rows[Math.min(d - 1, Math.max(0, y + b)) * w + x]!;
      data[(y * w + x) * 4] = Math.round((sum / (REACH * 2 + 1) ** 2) * 255);
    }
  const mask = new THREE.DataTexture(data, w, d);
  mask.magFilter = mask.minFilter = THREE.LinearFilter;
  mask.needsUpdate = true;

  const fountain = map.find("F");
  const xs = fountain.map(([x]) => x);
  const ys = fountain.map(([, y]) => y);
  const cx = fountain.length ? (Math.min(...xs) + Math.max(...xs) + 1) / 2 - map.x0 + MARGIN : -99;
  const cz = fountain.length ? (Math.min(...ys) + Math.max(...ys) + 1) / 2 - map.y0 + MARGIN : -99;
  const mat = toon("#ffffff").clone();
  // It lays its own snow (`snow3d.ts` can only guess what is lawn).
  mat.userData = { dynamic: true, snowy: true };
  addPatch(mat, "ground", (sh: Shader) => {
    Object.assign(sh.uniforms, TERRAIN, {
      uSurfaces: SURFACES,
      uKinds: { value: kindTex },
      uMask: { value: mask },
      uTiles: { value: new THREE.Vector4(0, 0, W, D) },
      uPlaza: {
        value: new THREE.Vector4(
          PLAZA.left - map.x0 + MARGIN,
          PLAZA.top - map.y0 + MARGIN,
          PLAZA.right + 1 - map.x0 + MARGIN,
          PLAZA.bottom + 1 - map.y0 + MARGIN,
        ),
      },
      uCentre: { value: new THREE.Vector4(cx, cz, 0, 0) },
      uWaterAt: { value: WATER_LEVEL },
      uSnowE: FLAT.uSnowE,
      uNoise: SHADE.uNoise,
    });
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float shore;\nvarying float vShore;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\n  vShore = shore;");
    sh.fragmentShader = sh.fragmentShader
      .replace("void main() {", `${GROUND_PARS}\nvoid main() {`)
      .replace("#include <map_fragment>", GROUND_COLOR)
      .replace("} else if (vSurf.z < -0.5 && uShadeK.w > 0.0) {", "} else if (false) {")
      .replace("#include <normal_fragment_maps>", GROUND_NORMAL);
  });
  const mesh = new THREE.Mesh(island.geometry(), mat);
  mesh.name = "ground";
  // Last of the solid things: its paint is the dearest in town, and much of it lies behind houses and leaves.
  mesh.renderOrder = 5;
  mesh.receiveShadow = true;
  mesh.userData.nosee = true;
  mesh.userData.live = true;
  // With the still things: the light field's picture from above has to have the lawns in it.
  mesh.layers.set(STATIC_LAYER);
  mesh.userData.onDispose = () => {
    kindTex.dispose();
    mask.dispose();
  };
  const read = (channel: number) => (x: number, z: number) => {
    const [i, j] = [Math.floor(x * FINE), Math.floor(z * FINE)];
    return i < 0 || j < 0 || i >= w || j >= d ? 0 : data[(j * w + i) * 4 + channel]! / 255;
  };
  const shade = (x: number, z: number, r: number) => {
    const [x0, x1] = [Math.max(0, Math.floor((x - r) * FINE)), Math.min(w - 1, Math.ceil((x + r) * FINE))];
    const [y0, y1] = [Math.max(0, Math.floor((z - r) * FINE)), Math.min(d - 1, Math.ceil((z + r) * FINE))];
    for (let y = y0; y <= y1; y++)
      for (let xx = x0; xx <= x1; xx++) {
        const q = Math.hypot((xx + 0.5) / FINE - x, (y + 0.5) / FINE - z) / r;
        const o = (y * w + xx) * 4 + 3;
        data[o] = Math.max(data[o]!, Math.round(clamp01(1 - q) * 255));
      }
    mask.needsUpdate = true;
  };
  return { mesh, shade, pathAt: read(0), shadeAt: read(3) };
}
