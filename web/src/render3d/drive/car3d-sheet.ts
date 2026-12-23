/**
 * A car's drawing: one canvas with its side, its top, its front and its back on it, the way a draughtsman lays them out,
 * and swatches beside them for what is a picture of its own (a number plate, a wheel's face, the firm's name). The skin
 * takes its texture from the view it faces.
 *
 * On a car built in full the views are dark ink on white, over the paint: shut lines, louvres, the shade along the sill.
 * They cost no triangles, suit any paint, and fade as the car gets small where thin geometry would flicker. On a lean
 * one (`car3d.ts`) the paint and everything that is a piece of its own up close is painted here too.
 */
import type * as THREE from "three";
import { canvasTexture } from "../kit/kit.ts";

/** Paints a region in units of its own, `w` by `h` of them, y down. */
export type Ink = (g: CanvasRenderingContext2D, w: number, h: number) => void;

interface Region {
  /** Tiles. */
  w: number;
  h: number;
  /** Pixels to a tile, as a share of the views'. */
  dense: number;
  ground: string;
  x: number;
  y: number;
  px: number;
  inks: { draw: Ink; w: number; h: number }[];
}

/** Room between regions, or the small mipmaps of one would show in its neighbour, and how far each is painted into it. */
const GAP = 8;
const BLEED = GAP / 2;
/** The most pixels a tile ever gets, and how fast they are cut down until everything fits. */
const FINEST = 460;
const COARSER = 0.97;

export class Sheet {
  private readonly regions = new Map<string, Region>();
  private placed = false;
  private drawn: THREE.CanvasTexture | null = null;

  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.add("white", 0.03, 0.03);
  }

  /** Room for a drawing of `w` by `h` tiles. Asked for twice, it is the same one. */
  add(name: string, w: number, h: number, { dense = 1, ground = "#ffffff" } = {}): void {
    if (this.placed) throw new Error(`${name} comes after the sheet was laid out`);
    if (!this.regions.has(name)) this.regions.set(name, { w, h, dense, ground, x: 0, y: 0, px: 0, inks: [] });
  }

  ink(name: string, w: number, h: number, draw: Ink): void {
    this.regions.get(name)!.inks.push({ draw, w, h });
  }

  /** A picture of its own, `w` by `h` tiles, drawn in `units`. */
  swatch(
    name: string,
    w: number,
    h: number,
    units: readonly [number, number],
    draw: Ink,
    dense = 1.6,
  ): string {
    const isNew = !this.regions.has(name);
    this.add(name, w, h, { dense });
    if (isNew) this.ink(name, ...units, draw);
    return name;
  }

  /** What is drawn on `name`, into a box of another drawing (its own units, y down). */
  stamp(g: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number): void {
    for (const ink of this.regions.get(name)!.inks) {
      g.save();
      g.beginPath();
      g.rect(x, y, w, h);
      g.clip();
      g.translate(x, y);
      g.scale(w / ink.w, h / ink.h);
      ink.draw(g, ink.w, ink.h);
      g.restore();
    }
  }

  /** On shelves, the tallest first and the low ones on top of each other, as fine as they fit. */
  private place(): void {
    if (this.placed) return;
    this.placed = true;
    const list = [...this.regions.values()].sort((a, b) => b.h * b.dense - a.h * a.dense);
    for (let px = FINEST; px > 1; px *= COARSER) if (this.fits(list, px)) return;
    throw new Error("the drawings don't fit the sheet");
  }

  private fits(list: readonly Region[], px: number): boolean {
    let [x, y, row] = [GAP, GAP, 0];
    const left: { x: number; y: number; w: number; h: number }[] = [];
    for (const r of list) {
      r.px = px * r.dense;
      const [w, h] = [Math.ceil(r.w * r.px), Math.ceil(r.h * r.px)];
      const over = left.find((s) => s.w >= w && s.h >= h);
      if (over) {
        [r.x, r.y] = [over.x, over.y];
        left.push({ x: over.x + w + GAP, y: over.y, w: over.w - w - GAP, h });
        over.y += h + GAP;
        over.h -= h + GAP;
        continue;
      }
      if (x + w + GAP > this.width) [x, y, row] = [GAP, y + row + GAP, 0];
      if (x + w + GAP > this.width || y + h + GAP > this.height) return false;
      [r.x, r.y] = [x, y];
      if (row) left.push({ x, y: y + h + GAP, w, h: row - h - GAP });
      row = Math.max(row, h);
      x += w + GAP;
    }
    return true;
  }

  /** Where a point of a region is on the texture: `u` along it and `v` up it, 0 to 1. Plain paint is "white". */
  uv(name: string, [u, v]: readonly [number, number]): [number, number] {
    this.place();
    const r = this.regions.get(name)!;
    const inside = (k: number) => (name === "white" ? 0.5 : Math.min(1, Math.max(0, k)));
    return [
      (r.x + inside(u) * r.w * r.px) / this.width,
      1 - (r.y + (1 - inside(v)) * r.h * r.px) / this.height,
    ];
  }

  private paint(g: CanvasRenderingContext2D): void {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, this.width, this.height);
    for (const r of this.regions.values()) {
      const [w, h] = [r.w * r.px, r.h * r.px];
      g.save();
      g.beginPath();
      g.rect(r.x - BLEED, r.y - BLEED, w + GAP, h + GAP);
      g.clip();
      g.fillStyle = r.ground;
      g.fillRect(r.x - BLEED, r.y - BLEED, w + GAP, h + GAP);
      for (const ink of r.inks) {
        g.save();
        g.translate(r.x, r.y);
        g.scale(w / ink.w, h / ink.h);
        ink.draw(g, ink.w, ink.h);
        g.restore();
      }
      g.restore();
    }
  }

  texture(): THREE.CanvasTexture {
    if (this.drawn) return this.drawn;
    this.place();
    this.drawn = canvasTexture(this.width, this.height, (g) => this.paint(g), true);
    return this.drawn;
  }

  /** Something on it has loaded since (a logo): drawn again. */
  redraw(): void {
    if (!this.drawn) return;
    this.paint((this.drawn.image as HTMLCanvasElement).getContext("2d")!);
    this.drawn.needsUpdate = true;
  }
}
