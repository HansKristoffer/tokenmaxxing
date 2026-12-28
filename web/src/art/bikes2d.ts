/**
 * Bycykler and motorcycles on the 2D tier. They are drawn as the cars are (`cars2d.ts`), in layers turned and stacked
 * from the wheels up, but a spoke is thinner than a car's little blocks: so these are drawn up in a few tubes and
 * plates, and every pixel asks which of them it meets first on its way down. That also lets them lean, and rear.
 */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import {
  ABOVE,
  AWAY,
  BRAKE,
  BYBIL,
  type CarLook,
  type CarPixels,
  type CarSprite,
  CHROME,
  LAMP,
  type Lamps,
  TAIL,
  TURNS,
  turnOf,
} from "./car-inks.ts";
import type { P2 } from "./car-lines.ts";
import { C, shade } from "./palette.ts";
import { bake } from "./pixels.ts";

/** How far up the picture a pixel of height goes: more than a car's, or the wheels came out flat. */
const RISE = 0.92;
/** And a pixel of ground: less than a car's, or somebody coming down the picture sat on a broomstick. */
const DEEP = 0.8;
/** How much of its width there is to see from the side, where it would only make it thick. */
const SLIM = 0.4;
/** The layers are this far apart, pixels; and no piece reaches further out than this. */
const LAYER = 0.5;
const WIDEST = 3.8;

const TYRE = "#24202b";
const SPOKES = "rgba(222, 228, 234, 0.26)";
const ALLOY = "#a3acb4";
const ENGINE = "#6f7780";
const BLACK = "#33303b";
const LEATHER = "#7a4a2c";
const CREAM = "#f4efe2";
const SCREEN = "#a9d3e6";

/** What a colour below may be: one of its own, the paint, a darker shade of it, or what the mudguards are in. */
type Ink = string | "paint" | "dark" | "guard" | "tail";

/**
 * A piece of it, seen from the side: pixels forward of its middle and up from the road, as thick as `half` either side,
 * from `from` out where there is one on both sides and nothing between.
 */
interface Piece {
  ink: Ink;
  half: number;
  from: number;
  /** There on its right side only. */
  isRight?: boolean;
  holds: (u: number, h: number) => boolean;
}
const onRight = (p: Piece): Piece => ({ ...p, isRight: true });
const piece = (ink: Ink, half: number | P2, holds: Piece["holds"]): Piece => {
  const [from, to] = typeof half === "number" ? [-1, half] : half;
  return { ink, half: to, from, holds };
};
/** From one point to another, as thick as twice `r`: thinner than `THIN` it would come and go as it turns. */
const THIN = 0.65;
const tube = (ink: Ink, a: P2, b: P2, r = THIN, half: number | P2 = 0.55): Piece => {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const long = dx * dx + dy * dy || 1;
  return piece(ink, half, (u, h) => {
    const t = Math.max(0, Math.min(1, ((u - a[0]) * dx + (h - a[1]) * dy) / long));
    return Math.hypot(u - a[0] - t * dx, h - a[1] - t * dy) <= r;
  });
};
const box = (ink: Ink, [u0, u1]: P2, [h0, h1]: P2, half: number | P2): Piece =>
  piece(ink, half, (u, h) => u >= u0 && u < u1 && h >= h0 && h < h1);
/** A plate cut to a shape. */
const plate = (ink: Ink, shape: readonly P2[], half: number | P2): Piece =>
  piece(ink, half, (u, h) => {
    let odd = false;
    for (let i = 0; i < shape.length; i++) {
      const [[ax, ay], [bx, by]] = [shape[i]!, shape[(i + 1) % shape.length]!];
      if (ay > h !== by > h && u < ax + ((h - ay) / (by - ay)) * (bx - ax)) odd = !odd;
    }
    return odd;
  });
