import { C, rgbOf, shade } from "./palette.ts";
import { bake, hash, type Pen, textRise, textWidth } from "./pixels.ts";

/**
 * What the old town, the harbour and the two quarters are drawn with: walls of brick, plaster and boards, roofs of
 * tile, slate and straw cut to any outline, windows, doors, awnings and the small things that stand by them. Low draws
 * a building from the front with its roof laid over the ground behind it, so a wall is as high as in 3D and a roof as
 * deep as there is room for.
 */

/** A lit window or a lamp's glass, in the sprite's own pixels. */
export interface Glass {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A building or a thing as it is drawn: the picture, and what shines in it at night. */
export interface Baked {
  canvas: HTMLCanvasElement;
  glass: readonly Glass[];
}

/** Bakes a picture and notes its windows as they are drawn. */
export function build(w: number, h: number, draw: (p: Pen, glass: Glass[]) => void): Baked {
  const glass: Glass[] = [];
  return { canvas: bake(w, h, (p) => draw(p, glass)), glass };
}

/** Something made the first time it is asked for. */
export function lazy<T>(make: () => T): () => T {
  let made: T | undefined;
  return () => (made ??= make());
}

/** What fills a wall or a roof: it paints the whole rectangle, whatever is cut from it afterwards. */
export type Fill = (p: Pen, x: number, y: number, w: number, h: number) => void;

export const flat =
  (color: string): Fill =>
  (p, x, y, w, h) =>
    p.rect(x, y, w, h, color);

/** Courses of brick, a few of them paler. */
export const brick = (color: string): Fill => {
  const [joint, pale, deep] = [shade(color, -0.24), shade(color, 0.12), shade(color, -0.12)];
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, color);
    for (let j = 0; j < h; j += 3) {
      const row = Math.floor(j / 3);
      for (let i = (row % 2) * 3 - 3; i < w; i += 6) {
        const [bx, bw] = [Math.max(0, i), Math.min(w, i + 5) - Math.max(0, i)];
        const k = hash(x + i, y + j, 91);
        if (bw > 0 && k < 0.24) p.rect(x + bx, y + j, bw, Math.min(2, h - j), k < 0.13 ? pale : deep);
        if (i + 5 >= 0 && i + 5 < w) p.rect(x + i + 5, y + j, 1, Math.min(2, h - j), joint);
      }
      if (j + 2 < h) p.rect(x, y + j + 2, w, 1, joint);
    }
  };
};

/** Limewash: flat, with a few flakes and the damp along its foot. */
export const plaster = (color: string): Fill => {
  const [dark, light] = [shade(color, -0.1), shade(color, 0.3)];
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, color);
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        const k = hash(x + i, y + j, 92);
        if (k < 0.03) p.rect(x + i, y + j, Math.min(2, w - i), 1, k < 0.018 ? dark : light);
      }
  };
};

/** Boards, upright or lying. */
export const boards = (color: string, lying = false, wide = 4): Fill => {
  const [joint, light] = [shade(color, -0.24), shade(color, 0.12)];
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, color);
    for (let i = 0; i < (lying ? h : w); i += wide) {
      if (lying) {
        p.rect(x, y + i, w, 1, light);
        if (i + wide - 1 < h) p.rect(x, y + i + wide - 1, w, 1, joint);
      } else {
        if (hash(x + i, y, 93) < 0.4) p.rect(x + i, y, 1, h, light);
        if (i + wide - 1 < w) p.rect(x + i + wide - 1, y, 1, h, joint);
      }
    }
  };
};

/** Fieldstone, laid as it came. */
export const fieldstone = (color: string): Fill => {
  const [joint, light, dark] = [shade(color, -0.32), shade(color, 0.18), shade(color, -0.12)];
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, joint);
    for (let j = 0, row = 0; j < h; j += 5, row++) {
      for (let i = -((row * 4) % 7); i < w; i += 7) {
        const k = hash(x + i, y + j, 94);
        const [x0, x1] = [Math.max(0, i), Math.min(w, i + 6)];
        const tall = Math.min(4, h - j);
        if (x1 <= x0 || tall <= 0) continue;
        p.rect(x + x0, y + j, x1 - x0, tall, k < 0.3 ? light : k < 0.55 ? dark : color);
        if (tall > 2 && x1 - x0 > 2)
          p.rect(x + x0, y + j, x1 - x0 - 1, 1, shade(color, k < 0.55 ? 0.24 : 0.1));
      }
    }
  };
};

