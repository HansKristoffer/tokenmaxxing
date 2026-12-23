/**
 * Things outside: hedges in white planters, flower beds, palms, trees in every season, benches, lamps,
 * the grand fountain, the arcade, a terrace lounge and the street's odds and ends. Same kit as the
 * furniture; flowers are instanced, since a bed holds hundreds.
 */
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import {
  canvasTexture,
  geometryDetail,
  glass,
  glow,
  Model,
  seeded,
  ticks,
  tint,
  toon,
  type V3,
} from "../kit/kit.ts";
import { cast, scrap } from "./cast3d.ts";
import { plant } from "./foliage3d.ts";
import { turnedFountain } from "./fountain3d.ts";

/**
 * Lights that come on at night: `userData.night` is their intensity then. A `street` lamp's also dims
 * while power is expensive (`Fx`'s `lampDim`).
 */
function light(
  m: Model,
  at: V3,
  color: string,
  intensity: number,
  distance = 5,
  street = false,
): THREE.PointLight {
  const lamp = new THREE.PointLight(color, 0, distance, 1.5);
  lamp.position.set(...at);
  lamp.userData.night = intensity;
  lamp.visible = false;
  if (street) lamp.userData.street = true;
  m.add(lamp);
  return lamp;
}

/** Things that glow only at night (lamp heads, windows, light pools): swapped by `setPropsNight`. */
export interface NightGlow {
  mesh: THREE.Mesh;
  day: THREE.Material;
  night: THREE.Material;
}
const PANE_HEAT = 0.22;
const nightGlows: NightGlow[] = [];
const nightListeners = new Set<(on: boolean) => void>();
let propsNight = false;
/** `night`: the glow's colour, or the material to wear at night. */
export function nightGlow(mesh: THREE.Mesh, night: string | THREE.Material): void {
  const entry = {
    mesh,
    day: mesh.material as THREE.Material,
    night: typeof night === "string" ? glow(night) : night,
  };
  // Panes and lamp glass are broad: lit through, not white-hot.
  if (typeof night === "string") entry.night.userData.hot = PANE_HEAT;
  // The static batching builds a day and a night copy and flips between them (`onPropsNight`).
  mesh.userData.nightGlow = entry;
  nightGlows.push(entry);
}
/** Forgets the glows under `root`, when its room is thrown away. */
export function dropPropsNight(root: THREE.Object3D): void {
  const inside = (m: THREE.Object3D) => {
    for (let o: THREE.Object3D | null = m; o; o = o.parent) {
      if (o === root) return true;
    }
    return false;
  };
  for (let i = nightGlows.length - 1; i >= 0; i--) {
    if (inside(nightGlows[i]!.mesh)) nightGlows.splice(i, 1);
  }
}
export const isPropsNight = (): boolean => propsNight;
/** Called with the new state whenever `setPropsNight` runs. */
export function onPropsNight(fn: (on: boolean) => void): () => void {
  nightListeners.add(fn);
  return () => nightListeners.delete(fn);
}
export function setPropsNight(on: boolean): void {
  propsNight = on;
  for (const g of nightGlows) g.mesh.material = on ? g.night : g.day;
  announceNight(on);
}

/** Tells the batches that it is night (or day) without swapping any prop. */
function announceNight(on: boolean): void {
  propsNight = on;
  for (const fn of nightListeners) fn(on);
}

export const LEAF = ["#3f8f3a", "#4fa544", "#5fb84f", "#2f7a32"];