/** What of a wheel standing on the road is further out than `inner`. */
const ring = (ink: Ink, hub: number, r: number, inner: number, half: number): Piece =>
  piece(ink, half, (u, h) => {
    const d = Math.hypot(u - hub, h - r);
    return d <= r && d > inner;
  });

interface Bike {
  /** Its hubs, forward of the middle: it rears about the first. */
  hubs: P2;
  pieces: readonly Piece[];
  /** Where whoever rides it sits, and whoever is behind. */
  seats: readonly [P2, P2];
  /** What is ahead of this is ahead of the driver: bars, lamp, fairing. */
  ahead: number;
  head: P2;
  tail: P2;
}

/** A wheel: tyre, and spokes one sees the road through or a solid rim. */
const wheel = (u: number, r: number, tyre: number, half: number, inside: Ink): Piece[] => [
  ring(inside, u, r, -1, half * 0.7),
  ring(TYRE, u, r, r - tyre, half),
  box(ALLOY, [u - 0.6, u + 0.6], [r - 0.6, r + 0.6], half),
];

// prettier-ignore
const BIKES: Record<string, Bike> = {
  bycykel: {
    hubs: [-5.9, 5.9], ahead: 2.4,
    seats: [[-1.7, 7.8], [-7.4, 7.6]], head: [6, 8.6], tail: [-9.4, 6.4],
    pieces: [
      ...wheel(-5.9, 3.7, 1.05, 0.4, SPOKES),
      ...wheel(5.9, 3.7, 1.05, 0.4, SPOKES),
      tube("paint", [-0.3, 3.4], [-2.2, 7.8]),
      tube("paint", [4.2, 7.6], [1.6, 4], 0.8, 0.6),
      tube("paint", [1.6, 4], [-0.3, 3.4], 0.8, 0.6),
      tube("paint", [4.1, 8.8], [5.8, 3.9]),
      tube("guard", [-9.5, 5.4], [-7.6, 7.6], 0.6, 0.6),
      tube("guard", [-7.6, 7.6], [-4.4, 7.6], 0.6, 0.6),
      tube("guard", [4.6, 7.6], [7.4, 7.6], 0.6, 0.6),
      tube("guard", [7.4, 7.6], [9.2, 5.6], 0.6, 0.6),
      box(TYRE, [-9.2, -3.8], [8.9, 9.5], 1.1),
      box(LEATHER, [-3.7, -0.6], [8.2, 9.3], 1.3),
      tube(CHROME, [4.1, 8.8], [3.6, 10.6]),
      box(CHROME, [2.6, 3.9], [10.2, 11.3], 3.2),
      box(LEATHER, [2, 3], [10.2, 11.3], [2.2, 3.4]),
      box(LAMP, [5, 6.2], [8.8, 10], 0.6),
      box("tail", [-9.9, -8.8], [6.8, 8], 0.6),
    ],
  },
  maxxi: {
    hubs: [-6.3, 6.3], ahead: 2.6,
    seats: [[-1.9, 8], [-7.4, 8]], head: [6.2, 9], tail: [-9.4, 7],
    pieces: [
      ...wheel(-6.3, 3.6, 1.05, 0.45, SPOKES),
      ...wheel(6.3, 3.6, 1.05, 0.45, SPOKES),
      box(ENGINE, [-2, 1.2], [1.6, 4], 1.3),
      onRight(tube(CHROME, [0.2, 1.8], [-8, 2.2], 0.65, [0.7, 1.7])),
      plate("paint", [[4.6, 8.8], [3.4, 8.8], [0.2, 5.6], [-3.4, 7.9], [-8.4, 7.9], [-8, 6.6], [-3.4, 5.6], [-1.6, 3.8], [1.2, 3.8]], 1.1),
      tube(CHROME, [4.6, 9.2], [6.2, 3.8]),
      tube("paint", [4.9, 7.4], [8.8, 6], 0.65, 0.8),
      box(BLACK, [-7.4, -0.8], [8, 9.5], 1.4),
      tube(CHROME, [4.4, 9], [3.6, 10.8]),
      box(CHROME, [2.6, 3.9], [10.2, 11.3], 3.3),
      box(BLACK, [2, 3], [10.2, 11.3], [2.2, 3.4]),
      box(LAMP, [5.2, 6.6], [8.4, 10], 0.9),
      box("tail", [-9.9, -8.7], [6.6, 8], 0.8),
    ],
  },
  commando: {
    hubs: [-7.6, 7.6], ahead: 3.6,
    seats: [[-2.6, 7.6], [-8.2, 8.2]], head: [7, 9], tail: [-10, 7.6],
    pieces: [
      ...wheel(-7.6, 3.7, 1.3, 1.05, SPOKES),
      ...wheel(7.6, 3.7, 1.3, 1.05, SPOKES),
      box(ENGINE, [-2.8, 3], [1.8, 6.6], 1.2),
      box(ALLOY, [-0.4, 2.4], [3.6, 6.6], 1.4),
      tube(CHROME, [2.8, 4.4], [1.4, 1.7], 0.65, [1.1, 1.8]),
      tube(CHROME, [1.4, 1.7], [-7.4, 2.2], 0.65, [1.2, 1.9]),
      tube(CHROME, [4.8, 9.4], [7.5, 3.8], 0.65, 1),
      plate("paint", [[-2.4, 6.8], [-1.8, 8.8], [0.6, 10], [4, 9.6], [4.4, 7.6], [3.2, 6.8]], 1.8),
      box(CREAM, [-1.4, 4], [7.7, 8.7], [1.2, 1.8]),
      box(BLACK, [-7.2, -1.8], [7.4, 8.7], 1.5),
      plate("paint", [[-6.6, 7.6], [-6.6, 9.8], [-8, 9.8], [-10.4, 8], [-9.6, 7.2]], 1.4),
      box(BLACK, [3.8, 5], [9.6, 10.8], 3.7),
      box(CHROME, [5.2, 6.4], [7.8, 10.2], 1.2),
      box(LAMP, [6.2, 7.2], [7.8, 10.2], 1.2),
      box("tail", [-11, -9.6], [6.4, 7.8], 0.8),
    ],
  },
  r1: {
    hubs: [-7.6, 7.7], ahead: 3.4,
    seats: [[-2, 8], [-7.8, 9.6]], head: [9.4, 8], tail: [-10.8, 10.4],
    pieces: [
      ring("paint", -7.6, 3.7, -1, 0.9),
      ring(TYRE, -7.6, 3.7, 2.2, 1.3),
      box(TYRE, [-8.5, -6.7], [2.8, 4.6], 1),
      ring("paint", 7.7, 3.7, -1, 0.7),
      ring(TYRE, 7.7, 3.7, 2.2, 1.05),
      box(TYRE, [6.8, 8.6], [2.8, 4.6], 0.8),
      box(BLACK, [-6, 2], [3, 8], 1),
      onRight(tube(ALLOY, [-3.4, 2.4], [-7.6, 5], 0.8, [1.2, 2.2])),
      tube(BLACK, [5.2, 8.6], [7.7, 3.8], 0.65, 1),
      plate("paint", [[10, 7.4], [9.2, 9], [6.4, 10.8], [3, 9.8], [1.8, 7.2], [-3.2, 3.8], [-2.4, 1.6], [2.4, 1.4], [4, 4.6], [5.6, 6.6]], 1.9),
      plate(BLACK, [[4.6, 7.6], [2.8, 7.4], [0.4, 4.4], [2, 3.4]], [1.2, 2]),
      plate("paint", [[-2.2, 7.6], [-1.6, 9.6], [1, 10.8], [3.6, 10], [3.8, 7.6]], 1.7),
      box(BLACK, [-6, -1.6], [7.4, 9], 1.4),
      plate("paint", [[-4.8, 7.6], [-5.6, 10], [-10.8, 11.2], [-11.2, 10], [-7.4, 7.8]], 1.3),
      box(BLACK, [3.4, 4.6], [9.4, 10.6], 3.7),
      plate(SCREEN, [[8.4, 9.4], [6, 12.2], [4.6, 11.8], [5.6, 10]], 1.5),
      box(LAMP, [8.8, 10], [7.2, 8.6], [0.4, 1.8]),
      box("tail", [-11.4, -10], [9.8, 11.2], 1.1),
    ],
  },
};
const bikeOf = (model: CarModel): Bike => BIKES[model.id] ?? BIKES.bycykel!;

