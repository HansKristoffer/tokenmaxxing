/** The buildings that are always in town, as boxes round their doors. Sizes as the 3D models have them. */
import { JULE_GATE_DOOR } from "../julemarked.ts";
import { SHOP_DOOR_CHAR, SHOP_IDS, type ShopId } from "../shoprooms.ts";
import type { Stuff } from "./solids.ts";

type Put = (x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, stuff: Stuff) => void;

interface FixedFront {
  /** The door's tile, and which of them when there are several. */
  ch: string;
  at: number;
  /** Puts its boxes down: x from the door's middle, z from the top of the door's tile. */
  wall: (put: Put) => void;
}

/** How far back and how far out each shop's walls stand, the bay windows with them. */
const SHOP_DEPTH: Partial<Record<ShopId, [back: number, front: number]>> = {
  pets: [3.05, 1.15],
  clothes: [2.65, 1.3],
  barber: [2.65, 1.04],
};
const shopBox =
  (id: ShopId) =>
  (put: Put): void => {
    const [back, front] = SHOP_DEPTH[id] ?? [2.65, 0.97];
    put(-2.47, -back, 2.47, front, 0, 2.3, "wood");
    put(-2.6, -2.1, 2.6, 0.4, 2.3, 2.75, "stone");
    if (id !== "guns") return;
    // Arsenalet's sandbags, and the counter of its hatch.
    put(-2.55, 1.2, -0.62, 1.5, 0, 0.45, "dirt");
    put(0.82, 0.9, 2.42, 1.35, 0, 0.83, "wood");
  };

export const FIXED_FRONTS: readonly FixedFront[] = [
  {
    ch: "I",
    at: 0,
    wall: (put) => {
      put(-3.45, -2.85, 3.45, 0.4, 0, 1.9, "plaster");
      put(-3.5, -2.4, 3.5, -0.1, 1.9, 2.5, "stone");
      put(-3.5, -1.8, 3.5, -0.7, 2.5, 3.1, "stone");
      // The barrels and the bench by its door.
      put(-2.45, 0.65, -1.65, 1.25, 0, 0.44, "wood");
      put(1.75, 0.75, 2.65, 1.05, 0, 0.36, "wood");
    },
  },
  {
    ch: JULE_GATE_DOOR,
    at: 1,
    // Shut most of the year; open, it is somewhere to walk into, and nobody walks in anywhere in a fight.
    wall: (put) => put(-3.6, -2.05, 3.6, 0.75, 0, 2.6, "stone"),
  },
  ...SHOP_IDS.map((id) => ({ ch: SHOP_DOOR_CHAR[id], at: 0, wall: shopBox(id) })),
];
