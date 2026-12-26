import { TILE } from "@tokenmaxxing/core/world.ts";
import { C, shade } from "./palette.ts";
import { bake, cached, hash, type Pen } from "./pixels.ts";
import { changing, seasonal, still, type ThingArt } from "./thing-art.ts";
import {
  awning,
  boards,
  brick,
  build,
  cast,
  chimney,
  cut,
  dannebrog,
  doorAt,
  flowerBox,
  type Glass,
  gabled,
  hollyhock,
  lazy,
  leaves,
  pane,
  pennant,
  plaster,
  plate,
  stepped,
  thatch,
  tiled,
} from "./town-kit.ts";

/**
 * Lille By in 2D (`core/src/districts/lille-by.ts`), a picture for each thing by its id: the whitewashed church with its
 * stepped gables, the kro and the farm under straw held down by crossed oak sticks, the baker's, the green with its
 * pond, and the allotments. What moves or was used is `game/thing-shows.ts`'s: the bell, the ducks, the hens, the ball.
 */

const LIMEWASH = "#f3eee2";
const TILES = "#b5563f";
const KRO = "#e7b04c";
const STRAW = "#b7a078";
const TAR = "#2d2a2c";
const TIMBER = "#4d8496";
const GREEN = "#2f6a4e";
const GILT = "#e6b93f";
const POST_RED = "#cf2a2a";
const GRANITE = "#8f8b88";

/** Crossed oak sticks along a ridge, `w` pixels of it. */
function ridgeSticks(p: Pen, x: number, y: number, w: number): void {
  p.rect(x, y, w, 2, shade(STRAW, -0.3));
  for (let i = 2; i < w - 4; i += 7) {
    p.px(x + i, y - 2, C.trunkDark);
    p.px(x + i + 1, y - 1, C.trunkDark);
    p.px(x + i + 2, y, C.trunkDark);
    p.px(x + i + 3, y - 1, C.trunkDark);
    p.px(x + i + 4, y - 2, C.trunkDark);
    p.px(x + i, y + 2, C.trunkDark);
    p.px(x + i + 4, y + 2, C.trunkDark);
  }
}

/** A stepped gable of limewash with its row of red tiles along every step. */
function whiteGable(p: Pen, x: number, y: number, w: number, h: number, n: number, top: number): void {
  const outline = stepped(w, h, n, top);
  cut(p, [x, y, w, h], outline, plaster(LIMEWASH));
  let last = 99;
  for (let j = 0; j < h; j++) {
    const [a, b] = outline(j);
    if (a === last) continue;
    const wide = last === 99 ? Math.round(b - a) : Math.round((w - top) / 2 / n) + 2;
    for (const at of last === 99 ? [a] : [a, b - wide])
      p.rect(Math.round(x + at) - 1, y + j - 1, wide + 1, 2, C.ink);
    for (const at of last === 99 ? [a] : [a, b - wide])
      p.rect(Math.round(x + at), y + j - 1, wide - 1, 1, TILES);
    last = a;
  }
}

/** A round-headed window of the church, set deep. */
function churchWindow(p: Pen, glass: Glass[], x: number, y: number, h = 11): void {
  p.rect(x, y + 1, 6, h, GRANITE);
  p.rect(x + 1, y, 4, 1, GRANITE);
  p.rect(x + 1, y + 1, 4, h - 1, "#6f97ad");
  p.rect(x + 1, y + 1, 4, 1, "#4a6d80");
  p.rect(x + 3, y + 1, 1, h - 1, "#3f4f5a");
  p.rect(x + 1, y + 5, 4, 1, "#3f4f5a");
  glass.push({ x: x + 1, y: y + 1, w: 4, h: h - 1 });
}

/** The church's granite foot. */
const footing = (p: Pen, x: number, y: number, w: number, h = 4): void => {
  p.rect(x, y, w, h, GRANITE);
  for (let i = (y * 3) % 5; i < w; i += 6) p.rect(x + i, y, 1, h, shade(GRANITE, -0.22));
  p.rect(x, y, w, 1, shade(GRANITE, 0.2));
};

/** Where the bell hangs on the tower's picture, for whoever swings it. */
export const CHURCH_BELL = { x: 24, y: 30 } as const;
/** The church's bell, `lean` of a swing. */
export const churchBell = cached(
  (lean: number) => String(lean),
  (lean: number) =>
    bake(13, 11, (p) => {
      const x = 4 + lean;
      p.rect(6, 0, 1, 2, C.ink);
      p.rect(x + 1, 1, 4, 6, GILT);
      p.rect(x, 5, 6, 3, "#c4902c");
      p.px(x + 1, 2, "#f9dc8a");
      p.rect(x + 2 - lean, 8, 2, 2, C.ink);
    }),
);

const grave = (p: Pen, x: number, y: number, flowers: string, isWinter: boolean): void => {
  // Its own clipped hedge, raked gravel, the stone, and some flowers: cut spruce over them in winter.
  p.rect(x, y, 15, 14, C.leafInk);
  p.rect(x + 1, y, 13, 13, C.leaf);
  p.rect(x + 1, y, 13, 1, C.leafLight);
  p.rect(x + 3, y + 3, 9, 8, "#d8cfbb");
  for (let j = 4; j < 11; j += 2) p.rect(x + 3, y + j, 9, 1, "#c6bca6");
  p.rect(x + 4, y - 3, 7, 9, C.ink);
  p.rect(x + 5, y - 4, 5, 9, C.ink);
  p.rect(x + 5, y - 3, 5, 8, GRANITE);
  p.rect(x + 5, y - 3, 1, 8, shade(GRANITE, 0.25));
  p.rect(x + 6, y - 1, 3, 1, "#5f5b58");
  p.rect(x + 6, y + 1, 3, 1, "#5f5b58");
  if (isWinter) {
    p.rect(x + 3, y + 6, 9, 5, "#2f5140");
    for (let i = 3; i < 12; i += 2) p.rect(x + i, y + 6 + (i % 4 === 3 ? 0 : 2), 1, 3, "#47705a");
    p.px(x + 7, y + 8, "#c8392f");
    return;
  }
  for (const i of [4, 7, 10]) {
    p.rect(x + i, y + 7, 2, 2, flowers);
    p.px(x + i, y + 9, C.leafDark);
  }
};

/** A white picket fence, across or down the screen. */
function stakit(p: Pen, x: number, y: number, long: number, down: boolean): void {
  if (!down) {
    p.rect(x, y + 11, long, 2, C.shadow);
    for (const r of [3, 8]) {
      p.rect(x, y + r, long, 3, C.ink);
      p.rect(x, y + r + 1, long, 1, "#d9d5cb");
    }
    for (let i = 0; i < long - 2; i += 5) {
      p.rect(x + i, y + 1, 4, 12, C.ink);
      p.rect(x + i + 1, y, 2, 1, C.ink);
      p.rect(x + i + 1, y + 1, 2, 11, C.white);
      p.px(x + i + 2, y + 4, "#d9d5cb");
    }
    return;
  }
  // End on: the rail runs away from us, and each picket stands clear of the next.
  p.rect(x + 1, y + 5, 3, long, C.ink);
  p.rect(x + 2, y + 5, 1, long, "#d9d5cb");
  for (let j = 0; j < long; j += 8) {
    p.rect(x, y + j + 1, 5, 9, C.ink);
    p.rect(x + 1, y + j, 3, 1, C.ink);
    p.rect(x + 1, y + j + 1, 3, 8, C.white);
    p.rect(x + 3, y + j + 1, 1, 8, "#d9d5cb");
  }
}

