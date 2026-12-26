import { iceOver, snowCover } from "@tokenmaxxing/core/sky.ts";
import { clamp } from "hanzio";
import { C, rgbOf } from "../art/palette.ts";
import { hash } from "../art/pixels.ts";
import { roofColours } from "../art/town-kit.ts";
import { skyNow, weatherNow } from "./sky.ts";

/**
 * Snow on the ground, roofs and trees, and ice on the pond. Each baked canvas (the town's ground, a sprite) gets a
 * snowy twin made once, from its pixels; while the cover fades in or out the render loop draws both, and otherwise
 * just one. The ice is a see-through twin of the ground with only the pond in it, laid over whatever is under. Nothing
 * here runs per frame except numbers moving towards 0 or 1.
 */

/** Seconds for the snow to settle once it starts, and (slowly) to melt after it stops. */
const SETTLE_S = 20;
const MELT_S = 90;

/** A cover easing towards 0 or 1 at its own pace in and out; a page that opens in it starts covered. */
function easer(inS: number, outS: number): (target: boolean, now: number) => number {
  let amount = -1;
  let lastAt = 0;
  return (target, now) => {
    const to = target ? 1 : 0;
    const dt = Math.min(0.1, (now - lastAt) / 1000);
    lastAt = now;
    // The first call snaps to its target: a page that opens mid-snow starts there, not from bare ground.
    amount = amount < 0 ? to : amount + clamp(to - amount, -dt / outS, dt / inS);
    return amount;
  };
}

const snowEase = easer(SETTLE_S, MELT_S);
// The pond ices over in half a minute and thaws in a minute.
const iceEase = easer(30, 60);

/** How snowy the town is, 0..1: eases in while snow falls (or in winter), melts away slowly after. */
export const snowAmount = (now: number): number => snowEase(snowCover(weatherNow(), skyNow()), now);

/** How iced over the pond is, 0..1: freezes while it's below 0 °C, thaws after. */
export const iceAmount = (now: number): number => iceEase(iceOver(weatherNow()), now);

const key = (r: number, g: number, b: number) => (r << 16) | (g << 8) | b;

const WATER = new Set([C.water, C.waterDark, C.waterLight, C.foam].map((h) => key(...rgbOf(h))));
/** Palette colour to its snowy replacement: blue-white lawns, paths trodden to brown slush, stone dusted. */
const GROUND = new Map<number, [number, number, number]>(
  (
    [
      [C.grass, [199, 214, 232]],
      [C.grassDark, [174, 192, 215]],
      [C.grassLight, [222, 233, 245]],
      [C.path, [166, 161, 160]],
      [C.pathDark, [140, 134, 135]],
      [C.pathLight, [188, 186, 190]],
      [C.plaza, [181, 182, 190]],
      [C.plazaDark, [146, 147, 157]],
      [C.plazaLight, [207, 212, 224]],
      [C.water, [152, 194, 222]],
      [C.waterDark, [126, 172, 207]],
      [C.waterLight, [188, 220, 238]],
      [C.foam, [218, 235, 247]],
      [C.flowerRed, [199, 214, 232]],
      [C.flowerYellow, [199, 214, 232]],
      [C.flowerWhite, [199, 214, 232]],
      // The roads are ploughed to slush, the pavements swept, the quay and the beach left as they fell. The sea is salt.
      [C.road, [124, 126, 140]],
      [C.roadDark, [110, 112, 126]],
      [C.roadLight, [156, 160, 174]],
      [C.roadPaint, [206, 212, 222]],
      [C.paving, [196, 203, 215]],
      [C.pavingDark, [161, 169, 185]],
      [C.pavingLight, [218, 226, 237]],
      [C.cobble, [186, 193, 206]],
      [C.cobbleDark, [143, 148, 162]],
      [C.cobbleLight, [208, 215, 227]],
      [C.cobbleWarm, [192, 196, 206]],
      [C.slab, [203, 210, 221]],
      [C.plank, [198, 202, 212]],
      [C.plankDark, [134, 120, 116]],
      [C.plankLight, [217, 224, 234]],
      [C.sand, [221, 226, 233]],
      [C.sandDark, [201, 207, 217]],
      [C.sandLight, [236, 241, 247]],
      [C.sandWet, [188, 178, 160]],
    ] as const
  ).map(([hex, to]) => [key(...rgbOf(hex)), [...to] as [number, number, number]]),
);
const SNOW_TOP: [number, number, number][] = [
  [226, 235, 246],
  [204, 218, 236],
  [182, 198, 222],
  [166, 183, 210],
];
/** Outline ink: a pixel this dark (by luma) is the outline of a cap or a tree. */
const dark = (r: number, g: number, b: number) => r * 0.3 + g * 0.59 + b * 0.11 < 62;
/** A green that clearly leads red and blue: the tree's canopy, not the ground. */
const leafy = (r: number, g: number, b: number) => g > r + 12 && g > b + 12;

/** Ice colour for a water pixel: a white rim, glare streaks, a few cracks, else pale ice. */
function iceColor(rim: boolean, glare: boolean, crack: boolean): [number, number, number] {
  if (rim) return [236, 246, 252];
  if (glare) return [234, 245, 252];
  if (crack) return [158, 194, 220];
  return [192, 224, 240];
}

const twins = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
const iced = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/**
 * The pond of the town's baked ground iced over, and nothing else (the rest is see-through): pale ice, a white rim,
 * streaks of glare and a few cracks.
 */
