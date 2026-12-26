/**
 * What lies on the roads and the streets: the white paint (lane lines, zebra crossings, bays), and the granite slabs down
 * the middle of the old town's cobbles, for heels and handcarts. All from the lists of `old-town.ts`, in tiles. It is laid
 * on the ground rather than painted into it, on every tier: from a car's window a painted line would be mush.
 */
import { BAYS } from "@tokenmaxxing/core/cars.ts";
import {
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
  for (const { x, y, a } of BAYS) {
    const along = Math.abs(Math.cos(a)) > 0.5;
    for (const s of [-1, 1]) {
      const across = (along ? y : x) + s * BAY_HALF;
      // A bay at the asphalt's edge needs no line there.
      if (
        isRoadway(
          ...((along ? [Math.floor(x), Math.floor(across)] : [Math.floor(across), Math.floor(y)]) as [
            number,
            number,
          ]),
        )
      )
        lie(along, along ? x : y, across, BAY_LONG, LINE);
    }
  }
  return out;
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
