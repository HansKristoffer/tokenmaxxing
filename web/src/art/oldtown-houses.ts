import type { Townhouse } from "@tokenmaxxing/core/old-town.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { C, shade } from "./palette.ts";
import type { Pen } from "./pixels.ts";
import {
  awning,
  type Baked,
  boards,
  brick,
  build,
  cask,
  cast,
  chimney,
  cut,
  doorAt,
  type Fill,
  flowerBox,
  type Glass,
  hangingSign,
  hipped,
  hollyhock,
  ofARoof,
  pane,
  plaster,
  plate,
  type Span,
  stepped,
  thatch,
  tiled,
} from "./town-kit.ts";

/**
 * The old terraces in 2D: twenty-two houses on three tiles by three, in the three styles of `old-town.ts` and its
 * colours. What each is, is told by its sign's picture and by what stands outside it, as in 3D. Those that look south
 * show their front; those that look east are seen from their gable's end or their side, with the front round the
 * corner on the right, as a company's house is (`sideHouse`).
 */

const W = 3 * TILE;
/** Room on the right of a house that looks east, for its sign, its step and what stands on the street. */
const STREET = 14;

const RED = "#c1573f";
const ORANGE = "#cf6f3e";
const DEEP = "#a5463b";
const BROWN = "#7d5b48";
const SLATE = "#63697a";
const STRAW = "#b79a5e";

type Top = "steps" | "small steps" | "neck" | "spout" | "round";
interface Trade {
  /** The picture on its sign, seven by seven. */
  sign: readonly string[];
  roof: string;
  door: string;
  wall?: (paint: string) => Fill;
  top?: Top;
  /** What stands or hangs outside it, over the finished house. */
  extra?: (p: Pen, at: Spot, glass: Glass[]) => void;
}
/** Where things are on the picture: the foot of the wall, the left and right of the front, and the row of the eave. */
interface Spot {
  foot: number;
  left: number;
  right: number;
  eave: number;
  /** The front is round the corner: its things stand from `right` on. */
  side: boolean;
}

