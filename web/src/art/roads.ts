import { BAYS, TOWN_CAR, type TownBay } from "@tokenmaxxing/core/cars.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import {
  type Box,
  COBBLE,
  CROSSING,
  CROSSINGS,
  FOOTWAYS,
  ROAD,
  ROAD_WIDTH,
  ROADS,
  type SIGNS,
} from "@tokenmaxxing/core/old-town.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { C, shade } from "./palette.ts";
import { bake, cached, hash, once, type Pen, textWidth } from "./pixels.ts";
import { cast } from "./town-kit.ts";

/**
 * The ground one drives and walks on in 2D: asphalt with its lane lines, zebra crossings and bays, the pavement along
 * it with a kerb, and the old town's cobbles with a line of granite slabs down the middle, for heels and handcarts.
 * The tiles paint themselves; the paint and the slabs go on over them in one go (`paintStreets`), from the lists in
 * `core/`, so they run on across tiles and meet at the corners. In 3D it is `render3d/town/roads3d.ts`.
 */

export function asphalt(p: Pen, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, C.road);
  for (let j = 0; j < TILE; j++)
    for (let i = 0; i < TILE; i++) {
      const h = hash(x * TILE + i, y * TILE + j, 5);
      if (h < 0.05) p.px(ox + i, oy + j, C.roadDark);
      else if (h < 0.075) p.px(ox + i, oy + j, C.roadLight);
    }
  // Here and there, the lid of a drain.
  if (hash(x, y, 6) < 0.018) {
    p.disc(ox + 7, oy + 7, 4, C.roadDark);
    p.disc(ox + 7, oy + 7, 3, "#4a4955");
    for (let j = 5; j < 10; j += 2) p.rect(ox + 5, oy + j, 5, 1, C.roadLight);
  }
}

const isRoad = (map: GameMap, x: number, y: number) => {
  const ch = map.at(x, y);
  return ch === ROAD || ch === CROSSING;
};

/** Flagstones, with the kerb's pale edge where the road begins. */
export function pavement(p: Pen, map: GameMap, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, C.paving);
  for (let row = 0; row < 2; row++) {
    const gy = oy + row * 8;
    p.rect(ox, gy + 7, TILE, 1, C.pavingDark);
    const joint = ((y * 2 + row) % 2 === 0 ? 0 : 8) + 7;
    p.rect(ox + (joint % TILE), gy, 1, 7, C.pavingDark);
    p.rect(ox, gy, TILE, 1, C.pavingLight);
    if (hash(x, y * 2 + row, 7) < 0.2)
      p.rect(ox + (joint % TILE) + 1, gy + 1, 7 - (joint > 8 ? 7 : 0), 6, C.pavingLight);
  }
  const kerb = (
    rx: number,
    ry: number,
    w: number,
    h: number,
    ex: number,
    ey: number,
    ew: number,
    eh: number,
  ) => {
    p.rect(ox + rx, oy + ry, w, h, C.pavingLight);
    p.rect(ox + ex, oy + ey, ew, eh, C.pavingDark);
  };
  if (isRoad(map, x, y + 1)) kerb(0, 12, TILE, 3, 0, 15, TILE, 1);
  if (isRoad(map, x, y - 1)) kerb(0, 0, TILE, 3, 0, 3, TILE, 1);
  if (isRoad(map, x + 1, y)) kerb(12, 0, 3, TILE, 15, 0, 1, TILE);
  if (isRoad(map, x - 1, y)) kerb(0, 0, 3, TILE, 3, 0, 1, TILE);
}

const STONES = [C.cobble, C.cobble, C.cobbleLight, C.cobbleWarm];
/** Setts in rows, low in contrast: a street of them must not flicker when one walks. */
export function cobbles(p: Pen, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, C.cobbleDark);
  for (let row = 0; row < 4; row++) {
    const gy = y * 4 + row;
    const off = gy % 2 ? 2 : 0;
    for (let k = -1; k < 4; k++) {
      const gx = x * 4 + k;
      const at = k * 4 + off;
      const [a, b] = [Math.max(0, at), Math.min(TILE, at + 3)];
      if (b <= a) continue;
      // The same stone on both sides of a tile's edge.
      const tone = hash(gx, gy, 8);
      p.rect(ox + a, oy + row * 4, b - a, 3, STONES[Math.floor(tone * STONES.length)]!);
      if (tone > 0.8 && b - a > 1) p.rect(ox + a, oy + row * 4, b - a, 1, C.cobbleLight);
    }
  }
}

