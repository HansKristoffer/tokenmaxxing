import { TILE } from "@tokenmaxxing/core/world.ts";
import { C, shade } from "./palette.ts";
import { hash, type Pen } from "./pixels.ts";
import { changing, still, type ThingArt } from "./thing-art.ts";
import {
  boards,
  brick,
  build,
  cast,
  cut,
  lazy,
  leaves,
  ofARoof,
  plate,
  type Span,
  thatch,
  tiled,
} from "./town-kit.ts";

/**
 * Nusantara Mini in 2D (`core/src/districts/nusantara-mini.ts`), a picture for each thing by its id, and the pendopo's
 * roof and posts, which are nobody's thing: they stand over the hall's floor. What a stroke or a use shows is
 * `game/thing-shows.ts`'s.
 */

const BRICK = "#b4563a";
const CLAY = "#a85f45";
const IJUK = "#4a4038";
const ALANG = "#b59a63";
const ANDESITE = "#84827a";
const RED = "#b8302a";
const GOLD = "#e0a93a";
const HALL_GREEN = "#2f6a4e";
const TEAK = "#8a5a38";
const BAMBOO = "#cdb260";
const BRONZE = "#d99a35";

/** An ellipse, row by row. */
function round(p: Pen, cx: number, cy: number, rx: number, ry: number, color: string): void {
  for (let j = -ry; j <= ry; j++) {
    const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.4)) ** 2)));
    if (half > 0) p.rect(cx - half, cy + j, half * 2, 1, color);
  }
}

/** A row of the small carved patterns every house here wears: a zigzag of gold and white on red or black. */
function carved(p: Pen, x: number, y: number, w: number, h: number, ground: string = RED): void {
  p.rect(x, y, w, h, ground);
  for (let i = 0; i < w; i += 4) {
    p.px(x + i, y + h - 1, GOLD);
    if (i + 1 < w) p.px(x + i + 1, y + Math.max(0, h - 2), GOLD);
    if (i + 2 < w) p.px(x + i + 2, y + h - 1, C.white);
    if (h > 3 && i + 1 < w) p.px(x + i + 1, y + 1, i % 8 ? C.white : "#4f8f5a");
  }
}

/**
 * A saddle of a roof, its ends swept up into horns: `dip` is how deep the ridge hangs between them. The picture is
 * `w` wide with the ridge's horns at its top corners, the eave `h` below.
 */
function saddle(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  dip: number,
  inset: number,
  color: string,
): void {
  const [dark, light] = ofARoof([shade(color, -0.24), shade(color, 0.16)]);
  ofARoof([color]);
  for (let i = 0; i < w; i++) {
    const t = (i / (w - 1)) * 2 - 1;
    const top = y + Math.round(dip * (1 - Math.abs(t) ** 2.1));
    // The eave is shorter than the ridge: the ends lean out as they rise.
    const over = Math.max(0, Math.abs(t) * (w / 2) - (w / 2 - inset));
    const foot = y + h - Math.round((over / Math.max(1, inset)) * (h - 3) * 0.92);
    if (foot <= top) continue;
    p.rect(x + i, top - 1, 1, foot - top + 2, C.ink);
    p.rect(x + i, top, 1, foot - top, color);
    for (let j = top + 1 + ((i * 3) % 4); j < foot; j += 4)
      p.px(x + i, j, (i * 7 + j) % 5 < 2 ? light : dark);
    p.px(x + i, top, light);
    p.px(x + i, foot - 1, dark);
  }
  // A tin finial on each horn.
  for (const at of [x, x + w - 1]) {
    p.rect(at, y - 5, 1, 5, C.ink);
    p.px(at, y - 5, "#dfe5ea");
    p.px(at, y - 3, "#dfe5ea");
  }
}

/** A brick wall running across, `n` tiles of it. */
const wallAcross = (n: number): ThingArt =>
  still(n * TILE, 26, (p) => {
    const w = n * TILE;
    p.rect(0, 24, w, 2, C.shadow);
    p.rect(0, 5, w, 20, C.ink);
    brick(BRICK)(p, 0, 11, w, 13);
    p.rect(0, 6, w, 5, shade(BRICK, 0.2));
    p.rect(0, 10, w, 1, shade(BRICK, -0.3));
    for (let x = 0; x < w; x += 8) p.rect(x + 7, 6, 1, 4, shade(BRICK, -0.1));
    for (let x = 4; x + 13 < w; x += 48) pier(p, x, 0, 24);
  });
/** A brick wall running down the screen, `n` tiles of it. */
const wallDown = (n: number): ThingArt =>
  still(14, n * TILE + 10, (p) => {
    const h = n * TILE + 10;
    p.rect(1, 0, 11, h, C.ink);
    p.rect(2, 1, 9, h - 14, shade(BRICK, 0.2));
    for (let y = 6; y < h - 14; y += 6) p.rect(2, y, 9, 1, shade(BRICK, -0.06));
    brick(BRICK)(p, 2, h - 14, 9, 13);
    for (let y = 0; y < h - 20; y += 48) pier(p, 0, y, 20);
  });
function pier(p: Pen, x: number, y: number, h: number): void {
  p.rect(x, y + 1, 13, h, C.ink);
  brick(BRICK)(p, x + 1, y + 7, 11, h - 7);
  p.rect(x + 1, y + 2, 11, 5, shade(BRICK, 0.28));
  p.rect(x + 1, y + 6, 11, 1, shade(BRICK, -0.3));
}

/** Half of the split gate: courses of rubbed brick stepping in as they rise, cut clean on the path's side. */
function candiBentar(p: Pen, tiers: number, foot: number, w: number, clean: boolean): void {
  cast(p, 2, foot, w - 2);
  const each = Math.floor((foot - 14) / tiers);
  // The plinth.
  p.rect(0, foot - 12, w, 12, C.ink);
  brick(BRICK)(p, 1, foot - 11, w - 2, 10);
  p.rect(1, foot - 11, w - 2, 2, shade(BRICK, 0.26));
  for (let k = 0; k < tiers; k++) {
    const inset = 2 + k * ((w / 2 - 6) / tiers);
    const y = foot - 12 - (k + 1) * each;
    const [x0, x1] = [Math.round(inset), Math.round(w - inset)];
    p.rect(x0, y, x1 - x0, each + 1, C.ink);
    brick(BRICK)(p, x0 + 1, y + 1, x1 - x0 - 2, each);
    // Each course has a lip, and small horns on its corners.
    p.rect(x0 - 1, y, x1 - x0 + 2, 3, C.ink);
    p.rect(x0, y + 1, x1 - x0, 1, shade(BRICK, 0.3));
    for (const x of [x0 - 1, x1 - 1]) {
      p.rect(x, y - 3, 3, 4, C.ink);
      p.px(x + 1, y - 2, shade(BRICK, 0.2));
    }
  }
  if (!clean) return;
  // The cut: rubbed flat, and on it a boss, one lozenge within another round a small round heart. No petals: four of
  // them at this size leave a cross between them, and this gate has nothing to do with one.
  const [cx, cy] = [w / 2, foot - 12 - each + 1];
  for (const [reach, tone] of [
    [7, -0.42],
    [6, 0.3],
    [4, -0.24],
    [3, 0.1],
  ] as const)
    for (let j = -reach; j <= reach; j++) {
      const half = reach + 1 - Math.abs(j);
      p.rect(cx - half, cy + j, half * 2, 1, shade(BRICK, tone));
    }
  p.rect(cx - 1, cy - 2, 2, 5, "#f0d2a8");
  p.rect(cx - 2, cy - 1, 4, 3, "#f0d2a8");
}

/** A hedge of pucuk merah, red shoots over green. */
const redHedge = still(
  10 * TILE,
  22,
  (p) => {
    const w = 10 * TILE;
    p.rect(0, 20, w, 2, C.shadow);
    p.rect(0, 3, w, 18, C.leafInk);
    p.rect(1, 4, w - 2, 16, C.leafDark);
    for (let y = 2; y < 20; y++)
      for (let x = 1; x < w - 1; x++) {
        const k = hash(x, y, 51);
        if (y < 11) {
          if (y > 3 || k < 0.4)
            p.px(x, y, k < 0.2 ? "#d5502f" : k < 0.32 ? "#ee8a4a" : k < 0.5 ? C.leafLight : C.leaf);
        } else if (k < 0.3) p.px(x, y, k < 0.24 ? C.leaf : "#b8442c");
      }
  },
  { grows: true },
);

const penjor = (left: boolean): ThingArt =>
  still(
    30,
    78,
    (p) => {
      const at = (x: number) => (left ? 29 - x : x);
      cast(p, left ? 21 : 2, 76, 8);
      let last = [6, 74];
      for (let k = 0; k <= 60; k++) {
        const t = k / 60;
        const x = Math.round(6 + 17 * t ** 3);
        const y = Math.round(74 - 72 * Math.sin((t * Math.PI) / 1.75) + (t > 0.9 ? (t - 0.9) * 40 : 0));
        for (let s = 0; s <= 4; s++) {
          const [px, py] = [last[0]! + ((x - last[0]!) * s) / 4, last[1]! + ((y - last[1]!) * s) / 4];
          p.rect(at(Math.round(px)) - 1, Math.round(py), 3, 1, C.ink);
          p.px(at(Math.round(px)), Math.round(py), k % 8 < 1 ? "#9a8238" : BAMBOO);
        }
        last = [x, y];
        if (k > 14 && k < 54 && k % 5 === 0) {
          // Young palm leaf, cut in fringes.
          p.rect(at(x + 2) - 1, y + 1, 3, 4, "#e8dc9a");
          p.px(at(x + 2), y + 5, "#c9b45e");
        }
      }
      const [x, y] = [at(last[0]!), last[1]!];
      p.rect(x, y, 1, 6, C.ink);
      p.rect(x - 3, y + 6, 7, 6, C.ink);
      p.rect(x - 2, y + 7, 5, 4, "#f2e6a8");
      p.rect(x - 1, y + 12, 1, 6, "#e8dc9a");
      p.rect(x + 1, y + 12, 1, 8, "#e8dc9a");
    },
    { dx: left ? -9 : 9 },
  );

