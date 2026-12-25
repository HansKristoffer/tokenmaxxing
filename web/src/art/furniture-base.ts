import { withAlpha } from "hanzio";
import { C, shade } from "./palette.ts";
import { box, dots, glyphPixels, type Pen } from "./pixels.ts";

/**
 * What every file of furniture art shares: the shape of a piece, its builder and the common colours. It is apart from
 * `furniture-fancy.ts` because that file imports the others at run time.
 */

/** Where a piece goes: on the floor, against the top wall, hanging from the ceiling, or flat (walk over it). */
type Placement = "floor" | "wall" | "ceiling" | "flat";

export interface FancyPiece {
  id: string;
  /** Footprint in tiles. */
  w: number;
  h: number;
  /** Sprite height in pixels (its width is `w·TILE`); at least `h·TILE`. */
  height: number;
  /** Animation frames; 1 is still. */
  frames: number;
  /** How long each frame shows, when it animates. */
  frameMs: number;
  /** The colour `draw` gets, for a piece that takes one, else null. */
  tint: string | null;
  placement: Placement;
  draw: (p: Pen, frame: number, tint: string) => void;
}

/** A still piece on the floor, one tile deep, unless `extra` says otherwise. */
export const piece = (
  id: string,
  w: number,
  height: number,
  draw: FancyPiece["draw"],
  extra: Partial<Pick<FancyPiece, "h" | "frames" | "frameMs" | "tint" | "placement">> = {},
): FancyPiece => ({
  id,
  w,
  h: 1,
  height,
  frames: 1,
  frameMs: 500,
  tint: null,
  placement: "floor",
  draw,
  ...extra,
});

export const K = {
  brass: "#e9b73d",
  brassDark: "#b98a1f",
  brassLight: "#f7dc7a",
  glass: "#a8dcf7",
  glassDark: "#7cc0e6",
  marble: "#ece8e0",
  marbleDark: "#cfc9bd",
  night: "#1b1f2a",
  nightLight: "#2a3a55",
  teak: "#a8683a",
  teakDark: "#7c4a28",
  teakLight: "#c98a55",
  pot: "#c2703d",
  potLight: "#e08e57",
  potDark: "#9a5530",
  green: "#3ddc84",
  red: "#e8584f",
  amber: "#f5d14a",
  blue: "#4f8fe0",
  purple: "#9b6fd6",
  orange: "#f08a3c",
  chrome: "#cfd6df",
  coffee: "#6b4226",
} as const;

/**
 * A neon sign saying `text` (up to 7 letters), on a dark board. Frame 1 flickers the letters from
 * `flicker` on, as neon does.
 */
export function neon(p: Pen, f: number, t: string, text: string, flicker: number): void {
  box(p, 0, 2, 32, 13, "#2f2838");
  p.rect(1, 3, 30, 1, "#3b3347");
  dots(
    p,
    [
      [2, 4],
      [29, 4],
      [2, 12],
      [29, 12],
    ],
    C.metal,
  );
  const shown = text.slice(0, 7);
  const x0 = Math.floor((32 - (shown.length * 4 - 1)) / 2);
  const lit = glyphPixels(shown).map(([x, y]): [number, number, boolean] => [
    x0 + x,
    6 + y,
    x >= flicker * 4,
  ]);
  const on = (late: boolean) => f === 0 || !late;
  for (const [x, y, late] of lit) {
    if (!on(late)) continue;
    for (const [dx, dy] of [
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ] as const) {
      p.px(x + dx, y + dy, withAlpha(t, 0.35));
    }
  }
  for (const [x, y, late] of lit) p.px(x, y, on(late) ? shade(t, 0.55) : shade(t, -0.45));
  p.rect(6, 0, 1, 2, C.metal);
  p.rect(25, 0, 1, 2, C.metal);
}
