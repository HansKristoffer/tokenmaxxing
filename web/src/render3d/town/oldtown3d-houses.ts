/**
 * The three ways the old town's houses are built: low crooked cottages, half-timber with the upper floor hung out over the
 * street, and the merchants' tall gables. Every one stands on three tiles by three and faces +z, its origin on the ground
 * at the middle of its front, a door's step in from the street. Whose each one is, is `oldtown3d-homes.ts`.
 */
import type { Townhouse } from "@tokenmaxxing/core/old-town.ts";
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { Model, tint } from "../kit/kit.ts";
import { hang, hollyhock, rope } from "./oldtown3d-bits.ts";
import {
  block,
  chimney,
  type DoorSpec,
  doorAt,
  dormer,
  full,
  IRON,
  lit,
  type Outline,
  STONE,
  saddle,
  slab,
  trim,
  WHITE,
  type WindowSpec,
  WOOD_DARK,
  walls,
  windowAt,
} from "./oldtown3d-kit.ts";
import { hangingSign } from "./oldtown3d-signs.ts";

/** Half a house's width: a hair under a tile and a half, so two neighbours' walls do not fight. */
export const HALF = 1.49;
const BACK = -2.95;

/** Paint that has been limewashed over for three hundred years. */
const limewash = (c: string): string =>
  `#${new THREE.Color(c).lerp(new THREE.Color("#fff3dc"), 0.2).getHexString()}`;

/** The walls' side, drawn up to just under a roof from `front` to `back` with its eaves at `eave`. */
function under(
  front: number,
  back: number,
  wallFront: number,
  wallBack: number,
  foot: number,
  eave: number,
  rise: number,
  drop: number,
): Outline {
  const mid = (back + front) / 2;
  const y = (z: number) =>
    eave + rise * (z > mid ? (front - z) / (front - mid) : (z - back) / (mid - back)) - drop;
  return [
    [wallBack, foot],
    [wallFront, foot],
    [wallFront, y(wallFront)],
    [mid, eave + rise - drop],
    [wallBack, y(wallBack)],
  ];
}

/** Puts on a house what is its own: `z` is its front wall. */
type Put = (m: Model, z: number) => void;

/** The end of a terrace, seen from the street beside it: a part on the wall, its x along the depth from the middle. */
export const endWall = (m: Model, side: 1 | -1, front: number): Model =>
  m.part([side * HALF, 0, (front + BACK) / 2], (side * Math.PI) / 2);
/** Timbers on an end wall `w` deep: a frame, rails and braces, up to the eaves at `eave` and on into the gable. */
export function framed(e: Model, w: number, foot: number, eave: number, rise: number, color: string): void {
  const beam = clad(color, "grain");
  const n = 5;
  for (const y of [foot, eave - 0.06]) trim(e, w, 0.1, 0.05, beam, 0, y, 0.015);
  trim(e, w * 0.52, 0.08, 0.05, beam, 0, eave + rise * 0.42, 0.015);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.05 + (i / (n - 1)) * (w - 0.1);
    const top = eave + rise * (1 - Math.abs(x) / (w / 2 + 0.22)) - 0.24;
    trim(e, 0.085, top - foot, 0.045, beam, x, foot, 0.012);
  }
  for (const s of [-1, 1]) {
    const b = e.part([s * (w / 2 - 0.3), foot + (eave - foot) / 2 + 0.04, 0.012]);
    b.rotation.z = s * 0.62;
    trim(b, 0.07, (eave - foot) * 1.05, 0.04, beam, 0, (-(eave - foot) * 1.05) / 2, 0);
  }
}
type Win = readonly [x: number, spec?: WindowSpec];

// MARK: Cottages, low and crooked

interface Cottage {
  eave: number;
  rise: number;
  dip: readonly [number, number, number];
  roof: string;
  thatch?: boolean;
  door: DoorSpec & { x: number };
  windows: readonly Win[];
  dormers?: readonly number[];
  chimney: { x: number; lean?: number; pots?: number; smoke?: boolean };
  /** Where hollyhocks grow. */
  tall?: readonly number[];
  sign: number;
  more: Put;
}

