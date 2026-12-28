/**
 * The cars on the 2D tier. A car points anywhere, so there is no one sprite to draw: each model is cut into a stack of
 * flat layers a pixel high, from the lines the 3D one is built on (`car-lines.ts`), and a sprite is that stack turned and
 * drawn from the wheels up, every layer a little higher on the picture than the one under it.
 */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { along, at, CAR_LINES, type CarLines, type P2, windowsOf } from "./car-lines.ts";
import { C, shade } from "./palette.ts";
import { bake } from "./pixels.ts";

/** How many ways a car can point. */
export const TURNS = 32;
/** How far up the picture a pixel of height goes: they are looked down on, more than people are. */
const RISE = 0.75;

const CREAM = "#f4efe2";
const CHROME = "#cdd5da";
const TRIM = "#3a3943";
const LAMP = "#fff3cf";
const TAIL = "#a3251f";
const BRAKE = "#ff4a34";
const GLASS = "#3f5b70";
const GLASS_TOP = "#8fb8cf";
const AMBER = "#ee8d22";

/** What a colour in a table may be: one of its own, or the car's paint. */
type Ink = string | "paint" | "tail";
/**
 * A block of the car in the real one's metres: back from the nose, up, and out from the middle on both sides. In `dye` it
 * only colours what is there, in `add` it stands on its own.
 */
type Block = readonly [ink: Ink, x: P2, y: P2, z: P2];

interface Trim {
  dye?: readonly Block[];
  add?: readonly Block[];
  /** The cabin's colour, and its roof's, where they aren't the paint. */
  cabin?: string;
  lid?: string;
  rim?: string;
}

/** Both ends of a car, a hand deep, and anywhere at all. */
const nose: P2 = [-1, 0.16];
const all: P2 = [-9, 99];
const tailOf = (id: string): P2 => [CAR_LINES[id]!.L - 0.16, 99];
/** Bumpers in a colour, from one height to another, and lamps at both ends: `y` and `z` of each. */
const ends = (
  id: string,
  bumper: Ink | null,
  y: P2,
  head: readonly [P2, P2],
  tail: readonly [P2, P2],
): Block[] => [
  ...(bumper
    ? ([
        [bumper, nose, y, all],
        [bumper, tailOf(id), y, all],
      ] satisfies Block[])
    : []),
  [LAMP, nose, ...head],
  ["tail", tailOf(id), ...tail],
];

