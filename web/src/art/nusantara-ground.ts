import { NUSANTARA_MINI } from "@tokenmaxxing/core/districts/nusantara-mini.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { C } from "./palette.ts";
import { hash, type Pen } from "./pixels.ts";

/**
 * The ground of Nusantara Mini that is its own: the brick ways in, the patterned tiles of the hall, the lilies, and the
 * islands in the lake. The coasts are the 3D quarter's, in degrees, and lie where they do there.
 */

const [QX, QY] = NUSANTARA_MINI.box;

/** The ways in, by the gate, from the north and from the beach. */
const BRICK_WAYS = [
  [48, 20, 52, 21],
  [60, 8, 61, 13],
  [60, 30, 61, 33],
] as const;
export const isBrickWay = (x: number, y: number): boolean =>
  BRICK_WAYS.some(([x0, y0, x1, y1]) => x >= x0 && y >= y0 && x <= x1 && y <= y1);

/** Tegel kunci: cream tiles, each with a quarter of a ring in every corner, so four make a flower. */
export function hallFloor(p: Pen, ox: number, oy: number, x: number, y: number): void {
  p.rect(ox, oy, TILE, TILE, "#e9dcc0");
  for (const [i, j] of [
    [0, 0],
    [8, 0],
    [0, 8],
    [8, 8],
  ] as const) {
    const [a, b] = [ox + i, oy + j];
    p.rect(a, b + 7, 8, 1, "#cdbb98");
    p.rect(a + 7, b, 1, 8, "#cdbb98");
    const ring = (x * 2 + y * 2 + (i + j) / 8) % 2 ? "#b5614b" : "#5f8f7c";
    p.rect(a + 2, b + 1, 3, 1, ring);
    p.rect(a + 2, b + 5, 3, 1, ring);
    p.rect(a + 1, b + 2, 1, 3, ring);
    p.rect(a + 5, b + 2, 1, 3, ring);
    p.px(a + 3, b + 3, "#d9a642");
  }
}

/** The hall's plinth seen from the south, on the lake under it. */
export function hallSide(p: Pen, ox: number, oy: number): void {
  p.rect(ox, oy, TILE, 5, "#a39d92");
  p.rect(ox, oy, TILE, 1, "#c9c2b4");
  p.rect(ox + 7, oy + 1, 1, 4, "#837d73");
  p.rect(ox, oy + 5, TILE, 1, C.ink);
  p.rect(ox, oy + 6, TILE, 2, "rgba(16, 30, 52, 0.35)");
}

/** A lily pad here and there, and on some of them a flower. */
export function lilies(p: Pen, ox: number, oy: number, x: number, y: number): void {
  if (hash(x, y, 24) > 0.3) return;
  const [i, j] = [2 + Math.floor(hash(x, y, 25) * 7), 4 + Math.floor(hash(y, x, 25) * 7)];
  p.rect(ox + i, oy + j, 5, 3, "#4f8f45");
  p.rect(ox + i + 1, oy + j - 1, 3, 1, "#6aae55");
  p.rect(ox + i, oy + j, 4, 1, "#6aae55");
  p.px(ox + i + 4, oy + j + 1, C.waterDark);
  if (hash(x, y, 26) < 0.45) {
    p.rect(ox + i + 1, oy + j - 1, 2, 2, "#f2a9c4");
    p.px(ox + i + 1, oy + j - 1, C.white);
  }
}