/** A low white planter, `w`×`d`, with a hedge clipped square on top; `color` is its green on the day. */
export function hedge(w: number, d = 0.55, h = 0.55, color = LEAF[1]!): Model {
  const m = new Model();
  if (geometryDetail()) {
    // A stone trough with a clipped hedge grown in it, a unit at a time along its length.
    m.box([w, 0.24, d], "#e9e3d6", [0, 0, 0], 0.03);
    m.box([w + 0.04, 0.05, d + 0.04], "#f4efe4", [0, 0.2, 0], 0.015);
    const [long, across] = w > d ? [w, d] : [d, w];
    const n = Math.max(1, Math.round(long));
    for (let i = 0; i < n; i++) {
      const p = plant("hedge", i + 3);
      const f = ((i + 0.5) / n - 0.5) * (long - 0.06);
      p.position.set(w > d ? f : 0, 0.22, w > d ? 0 : f);
      p.rotation.y = w > d ? 0 : Math.PI / 2;
      p.scale.set((long - 0.06) / n, h / 0.55, (across - 0.05) / 0.5);
      m.add(p);
    }
    return m;
  }
  const greens = color === LEAF[1] ? LEAF : [tint(color, -0.1), color, tint(color, 0.1), tint(color, -0.18)];
  m.box([w, 0.22, d], "#eeeae2", [0, 0, 0], 0.03);
  m.box([w - 0.06, h, d - 0.08], color, [0, 0.2, 0], 0.12);
  const rnd = seeded(Math.round(w * 97 + d * 13));
  const along = w > d;
  const n = Math.round((along ? w : d) * 3.5);
  for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n - 0.5;
    const at: V3 = along
      ? [f * (w - 0.2), 0.2 + h - 0.05, (rnd() - 0.5) * 0.15]
      : [(rnd() - 0.5) * 0.15, 0.2 + h - 0.05, f * (d - 0.2)];
    m.ball(0.14 + rnd() * 0.05, greens[i % 4]!, at, [1, 0.7, 1], 8);
  }
  return m;
}

/** How high the soil is in a `treePlanter`: where its tree stands. */
export const TREE_PLANTER_H = 0.34;

/** A square stone planter for a tree on paving, a tile wide, with greens round where the trunk goes. */
export function treePlanter(): Model {
  const m = new Model();
  m.box([0.9, 0.3, 0.9], "#e8e0cc", [0, 0, 0], 0.03);
  m.box([0.98, 0.07, 0.98], "#f4efe4", [0, 0.28, 0], 0.02);
  m.box([0.78, 0.02, 0.78], "#5e3d28", [0, TREE_PLANTER_H, 0], 0.005);
  for (const [x, z, k] of [
    [-0.24, -0.22, 0],
    [0.25, -0.2, 1],
    [-0.22, 0.24, 2],
    [0.23, 0.25, 3],
  ] as const) {
    if (geometryDetail()) {
      const green = plant(k % 2 ? "bloom" : "bush", k * 7 + 2, 0.5);
      green.position.set(x, TREE_PLANTER_H, z);
      m.add(green);
    } else m.box([0.24, 0.12, 0.24], LEAF[k]!, [x, TREE_PLANTER_H, z], 0);
  }
  // Uplights in the corners, glowing at night (no light of their own: a lamp that lights the scene costs every
  // surface in it).
  for (const x of [-0.36, 0.36]) {
    for (const z of [-0.36, 0.36]) {
      nightGlow(m.box([0.07, 0.03, 0.07], "#cfd8e8", [x, TREE_PLANTER_H + 0.01, z], 0.005), "#ffe9a8");
    }
  }
  return m;
}

/** A bed's two colours, by its seed: the square's beds are each planted in one pairing. */
const BED_BLOOMS = [
  ["#e8584f", "#fbf7ef"],
  ["#f5c842", "#ff8a5c"],
  ["#ff7ab6", "#fbf7ef"],
  ["#b47cff", "#f5d14a"],
] as const;

/**
 * A flower bed set in paving: rows of blossoms over leaves, low enough to wade through (its tile is walked on,
 * like a meadow's). `dormant` is the season's (0 to 1): the blossoms go as winter comes, and the leaves stay.
 */
export function flowerBed(seed: number, dormant = 0): Model {
  const m = new Model();
  if (geometryDetail()) {
    const bed = plant("bed", seed);
    bed.position.y = 0.01;
    m.add(bed);
    return m;
  }
  const rnd = seeded(seed);
  const blooms = BED_BLOOMS[Math.abs(seed) % BED_BLOOMS.length]!;
  const n = 4;
  // Little blocks, not balls: a bed is a hundred of them, and a ball is five times the triangles.
  for (let j = 0; j < n; j++) {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * 0.74 + (rnd() - 0.5) * 0.05;
      const z = ((j + 0.5) / n - 0.5) * 0.74 + (rnd() - 0.5) * 0.05;
      const tall = 0.1 + rnd() * 0.06;
      m.box([0.17, 0.08, 0.17], LEAF[(i + j) % 4]!, [x, 0, z], 0).castShadow = false;
      if (rnd() < dormant) continue;
      m.box([0.11, 0.12, 0.11], blooms[(i + j) % 2]!, [x, tall, z], 0).castShadow = false;
    }
  }
  return m;
}

