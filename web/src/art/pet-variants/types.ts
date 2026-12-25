import type { Palette } from "../pixels.ts";

/** A pet's two frames (a standing one and a hop), 12 columns by 10 rows each, facing right. */
export interface PetVariant {
  /** One of `PET_VARIANTS[pet]` in core/src/pets.ts. */
  id: string;
  name: string;
  frames: [string[], string[]];
  pal: Palette;
  /** As in `Pet`. */
  headFrom?: number;
}

/** `[row, column, character]`: one pixel of the grid changed. */
export type Patch = [number, number, string];

/**
 * A colour swap: the base pet with some palette entries replaced, and optionally a few pixels changed
 * (in both frames, as given; use `patches1` for the second frame only where the hop moves the pixel).
 */
export function swap(
  base: { frames: [string[], string[]]; pal: Palette; headFrom?: number },
  id: string,
  name: string,
  pal: Palette,
  patches: Patch[] = [],
  patches1: Patch[] = patches,
): PetVariant {
  const edit = (rows: string[], list: Patch[]) =>
    rows.map((row, y) => {
      let edited = row;
      for (const [py, px, ch] of list) {
        if (py === y) edited = edited.slice(0, px) + ch + edited.slice(px + 1);
      }
      return edited;
    });
  return {
    id,
    name,
    frames: [edit(base.frames[0], patches), edit(base.frames[1], patches1)],
    pal: { ...base.pal, ...pal },
    headFrom: base.headFrom,
  };
}

/** The same pixels a row higher: the hop frame is the standing one lifted a row. */
const up = (patches: Patch[]): Patch[] => patches.map(([y, x, ch]) => [y - 1, x, ch]);

/**
 * A swap whose hop frame is the standing one lifted a row: the patches are written once, for the
 * standing frame, and the hop gets them moved up.
 */
export const liftedSwap = (
  base: Parameters<typeof swap>[0],
  id: string,
  name: string,
  pal: Palette,
  patches: Patch[],
) => swap(base, id, name, pal, patches, up(patches));

/** Pixels of `ch` along row `y`, columns `from` to `to` (inclusive). */
export const line = (y: number, from: number, to: number, ch: string): Patch[] =>
  Array.from({ length: to - from + 1 }, (_, i): Patch => [y, from + i, ch]);