// MARK: how it is held

/** On its stand it leans on the left leg. */
const ON_STAND = -0.16;
/** Leans and wheelies go in steps, radians, so that there are only so many sprites of one. */
const LEAN_STEP = 0.18;
const MOST_LEAN = 3;
/** What is left of a lean from the side: all of it, and it lay down on the road. */
const LEAN_ASIDE = 0.4;
const REAR_STEP = 0.12;
const MOST_REAR = 3;

interface Held {
  lean: number;
  rear: number;
}
function heldAs({ lean = 0, dive = 0, ridden = false }: CarLook, turn: number): Held {
  if (!ridden) return { lean: ON_STAND, rear: 0 };
  const steps = (v: number, step: number, most: number) =>
    Math.max(-most, Math.min(most, Math.round(v / step))) * step;
  const seen = LEAN_ASIDE + (1 - LEAN_ASIDE) * Math.abs(Math.sin((turn / TURNS) * Math.PI * 2));
  return {
    lean: steps(lean, LEAN_STEP, MOST_LEAN) * seen,
    rear: Math.max(0, steps(-dive, REAR_STEP, MOST_REAR)),
  };
}

/** Where a point of it is on the picture, from its middle on the ground: `u` forward, `h` up. */
function spotOn(model: CarModel, a: number, look: CarLook, [u, h]: P2): P2 {
  const { lean, rear } = heldAs(look, turnOf(a));
  const [back] = bikeOf(model).hubs;
  const turn = (turnOf(a) / TURNS) * Math.PI * 2;
  const along = back + (u - back) * Math.cos(rear) - h * Math.sin(rear);
  const up = (u - back) * Math.sin(rear) + h * Math.cos(rear);
  const [out, high] = [up * Math.sin(lean), up * Math.cos(lean)];
  return [
    along * Math.cos(turn) - out * Math.sin(turn),
    (along * Math.sin(turn) + out * Math.cos(turn)) * DEEP - high * RISE,
  ];
}