/** The colours of every roof drawn with this kit, packed: where the snow lies (`game/snow.ts`). */
export const roofColours = new Set<number>();
/** Notes `colors` as a roof's, and hands them back. */
export function ofARoof<T extends readonly string[]>(colors: T): T {
  for (const c of colors) {
    const [r, g, b] = rgbOf(c);
    roofColours.add((r << 16) | (g << 8) | b);
  }
  return colors;
}

/** Pantiles: a dark edge under each course, and the odd tile a shade off. */
export const tiled = (color: string): Fill => {
  const [edge, pale, deep] = ofARoof([shade(color, -0.26), shade(color, 0.14), shade(color, -0.1)]);
  ofARoof([color]);
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, color);
    for (let j = 0; j < h; j += 4) {
      const off = (j / 4) % 2 ? 2 : 0;
      for (let i = -off; i < w; i += 4) {
        const k = hash(x + i, y + j, 95);
        const [x0, x1] = [Math.max(0, i), Math.min(w, i + 3)];
        if (k < 0.3 && x1 > x0) p.rect(x + x0, y + j, x1 - x0, Math.min(3, h - j), k < 0.17 ? pale : deep);
        if (i + 3 >= 0 && i + 3 < w && j + 2 < h) p.px(x + i + 3, y + j + 2, edge);
      }
      if (j + 3 < h) p.rect(x, y + j + 3, w, 1, edge);
    }
  };
};

/** Straw: combed downwards, darkest under the eave. */
export const thatch = (color: string): Fill => {
  const [dark, light, eave] = ofARoof([shade(color, -0.18), shade(color, 0.16), shade(color, -0.36)]);
  ofARoof([color]);
  return (p, x, y, w, h) => {
    p.rect(x, y, w, h, color);
    for (let i = 0; i < w; i++) {
      let j = Math.floor(hash(x + i, y, 96) * 5);
      while (j < h) {
        const k = hash(x + i, y + j, 97);
        const long = 2 + Math.floor(k * 5);
        if (k < 0.62) p.rect(x + i, y + j, 1, Math.min(long, h - j), k < 0.34 ? dark : light);
        j += long + 1;
      }
    }
    p.rect(x, y + h - 2, w, 2, dark);
    for (let i = 0; i < w; i += 2) p.px(x + i, y + h - 1, eave);
  };
};

/** Which pixels of a row, `from` up to `to`, belong to the shape. */
export type Span = (row: number) => readonly [from: number, to: number];

/**
 * `fill` cut to a shape: `span` says which part of each row down from `y` stays. Its edges are inked, the steps of a
 * gable and the slope of a roof alike; `foot` inks its last row too.
 */
export function cut(
  p: Pen,
  [x, y, w, h]: readonly [number, number, number, number],
  span: Span,
  fill: Fill,
  foot = false,
  ink: string = C.ink,
): void {
  const sheet = bake(w, h, (q) => fill(q, 0, 0, w, h));
  let last: readonly [number, number] = [0, 0];
  for (let j = 0; j < h; j++) {
    const [a, b] = span(j).map((v) => Math.max(0, Math.min(w, Math.round(v)))) as [number, number];
    if (b <= a) continue;
    p.g.drawImage(sheet, a, j, b - a, 1, x + a, y + j, b - a, 1);
    // Nothing above it is an edge; so are the two ends.
    const shut = last[1] <= last[0];
    if (shut) p.rect(x + a, y + j, b - a, 1, ink);
    else {
      if (a < last[0]) p.rect(x + a, y + j, Math.min(last[0], b) - a, 1, ink);
      if (b > last[1]) p.rect(x + Math.max(last[1], a), y + j, b - Math.max(last[1], a), 1, ink);
    }
    p.px(x + a, y + j, ink);
    p.px(x + b - 1, y + j, ink);
    if (foot && j === h - 1) p.rect(x + a, y + j, b - a, 1, ink);
    last = [a, b];
  }
}

