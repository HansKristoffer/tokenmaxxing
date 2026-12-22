import type { CaseBoxKind } from "./case-box.ts";
import { C } from "./palette.ts";
import type { Pen } from "./pixels.ts";

/**
 * The Ship It case and its key in 2D pixel art (`case-box.ts` picks these by case id): Arsenalet's own olive hard case
 * with steel corners, an amber arrow that says which way is up, and paint run down it from whoever used it last; open,
 * light and a spray of colour. The key is a pair of dog tags on a chain. Same canvases as the Night Market's.
 */
const S = {
  olive: "#66734a",
  oliveDark: "#4a5436",
  oliveLight: "#7f8d5e",
  steel: "#7d868c",
  steelLight: "#b9c2c7",
  steelDark: "#4b535a",
  amber: "#f0a93c",
  amberLight: "#ffd27a",
  foam: "#2c3038",
  pink: "#ff5aa0",
  cyan: "#46d3f0",
  lime: "#9dff8a",
} as const;

/** Up: the arrow stencilled on the front, 7 by 6. */
const ARROW = ["...a...", "..aaa..", ".aaaaa.", "...a...", "...a...", "...a..."];
/** Runs of paint from the lip of the lid: where, how far, which. */
const RUNS: readonly (readonly [x: number, long: number, color: string])[] = [
  [4, 3, S.pink],
  [5, 5, S.pink],
  [6, 2, S.pink],
  [16, 4, S.cyan],
  [17, 6, S.cyan],
  [19, 3, S.lime],
];

function corners(p: Pen, y0: number, h: number): void {
  for (const x of [1, 20]) {
    p.rect(x, y0, 3, 2, S.steel);
    p.rect(x, y0, 3, 1, S.steelLight);
    p.rect(x, y0 + h - 2, 3, 2, S.steelDark);
  }
}

function body(p: Pen, y0: number, isWet: boolean): void {
  p.rect(1, y0, 22, 12, C.ink);
  p.rect(2, y0 + 1, 20, 10, S.olive);
  p.rect(2, y0 + 1, 20, 1, S.oliveDark);
  // Ribs, as such cases have them, and the arrow between.
  for (const x of [5, 18]) {
    p.rect(x, y0 + 2, 1, 8, S.oliveLight);
    p.rect(x + 1, y0 + 2, 1, 8, S.oliveDark);
  }
  p.rect(2, y0 + 10, 20, 1, S.oliveDark);
  p.grid(ARROW, { a: S.amber }, 8, y0 + 3);
  p.rect(8, y0 + 10, 7, 1, S.amber);
  if (isWet) for (const [x, long, color] of RUNS) p.rect(x, y0 + 1, 1, long, color);
  corners(p, y0 + 1, 10);
}

function lid(p: Pen, y0: number): void {
  p.rect(1, y0, 22, 7, C.ink);
  p.rect(2, y0 + 1, 20, 5, S.olive);
  p.rect(2, y0 + 1, 20, 1, S.oliveLight);
  p.rect(2, y0 + 5, 20, 1, S.oliveDark);
  corners(p, y0 + 1, 5);
  // The handle, and the paint it was carried off with before it was dry.
  p.rect(8, y0 - 2, 8, 2, C.ink);
  p.rect(9, y0 - 1, 6, 1, S.steel);
  for (const [x, , color] of RUNS) p.rect(x, y0 + 2, 1, 4, color);
  p.rect(5, y0 + 1, 2, 1, S.pink);
  p.rect(16, y0 + 1, 3, 1, S.cyan);
}

function drawClosed(p: Pen): void {
  p.rect(2, 25, 20, 2, C.shadow);
  body(p, 14, true);
  lid(p, 8);
  // Two latches over the seam.
  for (const x of [6, 15]) {
    p.rect(x, 12, 3, 5, C.ink);
    p.rect(x + 1, 13, 1, 3, S.amber);
  }
}

function drawOpen(p: Pen, frame: number): void {
  p.rect(2, 25, 20, 2, C.shadow);
  // The lid, thrown back: its foam, with a gun's shape cut out of it.
  p.rect(1, 3, 22, 9, C.ink);
  p.rect(2, 4, 20, 7, S.foam);
  p.rect(2, 4, 20, 1, S.olive);
  p.rect(6, 7, 11, 2, C.ink);
  p.rect(7, 9, 2, 1, C.ink);
  p.rect(12, 9, 1, 2, C.ink);
  // What is in it shines, and sprays.
  p.rect(3, 12, 18, 2, S.amberLight);
  p.rect(5, 11, 14, 1, C.white);
  const spray: readonly (readonly [number, number, string])[] = [
    [5, 8, S.pink],
    [8, 4, S.cyan],
    [11, 1, S.lime],
    [14, 5, S.amberLight],
    [17, 2, S.pink],
    [19, 7, S.cyan],
  ];
  for (const [i, [x, y, color]] of spray.entries()) {
    const up = (i + frame) % 2;
    p.rect(x, y - up, up ? 1 : 2, up ? 2 : 1, color);
  }
  body(p, 14, false);
  p.rect(2, 14, 20, 1, S.amber);
}

function drawKey(p: Pen): void {
  // The chain, bead by bead, and two tags, one behind the other.
  for (const [x, y] of [
    [7, 0],
    [9, 0],
    [5, 1],
    [11, 1],
    [4, 3],
    [12, 3],
    [4, 5],
    [12, 5],
    [5, 7],
    [11, 7],
    [7, 8],
    [9, 8],
  ] as const)
    p.rect(x, y, 1, 1, S.steelLight);
  p.rect(6, 10, 9, 13, C.ink);
  p.rect(7, 11, 7, 11, S.steelDark);
  p.rect(2, 9, 10, 14, C.ink);
  p.rect(3, 10, 8, 12, S.steel);
  p.rect(3, 10, 8, 1, S.steelLight);
  p.rect(3, 10, 1, 12, S.steelLight);
  p.rect(6, 11, 2, 1, C.ink);
  p.grid(ARROW, { a: S.amber }, 4, 13);
  // Two lines stamped under it, nearly worn off.
  for (const [y, row] of ["m.mm.m", ".mm.mm"].entries()) p.grid([row], { m: S.steelDark }, 4, 19 + y * 2);
  p.rect(10, 11, 1, 11, S.steelDark);
  p.rect(12, 13, 1, 8, S.steel);
}

export function drawShipItBox(p: Pen, kind: CaseBoxKind, frame: number): void {
  if (kind === "closed") drawClosed(p);
  else if (kind === "open") drawOpen(p, frame);
  else drawKey(p);
}
