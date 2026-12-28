import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { BEACH_ENDS, type MOORINGS, SEA } from "@tokenmaxxing/core/old-town.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { C, shade } from "./palette.ts";
import { bake, cached, hash, once, type Pen } from "./pixels.ts";
import {
  awning,
  boards,
  brick,
  build,
  cask,
  cast,
  dannebrog,
  fieldstone,
  lazy,
  pennant,
  plate,
  tiled,
} from "./town-kit.ts";

/**
 * The coast in 2D: the beach with its wet edge, the sea going deeper row by row, the planked quay and its piers on
 * piles, and what stands and floats there. What moves (the surf, the glints, the boats) is `game/townscape.ts`'s.
 */

// MARK: The ground

export function beach(p: Pen, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, C.sand);
  for (let j = 0; j < TILE; j++)
    for (let i = 0; i < TILE; i++) {
      const h = hash(x * TILE + i, y * TILE + j, 13);
      if (h < 0.05) p.px(ox + i, oy + j, C.sandDark);
      else if (h < 0.09) p.px(ox + i, oy + j, C.sandLight);
    }
  // The wind's ripples, and now and then a shell.
  for (let k = 0; k < 2; k++) {
    const [i, j] = [Math.floor(hash(x, y, 14 + k) * 10), Math.floor(hash(y, x, 14 + k) * 13)];
    p.rect(ox + i, oy + j, 5, 1, C.sandDark);
    p.rect(ox + i + 2, oy + j + 1, 4, 1, C.sandLight);
  }
  if (hash(x, y, 16) < 0.12) {
    const [i, j] = [2 + Math.floor(hash(x, y, 17) * 10), 3 + Math.floor(hash(y, x, 17) * 8)];
    p.rect(ox + i, oy + j, 2, 1, C.white);
    p.px(ox + i, oy + j + 1, "#d99a86");
  }
  if (y !== BEACH_ENDS) return;
  // Wet where the last wave reached, its edge wandering along the shore.
  for (let i = 0; i < TILE; i++) {
    const up = shoreAt(x * TILE + i) + 5;
    p.rect(ox + i, oy + TILE - up, 1, up, C.sandWet);
    p.px(ox + i, oy + TILE - up, C.sandDark);
  }
}

/** How far up the beach the water's edge comes at world column `i`, in pixels: the same line for the sand and the surf. */
export const shoreAt = (i: number): number =>
  Math.round(3 + Math.sin(i * 0.071) * 2 + Math.sin(i * 0.19 + 1.3) * 1.2);

const DEEP = [C.seaShallow, C.seaShoal, C.sea, C.seaDark] as const;
/** The row of the sea where each of its colours gives way to the next, in pixels out from the beach. */
const OUT = [9, 40, 150];

/** One tile of sea: pale by the beach and darker outwards, one colour thinning into the next. */
export function seaTile(p: Pen, map: GameMap, ox: number, oy: number, x: number, y: number): void {
  for (let j = 0; j < TILE; j++) {
    const out = (y - BEACH_ENDS - 1) * TILE + j;
    const [wx, wy] = [x * TILE, y * TILE + j];
    for (let i = 0; i < TILE; i += 2) {
      // Ragged by a drift along the coast, and by a dither.
      const far = out + Math.sin((wx + i) * 0.045) * 6 + (hash((wx + i) >> 1, wy >> 1, 18) - 0.5) * 16;
      const k = OUT.findIndex((o) => far < o);
      p.rect(ox + i, oy + j, 2, 1, DEEP[k < 0 ? DEEP.length - 1 : k]!);
    }
  }
  for (let k = 0; k < 2; k++) {
    const [i, j] = [Math.floor(hash(x, y, 19 + k) * 10), Math.floor(hash(y, x, 19 + k) * 14)];
    p.rect(ox + i, oy + j, 5, 1, y > BEACH_ENDS + 2 ? C.seaDark : C.seaShoal);
  }
  if (map.at(x, y - 1) === SEA) return;
  if (y > BEACH_ENDS + 1) quaySide(p, ox, oy, x);
  else p.rect(ox, oy, TILE, 1, C.surf);
}

