/**
 * What lies on the roads and the streets: the white paint (lane lines, zebra crossings, bays), the racks the bycykler stand
 * in, and the granite slabs down the middle of the old town's cobbles, for heels and handcarts. All from the lists of `old-town.ts`, in tiles. It is laid
 * on the ground rather than painted into it, on every tier: from a car's window a painted line would be mush.
 */
import { BAYS, TOWN_CAR, type TownBay } from "@tokenmaxxing/core/cars.ts";
import {
  CAR_PARKS,
  CROSSINGS,
  FOOTWAYS,
  isPavement,
  isRoadway,
  ROAD_WIDTH,
  ROADS,
  type SIGNS,
} from "@tokenmaxxing/core/old-town.ts";
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { canvasTexture, glow, Model, painted, seeded, toon } from "../kit/kit.ts";
import { nightGlow } from "./props.ts";

/** A flat rectangle on the ground: its middle, and its size along x and z. */
export interface Flat {
  x: number;
  z: number;
  w: number;
  d: number;
}

const PAINT = "#e9e4d6";
/** A lane line's dash, and from the start of one to the next. */
const DASH = 1;
const DASH_EVERY = 2.5;
const LINE = 0.09;
/** Bars to a zebra crossing. */
const BARS = 6;
/** Half the width of a bay, and how long its lines are. */
const BAY_HALF = 0.9;
const BAY_LONG = 2.6;
/** The same for a bycykel: the next one's line is this one's. */
const PLACE_HALF = 0.4;
const PLACE_LONG = 1.3;
/** Where nobody paints lines there is a rail of steel, so far ahead of its middle, with a bar back along either side. */
const RAIL = 0.63;
const RAIL_BAR = 0.45;
const STEEL = 0.045;
const RAIL_STEEL = "#8d959c";
/** The bicycle painted by a rack: from its middle to the drawing's, how big a drawing's unit is, and how thick its lines. */
const SIGN_OFF = 1;
const SIGN = 0.62;
const STROKE = 0.055;

/** Everything painted white on the asphalt. */
export function roadPaint(): Flat[] {
  const out: Flat[] = [];
  const half = ROAD_WIDTH / 2;
  const lie = (along: boolean, a: number, across: number, long: number, wide: number) =>
    out.push(along ? { x: a, z: across, w: long, d: wide } : { x: across, z: a, w: wide, d: long });
  for (const road of ROADS) {
    const [x0, y0, x1, y1] = road.box;
    const along = x1 - x0 > y1 - y0;
    const [from, to] = along ? [x0, x1 + 1] : [y0, y1 + 1];
    const middle = (along ? y0 : x0) + half;
    /** Whether a crossing, or another road, is `room` or nearer to `a` along this one. */
    const meets = (a: number, room: number) => {
      const [x, z] = along ? [a, middle] : [middle, a];
      const near = ([bx0, by0, bx1, by1]: readonly [number, number, number, number]) =>
        x > bx0 - room && x < bx1 + 1 + room && z > by0 - room && z < by1 + 1 + room;
      return CROSSINGS.some(near) || ROADS.some((r) => r !== road && near(r.box));
    };
    for (let a = from + DASH_EVERY / 2; a < to; a += DASH_EVERY)
      if (!meets(a, DASH / 2 + 0.6)) lie(along, a, middle, DASH, LINE);
  }
  for (const [x0, y0, x1, y1] of CROSSINGS) {
    // The bars lie the way the cars go.
    const along = y1 - y0 > x1 - x0;
    const step = ROAD_WIDTH / BARS;
    for (let i = 0; i < BARS; i++) {
      const across = (along ? y0 : x0) + (i + 0.5) * step;
      const long = along ? x1 + 1 - x0 : y1 + 1 - y0;
      lie(along, (along ? x0 : y0) + long / 2, across, Math.max(1.7, long), step * 0.52);
    }
  }
  for (const bay of BAYS) {
    const { x, y } = bay;
    if (!onAsphalt(x, y)) continue;
    const along = lies(bay);
    const [half, long] = bay.what === TOWN_CAR ? [BAY_HALF, BAY_LONG] : [PLACE_HALF, PLACE_LONG];
    for (const s of [-1, 1]) {
      const across = (along ? y : x) + s * half;
      // A bay at the asphalt's edge needs no line there.
      if (!(along ? onAsphalt(x, across) : onAsphalt(across, y))) continue;
      const [a, b] = along ? [x, across] : [across, y];
      const isDrawn = out.some((f) => Math.abs(f.x - a) + Math.abs(f.z - b) < 0.01);
      if (!isDrawn) lie(along, along ? x : y, across, long, LINE);
    }
  }
  return out;
}

