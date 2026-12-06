/**
 * What the pet store sells, from core: the shop's pets and the level-30 orb (`pet.1` to `pet.6`) and the pet gear
 * (`petwear.<n>`). A pet's looks (`PET_VARIANTS`) come with it, so a variant has no price of its own.
 */
import { PET_VARIANTS } from "@tokenmaxxing/core/pets.ts";
import { type Rarity, rarityOf } from "@tokenmaxxing/core/rarity.ts";
import { ITEMS, itemById } from "@tokenmaxxing/core/shop.ts";

export interface ShopPet {
  /** `pet.<index>`, like the 2D item id. */
  id: string;
  /** `Look.pet`. */
  index: number;
  name: string;
  species: "duck" | "cat" | "dog" | "dragon" | "panda" | "orb";
  price: number;
  /** Granted at this level; never sold. */
  level?: number;
  /** The looks it comes in besides the shop's own (`Look.petVariant` n is the n-th, from 1). */
  variants: readonly string[];
}

const SPECIES = ["duck", "cat", "dog", "dragon", "panda", "orb"] as const;

export const CATALOG_PETS: readonly ShopPet[] = SPECIES.map((species, i) => {
  const item = itemById(`pet.${i + 1}`)!;
  return {
    id: item.id,
    index: item.index,
    name: item.name,
    species,
    price: item.price,
    ...(item.level !== undefined && { level: item.level }),
    variants: PET_VARIANTS[item.index] ?? [],
  };
});

export interface ShopPetwear {
  /** `petwear.<index>`. */
  id: string;
  index: number;
  name: string;
  price: number;
  rarity: Rarity;
  blurb: string;
}

export const SHOP_PETWEAR: readonly ShopPetwear[] = ITEMS.filter((item) => item.slot === "petwear").map(
  (item) => ({
    id: item.id,
    index: item.index,
    name: item.name,
    price: item.price,
    rarity: rarityOf(item),
    blurb: item.blurb ?? "",
  }),
);
