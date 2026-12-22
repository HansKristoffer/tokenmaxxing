import { TILE } from "@tokenmaxxing/core/world.ts";
import { caseBoxSprite } from "./case-box.ts";
import { C } from "./palette.ts";
import { bake, cached, once, type Pen } from "./pixels.ts";

/**
 * Arsenalet's 2D art: the gun shop's front for the town (5x4 tiles: olive planks under a tin roof, a big rifle for a
 * sign, sandbags, and the hatch at the side where fighters buy without going in), and its tiles inside.
 */

const PLANK = "#5f6b45";
const PLANK_D = "#4a5436";
const TIN = "#7d868c";
const TIN_D = "#5c656c";
const TIN_L = "#a3acb1";
const BAG = "#c2a878";
const BAG_D = "#9c855b";
const AMBER = "#f0a93c";
const STEEL = "#343a44";

const W = 5 * TILE;
const H = 4 * TILE;

/** A long gun from the side, muzzle to the left. */
function rifle(p: Pen, x: number, y: number, body: string, wood: string): void {
  p.rect(x, y + 2, 9, 1, STEEL);
  p.rect(x + 7, y + 1, 9, 3, body);
  p.rect(x + 9, y, 5, 1, STEEL);
  p.rect(x + 11, y + 4, 2, 3, STEEL);
  p.rect(x + 14, y + 4, 2, 2, STEEL);
  p.rect(x + 16, y + 2, 5, 3, wood);
}

/** A row of `n` sandbags, their seams showing. */
function sandbags(p: Pen, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    p.rect(x + i * 7, y, 7, 5, C.ink);
    p.rect(x + i * 7 + 1, y + 1, 5, 3, BAG);
    p.rect(x + i * 7 + 1, y + 3, 5, 1, BAG_D);
  }
}

/** The shop from the street, from its top-left tile. The door tile is in the middle of the bottom row. */
export const gunFront = once(() =>
  bake(W, H, (p) => {
    p.rect(1, H - 2, W - 2, 2, C.shadow);
    p.rect(0, 14, W, H - 14, C.ink);
    p.rect(1, 15, W - 2, H - 16, PLANK);
    for (let y = 19; y < H - 4; y += 5) p.rect(1, y, W - 2, 1, PLANK_D);
    p.rect(1, H - 4, W - 2, 3, C.stoneDark);
    // The tin roof, in ribs.
    p.rect(0, 6, W, 10, C.ink);
    p.rect(1, 7, W - 2, 8, TIN);
    for (let x = 2; x < W - 3; x += 4) {
      p.rect(x, 7, 1, 8, TIN_L);
      p.rect(x + 2, 7, 1, 8, TIN_D);
    }
    // The rifle over it all, on a board, and the name under it.
    p.rect(W / 2 - 15, 0, 30, 9, C.ink);
    p.rect(W / 2 - 14, 1, 28, 7, AMBER);
    rifle(p, W / 2 - 11, 1, STEEL, C.woodDark);
    p.rect(10, 18, W - 20, 10, C.ink);
    p.rect(11, 19, W - 22, 8, STEEL);
    const name = "ARSENALET";
    p.text(name, Math.round((W - (name.length * 4 - 1)) / 2), 20, AMBER);
    // Left: a barred window with a rifle in it. Right: the hatch, open, lit, with a counter to lean on.
    p.rect(5, 31, 24, 16, C.ink);
    p.rect(6, 32, 22, 14, "#ffdf9a");
    rifle(p, 7, 36, STEEL, C.wood);
    for (let x = 10; x < 28; x += 5) p.rect(x, 32, 1, 14, TIN_D);
    p.rect(W - 30, 29, 26, 3, C.ink);
    p.rect(W - 29, 30, 24, 1, PLANK_D);
    p.rect(W - 29, 32, 24, 15, C.ink);
    p.rect(W - 28, 33, 22, 12, "#ffdf9a");
    p.rect(W - 25, 36, 2, 8, STEEL);
    p.rect(W - 21, 35, 2, 9, C.woodDark);
    p.rect(W - 17, 36, 2, 8, STEEL);
    p.rect(W - 12, 38, 4, 5, PLANK);
    p.rect(W - 30, 45, 26, 3, C.woodLight);
    p.rect(W - 30, 47, 26, 1, C.woodDark);
    // The door: steel, with a slot to be looked at through.
    const mid = W / 2;
    p.rect(mid - 8, H - 21, 16, 21, C.ink);
    p.rect(mid - 7, H - 20, 14, 20, "#6d7880");
    p.rect(mid - 7, H - 20, 14, 1, TIN_L);
    p.rect(mid - 4, H - 16, 8, 3, C.ink);
    p.rect(mid - 3, H - 15, 6, 1, "#ffdf9a");
    p.px(mid + 4, H - 9, AMBER);
    p.rect(mid - 9, H - 1, 18, 1, C.stoneDark);
    sandbags(p, 2, H - 8, 4);
    sandbags(p, 5, H - 12, 3);
  }),
);