/** A garden hut with its porch: boards in `color`, `roof` over it, and what it is called. */
const hut = (color: string, roof: string, name: string, more: (p: Pen) => void): ThingArt =>
  still(48, 48, (p, glass) => {
    cast(p, 4, 46, 38);
    p.rect(4, 22, 38, 24, C.ink);
    boards(color, true, 4)(p, 5, 23, 36, 22);
    pane(p, glass, 9, 29, 8, 8);
    doorAt(p, 23, 45, shade(color, -0.35), { w: 7, h: 13 });
    // The porch: its floor, and white posts.
    p.rect(3, 43, 40, 4, C.ink);
    p.rect(4, 44, 38, 2, C.woodLight);
    for (const x of [4, 39]) {
      p.rect(x, 22, 3, 23, C.ink);
      p.rect(x + 1, 22, 1, 22, C.white);
    }
    cut(p, [1, 3, 44, 20], (j) => (j < 1 ? [2, 42] : [0, 44]), tiled(roof), true);
    p.rect(3, 4, 40, 1, shade(roof, 0.3));
    plate(p, name, 23, 19, LIMEWASH, C.ink);
    more(p);
  });

/** One of the long table's benches. */
const bench = still(
  50,
  9,
  (p) => {
    p.rect(0, 0, 50, 5, C.ink);
    p.rect(1, 1, 48, 2, C.woodLight);
    p.rect(1, 3, 48, 1, C.wood);
    for (const x of [3, 24, 44]) p.rect(x, 5, 3, 3, C.ink);
  },
  { dy: -3, lies: true },
);

/** The town's sign: white, the black outline of the place, and its name. */
const townSign = (dx: number): ThingArt =>
  still(
    42,
    28,
    (p) => {
      cast(p, 4, 26, 34);
      for (const x of [6, 33]) p.rect(x, 14, 3, 13, C.ink);
      for (const x of [7, 34]) p.rect(x, 14, 1, 12, C.metalLight);
      p.rect(0, 0, 42, 20, C.ink);
      p.rect(1, 1, 40, 18, C.white);
      p.rect(2, 2, 38, 16, C.ink);
      p.rect(3, 3, 36, 14, C.white);
      for (const [x, y, w, h] of [
        [5, 8, 4, 2],
        [10, 5, 4, 5],
        [11, 3, 2, 2],
        [14, 7, 8, 3],
        [24, 6, 6, 4],
        [31, 7, 4, 3],
      ] as const)
        p.rect(x, y, w, h, C.ink);
      p.text("LILLE BY", 5, 12, C.ink);
    },
    { dx },
  );

const stone = (kind: number): ThingArt =>
  still(
    20,
    13,
    (p) => {
      cast(p, 1, 11, 16);
      const w = 14 + (kind % 2) * 2;
      p.rect(2, 2, w, 9, C.ink);
      p.rect(1, 4, w + 2, 6, C.ink);
      p.rect(3, 3, w - 2, 7, "#a29e9a");
      p.rect(2, 5, w, 4, "#a29e9a");
      p.rect(3, 3, w - 3, 3, "#bdb9b4");
      p.rect(4 + (kind % 3) * 3, 6, 4, 1, "#7f7b78");
      p.rect(3, 9, 4, 1, C.leaf);
    },
    { sort: -14, dy: -1 },
  );

/** The flagpole on the green, bare: what flies from it goes up and down (`flagCloth`). */
const flagpole = still(22, 92, (p) => {
  cast(p, 8, 89, 12);
  for (const [x, y] of [
    [7, 86],
    [15, 86],
  ] as const) {
    p.rect(x - 1, y - 1, 5, 4, C.ink);
    p.rect(x, y, 3, 2, "#a29e9a");
  }
  p.rect(10, 3, 3, 87, C.ink);
  p.rect(11, 3, 1, 86, C.white);
  p.rect(9, 0, 5, 4, C.ink);
  p.rect(10, 1, 3, 2, GILT);
});
/** Pictures of a flag on the wind, one after another. */
export const FLAG_FRAMES = 4;
/** From the pole's foot, the middle of its tile's south edge, to the top left of the cloth when it is right up. */
export const FLAG_AT = { x: 2, up: 88 } as const;
/** What flies from the pole on the green: Dannebrog, or vimplen when he is taken in. */
export const flagCloth = cached(
  (isUp: boolean, frame: number) => `${isUp}${frame}`,
  (isUp: boolean, frame: number) =>
    bake(46, 34, (p) => {
      if (!isUp) return pennant(p, 0, 5, 44, frame * 1.55);
      const sheet = bake(38, 32, (q) => dannebrog(q, 0, 3, 32, 24, 1 + frame * 1.55));
      for (const [dx, dy] of [
        [1, 1],
        [0, 2],
        [0, 0],
      ] as const)
        p.g.drawImage(inked(sheet), dx, dy);
      p.g.drawImage(sheet, 0, 1);
    }),
);
/** A picture's outline in ink: the same shape, all of one colour. */
function inked(sheet: HTMLCanvasElement): HTMLCanvasElement {
  return bake(sheet.width, sheet.height, (q) => {
    q.g.drawImage(sheet, 0, 0);
    q.g.globalCompositeOperation = "source-in";
    q.rect(0, 0, sheet.width, sheet.height, C.ink);
  });
}

/** Where the string of flags over the long table is, `k` of the way along it, on its picture. */
export const flagLine = (k: number): readonly [number, number] => [
  Math.round(1 + k * 112),
  Math.round(36 - 32 * k + Math.sin(k * Math.PI) * 9),
];
/** The string itself, from the flagpole to the kro's eave: small Dannebrogs, and between them lamps for the evening. */
export const flagString = lazy(() =>
  build(118, 54, (p) => {
    for (let k = 0; k <= 1; k += 0.004) p.px(...flagLine(k), C.ink);
    for (let i = 0; i < STRING_LAMPS; i++) {
      const [x, y] = flagLine((i + 0.5) / STRING_LAMPS);
      dannebrog(p, x - 2, y + 1, 6, 4);
      const [lx, ly] = flagLine((i + 1) / STRING_LAMPS);
      p.rect(lx, ly + 1, 2, 2, LAMP_COLORS[i % LAMP_COLORS.length]!);
    }
  }),
);
export const STRING_LAMPS = 9;
export const LAMP_COLORS = ["#ffd35c", "#ff7a6b", "#7fd0a0", "#7fb8ff"] as const;