/** Red brick in a herringbone: the ways into Nusantara Mini. */
export function brickPath(p: Pen, ox: number, oy: number, x: number, y: number): void {
  const [base, joint, pale] = ["#b5654b", "#93503b", "#c77b5f"];
  p.rect(ox, oy, TILE, TILE, base);
  for (let j = 0; j < TILE; j += 4)
    for (let i = 0; i < TILE; i += 4) {
      const lying = ((i + j) / 4) % 2 === 0;
      if (hash(x * 4 + i / 4, y * 4 + j / 4, 9) < 0.25) p.rect(ox + i, oy + j, 4, 4, pale);
      p.rect(ox + i, oy + j + 3, 4, 1, joint);
      p.rect(ox + i + 3, oy + j, 1, 4, joint);
      if (lying) p.rect(ox + i, oy + j + 1, 3, 1, joint);
      else p.rect(ox + i + 1, oy + j, 1, 3, joint);
    }
}

/** Half of a zebra stripe and of the gap after it. */
const STRIPE = 4;
/** A lane line's dash, and from the start of one to the next, in tiles. */
const DASH = 0.9;
const DASH_EVERY = 2.4;
/** Half a bay's width and its lines' length, in tiles. */
const BAY_HALF = 0.9;
const BAY_LONG = 2.4;
/** And of a place in a rack of bycykler: the next one's line is this one's. */
const RACK_HALF = 0.4;
const RACK_LONG = 1.1;
/** A rack's rail, ahead of the bycykel's middle, and how far its bars come back along it. */
const RAIL = 0.62;
const BAR = 0.5;

/** Everything laid over the streets of the town: slabs, lane lines, crossings, give-way teeth, bays and racks. */
export function paintStreets(p: Pen, map: GameMap): void {
  const at: At = (x, y) => [Math.round((x - map.x0) * TILE), Math.round((y - map.y0) * TILE)];
  const mark: Mark = (x, y, w, h) => {
    p.rect(x, y, w, h, C.roadPaint);
    // Worn by wheels.
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) if (hash(x + i, y + j, 10) < 0.02) p.px(x + i, y + j, "#c9c4ba");
  };
  slabs(p, map, at);
  for (const road of ROADS) laneLines(road.box, at, mark);
  for (const [x0, y0, x1, y1] of CROSSINGS) {
    // The bars lie the way the cars go.
    const [left, top] = at(x0, y0);
    const [w, h] = [(x1 - x0 + 1) * TILE, (y1 - y0 + 1) * TILE];
    if (x1 - x0 < y1 - y0) for (let j = 3; j < h - 2; j += STRIPE * 2) mark(left + 1, top + j, w - 2, STRIPE);
    else for (let i = 3; i < w - 2; i += STRIPE * 2) mark(left + i, top + 1, STRIPE, h - 2);
  }
  for (const bay of BAYS) {
    const { x, y, a } = bay;
    const onAsphalt = isRoad(map, Math.floor(x), Math.floor(y));
    if (bay.what !== TOWN_CAR && !onAsphalt) {
      rack(p, at, bay);
      continue;
    }
    const lying = Math.abs(Math.cos(a)) > 0.5;
    const [half, deep] = bay.what === TOWN_CAR ? [BAY_HALF, BAY_LONG] : [RACK_HALF, RACK_LONG];
    for (const s of [-1, 1]) {
      const [px, py] = lying ? at(x - deep / 2, y + s * half) : at(x + s * half, y - deep / 2);
      const long = Math.round(deep * TILE);
      // The line on the kerb's side of a lay-by would lie on the pavement.
      const [mx, my] = lying ? [x, y + s * half] : [x + s * half, y];
      if (!isRoad(map, Math.floor(mx), Math.floor(my))) continue;
      if (lying) mark(px, py, long, 1);
      else mark(px, py, 1, long);
    }
  }
}

/** Where nobody paints lines, a rail of steel across the front wheels, and a bar from it either side of the bycykel. */
function rack(p: Pen, at: At, { x, y, a }: TownBay): void {
  const [dx, dy] = [Math.round(Math.cos(a)), Math.round(Math.sin(a))];
  const steel = (x0: number, y0: number, x1: number, y1: number) => {
    const [ax, ay] = at(Math.min(x0, x1), Math.min(y0, y1));
    const [bx, by] = at(Math.max(x0, x1), Math.max(y0, y1));
    p.rect(ax + 1, ay + 1, bx - ax + 1, by - ay + 1, C.shadow);
    p.rect(ax, ay, bx - ax + 1, by - ay + 1, C.metal);
  };
  const [fx, fy] = [x + dx * RAIL, y + dy * RAIL];
  steel(fx - dy * RACK_HALF, fy - dx * RACK_HALF, fx + dy * RACK_HALF, fy + dx * RACK_HALF);
  for (const s of [-RACK_HALF, RACK_HALF])
    steel(fx + dy * s, fy + dx * s, fx + dy * s - dx * BAR, fy + dx * s - dy * BAR);
}

