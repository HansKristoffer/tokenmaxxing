/**
 * What a quarter's builder (`lilleby3d.ts`, `nusantaramini3d.ts`) is given and gives back. It draws everything on its
 * quarter's ground but the ground itself: the grass, paths, cobbles and flowers, the pond with its lilies and jetty are
 * the town's (`terrain3d.ts`, `coast3d.ts`), and so are the posts in its ways in. The hedges, walls and trees on its
 * tiles are the quarter's own.
 */
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import type * as THREE from "three";
import type { LiveFrame } from "../rooms/rooms.ts";

export interface QuarterCtx {
  /** The middle of a tile in world units (x, z). */
  toWorld: (tx: number, ty: number) => [number, number];
  /** The season as the town is built for it. */
  look: SeasonLook;
  /** Bare, damp ground round (x, z), in world units: the grass thins out there. */
  shade: (x: number, z: number, r: number) => void;
  /** No grass and no reeds grow within these world units: under a house, a floor, a boat. */
  footprint: (x0: number, z0: number, x1: number, z1: number) => void;
}

export interface Quarter3d {
  /**
   * Placed in the town's world units. It is there before the plants grow, so `plant()` markers in it are leaves like any
   * other's, and before the batching, so what moves is `userData.live`. Its ticks are taken with the town's.
   */
  group: THREE.Object3D;
  /** In world units: where one sits, how high, and which way one looks then. */
  seats: readonly { at: [number, number]; y: number; turn: number }[];
  /** Once a frame while one is in town. */
  update?: (f: LiveFrame) => void;
  /** Lets go of what the group does not hold: `onThing`, sounds. */
  dispose: () => void;
}

export type BuildQuarter = (ctx: QuarterCtx) => Quarter3d;