const onAsphalt = (x: number, y: number): boolean => isRoadway(Math.floor(x), Math.floor(y));
/** Whether what stands in a bay points along x. */
const lies = ({ a }: TownBay): boolean => Math.abs(Math.cos(a)) > 0.5;

/** The town's bycykler by the rack: side by side, less than a car's width from one to the next. */
function racks(): TownBay[][] {
  const out: TownBay[][] = [];
  for (const bay of BAYS) {
    if (bay.what === TOWN_CAR) continue;
    const last = out.at(-1)?.at(-1);
    if (last && last.a === bay.a && Math.hypot(last.x - bay.x, last.y - bay.y) < BAY_HALF)
      out.at(-1)!.push(bay);
    else out.push([bay]);
  }
  return out;
}

/** The rails on the square and the pavements, a bar between two bycykler serving both. */
function rails(): Flat[] {
  const out: Flat[] = [];
  for (const rack of racks()) {
    const [first, last] = [rack[0]!, rack.at(-1)!];
    if (onAsphalt(first.x, first.y)) continue;
    const [dx, dy] = [Math.cos(first.a), Math.sin(first.a)];
    const along = lies(first);
    const lie = (x: number, z: number, long: number, wide: number) =>
      out.push(along ? { x, z, w: long, d: wide } : { x, z, w: wide, d: long });
    const wide = Math.hypot(last.x - first.x, last.y - first.y) + PLACE_HALF * 2 + STEEL;
    lie((first.x + last.x) / 2 + dx * RAIL, (first.y + last.y) / 2 + dy * RAIL, STEEL, wide);
    for (let i = 0; i <= rack.length; i++) {
      const t = (i - 0.5) * PLACE_HALF * 2;
      const back = RAIL - RAIL_BAR / 2;
      const [x, y] = [first.x + dx * back, first.y + dy * back];
      if (along) lie(x, y + t, RAIL_BAR, STEEL);
      else lie(x + t, y, RAIL_BAR, STEEL);
    }
  }
  return out;
}

/** A bicycle in a dozen strokes, in units of its own: wheels, frame, saddle and bars. */
const WHEELS = [-0.32, 0.32] as const;
const WHEEL = 0.19;
const FRAME = [
  [-0.32, 0, -0.03, 0],
  [-0.32, 0, -0.13, 0.31],
  [-0.03, 0, -0.15, 0.37],
  [-0.03, 0, 0.21, 0.29],
  [-0.13, 0.31, 0.21, 0.29],
  [0.32, 0, 0.19, 0.42],
  [0.1, 0.42, 0.22, 0.42],
  [-0.23, 0.38, -0.07, 0.38],
] as const;