export function cottage(h: Townhouse, c: Cottage): Model {
  const m = new Model();
  const [wall, wood] = [limewash(h.paint[0]), h.paint[1]];
  const z = -0.32;
  const deep = z - BACK;
  const mid = BACK + deep * 0.52;
  const sunk = Math.max(...c.dip);
  walls(
    m,
    -HALF,
    HALF,
    under(z + 0.24, BACK - 0.05, z, BACK, 0, c.eave - 0.06, c.rise, sunk + 0.06),
    clad(wall, "plaster"),
  );
  // A tarred foot, as they have: the rain splashes it black.
  trim(m, HALF * 2 + 0.005, 0.2, 0.05, "#3b3431", 0, 0, z + 0.004);
  trim(m, HALF * 2, 0.07, 0.09, clad(wood, "boards"), 0, c.eave - 0.17, z + 0.02);
  saddle(m, {
    x0: -HALF - 0.05,
    x1: HALF + 0.05,
    front: z + 0.24,
    back: BACK - 0.05,
    eave: c.eave - 0.06,
    rise: c.rise,
    dip: c.dip,
    color: c.roof,
    stuff: c.thatch ? "turf" : "tile",
    thick: c.thatch ? 0.2 : 0.09,
  });
  doorAt(m, c.door.x, 0.1, z, c.door);
  for (const [x, w] of c.windows) windowAt(m, x, 0.5, z, { w: 0.42, h: 0.5, ...w });
  for (const x of c.dormers ?? []) dormer(m, x, c.eave + 0.1, z - 0.18, { wall, roof: c.roof });
  chimney(m, c.chimney.x, c.eave + c.rise - 0.5, mid - 0.1, c.eave + c.rise + 0.5, c.chimney);
  for (const [i, x] of (c.tall ?? []).entries()) hollyhock(m, x, z + 0.14, Math.round((x + 9) * 17) + i);
  hangingSign(m, h.name, [c.sign, c.eave - 0.14, z], wood);
  c.more(m, z);
  return m;
}

// MARK: Half-timber

interface Timber {
  /** The ground floor's height, the upper floor's, and the roof's rise. */
  low: number;
  up: number;
  rise: number;
  /** How far the upper floor hangs out over the street. */
  jetty?: number;
  ground?: "plaster" | "brick" | "boards";
  groundColor?: string;
  /** Bricks laid between the timbers instead of plaster. */
  nogging?: string;
  beam?: string;
  braces?: "k" | "x" | "arch" | "none";
  posts?: number;
  roof: string;
  door: DoorSpec & { x: number };
  windows: readonly Win[];
  upper: readonly Win[];
  dormers?: readonly number[];
  /** A gable to the street over the middle of the front, at x. */
  gablet?: number;
  chimney: { x: number; w?: number; pots?: number; smoke?: boolean; color?: string };
  sign: number;
  more: Put;
}