/** The duck house out in the pond. */
export const duckHouse = lazy(() =>
  build(26, 26, (p) => {
    p.rect(2, 21, 22, 4, "rgba(16, 30, 52, 0.3)");
    p.rect(2, 17, 22, 6, C.ink);
    p.rect(3, 18, 20, 3, C.plankLight);
    p.rect(3, 21, 20, 1, C.plankDark);
    p.rect(6, 9, 14, 10, C.ink);
    boards("#b8302a", true, 3)(p, 7, 10, 12, 8);
    p.rect(11, 12, 5, 7, C.ink);
    p.rect(12, 11, 3, 1, C.ink);
    cut(p, [3, 1, 20, 10], gabled(20, 10), tiled("#4a4650"), true);
  }),
);

/** A clipped hedge, one tile of it, by which of its neighbours are hedge too. The town's own leaf greens. */
export const hedgeTile = cached(
  (n: boolean, s: boolean, w: boolean, e: boolean, kind: number) => `${n}${s}${w}${e}${kind}`,
  (n: boolean, s: boolean, w: boolean, e: boolean, kind: number) =>
    bake(TILE, 26, (p) => {
      const [x0, x1] = [w ? 0 : 1, e ? TILE : TILE - 1];
      const [y0, y1] = [n ? 0 : 3, s ? 16 : 14];
      if (!s) p.rect(x0, 23, x1 - x0, 3, C.shadow);
      const foot = s ? 16 : 25;
      p.rect(x0, y0, x1 - x0, foot - y0, C.leafInk);
      p.rect(
        x0 + (w ? 0 : 1),
        y0 + (n ? 0 : 1),
        x1 - x0 - (w ? 0 : 1) - (e ? 0 : 1),
        foot - y0 - 1 - (n ? 0 : 1) + (s ? 1 : 0),
        C.leafDark,
      );
      // Where it goes on below, its leaves run on to the tile's last row.
      for (let y = y0 + (n ? 0 : 1); y < (s ? foot : foot - 1); y++)
        for (let x = x0 + (w ? 0 : 1); x < x1 - (e ? 0 : 1); x++) {
          const k = hash(x + kind * 16, y, 41);
          if (y < y1) p.px(x, y, k < 0.12 ? C.leafLight : k < 0.24 ? C.leafDark : C.leaf);
          else if (k < 0.3) p.px(x, y, k < 0.2 ? C.leaf : C.leafInk);
        }
    }),
);

