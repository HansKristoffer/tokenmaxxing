/**
 * What a player holds is saved by id: item ids in bags, look indices in looks, pet looks by their place in
 * `PET_VARIANTS`, dances by index. `item-ids.json` is every one of them as it shipped, so an id that goes away or
 * starts meaning something else fails here instead of in someone's bag. New ones are added to the file with
 * `UPDATE_ITEM_IDS=1 bun test core/test/item-ids.test.ts`, which never changes what is there.
 */
import { expect, test } from "bun:test";
import { join } from "node:path";
import { DANCES } from "../src/dances.ts";
import { PET_VARIANTS } from "../src/pets.ts";
import { ITEMS } from "../src/shop.ts";

interface Pinned {
  /** Item id to its name. */
  items: Record<string, string>;
  /** Pet index to its variants, in order. */
  petVariants: Record<string, string[]>;
  /** Dance index to its move. */
  dances: Record<string, string>;
}

const FILE = join(import.meta.dir, "item-ids.json");
const pinned: Pinned = await Bun.file(FILE).json();

const now: Pinned = {
  items: Object.fromEntries(ITEMS.map((i) => [i.id, i.name])),
  petVariants: Object.fromEntries(Object.entries(PET_VARIANTS).map(([pet, ids]) => [pet, [...ids]])),
  dances: Object.fromEntries(DANCES.map((d) => [String(d.index), d.move])),
};

if (process.env.UPDATE_ITEM_IDS === "1") {
  const merged: Pinned = {
    items: { ...now.items, ...pinned.items },
    petVariants: Object.fromEntries(
      Object.entries(now.petVariants).map(([pet, ids]) => {
        const kept = pinned.petVariants[pet] ?? [];
        return [pet, [...kept, ...ids.slice(kept.length)]];
      }),
    ),
    dances: { ...now.dances, ...pinned.dances },
  };
  await Bun.write(FILE, `${JSON.stringify(merged, null, 2)}\n`);
  Bun.spawnSync(["bun", "fmt", "--no-script", FILE]);
  Object.assign(pinned, merged);
}

test("every item anyone may hold keeps its id and its name (a rename is an edit to item-ids.json)", () => {
  const changed = Object.entries(pinned.items).filter(([id, name]) => now.items[id] !== name);
  expect(changed).toEqual([]);
});

test("pet looks and dances keep their places; new ones go on the end", () => {
  for (const [pet, ids] of Object.entries(pinned.petVariants))
    expect(now.petVariants[pet]?.slice(0, ids.length)).toEqual(ids);
  for (const [index, move] of Object.entries(pinned.dances)) expect(now.dances[index]).toBe(move);
});

test("item-ids.json knows every item, pet look and dance (UPDATE_ITEM_IDS=1 adds new ones)", () => {
  expect(Object.keys(now.items).filter((id) => !(id in pinned.items))).toEqual([]);
  for (const [pet, ids] of Object.entries(now.petVariants))
    expect(ids.length).toBe(pinned.petVariants[pet]?.length ?? 0);
  expect(Object.keys(now.dances).filter((index) => !(index in pinned.dances))).toEqual([]);
});