/** A paper lantern on its post, painted with small figures; `lit` by whoever lights any of the four. */
const damarKurung = changing(
  18,
  36,
  (way) => way,
  (p, glass, lit) => {
    cast(p, 4, 34, 10);
    p.rect(7, 18, 4, 17, C.ink);
    p.rect(8, 18, 2, 16, TEAK);
    p.rect(2, 6, 14, 14, C.ink);
    p.rect(3, 7, 12, 12, lit ? "#ffe9b0" : "#efe6d2");
    p.rect(3, 12, 12, 1, RED);
    for (let i = 0; i < 4; i++) {
      const c = ["#d8392f", "#3f78ad", "#4f8f5a", "#e2913a"][i]!;
      p.rect(4 + i * 3, 9, 1, 3, c);
      p.rect(4 + i * 3, 15, 1, 3, ["#4f8f5a", "#e2913a", "#d8392f", "#3f78ad"][i]!);
      p.px(4 + i * 3, 8, C.ink);
      p.px(4 + i * 3, 14, C.ink);
    }
    if (lit) glass.push({ x: 3, y: 7, w: 12, h: 12 });
    for (let j = 0; j < 6; j++) {
      p.rect(8 - j - 1, 1 + j, j * 2 + 4, 1, C.ink);
      p.rect(8 - j, 1 + j, j * 2 + 2, 1, j < 5 ? RED : shade(RED, -0.25));
    }
    p.rect(8, 0, 2, 1, GOLD);
  },
);

/** Rice on its terrace, `w` tiles by `h`: a bank, and stalks from just planted (0) to ripe (3). */
function sawah(w: number, h: number, stage: 0 | 1 | 2 | 3): ThingArt {
  const [wide, tall] = [w * TILE, h * TILE + 5];
  return still(wide, tall, (p) => {
    p.rect(0, 0, wide, tall, C.ink);
    p.rect(1, tall - 6, wide - 2, 5, "#7a5636");
    p.rect(1, tall - 6, wide - 2, 1, "#6f9a45");
    p.rect(1, 1, wide - 2, tall - 8, "#6f9a45");
    p.rect(3, 3, wide - 6, tall - 11, stage === 3 ? "#a8863c" : "#7fb6cf");
    const [stalk, tip, deep] = (
      [
        ["#8fc95a", "#b8e07c", "#5f9a4a"],
        ["#7fc04a", "#a8dc6c", "#4f8f3e"],
        ["#a3b84a", "#d6c65a", "#6f9a3e"],
        ["#d9a83a", "#f3cf62", "#a8782a"],
      ] as const
    )[stage];
    const high = [3, 5, 6, 7][stage]!;
    for (let y = 6; y < tall - 7; y += stage ? 5 : 6)
      for (let x = 4 + ((y >> 2) % 2) * 2; x < wide - 5; x += stage ? 4 : 5) {
        p.rect(x, y - high + 2, 1, high, stalk);
        p.px(x + 1, y - high + 3, tip);
        p.px(x - 1, y - high + 4, stage === 3 ? tip : stalk);
        p.px(x, y + 2, deep);
        if (stage > 1) p.px(x + 2, y - high + 4, tip);
      }
  });
}

/** Two posts' worth of a small pavilion: its floor behind whoever sits in it, its roof before them. */
const pavilion = (
  w: number,
  high: number,
  floor: (p: Pen, foot: number) => void,
  roof: (p: Pen) => void,
): ThingArt =>
  still(
    w,
    40,
    (p) => {
      cast(p, 3, 37, w - 6);
      floor(p, 38);
    },
    {
      sort: -30,
      over: still(
        w + 8,
        high,
        (p) => {
          for (const x of [6, w]) {
            p.rect(x, 12, 3, high - 14, C.ink);
            p.rect(x + 1, 12, 1, high - 15, BAMBOO);
          }
          roof(p);
        },
        { dy: -1, sort: 1 },
      ),
    },
  );

const palm = still(52, 66, (p) => {
  cast(p, 20, 63, 14);
  for (let y = 18; y < 64; y++) {
    const x = 26 + Math.round(Math.sin((y - 18) / 30) * 3) - 2;
    p.rect(x - 1, y, 6, 1, C.ink);
    p.rect(x, y, 4, 1, y % 4 === 0 ? "#6d4f38" : "#94704e");
    p.px(x, y, "#b58d66");
  }
  const crown = (dx: number, dy: number, droop: number) => {
    for (let k = 0; k < 22; k++) {
      const [x, y] = [26 + dx * k, 18 + dy * k + droop * k * k];
      for (let i = 0; i < 5 - Math.floor(k / 6); i++)
        p.px(Math.round(x), Math.round(y + i), i === 0 ? "#8fcf62" : i < 3 ? "#4f9b3d" : "#2f6a34");
      p.px(Math.round(x), Math.round(y - 1), "#234a26");
    }
  };
  crown(-0.8, -0.5, 0.022);
  crown(0.8, -0.5, 0.022);
  crown(-1.05, -0.1, 0.03);
  crown(1.05, -0.1, 0.03);
  crown(-0.4, -0.75, 0.012);
  crown(0.45, -0.75, 0.012);
  crown(-0.75, 0.3, 0.03);
  crown(0.75, 0.3, 0.03);
  for (const [x, y] of [
    [23, 20],
    [27, 21],
    [25, 23],
  ] as const) {
    p.rect(x - 1, y - 1, 5, 5, C.ink);
    p.rect(x, y, 3, 3, "#8a6238");
    p.px(x, y, "#b98a5c");
  }
});

const banana = still(36, 40, (p) => {
  cast(p, 10, 38, 16);
  for (const x of [13, 20]) {
    p.rect(x - 1, 18, 5, 21, C.ink);
    p.rect(x, 18, 3, 20, "#9ab45e");
    p.rect(x, 18, 1, 20, "#c2d68a");
  }
  // Broad leaves, bent over, their edges torn by the wind.
  for (const [dx, up, long] of [
    [-1, 1.35, 15],
    [1, 1.35, 15],
    [-0.45, 1.7, 14],
    [0.5, 1.7, 14],
    [-1.1, 0.5, 14],
    [1.1, 0.5, 14],
  ] as const)
    for (let k = 0; k < long; k++) {
      const [x, y] = [18 + dx * k, 19 - up * k + 0.08 * k * k];
      const half = Math.round(Math.sin(((k + 1) / (long + 1)) * Math.PI) * 3);
      p.rect(Math.round(x) - half - 1, Math.round(y), half * 2 + 3, 1, "#2f5f2c");
      p.rect(Math.round(x) - half, Math.round(y), half * 2 + 1, 1, k % 4 === 3 ? "#4f9040" : "#6cb04c");
      p.px(Math.round(x), Math.round(y), "#a8d878");
    }
  p.rect(22, 21, 5, 6, C.ink);
  p.rect(23, 22, 3, 4, "#e8d24a");
});

/** A box with bronze bars on it, red and gold: the demung's are longer than the saron's. */
const bars = (long: number): ThingArt =>
  still(18, 18, (p) => {
    cast(p, 1, 16, 16);
    p.rect(0, 5, 18, 12, C.ink);
    p.rect(1, 9, 16, 7, RED);
    p.rect(1, 9, 16, 1, GOLD);
    p.rect(1, 15, 16, 1, GOLD);
    p.rect(1, 6, 16, 3, "#6d221e");
    for (let i = 0; i < 7; i++) {
      p.rect(2 + i * 2, 6 - long + (i >> 2), 1, 3 + long, BRONZE);
      p.px(2 + i * 2, 6 - long + (i >> 2), "#f9dc8a");
    }
    p.rect(0, 3, 2, 10, C.ink);
    p.rect(16, 3, 2, 10, C.ink);
    p.px(0, 3, GOLD);
    p.px(17, 3, GOLD);
  });

/** A bronze kettle with its boss, seen from in front. */
function kettle(p: Pen, x: number, y: number): void {
  p.rect(x, y + 1, 7, 5, C.ink);
  p.rect(x + 1, y, 5, 6, C.ink);
  p.rect(x + 1, y + 1, 5, 4, BRONZE);
  p.rect(x + 1, y + 1, 5, 1, "#f0c060");
  p.rect(x + 3, y - 1, 1, 2, "#f9dc8a");
  p.rect(x + 1, y + 4, 5, 1, "#a86f22");
}

/** Bamboo tubes in their frames on a rack: half the scale, longest first. */
const angklung = still(26, 32, (p) => {
  cast(p, 2, 30, 22);
  for (const x of [1, 23]) {
    p.rect(x, 2, 2, 29, C.ink);
    p.px(x, 4, BAMBOO);
  }
  p.rect(0, 3, 26, 3, C.ink);
  p.rect(1, 4, 24, 1, BAMBOO);
  for (let i = 0; i < 4; i++) {
    const [x, h] = [3 + i * 5, 18 - i * 3];
    p.rect(x, 6, 5, h, C.ink);
    p.rect(x + 1, 6, 1, h - 1, BAMBOO);
    p.rect(x + 3, 9, 1, h - 5, "#e6d08a");
    p.rect(x + 1, 6 + h - 2, 3, 1, "#9a8238");
  }
});