// MARK: the sprite

/** The lines in it that are dark already, and need no ink round them. */
const BARE = new Set([TYRE, SPOKES]);

/** What there is of it at a point: the piece put on last. */
function pieceAt(pieces: readonly Piece[], u: number, side: number, h: number): Piece | undefined {
  const w = Math.abs(side);
  for (let i = pieces.length - 1; i >= 0; i--) {
    const p = pieces[i]!;
    if (w <= p.half && w > p.from && !(p.isRight && side < 0) && p.holds(u, h)) return p;
  }
  return undefined;
}

const inksOf = (paint: string, look: CarLook): Record<string, string> => ({
  paint,
  dark: shade(paint, -0.25),
  guard: look.town ? BYBIL : paint,
  tail: look.brake ? BRAKE : TAIL,
});

/** The pixels of one pointing `turn` of `TURNS` round; `isAhead`, only what is in front of whoever rides it. */
export function bikePixels(
  model: CarModel,
  paint: string,
  turn: number,
  look: CarLook = {},
  isAhead = false,
): CarPixels {
  const { pieces, hubs, ahead } = bikeOf(model);
  const { lean, rear } = heldAs(look, turn);
  const a = (turn / TURNS) * Math.PI * 2;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const [cosL, sinL] = [Math.cos(lean), Math.sin(lean)];
  const [cosR, sinR] = [Math.cos(rear), Math.sin(rear)];
  const long = model.length * TILE;
  const tall = model.height * TILE + 1 + long * sinR;
  // An odd number across: the wheels are in the middle of a pixel, and one wide from the front.
  const half = Math.ceil(long / 2) + 4;
  const size = half * 2 + 1;
  const up = Math.ceil(tall * RISE);
  const rows = Array.from({ length: size + up }, () => new Array<string>(size).fill(""));
  const inks = inksOf(paint, look);
  const slim = SLIM + (1 - SLIM) * Math.abs(sin);
  // Never thinner than the pixels and the layers are apart, or it had gaps in it.
  const least = Math.max(0.52 * Math.abs(sin), 0.31 * Math.abs(cos));
  const at = (gx: number, down: number, h: number): [Piece | undefined, number, number] => {
    const gy = down / DEEP;
    const across = gy * cos - gx * sin;
    const side = across * cosL - h * sinL;
    const w = Math.abs(side) < least ? 0 : side / slim;
    const y = across * sinL + h * cosL;
    const along = gx * cos + gy * sin - hubs[0];
    const u = hubs[0] + along * cosR + y * sinR;
    return [pieceAt(pieces, u, w, y * cosR - along * sinR), u, w];
  };
  // How far aside of it a point is changes this much from layer to layer: most of them needn't be asked.
  const slope = ((RISE / DEEP) * cos * cosL - sinL) * LAYER;
  const layers = Math.ceil(tall / LAYER);
  for (const [sy, row] of rows.entries())
    for (let sx = 0; sx < size; sx++) {
      const gx = sx - half;
      const y = sy - up - half;
      const foot = ((y / DEEP) * cos - gx * sin) * cosL;
      const [from, to] =
        Math.abs(slope) < 1e-6
          ? [0, Math.abs(foot) > WIDEST * slim ? -1 : layers]
          : [
              (-Math.sign(slope) * WIDEST * slim - foot) / slope,
              (Math.sign(slope) * WIDEST * slim - foot) / slope,
            ];
      // From the top down: what is higher is nearer.
      for (let i = Math.min(layers, Math.floor(to)); i > 0 && i >= from; i--) {
        const h = i * LAYER;
        const [hit, u, w] = at(gx, y + h * RISE, h);
        if (!hit) continue;
        if (isAhead && u < ahead) break;
        const plain = inks[hit.ink] ?? hit.ink;
        const isFlat = hit.half < 1 || BARE.has(plain) || hit.ink === "tail" || plain === LAMP;
        let by = 0;
        if (!isFlat && !at(gx, y + h * RISE, h + 1)[0]) by = ABOVE;
        else if (!isFlat && -sin * Math.sign(w) < -0.3) by = AWAY;
        row[sx] = by ? shade(plain, by) : plain;
        break;
      }
    }
  return { size, rows, y: up + half + 0.5 };
}

