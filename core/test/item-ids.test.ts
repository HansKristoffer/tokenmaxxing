/**
 * What a player holds is saved by id: item ids in bags, look indices in looks, pet looks by their place in
 * `PET_VARIANTS`, dances by index, catches in fishing journals. `item-ids.json` is every one of them as it shipped,
 * so an id that goes away or starts meaning something else fails here instead of in someone's bag. New ones are
 * added to the file with `UPDATE_ITEM_IDS=1 bun test core/test/item-ids.test.ts`, which never changes what is there.
 */
import { expect, test } from "bun:test";
import { join } from "node:path";
import { DANCES } from "../src/dances.ts";
import { FISH } from "../src/fishing.ts";
import { PET_VARIANTS } from "../src/pets.ts";
import { ITEMS } from "../src/shop.ts";

/** Id to name: item ids, dance indices, fish ids. */
const NAMED = ["items", "dances", "fish"] as const;

type Pinned = Record<(typeof NAMED)[number], Record<string, string>> & {
  /** Pet index to its variants, in order. */
  petVariants: Record<string, string[]>;
};

const FILE = join(import.meta.dir, "item-ids.json");
const pinned: Pinned = await Bun.file(FILE).json();

const now: Pinned = {
  items: Object.fromEntries(ITEMS.map((i) => [i.id, i.name])),
  dances: Object.fromEntries(DANCES.map((d) => [String(d.index), d.move])),
  fish: Object.fromEntries(FISH.map((f) => [f.id, f.name])),
  petVariants: Object.fromEntries(Object.entries(PET_VARIANTS).map(([pet, ids]) => [pet, [...ids]])),
};

if (process.env.UPDATE_ITEM_IDS === "1") {
  const merged = { ...pinned };
  for (const key of NAMED) merged[key] = { ...now[key], ...pinned[key] };
  merged.petVariants = Object.fromEntries(
    Object.entries(now.petVariants).map(([pet, ids]) => {
      const kept = pinned.petVariants[pet] ?? [];
      return [pet, [...kept, ...ids.slice(kept.length)]];
    }),
  );
  await Bun.write(FILE, `${JSON.stringify(merged, null, 2)}\n`);
  Bun.spawnSync(["bun", "fmt", "--no-script", FILE]);
  Object.assign(pinned, merged);
}

test("everything anyone may hold keeps its id and its name (a rename is an edit to item-ids.json)", () => {
  for (const key of NAMED) {
    const changed = Object.entries(pinned[key]).filter(([id, name]) => now[key][id] !== name);
    expect(changed, key).toEqual([]);
  }
});

test("pet looks keep their places; new ones go on the end", () => {
  for (const [pet, ids] of Object.entries(pinned.petVariants))
    expect(now.petVariants[pet]?.slice(0, ids.length)).toEqual(ids);
});

test("item-ids.json knows every item, dance, fish and pet look (UPDATE_ITEM_IDS=1 adds new ones)", () => {
  for (const key of NAMED)
    expect(
      Object.keys(now[key]).filter((id) => !(id in pinned[key])),
      key,
    ).toEqual([]);
  for (const [pet, ids] of Object.entries(now.petVariants))
    expect(ids.length).toBe(pinned.petVariants[pet]?.length ?? 0);
});