/** A mat of woven pandan with a red border. */
const mat = (w: number, h: number): ThingArt =>
  still(
    w,
    h,
    (p) => {
      p.rect(1, 1, w - 2, h - 2, "#9a3a30");
      p.rect(2, 2, w - 4, h - 4, "#e6d3a2");
      for (let y = 4; y < h - 4; y += 2)
        for (let x = 4 + (y % 4 ? 0 : 2); x < w - 4; x += 4) p.rect(x, y, 2, 1, "#d2ba80");
      for (let x = 4; x < w - 4; x += 6) {
        p.rect(x, 3, 3, 1, "#c8453a");
        p.rect(x, h - 4, 3, 1, "#c8453a");
      }
    },
    { lies: true },
  );

/** Everything in Nusantara Mini, by its id. */
export const NUSANTARA_ART: Readonly<Record<string, ThingArt>> = {
  // MARK: The edge
  "nusantara-mini.wall-n1": wallAcross(11),
  "nusantara-mini.wall-n2": wallAcross(10),
  "nusantara-mini.wall-w1": wallDown(8),
  "nusantara-mini.wall-w2": wallDown(9),
  // The western post carries the picture of the board over the way in.
  "nusantara-mini.gapura-w": still(
    74,
    58,
    (p) => {
      mast(p, 6);
      plate(p, "SELAMAT DATANG", 37, 9, HALL_GREEN, C.white);
      p.rect(8, 6, 58, 2, GOLD);
      for (let i = 0; i < 12; i++) p.rect(10 + i * 5, 20 + (i % 2), 3, 3, i % 2 ? C.white : "#d8392f");
    },
    { dx: 24, sort: 1.5 },
  ),
  "nusantara-mini.gapura-e": still(14, 58, (p) => mast(p, 1)),
  "nusantara-mini.gate-n": still(42, 78, (p) => candiBentar(p, 6, 76, 42, true)),
  // The southern half stands with its back to us, lower on the screen so it does not hide the way in.
  "nusantara-mini.gate-s": still(42, 58, (p) => candiBentar(p, 5, 56, 42, false)),
  "nusantara-mini.hedge-s1": redHedge,
  "nusantara-mini.hedge-s2": redHedge,
  "nusantara-mini.hedge-e": still(
    12,
    24 * TILE + 10,
    (p) => {
      for (let y = 0; y < 24 * TILE; y += 6) {
        p.rect(3, y, 5, 14, C.ink);
        p.rect(4, y + 1, 3, 12, BAMBOO);
        p.rect(4, y + 1, 1, 12, "#e6d08a");
        p.rect(4, y + 7, 3, 1, "#9a8238");
      }
      p.rect(5, 2, 1, 24 * TILE, "#8a7238");
    },
    { dx: 1 },
  ),
  "nusantara-mini.penjor-w": penjor(false),
  "nusantara-mini.penjor-e": penjor(true),

  // MARK: West Sumatra
  "nusantara-mini.rumah-gadang": still(136, 104, (p, glass) => {
    const foot = 100;
    cast(p, 14, foot, 110, 3);
    // It stands on posts, and its walls lean out as they rise.
    for (let x = 22; x < 116; x += 13) p.rect(x, foot - 13, 3, 13, C.ink);
    cut(
      p,
      [12, foot - 42, 112, 31],
      (j) => [j * 0.22, 112 - j * 0.22],
      (q, x, y, w, h) => {
        q.rect(x, y, w, h, "#8f2f28");
        carved(q, x, y + 1, w, 6);
        carved(q, x, y + 19, w, 5, "#2f2a28");
        carved(q, x, y + 24, w, 7);
      },
      true,
    );
    for (let x = 24; x < 114; x += 13) {
      p.rect(x - 1, foot - 35, 9, 12, C.ink);
      p.rect(x, foot - 34, 7, 10, "#3a2a26");
      p.rect(x, foot - 34, 3, 10, GOLD);
      p.rect(x + 4, foot - 34, 3, 10, "#c8862a");
      p.rect(x + 3, foot - 33, 1, 8, "#ffd98a");
      glass.push({ x: x + 3, y: foot - 33, w: 1, h: 8 });
    }
    // Four horns: one saddle within another, black palm fibre and tin.
    saddle(p, 2, 14, 132, 50, 30, 14, IJUK);
    saddle(p, 24, 6, 88, 44, 24, 12, shade(IJUK, 0.08));
    // The porch, with a horned roof of its own.
    p.rect(56, foot - 34, 24, 34, C.ink);
    for (let k = 0; k < 4; k++) p.rect(60, foot - 11 + k * 3, 16, 2, k % 2 ? TEAK : "#b98a5c");
    p.rect(57, foot - 33, 22, 22, "#6d221e");
    carved(p, 57, foot - 17, 22, 6);
    p.rect(63, foot - 31, 10, 14, "#2a1f1d");
    p.rect(64, foot - 30, 8, 13, "#e8b46a");
    glass.push({ x: 64, y: foot - 30, w: 8, h: 13 });
    saddle(p, 44, foot - 54, 48, 24, 13, 8, IJUK);
  }),
  "nusantara-mini.tangga": still(24, 22, (p) => {
    for (let k = 0; k < 4; k++) {
      p.rect(4, 1 + k * 5, 16, 6, C.ink);
      p.rect(5, 2 + k * 5, 14, 2, "#b98a5c");
      p.rect(5, 4 + k * 5, 14, 2, TEAK);
    }
    // Everybody's sandals.
    for (const [x, y, c] of [
      [0, 16, "#3f78ad"],
      [0, 19, "#d8392f"],
      [21, 17, "#4f8f5a"],
      [21, 20, "#e8b84a"],
    ] as const)
      p.rect(x, y, 3, 1, c);
  }),
  "nusantara-mini.rangkiang": still(34, 48, (p) => {
    cast(p, 7, 46, 20);
    for (const x of [10, 21]) p.rect(x, 36, 3, 11, C.ink);
    cut(
      p,
      [6, 20, 22, 18],
      (j) => [j * 0.2, 22 - j * 0.2],
      (q, x, y, w, h) => {
        q.rect(x, y, w, h, "#8f2f28");
        carved(q, x, y + 1, w, 5);
        carved(q, x, y + 11, w, 6);
      },
      true,
    );
    p.rect(15, 26, 4, 5, C.ink);
    saddle(p, 1, 6, 32, 20, 10, 7, IJUK);
  }),
  "nusantara-mini.lesung": still(36, 28, (p) => {
    cast(p, 2, 26, 32);
    p.rect(1, 15, 34, 10, C.ink);
    p.rect(3, 14, 30, 1, C.ink);
    p.rect(2, 16, 32, 8, TEAK);
    p.rect(2, 21, 32, 3, shade(TEAK, -0.24));
    p.rect(5, 16, 26, 3, "#3a2418");
    p.rect(7, 17, 22, 2, "#e8d9a8");
    for (const [x, lean] of [
      [10, 1],
      [24, -1],
    ] as const)
      for (let k = 0; k < 16; k++) {
        p.rect(x + Math.round((k * lean) / 5), 1 + k, 3, 1, C.ink);
        p.px(x + 1 + Math.round((k * lean) / 5), 1 + k, k > 12 ? "#6d4326" : "#c99a68");
      }
  }),
  // A minibus that is also a sound system: its neon wakes when somebody turns it up.
  "nusantara-mini.angkot": changing(
    56,
    36,
    (way, beat) => (way ? 1 + (beat % 2) : 0),
    (p, glass, on) => {
      cast(p, 3, 33, 50);
      p.rect(2, 6, 51, 24, C.ink);
      p.rect(4, 4, 45, 3, C.ink);
      p.rect(3, 7, 49, 22, "#f0b52c");
      p.rect(5, 5, 43, 2, "#f9d870");
      p.rect(3, 19, 49, 4, "#2f63c4");
      p.rect(3, 23, 49, 1, C.white);
      for (const [x, w] of [
        [7, 9],
        [18, 9],
        [40, 8],
      ] as const) {
        p.rect(x - 1, 8, w + 2, 10, C.ink);
        p.rect(x, 9, w, 8, on ? "#f7a9d6" : "#8dc3e2");
        p.rect(x, 9, 3, 2, C.white);
        if (on) glass.push({ x, y: 9, w, h: 8 });
      }
      // The door it never shuts, with a speaker in it.
      p.rect(29, 8, 9, 21, C.ink);
      p.rect(30, 9, 7, 20, "#3a2f40");
      p.disc(33, 20, 3, on ? "#ff5fc8" : "#6b6478");
      p.rect(32, 19, 3, 3, C.ink);
      p.text("PADANG", 5, 24, C.ink);
      for (const x of [11, 44]) {
        p.disc(x, 30, 4, C.ink);
        p.disc(x, 30, 2, "#cfd6dd");
      }
      p.rect(50, 20, 3, 3, "#fff6d8");
      // The wing at the back.
      p.rect(0, 1, 12, 3, C.ink);
      p.rect(1, 2, 10, 1, "#2f63c4");
      p.rect(3, 3, 1, 4, C.ink);
      if (!on) return;
      p.rect(4, 31, 46, 2, on === 1 ? "#ff5fc8" : "#5fe0ff");
      glass.push({ x: 4, y: 31, w: 46, h: 2 });
    },
  ),

  // MARK: The quiet garden
  "nusantara-mini.candi": still(44, 72, (p) => {
    cast(p, 3, 69, 38);
    const stoneAt = (x: number, y: number, w: number, h: number) => {
      p.rect(x - 1, y - 1, w + 2, h + 2, C.ink);
      p.rect(x, y, w, h, ANDESITE);
      p.rect(x, y, w, 1, shade(ANDESITE, 0.3));
      p.rect(x + w - 3, y, 3, h, shade(ANDESITE, -0.16));
      for (let j = 4; j < h; j += 4) p.rect(x, y + j, w, 1, shade(ANDESITE, -0.2));
    };
    stoneAt(3, 59, 38, 9);
    stoneAt(6, 53, 32, 5);
    stoneAt(9, 32, 26, 20);
    stoneAt(7, 28, 30, 4);
    stoneAt(12, 20, 20, 7);
    stoneAt(15, 13, 14, 6);
    stoneAt(18, 7, 8, 5);
    p.rect(20, 2, 4, 5, C.ink);
    p.rect(21, 1, 2, 5, ANDESITE);
    for (const [x, y] of [
      [9, 25],
      [33, 25],
      [13, 17],
      [29, 17],
      [16, 10],
      [26, 10],
    ] as const) {
      p.rect(x, y, 3, 3, C.ink);
      p.px(x + 1, y, shade(ANDESITE, 0.2));
    }
    // The dark doorway, under a small face.
    p.rect(17, 36, 10, 17, C.ink);
    p.rect(18, 38, 8, 15, "#26242a");
    p.rect(18, 34, 8, 3, shade(ANDESITE, 0.16));
    p.px(20, 35, C.ink);
    p.px(23, 35, C.ink);
    p.rect(16, 57, 12, 11, C.ink);
    for (let k = 0; k < 4; k++) p.rect(17, 58 + k * 3, 10, 2, shade(ANDESITE, 0.1));
    p.rect(4, 64, 5, 2, "#7f9a4e");
    p.rect(32, 57, 4, 1, "#7f9a4e");
  }),
  // Kept low: its crown reaches over the wall, and there is a road behind it.
  "nusantara-mini.beringin": still(
    76,
    64,
    (p) => {
      cast(p, 14, 60, 48, 3);
      for (const [x, w] of [
        [26, 4],
        [33, 9],
        [46, 4],
      ] as const) {
        p.rect(x - 1, 38, w + 2, 23, C.ink);
        p.rect(x, 38, w, 22, "#7d5f45");
        p.rect(x, 38, 1, 22, "#a3805e");
      }
      // Its roots come down out of the crown.
      for (const [x, h] of [
        [16, 14],
        [21, 17],
        [30, 19],
        [44, 18],
        [54, 16],
        [60, 12],
      ] as const) {
        p.rect(x, 40, 1, h, "#a3805e");
        p.px(x + 1, 40 + h - 3, "#7d5f45");
      }
      leaves(p, 18, 30, 15);
      leaves(p, 58, 30, 15);
      leaves(p, 28, 18, 16);
      leaves(p, 48, 18, 16);
      leaves(p, 38, 30, 17);
      leaves(p, 38, 16, 14);
      for (let k = 0; k < 70; k++) {
        const [a, r] = [hash(k, 1, 52) * 6.28, Math.sqrt(hash(k, 2, 52))];
        const [x, y] = [Math.round(38 + Math.cos(a) * r * 31), Math.round(24 + Math.sin(a) * r * 17)];
        p.rect(x, y, 2, 1, k % 3 ? C.leafDark : C.leafLight);
      }
    },
    { grows: true },
  ),
  "nusantara-mini.kamboja": still(34, 36, (p) => {
    cast(p, 9, 34, 16);
    for (const [x0, y0, x1, y1] of [
      [17, 34, 16, 20],
      [16, 22, 8, 13],
      [16, 22, 25, 12],
      [16, 20, 17, 9],
    ] as const)
      for (const [grow, color] of [
        [1, C.ink],
        [0, "#b7aea0"],
      ] as const)
        for (let k = 0; k <= 14; k++) {
          const [x, y] = [Math.round(x0 + ((x1 - x0) * k) / 14), Math.round(y0 + ((y1 - y0) * k) / 14)];
          p.rect(x - grow, y, 2 + grow * 2, 1, color);
        }
    for (const [x, y] of [
      [7, 10],
      [26, 9],
      [17, 6],
      [12, 13],
      [22, 14],
    ] as const) {
      leaves(p, x, y, 5);
      p.rect(x - 1, y - 2, 3, 3, C.white);
      p.px(x, y - 1, "#f2c94c");
      p.rect(x + 2, y + 1, 2, 2, "#fbe3ea");
    }
    p.rect(11, 33, 2, 1, C.white);
    p.rect(22, 34, 2, 1, C.white);
  }),
  "nusantara-mini.bangku": still(
    34,
    14,
    (p) => {
      cast(p, 2, 12, 30);
      p.rect(1, 1, 32, 6, C.ink);
      p.rect(2, 2, 30, 3, shade(ANDESITE, 0.2));
      p.rect(2, 5, 30, 1, shade(ANDESITE, -0.2));
      for (const x of [4, 24]) {
        p.rect(x, 7, 6, 5, C.ink);
        p.rect(x + 1, 7, 4, 4, ANDESITE);
      }
    },
    { sort: -14 },
  ),

  // MARK: The wayang
  "nusantara-mini.kelir": changing(
    60,
    48,
    (way, beat) => (way ? (way - 1) * 4 + 1 + (beat % 4) : 0),
    (p, glass, which) => {
      cast(p, 3, 46, 54);
      const on = which > 0;
      const [play, beat] = [on ? Math.floor((which - 1) / 4) : -1, (which - 1) % 4];
      p.rect(3, 4, 54, 42, C.ink);
      p.rect(4, 5, 52, 38, RED);
      p.rect(4, 5, 52, 2, GOLD);
      for (const x of [4, 53]) {
        p.rect(x, 5, 3, 38, GOLD);
        p.rect(x + 1, 0, 1, 5, C.ink);
        p.px(x + 1, 0, GOLD);
      }
      p.rect(8, 9, 44, 26, on ? "#ffe3a0" : "#f3ecda");
      if (on) glass.push({ x: 8, y: 9, w: 44, h: 26 });
      const ink = on ? "#4a2f1c" : "#b9ad92";
      // The gunungan, the tree of the world: alone in the middle, or moved aside while they play.
      const tree = (cx: number) => {
        for (let j = 0; j < 20; j++) {
          const half = j < 14 ? Math.round(1 + j * 0.5) : Math.round(8 - (j - 14) * 0.7);
          p.rect(cx - half, 13 + j, half * 2, 1, ink);
        }
        p.rect(cx - 1, 20, 2, 12, on ? "#ffe3a0" : "#f3ecda");
      };
      const puppet = (x: number, right: boolean, small: boolean) => {
        const s = right ? 1 : -1;
        const top = small ? 21 : 15;
        p.rect(x - 1, top, 3, 3, ink);
        p.px(x + s * 2, top + 1, ink);
        p.rect(x - 1, top - 2, 2, 2, ink);
        p.rect(x, top + 3, small ? 3 : 1, 5, ink);
        p.rect(x - 2, top + 8, 5, 34 - top - 10, ink);
        for (let k = 0; k < 6; k++) p.px(x + s * (2 + k), top + 5 + ((k + beat) % 3), ink);
        p.rect(x - 1, 32, 1, 3, ink);
        p.rect(x + 1, 32, 1, 3, ink);
      };
      if (play === 0) tree(30 + [0, 1, 0, -1][beat]!);
      else {
        tree(play < 0 ? 30 : 13);
        if (play < 0) {
          puppet(17, true, false);
          puppet(44, false, false);
        } else if (play === 1) {
          puppet(26 + beat * 2, true, false);
          puppet(43, false, false);
        } else for (let i = 0; i < 4; i++) puppet(24 + i * 7, true, (i + beat) % 2 === 0 || i > 0);
      }
      // The banana trunk the heroes are stood in, and a red cloth along the foot.
      p.rect(6, 35, 48, 4, C.ink);
      p.rect(7, 36, 46, 2, "#9ab45e");
      carved(p, 6, 39, 48, 5);
    },
  ),
  "nusantara-mini.tikar": mat(48, 32),

  // MARK: Toraja
  // Its long side towards us, so its roof can be seen for the boat it is.
  "nusantara-mini.tongkonan": still(
    96,
    92,
    (p, glass) => {
      const foot = 88;
      cast(p, 20, foot, 56, 3);
      for (const x of [24, 34, 44, 54, 64]) {
        p.rect(x, foot - 20, 5, 20, C.ink);
        p.rect(x + 1, foot - 20, 3, 19, TEAK);
      }
      // The tall post under the prow in front.
      for (const x of [8, 85]) {
        p.rect(x, 34, 3, foot - 34, C.ink);
        p.rect(x + 1, 34, 1, foot - 35, "#b98a5c");
      }
      cut(
        p,
        [20, foot - 45, 56, 27],
        (j) => [j < 5 ? 0 : 3, j < 5 ? 56 : 53],
        (q, x, y, w, h) => {
          q.rect(x, y, w, h, "#2a2422");
          carved(q, x, y, w, 5);
          // Panels: a sun, a buffalo's head, in the four colours.
          for (let i = 0; i < 4; i++) {
            const px = x + 5 + i * 12;
            q.rect(px, y + 7, 10, 11, RED);
            q.rect(px + 1, y + 8, 8, 9, "#2a2422");
            q.rect(px + 3, y + 10, 4, 5, i % 2 ? GOLD : C.white);
            q.rect(px + 4, y + 9, 2, 7, i % 2 ? GOLD : C.white);
            q.px(px + 4, y + 12, RED);
            if (i % 2 === 0) {
              q.px(px + 2, y + 9, C.white);
              q.px(px + 7, y + 9, C.white);
            }
          }
          carved(q, x, y + 20, w, 5);
        },
        true,
      );
      glass.push({ x: 27, y: foot - 35, w: 5, h: 5 }, { x: 51, y: foot - 35, w: 5, h: 5 });
      boatRoof(p);
      // The horns up the post, a pair for every feast: crescents, their tips up.
      for (let k = 0; k < 5; k++) {
        const y = foot - 12 - k * 7;
        for (const side of [-1, 1])
          for (const [dx, dy] of [
            [1, 1],
            [2, 1],
            [3, 0],
            [4, -1],
            [4, -2],
          ] as const) {
            p.rect(9 + side * dx - (side < 0 ? 1 : 0), y + dy, 2, 2, C.ink);
            p.px(9 + side * dx, y + dy, "#d8d0c0");
          }
      }
    },
    { dy: -4 },
  ),
  "nusantara-mini.kopi-toraja": still(26, 38, (p, glass) => {
    cast(p, 3, 36, 20);
    for (const x of [4, 20]) p.rect(x, 12, 2, 25, C.ink);
    p.rect(3, 22, 20, 15, C.ink);
    p.rect(4, 23, 18, 3, "#b98a5c");
    carved(p, 4, 27, 18, 8);
    p.rect(7, 17, 5, 6, C.ink);
    p.rect(8, 18, 3, 4, C.metalLight);
    for (const x of [14, 18]) {
      p.rect(x, 20, 3, 3, C.white);
      p.px(x + 1, 20, "#4a2a1c");
    }
    p.rect(5, 14, 16, 2, "#ffd98a");
    glass.push({ x: 5, y: 14, w: 16, h: 2 });
    saddle(p, 0, 6, 26, 10, 4, 5, IJUK);
  }),

  // MARK: The hall's instruments
  "nusantara-mini.gong": still(42, 38, (p) => {
    cast(p, 3, 36, 36);
    // The stand: red and gold, a crest at each end.
    p.rect(1, 3, 40, 5, C.ink);
    p.rect(2, 4, 38, 3, RED);
    p.rect(2, 4, 38, 1, GOLD);
    for (const x of [2, 36]) {
      p.rect(x, 1, 5, 35, C.ink);
      p.rect(x + 1, 2, 3, 33, RED);
      p.rect(x + 1, 2, 3, 2, GOLD);
      p.rect(x - 1, 34, 7, 3, C.ink);
    }
    const gong = (cx: number, cy: number, r: number) => {
      p.rect(cx, 7, 1, cy - r - 6, "#d8c49a");
      p.disc(cx, cy, r, C.ink);
      p.disc(cx, cy, r - 1, BRONZE);
      p.disc(cx, cy, r - 3, "#c4822a");
      p.disc(cx, cy, 2, "#f0c060");
      p.px(cx - 1, cy - 1, "#fff1bd");
      p.rect(cx - r + 3, cy - 4, 2, 3, "#f0c060");
    };
    gong(15, 21, 10);
    gong(30, 19, 7);
  }),
  "nusantara-mini.kenong": still(28, 20, (p) => {
    cast(p, 1, 18, 26);
    for (const x of [0, 9, 18]) {
      p.rect(x, 9, 10, 10, C.ink);
      p.rect(x + 1, 11, 8, 7, RED);
      p.rect(x + 1, 11, 8, 1, GOLD);
      p.rect(x + 1, 17, 8, 1, GOLD);
      kettle(p, x + 1, 4);
    }
  }),
  "nusantara-mini.demung": bars(3),
  "nusantara-mini.saron": bars(2),
  "nusantara-mini.kendang": still(24, 20, (p) => {
    cast(p, 2, 18, 20);
    p.rect(3, 13, 4, 6, C.ink);
    p.rect(16, 13, 4, 6, C.ink);
    p.rect(1, 4, 21, 11, C.ink);
    p.rect(4, 3, 14, 13, C.ink);
    p.rect(3, 5, 17, 9, "#8a3a26");
    p.rect(4, 4, 13, 2, "#b4583a");
    for (let x = 5; x < 18; x += 3)
      for (let k = 0; k < 8; k++) p.px(x + (k % 4 < 2 ? 0 : 1), 5 + k, "#e8d9a8");
    p.rect(1, 5, 3, 9, "#e8dcc0");
    p.rect(2, 8, 1, 3, C.ink);
    p.rect(19, 6, 2, 7, "#e8dcc0");
  }),
  "nusantara-mini.bonang": still(18, 40, (p) => {
    cast(p, 1, 38, 16);
    p.rect(0, 1, 18, 38, C.ink);
    p.rect(1, 2, 16, 32, "#6d221e");
    p.rect(1, 34, 16, 4, RED);
    p.rect(1, 34, 16, 1, GOLD);
    p.rect(1, 2, 1, 32, GOLD);
    p.rect(16, 2, 1, 32, GOLD);
    for (let k = 0; k < 5; k++) for (const x of [2, 9]) kettle(p, x, 3 + k * 6);
  }),
  "nusantara-mini.tikar-hall": mat(32, 32),
  ...Object.fromEntries(["w1", "w2", "n1", "n2"].map((n) => [`nusantara-mini.lantern-${n}`, damarKurung])),

  // MARK: The kampung's corner
  // Three cloths on the line. The last is the one that was in the vat.
  "nusantara-mini.batik": changing(
    54,
    34,
    (way) => way,
    (p, _glass, dye) => {
      for (const x of [1, 50]) {
        p.rect(x, 2, 3, 31, C.ink);
        p.rect(x + 1, 3, 1, 29, BAMBOO);
      }
      p.rect(0, 4, 54, 1, C.ink);
      const cloth = (x: number, ground: string, write?: (left: number) => void) => {
        p.rect(x, 5, 14, 23, C.ink);
        p.rect(x + 1, 5, 12, 22, ground);
        // Nothing is written on a fresh one yet.
        if (!write) return;
        write(x + 1);
        // The hem: a row of points, cream on brown.
        p.rect(x + 1, 24, 12, 3, "#3a2114");
        for (let i = 0; i < 12; i += 4) {
          p.rect(x + 1 + i, 26, 3, 1, "#f0dcae");
          p.px(x + 2 + i, 25, "#f0dcae");
        }
      };
      /** Kawung: the palm's fruits, cut across, four round a seed. */
      const fruits = (mark: string) => (left: number) => {
        for (let j = 5; j < 24; j += 7)
          for (let i = 0; i < 12; i += 7) {
            for (const [dx, dy] of [
              [0, 0],
              [3, 0],
              [0, 3],
              [3, 3],
            ] as const)
              p.rect(left + i + dx, j + dy, 2, 2, mark);
          }
      };
      /** Truntum: small stars, a gold seed in each. */
      const stars = (left: number) => {
        for (let j = 7; j < 23; j += 4)
          for (let i = 1 + ((j >> 2) % 2) * 2; i < 11; i += 4) {
            for (const [dx, dy] of [
              [0, 0],
              [2, 0],
              [0, 2],
              [2, 2],
            ] as const)
              if (i + dx < 12) p.px(left + i + dx, j + dy, "#e8d8b0");
            p.px(left + i + 1, j + 1, GOLD);
          }
      };
      /** Mega mendung, the clouds of Cirebon: each a step paler than the one round it. */
      const clouds = (left: number) => {
        for (const [cx, cy] of [
          [4, 8],
          [9, 13],
          [3, 18],
          [10, 21],
        ] as const)
          for (const [reach, blue] of [
            [3, "#cfe0f2"],
            [2, "#7f9fd0"],
            [1, "#2f4f96"],
          ] as const) {
            const [from, to] = [Math.max(0, cx - reach - 1), Math.min(12, cx + reach + 2)];
            p.rect(left + from, cy, to - from, 1, blue);
            if (cy + 1 < 24) p.rect(left + from + 1, cy + 1, Math.max(1, to - from - 2), 1, blue);
            // Its curl, up on one side.
            if (reach > 1)
              p.rect(left + Math.max(0, cx - reach + 1), cy - reach + 1, reach + 1, reach - 1, blue);
          }
      };
      cloth(5, "#6b4226", fruits("#f0dcae"));
      cloth(20, "#1d2b52", stars);
      if (dye === 1) cloth(35, "#23407f", clouds);
      else if (dye === 2) cloth(35, "#7a4a24", fruits("#e2bf8a"));
      else if (dye === 3) cloth(35, "#9a2f2a", fruits("#f0bfa0"));
      else cloth(35, "#efe7d2");
    },
  ),
  "nusantara-mini.vat": changing(
    26,
    20,
    (way) => way,
    (p, _glass, dye) => {
      cast(p, 1, 18, 24);
      for (const [x, y, c] of [
        [12, 2, ["#2f4f96", "#8a5a34", "#a3342c", "#2f4f96"][dye]!],
        [1, 6, ["#dfe6ea", "#2f4f96", "#8a5a34", "#a3342c"][dye]!],
      ] as const) {
        p.rect(x, y + 2, 12, 10, C.ink);
        p.rect(x + 1, y, 10, 13, C.ink);
        p.rect(x + 1, y + 4, 10, 7, "#a5694a");
        p.rect(x + 1, y + 4, 3, 7, "#c98a68");
        p.rect(x + 1, y + 1, 10, 3, c);
        p.rect(x + 2, y + 1, 4, 1, shade(c, 0.35));
      }
    },
  ),
  "nusantara-mini.jukung": still(
    24,
    44,
    (p) => {
      // The boat, its bow up the lake, heaped with fruit.
      for (let y = 2; y < 42; y++) {
        const half = Math.round(8 * Math.sin(((y - 1) / 42) * Math.PI) ** 0.6);
        p.rect(12 - half - 1, y, half * 2 + 2, 1, C.ink);
        p.rect(12 - half, y, half * 2, 1, "#a5734a");
        if (half > 3) p.rect(12 - half + 2, y, half * 2 - 4, 1, "#5e3f2a");
      }
      for (let k = 0; k < 13; k++) {
        const [x, y] = [8 + ((k * 5) % 8), 24 + Math.floor(k / 3) * 3];
        p.rect(x, y, 3, 3, ["#ee8b2f", "#e8c94a", "#6fae3e", "#ee8b2f"][k % 4]!);
        p.px(x, y, C.white);
      }
      // She sits in the stern under a tanggui as wide as she is.
      p.rect(7, 14, 10, 8, C.ink);
      p.rect(8, 15, 8, 6, "#c8456a");
      round(p, 12, 11, 9, 4, C.ink);
      round(p, 12, 10, 8, 3, "#d9b55c");
      p.rect(9, 8, 5, 1, "#f0d68a");
    },
    { sort: -8 },
  ),
  "nusantara-mini.sate": still(22, 24, (p, glass) => {
    cast(p, 2, 22, 18);
    for (const x of [4, 16]) p.rect(x, 14, 2, 9, C.ink);
    p.rect(1, 8, 20, 8, C.ink);
    p.rect(2, 10, 18, 5, "#4a4650");
    p.rect(2, 9, 18, 2, "#ff8a3a");
    p.rect(5, 9, 3, 1, "#ffd35c");
    p.rect(13, 9, 3, 1, "#ffd35c");
    glass.push({ x: 2, y: 9, w: 18, h: 2 });
    for (let x = 3; x < 19; x += 3) {
      p.rect(x, 4, 1, 8, "#e0c890");
      p.rect(x, 6, 2, 4, "#8a4a26");
    }
    p.rect(17, 1, 5, 6, C.ink);
    p.rect(18, 2, 3, 4, "#e0c890");
  }),
  // The tent: a blue tarp with a patch, and the hand-painted banner with the catfish.
  "nusantara-mini.warung": still(48, 100, (p, glass) => {
    const foot = 98;
    cast(p, 3, foot - 1, 42);
    for (const x of [4, 41]) {
      p.rect(x, 40, 3, foot - 41, C.ink);
      p.rect(x + 1, 40, 1, foot - 42, BAMBOO);
    }
    p.rect(6, 60, 35, 22, "#3a2c26");
    p.rect(8, 63, 31, 2, "#ffd98a");
    glass.push({ x: 8, y: 63, w: 31, h: 5 });
    // Sachets in strips, and jars.
    for (let x = 9; x < 38; x += 4)
      for (let j = 0; j < 3; j++)
        p.rect(x, 66 + j * 3, 3, 2, ["#d8392f", "#f2c94c", "#4f8f5a", "#3f78ad"][(x + j) % 4]!);
    p.rect(3, 77, 42, 20, C.ink);
    boards(TEAK, true, 4)(p, 4, 82, 40, 14);
    p.rect(4, 78, 40, 4, "#c99a68");
    for (const [x, c] of [
      [8, "#d8392f"],
      [15, "#f0e6d2"],
      [21, "#6fae3e"],
      [34, "#e8c94a"],
    ] as const) {
      p.rect(x, 74, 5, 6, C.ink);
      p.rect(x + 1, 75, 3, 4, c);
    }
    // The banner.
    p.rect(4, 46, 40, 16, C.ink);
    p.rect(5, 47, 38, 14, C.white);
    p.text("PECEL", 7, 48, "#d8392f");
    p.text("LELE", 7, 55, "#2f63c4");
    p.rect(27, 52, 11, 5, "#5d6470");
    p.rect(26, 53, 13, 3, "#5d6470");
    p.rect(38, 51, 3, 7, "#5d6470");
    p.px(28, 53, C.white);
    p.rect(24, 51, 3, 1, "#5d6470");
    p.rect(24, 57, 3, 1, "#5d6470");
    // The tarp over it all, pulled tight over its ridge.
    cut(
      p,
      [0, 0, 48, 47],
      (j) => (j < 3 ? [3 - j, 45 + j] : [0, 48]),
      (q, x, y, w, h) => {
        for (let j = 0; j < h; j++) q.rect(x, y + j, w, 1, j < h * 0.4 ? "#3f86d8" : "#2f6fc0");
        for (let j = 0; j < h; j += 6) q.rect(x, y + j, w, 1, "rgba(255, 255, 255, 0.14)");
        q.rect(x + 15, y, 9, h, "#e2913a");
        q.rect(x + 23, y, 1, h, "#b86f24");
        q.rect(x + 31, y + 24, 10, 9, "#5fa0e4");
        q.rect(x + 31, y + 24, 10, 1, C.white);
        q.rect(x + 31, y + 32, 10, 1, C.white);
      },
      true,
    );
    p.rect(1, 19, 46, 1, "rgba(255, 255, 255, 0.4)");
  }),
  "nusantara-mini.krupuk": changing(
    18,
    24,
    (way) => (way ? 1 : 0),
    (p, _glass, open) => {
      cast(p, 2, 22, 14);
      p.rect(2, 8, 14, 15, C.ink);
      p.rect(3, 9, 12, 13, "#d8392f");
      p.rect(3, 9, 3, 13, "#ee6a55");
      p.rect(5, 12, 8, 6, C.ink);
      p.rect(6, 13, 6, 4, "#fbf1d8");
      p.px(8, 14, "#e2c88a");
      p.px(10, 15, "#e2c88a");
      if (open)
        for (let k = 0; k < 12; k++) p.rect(12 + Math.floor(k / 4), 8 - k > 0 ? 8 - k : 0, 3, 1, C.ink);
      else {
        p.rect(1, 5, 16, 4, C.ink);
        p.rect(2, 6, 14, 2, C.white);
        p.rect(7, 3, 4, 3, C.ink);
      }
    },
  ),
  "nusantara-mini.bakso": still(32, 40, (p, glass) => {
    cast(p, 3, 38, 26);
    for (const x of [4, 25]) p.rect(x, 8, 2, 14, C.ink);
    p.rect(3, 20, 26, 15, C.ink);
    p.rect(4, 21, 24, 13, "#3f86c8");
    p.rect(4, 21, 24, 3, C.white);
    p.text("BAKSO", 6, 26, C.white);
    // Behind the glass, noodles; on top, the pot.
    p.rect(6, 12, 10, 9, "rgba(214, 238, 246, 0.8)");
    p.rect(7, 17, 8, 3, "#f0d27a");
    p.rect(17, 13, 8, 8, C.ink);
    p.rect(18, 14, 6, 6, C.metalLight);
    p.rect(18, 14, 2, 6, C.white);
    glass.push({ x: 6, y: 12, w: 10, h: 5 });
    p.disc(8, 34, 4, C.ink);
    p.disc(8, 34, 2, "#cfd6dd");
    p.rect(24, 34, 2, 5, C.ink);
    for (let x = 1; x < 31; x += 5) {
      p.rect(x, 4, 5, 5, ((x - 1) / 5) % 2 ? C.white : "#d8392f");
      p.rect(x + 1, 9, 3, 1, ((x - 1) / 5) % 2 ? C.white : "#d8392f");
    }
    p.rect(0, 3, 32, 1, C.ink);
    p.rect(0, 3, 1, 6, C.ink);
    p.rect(31, 3, 1, 6, C.ink);
  }),
  "nusantara-mini.meja": still(20, 20, (p) => {
    cast(p, 2, 18, 16);
    p.rect(1, 5, 18, 9, C.ink);
    p.rect(2, 6, 16, 7, "#f3dde4");
    for (let k = 0; k < 12; k++)
      p.rect(3 + ((k * 4) % 15), 7 + (k % 3) * 2, 2, 1, k % 2 ? "#e46a9c" : "#7fae5e");
    p.rect(2, 12, 16, 1, "#cfb2bc");
    for (const x of [3, 15]) p.rect(x, 14, 2, 5, C.ink);
    p.rect(5, 2, 4, 6, C.ink);
    p.rect(6, 3, 2, 4, "#c8301f");
    p.rect(12, 3, 5, 5, C.ink);
    p.rect(13, 4, 3, 3, "#d8392f");
    p.rect(14, 2, 1, 2, C.white);
  }),
  ...Object.fromEntries(
    ["kursi-1", "kursi-2"].map((n) => [
      `nusantara-mini.${n}`,
      still(
        14,
        12,
        (p) => {
          cast(p, 2, 10, 10);
          p.rect(2, 1, 10, 5, C.ink);
          p.rect(3, 2, 8, 2, "#ee5548");
          p.rect(3, 4, 8, 1, "#c8302a");
          p.rect(2, 6, 3, 5, C.ink);
          p.rect(9, 6, 3, 5, C.ink);
          p.px(3, 6, "#c8302a");
          p.px(10, 6, "#c8302a");
        },
        { sort: -14 },
      ),
    ]),
  ),
  "nusantara-mini.ronda": pavilion(
    42,
    48,
    (p, foot) => {
      p.rect(3, foot - 14, 36, 13, C.ink);
      p.rect(4, foot - 13, 34, 5, C.woodLight);
      p.rect(4, foot - 8, 34, 6, HALL_GREEN);
      p.rect(4, foot - 8, 34, 1, C.white);
      p.rect(4, 4, 34, 21, C.ink);
      p.rect(5, 5, 32, 19, "#3f8a66");
      p.rect(5, 14, 32, 10, C.white);
      p.text("RONDA", 11, 16, HALL_GREEN);
    },
    (p) => {
      cut(p, [0, 0, 50, 17], (j) => [12 - j * 0.75, 38 + j * 0.75], tiled("#b8543c"), true);
    },
  ),
  "nusantara-mini.kentongan": still(18, 34, (p) => {
    cast(p, 4, 32, 10);
    p.rect(3, 2, 3, 31, C.ink);
    p.rect(4, 3, 1, 29, TEAK);
    p.rect(3, 2, 11, 3, C.ink);
    p.rect(4, 3, 9, 1, TEAK);
    p.rect(11, 5, 1, 3, "#d8c49a");
    p.rect(8, 7, 7, 17, C.ink);
    p.rect(9, 8, 5, 15, "#b9834f");
    p.rect(9, 8, 1, 15, "#dcae78");
    p.rect(11, 11, 1, 9, "#2a1f1a");
  }),
  // The becak: whoever rides sits out in front, the driver's saddle behind.
  "nusantara-mini.becak": still(
    28,
    34,
    (p) => {
      cast(p, 1, 31, 26);
      p.rect(4, 0, 21, 18, C.ink);
      p.rect(5, 1, 19, 4, "#2f63c4");
      p.rect(5, 1, 19, 1, "#6f9ae0");
      p.rect(5, 5, 19, 12, "#d8392f");
      p.rect(7, 7, 15, 8, "#f2c94c");
      p.rect(3, 17, 23, 8, C.ink);
      p.rect(4, 18, 21, 3, "#f2c94c");
      p.rect(4, 21, 21, 3, "#d8392f");
      for (const x of [6, 22]) {
        p.disc(x, 28, 4, C.ink);
        p.disc(x, 28, 3, "#cfd6dd");
        p.px(x, 28, C.ink);
      }
    },
    { sort: -14 },
  ),
  "nusantara-mini.becak-bell": still(
    24,
    30,
    (p) => {
      cast(p, 1, 28, 20);
      p.disc(7, 23, 5, C.ink);
      p.disc(7, 23, 4, "#cfd6dd");
      p.px(7, 23, C.ink);
      for (let k = 0; k < 15; k++) p.rect(7 + k, 22 - Math.round(k * 0.4), 2, 2, "#2f63c4");
      p.rect(9, 8, 2, 14, "#2f63c4");
      p.rect(6, 6, 8, 3, C.ink);
      p.rect(17, 7, 2, 12, C.ink);
      p.rect(15, 6, 7, 2, C.ink);
      p.rect(19, 3, 4, 4, C.ink);
      p.rect(20, 4, 2, 2, GOLD);
    },
    { dx: 1 },
  ),

  // MARK: Sunda and Bali
  "nusantara-mini.angklung-1": angklung,
  "nusantara-mini.angklung-2": angklung,
  "nusantara-mini.islands": still(28, 26, (p) => {
    cast(p, 3, 24, 22);
    for (const x of [5, 20]) p.rect(x, 13, 3, 12, C.ink);
    p.rect(0, 0, 28, 17, C.ink);
    p.rect(1, 1, 26, 15, TEAK);
    p.rect(2, 2, 24, 13, "#6fb3dc");
    for (const [x, y, w, h] of [
      [3, 4, 2, 2],
      [5, 6, 2, 2],
      [6, 8, 2, 2],
      [8, 11, 6, 1],
      [10, 5, 4, 4],
      [16, 6, 2, 4],
      [17, 5, 2, 1],
      [16, 12, 3, 1],
      [21, 7, 4, 3],
      [23, 10, 2, 2],
    ] as const)
      p.rect(x, y, w, h, "#4f8f45");
    for (let y = 3; y < 15; y += 2) p.px(15, y, C.white);
  }),
  "nusantara-mini.bale": pavilion(
    44,
    50,
    (p, foot) => {
      p.rect(3, foot - 12, 38, 11, C.ink);
      p.rect(4, foot - 11, 36, 6, C.woodLight);
      p.rect(4, foot - 5, 36, 3, "#a39d92");
      for (const [x, c] of [
        [7, "#e8c14a"],
        [32, "#3fa08a"],
      ] as const) {
        p.rect(x, foot - 15, 6, 5, C.ink);
        p.rect(x + 1, foot - 14, 4, 3, c);
      }
    },
    (p) => {
      cut(p, [0, 1, 52, 21], (j) => [24 - j * 1.25, 28 + j * 1.25], thatch(ALANG), true);
      p.rect(24, 0, 4, 3, C.ink);
      p.px(25, 1, "#b8543c");
    },
  ),
  "nusantara-mini.layangan": still(22, 22, (p) => {
    cast(p, 1, 20, 18);
    // A kite waiting against its reel.
    for (let j = 0; j < 14; j++) {
      const half = j < 5 ? j + 1 : Math.round((14 - j) * 0.6);
      p.rect(14 - half - 1, 2 + j, half * 2 + 2, 1, C.ink);
      p.rect(14 - half, 2 + j, half, 1, "#d8392f");
      p.rect(14, 2 + j, half, 1, C.white);
    }
    p.rect(1, 12, 9, 9, C.ink);
    p.rect(2, 13, 7, 7, C.metalLight);
    p.rect(2, 15, 7, 3, C.white);
    p.rect(2, 13, 2, 7, "#dfe5ea");
  }),

  // MARK: The rice
  "nusantara-mini.sawah-1": sawah(4, 2, 3),
  "nusantara-mini.sawah-2": sawah(4, 1, 2),
  "nusantara-mini.sawah-3": sawah(2, 2, 2),
  "nusantara-mini.sawah-4": sawah(3, 1, 1),
  "nusantara-mini.sawah-5": sawah(4, 1, 1),
  "nusantara-mini.sawah-6": sawah(3, 2, 0),
  "nusantara-mini.dangau": pavilion(
    40,
    48,
    (p, foot) => {
      p.rect(2, foot - 13, 36, 12, C.ink);
      for (let x = 3; x < 37; x += 3) {
        p.rect(x, foot - 12, 2, 6, BAMBOO);
        p.px(x, foot - 12, "#e6d08a");
      }
      p.rect(3, foot - 6, 34, 1, "#8a7238");
      for (const x of [6, 31]) p.rect(x, foot - 5, 3, 5, C.ink);
    },
    (p) => {
      cut(p, [0, 0, 48, 19], (j) => [15 - j * 0.85, 33 + j * 0.85], thatch(ALANG), true);
    },
  ),
  // The end of the bird rope, and the scarecrow it goes to, in a football shirt.
  "nusantara-mini.tali": still(
    54,
    38,
    (p) => {
      p.rect(3, 16, 3, 21, C.ink);
      p.rect(4, 17, 1, 19, BAMBOO);
      for (let k = 0; k < 40; k++) p.px(5 + k, 18 + Math.round(Math.sin((k / 40) * Math.PI) * 4), C.ink);
      for (const x of [13, 22, 31]) {
        const y = 19 + Math.round(Math.sin(((x - 5) / 40) * Math.PI) * 4);
        p.rect(x, y, 5, 6, C.ink);
        p.rect(x + 1, y + 1, 3, 4, C.metalLight);
        p.px(x + 1, y + 1, C.white);
      }
      p.rect(45, 12, 2, 25, C.ink);
      p.rect(38, 17, 16, 4, C.ink);
      p.rect(39, 18, 14, 2, "#d8392f");
      p.rect(42, 16, 8, 12, C.ink);
      p.rect(43, 17, 6, 10, "#d8392f");
      p.rect(45, 19, 2, 4, C.white);
      p.rect(43, 9, 6, 7, C.ink);
      p.rect(44, 10, 4, 5, "#e0c890");
      for (let j = 0; j < 5; j++) p.rect(46 - j - 2, 4 + j, j * 2 + 3, 1, j === 4 ? C.ink : "#d9b55c");
    },
    { dx: 19 },
  ),

  // MARK: Papua, and what grows
  "nusantara-mini.honai": still(60, 58, (p, glass) => {
    round(p, 30, 50, 27, 6, C.shadow);
    p.rect(6, 26, 48, 26, C.ink);
    p.rect(9, 52, 42, 3, C.ink);
    boards("#8a6242", false, 4)(p, 7, 26, 46, 26);
    p.rect(10, 52, 40, 2, "#6d4a30");
    p.rect(7, 40, 46, 2, "#5e4030");
    p.rect(23, 35, 14, 20, C.ink);
    p.rect(24, 36, 12, 18, "#2a1f1a");
    p.rect(26, 46, 8, 6, "#ff9a4a");
    p.rect(28, 44, 4, 4, "#ffd35c");
    glass.push({ x: 25, y: 42, w: 10, h: 11 });
    // Grass, thick and round, right down over the wall.
    const dome: Span = (j) => {
      const half = 29 * Math.sqrt(1 - ((33 - j) / 34) ** 2);
      return [30 - half, 30 + half];
    };
    cut(p, [0, 1, 60, 34], dome, thatch("#a88f58"), true);
    for (const y of [12, 22]) {
      const half = 29 * Math.sqrt(1 - ((34 - y) / 34) ** 2);
      p.rect(Math.round(31 - half), y, Math.round(half * 2) - 2, 1, "#7d6838");
    }
  }),
  "nusantara-mini.bambu": still(44, 52, (p) => {
    cast(p, 5, 50, 34);
    for (let k = 0; k < 9; k++) {
      const [x, h, lean] = [6 + k * 4, 34 + ((k * 7) % 13), ((k * 5) % 7) - 3];
      for (let j = 0; j < h; j++) {
        const at = x + Math.round(((lean * j * j) / (h * h)) * 1.6);
        p.rect(at - 1, 49 - j, 4, 1, "#3a5a2a");
        p.rect(at, 49 - j, 2, 1, j % 9 === 0 ? "#5f7f34" : k % 2 ? "#a9c055" : "#8fb04a");
      }
      const top = 49 - h;
      for (let i = 0; i < 9; i++) {
        const [lx, ly] = [Math.max(0, Math.min(39, x + lean + ((i * 5) % 11) - 5)), top + ((i * 7) % 15)];
        p.rect(lx, ly, 4, 1, i % 3 ? "#6cb04c" : "#4f8f3e");
        p.rect(lx + 1, ly + 1, 3, 1, "#8fcf62");
      }
    }
  }),
  "nusantara-mini.kelapa-1": palm,
  "nusantara-mini.kelapa-2": palm,
  "nusantara-mini.pisang-1": banana,
  "nusantara-mini.pisang-2": banana,
};