/** Everything in Lille By, by its id. */
export const LILLE_BY_ART: Readonly<Record<string, ThingArt>> = {
  // MARK: The church
  "lille-by.tower": still(50, 100, (p, glass) => {
    cast(p, 3, 97, 46);
    p.rect(3, 26, 42, 72, C.ink);
    plaster(LIMEWASH)(p, 4, 26, 40, 71);
    p.rect(4, 26, 3, 71, C.white);
    p.rect(37, 26, 7, 71, "rgba(90, 80, 100, 0.13)");
    whiteGable(p, 3, 7, 42, 22, 5, 8);
    // Blind niches in the gable, the opening the bell hangs in, two slits and the door.
    for (const [x, y, h] of [
      [16, 17, 6],
      [22, 12, 9],
      [28, 17, 6],
    ] as const)
      p.rect(x, y, 3, h, "#d5cdbd");
    p.rect(16, 28, 17, 16, GRANITE);
    p.rect(18, 27, 13, 1, GRANITE);
    p.rect(17, 29, 15, 15, "#2a2530");
    p.rect(17, 29, 2, 1, GRANITE);
    p.rect(30, 29, 2, 1, GRANITE);
    p.rect(16, 44, 17, 1, "#c9c2b4");
    for (const [x, y] of [
      [23, 54],
      [23, 68],
    ] as const) {
      p.rect(x, y, 3, 8, C.ink);
      p.rect(x + 1, y + 1, 1, 6, "#d8b46a");
      glass.push({ x: x + 1, y: y + 1, w: 1, h: 6 });
    }
    footing(p, 4, 92, 40, 5);
    doorAt(p, 20, 97, "#6d4a35", { w: 9, h: 15, round: true });
    // The gilt cock.
    p.rect(23, 3, 1, 5, C.ink);
    p.grid([".g..g", "ggggg", ".ggg."], { g: GILT }, 21, 0);
  }),
  "lille-by.church": still(88, 76, (p, glass) => {
    cast(p, 1, 73, 82);
    // The choir in the east, lower than the nave.
    p.rect(58, 46, 26, 27, C.ink);
    plaster(LIMEWASH)(p, 58, 47, 25, 26);
    cut(p, [56, 25, 26, 23], () => [0, 26], tiled(TILES), true);
    whiteEdge(p, 78, 20, 73);
    churchWindow(p, glass, 66, 53);
    footing(p, 58, 68, 25);
    // The nave.
    p.rect(1, 42, 60, 31, C.ink);
    plaster(LIMEWASH)(p, 2, 43, 58, 30);
    cut(p, [0, 12, 58, 32], () => [0, 58], tiled(TILES), true);
    p.rect(1, 13, 56, 1, shade(TILES, 0.3));
    p.rect(2, 45, 57, 1, "rgba(90, 80, 100, 0.25)");
    whiteEdge(p, 54, 6, 73);
    for (const x of [6, 40]) churchWindow(p, glass, x, 51, 12);
    footing(p, 2, 68, 58);
  }),
  "lille-by.porch": still(26, 38, (p) => {
    cast(p, 2, 36, 22);
    p.rect(2, 14, 22, 23, C.ink);
    plaster(LIMEWASH)(p, 3, 14, 20, 22);
    whiteGable(p, 2, 2, 22, 14, 3, 6);
    p.rect(12, 9, 2, 5, "#d5cdbd");
    doorAt(p, 8, 36, GREEN, { w: 10, h: 16, round: true });
  }),
  "lille-by.graves-west": seasonal(
    48,
    36,
    (p, _glass, growing) => {
      for (const [i, c] of ["#e46a9c", "#e8c14a", "#e46a9c", C.white, "#d8392f", "#8a78b8"].entries())
        grave(p, (i % 3) * 16, 5 + Math.floor(i / 3) * 16, c, growing === "winter");
    },
    { grows: true },
  ),
  "lille-by.graves-east": seasonal(
    32,
    36,
    (p, _glass, growing) => {
      for (const [i, c] of ["#e8c14a", "#e46a9c", C.white, "#d8392f"].entries())
        grave(p, (i % 2) * 16, 5 + Math.floor(i / 2) * 16, c, growing === "winter");
    },
    { grows: true },
  ),
  // The way into the churchyard: the western pillar carries the picture of the roof over both.
  "lille-by.gate-west": still(
    52,
    42,
    (p) => {
      pillar(p, 4);
      cut(p, [0, 2, 52, 13], (j) => [3 - j * 0.2, 49 + j * 0.2], tiled(TILES), true);
      p.rect(4, 3, 44, 1, shade(TILES, 0.3));
    },
    { dx: 16, sort: 1.5 },
  ),
  "lille-by.gate-east": still(16, 32, (p) => pillar(p, 1, -10)),

  // MARK: The green
  "lille-by.lime": still(
    26,
    36,
    (p) => {
      cast(p, 6, 34, 14);
      p.rect(17, 14, 2, 21, C.ink);
      p.rect(12, 18, 3, 17, C.trunkDark);
      p.rect(13, 18, 1, 16, C.trunk);
      p.rect(12, 26, 7, 1, "#d8c49a");
      leaves(p, 8, 14, 7);
      leaves(p, 18, 14, 7);
      leaves(p, 13, 9, 8);
    },
    { grows: true },
  ),
  ...Object.fromEntries([1, 2, 3, 4, 5, 6].map((n) => [`lille-by.stone-${n}`, stone(n)])),
  "lille-by.flag": flagpole,
  "lille-by.bench-pond": still(
    34,
    20,
    (p) => {
      cast(p, 1, 18, 32);
      p.rect(1, 0, 32, 7, C.ink);
      for (const y of [1, 4]) {
        p.rect(2, y, 30, 2, C.white);
        p.rect(2, y + 1, 30, 1, "#d9d5cb");
      }
      p.rect(0, 8, 34, 6, C.ink);
      p.rect(1, 9, 32, 2, C.white);
      p.rect(1, 12, 32, 1, "#d9d5cb");
      for (const x of [2, 16, 30]) p.rect(x, 14, 2, 5, C.ink);
    },
    { sort: -13 },
  ),
  "lille-by.feeder": still(26, 28, (p) => {
    cast(p, 3, 26, 20);
    p.rect(4, 0, 18, 11, C.ink);
    p.rect(5, 1, 16, 9, C.white);
    for (const y of [3, 5]) p.rect(7, y, 12, 1, C.stoneDark);
    p.rect(9, 7, 8, 1, POST_RED);
    p.rect(12, 11, 2, 5, C.ink);
    p.rect(3, 14, 20, 13, C.ink);
    p.rect(4, 15, 18, 11, "#2f6a4e");
    p.rect(3, 13, 20, 4, C.ink);
    p.rect(4, 14, 18, 2, "#4f8f72");
    p.rect(10, 19, 6, 2, C.ink);
  }),
  "lille-by.reunion": still(22, 32, (p) => {
    cast(p, 2, 30, 18);
    for (let y = 1; y < 31; y++) {
      const half = Math.round(9 * Math.min(1, Math.sqrt((y + 1) / 14)) - (y > 26 ? 0 : 0.5));
      p.rect(11 - half - 1, y, half * 2 + 2, 1, C.ink);
      p.rect(11 - half, y, half * 2, 1, "#a09c98");
      p.rect(11 - half, y, Math.max(1, Math.round(half * 0.6)), 1, "#bab6b1");
      p.rect(11 + half - 2, y, 2, 1, "#7f7b78");
    }
    p.rect(3, 1, 16, 1, "rgba(0,0,0,0)");
    p.text("1920", 4, 13, "#4a4644");
    p.rect(6, 20, 10, 1, "#6a6664");
    p.rect(7, 22, 8, 1, "#6a6664");
  }),
  "lille-by.board": still(28, 34, (p) => {
    cast(p, 3, 32, 22);
    for (const x of [4, 22]) p.rect(x, 7, 2, 26, C.ink);
    p.rect(3, 9, 22, 15, C.ink);
    p.rect(4, 10, 20, 13, C.wood);
    for (const [x, y, w, h, c] of [
      [5, 11, 5, 6, C.white],
      [11, 11, 6, 4, "#f2d34a"],
      [18, 12, 5, 7, C.white],
      [6, 18, 7, 4, "#9fe0ea"],
      [14, 17, 3, 5, "#f28bb2"],
    ] as const) {
      p.rect(x, y, w, h, c);
      p.rect(x + 1, y + 2, w - 2, 1, "rgba(43, 36, 51, 0.45)");
    }
    cut(p, [0, 0, 28, 9], (j) => [5 - j * 0.6, 23 + j * 0.6], tiled(TILES), true);
  }),
  "lille-by.post": still(16, 28, (p) => {
    cast(p, 3, 26, 10);
    p.rect(6, 15, 4, 12, C.ink);
    p.rect(7, 15, 2, 11, C.metalLight);
    p.rect(1, 1, 14, 16, C.ink);
    p.rect(3, 0, 10, 1, C.ink);
    p.rect(2, 2, 12, 14, POST_RED);
    p.rect(2, 2, 12, 3, shade(POST_RED, 0.2));
    p.rect(4, 6, 8, 2, C.ink);
    // The post horn under its crown.
    p.grid([".#.#.", "#####", ".....", ".###.", "#...#", ".###."], { "#": GILT }, 5, 9);
  }),
  "lille-by.bus": still(40, 40, (p) => {
    cast(p, 3, 38, 34);
    p.rect(6, 2, 2, 36, C.ink);
    p.rect(1, 1, 13, 14, C.ink);
    p.rect(2, 2, 11, 12, "#2f63c4");
    p.rect(4, 4, 7, 6, C.white);
    p.rect(5, 5, 5, 2, "#8dc3e2");
    for (const x of [5, 8]) p.rect(x, 10, 2, 1, C.white);
    p.rect(2, 17, 11, 8, C.ink);
    p.rect(3, 18, 9, 6, C.white);
    p.text("404", 1 + 1, 18, C.ink);
    p.rect(16, 23, 23, 5, C.ink);
    p.rect(17, 24, 21, 2, C.wood);
    p.rect(15, 29, 25, 5, C.ink);
    p.rect(16, 30, 23, 2, C.woodLight);
    for (const x of [18, 35]) p.rect(x, 34, 2, 5, C.ink);
  }),
  // The ice-cream van, seen from its nose, its hatch open on the right.
  "lille-by.van": still(
    40,
    52,
    (p, glass) => {
      cast(p, 3, 49, 30);
      p.rect(3, 12, 26, 37, C.ink);
      p.rect(4, 13, 24, 34, "#a9dcef");
      p.rect(4, 13, 24, 10, "#d8f1f8");
      p.rect(4, 13, 24, 1, C.white);
      // The sign on its roof, and the cone everybody runs for.
      p.rect(0, 8, 30, 9, C.ink);
      p.rect(1, 9, 28, 7, C.white);
      p.text("HJEM", 2, 10, "#d8456f");
      p.text("AI", 21, 10, "#2f63c4");
      p.rect(29, 0, 8, 14, C.ink);
      p.rect(30, 1, 6, 5, "#f9c6d8");
      p.rect(31, 0, 4, 2, "#f9c6d8");
      for (let j = 0; j < 6; j++)
        p.rect(30 + Math.floor(j / 2), 7 + j, 6 - Math.floor(j / 2) * 2, 1, j % 2 ? "#c98a4a" : "#e0a860");
      // Windscreen, nose, lights.
      p.rect(5, 24, 22, 10, C.ink);
      p.rect(6, 25, 20, 8, "#8dc3e2");
      p.rect(7, 26, 6, 2, C.white);
      p.rect(4, 35, 24, 2, "#d8456f");
      for (const x of [6, 23]) {
        p.rect(x - 1, 38, 5, 5, C.ink);
        p.rect(x, 39, 3, 3, "#fff6d8");
        glass.push({ x, y: 39, w: 3, h: 3 });
      }
      p.rect(12, 40, 8, 3, C.ink);
      p.rect(4, 45, 24, 2, "#dfe5ea");
      for (const x of [5, 22]) p.rect(x, 47, 5, 4, C.ink);
      awning(p, 28, 20, 11, ["#d8456f", C.white], 5);
      p.rect(29, 27, 5, 3, "#ffe6ae");
      glass.push({ x: 29, y: 27, w: 5, h: 3 });
      p.rect(28, 29, 9, 3, C.ink);
      p.rect(28, 30, 8, 1, C.white);
    },
    { dx: 3 },
  ),

  // MARK: The kro and the baker's
  "lille-by.kro": seasonal(120, 78, (p, glass, growing) => {
    const foot = 76;
    cast(p, 6, foot - 1, 108);
    p.rect(5, 48, 110, foot - 48, C.ink);
    plaster(KRO)(p, 6, 49, 108, foot - 50);
    p.rect(6, foot - 6, 108, 5, TAR);
    for (const x of [12, 28, 80, 96]) {
      pane(p, glass, x, 55, 9, 9);
      flowerBox(p, x - 1, 64, 11, growing === "winter" ? ["#2f5140", "#47705a"] : [POST_RED, "#e46a9c"]);
    }
    doorAt(p, 55, foot - 1, GREEN, { w: 11, h: 17 });
    p.rect(50, foot - 1, 21, 2, GRANITE);
    for (const x of [30, 90]) chimney(p, x, 14, 12, "#b3553f");
    // Straw, thick and hipped, its ridge held down by crossed sticks.
    cut(
      p,
      [0, 9, 120, 44],
      (j) => {
        const lean = j < 40 ? 20 * (1 - j / 40) ** 1.2 : 0;
        return [lean, 120 - lean];
      },
      thatch(STRAW),
      true,
    );
    ridgeSticks(p, 21, 10, 78);
    p.rect(3, 53, 114, 2, "rgba(20, 16, 28, 0.3)");
    // The gable over the door, with its window and its name.
    cut(
      p,
      [38, 16, 44, 34],
      (j) => (j < 20 ? [21 - j * 1.05, 23 + j * 1.05] : [0, 44]),
      thatch(shade(STRAW, 0.08)),
    );
    cut(p, [44, 25, 32, 24], (j) => (j < 14 ? [15 - j * 1.07, 17 + j * 1.07] : [0, 32]), plaster(KRO));
    pane(p, glass, 56, 31, 7, 7);
    p.rect(34, 42, 52, 11, C.ink);
    p.rect(35, 43, 50, 9, GREEN);
    p.rect(35, 43, 50, 1, GILT);
    p.rect(35, 51, 50, 1, GILT);
    p.text("LILLE BY KRO", 37, 45, "#f6e2a0");
  }),
  "lille-by.table": still(92, 26, (p) => {
    cast(p, 3, 23, 86, 3);
    for (const x of [6, 82]) p.rect(x, 14, 4, 10, C.ink);
    p.rect(1, 6, 90, 11, C.ink);
    p.rect(2, 7, 88, 7, C.white);
    p.rect(2, 14, 88, 3, "#dcd8ce");
    for (let x = 6; x < 88; x += 10) p.rect(x, 14, 1, 3, "#c9c4b8");
    // Plates, bottles, small flags, and the cake.
    for (let x = 6; x < 86; x += 11) {
      p.rect(x, 9, 5, 2, "#cfd8de");
      p.px(x + 2, 9, POST_RED);
    }
    for (const x of [13, 35, 57, 79]) {
      p.rect(x, 2, 3, 7, C.ink);
      p.rect(x + 1, 3, 1, 5, "#3f8a5a");
    }
    for (const x of [24, 68]) {
      p.rect(x, 0, 1, 9, C.ink);
      dannebrog(p, x + 1, 0, 6, 4);
    }
    p.rect(43, 3, 10, 7, C.ink);
    p.rect(44, 4, 8, 2, C.white);
    p.rect(44, 6, 8, 3, "#e9b98a");
    for (const x of [45, 47, 49, 51]) p.px(x, 3, POST_RED);
  }),
  "lille-by.bench-north": bench,
  "lille-by.bench-south": bench,
  "lille-by.parasol": still(34, 42, (p) => {
    cast(p, 11, 40, 12);
    p.rect(16, 10, 2, 30, C.ink);
    p.px(16, 14, C.white);
    p.rect(12, 38, 10, 3, C.ink);
    for (let j = 0; j < 12; j++) {
      const half = Math.round(16 * Math.sqrt(Math.min(1, (j + 1) / 11)));
      for (let i = -half; i < half; i++) {
        const panel = Math.floor((i / half + 1) * 2.999);
        p.px(17 + i, 1 + j, panel % 2 ? C.white : j > 8 ? shade("#2f8a52", -0.15) : "#2f8a52");
      }
      p.px(17 - half - 1, 1 + j, C.ink);
      p.px(17 + half, 1 + j, C.ink);
    }
    p.rect(1, 13, 32, 1, C.ink);
  }),
  "lille-by.baker": still(70, 78, (p, glass) => {
    const foot = 76;
    cast(p, 4, foot - 1, 62);
    chimney(p, 48, 20, 14, "#a9513b");
    cut(
      p,
      [2, 6, 66, foot - 7],
      (j) => (j < 32 ? [33 - (j + 1) * 1.03, 33 + (j + 1) * 1.03] : [0, 66]),
      brick("#a9513b"),
      true,
    );
    // White bargeboards down the gable's edges.
    for (let j = 0; j < 33; j++) {
      p.rect(35 - Math.round(j * 1.03) - 2, 6 + j, 3, 2, C.white);
      p.rect(35 + Math.round(j * 1.03) - 1, 6 + j, 3, 2, C.white);
    }
    pane(p, glass, 31, 18, 8, 8);
    plate(p, "BAGERI", 35, 31, LIMEWASH, "#7a2f26");
    p.rect(3, foot - 5, 64, 4, GRANITE);
    // The window full of bread, and who knows the queue number.
    p.rect(6, 50, 36, 17, C.ink);
    p.rect(7, 51, 34, 15, "#ffe6ae");
    glass.push({ x: 7, y: 51, w: 34, h: 15 });
    p.rect(7, 58, 34, 1, C.wood);
    for (const [x, y, w, c] of [
      [9, 55, 7, "#c98a4a"],
      [18, 54, 5, "#a86a34"],
      [25, 55, 7, "#e0b070"],
      [34, 55, 5, "#c98a4a"],
      [9, 62, 5, "#e0b070"],
      [16, 62, 8, "#8a5230"],
      [27, 61, 5, "#c98a4a"],
      [34, 62, 6, "#e0b070"],
    ] as const) {
      p.rect(x, y, w, 3, c);
      p.rect(x, y, w, 1, shade(c, 0.25));
    }
    doorAt(p, 50, foot - 1, GREEN, { w: 11, h: 18 });
    awning(p, 4, 42, 62, [GREEN, C.white], 8);
    // The gilt kringle under its crown.
    const kringle = [
      "..g.g.g..",
      "..ggggg..",
      ".........",
      ".ggg.ggg.",
      "g..ggg..g",
      "g...g...g",
      "g..g.g..g",
      ".gg...gg.",
    ];
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const)
      p.grid(kringle, { g: C.ink }, 55 + dx, 31 + dy);
    p.grid(kringle, { g: "#ffd45a" }, 55, 31);
  }),
  "lille-by.bike": still(32, 24, (p) => {
    cast(p, 2, 22, 28);
    for (const [x, r] of [
      [6, 4],
      [26, 5],
    ] as const) {
      p.disc(x, 21 - r, r, C.ink);
      p.disc(x, 21 - r, r - 1, "#cfd6dd");
      p.px(x, 21 - r, C.ink);
    }
    // The box in front with two rye loaves in it.
    p.rect(1, 7, 13, 10, C.ink);
    boards(C.woodLight, true, 3)(p, 2, 9, 11, 7);
    p.rect(3, 5, 4, 4, "#6d4326");
    p.rect(8, 5, 4, 4, "#6d4326");
    for (let k = 0; k < 10; k++) p.rect(13 + k, 15 - Math.floor(k / 3), 2, 2, "#2f63a8");
    p.rect(21, 6, 2, 11, "#2f63a8");
    p.rect(18, 5, 7, 2, C.ink);
    p.rect(13, 3, 2, 6, C.ink);
    p.rect(12, 3, 5, 1, C.ink);
    p.px(16, 2, GILT);
  }),

  // MARK: The farm
  "lille-by.farm": seasonal(54, 150, (p, glass, growing) => {
    const [x0, wide] = [4, 42];
    const foot = 147;
    const [wallH, rise, long] = [22, 17, 92];
    const [eave, mid] = [foot - wallH, x0 + wide / 2];
    cast(p, x0 + 2, foot - 1, wide + 4);
    // The gable's end: white between blue timber.
    p.rect(x0, eave - 8, wide, wallH + 8, C.ink);
    plaster(LIMEWASH)(p, x0 + 1, eave - 7, wide - 2, wallH + 6);
    for (const x of [1, 13, 27, 39]) p.rect(x0 + x, eave - 7, 2, wallH + 3, TIMBER);
    p.rect(x0 + 1, eave + 6, wide - 2, 2, TIMBER);
    p.rect(x0 + 1, foot - 5, wide - 2, 4, TAR);
    pane(p, glass, x0 + 4, eave + 9, 7, 7);
    pane(p, glass, x0 + 31, eave + 9, 6, 7);
    pane(p, glass, x0 + 18, eave - 4, 6, 6);
    doorAt(p, x0 + 17, foot - 1, TIMBER, { w: 8, h: 14, half: true });
    if (growing !== "winter") {
      hollyhock(p, x0 + 14, foot, 13);
      hollyhock(p, x0 + 28, foot, 11, "#e88fb0");
    }
    // Straw over it, its near end hipped: lit on the left, in shade on the right.
    const span = (y: number): readonly [number, number] => {
      // The hip comes down over the gable's top.
      const hip = y - (eave - rise);
      if (hip < 0) return [x0 - 3, x0 + wide + 3];
      const half = Math.max(0, wide / 2 + 3 - hip * 0.35);
      return [mid - half, mid + half];
    };
    const top = eave - rise - long + 14;
    const [sheet, shaded] = [STRAW, shade(STRAW, -0.22)].map((c) =>
      bake(54, 150, (q) => thatch(c)(q, 0, 0, 54, 150)),
    );
    for (let y = top; y < eave - 4; y++) {
      const [a, b] = span(y).map(Math.round) as [number, number];
      p.g.drawImage(sheet!, a, y, mid - a, 1, a, y, mid - a, 1);
      p.g.drawImage(shaded!, mid, y, b - mid, 1, mid, y, b - mid, 1);
      p.px(a, y, C.ink);
      p.px(b - 1, y, C.ink);
    }
    p.rect(x0 - 3, top, wide + 6, 1, C.ink);
    const [ea, eb] = span(eave - 4);
    p.rect(Math.round(ea), eave - 4, Math.round(eb - ea), 2, C.ink);
    p.rect(Math.round(ea) + 1, eave - 5, Math.round(eb - ea) - 2, 1, shade(STRAW, -0.35));
    // The eaves come down past the hip on either side.
    for (const s of [-1, 1])
      for (let k = 0; k < 14; k++) {
        const x = s < 0 ? x0 - 3 + Math.floor(k / 3) : x0 + wide + 2 - Math.floor(k / 3);
        p.rect(
          x - (s > 0 ? 1 : 0),
          eave - rise + k,
          2,
          1,
          k > 12 ? C.ink : shade(STRAW, s > 0 ? -0.3 : -0.1),
        );
      }
    p.rect(Math.floor(mid) - 1, top + 1, 3, eave - rise - top - 2, shade(STRAW, -0.24));
    for (let y = top + 4; y < eave - rise - 4; y += 7) {
      p.rect(Math.floor(mid) - 4, y, 9, 1, C.trunkDark);
      p.px(Math.floor(mid) - 4, y + 1, C.trunkDark);
      p.px(Math.floor(mid) + 4, y + 1, C.trunkDark);
    }
    chimney(p, Math.floor(mid) - 3, top + 34, 13, "#b3553f");
  }),
  // What is on it is what is in season, as in 3D: strawberries, apples, kale.
  "lille-by.stall": seasonal(38, 36, (p, _glass, growing) => {
    const [sign, tray, load, light] = (
      {
        summer: ["JORDBÆR", "#3f8a55", "#d8392f", "#f6a59a"],
        autumn: ["ÆBLER", "#8a6239", "#c8452e", "#f0b53c"],
        winter: ["GRØNKÅL", "#8a6239", "#3f6b45", "#6f9a62"],
      } as const
    )[growing];
    cast(p, 9, 34, 20);
    for (const x of [9, 27]) p.rect(x, 11, 2, 23, C.ink);
    p.rect(11, 14, 16, 8, "#d9e4dc");
    p.rect(8, 21, 22, 13, C.ink);
    boards(C.white, true, 4)(p, 9, 27, 20, 6);
    p.rect(9, 22, 20, 5, C.woodLight);
    for (const x of [10, 16]) {
      p.rect(x, 22, 5, 5, tray);
      p.rect(x, 21, 5, 3, load);
      p.px(x + 1, 21, light);
      p.px(x + 3, 22, light);
    }
    // Eggs, and the tin.
    p.rect(22, 24, 3, 2, "#f3e3c8");
    p.rect(26, 23, 3, 3, C.metalLight);
    cut(p, [6, 0, 26, 11], (j) => [3 - j * 0.3, 23 + j * 0.3], tiled("#c8392f"), true);
    plate(p, sign, 19, 11, LIMEWASH, "#7a2f26");
  }),
  "lille-by.dung": still(36, 24, (p) => {
    cast(p, 1, 21, 34);
    for (let y = 5; y < 22; y++) {
      const half = Math.round(16 * Math.sqrt((y - 4) / 18));
      p.rect(18 - half - 1, y, half * 2 + 2, 1, C.ink);
      p.rect(18 - half, y, half * 2, 1, "#5e4433");
    }
    for (let k = 0; k < 34; k++) {
      const y = 8 + Math.floor(hash(k, 1, 42) * 12);
      const half = 14 * Math.sqrt((y - 4) / 18);
      p.rect(Math.round(18 + (hash(k, 2, 42) - 0.5) * half * 1.8), y, 2, 1, k % 3 ? "#7a5a40" : "#c9a85c");
    }
    for (let k = 0; k < 14; k++) p.px(24 + Math.floor(k / 2), 12 - k + 1, "#b98a5c");
    p.rect(21, 12, 5, 1, C.metal);
  }),
  "lille-by.tractor": still(40, 32, (p) => {
    cast(p, 2, 29, 36);
    const [grey, light, dark] = ["#9aa1a6", "#c3c9cd", "#73797f"];
    // The bonnet, its grille to the left.
    p.rect(4, 9, 19, 12, C.ink);
    p.rect(5, 10, 17, 10, grey);
    p.rect(5, 10, 17, 2, light);
    p.rect(5, 13, 2, 6, dark);
    p.rect(9, 15, 12, 1, dark);
    p.rect(12, 2, 2, 8, C.ink);
    p.rect(3, 20, 24, 3, C.ink);
    // Seat, wheel and mudguard.
    p.rect(24, 5, 2, 9, C.ink);
    p.rect(22, 5, 6, 1, C.ink);
    p.rect(31, 6, 6, 2, C.ink);
    p.rect(33, 8, 2, 6, C.ink);
    p.disc(29, 20, 9, C.ink);
    p.disc(29, 20, 8, "#33303a");
    p.disc(29, 20, 5, grey);
    p.disc(29, 20, 2, light);
    p.px(29, 20, C.ink);
    for (const [x, y] of [
      [29, 12],
      [21, 20],
      [37, 20],
      [29, 28],
      [23, 14],
      [35, 14],
      [23, 26],
      [35, 26],
    ] as const)
      p.rect(x, y, 1, 1, "#5d5966");
    p.disc(8, 25, 4, C.ink);
    p.disc(8, 25, 2, grey);
  }),
  // The hatch is open while the hens are out.
  "lille-by.coop": changing(
    38,
    34,
    (way) => way,
    (p, _glass, out) => {
      cast(p, 3, 31, 32);
      p.rect(3, 13, 32, 19, C.ink);
      boards("#5a4a40")(p, 4, 14, 30, 17);
      p.rect(20, 17, 11, 7, C.ink);
      p.rect(21, 18, 9, 5, "#d8c49a");
      for (const x of [23, 26, 28]) p.rect(x, 18, 1, 5, C.ink);
      if (out) {
        p.rect(8, 19, 8, 12, "#1f1b26");
        for (let k = 0; k < 7; k++) p.rect(8 - k, 30, 8, 2, C.ink);
        p.rect(4, 30, 11, 1, C.woodLight);
      } else {
        p.rect(7, 18, 10, 13, C.ink);
        p.rect(8, 19, 8, 12, C.wood);
        // One of them is thinking about it.
        p.rect(9, 20, 5, 4, "#1f1b26");
        p.rect(10, 21, 3, 3, C.white);
        p.rect(10, 20, 2, 1, "#d8392f");
        p.px(13, 22, "#f0b53c");
      }
      cut(p, [0, 1, 38, 14], (j) => [3 - j * 0.25, 35 + j * 0.25], tiled(TILES), true);
    },
  ),
  "lille-by.yard-fence-north": still(64, 14, (p) => stakit(p, 0, 0, 64, false)),
  "lille-by.yard-fence-east": still(6, 56, (p) => stakit(p, 0, 0, 48, true), { dx: 4 }),

  // MARK: The football and the gardens
  "lille-by.goal": still(
    24,
    54,
    (p) => {
      cast(p, 3, 51, 18);
      // The net, slanting back from the bar.
      for (let x = 4; x < 22; x++)
        for (let y = 4 + Math.floor((x - 4) * 0.7); y < 51; y++) {
          if (y < 20 && y < 4 + (x - 4) * 0.7) continue;
          if ((x + y) % 4 === 0 || (x - y + 100) % 4 === 0) p.px(x, y, "rgba(251, 247, 239, 0.75)");
        }
      p.rect(20, 34, 2, 17, "#d9d5cb");
      for (const y of [2, 34]) {
        p.rect(1, y, 4, 18, C.ink);
        p.rect(2, y + 1, 2, 16, C.white);
      }
      p.rect(1, 2, 4, 34, C.ink);
      p.rect(2, 3, 2, 33, C.white);
    },
    { sort: 1 },
  ),
  // The rose arch over the lane: one walks under it.
  "lille-by.arch": still(
    36,
    46,
    (p) => {
      for (const x of [5, 28]) {
        p.rect(x - 1, 14, 5, 31, C.ink);
        p.rect(x, 15, 1, 30, C.white);
        p.rect(x + 2, 15, 1, 30, C.white);
        for (let y = 17; y < 44; y += 4) p.rect(x, y, 3, 1, C.white);
      }
      for (let i = 0; i < 28; i++) {
        const y = 12 - Math.round(Math.sin(((i + 0.5) / 28) * Math.PI) * 8);
        p.rect(4 + i, y, 1, 5, C.ink);
        p.rect(4 + i, y + 1, 1, 1, C.white);
        p.rect(4 + i, y + 3, 1, 1, C.white);
      }
      plate(p, "SOLVANG", 18, 11, GREEN, C.white);
      for (let k = 0; k < 26; k++) {
        const s = k % 2;
        const y = 6 + ((k * 7) % 38);
        const x = (s ? 28 : 3) + ((k * 5) % 6);
        p.rect(x, y, 2, 2, C.leaf);
        if (k % 3 === 0) p.rect(x, y, 2, 2, k % 2 ? "#e46a9c" : "#d8456f");
      }
    },
    { sort: 1.5 },
  ),
  "lille-by.hut-1": hut("#3f76a8", "#4a4650", "ØLLET", (p) => {
    // The deckchair, and a pennant.
    p.rect(45, 6, 1, 40, C.ink);
    for (let i = 0; i < 3; i++) p.px(45, 8 + i * 3, POST_RED);
  }),
  "lille-by.hut-2": hut("#d9a93a", "#9a4a38", "VILLA VOV", (p) => {
    p.disc(45, 36, 2, C.ink);
    p.rect(43, 34, 5, 1, C.metalLight);
    for (const x of [43, 47]) p.rect(x, 38, 1, 8, C.ink);
  }),
  "lille-by.radio": changing(
    18,
    28,
    (way) => way,
    (p, _glass, on) => {
      cast(p, 3, 26, 12);
      p.rect(8, 16, 2, 10, C.ink);
      p.rect(1, 13, 16, 4, C.ink);
      p.rect(2, 14, 14, 2, C.white);
      p.rect(3, 4, 12, 10, C.ink);
      p.rect(4, 5, 10, 8, "#c8392f");
      p.rect(5, 7, 5, 5, "#e8dcc4");
      p.rect(6, 8, 1, 3, C.ink);
      p.rect(8, 8, 1, 3, C.ink);
      p.rect(11, 6, 2, 2, on ? "#ffe28a" : "#6d2a26");
      p.rect(11, 10, 2, 1, C.white);
      for (let k = 0; k < 6; k++) p.px(13 + Math.floor(k / 2), 4 - k + 1, C.metalLight);
    },
  ),
  // The stump the gnome stands on when he is at home.
  "lille-by.gnome": still(
    16,
    8,
    (p) => {
      p.rect(1, 1, 14, 6, C.ink);
      p.rect(2, 1, 12, 3, C.woodLight);
      p.rect(5, 2, 6, 1, C.wood);
      p.rect(2, 4, 12, 2, C.trunk);
    },
    { sort: -4 },
  ),
  "lille-by.trampoline": still(
    38,
    32,
    (p) => {
      const ring = (rx: number, ry: number, color: string) => {
        for (let j = -ry; j <= ry; j++) {
          const half = Math.round(rx * Math.sqrt(1 - (j / (ry + 0.4)) ** 2));
          p.rect(19 - half, 16 + j, half * 2, 1, color);
        }
      };
      ring(18, 15, C.ink);
      ring(17, 14, "#2f7ac8");
      ring(16, 12, "#5a9ce0");
      ring(14, 11, C.ink);
      ring(13, 10, "#2f2b38");
      for (const [x, y] of [
        [4, 12],
        [4, 19],
        [33, 12],
        [33, 19],
        [13, 3],
        [24, 3],
        [13, 28],
        [24, 28],
      ] as const)
        p.rect(x, y, 2, 1, C.white);
      p.rect(12, 11, 9, 1, "#454052");
    },
    { lies: true },
  ),
  "lille-by.glasshouse": still(38, 48, (p, glass) => {
    cast(p, 3, 45, 32);
    // Tomatoes, behind glass.
    for (const x of [7, 15, 23, 30]) {
      p.rect(x, 24, 3, 18, C.leafDark);
      for (let y = 25; y < 41; y += 4) {
        p.rect(x - 1 + ((y >> 2) % 2) * 3, y, 2, 2, C.leaf);
        if ((x + y) % 3 === 0) p.rect(x + 1, y + 2, 2, 2, "#d8392f");
      }
    }
    p.rect(3, 42, 32, 4, C.ink);
    p.rect(4, 43, 30, 2, "#a29e9a");
    p.rect(3, 18, 32, 25, "rgba(205, 233, 243, 0.55)");
    for (let y = 3; y < 19; y++)
      p.rect(1, y, 36, 1, y % 2 ? "rgba(214, 238, 246, 0.72)" : "rgba(190, 222, 234, 0.72)");
    for (let x = 1; x < 38; x += 7) {
      p.rect(x, 3, 1, 16, C.white);
      if (x > 2 && x < 36) p.rect(x, 19, 1, 23, C.white);
    }
    p.rect(3, 19, 1, 23, C.white);
    p.rect(34, 19, 1, 23, C.white);
    p.rect(1, 2, 36, 2, C.white);
    p.rect(1, 18, 36, 2, C.white);
    p.rect(3, 31, 32, 1, C.white);
    p.rect(1, 1, 36, 1, C.ink);
    p.rect(0, 2, 1, 18, C.ink);
    p.rect(37, 2, 1, 18, C.ink);
    p.rect(2, 20, 1, 23, C.ink);
    p.rect(35, 20, 1, 23, C.ink);
    glass.push({ x: 4, y: 20, w: 30, h: 22 });
  }),
  "lille-by.beds": seasonal(
    66,
    50,
    (p, _glass, growing) => {
      const grows = growing !== "winter";
      p.rect(1, 18, 64, 31, C.ink);
      p.rect(2, 19, 62, 29, "#5e4433");
      for (let y = 21; y < 48; y += 7) p.rect(2, y + 5, 62, 1, "#46321f");
      for (let x = 4; grows && x < 62; x += 4) {
        p.rect(x, 21, 3, 3, C.leaf);
        p.px(x + 1, 20, ["#8a78b8", C.white, "#e46a9c", "#e8c14a"][(x >> 2) % 4]!);
        p.rect(x, 28, 3, 3, x % 8 ? C.leaf : C.leafDark);
        if (x > 32) p.rect(x + 1, 41, 1, 5, C.leafLight);
      }
      // In winter only the kale stands, and the canes.
      for (const x of [5, 13, 21, 29]) {
        p.rect(x, 35, 6, 5, C.leafInk);
        p.rect(x + 1, 35, 4, 4, C.leaf);
        p.rect(x + 2, 39, 1, 2, "#c8456a");
      }
      // Beans up their canes, and a scarecrow in a founder's hoodie.
      for (const x of [46, 52, 58]) {
        for (let k = 0; k < 14; k++) p.px(x + Math.floor(k / 5), 22 + k, C.wood);
        if (!grows) continue;
        p.rect(x, 24, 2, 9, C.leaf);
        p.px(x + 2, 27, "#d8392f");
      }
      p.rect(38, 8, 2, 28, C.woodDark);
      p.rect(30, 15, 18, 4, C.ink);
      p.rect(31, 16, 16, 2, "#7d828c");
      p.rect(34, 14, 10, 14, C.ink);
      p.rect(35, 15, 8, 12, "#7d828c");
      p.rect(37, 22, 4, 3, "#666b75");
      p.rect(35, 6, 8, 8, C.ink);
      p.rect(36, 7, 6, 6, "#e0c890");
      p.px(37, 9, C.ink);
      p.px(40, 9, C.ink);
      p.rect(33, 5, 12, 2, C.ink);
      p.rect(34, 5, 10, 1, "#d9b55c");
      p.rect(36, 1, 6, 5, C.ink);
      p.rect(37, 2, 4, 3, "#d9b55c");
    },
    { grows: true },
  ),
  "lille-by.fence-1": still(6, 26, (p) => stakit(p, 0, 0, 16, true)),
  "lille-by.fence-2": still(6, 40, (p) => stakit(p, 0, 0, 32, true)),
  // A little to the side of their tiles, clear of the strawberries and the ice-cream van.
  "lille-by.sign-west": townSign(-24),
  "lille-by.sign-south": townSign(-28),
};

/** The church's gable seen edge on: white, capped with tiles, down to the ground at `foot`. */
function whiteEdge(p: Pen, x: number, y: number, foot: number): void {
  p.rect(x, y, 8, foot - y, C.ink);
  plaster(LIMEWASH)(p, x + 1, y + 1, 6, foot - y - 1);
  p.rect(x + 5, y + 1, 2, foot - y - 1, "rgba(90, 80, 100, 0.16)");
  p.rect(x - 1, y - 1, 10, 4, C.ink);
  p.rect(x, y, 8, 2, TILES);
  p.rect(x, y, 8, 1, shade(TILES, 0.3));
}

/** One of the churchyard gate's white pillars. */
function pillar(p: Pen, x: number, up = 0): void {
  cast(p, x, 40 + up, 14);
  p.rect(x, 13 + up, 13, 28, C.ink);
  plaster(LIMEWASH)(p, x + 1, 14 + up, 11, 26);
  p.rect(x + 9, 14 + up, 3, 26, "rgba(90, 80, 100, 0.16)");
  footing(p, x + 1, 37 + up, 11, 3);
}