/** One painted by each rack on the asphalt, the right way up for whoever comes to fetch one: triangles, `y` up. */
function signs(y: number, origin: readonly [number, number]): number[] {
  const out: number[] = [];
  for (const rack of racks()) {
    const [first, last] = [rack[0]!, rack.at(-1)!];
    const [mx, my] = [(first.x + last.x) / 2, (first.y + last.y) / 2];
    const [dx, dy] = [Math.cos(first.a), Math.sin(first.a)];
    // South or east of them, where they don't stand in the way of it from above; else on the other side.
    const near = dx + dy > 0 ? 1 : -1;
    const side = [near, -near].find((s) =>
      CAR_PARKS.some(({ box: [x0, y0, x1, y1] }) => {
        const [x, z] = [mx + dx * s * (SIGN_OFF + 0.2), my + dy * s * (SIGN_OFF + 0.2)];
        return x > x0 && x < x1 + 1 && z > y0 && z < y1 + 1;
      }),
    );
    if (!side) continue;
    const [cx, cz] = [mx + dx * side * SIGN_OFF, my + dy * side * SIGN_OFF];
    // Up is towards the rack.
    const [ux, uz] = [-dx * side, -dy * side];
    const put = (u: number, v: number) =>
      out.push(
        cx + (-uz * u + ux * (v - 0.12)) * SIGN + origin[0],
        y,
        cz + (ux * u + uz * (v - 0.12)) * SIGN + origin[1],
      );
    const quad = (q: readonly (readonly [number, number])[]) => {
      for (const i of [0, 1, 2, 0, 2, 3]) put(...q[i]!);
    };
    for (const [x0, y0, x1, y1] of FRAME) {
      const long = Math.hypot(x1 - x0, y1 - y0);
      const [px, py] = [((y0 - y1) / long) * STROKE * 0.5, ((x1 - x0) / long) * STROKE * 0.5];
      quad([
        [x0 - px, y0 - py],
        [x1 - px, y1 - py],
        [x1 + px, y1 + py],
        [x0 + px, y0 + py],
      ]);
    }
    const n = 12;
    for (const hub of WHEELS)
      for (let k = 0; k < n; k++) {
        const at = (i: number, d: number) =>
          [hub + Math.cos((i / n) * Math.PI * 2) * d, Math.sin((i / n) * Math.PI * 2) * d] as const;
        quad([at(k, WHEEL - STROKE), at(k, WHEEL), at(k + 1, WHEEL), at(k + 1, WHEEL - STROKE)]);
      }
  }
  return out;
}

/** Triangles on the ground as one mesh. */
function drawn(flat: readonly number[], paint: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const n = flat.length / 3;
  g.setAttribute("position", new THREE.Float32BufferAttribute(flat, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array(n).fill([0, 1, 0]).flat(), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  const mesh = new THREE.Mesh(g, paint);
  mesh.receiveShadow = true;
  return mesh;
}

const KERB = 0.13;
/** The granite along the pavements' edges, in runs. The full tiers' ground has its own, stone by stone. */
export function kerbs(): Flat[] {
  const out: Flat[] = [];
  for (const { box } of ROADS) {
    const [x0, y0, x1, y1] = box;
    const along = x1 - x0 > y1 - y0;
    const [from, to] = along ? [x0 - 1, x1 + 1] : [y0 - 1, y1 + 1];
    for (const s of [-1, 1]) {
      const row = along ? (s < 0 ? y0 - 1 : y1 + 1) : s < 0 ? x0 - 1 : x1 + 1;
      const across = (s < 0 ? row + 1 : row) + (s * KERB) / 2;
      let start: number | null = null;
      for (let a = from; a <= to + 1; a++) {
        if (a <= to && (along ? isPavement(a, row) : isPavement(row, a))) {
          start ??= a;
          continue;
        }
        if (start === null) continue;
        const [long, mid] = [a - start, (a + start) / 2];
        out.push(along ? { x: mid, z: across, w: long, d: KERB } : { x: across, z: mid, w: KERB, d: long });
        start = null;
      }
    }
  }
  return out;
}

const SLAB = 0.72;
const SLAB_WIDE = 0.56;
/** The slabs, each with its own tone (0 to 1). */
export function footways(): (Flat & { tone: number })[] {
  return FOOTWAYS.flatMap(([x0, z0, x1, z1], run) => {
    const along = x1 - x0 > z1 - z0;
    const long = along ? x1 - x0 : z1 - z0;
    const n = Math.round(long / SLAB);
    return Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * long;
      const size = long / n - 0.03;
      const tone = seeded(i * 7919 + run * 104729)();
      return along
        ? { x: x0 + a, z: z0, w: size, d: SLAB_WIDE, tone }
        : { x: x0, z: z0 + a, w: SLAB_WIDE, d: size, tone };
    });
  });
}

