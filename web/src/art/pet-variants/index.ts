import { PET_VARIANTS } from "@tokenmaxxing/core/pets.ts";
import { CAT_SWAPS } from "./cat.ts";
import { DOG_SWAPS } from "./dog.ts";
import { DOG_SHAPES } from "./dog-shapes.ts";
import { DRAGON_SWAPS } from "./dragon.ts";
import { DUCK_SWAPS } from "./duck.ts";
import { NAMED } from "./named.ts";
import { CAT_SHAPES, DRAGON_SHAPES, DUCK_SHAPES, PANDA_SHAPES } from "./other-shapes.ts";
import { PANDA_SWAPS } from "./panda.ts";
import type { PetVariant } from "./types.ts";

/** Every variation's art, by pet then id. */
const ART: Record<number, PetVariant[]> = {
  1: [...DUCK_SWAPS, ...DUCK_SHAPES],
  2: [...CAT_SWAPS, ...CAT_SHAPES],
  3: [...DOG_SWAPS, ...DOG_SHAPES],
  4: [...DRAGON_SWAPS, ...DRAGON_SHAPES],
  5: [...PANDA_SWAPS, ...PANDA_SHAPES],
};

/** The art of `pet`'s variation `variant` (1-based, as in `Look.petVariant`), or null for the original. */
export function variantArt(pet: number, variant: number): PetVariant | null {
  const id = PET_VARIANTS[pet]?.[variant - 1];
  if (!id) return null;
  return ART[pet]?.find((v) => v.id === id) ?? null;
}

/** The costume `id` (from `petOutfit`), or null. */
export function outfitArt(id: string | null): PetVariant | null {
  if (!id) return null;
  return NAMED.find((v) => v.id === id) ?? null;
}