/** Each house by its name in the plan, and what it is known by. */
export const TRADES: Readonly<Record<string, Trade>> = {
  "The Printer's": {
    sign: ["#######", "...#...", ".#####.", ".......", "#######", "#.....#", "#######"],
    roof: ORANGE,
    door: "#3f5b4c",
    // Proofs drying on a line.
    extra: (p, { foot }) => {
      p.rect(2, foot - 18, 21, 1, C.ink);
      for (const x of [3, 10, 17]) {
        p.rect(x, foot - 17, 5, 6, C.white);
        p.rect(x + 1, foot - 15, 3, 1, C.stoneDark);
        p.rect(x + 1, foot - 13, 2, 1, C.stoneDark);
      }
    },
  },
  "Weaver's Cottage": {
    sign: ["#######", "#.#.#.#", "#.#.#.#", "#######", "#.#.#.#", "#.#.#.#", "#######"],
    roof: BROWN,
    door: "#3d5878",
    // Dyed skeins on a rail.
    extra: (p, { foot }) => {
      p.rect(3, foot - 6, 22, 1, C.woodDark);
      for (const x of [3, 24]) p.rect(x, foot - 6, 1, 6, C.woodDark);
      ["#c8483f", "#3f78ad", "#d9a642", "#7a4f8f", "#4f8f5a"].forEach((c, i) => {
        p.rect(5 + i * 4, foot - 6, 3, 4, c);
        p.px(5 + i * 4, foot - 2, shade(c, -0.2));
      });
    },
  },
  "The Clockmaker's": {
    sign: [".#####.", "#..#..#", "#..#..#", "#..##.#", "#.....#", "#.....#", ".#####."],
    roof: RED,
    door: "#33475a",
    // A gable just for the big clock.
    extra: (p, { eave }) => {
      cut(p, [14, eave - 21, 20, 18], (j) => [10 - j * 0.9, 10 + j * 0.9], plaster("#a7c4d1"));
      p.disc(24, eave - 9, 5, C.ink);
      p.disc(24, eave - 9, 4, C.white);
      p.rect(24, eave - 12, 1, 4, C.ink);
      p.rect(24, eave - 9, 3, 1, C.ink);
    },
  },
  "The Apothecary": {
    sign: [".....#.", "....#..", "...#...", "#######", ".#####.", ".#####.", "..###.."],
    roof: BROWN,
    door: "#7a2f26",
    // Coloured jars that glow in the windows, and its word over them.
    extra: (p, { foot }, glass) => {
      for (const x of [4, 32]) {
        p.rect(x, foot - 14, 13, 12, C.ink);
        p.rect(x + 1, foot - 13, 11, 10, "#f3dfae");
        p.rect(x + 1, foot - 8, 11, 1, C.woodDark);
        ["#c8483f", "#4f8f5a", "#3f78ad", "#d9a642"].forEach((c, i) => {
          p.rect(x + 2 + (i % 4) * 3 - (i > 2 ? 0 : 0), foot - 11, 2, 3, c);
          p.rect(x + 2 + ((i + 2) % 4) * 3, foot - 6, 2, 3, c);
        });
        glass.push({ x: x + 1, y: foot - 13, w: 11, h: 10 });
      }
      plate(p, "APOTEK", 24, foot - 25, "#7a2f26", "#f3dfae");
    },
  },
  "The Bell Founder's": {
    sign: ["...#...", "..###..", "..###..", ".#####.", ".#####.", "#######", "...#..."],
    roof: RED,
    door: "#4a4733",
    // The bell in the gable, and rejects on a bench.
    extra: (p, { eave, foot }) => {
      cut(p, [15, eave - 20, 18, 17], (j) => [9 - j * 0.9, 9 + j * 0.9], boards("#8a6a48"));
      p.rect(21, eave - 12, 6, 6, C.ink);
      p.rect(20, eave - 8, 8, 3, C.ink);
      p.rect(22, eave - 11, 4, 5, "#e0ab3f");
      p.rect(21, eave - 7, 6, 1, "#c98e2a");
      p.rect(4, foot - 5, 14, 2, C.woodDark);
      for (const x of [5, 16]) p.rect(x, foot - 3, 1, 3, C.woodDark);
      for (const x of [6, 12]) {
        p.rect(x, foot - 8, 3, 3, "#c98e2a");
        p.rect(x - 1, foot - 6, 5, 1, "#e0ab3f");
      }
    },
  },
  "The Toll House": {
    sign: ["......#", "....##.", "#.##...", "##.....", "#...##.", "#...##.", "#......"],
    roof: DEEP,
    door: "#2f2a2a",
    wall: brick,
    top: "steps",
    extra: (p, { left, eave }) => void plate(p, "TOLD", left + 21, eave - 2, "#e3d3ae", C.ink),
  },
  "The Cooper's": {
    sign: [".#####.", "#######", "+++++++", "#######", "+++++++", "#######", ".#####."],
    roof: BROWN,
    door: "#5a3d2b",
    // Casks, stacked like containers.
    extra: (p, { right, foot }) => {
      cask(p, right + 2, foot - 2, C.wood);
      cask(p, right + 7, foot, "#a26a3e");
    },
  },
  "The Bookbinder's": {
    sign: ["##...##", "###.###", "#######", "###.###", "###.###", "###.###", ".#####."],
    roof: ORANGE,
    door: "#2f4438",
    // A bargain table of spines.
    extra: (p, { right, foot }) => {
      p.rect(right, foot - 6, 12, 2, C.woodDark);
      for (const x of [right + 1, right + 10]) p.rect(x, foot - 4, 1, 4, C.woodDark);
      ["#c8483f", "#3f78ad", "#d9a642", "#f1e6d2", "#4f8f5a"].forEach((c, i) => {
        p.rect(right + 1 + i * 2, foot - 10 + (i % 2), 2, 4 - (i % 2), c);
      });
    },
  },
  "The Friary": {
    sign: [".#####.", "#######", "#.#.#.#", "#######", ".#####.", "..##...", ".#....."],
    roof: RED,
    door: "#6b4a35",
    // A copper turret with a small bell.
    extra: (p, { eave }) => {
      const y = eave - 34;
      p.rect(20, y + 6, 9, 9, C.ink);
      p.rect(21, y + 7, 7, 7, C.white);
      p.rect(23, y + 8, 3, 5, C.ink);
      p.rect(23, y + 9, 3, 2, "#e0ab3f");
      for (let j = 0; j < 7; j++)
        p.rect(24 - Math.floor(j * 0.8), y + j, 1 + Math.floor(j * 0.8) * 2, 1, "#5fae95");
      p.rect(18, y + 6, 13, 1, C.ink);
    },
  },
  "The Brewhouse": {
    sign: [".#.#...", "#####..", "#####.#", "#####.#", "#######", "#####..", "#####.."],
    roof: "#6d5148",
    door: "#4d3527",
    // Hops over the door, casks beside it, and a hatch that serves.
    extra: (p, { foot }) => {
      for (let x = 2; x < 46; x += 3) {
        p.rect(x, foot - 18 + ((x * 5) % 3), 2, 3, C.leaf);
        if (x % 2) p.px(x, foot - 16, "#b7cf6a");
      }
      cask(p, 2, foot, C.wood);
      cask(p, 9, foot, "#a26a3e");
    },
  },
  "The Scriptorium": {
    sign: ["....###", "...####", "..####.", ".####..", ".###...", ".#.....", "#......"],
    roof: ORANGE,
    door: "#7a3e2b",
    // A desk outside with a page on it.
    extra: (p, { foot }) => {
      p.rect(5, foot - 7, 1, 7, C.woodDark);
      p.rect(13, foot - 7, 1, 7, C.woodDark);
      p.rect(3, foot - 9, 13, 3, C.ink);
      p.rect(4, foot - 10, 11, 3, C.wood);
      p.rect(6, foot - 11, 7, 3, C.white);
      p.rect(7, foot - 10, 5, 1, "#c8483f");
    },
  },
  "The Herb House": {
    sign: ["....###", "..#####", ".#####.", ".#####.", "#####..", "####...", "#......"],
    roof: RED,
    door: "#5f8a5c",
    // Herbs in bundles, and two beehives.
    extra: (p, { foot }) => {
      p.rect(2, foot - 18, 15, 1, C.ink);
      ["#8a78b8", "#6aae55", "#d9a642", "#6aae55"].forEach((c, i) => {
        p.rect(3 + i * 4, foot - 17, 1, 1, C.woodDark);
        p.rect(2 + i * 4, foot - 16, 3, 3, c);
      });
      for (const x of [34, 41]) {
        p.rect(x, foot - 5, 6, 5, C.ink);
        p.rect(x + 1, foot - 6, 4, 6, "#d9b55c");
        p.rect(x + 1, foot - 4, 4, 1, "#b3903f");
        p.px(x + 2, foot - 2, C.ink);
      }
    },
  },
  "The Gatekeeper's": {
    sign: [".......", ".##....", "#..####", "#..####", "#..#.#.", ".##..#.", "......."],
    roof: STRAW,
    door: "#3a2f2b",
    // The lectern with his log.
    extra: (p, { right, foot }) => {
      p.rect(right + 5, foot - 7, 1, 7, C.woodDark);
      p.rect(right + 2, foot - 10, 8, 4, C.ink);
      p.rect(right + 3, foot - 10, 6, 3, C.white);
      p.rect(right + 4, foot - 9, 4, 1, C.stoneDark);
    },
  },
  "The Pilot's": {
    sign: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
    roof: DEEP,
    door: "#23364a",
    top: "small steps",
    // Signal flags down the wall, and a lifebuoy.
    extra: (p, { eave, foot, left }) => {
      p.rect(left + 3, eave - 1, 36, 1, C.ink);
      ["#d8392f", "#f2d34a", "#2f63c4", C.white, "#d8392f", "#f2d34a", "#2f63c4"].forEach((c, i) => {
        p.rect(left + 4 + i * 5, eave, 4, 3, c);
      });
      p.disc(left + 7, foot - 7, 3, C.ink);
      p.disc(left + 7, foot - 7, 2, "#e2743a");
      p.px(left + 7, foot - 7, "#4c6b86");
      p.px(left + 5, foot - 7, C.white);
      p.px(left + 9, foot - 7, C.white);
    },
  },
  "The Net Maker's": {
    sign: [".......", ".###..#", "#####.#", "#.#####", "#####.#", ".###..#", "......."],
    roof: BROWN,
    door: "#3f6fa0",
    wall: (paint) => boards(paint, true, 4),
    // A net over a rail.
    extra: (p, { right, foot }) => {
      p.rect(right, foot - 11, 12, 1, C.woodDark);
      for (const x of [right, right + 11]) p.rect(x, foot - 11, 1, 11, C.woodDark);
      for (let j = 0; j < 8; j++)
        for (let i = 1; i < 11; i++)
          if ((i + j) % 3 === 0 || (i - j + 30) % 3 === 0) p.px(right + i, foot - 10 + j, "#4f8f80");
    },
  },
  "The Customs House": {
    sign: ["...#...", "#######", "#..#..#", "#..#..#", "##.#.##", "...#...", ".#####."],
    roof: SLATE,
    door: "#33292a",
    wall: brick,
    top: "steps",
    extra: (p, { left, eave }) => void plate(p, "TOLDBOD", left + 21, eave - 2, "#e3d3ae", C.ink),
  },
  "The Yellow Merchant": {
    sign: ["..###..", ".#####.", "##...##", "###.###", "###.###", ".#####.", "..###.."],
    roof: BROWN,
    door: "#8a3a2c",
    top: "neck",
    // White pilasters and gilt balls.
    extra: (p, { foot, eave }) => {
      for (const x of [3, 42]) p.rect(x, eave, 3, foot - eave, "#f4e6c4");
      for (const [x, y] of [
        [5, eave - 3],
        [42, eave - 3],
        [23, eave - 24],
      ] as const)
        p.rect(x, y, 2, 2, "#e8b84a");
    },
  },
  "The Red Warehouse": {
    sign: ["#######", "##...##", "#.#.#.#", "#..#..#", "#.#.#.#", "##...##", "#######"],
    roof: DEEP,
    door: "#4a5a3c",
    wall: brick,
    top: "spout",
    // A loading door on each floor, the hoist, and a crate halfway up.
    extra: (p, { foot, eave }) => {
      for (const y of [eave - 8, eave + 4]) {
        p.rect(19, y, 10, 11, C.ink);
        p.rect(20, y + 1, 8, 9, "#3f5b45");
        p.rect(24, y + 1, 1, 9, "#2d4433");
      }
      p.rect(23, eave - 17, 3, 3, C.ink);
      p.rect(33, eave - 14, 1, foot - eave - 6, C.ink);
      p.rect(25, eave - 15, 9, 1, C.ink);
      p.rect(29, foot - 23, 9, 8, C.ink);
      boards(C.woodLight, true, 3)(p, 30, foot - 22, 7, 6);
    },
  },
  "The Captain's": {
    sign: ["..###..", "..#.#..", "...#...", ".#####.", "#..#..#", "##.#.##", "..###.."],
    roof: SLATE,
    door: "#e0a93a",
    top: "small steps",
    // His anchor by the wall, and a telescope in the attic.
    extra: (p, { foot, eave }) => {
      p.rect(23, eave - 14, 9, 2, C.ink);
      p.rect(24, eave - 14, 7, 1, "#e8b84a");
      p.rect(16, foot - 11, 2, 10, C.ink);
      p.rect(13, foot - 9, 8, 1, C.ink);
      p.rect(12, foot - 4, 2, 2, C.ink);
      p.rect(20, foot - 4, 2, 2, C.ink);
      p.rect(13, foot - 2, 8, 2, C.ink);
    },
  },
  "The Chandler's": {
    sign: ["..###..", ".#...#.", "#######", ".#.#.#.", ".#.#.#.", ".#...#.", "#######"],
    roof: RED,
    door: "#3e5a50",
    top: "round",
    // Coloured lanterns on a rail.
    extra: (p, { foot }, glass) => {
      p.rect(3, foot - 18, 42, 1, C.ink);
      ["#d8392f", "#e8b84a", "#4f8f5a", "#3f78ad"].forEach((c, i) => {
        const x = 5 + i * 11;
        p.rect(x, foot - 17, 5, 6, C.ink);
        p.rect(x + 1, foot - 16, 3, 4, c);
        p.px(x + 1, foot - 16, shade(c, 0.5));
        glass.push({ x: x + 1, y: foot - 16, w: 3, h: 4 });
      });
    },
  },
  "The Spice Trader": {
    sign: [".....##", "....#..", "..###..", ".####..", "####...", "###....", "#......"],
    roof: ORANGE,
    door: "#7a3e2b",
    top: "neck",
    // A striped awning over sacks of colour.
    extra: (p, { foot }) => {
      awning(p, 3, foot - 19, 28, ["#e2913a", C.white], 5);
      ["#d8572f", "#e8c14a", "#8a3a2c", "#7f9f3e"].forEach((c, i) => {
        p.rect(3 + i * 7, foot - 5, 6, 5, C.ink);
        p.rect(4 + i * 7, foot - 5, 4, 4, "#c9ab7a");
        p.rect(4 + i * 7, foot - 6, 4, 2, c);
      });
    },
  },
  "The Widow's House": {
    sign: [".......", "..###..", ".......", "####.##", "######.", "####.#.", ".###..."],
    roof: RED,
    door: "#4f8f80",
    top: "round",
    extra: (p, { foot }) => {
      for (const y of [foot - 21, foot - 5]) flowerBox(p, 32, y, 11, ["#e46a9c", C.white, "#d8392f"]);
      flowerBox(p, 4, foot - 21, 11, ["#d8392f", C.white, "#e46a9c"]);
    },
  },
};
const ANY: Trade = {
  sign: ["#######", "#.....#", "#.....#", "#.....#", "#.....#", "#.....#", "#######"],
  roof: RED,
  door: C.woodDark,
};

