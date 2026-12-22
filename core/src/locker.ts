/**
 * What Arsenalet, the gun shop, sells: the guns of the shooter (`fps/guns.ts`) and camouflage to wear with them. A gun is
 * bought once and stays yours, like a dance. Camouflage is clothes like any other, worn in the town too, traded and
 * dropped; it is only sold here (`Item.shop`), so Thread & Token never lists it.
 *
 * Look indices count from `CAMO_BASE` (every range is listed at `itemAt` in `shop.ts`); the ids are in bags
 * (`core/test/item-ids.test.ts` pins them).
 */
import { GUN_IDS, GUNS, gunItem } from "./fps/guns.ts";
import type { Item } from "./shop.ts";

/** Look indices from here up to `CAMO_BASE + 99` are the gun shop's. */
export const CAMO_BASE = 1000;

interface Camo {
  slot: "outfit" | "hat" | "glasses";
  /** Look index is `CAMO_BASE + n`. */
  n: number;
  name: string;
  price: number;
  blurb: string;
}

// A catalog reads best one to a line.
// prettier-ignore
const CAMO: readonly Camo[] = [
  { slot: "outfit", n: 0, name: "Woodland camo", price: 180, blurb: "Green on green on brown. You are now a bush with opinions." },
  { slot: "outfit", n: 1, name: "Desert camo", price: 180, blurb: "There is no desert here. The beach will have to do." },
  { slot: "outfit", n: 2, name: "Snow camo", price: 220, blurb: "Works from December to March. The rest of the year you are a fridge." },
  { slot: "outfit", n: 3, name: "Night camo", price: 240, blurb: "Black on black. The bib gives you away, but it's the thought that counts." },
  { slot: "outfit", n: 4, name: "Diff camo", price: 400, blurb: "Small blocks of red and green. Nobody has ever reviewed you in full." },
  { slot: "hat", n: 0, name: "Boonie hat", price: 90, blurb: "Soft brim, string under the chin. Leaves are optional and encouraged." },
  { slot: "hat", n: 1, name: "Combat helmet", price: 160, blurb: "Rated for falling code. Bullets were not in the ticket." },
  { slot: "glasses", n: 0, name: "War paint", price: 60, blurb: "Two stripes under each eye. Meetings go noticeably faster." },
];

export const CAMO_ITEMS: readonly Item[] = CAMO.map((c) => ({
  id: `${c.slot}.${CAMO_BASE + c.n}`,
  slot: c.slot,
  index: CAMO_BASE + c.n,
  name: c.name,
  price: c.price,
  tradeable: true,
  blurb: c.blurb,
  shop: "guns",
}));

/** The guns that cost something; the free ones come with the job. `index` is the place in `GUN_IDS`: append only. */
export const GUN_ITEMS: readonly Item[] = GUN_IDS.flatMap((id, index): Item[] => {
  const { name, price, blurb } = GUNS[id];
  return price === 0
    ? []
    : [{ id: gunItem(id), slot: "gun", index, name, price, tradeable: false, blurb, shop: "guns" }];
});