type Point = readonly [number, number];
/** Coasts, roughly, in degrees east and north; and which map they are on, west or east of the bridge. */
const COASTS: readonly { east?: true; small?: true; coast: readonly Point[] }[] = [
  // Sumatra, Java, Bali, Kalimantan.
  // biome-ignore format: a coast is one line
  {
    coast: [
      [95.2, 5.6],
      [97.5, 5.3],
      [98.8, 3.8],
      [100.5, 2.5],
      [102, 1.6],
      [103.4, 0.4],
      [103.8, -1],
      [105.4, -2.2],
      [106.1, -3.4],
      [105.9, -5.8],
      [104.5, -5.9],
      [102.6, -4.2],
      [101, -2.6],
      [100.2, -0.8],
      [98.8, 0.6],
      [98.4, 1.9],
      [96.8, 3.4],
      [95.2, 4.9],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    coast: [
      [105.1, -6.9],
      [106.2, -5.8],
      [108.4, -6.4],
      [110.4, -6.8],
      [111, -6.2],
      [112.7, -6.7],
      [114.5, -7.6],
      [114.6, -8.8],
      [112.4, -8.5],
      [110, -8.1],
      [107.5, -7.7],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    coast: [
      [114.75, -8],
      [115.6, -8],
      [116, -8.5],
      [115.3, -9],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    coast: [
      [109, 1.7],
      [109.1, 0],
      [110, -1.6],
      [110.2, -3],
      [111.8, -3.5],
      [113, -3.3],
      [114.6, -4.3],
      [116.1, -3.6],
      [116.5, -1.6],
      [117.6, 0.2],
      [118.9, 0.9],
      [117.9, 2.4],
      [117.7, 3.6],
      [119, 4.9],
      [117.4, 6.4],
      [116.6, 6.6],
      [115.3, 5.2],
      [113.4, 3.6],
      [111.4, 2.5],
      [110, 1.9],
    ],
  },
  // Sulawesi, Halmahera, Seram, Papua.
  // biome-ignore format: a coast is one line
  {
    east: true,
    coast: [
      [119.4, -5.7],
      [120.5, -5.6],
      [120.5, -3.2],
      [121.3, -3],
      [121.7, -4.5],
      [122.9, -4.8],
      [122.7, -3.4],
      [121.9, -2.2],
      [122.6, -1.5],
      [123.5, -0.9],
      [121.7, -0.7],
      [120.9, -1.1],
      [120.5, 0.2],
      [122, 0.3],
      [124.4, 0.2],
      [125.3, 1.6],
      [124.2, 1.4],
      [121, 1.4],
      [119.9, 0.9],
      [119.5, -1],
      [118.8, -2.9],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    east: true,
    coast: [
      [127.4, -0.3],
      [127.5, 1.9],
      [128.2, 2.2],
      [128.1, 1.1],
      [129, 1.4],
      [128.4, 0.4],
      [128.6, -0.8],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    east: true,
    coast: [
      [127.9, -3.2],
      [129.4, -2.6],
      [131, -3.3],
      [130.6, -3.8],
      [128, -3.6],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    east: true,
    coast: [
      [130.9, -0.8],
      [132.6, -0.2],
      [134.2, -0.8],
      [134.3, -2.6],
      [135.1, -3.3],
      [136.6, -2.1],
      [137.9, -1.3],
      [139.7, -2.2],
      [142.8, -2.8],
      [142.8, -9.2],
      [141, -9.2],
      [138.9, -8.3],
      [138.2, -7],
      [138, -5.7],
      [135.4, -4.5],
      [132.8, -4.1],
      [132.8, -2.9],
      [133.8, -2.6],
      [132, -2.3],
      [130.9, -1.4],
    ],
  },
  // Nusa Tenggara: Lombok, Sumbawa, Sumba, Flores, Timor.
  // biome-ignore format: a coast is one line
  {
    small: true,
    coast: [
      [116.2, -8.3],
      [117, -8.2],
      [117.1, -9],
      [116.2, -8.9],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    small: true,
    coast: [
      [117.6, -8.4],
      [119.6, -8.1],
      [120.2, -8.7],
      [118, -9.1],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    small: true,
    coast: [
      [120.4, -9.9],
      [121.4, -9.6],
      [122.2, -10.3],
      [121.4, -10.5],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    small: true,
    coast: [
      [121, -8.4],
      [124.4, -8.1],
      [124.6, -8.6],
      [121.6, -9],
    ],
  },
  // biome-ignore format: a coast is one line
  {
    small: true,
    coast: [
      [124.8, -10.4],
      [127.8, -8.6],
      [128.6, -8.7],
      [126, -10.6],
    ],
  },
];
/** Degrees to town tiles: two sheets of one map, with the Wallace Line under the bridge between them. */
const toTile = ([lon, lat]: Point, { east, small }: (typeof COASTS)[number]): [number, number] => {
  let x = 5.45 + (lon - 95) * 0.262;
  if (east) x = 14.22 + (lon - 118.8) * 0.252;
  else if (small) x = 14.24 + (lon - 116.2) * 0.225;
  return [QX + x, QY + 16.32 + (6 - lat) * 0.262];
};

/** A light in some of their cities, west to east, in town tiles: they come on one by one when the map is used. */
export const CITIES: readonly (readonly [number, number])[] = (
  [
    [95.4, 5.4, 0],
    [98.8, 3.2, 0],
    [100.5, -0.9, 0],
    [104.7, -3, 0],
    [106.8, -6.5, 0],
    [110.4, -7.3, 0],
    [112.7, -7.4, 0],
    [109.6, -0.1, 0],
    [114.7, -3.6, 0],
    [116.9, 0.6, 0],
    [115.3, -8.5, 0],
    [116.6, -8.6, 2],
    [119.7, -5.2, 1],
    [124.6, 0.8, 1],
    [123.8, -8.4, 2],
    [128.3, -3.4, 1],
    [132, -1, 1],
    [140.4, -3, 1],
    [140.6, -8.6, 1],
  ] as const
).map(([lon, lat, sheet]) => {
  const on = sheet === 1 ? ({ east: true, coast: [] } as const) : { coast: [] };
  return toTile([lon, lat], sheet === 2 ? { small: true, coast: [] } : on);
});

const isIn = (ring: readonly Point[], x: number, y: number): boolean => {
  let odd = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i]!, ring[j]!];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
};

/** The islands on the baked lake: a sandbank, a lawn, and hills where there is room for one. */
export function paintIslands(p: Pen, map: GameMap): void {
  for (const island of COASTS) {
    const ring = island.coast.map((c) => {
      const [x, y] = toTile(c, island);
      return [(x - map.x0) * TILE, (y - map.y0) * TILE] as const;
    });
    const [xs, ys] = [ring.map(([x]) => x), ring.map(([, y]) => y)];
    const [x0, x1] = [Math.floor(Math.min(...xs)) - 2, Math.ceil(Math.max(...xs)) + 2];
    const [y0, y1] = [Math.floor(Math.min(...ys)) - 2, Math.ceil(Math.max(...ys)) + 3];
    const land = (x: number, y: number) => isIn(ring, x + 0.5, y + 0.5);
    for (let y = y0; y < y1; y++)
      for (let x = x0; x < x1; x++) {
        if (land(x, y)) {
          const rim = !land(x, y + 1) || !land(x + 1, y) || !land(x - 1, y);
          const k = hash(x, y, 27);
          p.px(x, y, rim ? "#5f9b46" : k < 0.14 ? "#4a8a3c" : k < 0.24 ? "#8cc565" : "#6fb04f");
        } else if (land(x, y - 1)) p.px(x, y, "#c9ac72");
        else if (land(x + 1, y) || land(x - 1, y) || land(x, y + 1)) p.px(x, y, "#ead49a");
        else if (land(x, y - 2)) p.px(x, y, C.waterDark);
      }
  }
  // Volcanoes, small ones, and a lake where Toba is.
  for (const [lon, lat, sheet] of [
    [101.5, -1.8, 0],
    [108, -7.2, 0],
    [112.9, -7.9, 0],
    [115.4, -8.4, 0],
    [114, 1.6, 0],
    [121.2, -2, 1],
    [137.6, -4, 1],
    [140, -5.2, 1],
  ] as const) {
    const [tx, ty] = toTile([lon, lat], sheet ? { east: true, coast: [] } : { coast: [] });
    const [x, y] = [Math.round((tx - map.x0) * TILE), Math.round((ty - map.y0) * TILE)];
    p.rect(x - 2, y, 5, 1, "#5e4a3a");
    p.rect(x - 1, y - 1, 3, 1, "#7a6350");
    p.px(x, y - 2, "#8f7763");
    p.px(x + 1, y - 1, "#5e4a3a");
  }
  const [tx, ty] = toTile([98.8, 2.6], { coast: [] });
  p.rect(Math.round((tx - map.x0) * TILE), Math.round((ty - map.y0) * TILE), 2, 1, C.water);
}
