import { JULE_GATE_BODY } from "@tokenmaxxing/core/julemarked.ts";
import { type GameMap, lotOf, plotAt } from "@tokenmaxxing/core/maps.ts";
import { SHOP_BODY_CHAR } from "@tokenmaxxing/core/shoprooms.ts";
import type { Front } from "@tokenmaxxing/core/town-plan.ts";
import { type CompanyInfo, type Peek, TILE } from "@tokenmaxxing/core/world.ts";
import type { Pane } from "../art/buildings.ts";
import { characterFrame, sleeperFrame } from "../art/characters.ts";
import { world } from "./world.ts";

/** Faces in house windows this frame, in world pixels, so clicks can find them. */
export const peekHits: { x: number; y: number; w: number; h: number; id: number }[] = [];

interface Building {
  /** Footprint in tiles, the door in the middle of its front: the bottom row, or the right column. */
  x: number;
  y: number;
  w: number;
  h: number;
  front: Front;
  door: readonly [number, number];
  plot: number | null;
}

const buildingCache = new WeakMap<GameMap, Building[]>();

/** Company houses (`lotOf`) and the Inn (7×4), from the town's doors. */
export function buildings(map: GameMap): Building[] {
  let list = buildingCache.get(map);
  if (list) return list;
  list = [];
  if (map.id === "town") {
    for (const door of map.find("D")) {
      const plot = plotAt(...door);
      if (plot !== null) list.push({ ...lotOf(plot), plot });
    }
    const [ix, iy] = map.find("I")[0]!;
    list.push({ x: ix - 3, y: iy - 3, w: 7, h: 4, front: "down", door: [ix, iy], plot: null });
  }
  buildingCache.set(map, list);
  return list;
}

export const buildingAt = (x: number, y: number): Building | undefined =>
  buildings(world.map).find((b) => x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h);

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** What buildings are made of, on the town's map: a company's house and the Inn, a shop, the Julemarked's gate. */
const WALLS = new Set(["H", SHOP_BODY_CHAR, JULE_GATE_BODY]);

/**
 * The door of the building at (`x`, `y`): through the building's own tiles to the nearest way in. Null off a
 * building: the bushes and woodpiles up against it are not it.
 */
export function doorOf(map: GameMap, x: number, y: number): [number, number] | null {
  const wall = map.at(x, y);
  if (!WALLS.has(wall)) return null;
  const seen = new Set([`${x},${y}`]);
  const queue: [number, number][] = [[x, y]];
  // Walked through the building's own tiles; a portal (a door) ends the walk.
  let best: [number, number] | null = null;
  let bestD = Infinity;
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]!;
    for (const [dx, dy] of STEPS) {
      const nx = cx + dx;
      const ny = cy + dy;
      const key = `${nx},${ny}`;
      if (seen.has(key) || !map.contains(nx, ny)) continue;
      seen.add(key);
      if (map.kind(nx, ny).portal) {
        const d = Math.abs(nx - x) + Math.abs(ny - y);
        if (d < bestD) {
          best = [nx, ny];
          bestD = d;
        }
      } else if (map.at(nx, ny) === wall) queue.push([nx, ny]);
    }
  }
  return best;
}

/** Each plot's company, worked out again when the world's companies are replaced (`setCompanies`). */
let plotsOf: Map<number, CompanyInfo> | null = null;
const onPlot = new Map<number, CompanyInfo>();

export function companyOnPlot(plot: number): CompanyInfo | undefined {
  if (plotsOf !== world.companies) {
    plotsOf = world.companies;
    onPlot.clear();
    for (const c of world.companies.values()) if (!onPlot.has(c.plot)) onPlot.set(c.plot, c);
  }
  return onPlot.get(plot);
}

const logos = new Map<string, HTMLImageElement | null>();

/**
 * Draws a company logo fitted into its `w`×`h` plaque at (`x`, `y`) in world pixels. Drawn from the
 * original image with smoothing, so it stays sharp at the screen's resolution rather than being
 * baked down to plaque pixels. Nothing until it has loaded (or if it never does).
 */
export function drawLogo(
  g: CanvasRenderingContext2D,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  if (!logos.has(src)) {
    logos.set(src, null);
    const img = new Image();
    img.onload = () => logos.set(src, img);
    img.src = src;
  }
  const img = logos.get(src);
  if (!img) return;
  const iw = img.naturalWidth || w;
  const ih = img.naturalHeight || h;
  const scale = Math.min(w / iw, h / ih);
  g.save();
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = "high";
  g.drawImage(img, x + (w - iw * scale) / 2, y + (h - ih * scale) / 2, iw * scale, ih * scale);
  g.restore();
}

/** Someone inside, seen through a window: their face against a lit room, or asleep in the dark. */
export function drawFace(
  g: CanvasRenderingContext2D,
  p: Peek,
  x: number,
  y: number,
  pane: Pane,
  now: number,
): void {
  const asleep = p.state === "away";
  g.save();
  g.beginPath();
  g.rect(x, y, pane.w, pane.h);
  g.clip();
  g.fillStyle = asleep ? "#2e3a5c" : p.state === "working" ? "#bfe9ff" : "#ffe9b0";
  g.fillRect(x, y, pane.w, pane.h);
  const frame = asleep ? sleeperFrame(p.look) : characterFrame(p.look, "down", "stand");
  // Working: the head bobs along with the typing, like at the desk.
  const bob = p.state === "working" && Math.floor(now / 180) % 2 === 0 ? 1 : 0;
  g.drawImage(frame, x + Math.floor((pane.w - TILE) / 2), y - 1 + (asleep ? 2 : bob));
  // Glass: a glint, and the frame's cross bar at the top.
  g.fillStyle = "rgba(255, 255, 255, 0.35)";
  g.fillRect(x, y, pane.w, 1);
  g.fillRect(x + pane.w - 3, y + 1, 2, 1);
  g.restore();
}
