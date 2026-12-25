import { C } from "../palette.ts";
import { PETS } from "../pets.ts";
import { liftedSwap, line, type PetVariant, swap } from "./types.ts";

// Pet 5 is the panda. The index is fixed, so the lookup cannot miss.
const BASE = PETS[5]!;

/** Colour swaps of the panda. Shapes are in other-shapes.ts. */
export const PANDA_SWAPS: PetVariant[] = [
  // Qinling: the rare brown-and-cream panda.
  swap(BASE, "qinling", "Qinling panda", { w: "#f3e2c4", k: "#8a5a3a", n: C.ink }),
  // Polar cub: white, blue-grey where the black was, dark eyes and nose.
  liftedSwap(BASE, "polar", "Polar cub", { w: "#f7fbfd", k: "#9fb4c7", p: "#2b2433" }, line(3, 8, 9, "p")),
  // Albino: all white with soft pink-lilac shading, pink inner ears and nose, red-pink eyes.
  liftedSwap(
    BASE,
    "albino",
    "Albino panda",
    { w: "#fffafc", k: "#e4c6ee", p: "#ff2f68", n: "#ff7fa8", q: "#ffa6c4" },
    [
      [1, 7, "q"],
      [1, 9, "q"],
      [3, 8, "w"],
      [3, 9, "p"],
    ],
  ),
];