type TreeKind = "round" | "pine" | "pink" | "white" | "orange" | "yellow" | "red" | "oak";
const CANOPY: Record<Exclude<TreeKind, "pine">, string[]> = {
  round: ["#57a858", "#89bd58", "#398d59"],
  oak: ["#368856", "#62a84e", "#246c51"],
  pink: ["#f2a6c8", "#f7bfd8", "#e889b2"],
  white: ["#f4efe9", "#e6ddd6", "#ffffff"],
  orange: ["#f08a3c", "#f5a55a", "#d96d2a"],
  yellow: ["#f5c842", "#f9da6e", "#e0aa24"],
  red: ["#e2443a", "#f06a5a", "#c22f2a"],
};

/**
 * A few millimetres, different for every lobe of a canopy. The Voxel style draws each lobe as a block, and two
 * lobes whose blocks share a face (equal sizes, or centres a block apart) fought over it as the camera moved:
 * leaves flickering.
 */
const nudge = (i: number): [number, number, number] => [
  ((i * 5) % 7) * 0.002 - 0.006,
  ((i * 3) % 5) * 0.002,
  ((i * 2 + 1) % 7) * 0.002 - 0.006,
];

/** A tree; `size` scales it. Canopies are clusters of balls, so they read as foliage, not a lollipop. */
export function tree(kind: TreeKind, seed: number, size = 1): Model {
  if (kind === "pine") return pine(seed, size);
  const greens = CANOPY[kind];
  const n = lobeCount(kind === "oak");
  return broadleaf(kind === "oak", seed, size, (i) => greens[shadeOf(i, n)]!, false);
}

const lobeCount = (oak: boolean) => (oak ? 11 : 7);
/**
 * Which of a palette's three shades lobe `i` of a canopy of `n` wears: 0 for the big middle lobe, 1 for the top,
 * and the rest cycle through the other three.
 */
function shadeOf(i: number, n: number): number {
  if (i === 0) return 0;
  if (i === n + 1) return 1;
  return (i - 1) % 3;
}

function pine(seed: number, size: number): Model {
  const m = new Model();
  const rnd = seeded(seed);
  const h = (1.8 + rnd() * 0.8) * size;
  m.cyl(0.08 * size, h * 0.3, C.trunkDark, [0, 0, 0], 0.06 * size, 8);
  for (let i = 0; i < 4; i++) {
    const r = (0.62 - i * 0.12) * size;
    m.cyl(r, h * 0.32, i % 2 ? "#276952" : "#317d56", [0, h * (0.18 + i * 0.19), 0], 0.02, 10);
  }
  return m;
}

/**
 * A broadleaf tree: a trunk (an oak's with three boughs) and a canopy of lobes. `lobe(i)` is lobe `i`'s colour, or
 * null where its leaves are gone (the first lobe is the big one in the middle, the last the top); `bare` adds the
 * branches that show once they are.
 */
