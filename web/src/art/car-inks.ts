/** What the 2D cars (`cars2d.ts`) and the 2D bycykler and motorcycles (`bikes2d.ts`) share: colours, and how they turn. */
import type { P2 } from "./car-lines.ts";

export const CHROME = "#cdd5da";
export const LAMP = "#fff3cf";
export const TAIL = "#a3251f";
export const BRAKE = "#ff4a34";
/** The town's own wear it. */
export const BYBIL = "#2f9a52";

/** How much lighter a car is from above, and darker on the side that has the sun behind it. */
export const ABOVE = 0.16;
export const AWAY = -0.2;

/** How many ways a car can point. */
export const TURNS = 32;
export const turnOf = (a: number): number =>
  ((Math.round((a / (Math.PI * 2)) * TURNS) % TURNS) + TURNS) % TURNS;

export interface CarDress {
  /** One of the town's own. */
  town?: boolean;
  /** The company's colour. */
  firm?: string;
}
export interface CarLook extends CarDress {
  brake?: boolean;
  /** On two wheels only: how it leans and rears, as a `ShownCar` has it, and whether anybody holds it up. */
  lean?: number;
  dive?: number;
  ridden?: boolean;
}

/** The pixels of a sprite row by row, `""` where it is not; `y` is the row its middle on the ground is in. */
export interface CarPixels {
  size: number;
  rows: string[][];
  y: number;
}
export interface CarSprite {
  canvas: HTMLCanvasElement;
  /** The car's middle on the ground, in the sprite. */
  x: number;
  y: number;
}
/** Where the lamps are from the middle, in world pixels. */
export interface Lamps {
  head: P2[];
  tail: P2[];
}