// A line of trim to a line of the file, as in the catalogue.
// prettier-ignore
const TRIMS: Record<string, Trim> = {
  corollama: { dye: [...ends("corollama", TRIM, [0.38, 0.47], [[0.52, 0.7], [0.36, 0.7]], [[0.6, 0.82], [0.4, 0.9]]), [TRIM, nose, [0.52, 0.7], [0, 0.3]]] },
  finetuno: { rim: "#f0e9d8", dye: [...ends("finetuno", CHROME, [0.32, 0.45], [[0.5, 0.75], [0.3, 0.6]], [[0.45, 0.62], [0.3, 0.6]]), [C.ink, [1.27, 1.88], [1.2, 2], [0, 0.42]]], add: [[CREAM, [1.88, 2.08], [1.25, 1.42], [0, 0.44]]] },
  vollmo: { dye: [...ends("vollmo", TRIM, [0.28, 0.54], [[0.6, 0.82], [0.36, 0.9]], [[0.58, 0.95], [0.6, 0.9]]), [C.ink, nose, [0.58, 0.86], [0, 0.28]], [TRIM, all, [0.46, 0.54], all]], add: [[CHROME, [2.3, 4.1], [1.46, 1.55], [0.55, 0.64]]] },
  gpti: { dye: [...ends("gpti", TRIM, [0.2, 0.5], [[0.55, 0.72], [0.4, 0.66]], [[0.62, 0.82], [0.4, 0.9]]), [C.ink, nose, [0.55, 0.72], [0, 0.38]], ["#d8392f", nose, [0.73, 0.79], all], [TRIM, all, [0.4, 0.5], all]], add: [[TRIM, [3.45, 3.66], [1.27, 1.36], [0, 0.56]]] },
  defuser: { rim: "#e6e2d4", lid: CREAM, dye: [...ends("defuser", null, [0, 0], [[0.76, 1], [0.4, 0.68]], [[0.8, 1], [0.6, 0.9]]), [C.ink, nose, [0.74, 1], [0, 0.36]]], add: [[C.ink, [-0.02, 0.14], [0.54, 0.72], [0, 0.86]], [C.ink, [4.34, 4.6], [0.72, 1.46], [0, 0.34]], [CREAM, [4.5, 4.66], [0.94, 1.26], [0, 0.14]], [C.woodDark, [2.35, 2.95], [2.05, 2.24], [0, 0.5]]] },
  tensla: { dye: [...ends("tensla", null, [0, 0], [[0.62, 0.8], [0.44, 0.9]], [[0.72, 0.88], [0.2, 0.9]]), [C.ink, nose, [0.2, 0.34], [0, 0.5]]] },
  bllmw: { dye: [...ends("bllmw", null, [0, 0], [[0.58, 0.76], [0.36, 0.7]], [[0.6, 0.8], [0.36, 0.9]]), [C.ink, nose, [0.58, 0.76], [0.13, 0.35]], [CHROME, nose, [0.56, 0.78], [0, 0.13]]], add: [["paint", [4.02, 4.28], [1.06, 1.14], [0, 0.7]], ["paint", [4.05, 4.25], [0.9, 1.1], [0.6, 0.7]]] },
  mustang: { dye: [...ends("mustang", CHROME, [0.38, 0.52], [[0.56, 0.78], [0.6, 0.9]], [[0.58, 0.82], [0.3, 0.75]]), [C.ink, nose, [0.55, 0.77], [0, 0.55]], [CREAM, all, [0.78, 2], [0.1, 0.3]]] },
  prompsche: { dye: [...ends("prompsche", TRIM, [0.46, 0.53], [[0.56, 0.84], [0.42, 0.74]], [[0.54, 0.7], [0, 0.72]])], add: [["paint", [3.5, 4.1], [0.92, 1], [0, 0.62]], [C.ink, [4.1, 4.24], [0.94, 1.06], [0, 0.68]]] },
  contextach: { dye: [...ends("contextach", null, [0, 0], [[0.26, 0.38], [0.38, 0.66]], [[0.5, 0.66], [0.4, 0.8]]), [C.ink, [2.1, 2.78], [0.38, 0.66], all], [C.ink, tailOf("contextach"), [0.4, 0.7], [0, 0.4]]], add: [["paint", [2.6, 3.2], [0.8, 0.95], [0.58, 0.8]], ["paint", [3.9, 4.24], [0.78, 1.14], [0, 0.88]]] },
  f40: { dye: [...ends("f40", null, [0, 0], [[0.2, 0.4], [0.5, 0.8]], [[0.54, 0.76], [0.42, 0.8]]), [C.ink, nose, [0.2, 0.36], [0, 0.45]], [C.ink, tailOf("f40"), [0.14, 0.4], all], [C.ink, [2.5, 2.95], [0.48, 0.74], all], [C.ink, [2.45, 2.95], [0.2, 0.36], all]], add: [["paint", [3.98, 4.42], [1.08, 1.16], [0, 0.92]], ["paint", [3.7, 4.42], [0.8, 1.1], [0.84, 0.94]]] },
  veyrun: { dye: [["#1b2036", all, [0.72, 2], [0, 0.42]], ["#1b2036", [2.55, 9], all, all], ...ends("veyrun", null, [0, 0], [[0.6, 0.76], [0.42, 0.85]], [[0.55, 0.72], [0.3, 0.7]]), [CHROME, nose, [0.36, 0.76], [0, 0.2]], [CHROME, all, [0.2, 0.28], all]], add: [[CHROME, [2.66, 3.06], [1.1, 1.24], [0.24, 0.42]]] },
  priors: { dye: [...ends("priors", null, [0, 0], [[0.58, 0.88], [0.42, 0.84]], [[0.6, 0.94], [0.52, 0.8]]), [C.ink, nose, [0.24, 0.4], [0, 0.48]]] },
  transit: { dye: [...ends("transit", TRIM, [0.26, 0.6], [[0.74, 1.06], [0.45, 0.95]], [[0.76, 1.24], [0.76, 1]]), [C.ink, nose, [0.76, 0.92], [0, 0.4]], [GLASS, [5.05, 9], [1.45, 1.98], [0.1, 0.7]]], add: [["#a9b2ba", [2.2, 4.9], [2.44, 2.54], [0.04, 0.3]]] },
  transformer: { cabin: CREAM, rim: CREAM, dye: [...ends("transformer", CREAM, [0.34, 0.5], [[0.66, 0.92], [0.38, 0.62]], [[0.78, 0.96], [0.46, 0.66]]), [CREAM, nose, [0.7, 1.3], [0, 0.24]], [CREAM, nose, [1, 1.3], all]], add: [["#f2d27a", [0.75, 3.65], [2.0, 2.1], [0, 0.22]]] },
  mergecedes: { dye: [...ends("mergecedes", CHROME, [0.42, 0.52], [[0.6, 0.82], [0.38, 0.7]], [[0.62, 0.86], [0.34, 0.9]]), [AMBER, nose, [0.6, 0.82], [0.7, 0.9]], ["#565b66", all, [0.2, 0.5], all], [C.ink, nose, [0.56, 0.86], [0, 0.26]], [CHROME, nose, [0.86, 0.96], [0, 0.32]]] },
};