function broadleaf(
  oak: boolean,
  seed: number,
  size: number,
  lobe: (i: number) => string | null,
  bare: boolean,
): Model {
  const m = new Model();
  const rnd = seeded(seed);
  const s = size * (oak ? 1.6 : 1);
  const h = (0.9 + rnd() * 0.4) * s;
  m.cyl(0.11 * s, h, C.trunk, [0, 0, 0], 0.08 * s, 9);
  if (oak) {
    for (const [k, a] of [0.5, 2.6, 4.4].entries()) {
      // Each a little different: three equal branches turned about the trunk made blocks sharing a face (flicker).
      const branch = m.cyl(
        (0.07 + k * 0.006) * s,
        (0.6 + k * 0.04) * s,
        C.trunk,
        [0, h * 0.7, 0],
        0.04 * s,
        7,
      );
      branch.rotation.set(Math.sin(a) * 0.7, 0, Math.cos(a) * 0.7);
    }
  } else if (bare) {
    for (const [k, a] of [0.3, 2.4, 4.3].entries()) {
      const branch = m.cyl(
        (0.05 + k * 0.005) * s,
        (0.55 + k * 0.05) * s,
        C.trunk,
        [0, h * 0.85, 0],
        0.02 * s,
        6,
      );
      branch.rotation.set(Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6);
    }
  }

  // Twigs at the crown, where the canopy was.
  if (bare) {
    for (const [k, a] of [1.4, 3.5, 5.6].entries()) {
      const twig = m.cyl(0.025 * s, (0.4 + k * 0.04) * s, C.trunkDark, [0, h + 0.15 * s, 0], 0.008 * s, 5);
      twig.rotation.set(Math.sin(a) * 0.45, 0, Math.cos(a) * 0.45);
    }
  }

  const n = lobeCount(oak);
  const firstColour = lobe(0);
  const first = firstColour && m.ball(0.55 * s, firstColour, [0, h + 0.4 * s, 0], [1.1, 0.85, 1.1], 14);
  if (first) {
    first.position.add(new THREE.Vector3(...nudge(n + 2)));
    first.userData.blockScale = 0.78;
  }
  for (let i = 0; i < n; i++) {
    // The randoms are drawn for every lobe, kept or not, so a tree's lobes stay where they are as it goes bare.
    const a = (i / n) * Math.PI * 2 + rnd();
    const r = (0.38 + rnd() * 0.2) * s;
    const radius = (0.3 + rnd() * 0.15) * s;
    const y = h + (0.3 + rnd() * 0.45) * s;
    const colour = lobe(i + 1);
    if (!colour) continue;
    const ball = m.ball(radius, colour, [Math.cos(a) * r, y, Math.sin(a) * r], [1, 0.85, 1], 8);
    ball.userData.blockScale = 0.72;
    ball.position.add(new THREE.Vector3(...nudge(i)));
  }
  const topColour = lobe(n + 1);
  if (topColour) {
    const top = m.ball(0.3 * s, topColour, [0.05 * s, h + 0.85 * s, 0.05 * s], [1, 0.85, 1], 8);
    top.userData.blockScale = 0.78;
    top.position.add(new THREE.Vector3(...nudge(n + 1)));
  }
  return m;
}

/** The town's trees: broadleaves that turn and drop their leaves, two that blossom in spring, and evergreen pines. */
export type Species = "round" | "oak" | "cherry" | "apple" | "pine";

/** Spring's new leaves, lighter than summer's. */
const FRESH = ["#7cc24a", "#8fd05a", "#69b03f"];
const AUTUMN = [CANOPY.orange, CANOPY.yellow, CANOPY.red];
const BLOOM: Partial<Record<Species, string[]>> = { cherry: CANOPY.pink, apple: CANOPY.white };

/**
 * A tree of `species` on a day of the year (`SeasonLook`, from `core/src/seasons.ts`). Its lobes change one at a
 * time, each from a few fixed palettes (summer's greens, spring's fresh green, the autumn colours, blossom), so a
 * town halfway through October draws with the same few materials as one in full colour: some lobes still green,
 * some turned, some gone to show the branches. Each tree turns its own colour, a little earlier or later than its
 * neighbours.
 */
export function seasonalTree(species: Species, seed: number, size: number, look: SeasonLook): Model {
  if (species === "pine") return pine(seed, size);
  const oak = species === "oak";
  const rnd = seeded(seed ^ 0x5ea5);
  const early = rnd();
  // Oaks turn orange or yellow; the others any of the three.
  const autumn = AUTUMN[Math.floor(rnd() * (oak ? 2 : 3))]!;
  const green = oak ? CANOPY.oak : CANOPY.round;
  const bloom = BLOOM[species];
  const n = lobeCount(oak);
  const picks = Array.from({ length: n + 2 }, (_, i) => {
    // Every lobe draws all four, kept or not, so the lobes after it keep their values as the look changes.
    const [gone, late, fresh, blossom] = [rnd(), rnd(), rnd(), rnd()];
    const goneBy = gone * 0.94 + 0.03;
    if (goneBy >= look.leaf) return null;
    const shade = shadeOf(i, n);
    if (look.turn > late * 0.7 + early * 0.3) return autumn[shade]!;
    if (bloom && blossom < look.blossom) return bloom[shade]!;
    return fresh < look.fresh ? FRESH[shade]! : green[shade]!;
  });
  return broadleaf(oak, seed, size, (i) => picks[i] ?? null, look.leaf < 0.95);
}