/** A red and white post of the way in from the north, with a small flag. */
function mast(p: Pen, x: number): void {
  cast(p, x - 1, 56, 12);
  p.rect(x, 3, 10, 54, C.ink);
  for (let y = 4; y < 56; y += 8) {
    p.rect(x + 1, y, 8, 4, "#d8392f");
    p.rect(x + 1, y + 4, 8, Math.min(4, 56 - y - 4), C.white);
  }
  p.rect(x + 7, 4, 2, 52, "rgba(20, 16, 28, 0.14)");
  p.rect(x - 1, 51, 12, 6, C.ink);
  p.rect(x, 52, 10, 4, HALL_GREEN);
  p.rect(x + 1, 1, 8, 3, C.ink);
  p.rect(x + 2, 1, 6, 2, GOLD);
}

/** The tongkonan's roof: a boat of split bamboo, longer along its ridge than at its eaves. */
function boatRoof(p: Pen): void {
  const [base, dark, light] = ofARoof(["#7d6b4a", "#5a4c34", "#9a8860"]);
  for (let i = 0; i < 96; i++) {
    const t = (i / 95) * 2 - 1;
    const top = Math.round(30 - 27 * Math.abs(t) ** 2);
    const under = Math.round(46 - Math.max(0, Math.abs(t) - 0.52) ** 1.35 * 92);
    if (under <= top) continue;
    p.rect(i, top - 1, 1, under - top + 2, C.ink);
    p.rect(i, top, 1, under - top, base);
    for (let y = top + 2 + (i % 2); y < under; y += 3) p.px(i, y, (i + y) % 4 ? dark : light);
    p.rect(i, top, 1, 2, light);
    p.px(i, under - 1, RED);
  }
}