/** A roof's outline seen from its eave: `lean` is how far each end comes in at the ridge. */
export const hipped =
  (w: number, h: number, left: number, right = left): Span =>
  (j) => {
    const up = 1 - j / Math.max(1, h - 1);
    return [left * up, w - right * up];
  };

/** A plain gable `w` wide with its point in the middle. */
export const gabled =
  (w: number, h: number): Span =>
  (j) => {
    const half = ((j + 1) / h) * (w / 2);
    return [w / 2 - half, w / 2 + half];
  };

/** A stepped gable: `n` steps up either side to a top `top` wide. */
export const stepped =
  (w: number, h: number, n: number, top: number): Span =>
  (j) => {
    const step = Math.min(n, Math.floor((j / h) * (n + 1)));
    const half = top / 2 + ((w - top) / 2) * (step / n);
    return [w / 2 - half, w / 2 + half];
  };

/** A pale coping on each step of a gable whose picture starts at (`x`, `y`), `wide` pixels of it either side. */
export function capSteps(
  p: Pen,
  x: number,
  y: number,
  h: number,
  outline: Span,
  color: string,
  wide: number,
): void {
  let last = Number.NaN;
  for (let j = 0; j < h; j++) {
    const [a, b] = outline(j).map(Math.round) as [number, number];
    if (a === last) continue;
    const long = Math.min(wide, b - a - 2);
    p.rect(x + a + 1, y + j + 1, long, 1, color);
    p.rect(x + b - 1 - long, y + j + 1, long, 1, color);
    last = a;
  }
}

const PANE = "#8dc3e2";
const PANE_LIGHT = "#cfeaf7";
const PANE_DARK = "#5f93b8";

/** A small-paned window with its frame, its sill, and its head round if `round`. It is lit at night when `glass` is told. */
export function pane(
  p: Pen,
  glass: Glass[] | null,
  x: number,
  y: number,
  w = 7,
  h = 8,
  { frame = C.white, round = false, bars = true }: { frame?: string; round?: boolean; bars?: boolean } = {},
): void {
  p.rect(x - 1, y - (round ? 0 : 1), w + 2, h + (round ? 1 : 2), frame);
  p.rect(x, y, w, h, PANE);
  p.rect(x, y, w, 1, PANE_DARK);
  p.rect(x + 1, y + 1, Math.max(1, Math.floor(w / 3)), 2, PANE_LIGHT);
  if (round) {
    p.rect(x, y - 1, w, 1, frame);
    p.px(x, y, frame);
    p.px(x + w - 1, y, frame);
  }
  if (bars) {
    p.rect(x + Math.floor(w / 2), y, 1, h, frame);
    p.rect(x, y + Math.floor(h / 2), w, 1, frame);
  }
  p.rect(x - 1, y + h + 1, w + 2, 1, "rgba(20, 16, 28, 0.32)");
  glass?.push({ x, y, w, h });
}

/** A door on its step, `w` by `h`, its foot on row `foot` (the row under it). */
export function doorAt(
  p: Pen,
  x: number,
  foot: number,
  color: string,
  {
    w = 10,
    h = 15,
    round = false,
    half = false,
  }: { w?: number; h?: number; round?: boolean; half?: boolean } = {},
): void {
  p.rect(x - 1, foot - h, w + 2, h, C.ink);
  p.rect(x, foot - h - 1, w, 1, C.ink);
  p.rect(x, foot - h, w, h, color);
  const dark = shade(color, -0.24);
  p.rect(x, foot - h, w, 1, shade(color, 0.2));
  if (round) {
    p.px(x, foot - h, C.ink);
    p.px(x + w - 1, foot - h, C.ink);
  }
  if (half) p.rect(x, foot - Math.floor(h / 2) - 1, w, 1, C.ink);
  else {
    p.rect(x + 1, foot - h + 2, w - 2, 4, dark);
    p.rect(x + 1, foot - h + 8, w - 2, h - 10, dark);
    p.rect(x + Math.floor(w / 2), foot - h, 1, h, color);
  }
  p.px(x + w - 2, foot - Math.floor(h / 2), "#e8b84a");
  p.rect(x - 2, foot - 1, w + 4, 1, C.stoneLight);
  p.rect(x - 2, foot, w + 4, 1, C.stoneDark);
}

