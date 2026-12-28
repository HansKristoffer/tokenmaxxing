/**
 * The town from above, painted from the very tiles and lists the world is built from. The big map on M, the round map
 * while you drive, the corner's square map and the shooter's radar all show this one picture, so what is learnt on
 * one is known on the others. Everything that stands still is on it; people, cars and names go on top.
 */
import { DISTRICTS, type District, THING_FLOOR } from "@tokenmaxxing/core/district.ts";
import type { Stuff } from "@tokenmaxxing/core/fps/solids.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import {
  type Box,
  CAR_PARKS,
  COAST,
  CROSSINGS,
  FIXED_SITES,
  GARAGE_SITE,
  GATE_TOWERS,
  GATES,
  HALL,
  HARBOUR,
  LIGHT,
  MOORINGS,
  ROADS,
  SEA,
  STREETS,
  TOWNHOUSES,
  WALLS,
} from "@tokenmaxxing/core/old-town.ts";
import type { ShopId } from "@tokenmaxxing/core/shoprooms.ts";
import { SQUARE } from "@tokenmaxxing/core/town-plan.ts";

export const INK = "#2b2433";
export const GOLD = "#f2c653";
const C = {
  sea: "#79b4d1",
  shallow: "#86bdd6",
  shore: "#a6d3e0",
  sand: "#f1e0ae",
  land: "#a8cc82",
  quarter: "#bfd79a",
  old: "#cdd69c",
  tree: "#7fae5f",
  leaf: "#93bf70",
  hedge: "#6f9f56",
  path: "#ead7a6",
  cobble: "#e8c992",
  cobbleEdge: "#cfa96c",
  road: "#5a5468",
  kerb: "#ece3cf",
  line: "#efe6d2",
  zebra: "#e9e3d4",
  plaza: "#f0e6d2",
  plazaEdge: "#cfc4b0",
  plank: "#c99a64",
  wall: "#6d6373",
  tower: "#9a8f9f",
  water: "#58a9e2",
  roof: "#d9574a",
  inn: "#4f8f68",
  hall: "#5f86a8",
  garage: "#e25d4a",
  thing: "#b98a5c",
} as const;
const SHOP_ROOF: Record<ShopId | "julemarked", string> = {
  clothes: "#d796ba",
  furniture: "#cfcac0",
  market: "#4ea08c",
  barber: "#c64f45",
  pets: "#e07b52",
  guns: "#5a6b4c",
  natmarked: "#5b4a78",
  julemarked: "#a3403a",
};
/** What is too low for a roof, by what it is made of. */
const LOW: Partial<Record<Stuff, string>> = {
  wood: "#cda873",
  leaf: C.hedge,
  water: C.water,
  metal: "#a9a3b2",
  dirt: C.path,
};
/** Tiles of the square that are its paving, and what stands on it. */
const PAVING = ":BKNLGo♛F★";

/** A house that can come and go: a company's, or the Tavern. */
export interface Roof {
  x: number;
  y: number;
  w: number;
  h: number;
  is: "mine" | "company" | "inn";
}