/** Limewash over the plan's paint, so nothing shouts. */
const lime = (paint: string): string => shade(paint, 0.12);

/** Timbers over a floor of a half-timbered wall: posts, rails, and a brace in the outer bays. */
function timbers(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  bays: number,
  braced = true,
): void {
  p.rect(x, y, w, 2, color);
  p.rect(x, y + h - 2, w, 2, color);
  const bay = (w - 2) / bays;
  for (let i = 0; i <= bays; i++) p.rect(Math.round(x + i * bay), y, 2, h, color);
  if (!braced) return;
  for (const i of [0, bays - 1])
    for (let k = 0; k < h - 3; k++) {
      const at = Math.round((k / (h - 3)) * (bay - 2));
      p.px(Math.round(x + i * bay) + 1 + (i ? bay - 1 - at : at), y + 1 + k, color);
    }
}

/** A roof laid back over the ground behind the wall, its ridge pale and a chimney on it. */
function roofOver(
  p: Pen,
  y: number,
  h: number,
  color: string,
  isStraw: boolean,
  chimneyAt: number,
  sag = 0,
): void {
  chimney(p, chimneyAt, y + 7, 11);
  const span: Span = (j) => (j < sag ? [0, W * (0.26 - j * 0.03)] : [0, W]);
  cut(p, [0, y, W, h], span, isStraw ? thatch(color) : tiled(color), true);
  if (sag) {
    // The other end of a ridge that has sunk in the middle.
    p.rect(W - 13, y, 13, 1, C.ink);
    for (let j = 1; j < sag; j++) {
      p.rect(W - 13 + j, y + j, 13 - j, 1, shade(color, 0.12));
      p.px(W - 1, y + j, C.ink);
    }
  }
  p.rect(1, y + sag + 1, W - 2, 1, shade(color, 0.26));
  p.rect(0, y + h, W, 2, C.shadow);
}