/** The side of a quay or a bridge seen from the water: its beam, the shade under it and a pile, on the tile below it. */
export function quaySide(p: Pen, ox: number, oy: number, x: number): void {
  p.rect(ox, oy, TILE, 4, C.plankDark);
  p.rect(ox, oy, TILE, 1, C.plank);
  p.rect(ox, oy + 4, TILE, 1, C.ink);
  p.rect(ox, oy + 5, TILE, 5, "rgba(16, 30, 52, 0.42)");
  if (x % 2 === 0) return;
  p.rect(ox + 6, oy + 1, 4, 11, C.ink);
  p.rect(ox + 7, oy + 1, 2, 10, "#6b4a30");
  p.rect(ox + 5, oy + 11, 6, 1, C.seaLight);
}

/** Boards, laid across the way one walks out. */
export function planks(p: Pen, map: GameMap, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, C.plank);
  for (let j = 0; j < TILE; j += 4) {
    const k = hash(x >> 1, y * 4 + j, 21);
    if (k < 0.3) p.rect(ox, oy + j, TILE, 3, C.plankLight);
    p.rect(ox, oy + j + 3, TILE, 1, C.plankDark);
    const joint = Math.floor(hash(x, y * 4 + j, 22) * 26);
    if (joint < TILE) p.rect(ox + joint, oy + j, 1, 3, C.plankDark);
    if (hash(x, y * 4 + j, 23) < 0.35) p.px(ox + 3 + Math.floor(k * 9), oy + j + 1, C.plankDark);
  }
  const edge = (dx: number) => map.at(x + dx, y) === SEA || map.at(x + dx, y) === "~";
  if (edge(-1)) p.rect(ox, oy, 2, TILE, C.plankDark);
  if (edge(1)) p.rect(ox + TILE - 2, oy, 2, TILE, C.plankDark);
}

// MARK: What stands there

/** A mooring post with its white cap. */
export const mooringPost = once(() =>
  bake(6, 12, (p) => {
    p.rect(0, 1, 6, 11, C.ink);
    p.rect(1, 3, 4, 8, "#6b4a30");
    p.rect(1, 3, 1, 8, "#8a6242");
    p.rect(1, 0, 4, 3, C.white);
    p.rect(1, 2, 4, 1, C.stone);
    p.rect(1, 7, 4, 1, "#d8c49a");
  }),
);

const STRIPES = {
  fish: ["#3f78ad", C.white],
  coffee: ["#8a5a3a", C.white],
} as const;

/** A stall on the quay, two tiles wide, with its goods out in front. */
const quayStall = (kind: keyof typeof STRIPES, sign: string) =>
  build(36, 38, (p, glass) => {
    cast(p, 2, 36, 32);
    for (const x of [3, 31]) {
      p.rect(x, 12, 2, 24, C.ink);
      p.px(x, 14, C.wood);
    }
    p.rect(5, 14, 26, 9, "#5a4636");
    p.rect(5, 14, 26, 2, "#43332a");
    if (kind === "coffee") {
      // The urn, the cups, and who pours.
      p.rect(8, 15, 6, 8, C.metal);
      p.rect(9, 15, 2, 8, C.metalLight);
      p.px(11, 13, C.metalLight);
      for (const x of [18, 22, 26]) {
        p.rect(x, 20, 3, 3, C.white);
        p.px(x + 1, 20, "#5a3826");
      }
      glass.push({ x: 17, y: 15, w: 12, h: 3 });
    }
    awning(p, 1, 5, 34, STRIPES[kind], 7);
    plate(p, sign, 18, 1, "#2a2622", "#f1e2b8");
    // The counter.
    p.rect(2, 23, 32, 12, C.ink);
    boards(C.wood)(p, 3, 27, 30, 7);
    if (kind === "fish") {
      p.rect(3, 22, 30, 5, "#e8f2f6");
      p.rect(3, 26, 30, 1, "#a9c6d6");
      for (const [x, c] of [
        [5, "#8fa9b8"],
        [12, "#8fa9b8"],
        [19, "#c9896d"],
        [26, "#8fa9b8"],
      ] as const) {
        p.rect(x, 23, 5, 2, c);
        p.px(x + 5, 22, c);
        p.px(x + 5, 25, c);
        p.px(x, 23, C.ink);
      }
    } else {
      p.rect(3, 23, 30, 4, C.woodLight);
      p.rect(3, 26, 30, 1, C.woodDark);
      for (const x of [6, 10]) p.rect(x, 22, 3, 3, "#d99a4e");
    }
  });