/** `rows` on a canvas with ink round them, and shade on the ground where there is nothing. */
function inked(rows: readonly string[][], isShade?: (x: number, y: number) => boolean): HTMLCanvasElement {
  const wants = (x: number, y: number): boolean => {
    const c = rows[y]?.[x];
    return !!c && !BARE.has(c);
  };
  return bake(rows[0]!.length, rows.length, (p) => {
    rows.forEach((row, y) => {
      row.forEach((color, x) => {
        if (color) p.px(x, y, color);
        else if (wants(x - 1, y) || wants(x + 1, y) || wants(x, y - 1) || wants(x, y + 1)) p.px(x, y, C.ink);
        else if (isShade?.(x, y)) p.px(x, y, C.shadow);
      });
    });
  });
}

const sprites = new Map<string, CarSprite>();
/** Half the width of its shadow. */
const SHADE = 1.7;
/** The most sprites kept: one weaving about at speed has a handful for each of `TURNS`. */
const KEPT = 700;

/** One pointing along `a`, held as `look` says; `isAhead`, the part of it that goes over whoever rides it. */
export function bikeSprite(
  model: CarModel,
  paint: string,
  a: number,
  look: CarLook = {},
  isAhead = false,
): CarSprite {
  const turn = turnOf(a);
  const { lean, rear } = heldAs(look, turn);
  const key = `${model.id}.${paint}.${turn}.${lean}.${rear}.${look.town ? 1 : 0}${look.brake ? 1 : 0}${isAhead ? 1 : 0}`;
  let s = sprites.get(key);
  if (s) return s;
  if (sprites.size >= KEPT) sprites.delete(sprites.keys().next().value!);
  const { size, rows, y } = bikePixels(model, paint, turn, look, isAhead);
  const [cos, sin] = [Math.cos((turn / TURNS) * Math.PI * 2), Math.sin((turn / TURNS) * Math.PI * 2)];
  const [mid, reach] = [(size - 1) / 2, (model.length * TILE) / 2];
  /** A thin one, a pixel off to where the sun is not. */
  const isShade = (px: number, py: number): boolean => {
    if (isAhead) return false;
    const [gx, gy] = [px - mid + 1, (py + 0.5 - y - 1) / DEEP];
    return Math.abs(gx * cos + gy * sin) < reach && Math.abs(gy * cos - gx * sin) < SHADE;
  };
  const canvas = inked(rows, isShade);
  s = { canvas, x: size / 2, y };
  sprites.set(key, s);
  return s;
}