/** Low and crooked: one floor under a big roof, its foot tarred, hollyhocks by the door. */
function cottage(h: Townhouse, t: Trade, isWinter: boolean): Baked {
  const H = 60;
  const foot = H - 1;
  const eave = foot - 21;
  const wall = lime(h.paint[0]);
  return build(W, H, (p, glass) => {
    p.rect(1, eave, W - 2, foot - eave, C.ink);
    (t.wall ?? plaster)(wall)(p, 2, eave, W - 4, foot - eave);
    p.rect(2, foot - 3, W - 4, 3, "#33292d");
    const isWeaver = h.name.startsWith("Weaver");
    if (isWeaver) for (const x of [5, 12, 19]) pane(p, glass, x, foot - 15, 6, 7);
    else for (const x of [5, 15]) pane(p, glass, x, foot - 14, 7, 7);
    doorAt(p, 30, foot, t.door, { w: 8, h: 14 });
    if (!isWinter) {
      hollyhock(p, 27, foot, 12);
      hollyhock(p, 41, foot, 14, "#e88fb0");
      hollyhock(p, 44, foot, 9, "#8a5aa8");
    }
    roofOver(p, 11, eave - 9, t.roof, false, isWeaver ? 34 : 5, 2);
    if (isWeaver)
      for (const x of [10, 25]) {
        cut(p, [x, 20, 12, 11], (j) => (j < 4 ? [4.5 - j * 1.4, 7.5 + j * 1.4] : [1, 11]), plaster(wall));
        pane(p, glass, x + 4, 25, 4, 4, { bars: false });
      }
    t.extra?.(p, { foot, left: 2, right: W - 2, eave, side: false }, glass);
    hangingSign(p, 36, eave - 1, t.sign, 0);
  });
}