export const fishStall = lazy(() => quayStall("fish", "FISK"));
export const coffeeStall = lazy(() => quayStall("coffee", "KAFFE"));

export const fishCrates = lazy(() =>
  build(18, 20, (p) => {
    cast(p, 1, 18, 16);
    for (const [x, y] of [
      [1, 10],
      [8, 9],
      [4, 2],
    ] as const) {
      p.rect(x, y, 10, 8, C.ink);
      boards("#6fa3bd", true, 3)(p, x + 1, y + 1, 8, 6);
      p.rect(x + 1, y, 8, 2, "#e8f2f6");
    }
  }),
);

/** The treadwheel crane: a red-roofed house on a stone foot, its arm out over the water. */
export const crane = lazy(() =>
  build(56, 58, (p, glass) => {
    cast(p, 28, 55, 24, 3);
    // The arm goes out to the west, with a cask on the rope.
    for (let i = 0; i < 26; i++) {
      p.rect(30 - i, 26 - Math.round(i * 0.72), 2, 4, C.ink);
      p.px(30 - i, 27 - Math.round(i * 0.72), "#7a5536");
      p.px(31 - i, 28 - Math.round(i * 0.72), "#7a5536");
    }
    p.rect(4, 6, 1, 26, C.ink);
    cask(p, 1, 41, "#a26a3e");
    p.rect(2, 31, 5, 1, C.ink);
    fieldstoneFoot(p, 29, 44, 24, 13);
    p.rect(36, 36, 9, 10, C.ink);
    p.rect(37, 36, 7, 10, "#5e4433");
    p.rect(29, 17, 24, 21, C.ink);
    boards("#6d4a35", true, 4)(p, 30, 18, 22, 19);
    p.rect(38, 23, 8, 8, C.white);
    p.rect(39, 24, 6, 6, "#8dc3e2");
    p.rect(42, 24, 1, 6, C.white);
    p.rect(39, 27, 6, 1, C.white);
    glass.push({ x: 39, y: 24, w: 6, h: 6 });
    p.rect(27, 5, 28, 13, C.ink);
    tiled("#c1503f")(p, 28, 6, 26, 11);
    p.rect(27, 5, 28, 1, C.ink);
    p.rect(28, 6, 26, 1, shade("#c1503f", 0.25));
  }),
);
function fieldstoneFoot(p: Pen, x: number, y: number, w: number, h: number): void {
  p.rect(x + 1, y, w - 2, h, C.ink);
  p.rect(x, y + 1, w, h - 2, C.ink);
  fieldstone("#a6a19b")(p, x + 1, y + 1, w - 2, h - 2);
}

export const barrels = lazy(() =>
  build(34, 20, (p) => {
    cast(p, 1, 18, 32);
    cask(p, 9, 11, "#a26a3e");
    for (const [x, c] of [
      [2, C.wood],
      [11, "#a26a3e"],
      [21, C.wood],
    ] as const)
      cask(p, x, 19, c);
    // One lying down, looking at you.
    p.disc(29, 14, 4, C.ink);
    p.disc(29, 14, 3, C.woodLight);
    p.disc(29, 14, 1, C.woodDark);
  }),
);

export const lobsterPots = lazy(() =>
  build(18, 18, (p) => {
    cast(p, 1, 16, 16);
    for (const [x, y] of [
      [1, 8],
      [8, 9],
      [4, 1],
    ] as const) {
      p.rect(x + 1, y, 8, 8, C.ink);
      p.rect(x, y + 1, 10, 7, C.ink);
      p.rect(x + 1, y + 1, 8, 6, "#5c8f86");
      for (let i = 1; i < 9; i += 2) p.rect(x + i, y + 1, 1, 6, "#3f6d66");
      p.rect(x + 1, y + 3, 8, 1, "#3f6d66");
      p.rect(x + 4, y + 3, 2, 2, C.ink);
    }
    p.px(11, 13, "#d8572f");
    p.px(12, 13, "#d8572f");
  }),
);