/** The season the castings of trees are of. */
let castFor = "";
/** One of Medium's: a seasonal tree out of the few of its kind that are cast. */
export function castTree(species: Species, seed: number, size: number, look: SeasonLook): THREE.Mesh {
  const season = Object.values(look).join();
  if (season !== castFor) scrap("tree:");
  castFor = season;
  const like = seed % ALIKE;
  const one = cast(`tree:${species}:${like}`, () => seasonalTree(species, like * 1013 + 7, 1, look));
  one.rotation.y = (seed % 97) * TURN;
  one.scale.setScalar(size);
  return one;
}

/** Of each kind of bush and tree Medium has so many, and every one in town is one of them, turned and scaled. */
const ALIKE = 14;
/** Turned this much further than the last, no two that stand together look the same way. */
const TURN = 2.4;

export function bush(seed: number, color = LEAF[1]!): Model {
  const m = new Model();
  if (geometryDetail()) {
    m.add(plant(seed % 5 < 2 ? "bloom" : "bush", seed, 1.12));
    return m;
  }
  const like = seed % ALIKE;
  const one = cast(`bush:${like}:${color}`, () => clump(like * 977, color));
  one.rotation.y = (seed % 97) * TURN;
  m.add(one);
  return m;
}
/** A bush of a few round lobes, with or without blossom. */
function clump(seed: number, color: string): Model {
  const m = new Model();
  const rnd = seeded(seed);
  for (let i = 0; i < 4; i++) {
    const lobe = m.ball(
      0.2 + rnd() * 0.1,
      i ? tint(color, (rnd() - 0.5) * 0.2) : color,
      [(rnd() - 0.5) * 0.35, 0.18 + rnd() * 0.1, (rnd() - 0.5) * 0.35],
      [1, 0.8, 1],
      10,
    );
    lobe.position.add(new THREE.Vector3(...nudge(i)));
  }
  if (rnd() < 0.5) {
    for (let i = 0; i < 5; i++) {
      m.ball(
        0.035,
        C.flowerRed,
        [(rnd() - 0.5) * 0.4, 0.35 + rnd() * 0.08, (rnd() - 0.2) * 0.3],
        [1, 1, 1],
        6,
      );
    }
  }
  return m;
}

/** A park bench: white cast frame, purple slats, facing +z. */
export function parkBench(slats = "#9b7fe0"): Model {
  const m = new Model();
  for (const x of [-0.55, 0.55]) {
    m.box([0.08, 0.36, 0.42], "#eeeae2", [x, 0, 0], 0.03);
    m.box([0.08, 0.42, 0.08], "#eeeae2", [x, 0.3, -0.18], 0.03);
  }
  m.box([1.2, 0.07, 0.42], slats, [0, 0.33, 0.01], 0.03);
  m.box([1.2, 0.26, 0.07], slats, [0, 0.46, -0.19], 0.03).rotation.x = -0.12;
  return m;
}

let lampPoolTexture: THREE.CanvasTexture | null = null;

