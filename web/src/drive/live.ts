/**
 * What the cars' picture and sound are drawn from, frame by frame: every car where it is shown this frame (mine as my
 * own game has it, the others a moment ago), written once a frame by `session.ts` and only read by the renderers and
 * the sounds. No React and no three.js.
 */
import type { Car, CarModel, CarReport } from "@tokenmaxxing/core/cars.ts";

export interface ShownCar extends CarReport {
  car: Car;
  model: CarModel;
  /** I'm in it. */
  mine: boolean;
  /** Tiles its wheels have rolled in all, backwards counting back. */
  rolled: number;
  /** Radians the body rolls (roof towards the car's right is positive) and its nose dips. */
  lean: number;
  dive: number;
  brake: boolean;
  reverse: boolean;
  lights: boolean;
  sliding: boolean;
}

/** How the town is seen from a car: behind it, or from above as on foot. */
export type DriveView = "behind" | "above";

export const live = {
  cars: new Map<number, ShownCar>(),
  /** The car I'm in, by id. */
  mine: null as number | null,
  view: "behind" as DriveView,
  /** Near, far, bonnet: `session.ts`'s camera. */
  distance: 0,
  /** Which car a click at this point of the window is on; the 3D renderer's, while it draws them. */
  pick: null as ((clientX: number, clientY: number) => number | null) | null,
};

export const myCar = (): ShownCar | null => (live.mine === null ? null : (live.cars.get(live.mine) ?? null));