export interface CarDress {
  /** One of the town's own. */
  town?: boolean;
  /** The company's colour. */
  firm?: string;
}
const BYBIL = "#2f9a52";
/** What a dress adds: the town's green band and its sign, a company's stripe. */
function dressed(id: string, { town, firm }: CarDress): Trim {
  const { H } = CAR_LINES[id]!;
  if (town)
    return {
      dye: [[BYBIL, all, [0.4, 0.86], [0.7, 9]]],
      add: [[BYBIL, [2.1, 2.3], [H, H + 0.2], [0, 0.3]]],
    };
  const van = H > 1.8;
  if (firm) return { dye: [[firm, [1.3, 9], van ? [0.7, 1.3] : [0.42, 0.82], [0.7, 9]]] };
  return {};
}

// MARK: the stack

/** A car cut up: `cells[x + (z + y * wide) * long]` is a colour's place in `inks`, or 0 where there is air. */
interface Stack {
  long: number;
  wide: number;
  tall: number;
  cells: Uint8Array;
  inks: string[];
}

const within = (v: number, [from, to]: P2): boolean => v >= from && v < to;
/** Whether a point is inside a shape: how often a line from it crosses the edge. */
function holds(shape: readonly P2[], x: number, y: number): boolean {
  let odd = false;
  shape.forEach(([ax, ay], i) => {
    const [bx, by] = shape[(i + 1) % shape.length]!;
    if (ay > y !== by > y && x < ax + ((y - ay) / (by - ay)) * (bx - ax)) odd = !odd;
  });
  return odd;
}

