/**
 * What grows low on the island, on High and Ultra: lawns of short tufts, longer grass at the verges and in the
 * meadows, reeds in the pond, marram on the dunes, and flowers. A tuft is a handful of slips lit as one
 * (`engine/flatlit.ts`), its root the colour of the ground it stands in. It leans with the wind and away from feet.
 * From far out blades are finer than a pixel: they shrink into the ground, which takes on their tone.
 */

import {
  BEACH_ENDS,
  COAST,
  COBBLE,
  CROSSING,
  GARAGE,
  GARAGE_DOOR,
  LIGHTHOUSE,
  PLANKS,
  ROAD,
  SAND,
  SEA,
  TOWN_HALL,
  TOWNHOUSE,
} from "@tokenmaxxing/core/old-town.ts";
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { FLAT_FRAGMENT, FLAT_VERTEX, flatMaterial } from "../engine/flatlit.ts";
import { seeded } from "../kit/kit.ts";
import { hash, MARGIN } from "./ground3d.ts";
import { drift, EYE_GRASS, Island, LAWN_GLSL, TERRAIN, TURF_ENDS } from "./terrain3d.ts";

/** The side of a patch drawn at once, in world units. */
const PATCH = 16;
/** Pixels to a unit where blades start to show, and where they stand full height. */
const FADE_FROM = 15;
const FADE_TO = 30;
/** ... and from where every tuft is drawn, at its own width. */
const CLOSE = 90;
/** Half a blade's width at its foot, the fewest pixels it is drawn across, and the most it is widened for that. */
const BLADE = 0.0145;
const BLADE_PX = 2.8;
const MOST_WIDE = 2.6;
/**
 * From eye level: how many times its own width a blade underfoot is drawn, and the most one far off is; the fewest pixels
 * it is across; between which distances it turns to face the eye, as one seen edge on is a hair however wide; and from
 * how many pixels to a unit its tip and root begin to differ, and where they differ in full. Without all four, a lawn
 * across the street glitters with every step.
 */
const EYE_BLADE = { near: 1.35, far: 6, px: 4.5, turns: [2, 6], differs: [60, 200] } as const;
/** How wide a long blade still is at its tip: run out to a point, its end is finer than a pixel and breaks into dots. */
const BLUNT = 0.36;
/** How many people the grass leans away from at once, and how far round each. */
const FEET = 8;
const STEP = 0.42;

const GRASS = {
  /** 0 to 1: how much of their height the blades have at this zoom. */
  uShow: { value: 1 },
  /** How many times their own width the blades are drawn, and how far tips and roots differ, 0 to 1. */
  uBlade: { value: new THREE.Vector2(1, 1) },
  uFeet: { value: Array.from({ length: FEET }, () => new THREE.Vector4(0, 0, 0, 0)) },
};