/** Its lamps, for the light round them at night: one and one. */
export function bikeLamps(model: CarModel, a: number): Lamps {
  const { head, tail } = bikeOf(model);
  const look = { ridden: true };
  return { head: [spotOn(model, a, look, head)], tail: [spotOn(model, a, look, tail)] };
}

/** Where whoever has a seat on it sits, from its middle on the ground: the driver's, or the one behind. */
export const bikeSeat = (model: CarModel, a: number, look: CarLook, seat: number): P2 =>
  spotOn(model, a, look, bikeOf(model).seats[seat === 0 ? 0 : 1]);

/** Room round a flat one for the ink. */
const EDGE = 2;

/** One drawn flat, for the garage: straight from its right side, or from above with its nose up; pixels to a tile. */
export function bikePlan(
  model: CarModel,
  paint: string,
  perTile: number,
  isAbove: boolean,
): HTMLCanvasElement {
  const { pieces } = bikeOf(model);
  const inks = inksOf(paint, {});
  const k = perTile / TILE;
  const [long, wide, tall] = [model.length, model.width, model.height].map((v) => Math.round(v * perTile));
  const [w, h] = isAbove ? [wide!, long!] : [long!, tall!];
  // The way one looks at it: the first piece met on the way in.
  const met = (x: number, y: number): [Piece | undefined, isEdge: boolean] => {
    for (let d = isAbove ? model.height * TILE + 1 : WIDEST; d > -0.1; d -= LAYER) {
      const p = isAbove
        ? pieceAt(pieces, (h / 2 - y) / k, (x - w / 2) / k, d)
        : pieceAt(pieces, (x - w / 2) / k, d, (h - y) / k);
      if (p) return [p, !isAbove && !pieceAt(pieces, (x - w / 2) / k, d, (h - y) / k + 1.2)];
    }
    return [undefined, false];
  };
  const rows = Array.from({ length: h + EDGE * 2 }, (_, y) =>
    Array.from({ length: w + EDGE * 2 }, (_, x) => {
      const [p, isEdge] = met(x + 0.5 - EDGE, y + 0.5 - EDGE);
      const plain = p ? (inks[p.ink] ?? p.ink) : "";
      return isEdge && !BARE.has(plain) && plain !== LAMP ? shade(plain, ABOVE) : plain;
    }),
  );
  return inked(rows);
}