/** Flat rectangles as one mesh, `y` up: `origin` is the world's place for tile (0, 0)'s corner. */
function laid(
  flats: readonly Flat[],
  y: number,
  origin: readonly [number, number],
  paint: THREE.Material,
): THREE.Mesh {
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (const { x, z, w, d } of flats) {
    const [cx, cz] = [x + origin[0], z + origin[1]];
    const n = pos.length / 3;
    for (const [sx, sz] of [
      [-1, -1],
      [-1, 1],
      [1, 1],
      [1, -1],
    ] as const) {
      pos.push(cx + (sx * w) / 2, y, cz + (sz * d) / 2);
      uv.push((sx + 1) / 2, (1 - sz) / 2);
    }
    index.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(index);
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => (i % 3 === 1 ? 1 : 0)),
      3,
    ),
  );
  const mesh = new THREE.Mesh(g, paint);
  mesh.receiveShadow = true;
  return mesh;
}

const GRANITE = ["#beb6a7", "#c9c1b1", "#d1c9ba"];
/** How far over the ground they lie: enough not to flicker with it from the town's far end. */
const LIES = 0.012;
/** The paint, the slabs, and the kerbs where the ground has none of its own. */
export function roadsAndSlabs(origin: readonly [number, number], withKerbs: boolean): THREE.Group {
  const g = new THREE.Group();
  if (withKerbs) g.add(laid(kerbs(), LIES, origin, clad("#d3ccbd", "stone")));
  g.add(laid(roadPaint(), LIES, origin, toon(PAINT)));
  g.add(drawn(signs(LIES, origin), toon(PAINT)));
  const steel = new Model();
  for (const { x, z, w, d } of rails())
    steel.box([w, STEEL, d], RAIL_STEEL, [x + origin[0], 0, z + origin[1]], 0.006);
  g.add(steel);
  const slabs = footways();
  GRANITE.forEach((c, i) => {
    const some = slabs.filter((s) => Math.floor(s.tone * GRANITE.length) === i);
    g.add(laid(some, LIES, origin, clad(c, "stone")));
  });
  return g;
}

/** The signposts by the road, white on green, the tile's middle at the foot of the post. */
export function signpost({ text, front }: (typeof SIGNS)[number]): Model {
  const m = new Model();
  const wide = 0.42 + text.length * 0.105;
  const [w, h] = [Math.round(wide * 128), 48];
  const words = canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = "#1f5a46";
      g.fillRect(0, 0, w, h);
      g.strokeStyle = g.fillStyle = "#f7f2e4";
      g.lineWidth = 3;
      g.strokeRect(4, 4, w - 8, h - 8);
      g.font = "800 27px system-ui, sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h / 2 + 1, w - 20);
    },
    true,
  );
  m.cyl(0.04, 1.75, "#4a4f59", [0, 0, 0], 0.04, 8);
  const board = m.part([0, 1.34, 0], front === "down" ? 0 : Math.PI / 2);
  board.box([wide + 0.06, 0.42, 0.05], "#17473a", [0, 0, 0.02], 0.01);
  const face = board.plane(wide, 0.375, painted(words), [0, 0.21, 0.048]);
  // It can be read after dark, and lights nothing.
  const lit = glow("#ffffff", words);
  lit.color.setScalar(0.4);
  nightGlow(face, lit);
  face.userData.noLamp = true;
  return m;
}