export function iceLayer(ground: HTMLCanvasElement): HTMLCanvasElement {
  const hit = iced.get(ground);
  if (hit) return hit;
  const w = ground.width;
  const h = ground.height;
  const was = ground.getContext("2d")!.getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const g = out.getContext("2d")!;
  const img = g.createImageData(w, h);
  const d = img.data;
  const waterAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const i = (y * w + x) * 4;
    return WATER.has(key(was[i]!, was[i + 1]!, was[i + 2]!));
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!waterAt(x, y)) continue;
      const rim = !(waterAt(x - 1, y) && waterAt(x + 1, y) && waterAt(x, y - 1) && waterAt(x, y + 1));
      // Glare: diagonal bands two pixels wide, 13 apart, thinned out by a hash. Cracks: about 2.5% of the pixels.
      const glare = (x + y) % 13 < 2 && hash(Math.floor((x - y) / 9), 0, 51) < 0.5;
      const crack = hash(x, y, 52) < 0.025;
      const c = iceColor(rim, glare, crack);
      const i = (y * w + x) * 4;
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  iced.set(ground, out);
  return out;
}

/**
 * The snowy twin of a baked canvas: `ground` for the town's opaque ground, else a sprite (caps and dust). `plain` is
 * the canvas in the town's own palette, when `src` is its season's twin: what is grass, path or pond is read there.
 * `dust` is the share of a sprite's leaves the snow takes; 0 where what is green is paint.
 */
function bake(
  src: HTMLCanvasElement,
  ground: boolean,
  plain: HTMLCanvasElement,
  dust: number,
): HTMLCanvasElement {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const g = out.getContext("2d")!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  const w = src.width;
  const h = src.height;
  const was = Uint8ClampedArray.from(d);
  const palette =
    plain === src ? was : plain.getContext("2d")!.getImageData(0, 0, plain.width, plain.height).data;
  const solid = (x: number, y: number) => y >= 0 && was[(y * w + x) * 4 + 3]! >= 200;
  const put = (x: number, y: number, c: readonly [number, number, number]) => {
    const i = (y * w + x) * 4;
    d[i] = c[0];
    d[i + 1] = c[1];
    d[i + 2] = c[2];
  };
  const waterAt = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return true;
    const i = (y * w + x) * 4;
    return WATER.has(key(palette[i]!, palette[i + 1]!, palette[i + 2]!));
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (was[i + 3]! < 200) continue;
      const k = key(palette[i]!, palette[i + 1]!, palette[i + 2]!);
      const to = GROUND.get(k);
      if (to) {
        // The pond's rim is white; a few pixels of the ground are speckled.
        const rim =
          WATER.has(k) && !(waterAt(x - 1, y) && waterAt(x + 1, y) && waterAt(x, y - 1) && waterAt(x, y + 1));
        const speckled = hash(x, y, 41) < 0.05 && !WATER.has(k);
        if (rim) put(x, y, [214, 230, 243]);
        else if (speckled) put(x, y, [184, 199, 220]);
        else put(x, y, to);
      } else if (!ground && leafy(was[i]!, was[i + 1]!, was[i + 2]!) && hash(x, y, 43) < dust) {
        put(x, y, [196, 213, 232]); // dusted canopy
      } else if (!ground && roofColours.has(k)) {
        // On a roof it lies in patches, with the courses showing through.
        if (hash(x >> 2, y >> 1, 44) * 0.7 + hash(x, y, 45) * 0.3 < 0.62)
          put(x, y, y % 4 === 3 ? [186, 201, 223] : [216, 227, 241]);
      }
    }
  }

  if (!ground) {
    // Caps: wherever a column's solid pixels start (below open air), the first rows turn to snow,
    // after the outline.
    const roof = h > 60 ? 1 : 0;
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        if (!solid(x, y) || solid(x, y - 1)) continue;
        let yy = y;
        const ink = (yy: number) => {
          const i = (yy * w + x) * 4;
          return dark(was[i]!, was[i + 1]!, was[i + 2]!);
        };
        if (ink(yy)) {
          yy++;
          if (!solid(x, yy)) continue;
        }
        // Two rows of snow, one more on a tall sprite, and a few columns one more or one fewer by hash.
        const depth = 2 + roof + (hash(x, y, 47) < 0.3 ? 1 : 0) - (hash(x, y, 48) > 0.85 ? 1 : 0);
        for (let k = 0; k < depth && solid(x, yy + k) && !ink(yy + k); k++) {
          put(x, yy + k, SNOW_TOP[Math.min(k, SNOW_TOP.length - 1)]!);
        }
      }
    }
  }
  g.putImageData(img, 0, 0);
  return out;
}

/**
 * What to draw for `src` at snow `amount`: the plain canvas, its snowy twin, or both with the twin's alpha
 * while the snow is settling or melting. `plain` is `src` before the season painted it (`seasons.ts`), and `dust` how
 * much of what is green in a sprite is dusted white: all but a little of a tall one, unless told.
 */
export function snowLayers(
  src: HTMLCanvasElement,
  amount: number,
  ground: boolean,
  plain: HTMLCanvasElement,
  dust = src.height > 60 ? 0.88 : 0.3,
): readonly (readonly [HTMLCanvasElement, number])[] {
  // Under 1% is bare ground, and over 99% is all snow: then only one canvas is drawn.
  if (amount < 0.01) return [[src, 1]];
  let twin = twins.get(src);
  if (!twin) {
    twin = bake(src, ground, plain, dust);
    twins.set(src, twin);
  }
  return amount > 0.99
    ? [[twin, 1]]
    : [
        [src, 1],
        [twin, amount],
      ];
}
