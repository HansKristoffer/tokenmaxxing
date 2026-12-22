import { CAMO_BASE } from "@tokenmaxxing/core/locker.ts";
import type { Art } from "./editions.ts";
import { C } from "./palette.ts";
import type { Outfit } from "./wardrobe.ts";

/**
 * The gun shop's camouflage in 2D (`core/src/locker.ts`, look indices from `CAMO_BASE`): five patterns, two hats and
 * war paint. Same shapes as the other packs'; `editions.ts` and `wardrobe.ts` merge them in. The 3D twins are in
 * `render3d/people/gear3dCamo.ts`, from the same colours (`CAMO`).
 */

const at = (n: number) => CAMO_BASE + n;
const o = C.ink;

/** Each pattern's ground, its shade, the trousers and the blotches on them. */
export const CAMO: Record<
  number,
  { main: string; dark: string; pants: string; blotches: readonly string[] }
> = {
  0: { main: "#5d7a3c", dark: "#465e2c", pants: "#4f6a35", blotches: ["#2f4422", "#7d6a42", "#8a9c56"] },
  1: { main: "#cdb27e", dark: "#ae9361", pants: "#bfa26c", blotches: ["#8f744a", "#e4d2a6", "#a98757"] },
  2: { main: "#eef2f4", dark: "#cdd6dc", pants: "#e2e8ec", blotches: ["#a9b6c0", "#ffffff", "#7f8d99"] },
  3: { main: "#2b303a", dark: "#1d2028", pants: "#23272f", blotches: ["#12141a", "#444b59", "#39404c"] },
  4: { main: "#24292f", dark: "#171b20", pants: "#24292f", blotches: ["#2ea043", "#da3633", "#57ab5a"] },
};

// Pixel art reads as a grid.
// prettier-ignore
const PATCHES = {
  down: ["....abb..caa....", "....ba.cc.ab....", "....c.aab..c....", "....bba..cba...."],
  side: ["....ab.ca.......", "....b.cca.......", "....ca..b.......", "....bbac........"],
  up: ["....caa..bba....", "....a.bb.cca....", "....bb.ca..b....", "....acc..bba...."],
};

export const CAMO_OUTFITS: Record<number, Outfit> = Object.fromEntries(
  Object.entries(CAMO).map(([n, k]): [number, Outfit] => {
    const [a, b, c] = k.blotches as [string, string, string];
    return [at(Number(n)), { c: k.main, C: k.dark, p: k.pants, marks: PATCHES, pal: { a, b, c } }];
  }),
);

// Pixel art reads as a grid.
// prettier-ignore
export const CAMO_HATS: Record<string, Art> = {
  // Boonie hat: a soft crown, a wide floppy brim, a band with a leaf in it.
  [`hat.${at(0)}`]: {
    down: [
      ".....oooooo.....",
      "....oGgGGbGo....",
      "....oGGbGGgo....",
      "....oKKKKKKo....",
      ".oooGgGGbGGgooo.",
      ".oGGbGGgGGbGGGo.",
      "..oooooooooooo..",
    ],
    side: [
      ".....oooooo.....",
      "....oGgGGbGo....",
      "....oGGbGGgo....",
      "....oKKLKKKo....",
      "..ooGgGGbGGgoo..",
      "..oGbGGgGGbGGo..",
      "...oooooooooo...",
    ],
    up: [
      ".....oooooo.....",
      "....oGbGGgGo....",
      "....ogGGbGGo....",
      "....oKKKKKKo....",
      ".oooGgGGbGGgooo.",
      ".oGGbGGgGGbGGGo.",
      "..oooooooooooo..",
    ],
    pal: { o, G: "#5d7a3c", g: "#8a9c56", b: "#2f4422", K: "#3b4d28", L: "#9fc25a" },
  },
  // Combat helmet: a round shell under a cloth cover, a rim, goggles pushed up on it.
  [`hat.${at(1)}`]: {
    down: [
      "....oooooooo....",
      "...oGgGGbGGgo...",
      "..oGGbGGgGGbGo..",
      "..okLLLkkLLLko..",
      "..oGGgGGbGGgGo..",
      "..oDDDDDDDDDDo..",
      "..oDo......oDo..",
    ],
    side: [
      "....oooooooo....",
      "...oGgGGbGGgo...",
      "..oGGbGGgGGbGo..",
      "..oGGgkkkkkLLo..",
      "..oGbGGgGGbGGo..",
      "..oDDDDDDDDDDo..",
      "..oDDDo.........",
    ],
    up: [
      "....oooooooo....",
      "...oGbGGgGGbo...",
      "..oGgGGbGGgGGo..",
      "..okkkkkkkkkko..",
      "..oGGbGGgGGbGo..",
      "..oDDDDDDDDDDo..",
      "..oDDDDDDDDDDo..",
    ],
    pal: { o, G: "#5d7a3c", g: "#8a9c56", b: "#2f4422", D: "#3b4d28", k: "#23262e", L: "#e8a23c" },
  },
};

// Pixel art reads as a grid.
// prettier-ignore
export const CAMO_GLASSES: Record<string, Art> = {
  // War paint: two dark stripes on each cheek, and nothing over the eyes.
  [`glasses.${at(0)}`]: {
    down: ["................", "...kkk....kkk...", "...ggg....ggg..."],
    side: ["................", "........kkkk....", "........gggg...."],
    pal: { k: "#26301c", g: "#5d7a3c" },
  },
};