/** Half-timbered: the upper floor hangs out over the street on its beam ends. */
function timber(h: Townhouse, t: Trade): Baked {
  const H = 70;
  const foot = H - 1;
  const [sill, eave] = [foot - 18, foot - 33];
  const [wall, frame] = [lime(h.paint[0]), h.paint[1]];
  const isBrick = h.name === "The Brewhouse";
  return build(W, H, (p, glass) => {
    // The ground floor, a little back.
    p.rect(1, sill, W - 2, foot - sill, C.ink);
    (isBrick ? brick("#a5503f") : (t.wall ?? plaster)(wall))(p, 2, sill, W - 4, foot - sill);
    p.rect(2, sill, W - 4, 2, "rgba(20, 16, 28, 0.35)");
    p.rect(2, foot - 3, W - 4, 3, "#8f8a84");
    if (!isBrick) for (const x of [2, 16, 30, 44]) p.rect(x, sill, 2, foot - sill - 3, frame);
    const isShop = h.name === "The Apothecary";
    if (h.name === "The Scriptorium") {
      p.rect(3, sill + 3, 26, 9, C.white);
      p.rect(4, sill + 4, 24, 7, "#8dc3e2");
      for (let x = 9; x < 28; x += 5) p.rect(x, sill + 4, 1, 7, C.white);
      glass.push({ x: 4, y: sill + 4, w: 24, h: 7 });
    } else if (!isShop) {
      pane(p, glass, 7, sill + 4, 7, 7, { round: h.name === "The Friary" });
      pane(p, glass, 20, sill + 4, 7, 7, { round: h.name === "The Friary" });
    }
    if (isShop) doorAt(p, 20, foot, t.door, { w: 8, h: 14 });
    else doorAt(p, 34, foot, t.door, { w: 8, h: 14, half: h.name === "The Herb House", round: isBrick });
    // The upper floor.
    p.rect(0, eave, W, sill - eave + 1, C.ink);
    plaster(wall)(p, 1, eave, W - 2, sill - eave);
    timbers(p, 1, eave, W - 2, sill - eave, frame, 4);
    for (const x of [14, 26]) pane(p, glass, x, eave + 4, 7, 7);
    p.rect(0, sill, W, 1, C.ink);
    for (let x = 3; x < W - 2; x += 6) p.rect(x, sill + 1, 2, 1, frame);
    roofOver(p, 9, eave - 8, t.roof, false, h.name === "The Brewhouse" ? 30 : h.x % 2 ? 6 : 36);
    t.extra?.(p, { foot, left: 2, right: W - 2, eave, side: false }, glass);
    hangingSign(p, isShop ? 37 : 1, sill + (isShop ? -13 : -3), t.sign, 0);
  });
}

