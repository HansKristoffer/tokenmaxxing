/**
 * A car as pixel art, from its side or from above: what the garage shows on the Low tier, which loads no 3D, and in
 * the moment before a model's own picture is there. Drawn by the catalogue's sizes and build, in the car's paint; what
 * goes on two wheels is the town's own drawing of it, from closer by.
 */
import { type CarBuild, type CarModel, onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import { bikePlan } from "../../art/bikes2d.ts";
import { shade } from "./townmap.ts";

/** Pixels to a tile. */
const SCALE = 28;
const INK = "#1f1b27";
const GLASS = "#8fb9d2";
const TYRE = "#2b2933";
const HUB = "#c9ccd4";
const LAMP = "#fff1bd";
const TAIL = "#c22c24";

type OnFour = Exclude<CarBuild, "bicycle" | "moped" | "motorcycle">;
/** The glasshouse, shares of the length from the tail: base and roof at the back, roof and base at the front. */
const CABIN: Record<OnFour, readonly [number, number, number, number]> = {
  sedan: [0.14, 0.27, 0.58, 0.74],
  hatch: [0.02, 0.12, 0.54, 0.7],
  estate: [0.02, 0.06, 0.56, 0.7],
  offroad: [0.02, 0.03, 0.6, 0.66],
  coupe: [0.08, 0.32, 0.5, 0.66],
  wedge: [0.16, 0.36, 0.48, 0.76],
  van: [0.02, 0.03, 0.78, 0.92],
  limo: [0.09, 0.18, 0.62, 0.74],
};
/** The waistline, a share of the height; a wedge falls away to its nose from there. */
const WAIST: Partial<Record<CarBuild, number>> = { van: 0.5, offroad: 0.58, wedge: 0.68 };
const POSTS: Partial<Record<CarBuild, number>> = { coupe: 1, wedge: 1, limo: 4, estate: 3, van: 3 };

const pictures = new Map<string, HTMLCanvasElement>();

export function flatCar(m: CarModel, paint: number, isAbove = false): HTMLCanvasElement {
  const key = `${m.id}:${paint}:${isAbove}`;
  let c = pictures.get(key);
  if (c) return c;
  const color = (PAINTS[paint] ?? PAINTS[0]).colour;
  if (onTwoWheels(m)) {
    c = bikePlan(m, color, SCALE, isAbove);
    pictures.set(key, c);
    return c;
  }
  c = document.createElement("canvas");
  c.width = Math.round((isAbove ? m.width : m.length) * SCALE) + 4;
  c.height = Math.round((isAbove ? m.length : m.height) * SCALE) + 4;
  const g = c.getContext("2d");
  if (g) (isAbove ? fromAbove : fromSide)(g, m, color);
  pictures.set(key, c);
  return c;
}

/** One column of it at a time, nose to the right. */
function fromSide(g: CanvasRenderingContext2D, m: CarModel, color: string): void {
  const [w, h] = [Math.round(m.length * SCALE), Math.round(m.height * SCALE)];
  const [back, roof0, roof1, front] = CABIN[m.build as OnFour];
  const waist = WAIST[m.build] ?? 0.62;
  const wheel = m.build === "offroad" || m.build === "van" ? 7 : 6;
  const ground = 2 + h;
  const sill = ground - 4;
  const put = (c: string, x: number, y: number, pw = 1, ph = 1) => {
    g.fillStyle = c;
    g.fillRect(x, y, pw, ph);
  };
  const dark = shade(color, 0.78);
  const posts = POSTS[m.build] ?? 2;
  for (let i = 0; i < w; i++) {
    const u = (i + 0.5) / w;
    // The nose dips a little on every car, and all the way down on a wedge.
    const dip = m.build === "wedge" ? Math.max(0, (u - 0.6) * 0.95) : Math.max(0, (u - 0.8) * 0.45);
    const top = ground - Math.round(h * (waist - dip));
    let rise = 1;
    if (u <= back || u >= front) rise = 0;
    else if (u < roof0) rise = (u - back) / (roof0 - back);
    else if (u > roof1) rise = (front - u) / (front - roof1);
    const cap = rise > 0 ? ground - Math.round(h * (waist + (1 - waist) * rise)) : top;
    if (cap < top) {
      put(GLASS, 2 + i, cap, 1, top - cap);
      put(color, 2 + i, cap, 1, 2);
      // The posts between its windows, and the one behind the last.
      const k = ((u - roof0) / (front - roof0)) * posts;
      const isPost = Math.abs(k - Math.round(k)) * (front - roof0) * w < posts;
      if (u > back + 0.02 && (isPost || u < roof0 - 0.02)) put(color, 2 + i, cap, 1, top - cap);
    }
    put(color, 2 + i, top, 1, sill - top);
    put(dark, 2 + i, sill - 3, 1, 3);
    put(INK, 2 + i, cap - 1);
    put(INK, 2 + i, sill);
  }
  const tail = ground - Math.round(h * waist);
  put(INK, 1, tail, 1, sill - tail + 1);
  put(INK, 2 + w, sill - 8, 1, 9);
  put(LAMP, w - 1, sill - 8, 3, 3);
  put(TAIL, 2, sill - 9, 2, 4);
  for (const u of [0.2, 0.8]) {
    const [cx, cy] = [2 + Math.round(w * u), ground - wheel];
    for (let y = -wheel; y <= wheel; y++) {
      const half = Math.round(Math.sqrt(wheel * wheel - y * y + 1));
      put(TYRE, cx - half, cy + y, half * 2);
    }
    put(HUB, cx - 3, cy - 3, 6, 6);
  }
}

/** Nose up, as it stands in its bay. */
function fromAbove(g: CanvasRenderingContext2D, m: CarModel, color: string): void {
  const [w, h] = [Math.round(m.width * SCALE), Math.round(m.length * SCALE)];
  const [back, roof0, roof1, front] = CABIN[m.build as OnFour];
  const row = (u: number) => 2 + Math.round(h * (1 - u));
  const put = (c: string, x: number, y: number, pw: number, ph: number) => {
    g.fillStyle = c;
    g.fillRect(x, y, pw, ph);
  };
  put(INK, 3, 1, w - 2, h + 2);
  put(INK, 1, 3, w + 2, h - 2);
  put(color, 3, 2, w - 2, h);
  put(color, 2, 3, w, h - 2);
  // The glass all round, the roof on it, and the frame down either side.
  put(GLASS, 5, row(front), w - 6, row(back) - row(front));
  put(shade(color, 1.06), 5, row(roof1), w - 6, row(roof0) - row(roof1));
  for (const x of [4, w - 1]) put(INK, x, row(front), 1, row(back) - row(front));
  for (const x of [4, w - 6]) {
    put(LAMP, x, 2, 6, 1);
    put(TAIL, x, 1 + h, 6, 1);
  }
}