/** Nets hung on a rail, three tiles of it, corks along the foot. */
export const nets = lazy(() =>
  build(50, 28, (p) => {
    cast(p, 1, 26, 48);
    for (const x of [1, 23, 46]) {
      p.rect(x, 1, 3, 26, C.ink);
      p.rect(x + 1, 2, 1, 24, "#7a5536");
    }
    p.rect(0, 3, 50, 3, C.ink);
    p.rect(1, 4, 48, 1, "#8f6540");
    for (const [x0, w, color] of [
      [4, 18, "#4f8f80"],
      [26, 19, "#5f86a2"],
    ] as const) {
      const dark = shade(color, -0.3);
      for (let i = 0; i < w; i++) {
        const hem = 21 + Math.round(Math.sin((i / w) * Math.PI) * 3);
        for (let j = 6; j < hem; j++) {
          const knot = (i + j) % 4 === 0 || (i - j + 80) % 4 === 0;
          if (knot) p.px(x0 + i, j, j < 8 ? dark : color);
        }
        p.px(x0 + i, hem, dark);
        if (i % 5 === 2) p.rect(x0 + i, hem, 2, 2, i % 2 ? "#e2743a" : C.white);
      }
    }
  }),
);

export const smokehouse = lazy(() =>
  build(26, 44, (p, glass) => {
    cast(p, 3, 42, 20);
    p.rect(15, 0, 7, 12, C.ink);
    brick("#a5503f")(p, 16, 1, 5, 11);
    p.rect(3, 20, 20, 23, C.ink);
    boards("#4a3a33")(p, 4, 21, 18, 21);
    p.rect(8, 28, 9, 14, C.ink);
    p.rect(9, 29, 7, 13, "#6b4a35");
    p.px(14, 35, "#e8b84a");
    p.rect(9, 40, 7, 1, "#ff9a4a");
    glass.push({ x: 9, y: 39, w: 7, h: 3 });
    p.rect(1, 9, 24, 13, C.ink);
    tiled("#c1503f")(p, 2, 10, 22, 11);
    plate(p, "RØG", 13, 20, "#2a2622", "#f1e2b8");
  }),
);

/** The bell they ring in fog, on its post. `lean` swings it. */
export const fogBell = cached(
  (lean: number) => String(lean),
  (lean: number) =>
    bake(18, 30, (p) => {
      cast(p, 3, 28, 12);
      p.rect(3, 2, 3, 27, C.ink);
      p.rect(4, 3, 1, 25, "#8f6540");
      p.rect(3, 2, 13, 3, C.ink);
      p.rect(4, 3, 11, 1, "#8f6540");
      p.rect(6, 6, 2, 2, C.ink);
      const x = 9 + lean;
      p.rect(11, 5, 1, 2, C.ink);
      p.rect(x + 1, 7, 5, 6, C.ink);
      p.rect(x, 9, 7, 5, C.ink);
      p.rect(x + 2, 8, 3, 5, "#e0ab3f");
      p.rect(x + 1, 11, 5, 2, "#c98e2a");
      p.px(x + 2, 9, "#f9dc8a");
      p.px(x + 3 - lean, 14, C.ink);
      p.rect(12, 15, 1, 6, "#d8c49a");
    }),
);

/** The flag at the harbour mouth, out on the wind: Dannebrog, or vimplen from sunset till the morning. */
export const harbourFlag = cached(
  (frame: number, isUp: boolean) => `${frame}${isUp}`,
  (frame: number, isUp: boolean) =>
    bake(30, 62, (p) => {
      cast(p, 1, 60, 8);
      p.rect(2, 57, 6, 4, C.ink);
      p.rect(3, 58, 4, 2, C.stone);
      p.rect(4, 2, 2, 56, C.ink);
      p.rect(4, 2, 1, 56, C.white);
      p.rect(3, 0, 4, 3, C.ink);
      p.rect(4, 1, 2, 1, "#e8b84a");
      if (isUp) dannebrog(p, 6, 5, 22, 16, 1 + frame * 1.6);
      else pennant(p, 6, 7, 24, frame * 1.6);
    }),
);

