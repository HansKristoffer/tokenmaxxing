import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import type { Pen } from "./pixels.ts";
import { type Baked, build, type Glass, lazy } from "./town-kit.ts";

/** What grows and flowers, for a picture: high summer and all but, the autumn's fruit, or the winter's rest. */
export type Growing = "summer" | "autumn" | "winter";
/** That of a season's look: the 3D town's rule (`goodsOf` in lilleby3d-green.ts). */
export const growingIn = ({ turn, dormant }: SeasonLook): Growing =>
  dormant > 0.5 ? "winter" : turn > 0.15 ? "autumn" : "summer";

/** How one of the things that stand about in town (`core/src/district.ts`) is drawn in 2D. */
export interface ThingArt {
  /**
   * Its picture for how it stands (`way`, 0 until somebody has used it), for `beat`, a slow count for what moves by
   * itself, and for the time of year. The same picture for the same answer: they are baked once.
   */
  draw: (way: number, beat: number, growing: Growing) => Baked;
  /** From where it would stand, its middle and its foot on the south edge of its ground, in pixels. */
  dx?: number;
  dy?: number;
  /** Front to back it is drawn as if it stood this many pixels south of that edge. */
  sort?: number;
  /** It lies on the ground, under everybody. */
  lies?: true;
  /** A roof over whoever sits in it, drawn after them. It thins out while you are under it. */
  over?: ThingArt;
  /** Its leaves turn and rest with the season, as the town's hedges do. */
  grows?: true;
}

type Rest = Omit<ThingArt, "draw">;

/** A thing with one picture. */
export function still(
  w: number,
  h: number,
  draw: (p: Pen, glass: Glass[]) => void,
  rest: Rest = {},
): ThingArt {
  const baked = lazy(() => build(w, h, draw));
  return { draw: baked, ...rest };
}

/** A thing whose picture hangs on how it was left, or on the beat: `of` says which of its pictures, `draw` makes it. */
export function changing(
  w: number,
  h: number,
  of: (way: number, beat: number) => number,
  draw: (p: Pen, glass: Glass[], which: number) => void,
  rest: Rest = {},
): ThingArt {
  const pictures = new Map<number, Baked>();
  return {
    draw: (way, beat) => {
      const which = of(way, beat);
      let baked = pictures.get(which);
      if (!baked) {
        baked = build(w, h, (p, glass) => draw(p, glass, which));
        pictures.set(which, baked);
      }
      return baked;
    },
    ...rest,
  };
}

/** A thing that is another in winter, or in autumn too. */
export function seasonal(
  w: number,
  h: number,
  draw: (p: Pen, glass: Glass[], growing: Growing) => void,
  rest: Rest = {},
): ThingArt {
  const pictures = new Map<Growing, Baked>();
  return {
    draw: (_way, _beat, growing) => {
      let baked = pictures.get(growing);
      if (!baked) {
        baked = build(w, h, (p, glass) => draw(p, glass, growing));
        pictures.set(growing, baked);
      }
      return baked;
    },
    ...rest,
  };
}

/** A picture made elsewhere, as a thing's. */
export const drawnBy = (draw: () => Baked, rest: Rest = {}): ThingArt => ({ draw, ...rest });