export function timber(h: Townhouse, t: Timber): Model {
  const m = new Model();
  const [wall, wood] = [limewash(h.paint[0]), h.paint[1]];
  const beam = clad(t.beam ?? wood, "grain");
  const z = -0.34;
  const out = z + (t.jetty ?? 0.16);
  const eave = t.low + t.up;
  const mid = (BACK + out) / 2;
  const infill = t.nogging ? clad(t.nogging, "brick") : clad(wall, "plaster");
  walls(
    m,
    -HALF,
    HALF,
    [
      [BACK, 0],
      [z, 0],
      [z, t.low],
      [BACK, t.low],
    ],
    clad(t.groundColor ?? wall, t.ground ?? "plaster"),
  );
  walls(m, -HALF, HALF, under(out + 0.22, BACK - 0.05, out, BACK, t.low, eave - 0.05, t.rise, 0.1), infill);
  trim(m, HALF * 2 + 0.005, 0.2, 0.07, clad(STONE, "stone"), 0, 0, z + 0.01);
  // The frame: a sill on carved brackets, posts, a rail under the windows, a wall plate, and braces at the corners.
  const at = out + 0.012;
  trim(m, HALF * 2, 0.13, 0.09, beam, 0, t.low - 0.02, at + 0.015);
  trim(m, HALF * 2, 0.1, 0.07, beam, 0, eave - 0.13, at);
  trim(m, HALF * 2, 0.06, 0.05, beam, 0, t.low + 0.32, at);
  const n = t.posts ?? 7;
  const step = (HALF * 2 - 0.1) / (n - 1);
  for (let i = 0; i < n; i++) {
    const x = -HALF + 0.05 + i * step;
    trim(m, 0.085, t.up - 0.1, 0.055, beam, x, t.low + 0.05, at);
    if (full()) block(m, 0.1, 0.12, 0.13, beam, x, t.low - 0.13, (z + out) / 2 + 0.03);
  }
  const brace = (x: number, y: number, long: number, a: number) => {
    const b = m.part([x, y, at]);
    b.rotation.z = a;
    trim(b, 0.07, long, 0.045, beam, 0, -long / 2, 0);
  };
  const kind = t.braces ?? "k";
  if (kind !== "none")
    for (const s of [-1, 1]) {
      const x = s * (HALF - 0.05 - step / 2);
      if (kind === "x") for (const d of [-1, 1]) brace(x, t.low + 0.19, 0.5, d * 1.05);
      brace(
        x,
        t.low + 0.38 + (t.up - 0.5) / 2,
        Math.hypot(step, t.up - 0.5) - 0.06,
        s * Math.atan2(step, t.up - 0.5),
      );
    }
  if (kind === "arch" && full())
    for (let i = 1; i < n - 2; i++)
      for (const d of [-1, 1]) brace(-HALF + 0.05 + (i + 0.5) * step, t.low + 0.2, 0.32, d * 0.95);
  saddle(m, {
    x0: -HALF - 0.05,
    x1: HALF + 0.05,
    front: out + 0.22,
    back: BACK - 0.05,
    eave: eave - 0.05,
    rise: t.rise,
    color: t.roof,
    dip: [0.01, 0.04, 0],
  });
  doorAt(m, t.door.x, 0.12, z, t.door);
  for (const [x, w] of t.windows) windowAt(m, x, 0.46, z, { w: 0.42, h: 0.5, ...w });
  for (const [x, w] of t.upper)
    windowAt(m, x, t.low + 0.37, out + 0.02, { w: 0.32, h: t.up - 0.54, bars: [2, 2], sill: false, ...w });
  for (const x of t.dormers ?? [])
    dormer(m, x, eave + 0.12, out - 0.24, { w: 0.5, h: 0.38, wall, roof: t.roof });
  if (t.gablet !== undefined) {
    // The roof breaks forward in a gable of its own, framed like the wall under it.
    const g = m.part([t.gablet, eave - 0.06, out + 0.03]);
    const [w, high] = [0.62, 0.98];
    walls(
      g.part([0, 0, 0], -Math.PI / 2),
      -1.2,
      0,
      [
        [-w, 0],
        [w, 0],
        [w, 0.14],
        [0, high],
        [-w, 0.14],
      ],
      infill,
    );
    saddle(g.part([0, 0, 0], Math.PI / 2), {
      x0: -0.14,
      x1: 1.25,
      front: w + 0.14,
      back: -w - 0.14,
      eave: 0.0,
      rise: high + 0.08,
      color: t.roof,
      thick: 0.07,
    });
    trim(g, w * 2, 0.08, 0.05, beam, 0, 0.02, 0.02);
    trim(g, 0.07, high - 0.1, 0.05, beam, 0, 0.05, 0.012);
    for (const s of [-1, 1]) {
      const b = g.part([s * 0.26, 0.3, 0.02]);
      b.rotation.z = s * 0.62;
      trim(b, 0.06, 0.5, 0.045, beam, 0, -0.25, 0);
    }
  }
  chimney(m, t.chimney.x, eave + t.rise - 0.6, mid - 0.12, eave + t.rise + 0.42, t.chimney);
  hangingSign(m, h.name, [t.sign, t.low - 0.1, z], h.paint[1]);
  t.more(m, z);
  return m;
}