const near = ([x0, y0, x1, y1]: Box, x: number, y: number, room: number) =>
  x > x0 - room && x < x1 + 1 + room && y > y0 - room && y < y1 + 1 + room;

type At = (x: number, y: number) => [number, number];
type Mark = (x: number, y: number, w: number, h: number) => void;

/**
 * The dashes down the middle of a road. Past a side road they go on; at a corner they meet the other road's; and
 * where the road ends in one that goes on, it gives way.
 */
function laneLines(box: Box, at: At, mark: Mark): void {
  const [x0, y0, x1, y1] = box;
  const along = x1 - x0 > y1 - y0;
  const side = along ? y0 : x0;
  const middle = side + ROAD_WIDTH / 2;
  /** Paint from `a` to `b` along the road, in tiles. */
  const dash = (a: number, b: number) => {
    const long = Math.round((b - a) * TILE);
    const [px, py] = along ? at(a, middle) : at(middle, a);
    if (along) mark(px, py - 1, long, 2);
    else mark(px - 1, py, 2, long);
  };
  let [from, to] = along ? [x0, x1 + 1] : [y0, y1 + 1];
  for (const { box: other } of ROADS) {
    const [ox0, oy0, ox1, oy1] = other;
    if (ox1 - ox0 > oy1 - oy0 === along) continue;
    const [a0, a1] = along ? [ox0, ox1 + 1] : [oy0, oy1 + 1];
    const [b0, b1] = along ? [oy0, oy1 + 1] : [ox0, ox1 + 1];
    if (middle <= b0 || middle >= b1) continue;
    const isStart = from >= a0 && from < a1;
    if (!isStart && !(to > a0 && to <= a1)) continue;
    const isCorner = b0 >= side || b1 <= side + ROAD_WIDTH;
    const turn = (a0 + a1) / 2;
    if (isCorner) {
      if (isStart) dash(turn - 1 / TILE, turn + 0.7);
      else dash(turn - 0.7, turn + 1 / TILE);
    } else teeth(along, isStart ? a1 : a0, middle, isStart, at, mark);
    const next = isCorner ? turn : isStart ? a1 : a0;
    if (isStart) from = next + 1.4;
    else to = next - 1.4;
  }
  for (let a = from; a + DASH <= to; a += DASH_EVERY) {
    const [x, y] = along ? [a + DASH / 2, middle] : [middle, a + DASH / 2];
    if (!CROSSINGS.some((c) => near(c, x, y, DASH / 2 + 0.5))) dash(a, a + DASH);
  }
}

/** Give way: the row of teeth across the lane that drives out into the other road, on the right as one comes. */
function teeth(along: boolean, mouth: number, middle: number, ends: boolean, at: At, mark: Mark): void {
  const half = ROAD_WIDTH / 2;
  // Driving west one keeps north, driving north east, and so on.
  const right = along ? (ends ? -half : 0) : ends ? 0 : -half;
  const [px, py] = along ? at(mouth, middle + right) : at(middle + right, mouth);
  for (let i = 2; i < half * TILE - 4; i += 7)
    for (let k = 0; k < 3; k++) {
      const wide = 5 - k * 2;
      const out = ends ? k + 1 : -k - 2;
      if (along) mark(px + out, py + i + k, 1, wide);
      else mark(px + i + k, py + out, wide, 1);
    }
}

const SLAB_WIDE = 10;
/** The granite slabs (`FOOTWAYS`), over cobbles and nothing else. */
function slabs(p: Pen, map: GameMap, at: At): void {
  FOOTWAYS.forEach(([x0, y0, x1, y1], run) => {
    const along = x1 - x0 > y1 - y0;
    const long = Math.round((along ? x1 - x0 : y1 - y0) * TILE);
    const [px, py] = at(x0, y0);
    for (let d = 0; d < long; d += 12) {
      const size = Math.min(11, long - d);
      const mid = (d + size / 2) / TILE;
      const [mx, my] = along ? [x0 + mid, y0] : [x0, y0 + mid];
      const paved = (dx: number, dy: number) => map.at(Math.floor(mx + dx), Math.floor(my + dy)) === COBBLE;
      if (!paved(-0.3, -0.3) || !paved(0.29, 0.29)) continue;
      const [x, y, w, h] = along
        ? [px + d, py - SLAB_WIDE / 2, size, SLAB_WIDE]
        : [px - SLAB_WIDE / 2, py + d, SLAB_WIDE, size];
      p.rect(x, y, w + (along ? 1 : 0), h + (along ? 0 : 1), C.cobbleDark);
      p.rect(x, y, w, h, hash(run, d, 11) < 0.3 ? C.cobbleLight : C.slab);
      p.rect(x, y, w, 1, C.pavingLight);
      if (hash(d, run, 12) < 0.3) p.rect(x + 3, y + 4, 2, 1, C.cobble);
    }
  });
}