/** A striped awning, scalloped, `w` wide with its top at `y`. */
export function awning(
  p: Pen,
  x: number,
  y: number,
  w: number,
  colors: readonly [string, string],
  drop = 6,
): void {
  p.rect(x, y, w, 1, C.ink);
  for (let i = 0; i < w; i += 4) {
    const c = colors[(i / 4) % 2]!;
    const wide = Math.min(4, w - i);
    p.rect(x + i, y + 1, wide, drop, c);
    p.rect(x + i, y + drop, wide, 1, shade(c, -0.18));
    if (wide === 4) p.rect(x + i + 1, y + drop + 1, 2, 1, shade(c, -0.18));
  }
  p.rect(x - 1, y, 1, drop + 1, C.ink);
  p.rect(x + w, y, 1, drop + 1, C.ink);
}

/** A chimney with a pot, its foot at row `foot`. */
export function chimney(p: Pen, x: number, foot: number, h = 9, color = "#a5503f"): void {
  p.rect(x, foot - h, 7, h, C.ink);
  brick(color)(p, x + 1, foot - h + 2, 5, h - 2);
  p.rect(x - 1, foot - h, 9, 2, C.ink);
  p.rect(x, foot - h, 7, 1, shade(color, 0.16));
  p.rect(x + 2, foot - h - 2, 3, 2, C.ink);
  p.px(x + 3, foot - h - 1, "#c9775a");
}

const GOLD = "#e8b84a";
const BOARD = "#2a2622";

/** A picture of `grid`, gold on a dark board under an iron arm that reaches `reach` pixels back to its wall. */
export function hangingSign(
  p: Pen,
  x: number,
  y: number,
  grid: readonly string[],
  reach = 3,
  right = true,
): void {
  p.rect(right ? x - reach : x, y, 11 + reach, 1, C.ink);
  p.px(x + 2, y + 1, C.ink);
  p.px(x + 8, y + 1, C.ink);
  p.rect(x, y + 2, 11, 11, C.ink);
  p.rect(x + 1, y + 3, 9, 9, "#9a742c");
  p.rect(x + 2, y + 3, 7, 9, BOARD);
  p.rect(x + 1, y + 4, 9, 7, BOARD);
  p.grid(grid, { "#": GOLD, "+": "#b98a2e" }, x + 2, y + 4);
}

/** `text` on a board just big enough for it, centred on `cx`. Returns the board's width. */
export function plate(p: Pen, text: string, cx: number, y: number, board: string, ink: string): number {
  const w = textWidth(text) + 4;
  const x = Math.round(cx - w / 2);
  // A row more for the ring of an Å.
  const more = Math.max(0, textRise(text) - 1);
  p.rect(x - 1, y - 1 - more, w + 2, 11 + more, C.ink);
  p.rect(x, y - more, w, 9 + more, board);
  p.text(text, x + 2, y + 2, ink);
  return w;
}

/** `text` in letters `k` times the font's size. */
export function bigText(p: Pen, text: string, x: number, y: number, k: number, color: string): void {
  const up = textRise(text);
  const sheet = bake(textWidth(text), up + 6, (q) => q.text(text, 0, up, color));
  p.g.imageSmoothingEnabled = false;
  p.g.drawImage(sheet, 0, 0, sheet.width, sheet.height, x, y - up * k, sheet.width * k, sheet.height * k);
}