// MARK: The hall

/**
 * The pendopo's roof over its floor of eight tiles by six: how far it reaches out past the floor on either side, how
 * high its eave hangs over the floor's edge, and the row of its picture that is the eave.
 */
export const HALL_EAVE = { out: 9, up: 33, row: 122 } as const;

type Rect = readonly [x0: number, y0: number, x1: number, y1: number];
/**
 * One break of a hipped roof seen from over its south side: the ring of tiles between `outer` and `inner`. The slope
 * towards us is widest, the ones to the sides are lit and shaded, the one behind is a strip.
 */
function hip(p: Pen, outer: Rect, inner: Rect, color: string): void {
  const [ox0, oy0, ox1, oy1] = outer;
  const [ix0, iy0, ix1, iy1] = inner;
  const tones = [shade(color, 0.1), shade(color, -0.2), shade(color, -0.12), color] as const;
  for (const tone of tones) ofARoof([tone, shade(tone, -0.24), shade(tone, 0.12)]);
  for (let y = oy0; y < oy1; y++)
    for (let x = ox0; x < ox1; x++) {
      if (x >= ix0 && x < ix1 && y >= iy0 && y < iy1) continue;
      // How far in from each edge, as a share of the way to the inner ring: the nearest edge owns the pixel.
      const ways = [
        (x - ox0) / (ix0 - ox0),
        (ox1 - 1 - x) / (ox1 - ix1),
        (y - oy0) / (iy0 - oy0),
        (oy1 - 1 - y) / (oy1 - iy1),
      ];
      const least = Math.min(...ways);
      const side = ways.indexOf(least);
      const tone = tones[side]!;
      const [down, along] = side < 2 ? [side === 0 ? x - ox0 : ox1 - 1 - x, y] : [y - oy0, x];
      const row = Math.floor(down / 4);
      let shadeOf = tone;
      if (down % 4 === 3) shadeOf = shade(tone, -0.24);
      else if ((along + (row % 2) * 2) % 4 === 3 && down % 4 === 2) shadeOf = shade(tone, -0.24);
      else if (hash(Math.floor(along / 4), row + side * 40, 53) < 0.14) shadeOf = shade(tone, 0.12);
      // The ridges where two slopes meet.
      const next = [...ways].sort((a, b) => a - b)[1]!;
      if (next - least < 0.045) shadeOf = shade(color, 0.3);
      p.px(x, y, shadeOf);
    }
  p.rect(ox0, oy0 - 1, ox1 - ox0, 1, C.ink);
  p.rect(ox0 - 1, oy0, 1, oy1 - oy0, C.ink);
  p.rect(ox1, oy0, 1, oy1 - oy0, C.ink);
  p.rect(ox0, oy1, ox1 - ox0, 1, C.ink);
}