/** An iron post, its foot in the middle of the sprite's last row but one. */
export const bollard = once(() =>
  bake(7, 13, (p) => {
    cast(p, 0, 11, 7);
    p.rect(1, 2, 5, 10, C.ink);
    p.rect(2, 0, 3, 3, C.ink);
    p.rect(2, 3, 3, 8, "#33504a");
    p.rect(2, 3, 1, 8, "#557a70");
    p.px(3, 1, "#557a70");
    p.rect(2, 5, 3, 1, C.white);
  }),
);

const SIGN_GREEN = "#1f5a46";
/** An arrow in the font's size, in place of the sign's own. */
const ARROWS: Record<string, readonly string[]> = {
  "→": ["..#..", "...#.", "#####", "...#.", "..#.."],
  "←": ["..#..", ".#...", "#####", ".#...", "..#.."],
  "↑": ["..#..", ".###.", "#.#.#", "..#..", "..#.."],
  "↓": ["..#..", "..#..", "#.#.#", ".###.", "..#.."],
};

/** A signpost by the road, white on green. */
export const signpost = cached(
  (sign: (typeof SIGNS)[number]) => sign.text,
  ({ text }) => {
    const words = [...text];
    const wide = words.reduce((n, ch) => n + (ARROWS[ch] ? 6 : textWidth(ch) + 1), 0) + 5;
    return bake(wide + 2, 30, (p) => {
      const mid = Math.floor(wide / 2);
      cast(p, mid - 3, 28, 8);
      p.rect(mid, 8, 3, 21, C.ink);
      p.rect(mid + 1, 8, 1, 20, C.metalLight);
      p.rect(0, 1, wide + 2, 13, C.ink);
      p.rect(1, 0, wide, 15, C.ink);
      p.rect(1, 1, wide, 13, C.white);
      p.rect(2, 2, wide - 2, 11, SIGN_GREEN);
      p.rect(2, 2, wide - 2, 1, shade(SIGN_GREEN, 0.18));
      let x = 4;
      for (const ch of words) {
        const arrow = ARROWS[ch];
        if (arrow) p.grid(arrow, { "#": C.white }, x, 5);
        else p.text(ch, x, 5, C.white);
        x += arrow ? 6 : textWidth(ch) + 1;
      }
    });
  },
);

/** The lamp of the lanes' old cousin: a green iron post with a lantern on it, for the old town and the quay. */
export const oldLamp = once(() =>
  bake(16, 34, (p) => {
    const [green, light] = ["#2f4a42", "#4d7267"];
    cast(p, 4, 31, 8);
    p.rect(5, 28, 6, 4, C.ink);
    p.rect(6, 29, 4, 2, green);
    p.rect(7, 11, 3, 18, C.ink);
    p.rect(8, 11, 1, 18, light);
    p.rect(4, 13, 9, 1, C.ink);
    // The lantern: four panes under a cap.
    p.rect(4, 3, 9, 8, C.ink);
    p.rect(5, 4, 7, 6, C.lamp);
    p.rect(5, 4, 2, 3, C.white);
    p.rect(8, 4, 1, 6, green);
    p.rect(5, 11, 7, 1, C.ink);
    p.rect(3, 2, 11, 2, C.ink);
    p.rect(5, 1, 7, 1, C.ink);
    p.rect(4, 2, 9, 1, green);
    p.rect(8, 0, 1, 1, "#e8b84a");
  }),
);
/** From its top to the middle of its glass. */
export const OLD_LAMP_GLASS = 7;

/** The old town's bench: green slats on iron. */
export const oldBench = once(() =>
  bake(16, 16, (p) => {
    const [slat, dark, light] = ["#3f6a55", "#2b4a3c", "#5c8a72"];
    p.rect(1, 14, 14, 2, C.shadow);
    p.rect(0, 1, 16, 6, C.ink);
    p.rect(1, 2, 14, 2, slat);
    p.rect(1, 2, 14, 1, light);
    p.rect(1, 5, 14, 1, slat);
    p.rect(0, 7, 16, 5, C.ink);
    p.rect(1, 8, 14, 3, slat);
    p.rect(1, 8, 14, 1, light);
    p.rect(1, 10, 14, 1, dark);
    for (const x of [1, 13]) p.rect(x, 12, 2, 3, C.ink);
  }),
);
