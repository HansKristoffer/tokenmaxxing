import { expect } from "bun:test";
import { type GameMap, MAPS } from "@tokenmaxxing/core/maps.ts";
import { lookWith } from "@tokenmaxxing/core/world.ts";
import * as THREE from "three";
import { Pen } from "../src/art/pixels.ts";
import type { LiveFrame } from "../src/render3d/rooms/rooms.ts";
import type { LayerCtx } from "../src/render3d/town/seasonal3d.ts";

/** The first of everything a character always has, and nothing worn. */
export const BARE_LOOK = lookWith({ style: 0, skin: 0, hair: 0, outfit: 0 });

/**
 * Puts a `localStorage` in place that keeps what it is given (the headless one forgets), and returns what it holds.
 * Call it before importing a module that reads its storage on import.
 */
export function keptStorage(): Map<string, string> {
  const kept = new Map<string, string>();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => kept.get(k) ?? null,
      setItem: (k: string, v: string) => void kept.set(k, v),
      removeItem: (k: string) => void kept.delete(k),
    },
  });
  return kept;
}

/** Every row is a line of `pal`'s characters (or `.`), no wider than `width` (16, the character's frame). */
export const checkRows = (what: string, rows: readonly string[], pal: Record<string, string>, width = 16) => {
  for (const [y, row] of rows.entries()) {
    expect(row.length, `${what} row ${y} is ${row.length} wide`).toBeLessThanOrEqual(width);
    for (const c of row)
      if (c !== ".") expect(pal[c], `${what} row ${y}: "${c}" is not in the palette`).toBeDefined();
  }
};

/** A pen that records every paint and whether it lands inside a `w` by `h` canvas, so a sprite can be checked without one. */
export const recorder = (w: number, h: number) => {
  const bad: string[] = [];
  const colors = new Set<string>();
  let painted = 0;
  const g = {
    fillStyle: "",
    fillRect(x: number, y: number, rw: number, rh: number) {
      if (rw <= 0 || rh <= 0) return;
      painted++;
      colors.add(this.fillStyle);
      if (![x, y, rw, rh].every(Number.isInteger) || x < 0 || y < 0 || x + rw > w || y + rh > h)
        bad.push(`${x},${y} ${rw}x${rh}`);
    },
  };
  return { pen: new Pen(g as unknown as CanvasRenderingContext2D), bad, painted: () => painted, colors };
};

/** How many meshes `o` holds, hidden ones included. */
export const countMeshes = (o: THREE.Object3D): number => {
  let n = 0;
  o.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) n++;
  });
  return n;
};

/** The height of `o`'s lowest point in its parent's space. Takes it off its parent. */
export const lowestOf = (o: THREE.Object3D): number => {
  o.removeFromParent();
  return new THREE.Box3().setFromObject(o).min.y;
};

/** A canvas `recordingDocument` made: its size, every rect painted on it, and those off it or off whole pixels. */
export interface RecordedCanvas {
  width: number;
  height: number;
  paints: string[];
  bad: string[];
}

/** Puts a `document` in place whose canvases record what is painted on them; returns the canvases it makes. */
export function recordingDocument(): RecordedCanvas[] {
  const made: RecordedCanvas[] = [];
  (globalThis as { document?: unknown }).document = {
    createElement: () => {
      const canvas: RecordedCanvas = { width: 0, height: 0, paints: [], bad: [] };
      const g = {
        fillStyle: "",
        fillRect(x: number, y: number, w: number, h: number) {
          if (w <= 0 || h <= 0) return;
          canvas.paints.push(`${g.fillStyle}@${x},${y},${w},${h}`);
          const off = x < 0 || y < 0 || x + w > canvas.width || y + h > canvas.height;
          if (off || ![x, y, w, h].every(Number.isInteger))
            canvas.bad.push(`${x},${y} ${w}x${h} in ${canvas.width}x${canvas.height}`);
        },
        clearRect() {},
        drawImage() {},
      };
      made.push(canvas);
      return Object.assign(canvas, { getContext: () => g });
    },
  };
  return made;
}

/**
 * What a 2D town layer draws, with everything in view: its `items` (drawn too), its `labels` and every image, `h` high,
 * with its top left corner at (x, y).
 */
export function record2D(draw: (f: never) => void) {
  const items: { y: number; draw: () => void }[] = [];
  const labels: (() => void)[] = [];
  const images: { x: number; y: number; h: number }[] = [];
  const paints = {
    drawImage: (s: { height: number }, x: number, y: number) => images.push({ x, y, h: s.height }),
  };
  const g = new Proxy(paints, { get: (t, k) => (k in t ? t[k as keyof typeof t] : () => {}) });
  const view = { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 };
  const toScreen = (x: number, y: number) => [x, y];
  draw({ g, items, labels, now: 0, dpr: 1, scale: 1, view, toScreen } as never);
  for (const i of items) i.draw();
  return { items, labels, images };
}

/** What a 3D town layer is built from, in a test: tiles to world units, the map (the town by default), an empty scene. */
export const layerAt = (toWorld: LayerCtx["toWorld"], map: GameMap = MAPS.town): LayerCtx => ({
  map,
  toWorld,
  scene: new THREE.Group(),
});

/** A frame `t` seconds in, for a layer's `update`, with the player at `me` (world x, z) or away. */
export const frameAt = (t: number, me: [number, number] | null = null): LiveFrame =>
  ({ t, now: t * 1000, dt: 0.016, me, calm: false, density: 1 }) as unknown as LiveFrame;
