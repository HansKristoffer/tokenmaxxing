import { C } from "./palette.ts";
import type { Pen } from "./pixels.ts";

/** What the coin keys of the cases share (`case-box.ts` and its siblings): the cord, the coin and the tassel. */

/** The outline of the cord's loop, up top; its colours go on before the coin. */
export function cordLoop(p: Pen): void {
  p.rect(6, 0, 4, 1, C.ink);
  p.rect(5, 1, 1, 3, C.ink);
  p.rect(10, 1, 1, 3, C.ink);
}

/** The coin: ink ring, face, a darker inner ring, a highlight, a shaded edge, and the square hole it hangs by. */
export function coin(p: Pen, { face, dark, light }: { face: string; dark: string; light: string }): void {
  p.disc(8, 9, 7, C.ink);
  p.disc(8, 9, 6, face);
  p.disc(8, 9, 5, dark);
  p.disc(8, 9, 4, face);
  p.px(4, 6, light);
  p.px(5, 5, light);
  p.px(6, 4, light);
  p.px(3, 8, light);
  p.px(12, 13, dark);
  p.px(11, 14, dark);
  p.rect(7, 5, 2, 2, C.ink);
}

/** Below the coin: a bead on the cord with a glint, then a skirt of threads. */
export function tassel(
  p: Pen,
  {
    bead,
    glint,
    cloth,
    dark,
    light,
  }: { bead: string; glint: string; cloth: string; dark: string; light: string },
): void {
  p.rect(7, 16, 2, 1, C.ink);
  p.rect(6, 17, 4, 3, C.ink);
  p.rect(7, 17, 2, 2, bead);
  p.px(7, 17, glint);
  p.rect(5, 19, 6, 5, C.ink);
  p.rect(6, 20, 4, 4, cloth);
  p.rect(6, 19, 4, 1, dark);
  p.px(7, 21, dark);
  p.px(9, 22, dark);
  p.px(8, 20, light);
  p.px(6, 23, dark);
  p.px(9, 23, dark);
}