/** The outline of a merchant's gable, `w` wide and `h` tall, down to where its walls go straight. */
function gableTop(top: Top, w: number, h: number): Span {
  const c = w / 2;
  if (top === "steps") return stepped(w, h, 4, 10);
  if (top === "small steps") return stepped(w, h, 7, 8);
  return (j) => {
    const t = j / h;
    let half = c;
    if (top === "spout") half = t < 0.22 ? 5 : 5 + (c - 5) * Math.min(1, (t - 0.22) / 0.74);
    else if (top === "round")
      half = t < 0.62 ? 5 + Math.sqrt(1 - (1 - t / 0.62) ** 2) * (c * 0.62 - 5 + 4) : c - 2;
    else if (t < 0.18) half = 4 + t * 26;
    else if (t < 0.62) half = 9;
    else half = 9 + (c - 9) * ((t - 0.62) / 0.38) ** 1.6;
    return [c - half, c + half];
  };
}

/** A merchant's gable: three floors of windows and a gable to the street, its roof running back behind. */
function gable(h: Townhouse, t: Trade): Baked {
  const H = 82;
  const foot = H - 1;
  const eave = foot - 44;
  const rise = 26;
  const wall = lime(h.paint[0]);
  const fill = (t.wall ?? plaster)(t.wall ? h.paint[0] : wall);
  return build(W, H, (p, glass) => {
    // The roof behind, either side of the gable.
    cut(p, [1, eave - 17, W - 2, 22], hipped(W - 2, 22, 5), tiled(t.roof));
    chimney(p, h.x % 2 ? 4 : 37, eave - 10, 9);
    const [w, tall] = [W - 2, rise + foot - eave];
    const outline = gableTop(t.top ?? "steps", w, rise);
    cut(p, [1, eave - rise, w, tall], (j) => (j < rise ? outline(j) : [0, w]), fill, true);
    // A pale coping along the gable's edge.
    const coping = t.wall ? "#e3d3ae" : C.white;
    copingOn(p, 1, eave - rise, rise, outline, coping);
    for (const y of [eave, eave + 14]) p.rect(2, y, W - 4, 1, shade(wall, t.wall ? 0.35 : -0.14));
    // Windows: three to a floor, and one up in the gable.
    const isStore = h.name === "The Red Warehouse";
    if (!isStore) pane(p, glass, 20, eave - 11, 7, 8, { round: true });
    for (const y of [eave + 4, eave + 18])
      for (const x of isStore ? [6, 35] : [6, 20, 34]) pane(p, glass, x, y, 7, 7);
    p.rect(2, foot - 4, W - 4, 4, "#a39d92");
    const at = isStore ? 20 : h.x % 2 ? 6 : 34;
    doorAt(p, at, foot, t.door, { w: 8, h: 13, round: t.top === "round" });
    for (const x of [6, 20, 34]) if (Math.abs(x - at) > 9) pane(p, glass, x, foot - 13, 7, 7);
    t.extra?.(p, { foot, left: 2, right: W - 2, eave, side: false }, glass);
    hangingSign(p, at > 20 ? 22 : at < 10 ? 16 : 6, foot - 18, t.sign, 0);
  });
}