/** What the car is made of at a point (metres, `z` out from the middle), or null for air. */
function matter(
  l: CarLines,
  windows: readonly P2[][],
  trim: Trim,
  x: number,
  y: number,
  z: number,
): Ink | null {
  for (const [i, hub] of l.axles.entries()) {
    const r = l.r[i]!;
    // Longer upwards than along, as the tiles have it.
    const d = Math.hypot((x - hub) * STOUT, y - r) / r;
    if (d < 1.12 && z > along(l.plan, x) - l.tyre[i]! - 0.06)
      return d > 1 ? null : d < 0.58 ? (trim.rim ?? CHROME) : C.ink;
  }
  const { roof, skin, half, lean } = l.cabin;
  const belt = Math.min(roof[0]![1], roof.at(-1)![1]);
  const [from, to] = [roof[0]![0], roof.at(-1)![0]];
  if (y >= belt - 0.02 && within(x, [from, to]) && y < along(roof, x)) {
    const wide = at(half, x) - (y - belt) * lean;
    if (z > wide) return null;
    if (z > wide - 0.12 && windows.some((w) => holds(w, x, y))) return GLASS;
    const stretch = skin[roof.findIndex(([rx]) => rx > x) - 1];
    if (stretch === "glass") return GLASS_TOP;
    if (stretch === "black") return C.ink;
    return y > along(roof, x) - 0.14 ? (trim.lid ?? trim.cabin ?? "paint") : (trim.cabin ?? "paint");
  }
  const deck = along(l.spine, x);
  if (y < l.sill || y >= deck || x < along(l.nose, y) || x > l.L - along(l.tail, y)) return null;
  const k = (y - l.sill) / (deck - l.sill);
  return z < along(l.plan, x) - along(l.flank, k) ? "paint" : null;
}
/** How much longer a metre is upwards than along a car, about the same for all of them. */
const STOUT = 0.78;

const dyed = (blocks: readonly Block[] | undefined, x: number, y: number, z: number): Ink | null =>
  blocks?.findLast(([, bx, by, bz]) => within(x, bx) && within(y, by) && within(z, bz))?.[0] ?? null;

function cut(model: CarModel, dress: CarDress): Stack {
  const l = CAR_LINES[model.id]!;
  const trim = TRIMS[model.id] ?? {};
  const extra = dressed(model.id, dress);
  const add = [...(trim.add ?? []), ...(extra.add ?? [])];
  const dye = [...(extra.dye ?? []), ...(trim.dye ?? [])];
  const windows = windowsOf(l.cabin);
  const [long, wide] = [Math.round(model.length * TILE), Math.round(model.width * TILE)];
  const most = Math.max(l.H, ...add.map(([, , [, top]]) => top));
  const tall = Math.ceil((most / l.H) * model.height * TILE);
  const cells = new Uint8Array(long * wide * tall);
  const inks = ["", "paint"];
  for (let h = 0; h < tall; h++)
    for (let w = 0; w < wide; w++)
      for (let u = 0; u < long; u++) {
        const x = (1 - (u + 0.5) / long) * l.L;
        const y = ((h + 0.5) / (model.height * TILE)) * l.H;
        const z = Math.abs((w + 0.5) / wide - 0.5) * l.W;
        const own = matter(l, windows, trim, x, y, z);
        // Lamps and bands go on the paint, not on glass or wheels.
        const ink = dyed(add, x, y, z) ?? (own === "paint" ? (dyed(dye, x, y, z) ?? own) : own);
        if (!ink) continue;
        let place = inks.indexOf(ink);
        if (place < 0) place = inks.push(ink) - 1;
        cells[u + (w + h * wide) * long] = place;
      }
  return { long, wide, tall, cells, inks };
}

const stacks = new Map<string, Stack>();
function stackOf(model: CarModel, dress: CarDress): Stack {
  const key = `${model.id}.${dress.town ? "town" : (dress.firm ?? "")}`;
  let s = stacks.get(key);
  if (!s) {
    s = cut(model, dress);
    stacks.set(key, s);
  }
  return s;
}

// MARK: the sprite

export interface CarSprite {
  canvas: HTMLCanvasElement;
  /** The car's middle on the ground, in the sprite. */
  x: number;
  y: number;
}
export interface CarLook extends CarDress {
  brake?: boolean;
}

/** How much lighter a car is from above, and darker on the side that has the sun behind it. */
const ABOVE = 0.16;
const AWAY = -0.2;