/** The three breaks of a joglo: the flat skirt, the shoulder, and the steep crown on the four posts. */
export const hallRoof = lazy(() => {
  const w = 8 * TILE + HALL_EAVE.out * 2;
  return build(w, HALL_EAVE.row + 5, (p) => {
    const mid = w / 2;
    const foot = HALL_EAVE.row;
    hip(p, [1, 27, w - 1, foot], [25, 32, w - 25, 92], shade(CLAY, -0.05));
    hip(p, [25, 31, w - 25, 92], [44, 37, w - 44, 68], CLAY);
    // The shade each break throws on the one below it.
    p.rect(26, 93, w - 52, 2, "rgba(20, 16, 28, 0.22)");
    // The crown, up past the back of the rest.
    p.rect(44, 37, w - 88, 31, shade(CLAY, -0.16));
    const [lit, litEdge, dim, dimEdge] = ofARoof([0.24, 0.02, -0.18, -0.34].map((k) => shade(CLAY, k)));
    cut(p, [0, 6, w, 63], (j) => [mid - 25 - j * 0.16, mid + 25 + j * 0.16], tiled(shade(CLAY, 0.07)), true);
    for (let j = 0; j < 62; j++) {
      const half = Math.round(25 + j * 0.16);
      p.rect(mid - half + 1, 6 + j, 4, 1, j % 4 === 3 ? litEdge! : lit!);
      p.rect(mid + half - 6, 6 + j, 5, 1, j % 4 === 3 ? dimEdge! : dim!);
    }
    p.rect(mid - 34, 69, 68, 2, "rgba(20, 16, 28, 0.22)");
    // Along the top, with a crest at each end and one in the middle.
    p.rect(mid - 27, 4, 54, 5, C.ink);
    p.rect(mid - 26, 5, 52, 3, shade(CLAY, 0.26));
    for (const s of [-1, 1]) {
      p.rect(mid + s * 27 - 2, 1, 5, 7, C.ink);
      p.rect(mid + s * 27 - 1, 2, 3, 5, shade(CLAY, 0.2));
    }
    p.rect(mid - 3, 0, 6, 5, C.ink);
    p.rect(mid - 2, 1, 4, 4, GOLD);
    // The carved edge under the eave.
    p.rect(2, foot + 1, w - 4, 4, C.ink);
    p.rect(3, foot + 1, w - 6, 3, HALL_GREEN);
    for (let x = 6; x < w - 6; x += 5) p.rect(x, foot + 2, 2, 1, GOLD);
  });
});
/** One of its posts: green with a lotus of red and gold at head and foot, on a black stone. */
export const hallPost = lazy(() =>
  build(9, 40, (p) => {
    p.rect(1, 0, 7, 36, C.ink);
    p.rect(2, 0, 5, 35, HALL_GREEN);
    p.rect(2, 0, 1, 35, "#4f8f72");
    for (const y of [1, 28]) {
      p.rect(2, y, 5, 2, RED);
      p.rect(2, y + 2, 5, 1, GOLD);
      p.px(3, y + 3, GOLD);
      p.px(5, y + 3, GOLD);
    }
    p.rect(0, 34, 9, 6, C.ink);
    p.rect(1, 35, 7, 4, "#5a5650");
    p.rect(1, 35, 7, 1, "#7d7870");
  }),
);