/** A round thing's shadow on the ground, `w` wide. */
export const cast = (p: Pen, x: number, y: number, w: number, h = 2): void => p.rect(x, y, w, h, C.shadow);

/** Leaves in a clump, the town's own greens, so the seasons and the snow know them. */
export function leaves(p: Pen, cx: number, cy: number, r: number): void {
  p.disc(cx, cy, r, C.leafInk);
  p.disc(cx, cy, r - 1, C.leafDark);
  if (r > 2) p.disc(cx - 1, cy - 1, r - 2, C.leaf);
  p.px(cx - 1, cy - r + 1, C.leafLight);
  if (r > 3) p.px(cx - 2, cy - 1, C.leafLight);
}

/** A stem of hollyhocks, `h` tall, its foot at (`x`, `foot`). */
export function hollyhock(p: Pen, x: number, foot: number, h: number, color = "#d6457f"): void {
  p.rect(x, foot - h, 1, h, C.leafDark);
  for (let j = 1; j < h - 1; j += 3) {
    p.rect(x - ((j >> 1) % 2), foot - h + j, 2, 2, j % 2 ? color : shade(color, 0.3));
  }
  p.rect(x - 1, foot - 2, 3, 2, C.leaf);
}

/** A row of flower heads along a box `w` wide. */
export function flowerBox(
  p: Pen,
  x: number,
  y: number,
  w: number,
  colors: readonly string[] = [C.flowerRed, C.flowerYellow],
): void {
  p.rect(x, y + 2, w, 2, C.woodDark);
  p.rect(x, y + 1, w, 1, C.leaf);
  for (let i = 0; i < w; i += 2) p.px(x + i, y + ((i / 2) % 2), colors[(i / 2) % colors.length]!);
}

/** A cask, upright: 7 wide, 9 tall, its foot on row `foot`. */
export function cask(p: Pen, x: number, foot: number, color: string = C.wood): void {
  p.rect(x, foot - 8, 7, 7, C.ink);
  p.rect(x + 1, foot - 9, 5, 9, C.ink);
  p.rect(x + 1, foot - 8, 5, 7, color);
  p.rect(x + 1, foot - 8, 1, 7, shade(color, 0.2));
  p.rect(x + 1, foot - 6, 5, 1, C.metal);
  p.rect(x + 1, foot - 3, 5, 1, C.metal);
}

/** Dannebrog, `w` by `h`: the cross stands nearer the pole, which is on the left unless told. */
export function dannebrog(
  p: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  wave = 0,
  poleOnRight = false,
): void {
  // Not the palette's white, which the snow takes for a flower and covers.
  const [RED, WHITE] = ["#c8102e", "#fdfaf4"];
  const up = Math.round(w * 0.36);
  for (let i = 0; i < w; i++) {
    const at = poleOnRight ? x + w - 1 - i : x + i;
    const dy = wave ? Math.round(Math.sin(i / 3 + wave) * 0.9) : 0;
    p.rect(at, y + dy, 1, h, RED);
    const bar = Math.max(1, Math.round(h / 7));
    const mid = Math.floor((h - bar) / 2);
    const cross = i >= up && i < up + bar + (w > 14 ? 1 : 0);
    if (cross) p.rect(at, y + dy, 1, h, WHITE);
    else p.rect(at, y + dy + mid, 1, bar + (h > 9 ? 1 : 0), WHITE);
  }
}

/** Vimplen, that flies when Dannebrog is taken in: `long` pixels of red with a white stripe, thin at its tip. */
export function pennant(p: Pen, x: number, y: number, long: number, wave: number): void {
  for (let i = 0; i < long; i++) {
    const dy = Math.round(Math.sin(i / 6 + wave) * (1 + i / 22));
    const half = i > long * 0.68 ? 1 : 2;
    p.rect(x + i, y + dy - half, 1, half * 2 + 1, "#c8102e");
    if (i < long * 0.82) p.px(x + i, y + dy, "#fdfaf4");
  }
}