const HOOPS = 5;
/** The lighthouse on its two by two tiles: red and white, a gallery, and its lamp. */
export const LIGHTHOUSE_LAMP = [20, 15] as const;
export const lighthouse = lazy(() =>
  build(40, 108, (p, glass) => {
    cast(p, 4, 104, 34, 3);
    const [foot, top] = [104, 26];
    const half = (y: number) => Math.round(8 + ((y - top) / (foot - top)) * 5);
    for (let y = top; y < foot; y++) {
      const h = half(y);
      const red = Math.floor(((y - top) / (foot - top)) * HOOPS) % 2 === 0;
      const base = red ? "#d2392c" : "#f4efe4";
      p.rect(20 - h - 1, y, h * 2 + 2, 1, C.ink);
      p.rect(20 - h, y, h * 2, 1, base);
      p.rect(20 - h, y, 3, 1, shade(base, 0.22));
      p.rect(20 + h - 6, y, 6, 1, shade(base, -0.16));
      p.rect(20 + h - 2, y, 2, 1, shade(base, -0.28));
    }
    for (const y of [44, 72]) {
      p.rect(18, y, 4, 6, C.ink);
      p.rect(19, y + 1, 2, 4, "#8dc3e2");
      glass.push({ x: 19, y: y + 1, w: 2, h: 4 });
    }
    // Its door, on a stone foot.
    p.rect(5, 100, 30, 5, C.ink);
    p.rect(6, 101, 28, 3, C.stone);
    p.rect(6, 101, 28, 1, C.stoneLight);
    p.rect(15, 87, 10, 15, C.ink);
    p.rect(16, 88, 8, 13, "#2f5f52");
    p.rect(16, 88, 8, 1, "#4b8371");
    p.px(22, 95, "#e8b84a");
    // The gallery, the lamp in its glass, and the hat.
    p.rect(7, 24, 26, 3, C.ink);
    p.rect(8, 25, 24, 1, C.metalLight);
    p.rect(8, 20, 24, 1, C.ink);
    for (let x = 8; x < 32; x += 4) p.rect(x, 20, 1, 5, C.ink);
    p.rect(13, 10, 14, 14, C.ink);
    p.rect(14, 11, 12, 12, "#ffe9a8");
    p.rect(14, 11, 4, 12, "#fffbe6");
    for (const x of [17, 22]) p.rect(x, 11, 1, 12, C.metal);
    glass.push({ x: 14, y: 11, w: 12, h: 12 });
    for (let j = 0; j < 8; j++) {
      const half = j + 2;
      p.rect(20 - half - 1, 2 + j, half * 2 + 2, 1, C.ink);
      p.rect(20 - half, 2 + j, half * 2, 1, "#d2392c");
      p.rect(20 - half, 2 + j, 1 + (j >> 1), 1, "#ee6a55");
    }
    p.rect(19, 0, 2, 3, C.ink);
    p.px(20, 1, "#e8b84a");
  }),
);

type Boat = (typeof MOORINGS)[number]["kind"];

/** A hull seen from its side, its bow to the left: sheer up at both ends, a band along the top. */
function hull(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  paint: string,
  band: string = C.white,
): void {
  const [dark, light] = [shade(paint, -0.24), shade(paint, 0.2)];
  for (let i = 0; i < w; i++) {
    const t = i / (w - 1);
    const lift = Math.round((1 - Math.sin(t * Math.PI)) * (t < 0.5 ? 4 : 2));
    const belly = Math.round(Math.sin(Math.min(1, t * 1.25 + 0.06) * Math.PI * (t > 0.8 ? 0.82 : 0.94)) * h);
    const top = y - lift;
    const tall = Math.max(3, Math.min(h, 3 + belly)) + lift;
    p.rect(x + i, top - 1, 1, tall + 2, C.ink);
    p.rect(x + i, top, 1, tall, paint);
    p.px(x + i, top, band);
    p.px(x + i, top + 2, light);
    p.rect(x + i, top + tall - 2, 1, 2, dark);
  }
}