export function shade(hex: string, by: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((k) => Math.round(((n >> k) & 255) * by)).join()})`;
}

/** A number from 0 to 1 that a tile always has: trees are not all of a size. */
const some = (x: number, y: number): number => (((x * 73 + y * 151) % 17) + 17) / 34;

/** The pictures of the town as it stands, by how many pixels a tile is on them. */
const pictures = new Map<number, HTMLCanvasElement>();
let of: { map: GameMap; roofs: readonly Roof[]; key: string } | null = null;

/** The picture, `scale` pixels to a tile, drawn once for a town and its houses. */
export function townPicture(map: GameMap, roofs: readonly Roof[], scale: number): HTMLCanvasElement {
  if (of?.map !== map || of.roofs !== roofs) {
    // The same houses told again are the same picture.
    const key = roofs.map((r) => `${r.x},${r.y},${r.is}`).join(";");
    if (of?.map !== map || of.key !== key) pictures.clear();
    of = { map, roofs, key };
  }
  let picture = pictures.get(scale);
  if (picture) return picture;
  picture = document.createElement("canvas");
  picture.width = map.width * scale;
  picture.height = map.height * scale;
  const g = picture.getContext("2d");
  if (g) {
    g.scale(scale, scale);
    g.translate(-map.x0, -map.y0);
    paintTown(g, map, roofs);
  }
  pictures.set(scale, picture);
  return picture;
}

type Pen = CanvasRenderingContext2D;
const rect = (g: Pen, color: string, x: number, y: number, w: number, h: number): void => {
  g.fillStyle = color;
  g.fillRect(x, y, w, h);
};
const box = (g: Pen, color: string, [x0, y0, x1, y1]: Box, grow = 0): void =>
  rect(g, color, x0 - grow, y0 - grow, x1 - x0 + 1 + grow * 2, y1 - y0 + 1 + grow * 2);
const dot = (g: Pen, color: string, x: number, y: number, r: number): void => {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
};
const isFlat = ([x0, y0, x1, y1]: Box): boolean => x1 - x0 >= y1 - y0;

function paintTown(g: Pen, map: GameMap, roofs: readonly Roof[]): void {
  coast(g, map);
  oldTown(g);
  for (const d of DISTRICTS) quarter(g, map, d);
  growth(g, map);
  harbour(g);
  roads(g);
  streets(g, map);
  walls(g);
  for (const d of DISTRICTS) things(g, d);
  houses(g, roofs);
}

function coast(g: Pen, map: GameMap): void {
  const { x0, y0, width: w, height: h } = map;
  rect(g, C.sea, x0, y0, w, h);
  // The island is one shape, so its shore is not a stair of tiles.
  const island = new Path2D();
  island.roundRect(x0 + 1.2, y0 + 1.2, w - 2.4, COAST + 2 - y0 - 1.4, 7);
  g.lineJoin = "round";
  for (const [wide, color] of [
    [4.2, C.shallow],
    [2.2, C.shore],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = wide;
    g.stroke(island);
  }
  g.fillStyle = C.sand;
  g.fill(island);
  g.fillStyle = C.land;
  g.beginPath();
  g.roundRect(x0 + 2.4, y0 + 2.4, w - 4.8, COAST + 0.2 - y0 - 2.4, 6);
  g.fill();
  g.strokeStyle = "rgba(255, 255, 255, 0.34)";
  g.lineWidth = 0.16;
  g.lineCap = "round";
  for (let i = 0; i < 130; i++) {
    const x = x0 + ((i * 37.7) % w);
    const y = COAST + 5 + ((i * 11.3) % 17);
    if (map.at(Math.floor(x), Math.floor(y)) !== SEA) continue;
    g.beginPath();
    g.moveTo(x - 0.8, y);
    g.quadraticCurveTo(x - 0.4, y - 0.42, x, y);
    g.quadraticCurveTo(x + 0.4, y - 0.42, x + 0.8, y);
    g.stroke();
  }
}

/** Within the wall it is another place: its ground is paler. */
function oldTown(g: Pen): void {
  const [north, , west] = WALLS;
  const bottom = Math.max(...WALLS.map((w) => w.box[3]));
  g.fillStyle = C.old;
  g.beginPath();
  g.roundRect(north!.box[0], north!.box[1], north!.box[2] - north!.box[0] + 1, bottom - north!.box[1] + 1, 1);
  g.roundRect(west!.box[0], west!.box[1], north!.box[0] - west!.box[0] + 1, SQUARE.h + 3, 0.6);
  g.fill();
}

/** A quarter's ground, from its own list: paths, water and hedges fill in as it is built. */
function quarter(g: Pen, map: GameMap, { box: [x0, y0, x1, y1], ground }: District): void {
  g.fillStyle = C.quarter;
  g.beginPath();
  g.roundRect(x0, y0, x1 - x0 + 1, y1 - y0 + 1, 1.4);
  g.fill();
  g.strokeStyle = "rgba(43, 36, 51, 0.35)";
  g.lineWidth = 0.18;
  g.setLineDash([0.7, 0.6]);
  g.stroke();
  g.setLineDash([]);
  if (ground.length === 0) return;
  // Trees, hedges and water are drawn with the rest of the town's (`growth`): here only what one walks on.
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const ch = map.at(x, y);
      if (!GROWS.includes(ch) && ch !== "." && ch !== '"' && map.kind(x, y).walk)
        rect(g, ch === "," ? C.path : ch === THING_FLOOR ? C.plank : C.cobble, x, y, 1, 1);
    }
}

const GROWS = "T^~";

function growth(g: Pen, map: GameMap): void {
  const { x0, y0, width, height } = map;
  const each = (fn: (ch: string, x: number, y: number) => void) => {
    for (let y = y0 + 2; y < Math.min(COAST, y0 + height); y++)
      for (let x = x0 + 2; x < x0 + width - 2; x++) fn(map.at(x, y), x, y);
  };
  each((ch, x, y) => {
    if (ch === ",") rect(g, C.path, x, y, 1, 1);
    else if (ch === "~") dot(g, C.water, x + 0.5, y + 0.5, 0.78);
  });
  each((ch, x, y) => {
    if (ch !== "T" && ch !== "^") return;
    const r = ch === "T" ? 0.6 + some(x, y) * 0.24 : 0.36;
    dot(g, "rgba(43, 60, 36, 0.2)", x + 0.68, y + 0.74, r);
    dot(g, ch === "T" ? C.tree : C.hedge, x + 0.5, y + 0.5, r);
    if (ch === "T") dot(g, C.leaf, x + 0.36, y + 0.34, r * 0.45);
  });
}

function harbour(g: Pen): void {
  for (const h of HARBOUR) box(g, "rgba(43, 36, 51, 0.22)", h, 0.18);
  for (const h of HARBOUR) {
    box(g, C.plank, h);
    for (let y = h[1]; y <= h[3]; y++)
      rect(g, "rgba(94, 61, 40, 0.28)", h[0], y + 0.9, h[2] - h[0] + 1, 0.12);
  }
  for (const m of MOORINGS) {
    g.save();
    g.translate(m.x, m.y);
    g.rotate(m.turn);
    for (const [rx, ry, color] of [
      [1.15, 0.5, INK],
      [0.95, 0.34, m.paint],
    ] as const) {
      g.fillStyle = color;
      g.beginPath();
      g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  const [lx, ly] = [LIGHT[0] + 1, LIGHT[1] + 1];
  dot(g, INK, lx, ly, 1.15);
  dot(g, "#ffffff", lx, ly, 0.92);
  dot(g, "#d8392f", lx, ly, 0.55);
}

function roads(g: Pen): void {
  // All the kerbs, then all the asphalt, so the crossroads join.
  for (const r of [...ROADS, ...CAR_PARKS]) box(g, C.kerb, r.box, 0.5);
  for (const r of [...ROADS, ...CAR_PARKS]) box(g, C.road, r.box);
  g.strokeStyle = C.line;
  g.lineWidth = 0.18;
  g.setLineDash([1.1, 1.1]);
  for (const { box: b } of ROADS) {
    const [x0, y0, x1, y1] = b;
    g.beginPath();
    if (isFlat(b)) {
      const y = (y0 + y1 + 1) / 2;
      g.moveTo(x0 + 4, y);
      g.lineTo(x1 - 3, y);
    } else {
      const x = (x0 + x1 + 1) / 2;
      g.moveTo(x, y0 + 4);
      g.lineTo(x, y1 - 3);
    }
    g.stroke();
  }
  g.setLineDash([]);
  for (const c of CROSSINGS) {
    const [x0, y0, x1, y1] = c;
    // Its bars lie along the road it is over.
    if (isFlat(c)) for (let x = x0; x <= x1; x++) rect(g, C.zebra, x + 0.22, y0 + 0.15, 0.56, y1 - y0 + 0.7);
    else if (y1 - y0 >= 3)
      for (let y = y0; y <= y1; y++) rect(g, C.zebra, x0 + 0.15, y + 0.22, x1 - x0 + 0.7, 0.56);
    else for (let y = y0; y <= y1; y++) rect(g, C.zebra, x0 + 0.15, y + 0.22, x1 - x0 + 0.7, 0.56);
  }
  for (const { box: b } of CAR_PARKS)
    if (isFlat(b))
      for (let x = b[0] + 1.6; x < b[2] + 0.6; x += 1.9)
        rect(g, "rgba(251, 247, 239, 0.75)", x, b[1] + 0.4, 0.14, 1.9);
}

function streets(g: Pen, map: GameMap): void {
  for (const s of STREETS) box(g, C.cobbleEdge, s.box, 0.16);
  for (const s of STREETS) box(g, C.cobble, s.box);
  g.fillStyle = "rgba(140, 92, 54, 0.2)";
  for (const {
    box: [x0, y0, x1, y1],
  } of STREETS)
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        g.fillRect(x + 0.18, y + 0.22, 0.3, 0.16);
        g.fillRect(x + 0.58, y + 0.66, 0.3, 0.16);
      }
  for (let y = SQUARE.y; y < SQUARE.y + SQUARE.h; y++)
    for (let x = SQUARE.x; x < SQUARE.x + SQUARE.w; x++)
      if (PAVING.includes(map.at(x, y))) rect(g, C.plaza, x, y, 1, 1);
  const fountain = map.find("F");
  if (fountain.length > 0) {
    const mid = (k: 0 | 1) => fountain.reduce((s, f) => s + f[k], 0) / fountain.length + 0.5;
    dot(g, C.plazaEdge, mid(0), mid(1), 1.55);
    dot(g, C.water, mid(0), mid(1), 1.1);
  }
}

/** Thick where it stands, a broken line where it is a ruin; the streets go through its gates. */
function walls(g: Pen): void {
  g.lineCap = "butt";
  g.strokeStyle = C.wall;
  for (const { box: b, low } of WALLS) {
    const [x0, y0, x1, y1] = b;
    g.lineWidth = low ? 0.62 : 0.95;
    g.setLineDash(low ? [1.4, 0.5] : []);
    g.beginPath();
    if (x1 > x0) {
      g.moveTo(x0, y0 + 0.5);
      g.lineTo(x1 + 1, y0 + 0.5);
    } else {
      g.moveTo(x0 + 0.5, y0);
      g.lineTo(x0 + 0.5, y1 + 1);
    }
    g.stroke();
  }
  g.setLineDash([]);
  for (const { box: b } of GATES) box(g, C.cobble, b);
  for (const [x, y] of GATE_TOWERS) {
    rect(g, INK, x - 0.3, y - 0.3, 1.6, 1.6);
    rect(g, C.tower, x - 0.05, y - 0.05, 1.1, 1.1);
  }
}

/** What stands in a quarter: a roof where it is as high as a house, less where it is lower. */
function things(g: Pen, d: District): void {
  for (const t of d.things) {
    if (t.is === "floor") box(g, C.plank, [t.x, t.y, t.x + t.w - 1, t.y + t.h - 1]);
    else if (t.high >= 1.2 && t.w * t.h >= 4) roof(g, t, C.thing);
    else rect(g, LOW[t.stuff] ?? C.plazaEdge, t.x + 0.12, t.y + 0.12, t.w - 0.24, t.h - 0.24);
  }
}

function roof(g: Pen, b: { x: number; y: number; w: number; h: number }, color: string): void {
  const edge = 0.2;
  rect(g, "rgba(43, 36, 51, 0.28)", b.x + 0.35, b.y + 0.4, b.w, b.h);
  rect(g, INK, b.x, b.y, b.w, b.h);
  rect(g, color, b.x + edge, b.y + edge, b.w - edge * 2, b.h - edge * 2);
  // The side of the roof away from the light.
  const dark = shade(color, 0.82);
  if (b.w >= b.h) rect(g, dark, b.x + edge, b.y + b.h / 2, b.w - edge * 2, b.h / 2 - edge);
  else rect(g, dark, b.x + b.w / 2, b.y + edge, b.w / 2 - edge, b.h - edge * 2);
}

function houses(g: Pen, roofs: readonly Roof[]): void {
  for (const h of TOWNHOUSES) roof(g, h, h.paint[0]);
  for (const r of roofs) roof(g, r, r.is === "mine" ? GOLD : r.is === "inn" ? C.inn : C.roof);
  for (const [id, site] of Object.entries(FIXED_SITES))
    roof(g, site, SHOP_ROOF[id as keyof typeof SHOP_ROOF]);
  roof(g, HALL, C.hall);
  // The clock tower, square on its ridge.
  const [cx, cy] = [HALL.x + HALL.w / 2, HALL.y + HALL.h / 2];
  rect(g, INK, cx - 1.1, cy - 1.1, 2.2, 2.2);
  rect(g, GOLD, cx - 0.85, cy - 0.85, 1.7, 1.7);
  roof(g, GARAGE_SITE, C.garage);
}

// MARK: On top

/** A car from above, in its own paint, on a map drawn in tiles; `isThin`, a bycykel or a motorcycle. */
export function paintCar(
  g: Pen,
  x: number,
  y: number,
  a: number,
  color: string,
  size = 1,
  isThin = false,
): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(size, size);
  const [long, wide] = isThin ? [2.2, 1.1] : [2.7, 1.7];
  for (const [w, h, r, fill] of [
    [long, wide, 0.5, INK],
    [long - 0.6, wide - 0.6, 0.3, color],
  ] as const) {
    g.fillStyle = fill;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, r);
    g.fill();
  }
  if (!isThin) rect(g, "rgba(20, 24, 34, 0.75)", 0.12, -0.45, 0.34, 0.9);
  g.restore();
}

/** Somebody: gold for one you work with, else the pale blue the corner's map has always had. */
export function paintPerson(g: Pen, x: number, y: number, isMate: boolean, size = 1): void {
  dot(g, INK, x, y, 0.92 * size);
  dot(g, isMate ? GOLD : "#8fe3ff", x, y, 0.6 * size);
}

export function paintWay(g: Pen, points: readonly (readonly [number, number])[], wide: number): void {
  if (points.length < 2) return;
  g.lineJoin = g.lineCap = "round";
  for (const [w, color] of [
    [wide * 1.7, INK],
    [wide, GOLD],
  ] as const) {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.stroke();
  }
}