// MARK: Merchants' gables

type Top = "steps" | "neck" | "spout" | "round" | "crow";
interface Gable {
  /** The floors' heights, and how far the gable goes on over them. */
  floors: readonly number[];
  rise: number;
  top: Top;
  /** Steps a side, for the stepped ones. */
  steps?: number;
  brick?: boolean;
  trim: string;
  roof: string;
  door: DoorSpec & { x: number };
  /** Windows by floor (the ground first), then the gable's. */
  windows: readonly (readonly Win[])[];
  bands?: boolean;
  anchors?: boolean;
  sign: number;
  more: Put;
}

/** The outline of a gable `w` either side of its middle, from the eaves at `y` up `rise`. */
export function gableTop(kind: Top, w: number, y: number, rise: number, steps = 4): [number, number][] {
  const right: [number, number][] = [];
  if (kind === "steps" || kind === "crow") {
    const n = steps;
    for (let i = 0; i < n; i++) {
      const x = w - (i / n) * (w - 0.24);
      right.push([x, y + (i / n) * rise + (i ? 0 : 0)], [x, y + ((i + 1) / n) * rise]);
    }
    right.push([0.24, y + rise]);
  } else if (kind === "neck") {
    right.push([w, y], [w, y + 0.16]);
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * (Math.PI / 2);
      right.push([0.52 + (w - 0.62) * (1 - Math.sin(a)), y + 0.2 + rise * 0.52 * (1 - Math.cos(a))]);
    }
    right.push([0.52, y + rise - 0.3], [0.64, y + rise - 0.26], [0.64, y + rise - 0.18], [0.3, y + rise]);
  } else if (kind === "round") {
    right.push([w, y], [w, y + 0.18], [w - 0.32, y + 0.26]);
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2) * 0.96;
      right.push([(w - 0.36) * Math.cos(a), y + 0.3 + (rise - 0.3) * Math.sin(a)]);
    }
  } else right.push([w, y], [0.3, y + rise - 0.2], [0.3, y + rise]);
  return [...right, ...right.map(([x, v]): [number, number] => [-x, v]).reverse()];
}

/** How thick a gable house's front is, and its roof (as `saddle` has it). The side walls go up to them and no further. */
const FRONT = 0.16;
const ROOF = 0.09;