const TUFT_VERTEX = /* glsl */ `
attribute vec3 blade;
attribute vec2 half1;
attribute vec4 aAt;
attribute vec4 aLook;
varying vec3 vPaint;
varying float vCutZ;
${FLAT_VERTEX}
${LAWN_GLSL}
uniform float uShow;
uniform vec2 uBlade;
uniform vec4 uFeet[${FEET}];
uniform vec4 uEyeAt;
void main() {
  float off = distance(aAt.xz, uEyeAt.xy);
  float shown = uShow * (1.0 - uEyeAt.w * smoothstep(${EYE_GRASS.from.toFixed(1)}, ${EYE_GRASS.to.toFixed(1)}, off));
  // From eye level each tuft by its own distance, as 'grassFor' does it for a whole view from above ('EYE_BLADE').
  float px = uEyeAt.z / max(off, 0.5);
  float wide = mix(uBlade.x, clamp(${(EYE_BLADE.px / (BLADE * 2)).toFixed(2)} / px, ${EYE_BLADE.near.toFixed(2)}, ${EYE_BLADE.far.toFixed(2)}), uEyeAt.w);
  float apart = mix(uBlade.y, smoothstep(${EYE_BLADE.differs.map((n) => n.toFixed(1)).join()}, px), uEyeAt.w);
  // position: the blade's foot (x, z) and how far up it this corner is (y). blade: lean x, lean z, its height.
  // half1: from the blade's middle out to this corner.
  float c = cos(aAt.w);
  float s = sin(aAt.w);
  mat2 turn = mat2(c, s, -s, c);
  float kind = aLook.z;
  float tall = aLook.x * blade.z * shown;
  vec2 across = turn * half1;
  vec2 right1 = normalize(vec2(viewMatrix[0][0], viewMatrix[2][0]));
  vec2 facing = right1 * length(half1) * sign(dot(across, right1));
  across = mix(across, facing, uEyeAt.w * smoothstep(${EYE_BLADE.turns.map((n) => n.toFixed(1)).join()}, off));
  vec2 foot = aAt.xz + turn * position.xz * aLook.y * (0.4 + 0.6 * shown) + across * wide;
  vec3 root = vec3(foot.x, aAt.y, foot.y);
  vec2 lean = turn * blade.xy;
  float up = position.y;
  vec3 push = windAt(root);
  vec2 bend = lean * 0.42 + push.xz * (0.16 + 0.10 * aLook.x);
  // Feet press it down and aside.
  float press = 0.0;
  for (int i = 0; i < ${FEET}; i++) {
    vec4 f = uFeet[i];
    if (f.w <= 0.0) continue;
    vec2 to = foot - f.xy;
    float near = 1.0 - smoothstep(0.08, f.z, length(to));
    bend += normalize(to + 1e-4) * near * 1.3 * f.w;
    press = max(press, near * f.w);
  }
  tall *= 1.0 - press * 0.55;
  // Snow buries the lawn; only the longest blades stand out of it.
  tall *= 1.0 - uSnowE * (kind < 1.5 && aLook.w > 0.12 ? 1.0 : 0.5);
  vec3 world = root + vec3(bend.x * up * up * tall, up * tall, bend.y * up * up * tall);
  vec4 mv = viewMatrix * vec4(world, 1.0);
  gl_Position = projectionMatrix * mv;
  vCutZ = 1e6;
  vec4 broad = textureLod(uNoise, foot * 0.021, 0.0);
  vec4 near4 = textureLod(uNoise, foot * 0.094 + 0.37, 0.0);
  vec3 tone = lawnTone(foot, broad, near4);
  float r = aLook.w;
  vec3 tip;
  if (kind < 1.5) {
    tip = tone * mix(vec3(1.12), mix(vec3(1.26, 1.28, 1.0), vec3(1.66, 1.46, 1.16), r) * (kind < 0.5 ? 1.0 : 1.08), apart);
    tone *= mix(0.84, kind < 0.5 ? 0.50 : 0.40, apart);
  } else if (kind < 2.5) {
    tone = mix(uLush * 0.42, vec3(0.05, 0.085, 0.035), 0.5);
    tip = mix(uSunny * 0.95, vec3(0.50, 0.42, 0.20), 0.25 + 0.55 * r);
  } else {
    tone = vec3(0.13, 0.15, 0.075);
    tip = mix(vec3(0.42, 0.50, 0.30), vec3(0.74, 0.65, 0.38), r);
  }
  vec3 n = normalize(vec3(lean.x * 0.35 + bend.x * 0.25, 1.0, lean.y * 0.35 + bend.y * 0.25));
  vec3 light = litAt(root + vec3(0.0, 0.10, 0.0), n, 0.25, 0.25);
  vec3 paint = mix(tone, tip, up * (0.45 + 0.55 * up));
  // As the blades sink into the ground they go its colour, or their dark feet would speckle it.
  if (kind < 1.5) paint = mix(lawnTone(foot, broad, near4), paint, shown);
  paint = mix(paint, vec3(0.90, 0.94, 0.99), uSnowE * smoothstep(0.15, 0.75, up) * 0.85);
  vPaint = paint * light;
  // Buried or sunk to nothing: gone, not a dark sliver lying on the snow.
  if (tall < 0.006) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FLOWER_VERTEX = /* glsl */ `
