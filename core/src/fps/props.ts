/**
 * What the holidays put on the square, as things to run into: the tiles nobody walks through today, each a post. The
 * town's own rules say which (every holiday module has its own); the shooter only has to ask them all.
 */
import { isBlocked as isAgustusan } from "../agustusan.ts";
import { isBefrielsenSolid } from "../befrielsen.ts";
import { blocksTile as isChristmas, TREE } from "../christmas.ts";
import { isBarrel } from "../fastelavn.ts";
import type { Festive } from "../festive.ts";
import { isTruck } from "../jdag.ts";
import { isNytarProp } from "../nytar.ts";
import { isPaaskeSolid } from "../paaske.ts";
import { isBonfire } from "../sankthans.ts";
import { spookyBlocks } from "../spooky.ts";
import { MEADOW, SQUARE } from "../town-plan.ts";
import type { Solid } from "./solids.ts";

export function propSolids(now: number, festive: Festive | null): Solid[] {
  const isProp = (x: number, y: number): boolean =>
    isTruck(x, y, now) ||
    isBonfire(x, y, now) ||
    isBarrel(x, y, now) ||
    isNytarProp(x, y, festive) ||
    (festive?.id === "christmas" && isChristmas(x, y)) ||
    (festive?.id === "paaske" && isPaaskeSolid(x, y)) ||
    (festive?.id === "befrielsen" && isBefrielsenSolid(x, y)) ||
    (festive?.id === "agustusan" && isAgustusan(x, y, festive.days)) ||
    (festive?.id === "halloween" && spookyBlocks(x, y));
  const out: Solid[] = [];
  for (let y = 0; y < SQUARE.h; y++)
    for (let x: number = MEADOW.x; x < SQUARE.w; x++) {
      if (!isProp(x, y)) continue;
      const isTree = festive?.id === "christmas" && x === TREE.x && y === TREE.y;
      const [r, tall] = isTree ? [0.5, 2.6] : [0.42, 1.1];
      out.push({
        x0: x + 0.5 - r,
        z0: y + 0.5 - r,
        x1: x + 0.5 + r,
        z1: y + 0.5 + r,
        r,
        y0: 0,
        y1: tall,
        stuff: "wood",
      });
    }
  return out;
}