/** A shared radial falloff keeps each street lamp's ground light soft at every zoom level. */
function lampPool(opacity: number): THREE.MeshBasicMaterial {
  lampPoolTexture ??= canvasTexture(
    64,
    64,
    (g) => {
      const gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      gradient.addColorStop(0, "rgba(255,255,255,0.55)");
      gradient.addColorStop(0.25, "rgba(255,255,255,0.42)");
      gradient.addColorStop(0.55, "rgba(255,255,255,0.15)");
      gradient.addColorStop(0.8, "rgba(255,255,255,0.035)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      g.fillStyle = gradient;
      g.fillRect(0, 0, 64, 64);
    },
    true,
  );
  return new THREE.MeshBasicMaterial({
    map: lampPoolTexture,
    color: "#ffdda0",
    transparent: true,
    opacity,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
}

/** Every street lamp's pool at night: one material, so the batch it's baked into dims with it. */
let streetPool: THREE.MeshBasicMaterial | null = null;
const STREET_POOL = 0.5;
const streetPoolNight = () => (streetPool ??= lampPool(STREET_POOL));

/** The street lamps' pools at `k` of their brightness (1 is full). */
export function setStreetLampDim(k: number): void {
  if (streetPool) streetPool.opacity = STREET_POOL * k;
}

/** Strips the point lights from a model: lamps dotted round the town only glow (a light costs every material). */
export function stripLights(m: THREE.Object3D): void {
  const lights: THREE.Object3D[] = [];
  m.traverse((o) => {
    if (o instanceof THREE.PointLight) lights.push(o);
  });
  for (const light of lights) light.parent?.remove(light);
}

/** A modern street lamp with a warm, feathered pool under its head. */
export function streetLamp(): Model {
  const m = new Model();
  m.cyl(0.11, 0.1, "#3c4454", [0, 0, 0], 0.09, 12);
  m.cyl(0.04, 2.3, "#3c4454", [0, 0.1, 0], 0.035, 10);
  m.box([0.08, 0.06, 0.5], "#3c4454", [0, 2.32, 0.2], 0.02);
  m.box([0.22, 0.08, 0.32], "#2b2f3a", [0, 2.28, 0.42], 0.03);
  const head = m.box([0.16, 0.02, 0.24], "#cfd8e8", [0, 2.27, 0.42], 0.005);
  // It hangs high over what it lights: for the light field, stronger and further than its small face would say.
  Object.assign(head.userData, { street: true, lamp: 3.6, reach: 5.6 });
  nightGlow(head, "#fff4c8");
  m.box([0.03, 0.03, 0.03], glow("#8fe3ff"), [0, 0.15, 0.1]);
  const pool = m.plane(2.8, 2.5, lampPool(0.025), [0, 0.025, 0.42]);
  pool.rotation.x = -Math.PI / 2;
  pool.receiveShadow = false;
  nightGlow(pool, streetPoolNight());
  light(m, [0, 2.0, 0.42], "#ffe6a8", 4, 6, true);
  return m;
}

/** A stone pillar with a brass lantern on top. */
export function lanternPillar(): Model {
  const m = new Model();
  m.box([0.5, 0.12, 0.5], "#e8e0cc", [0, 0, 0], 0.02);
  m.box([0.4, 0.95, 0.4], "#f1ead8", [0, 0.12, 0], 0.02);
  for (let i = 1; i < 4; i++) m.box([0.41, 0.015, 0.41], "#d8cfb8", [0, 0.12 + i * 0.24, 0], 0.004);
  m.box([0.48, 0.08, 0.48], "#e8e0cc", [0, 1.07, 0], 0.02);
  m.box([0.2, 0.05, 0.2], "#2b2433", [0, 1.15, 0], 0.01);
  nightGlow(m.box([0.16, 0.22, 0.16], "#f5d98a", [0, 1.2, 0], 0.02), "#ffe28a");
  m.cyl(0.16, 0.14, "#2b2433", [0, 1.42, 0], 0.01, 4).rotation.y = Math.PI / 4;
  m.cyl(0.015, 0.2, "#c9a33a", [0, 1.55, 0], 0.01, 6);
  // The square's own light: in the light field it carries further than Medium's shaders can afford.
  Object.assign(light(m, [0, 1.3, 0], "#ffd27a", 2, 4, true).userData, { reach: 6.5, gain: 1.9 });
  return m;
}

/** The town's bolt, in gold, turning on top of the fountain. */
function goldBolt(): Model {
  const m = new Model();
  const bolt = m.part([0, 2.1, 0]);
  const shape = new THREE.Shape();
  shape.moveTo(0.1, 0.62);
  for (const [x, y] of [
    [0.06, 0.62],
    [-0.16, 0.24],
    [-0.01, 0.24],
    [-0.08, 0],
    [0.17, 0.38],
    [0.02, 0.38],
    [0.1, 0.62],
  ] as const) {
    shape.lineTo(x, y);
  }
  const boltMesh = new THREE.Mesh(
    new THREE.ExtrudeGeometry(shape, {
      depth: 0.08,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    }),
    toon("#f2c23a"),
  );
  boltMesh.castShadow = true;
  boltMesh.position.z = -0.04;
  nightGlow(boltMesh, "#ffcb41");
  bolt.add(boltMesh);
  ticks.push((t) => (bolt.rotation.y = t * 0.6));
  return m;
}

/** The square's centrepiece: three tiers of water, lit from below, with the town's bolt on top. */
export function grandFountain(): Model {
  const m = new Model();
  if (geometryDetail()) {
    m.add(turnedFountain(), goldBolt());
    light(m, [0, 1.0, 0], "#8fe3ff", 3, 5);
    return m;
  }
  const water = glass("#23bbce", 0.86);
  const stone = "#f4ead7";
  const brass = "#c98c38";
  // A low basin: a stone floor, water nearly to the brim, a rounded rim with lights set in it. Each pool of water
  // floats a little over the stone it sits in, and inside its edge: on the same plane the two flicker.
  m.cyl(1.78, 0.12, "#b7a596", [0, 0, 0], 1.73, 32);
  m.cyl(1.7, 0.06, brass, [0, 0.12, 0], 1.69, 32);
  m.cyl(1.45, 0.03, water, [0, 0.42, 0], 1.45, 32).castShadow = false;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(1.55, 0.13, 10, 40), toon("#f4efe4"));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.4;
  rim.castShadow = rim.receiveShadow = true;
  m.add(rim);
  m.cyl(1.62, 0.22, stone, [0, 0.18, 0], 1.68, 32);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    m.ball(0.06, glow("#8fe3ff"), [Math.cos(a) * 1.69, 0.26, Math.sin(a) * 1.69]);
  }
  m.cyl(0.46, 0.18, stone, [0, 0.39, 0], 0.34, 16);
  m.cyl(0.34, 0.62, stone, [0, 0.57, 0], 0.24, 16);
  m.cyl(0.3, 0.07, brass, [0, 1.12, 0], 0.38, 16);
  m.cyl(0.34, 0.23, stone, [0, 1.19, 0], 0.89, 24);
  m.cyl(0.89, 0.09, brass, [0, 1.42, 0], 0.91, 24);
  m.cyl(0.82, 0.03, water, [0, 1.52, 0], 0.82, 24).castShadow = false;
  m.cyl(0.2, 0.36, stone, [0, 1.5, 0], 0.16, 14);
  m.cyl(0.16, 0.18, stone, [0, 1.86, 0], 0.46, 20);
  m.cyl(0.46, 0.06, brass, [0, 2.04, 0], 0.48, 20);
  m.cyl(0.4, 0.03, water, [0, 2.11, 0], 0.4, 20).castShadow = false;
  m.add(goldBolt());

  // The jets batch together. Their moving highlights follow the very same arcs in one instanced draw.
  const jets: THREE.QuadraticBezierCurve3[] = [];
  const stream = new THREE.MeshBasicMaterial({
    color: "#77edff",
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  for (const [r0, y0, r1, y1, n] of [
    [0.34, 2.12, 0.67, 1.54, 4],
    [0.75, 1.53, 1.26, 0.44, 8],
  ] as const) {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const point = (r: number, y: number) => new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      const jet = new THREE.QuadraticBezierCurve3(point(r0, y0), point(r1 - 0.1, y0 + 0.44), point(r1, y1));
      jets.push(jet);
      m.add(new THREE.Mesh(new THREE.TubeGeometry(jet, 8, 0.033, 5), stream));
    }
  }
  const spray = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.052),
    glow("#ecffff"),
    jets.length * 2,
  );
  spray.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.3, 0), 1.7);
  m.add(spray);
  const at = new THREE.Vector3();
  const matrix = new THREE.Matrix4();
  ticks.push((t) => {
    for (let i = 0; i < spray.count; i++) {
      const f = (t * 1.1 + Math.floor(i / 2) * 0.31 + (i % 2) * 0.5) % 1;
      jets[Math.floor(i / 2)]!.getPoint(f, at);
      spray.setMatrixAt(i, matrix.setPosition(at));
    }
    spray.instanceMatrix.needsUpdate = true;
  });
  light(m, [0, 1.0, 0], "#8fe3ff", 3, 5);
  return m;
}

export function stool(seat = "#e8b0a0"): Model {
  const m = new Model();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const leg = m.cyl(0.02, 0.62, "#a87648", [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], 0.02, 6);
    leg.rotation.set(Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12);
  }
  m.cyl(0.11, 0.02, "#a87648", [0, 0.25, 0], 0.11, 12);
  m.cyl(0.17, 0.07, seat, [0, 0.6, 0], 0.17, 16);
  return m;
}

export function mailbox(color = "#4f8fe0"): Model {
  const m = new Model();
  m.box([0.06, 0.75, 0.06], C.woodDark, [0, 0, 0]);
  m.box([0.2, 0.2, 0.32], color, [0, 0.72, 0], 0.08);
  m.box([0.02, 0.14, 0.06], "#e2443a", [0.11, 0.86, -0.06]);
  return m;
}