export function gable(h: Townhouse, g: Gable): Model {
  const m = new Model();
  const wall = g.brick ? h.paint[0] : limewash(h.paint[0]);
  const z = -0.3;
  const eave = g.floors.reduce((a, b) => a + b, 0);
  const skin = clad(wall, g.brick ? "brick" : "plaster");
  walls(
    m,
    -HALF,
    HALF,
    [
      [BACK, 0],
      [z - FRONT, 0],
      [z - FRONT, eave - 0.02 - ROOF],
      [BACK, eave - 0.02 - ROOF],
    ],
    clad(tint(wall, -0.06), g.brick ? "brick" : "plaster"),
  );
  const top = gableTop(g.top, HALF, eave, g.rise, g.steps);
  slab(m, [[-HALF, 0], [HALF, 0], ...top], FRONT, skin, [0, 0, z - FRONT]);
  // The roof behind it, its ridge running back from the street, a little under the gable's top.
  const back = m.part([0, 0, 0], Math.PI / 2);
  const roofRise = Math.min(g.rise - 0.16, 1.3);
  saddle(back, {
    x0: 0.38,
    x1: -BACK,
    front: HALF,
    back: -HALF,
    eave: eave - 0.02,
    rise: roofRise,
    color: g.roof,
  });
  slab(
    m,
    [
      [-HALF, eave - 0.05],
      [HALF, eave - 0.05],
      [0, eave + roofRise - 0.06],
    ],
    0.05,
    clad(tint(wall, -0.1), "plaster"),
    [0, 0, BACK + 0.02],
  );
  // Its coping: a pale stone on every step, or run along the curve.
  const cope = clad(g.trim, "stone");
  const seen = new Set<string>();
  for (let i = 0; i + 1 < top.length; i++) {
    const [[ax, ay], [bx, by]] = [top[i]!, top[i + 1]!];
    const long = Math.hypot(bx - ax, by - ay);
    const steep = Math.abs(bx - ax) < 0.02;
    if (long < 0.05 || (steep && (g.top === "steps" || g.top === "crow"))) continue;
    if (Math.abs(ay - eave) < 0.01 && Math.abs(by - eave) < 0.01) continue;
    const key = `${ax},${ay},${bx}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const c = m.part([(ax + bx) / 2, (ay + by) / 2, z - 0.08]);
    c.rotation.z = Math.atan2(by - ay, bx - ax);
    block(c, long + 0.07, 0.07, 0.25, cope, 0, -0.035, 0);
  }
  let y = 0;
  trim(m, HALF * 2 + 0.005, 0.24, 0.06, clad(STONE, "stone"), 0, 0, z + 0.01);
  g.floors.forEach((high, f) => {
    if (g.bands && f) trim(m, HALF * 2, 0.07, 0.05, cope, 0, y - 0.05, z + 0.012);
    for (const [x, w] of g.windows[f] ?? [])
      windowAt(m, x, y + (f ? 0.26 : 0.5), z, { w: 0.38, h: high - (f ? 0.46 : 0.66), bars: [2, 3], ...w });
    if (g.anchors && f && full())
      for (const x of [-1.3, -0.45, 0.45, 1.3]) {
        block(m, 0.028, 0.24, 0.03, IRON, x, y - 0.16, z + 0.04);
        block(m, 0.12, 0.028, 0.03, IRON, x, y - 0.05, z + 0.04);
      }
    y += high;
  });
  for (const [x, w] of g.windows[g.floors.length] ?? [])
    windowAt(m, x, eave + 0.2, z, { w: 0.34, h: 0.46, ...w });
  doorAt(m, g.door.x, 0.16, z, { steps: 2, h: 1.02, ...g.door });
  hangingSign(m, h.name, [g.sign, g.floors[0]! - 0.06, z], h.paint[1]);
  g.more(m, z);
  return m;
}

/** A hoist: a beam out of the gable with its wheel, a rope down from it, and what hangs on the end. */
export function hoist(m: Model, y: number, z: number, down: number, load?: (m: Model) => void): void {
  block(m, 0.1, 0.1, 0.62, WOOD_DARK, 0, y, z + 0.28);
  const w = m.cyl(0.075, 0.05, IRON, [-0.025, y - 0.08, z + 0.5], 0.075, 8);
  w.rotation.z = Math.PI / 2;
  if (!load) return;
  block(m, 0.018, down, 0.018, "#cdb68a", 0, y - 0.08 - down, z + 0.5);
  load(m.part([0, y - 0.08 - down, z + 0.5]));
}

/** A row of loading doors in the middle of the front, one to a floor, the marked one open. */
export const hatch = (m: Model, y: number, z: number, color: string, open = false): void => {
  trim(m, 0.78, 0.8, 0.04, WHITE, 0, y, z);
  if (!open) {
    for (const s of [-1, 1]) trim(m, 0.33, 0.7, 0.04, clad(color, "boards"), s * 0.175, y + 0.04, z + 0.02);
    return;
  }
  lit(m.plane(0.68, 0.7, "#3c2d23", [0, y + 0.39, z + 0.03]), "#e8a456");
  for (const s of [-1, 1]) {
    const leaf = m.part([s * 0.36, y + 0.04, z + 0.03], s * 0.55);
    block(leaf, 0.33, 0.7, 0.035, clad(color, "boards"), s * 0.165, 0, 0);
  }
};

/** Things on a line under an eave or across a wall, from x0 to x1 at height y. */
export const line = (
  m: Model,
  x0: number,
  x1: number,
  y: number,
  z: number,
  n: number,
  hung: (x: number, y: number, i: number) => void,
): void => {
  const pts = hang([x0, y, z], [x1, y, z], 0.05, n + 1);
  rope(m, pts, "#e9dcc0", 0.012);
  for (const [i, [x, v]] of pts.slice(1, -1).entries()) hung(x, v, i);
};