attribute vec3 petal;
attribute vec4 aAt;
attribute vec4 aLook;
varying vec3 vPaint;
varying float vCutZ;
${FLAT_VERTEX}
uniform float uShow;
uniform vec4 uFeet[${FEET}];
uniform vec3 uPetals[8];
uniform vec3 uHearts[8];
uniform vec3 uLush;
void main() {
  float c = cos(aAt.w);
  float s = sin(aAt.w);
  mat2 turn = mat2(c, s, -s, c);
  // petal: which part (0 stem, 1 petal, 2 heart), how far out, a random number per petal.
  int kind = int(aLook.z);
  float tall = aLook.x * uShow;
  vec3 root = aAt.xyz;
  vec3 push = windAt(root);
  vec2 bend = push.xz * 0.2 + vec2(c, s) * 0.08;
  for (int i = 0; i < ${FEET}; i++) {
    vec4 f = uFeet[i];
    vec2 to = root.xz - f.xy;
    bend += normalize(to + 1e-4) * (1.0 - smoothstep(0.08, f.z + 0.01, length(to))) * 1.5 * f.w;
  }
  bool stem = petal.x < 0.5;
  float up = stem ? position.y : 1.0;
  vec3 head = stem ? vec3(position.x, 0.0, position.z) : position * aLook.y * uShow;
  // A flower turns its face a little to the sun.
  head.y += dot(head.xz, normalize(uSunW.xz + 1e-4)) * -0.35;
  head.xz = turn * head.xz;
  vec3 world = root + vec3(bend.x * up * tall, up * tall, bend.y * up * tall) + head;
  gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
  vCutZ = 1e6;
  vec3 paint = stem ? uLush * mix(0.45, 0.9, up) : petal.x < 1.5 ? uPetals[kind] * mix(0.78, 1.12, petal.y) * (0.9 + 0.2 * petal.z) : uHearts[kind];
  vec3 light = litAt(root + vec3(0.0, 0.12, 0.0), vec3(0.0, 1.0, 0.0), 0.2, 0.0);
  vPaint = paint * light * (stem ? 1.0 : 1.08);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vPaint;
${FLAT_FRAGMENT}
void main() { gl_FragColor = vec4(vPaint, 0.0); }`;

/** Danish meadow flowers: ox-eye daisy, buttercup, poppy, cornflower, clover, chicory, thrift, dandelion. */
const PETALS = ["#fbfaf4", "#f7cf2e", "#df3b2c", "#4f74dc", "#d98bc0", "#93a6ee", "#f09ab4", "#f5bf23"];
const HEARTS = ["#f0b429", "#dba21c", "#2a2226", "#33407e", "#b35f97", "#5f6fc0", "#d56f92", "#dc8f17"];

function tuftGeometry(
  blades: number,
  spread: number,
  wide: number,
  seed: number,
  curved: boolean,
): THREE.BufferGeometry {
  const rnd = seeded(seed);
  const pos: number[] = [];
  const blade: number[] = [];
  const half: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + rnd();
    const r = Math.sqrt(rnd()) * spread;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    const lean = [Math.cos(a) * (0.3 + rnd() * 0.9), Math.sin(a) * (0.3 + rnd() * 0.9)];
    const tall = 0.6 + rnd() * 0.55;
    const face = rnd() * Math.PI;
    const w = wide * (0.75 + rnd() * 0.5);
    const [dx, dz] = [Math.cos(face) * w, Math.sin(face) * w];
    // A long blade curves over in two steps; a lawn's is one triangle.
    const spike: [number, number, number][] = [
      [x - dx, 0, z - dz],
      [x + dx, 0, z + dz],
      [x, 1, z],
    ];
    const curve: [number, number, number][] = [
      [x - dx, 0, z - dz],
      [x + dx, 0, z + dz],
      [x + dx * 0.72, 0.55, z + dz * 0.72],
      [x - dx, 0, z - dz],
      [x + dx * 0.72, 0.55, z + dz * 0.72],
      [x - dx * 0.72, 0.55, z - dz * 0.72],
      [x - dx * 0.72, 0.55, z - dz * 0.72],
      [x + dx * 0.72, 0.55, z + dz * 0.72],
      [x + dx * BLUNT, 1, z + dz * BLUNT],
      [x - dx * 0.72, 0.55, z - dz * 0.72],
      [x + dx * BLUNT, 1, z + dz * BLUNT],
      [x - dx * BLUNT, 1, z - dz * BLUNT],
    ];
    for (const c of curved ? curve : spike) {
      pos.push(x, c[1], z);
      half.push(c[0] - x, c[2] - z);
      blade.push(lean[0]!, lean[1]!, tall);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("blade", new THREE.Float32BufferAttribute(blade, 3));
  g.setAttribute("half1", new THREE.Float32BufferAttribute(half, 2));
  return g;
}

function flowerGeometry(): THREE.BufferGeometry {
  const pos: number[] = [];
  const petal: number[] = [];
  const put = (x: number, y: number, z: number, part: number, out: number, r: number) => {
    pos.push(x, y, z);
    petal.push(part, out, r);
  };
  for (const [x, y, z] of [
    [-0.008, 0, 0],
    [0.008, 0, 0],
    [0, 1, 0],
    [0, 0, -0.008],
    [0, 0, 0.008],
    [0, 1, 0],
  ] as const)
    put(x, y, z, 0, 0, 0);
  const n = 7;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const w = 0.36;
    put(0, 0, 0, 1, 0, i / n);
    put(Math.cos(a - w), 0.18, Math.sin(a - w), 1, 1, i / n);
    put(Math.cos(a + w), 0.18, Math.sin(a + w), 1, 1, i / n);
  }
  for (let i = 0; i < 4; i++) {
    const [a, b] = [(i / 4) * Math.PI * 2, ((i + 1) / 4) * Math.PI * 2];
    put(0, 0.32, 0, 2, 0, 0);
    put(Math.cos(a) * 0.32, 0.12, Math.sin(a) * 0.32, 2, 0, 0);
    put(Math.cos(b) * 0.32, 0.12, Math.sin(b) * 0.32, 2, 0, 0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("petal", new THREE.Float32BufferAttribute(petal, 3));
  return g;
}

/**
 * Tiles whose ground nothing grows on: the fountain, stalls and boards, what the old town is built of, the roads, the
 * beach and the sea. A lot's lawn grows up to its house.
 */
const BUILT = new Set([
  ..."FGNo★♛KŴǺȢ",
  COBBLE,
  CROSSING,
  GARAGE,
  GARAGE_DOOR,
  LIGHTHOUSE,
  PLANKS,
  ROAD,
  SAND,
  SEA,
  TOWN_HALL,
  TOWNHOUSE,
]);
/** Ground a building stands on: min x, min z, max x, max z. */
export type Footprint = readonly [number, number, number, number];

/** Says whether (x, z) is within any of `footprints`. It is asked for every blade of grass, so it looks by the tile. */
export function takenBy(footprints: readonly Footprint[]): (x: number, z: number) => boolean {
  const on = new Map<number, Footprint[]>();
  const key = (i: number, j: number) => j * 8192 + i;
  for (const f of footprints)
    for (let j = Math.floor(f[1]); j <= f[3]; j++)
      for (let i = Math.floor(f[0]); i <= f[2]; i++) {
        const here = on.get(key(i, j));
        if (here) here.push(f);
        else on.set(key(i, j), [f]);
      }
  return (x, z) => {
    for (const f of on.get(key(Math.floor(x), Math.floor(z))) ?? NOTHING)
      if (x > f[0] && x < f[2] && z > f[1] && z < f[3]) return true;
    return false;
  };
}
const NOTHING: readonly Footprint[] = [];

/**
 * Numbers kept for a tuft or a flower: where it stands (x, y, z), how tall, how wide, and what it is: lawn, long grass,
 * reeds or marram, or which of `PETALS`.
 */
const EACH = 6;
/**
 * What is sown, by the patch it is drawn with. Plain numbers in a row: there are a few hundred thousand blades, and an
 * object for each was most of what sowing them cost.
 */
class Seedbed {
  readonly patches = new Map<number, number[]>();
  private key = Number.NaN;
  private patch: number[] = [];

  add(x: number, y: number, z: number, tall: number, wide: number, kind: number): void {
    const key = Math.floor(x / PATCH) * 4096 + Math.floor(z / PATCH);
    // The next one is nearly always in the same patch.
    if (key !== this.key) {
      this.key = key;
      const known = this.patches.get(key);
      this.patch = known ?? [];
      if (!known) this.patches.set(key, this.patch);
    }
    this.patch.push(x, y, z, tall, wide, kind);
  }
}

/**
 * Sows the island. `pathAt` and `shadeAt` are the ground's own mask (`terrain`): grass stops where the gravel starts
 * and thins under trees. Nothing grows inside the `footprints`.
 */
export function sow(
  island: Island,
  look: SeasonLook,
  pathAt: (x: number, z: number) => number,
  shadeAt: (x: number, z: number) => number,
  footprints: readonly Footprint[],
): THREE.Group {
  const { map, width: W, depth: D } = island;
  const rnd = seeded(4177);
  const [lawn, tall, flowers] = [new Seedbed(), new Seedbed(), new Seedbed()];
  const edge = 7;
  const built = takenBy(footprints);
  const inTown = (i: number, j: number) => i >= MARGIN && j >= MARGIN && i < W - MARGIN && j < D - MARGIN;
  // Not on the beach, nor out where only the harbour is.
  const lawns = island.beach - (BEACH_ENDS + 1 - COAST);
  for (let j = -edge; j < lawns; j++)
    for (let i = -edge; i < W + edge; i++) {
      const ch = inTown(i, j) ? map.at(i - MARGIN + map.x0, j - MARGIN + map.y0) : ".";
      if (BUILT.has(ch) || ch === ":") continue;
      const wild = !inTown(i, j);
      const meadow = ch === '"' && pathAt(i + 0.5, j + 0.5) < 0.2;
      const n = wild ? 24 : 34;
      for (let k = 0; k < n; k++) {
        const [x, z] = [i + rnd(), j + rnd()];
        const [r, q] = [rnd(), rnd()];
        const path = pathAt(x, z);
        if (path > 0.44 + (r - 0.5) * 0.14) continue;
        if (built(x, z)) continue;
        const s = wild ? island.shore(x, z) : 9;
        // The town is flat but for the pond's banks; out past it the ground falls to the sea.
        const y = wild ? Island.fall(s) : ch === "~" ? island.height(x, z) : 0;
        if (y < -0.045 || s < TURF_ENDS - 0.1 + (r - 0.5) * 0.7) continue;
        const shade = shadeAt(x, z);
        if (shade > 0.72 && q < 0.7) continue;
        // Longer where nobody mows: at the verge of a path, round trunks and posts, and in drifts out by the coast.
        const verge = path > 0.12 ? 1 : 0;
        const drifted = wild ? 0.5 + 0.9 * Math.max(0, drift(x * 0.35, z * 0.35, 5)) : 0;
        const h =
          0.082 +
          r * 0.05 +
          verge * q * 0.07 +
          shade * q * 0.1 +
          drifted * 0.09 +
          (meadow ? 0.05 + q * 0.13 : 0);
        lawn.add(x, y, z, h, 1, h > 0.17 ? 1 : 0);
      }
      if (meadow && hash(i, j, 9) >= look.dormant) {
        for (let k = 0; k < 11; k++) {
          const kind = [0, 2, 3, 1, 4, 5][Math.floor(rnd() * 6)]!;
          const [x, z] = [i + rnd(), j + rnd()];
          const [r, q] = [rnd(), rnd()];
          if (pathAt(x, z) > 0.3 || built(x, z)) continue;
          flowers.add(x, 0, z, 0.17 + r * 0.13, 0.042 + q * 0.02, kind);
        }
      } else if (ch === "." || ch === "H" || wild) {
        // Daisies and dandelions in the lawns, thrift by the sea, in loose drifts.
        const thick =
          Math.max(0, drift(i * 0.23, j * 0.23, 6) - 0.05) * (1 - look.dormant) * (1 - look.turn * 0.7);
        for (let k = 0; k < 7; k++) {
          if (rnd() > thick * 1.5) continue;
          const [x, z] = [i + rnd(), j + rnd()];
          const s = wild ? island.shore(x, z) : 9;
          if (pathAt(x, z) > 0.2 || s < TURF_ENDS + 0.2 || built(x, z)) continue;
          const kind = wild ? (rnd() < 0.55 ? 6 : 0) : rnd() < 0.72 ? 0 : 7;
          const high = 0.09 + rnd() * 0.06 + (wild ? 0.05 : 0);
          flowers.add(x, island.height(x, z), z, high, 0.028 + rnd() * 0.012, kind);
        }
      }
    }
  const open = island.ponds.flatMap(({ box, tiles }) =>
    tiles.filter(([x, y]) => map.at(x, y) === "~").map(([x, y]) => [box, x, y] as const),
  );
  // Reeds in clumps where a pond is shallow. Few on the side the camera looks from: they would hide the water.
  for (const [pond, tx, ty] of open) {
    const [i, j] = [tx - map.x0 + MARGIN, ty - map.y0 + MARGIN];
    for (let k = 0; k < 40; k++) {
      const [x, z, q] = [i + rnd(), j + rnd(), rnd()];
      const y = island.height(x, z);
      if (y > -0.04 || y < -0.36 || built(x, z)) continue;
      const near = (x - pond.x) / (pond.z - pond.x) + (z - pond.y) / (pond.w - pond.y) - 1;
      if (drift(x * 0.8, z * 0.8, 7) < 0.16 + 0.3 * Math.max(0, near + 0.35) || q < near * 1.1) continue;
      tall.add(x, y, z, 0.42 + rnd() * 0.36 - y * 0.6, 0.7, 2);
    }
  }
  // Marram on the dunes: tussocks along the turf's edge.
  for (const o of island.spots(0.42, (i) => TURF_ENDS - 0.55 + hash(i, 1, 81) * 1.5)) {
    if (drift(o.x * 0.33, o.z * 0.33, 8) < -0.12) continue;
    const n = 2 + Math.floor(rnd() * 4);
    for (let k = 0; k < n; k++) {
      const [x, z] = [o.x + (rnd() - 0.5) * 0.4, o.z + (rnd() - 0.5) * 0.4];
      if (island.shore(x, z) < 1.6 || pathAt(x, z) > 0.3 || built(x, z)) continue;
      tall.add(x, island.height(x, z) - 0.01, z, 0.24 + rnd() * 0.22, 0.85, 3);
    }
  }

  const group = new THREE.Group();
  group.name = "grass";
  group.userData.live = true;
  const uniforms = { ...TERRAIN, ...GRASS };
  const blades = flatMaterial({ vertexShader: TUFT_VERTEX, fragmentShader: FRAGMENT, uniforms });
  const heads = flatMaterial({
    vertexShader: FLOWER_VERTEX,
    fragmentShader: FRAGMENT,
    uniforms: {
      ...uniforms,
      uPetals: { value: PETALS.map((h) => new THREE.Color(h)) },
      uHearts: { value: HEARTS.map((h) => new THREE.Color(h)) },
    },
  });
  const bases = [
    tuftGeometry(9, 0.13, BLADE, 5, false),
    tuftGeometry(9, 0.1, 0.0125, 6, true),
    flowerGeometry(),
  ];
  const lay = (sown: Seedbed, base: THREE.BufferGeometry, mat: THREE.Material, name: string) => {
    for (const p of sown.patches.values()) {
      const n = p.length / EACH;
      // In no order, so that any share of a patch is an even thinning of it.
      const order = new Uint32Array(n);
      for (let i = 0; i < n; i++) order[i] = i;
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        const one = order[i]!;
        order[i] = order[j]!;
        order[j] = one;
      }
      const at = new Float32Array(n * 4);
      const lk = new Float32Array(n * 4);
      const box = new THREE.Box3();
      const { min, max } = box;
      for (let i = 0; i < n; i++) {
        const from = order[i]! * EACH;
        const o = i * 4;
        const x = p[from]!;
        const y = p[from + 1]!;
        const z = p[from + 2]!;
        at[o] = x;
        at[o + 1] = y;
        at[o + 2] = z;
        // Which way it is turned, and a number of its own.
        at[o + 3] = rnd() * Math.PI * 2;
        lk[o] = p[from + 3]!;
        lk[o + 1] = p[from + 4]!;
        lk[o + 2] = p[from + 5]!;
        lk[o + 3] = rnd();
        if (x < min.x) min.x = x;
        if (y < min.y) min.y = y;
        if (z < min.z) min.z = z;
        if (x > max.x) max.x = x;
        if (y > max.y) max.y = y;
        if (z > max.z) max.z = z;
      }
      const g = new THREE.InstancedBufferGeometry();
      for (const [k, a] of Object.entries(base.attributes)) g.setAttribute(k, a);
      g.setAttribute("aAt", new THREE.InstancedBufferAttribute(at, 4));
      g.setAttribute("aLook", new THREE.InstancedBufferAttribute(lk, 4));
      g.instanceCount = n;
      g.boundingBox = box.expandByScalar(0.6);
      g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(g, mat);
      m.name = name;
      m.userData.nopick = true;
      m.userData.live = true;
      m.userData.grass = true;
      m.castShadow = false;
      m.renderOrder = -4;
      m.matrixAutoUpdate = false;
      group.add(m);
    }
  };
  lay(lawn, bases[0]!, blades, "grass:lawn");
  lay(tall, bases[1]!, blades, "grass:tall");
  lay(flowers, bases[2]!, heads, "grass:flowers");
  return group;
}

const nearest: { d: number; x: number; z: number }[] = [];
/** Presses the grass down round whoever stands nearest (`x`, `z`): `people` are their places in the world. */
export function pressGrass(people: Iterable<readonly [number, number]>, x: number, z: number): void {
  nearest.length = 0;
  for (const [px, pz] of people) nearest.push({ d: (px - x) ** 2 + (pz - z) ** 2, x: px, z: pz });
  nearest.sort((a, b) => a.d - b.d);
  GRASS.uFeet.value.forEach((f, i) => {
    const p = nearest[i];
    if (p) f.set(p.x, p.z, STEP, 1);
    else f.w = 0;
  });
}

/**
 * Fits the grass to the zoom (`px` pixels to a world unit) and the tier (`growth`, the share of the lawns' tufts drawn).
 * Returns whether any of it shows.
 */
export function grassFor(grass: THREE.Object3D, px: number, growth: number): boolean {
  if (TERRAIN.uEyeAt.value.w > 0) for (const m of grass.children) m.visible = true;
  TERRAIN.uEyeAt.value.w = 0;
  // Far out, fewer and wider blades: one finer than a pixel comes and goes as the camera moves, and a lawn of them
  // glitters.
  const near = Math.min(1, px / CLOSE);
  const share = Math.round(growth * Math.max(0.4, near) * 20) / 20;
  if (grass.userData.share !== share) {
    grass.userData.share = share;
    for (const m of grass.children) {
      const g = (m as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
      g.instanceCount = Math.ceil(g.getAttribute("aAt").count * (m.name === "grass:lawn" ? share : 1));
    }
  }
  GRASS.uBlade.value.set(
    Math.min(MOST_WIDE, Math.max(1, BLADE_PX / (BLADE * 2 * px))),
    THREE.MathUtils.smoothstep(px, FADE_TO, CLOSE * 1.4),
  );
  const t = Math.min(1, Math.max(0, (px - FADE_FROM) / (FADE_TO - FADE_FROM)));
  const show = t * t * (3 - 2 * t);
  GRASS.uShow.value = show;
  TERRAIN.uGrassFar.value = 1 - show;
  return show > 0.02;
}

/**
 * Fits the grass to an eye at (`x`, `z`), to which a world unit one unit off is `px` pixels: every tuft underfoot, fewer the further off a patch is, none past where the
 * ground takes over (`EYE_GRASS`).
 */
export function grassFrom(
  grass: THREE.Object3D,
  { x, z, px }: { x: number; z: number; px: number },
  growth: number,
): void {
  TERRAIN.uEyeAt.value.set(x, z, px, 1);
  TERRAIN.uGrassFar.value = 0;
  GRASS.uShow.value = 1;
  GRASS.uBlade.value.set(EYE_BLADE.near, 1);
  // Forget the share the zoom had set: the next look from above works it out again.
  grass.userData.share = undefined;
  for (const o of grass.children) {
    const g = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry;
    const s = g.boundingSphere!;
    const far = Math.max(0, Math.hypot(s.center.x - x, s.center.z - z) - s.radius * 0.8);
    o.visible = far < EYE_GRASS.to;
    if (!o.visible) continue;
    const near = 1 - Math.min(1, far / EYE_GRASS.to);
    const share = o.name === "grass:lawn" ? (0.22 + 0.78 * near * near) * growth : 0.4 + 0.6 * near;
    g.instanceCount = Math.ceil(g.getAttribute("aAt").count * Math.min(1, share));
  }
}
