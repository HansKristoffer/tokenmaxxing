/**
 * The barber's catalogue: what the 2D game lets you change about a face and a head.
 *  - style / skin / hair: the Bag's You tab, free. The colours are `SKINS` and `HAIRS` in `web/src/art/palette.ts`;
 *    the 2D game has no names for colours, these are ours.
 *  - face: `look.glasses` 1 to 20 from core (the shop's three glasses and the head pack's face things). Two of
 *    those are facial hair.
 * Ids are `<slot>.<index>` like the 2D shop's; `style.`, `skin.` and `hair.` index the free `Look` fields.
 */
import type { Rarity } from "@tokenmaxxing/core/rarity.ts";
import { itemById } from "@tokenmaxxing/core/shop.ts";
import { STYLE_NAMES } from "@tokenmaxxing/core/world.ts";

export type FaceSlot = "style" | "skin" | "hair" | "glasses";

export interface BarberRow {
  id: string;
  slot: FaceSlot;
  /** The value of `look[slot]` when worn. */
  index: number;
  name: string;
  price: number;
  level?: number;
  rarity?: Rarity;
  blurb: string;
}

const SKIN_NAMES = ["Porcelain", "Sand", "Caramel", "Umber"] as const;
const HAIR_NAMES = ["Espresso", "Chestnut", "Ginger", "Blonde", "Midnight", "Auburn"] as const;

const free = (slot: FaceSlot, names: readonly string[], suffix = ""): BarberRow[] =>
  names.map((name, index) => ({
    id: `${slot}.${index}`,
    slot,
    index,
    name: `${name}${suffix}`,
    price: 0,
    blurb: "Free from the character creator.",
  }));

export const STYLE_ROWS: readonly BarberRow[] = free("style", STYLE_NAMES);
export const SKIN_ROWS: readonly BarberRow[] = free("skin", SKIN_NAMES, " skin");
export const HAIR_ROWS: readonly BarberRow[] = free("hair", HAIR_NAMES, " hair");

/** Core has no blurb for the shop's first three glasses. */
const GLASSES_BLURBS: Record<number, string> = {
  1: "Round and bookish.",
  2: "Too bright to look at.",
  3: "Love at first sight.",
};

export const FACE_ROWS: readonly BarberRow[] = Array.from({ length: 20 }, (_, i) => {
  const item = itemById(`glasses.${i + 1}`)!;
  return {
    id: item.id,
    slot: "glasses",
    index: item.index,
    name: item.name,
    price: item.price,
    ...(item.level !== undefined && { level: item.level }),
    ...(item.rarity && { rarity: item.rarity }),
    blurb: item.blurb ?? GLASSES_BLURBS[item.index] ?? "",
  };
});

const FACIAL_HAIR_IDS = ["glasses.6", "glasses.14"];
/** The two face things that are hair, the moustache and the beard, grown in your hair colour. */
export const FACIAL_HAIR_ROWS: readonly BarberRow[] = FACE_ROWS.filter((row) =>
  FACIAL_HAIR_IDS.includes(row.id),
);
/** The rest: glasses, masks and goggles. */
export const PLAIN_FACE_ROWS: readonly BarberRow[] = FACE_ROWS.filter(
  (row) => !FACIAL_HAIR_IDS.includes(row.id),
);