/** A rack on the wall: `n` counts the tiles from its left. Two tiles hold one gun. */
export const gunRack = cached(
  (n: number, x: number) => `${n % 2},${Math.floor(x / 3)}`,
  (n: number, x: number) =>
    bake(TILE, 20, (p) => {
      p.rect(0, 0, TILE, 20, C.ink);
      p.rect(0, 1, TILE, 12, "#8a6a45");
      for (let i = 1; i < TILE; i += 3) for (let j = 3; j < 12; j += 3) p.px(i, j, "#6e5234");
      // One long gun over the two tiles: its muzzle half, then its stock.
      const wood = [C.wood, "#5f6b45", C.woodDark][Math.floor(x / 3) % 3]!;
      if (n % 2 === 0) {
        p.rect(2, 6, 9, 1, STEEL);
        p.rect(9, 5, 7, 3, STEEL);
        p.rect(11, 4, 5, 1, C.metal);
      } else {
        p.rect(0, 5, 5, 3, STEEL);
        p.rect(1, 8, 2, 3, STEEL);
        p.rect(5, 6, 8, 3, wood);
      }
      p.rect(0, 13, TILE, 6, "#6b4f33");
      p.rect(0, 13, TILE, 1, C.woodLight);
      p.rect(5, 15, 6, 3, C.ink);
      p.rect(6, 16, 4, 1, AMBER);
    }),
);

/** A stand of camouflage: a jacket on a dummy, in one of its patterns. */
export const camoStand = cached(
  (y: number, right: boolean) => `${y},${right}`,
  (y: number, right: boolean) =>
    bake(TILE, 22, (p) => {
      p.rect(2, 20, 12, 2, C.shadow);
      p.rect(7, 14, 2, 6, C.metal);
      p.rect(4, 19, 8, 2, C.ink);
      const sets = [
        ["#5d7a3c", "#2f4422", "#8a9c56"],
        ["#cdb27e", "#8f744a", "#e4d2a6"],
        ["#eef2f4", "#a9b6c0", "#cdd6dc"],
        ["#2b303a", "#12141a", "#444b59"],
        ["#24292f", "#2ea043", "#da3633"],
      ] as const;
      const [main, a, b] = sets[((right ? 3 : 0) + Math.floor(y / 2)) % sets.length]!;
      p.disc(8, 3, 2, C.woodLight);
      p.rect(2, 6, 12, 10, C.ink);
      p.rect(3, 7, 10, 8, main);
      for (const [x, j, w] of [
        [4, 8, 2],
        [9, 9, 3],
        [5, 11, 3],
        [10, 13, 2],
      ] as const)
        p.rect(x, j, w, 1, a);
      for (const [x, j, w] of [
        [7, 8, 2],
        [4, 13, 2],
        [8, 11, 2],
      ] as const)
        p.rect(x, j, w, 1, b);
      p.rect(8, 7, 1, 8, C.ink);
    }),
);

/** The case of paint in the middle of the floor, over two tiles: the left half of it, or the right. */
export const paintCase = cached(
  (right: boolean) => `${right}`,
  (right: boolean) =>
    bake(TILE, 32, (p) => {
      p.rect(0, 30, TILE, 2, C.shadow);
      // A plinth, and the case on it (`case-ship-it-box.ts`).
      p.rect(right ? 0 : 1, 23, 15, 8, C.ink);
      p.rect(right ? 0 : 2, 24, 14, 6, STEEL);
      p.rect(right ? 0 : 2, 26, 14, 1, AMBER);
      p.g.drawImage(caseBoxSprite("closed", 0, "ship-it"), right ? -12 : 4, -1);
    }),
);

/** What only stands about: a crate of something, stencilled. */
export const ammoCrate = once(() =>
  bake(TILE, 16, (p) => {
    p.rect(1, 14, 14, 2, C.shadow);
    p.rect(1, 3, 14, 12, C.ink);
    p.rect(2, 4, 12, 10, PLANK);
    p.rect(2, 4, 12, 1, "#7c8a5c");
    p.rect(2, 8, 12, 1, PLANK_D);
    p.rect(4, 4, 1, 10, PLANK_D);
    p.rect(11, 4, 1, 10, PLANK_D);
    p.rect(6, 10, 4, 2, AMBER);
  }),
);