const turnOf = (a: number): number => ((Math.round((a / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;

/** The pixels of a car pointing `turn` of `TURNS` round (0 is east, going clockwise), row by row: `""` where it is not. */
export function carPixels(
  model: CarModel,
  paint: string,
  turn: number,
  look: CarLook = {},
): { size: number; rows: string[][]; y: number } {
  const { long, wide, tall, cells, inks } = stackOf(model, look);
  const a = (turn / TURNS) * Math.PI * 2;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  // Room to turn round in, its height above that, and the ink round it.
  const size = Math.ceil(Math.hypot(long, wide)) + 4;
  const up = Math.ceil(tall * RISE);
  const rows = Array.from({ length: size + up }, () => new Array<string>(size).fill(""));
  const colors = inks.map((ink) => {
    const plain = ink === "paint" ? paint : ink === "tail" ? (look.brake ? BRAKE : TAIL) : ink;
    // Glass and lamps are as bright whichever way they lie: shaded, a sloping windscreen came out in stripes.
    const flat = !ink || ink === GLASS || ink === GLASS_TOP || ink === LAMP || ink === "tail";
    return flat ? [plain, plain, plain] : [shade(plain, ABOVE), plain, shade(plain, AWAY)];
  });
  const cell = (u: number, w: number, h: number): number =>
    u < 0 || w < 0 || u >= long || w >= wide || h >= tall ? 0 : cells[u + (w + h * wide) * long]!;
  for (let h = 0; h < tall; h++)
    for (let sy = 0; sy < size; sy++)
      for (let sx = 0; sx < size; sx++) {
        const [dx, dy] = [sx + 0.5 - size / 2, sy + 0.5 - size / 2];
        const u = Math.floor(dx * cos + dy * sin + long / 2);
        const w = Math.floor(dy * cos - dx * sin + wide / 2);
        const ink = cell(u, w, h);
        if (!ink) continue;
        const open = !cell(u, w, h + 1);
        // The sun is in the south-east: a side that looks to the left of the picture has it behind.
        const away =
          !cell(Math.round(u - cos), Math.round(w + sin), h) &&
          cell(Math.round(u + cos), Math.round(w - sin), h);
        rows[sy + up - Math.round(h * RISE)]![sx] = colors[ink]![open ? 0 : away ? 2 : 1]!;
      }
  // Between a wing and what it stands over single pixels are left out: they take their neighbour's colour.
  rows.forEach((row, y) => {
    row.forEach((color, x) => {
      const round = [rows[y + 1]?.[x], rows[y - 1]?.[x], row[x - 1], row[x + 1]].filter((c) => c);
      if (!color && round.length > 2) row[x] = round[0]!;
    });
  });
  return { size, rows, y: up + size / 2 };
}

const sprites = new Map<string, CarSprite>();
/** The most sprites kept: a car turning on the spot is `TURNS` of them. */
const KEPT = 400;

/** A car pointing along `a` (radians, 0 is east and a quarter turn south). Draw it with its `x` and `y` where the car is. */
export function carSprite(model: CarModel, paint: string, a: number, look: CarLook = {}): CarSprite {
  const turn = turnOf(a);
  const key = `${model.id}.${paint}.${turn}.${look.town ? "town" : (look.firm ?? "")}.${look.brake ? 1 : 0}`;
  let s = sprites.get(key);
  if (s) return s;
  if (sprites.size >= KEPT) sprites.delete(sprites.keys().next().value!);
  const { size, rows, y } = carPixels(model, paint, turn, look);
  const canvas = bake(size, rows.length, (p) => {
    rows.forEach((row, py) => {
      row.forEach((color, px) => {
        const beside = row[px - 1] || row[px + 1] || rows[py - 1]?.[px] || rows[py + 1]?.[px];
        if (color || beside) p.px(px, py, color || C.ink);
      });
    });
  });
  s = { canvas, x: size / 2, y };
  sprites.set(key, s);
  return s;
}

/** Where its lamps are from the car's middle, in world pixels, for the light round them at night: two and two. */
export function carLamps(model: CarModel, a: number): { head: P2[]; tail: P2[] } {
  const turn = (turnOf(a) / TURNS) * Math.PI * 2;
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const spot = (along: number, across: number): P2 => {
    const [u, w] = [along * model.length * TILE, across * model.width * TILE];
    return [u * cos - w * sin, u * sin + w * cos - model.height * TILE * 0.45 * RISE];
  };
  return { head: [spot(0.5, -0.3), spot(0.5, 0.3)], tail: [spot(-0.5, -0.3), spot(-0.5, 0.3)] };
}