/** How wide and high a house that looks east is seen from its end, how high its gable, and how much roof shows behind. */
const END: Record<Townhouse["style"], readonly [wide: number, wall: number, rise: number, roof: number]> = {
  cottage: [40, 19, 14, 30],
  timber: [40, 31, 13, 22],
  gable: [42, 33, 21, 17],
};
/** A house that looks east: its gable end, and the roof running back up the screen. */
function endOn(h: Townhouse, t: Trade, isWinter: boolean): Baked {
  const isCottage = h.style === "cottage";
  const [wide, wallH, rise, long] = END[h.style];
  const [x0, x1] = [4, 4 + wide];
  const foot = wallH + rise + long + 5;
  const eave = foot - wallH;
  const ridge = eave - rise;
  const mid = x0 + wide / 2;
  const [wall, frame] = [t.wall === brick ? h.paint[0] : lime(h.paint[0]), h.paint[1]];
  const under = (x: number) => Math.round((rise * Math.abs(x + 0.5 - mid)) / (wide / 2));
  const isStraw = isCottage;
  const isMerchant = h.style === "gable";
  return build(W + STREET, foot + 4, (p, glass) => {
    cast(p, x0 + 2, foot, wide + 8);
    if (isMerchant) {
      // Its steps stand up over the roof, so the roof comes first.
      roofBack(p, t.roof, false, x0 + 2, x1 - 2, (x) => ridge + 3 + under(x), long);
      chimney(p, Math.floor(mid) - 13, ridge + 6, 11);
      merchantEnd(p, glass, h, t, wall, [x0, ridge, wide, foot - ridge], rise);
      front(p, t, x1, foot, eave);
      t.extra?.(p, { foot: foot - 1, left: x0, right: x1 + 1, eave, side: true }, glass);
      return;
    }
    // The wall under its gable.
    cut(
      p,
      [x0, ridge, wide, foot - ridge],
      (j) => {
        const half = Math.min(wide / 2, ((j + 1) / rise) * (wide / 2));
        return [wide / 2 - half, wide / 2 + half];
      },
      (t.wall ?? plaster)(wall),
      true,
    );
    p.rect(x0 + 1, foot - 3, wide - 2, 3, isCottage ? "#33292d" : "#8f8a84");
    if (isCottage) {
      pane(p, glass, x0 + 7, foot - 14, 8, 8);
      pane(p, glass, x0 + 25, foot - 14, 8, 8);
      pane(p, glass, x0 + 17, eave - 7, 6, 6);
      if (!isWinter) hollyhock(p, x0 + 20, foot, 11);
    } else {
      timbers(p, x0 + 1, eave + 1, wide - 2, 14, frame, 4);
      p.rect(x0 + 1, eave + 15, wide - 2, 1, C.ink);
      for (const x of [2, 13, 25, 36]) p.rect(x0 + x, eave + 16, 2, 12, frame);
      for (const x of [9, 24]) pane(p, glass, x0 + x, eave + 4, 7, 7);
      for (const x of [4, 16, 28]) pane(p, glass, x0 + x, eave + 19, 7, 6);
      for (let j = 2; j < rise; j++) {
        const half = Math.floor(((j + 1) / rise) * (wide / 2)) - 2;
        p.px(Math.round(mid) - half, ridge + j, frame);
        p.px(Math.round(mid) + half - 1, ridge + j, frame);
      }
      p.rect(Math.round(mid) - 1, ridge + 3, 2, rise - 3, frame);
    }
    roofBack(p, t.roof, isStraw, x0 - 2, x1 + 2, (x) => ridge + under(x), long);
    chimney(p, Math.floor(mid) - 3, ridge - long + 16, 12);
    front(p, t, x1, foot, eave);
    t.extra?.(p, { foot: foot - 1, left: x0, right: x1 + 1, eave, side: true }, glass);
  });
}

/**
 * A roof running back up the screen from its gable, from column `x0` up to `x1`: `low` is its near edge at a column,
 * `long` how much of it shows. The slope away from the street is lit, the other in its own shade.
 */