const BOAT_SIZE: Record<Boat, readonly [number, number]> = {
  cutter: [48, 50],
  dinghy: [32, 38],
  rowing: [24, 12],
};
/** A boat on her mooring, without the water: `boatAt` sets her on it. */
export const boat = cached(
  (kind: Boat, paint: string) => `${kind}:${paint}`,
  (kind: Boat, paint: string) => {
    const [w, h] = BOAT_SIZE[kind];
    return bake(w, h, (p) => {
      if (kind === "rowing") {
        hull(p, 1, 5, 22, 4, "#8a5c3a", paint);
        p.rect(4, 4, 15, 2, "#4a3123");
        for (const x of [7, 13]) p.rect(x, 3, 2, 3, C.woodLight);
        p.rect(9, 2, 12, 1, C.woodLight);
        return;
      }
      const mast = kind === "cutter" ? 17 : 13;
      const deck = kind === "cutter" ? 36 : 29;
      // Mast and stays.
      for (const end of kind === "cutter" ? [2, 45] : [2, 30]) {
        const n = Math.abs(end - mast);
        for (let i = 0; i <= n; i += 1)
          p.px(
            mast + Math.sign(end - mast) * i,
            2 + Math.round((i / n) * (deck - 4)),
            "rgba(43, 36, 51, 0.55)",
          );
      }
      p.rect(mast - 1, 0, 3, deck, C.ink);
      p.rect(mast, 1, 1, deck - 1, C.woodLight);
      // The sail, stowed along her boom.
      const boom = kind === "cutter" ? 20 : 15;
      p.rect(mast, deck - 9, boom, 4, C.ink);
      p.rect(mast + 1, deck - 8, boom - 2, 2, kind === "cutter" ? "#b9573f" : C.white);
      if (kind === "cutter") {
        // The wheelhouse, white with a blue roof, and Dannebrog astern.
        p.rect(27, 24, 13, 13, C.ink);
        p.rect(28, 25, 11, 11, C.white);
        p.rect(26, 22, 15, 3, C.ink);
        p.rect(27, 23, 13, 1, "#4f86bd");
        for (const x of [29, 34]) p.rect(x, 27, 4, 4, "#8dc3e2");
        p.rect(44, 25, 1, 11, C.ink);
        dannebrog(p, 45, 25, 3, 3);
        for (const x of [9, 22]) {
          p.disc(x, 41, 2, C.ink);
          p.disc(x, 41, 1, "#e2743a");
        }
      } else p.rect(17, deck - 4, 9, 4, "#5e4433");
      hull(p, 1, deck, w - 2, kind === "cutter" ? 9 : 6, paint);
    });
  },
);
/** The row of a boat's picture that lies in the water. */
export const boatFloats = (kind: Boat): number => BOAT_SIZE[kind][1] - (kind === "rowing" ? 3 : 4);

/** A gull standing, and two beats of its wings. */
export const gull = cached(
  (pose: "stand" | "up" | "down") => pose,
  (pose) =>
    bake(13, 9, (p) => {
      if (pose === "stand") {
        p.rect(3, 3, 6, 3, C.white);
        p.rect(2, 1, 3, 3, C.white);
        p.rect(5, 3, 5, 2, "#a9b4c0");
        p.px(10, 4, C.ink);
        p.px(3, 2, C.ink);
        p.rect(0, 2, 2, 1, "#f0b53c");
        p.rect(5, 6, 1, 2, "#f0b53c");
        p.rect(7, 6, 1, 2, "#f0b53c");
        return;
      }
      p.rect(5, 4, 4, 2, C.white);
      p.px(4, 4, C.white);
      p.px(3, 5, "#f0b53c");
      const tip = pose === "up" ? 0 : 7;
      const mid = pose === "up" ? 2 : 6;
      for (const s of [-1, 1]) {
        p.rect(6 + s * 3 - 1, mid, 3, 1, "#dfe5ea");
        p.rect(6 + s * 5 - 1, tip, 2, 1, "#a9b4c0");
        p.px(6 + s * 6, tip, C.ink);
      }
    }),
);