function roofBack(
  p: Pen,
  color: string,
  isStraw: boolean,
  x0: number,
  x1: number,
  low: (x: number) => number,
  long: number,
): void {
  const mid = (x0 + x1) / 2;
  const [light, deep, edge] = ofARoof([shade(color, 0.08), shade(color, -0.14), shade(color, -0.3)]);
  ofARoof([color, shade(color, -0.2)]);
  for (let x = x0; x < x1; x++) {
    const foot = low(x);
    const isLit = x + 0.5 < mid;
    const line = isLit ? color : shade(color, -0.2);
    p.rect(x, foot - long, 1, long, isLit ? light : deep);
    for (let y = foot - long; y < foot; y++) {
      const [a, b] = [foot - y, x - x0];
      if (isStraw) {
        if ((b * 7 + a * 3) % 11 < 3 && (a + b) % 3) p.px(x, y, isLit ? color : edge);
      } else if (b % 4 === 3) p.px(x, y, a % 4 === 0 ? edge : line);
      else if ((a + (Math.floor(b / 4) % 2) * 2) % 6 === 0) p.px(x, y, line);
    }
    p.px(x, foot, C.ink);
    p.px(x, foot - 1, isStraw ? edge : line);
    p.px(x, foot - long, C.ink);
  }
  const [eave, ridge, top] = [low(x0), low(Math.floor(mid)), Math.floor(mid) - 1];
  p.rect(x0, eave - long, 1, long + 1, C.ink);
  p.rect(x1 - 1, eave - long, 1, long + 1, C.ink);
  p.rect(top, ridge - long + 1, 2, long - 1, shade(color, 0.3));
  if (!isStraw) return;
  // Oak sticks astride the ridge hold the straw down.
  for (let y = ridge - long + 4; y < ridge - 2; y += 6) {
    p.rect(top - 2, y, 7, 1, C.woodDark);
    p.px(top - 2, y + 1, C.woodDark);
    p.px(top + 4, y + 1, C.woodDark);
  }
}

/** The gable end of a merchant's house, steps, coping and all, three floors of windows in it. */
function merchantEnd(
  p: Pen,
  glass: Glass[],
  h: Townhouse,
  t: Trade,
  wall: string,
  [x, y, w, tall]: readonly [number, number, number, number],
  rise: number,
): void {
  const outline = gableTop(t.top ?? "steps", w, rise);
  cut(p, [x, y, w, tall], (j) => (j < rise ? outline(j) : [0, w]), (t.wall ?? plaster)(wall), true);
  const coping = t.wall ? "#e3d3ae" : C.white;
  copingOn(p, x, y, rise, outline, coping);
  const [eave, foot] = [y + rise, y + tall];
  p.rect(x + 1, eave + 1, w - 2, 1, shade(wall, t.wall ? 0.35 : -0.14));
  p.rect(x + 1, eave + 15, w - 2, 1, shade(wall, t.wall ? 0.35 : -0.14));
  p.rect(x + 1, foot - 4, w - 2, 3, "#a39d92");
  const round = h.name === "The Customs House";
  pane(p, glass, x + w / 2 - 3, eave - 10, 6, 8, { round: true });
  for (const i of [5, 17, 29]) {
    pane(p, glass, x + i + 1, eave + 5, 6, 7, { round });
    pane(p, glass, x + i + 1, eave + 19, 6, 7, { round });
  }
}

/** A pale coping along the edge of a gable whose picture starts at (`x`, `y`). */
function copingOn(p: Pen, x: number, y: number, rise: number, outline: Span, color: string): void {
  let last = outline(0);
  p.rect(x + Math.round(last[0]) + 1, y + 1, Math.round(last[1] - last[0]) - 2, 1, color);
  for (let j = 1; j < rise; j++) {
    const [a, b] = outline(j);
    const [x0, x1] = [Math.round(a), Math.round(b)];
    const [p0, p1] = [Math.round(last[0]), Math.round(last[1])];
    p.rect(x + x0 + 1, y + j + (p0 > x0 ? 1 : 0), Math.max(1, p0 - x0), 1, color);
    p.rect(x + Math.min(p1, x1 - 1) - 1, y + j + (x1 > p1 ? 1 : 0), Math.max(1, x1 - p1), 1, color);
    last = [a, b];
  }
}

/** The front round the corner: the step, the edge of the door's hood, and the sign out over the street. */
function front(p: Pen, t: Trade, x1: number, foot: number, eave: number): void {
  p.rect(x1, foot - 27, 5, 3, C.ink);
  p.rect(x1, foot - 27, 4, 2, t.door);
  p.rect(x1, foot - 16, 6, 4, C.stoneDark);
  p.rect(x1, foot - 16, 6, 1, C.stoneLight);
  hangingSign(p, x1 + 2, Math.min(eave - 9, foot - 41), t.sign, 2);
}

const summer = new Map<Townhouse, Baked>();
const winter = new Map<Townhouse, Baked>();
/** One of the old houses, the last row of its picture on the south edge of its ground. In winter nothing grows at it. */
export function townhouse(h: Townhouse, isWinter = false): Baked {
  const made = isWinter ? winter : summer;
  const known = made.get(h);
  if (known) return known;
  const t = TRADES[h.name] ?? ANY;
  let baked: Baked;
  if (h.front === "right") baked = endOn(h, t, isWinter);
  else if (h.style === "cottage") baked = cottage(h, t, isWinter);
  else baked = h.style === "timber" ? timber(h, t) : gable(h, t);
  made.set(h, baked);
  return baked;
}
