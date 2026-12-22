import { describe, expect, test } from "bun:test";
import { CASE_BASE } from "../src/case.ts";
import { JULEMARKED_BASE } from "../src/case-julemarked.ts";
import { NUSANTARA_BASE } from "../src/case-nusantara.ts";
import { RAGNAROK_BASE } from "../src/case-ragnarok.ts";
import { CASES, caseById, caseOfItem, NATMARKED_CASES, rollCase } from "../src/cases.ts";
import { GUN_IDS } from "../src/fps/guns.ts";
import { RARITIES } from "../src/rarity.ts";
import { canDropIn, ITEMS, type Item, isTradeable, itemById } from "../src/shop.ts";
import { SKINS, skinItem, skinName } from "../src/skins.ts";
import { defaultLook, parseLook } from "../src/world.ts";

/** Every case pack: where its look indices start, what a key costs, who sells it, and its furniture's characters. */
const PACKS = [
  { id: "night-market", base: CASE_BASE, keyPrice: 75, shop: "natmarked", chars: "ЖЩЯФДЦ" },
  { id: "nusantara", base: NUSANTARA_BASE, keyPrice: 100, shop: "natmarked", chars: "БГШЭЮЙ" },
  { id: "ragnarok-eve", base: RAGNAROK_BASE, keyPrice: 100, shop: "natmarked", chars: "ЗЫЧНТХ" },
  { id: "julemarked", base: JULEMARKED_BASE, keyPrice: 100, shop: "julemarked", chars: "ЪЄЂЋЏЉ" },
] as const;

const tiers = (items: readonly Item[]) =>
  RARITIES.map((r) => items.filter((i) => (i.rarity ?? "common") === r).length);

/** A small seeded generator, so the roll test is repeatable. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test("the cases, in shelf order", () => {
  expect(CASES.map((c) => c.id)).toEqual([...PACKS.map((p) => p.id), "ship-it"]);
  // Natmarked's fourth shelf; the three before it stay where they were.
  expect(NATMARKED_CASES.map((c) => c.id)).toEqual(["night-market", "nusantara", "ragnarok-eve"]);
});

test("a look's aura: none is saved without the field, an aura from a case is worn, any other number refuses it", () => {
  const look = defaultLook(1);
  expect(parseLook(look)?.aura).toBeUndefined();
  expect(parseLook({ ...look, aura: 0 })).toEqual(look);
  expect(parseLook({ ...look, aura: 300 })?.aura).toBe(300);
  for (const aura of [1, 304, 999, 1.5, "300"]) expect(parseLook({ ...look, aura })).toBeNull();
});

describe.each([...PACKS])("the $id case", ({ id, base, keyPrice, shop, chars }) => {
  const def = caseById(id)!;
  const wearables = def.items.filter((i) => i.slot !== "furniture");
  const pieces = def.items.filter((i) => i.slot === "furniture");

  test("its key, its shop, and the standard odds, guarantee and reroll", () => {
    expect(def).toMatchObject({ keyPrice, shop, rareWithin: 10, dupeRerolls: 1 });
    expect(def.odds).toEqual(caseById("night-market")!.odds);
    expect(Object.values(def.odds).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 10);
  });

  test("30 wearables split 11/6/5/4/4 with every legendary an aura, and 6 pieces split 3/2/1", () => {
    expect(tiers(wearables)).toEqual([11, 6, 5, 4, 4]);
    expect(wearables.filter((i) => i.rarity === "legendary").every((i) => i.slot === "aura")).toBe(true);
    expect(tiers(pieces)).toEqual([3, 2, 1, 0, 0]);
    expect(new Set(def.items.map((i) => i.name.toLowerCase())).size).toBe(def.items.length);
  });

  test("each wearable is free and tradeable, at its base plus n, each slot counting up from 0", () => {
    for (const i of wearables) {
      expect(i).toMatchObject({ id: `${i.slot}.${i.index}`, price: 0, tradeable: true, case: true });
      expect(i.blurb?.length).toBeGreaterThan(0);
    }
    for (const slot of new Set(wearables.map((i) => i.slot))) {
      const at = wearables
        .filter((i) => i.slot === slot)
        .map((i) => i.index)
        .sort((a, b) => a - b);
      expect(at).toEqual(at.map((_, n) => base + n));
    }
  });

  test("a look wears each one, and refuses the next index in its slot", () => {
    const look = defaultLook(1);
    for (const i of wearables)
      expect(parseLook({ ...look, [i.slot]: i.index })?.[i.slot as "hat"]).toBe(i.index);
    for (const slot of new Set(wearables.map((i) => i.slot))) {
      const next = base + wearables.filter((i) => i.slot === slot).length;
      expect(parseLook({ ...look, [slot]: next })).toBeNull();
    }
  });

  test("its pieces: these characters, free, tradeable, and put down only in the owner's own office", () => {
    expect(pieces.map((i) => i.id)).toEqual([...chars].map((ch) => `furn.${ch}`));
    for (const i of pieces) {
      expect(i).toMatchObject({ price: 0, tradeable: true, case: true, home: true });
      expect(canDropIn(i.id, "office:7", 7)).toBe(true);
      expect(canDropIn(i.id, "office:8", 7)).toBe(false);
      expect(canDropIn(i.id, "hq:1", 7)).toBe(false);
    }
  });

  test("a roll gives only its own items, reaches every one, and each belongs to this case alone", () => {
    const rand = seeded(11);
    const seen = new Set<string>();
    for (let n = 0; n < 20_000; n++) seen.add(rollCase(def, rand, new Set(), n % 10).item.id);
    expect([...seen].sort()).toEqual(def.items.map((i) => i.id).sort());
    for (const i of def.items) expect(caseOfItem(i.id)).toBe(def);
  });
});

describe("the ship-it case", () => {
  const def = caseById("ship-it")!;

  test("its key, its shop, and the standard odds, guarantee and reroll", () => {
    expect(def).toMatchObject({ keyPrice: 75, shop: "guns", rareWithin: 10, dupeRerolls: 1 });
    expect(def.odds).toEqual(caseById("night-market")!.odds);
  });

  test("nothing but skins, some of every tier, each for a gun there is and no two on a gun alike", () => {
    expect(def.items.map((i) => i.id)).toEqual(SKINS.map((s) => skinItem(s.index)));
    expect(tiers(def.items).every((n) => n > 0)).toBe(true);
    for (const s of SKINS) expect(GUN_IDS).toContain(s.gun);
    expect(new Set(SKINS.map(skinName)).size).toBe(SKINS.length);
    expect(new Set(SKINS.map((s) => `${s.shape ?? s.gun} ${s.finish}`)).size).toBe(SKINS.length);
  });

  test("each is a free thing in the bag that changes hands and is never worn in town, listed once", () => {
    for (const i of def.items) {
      expect(i).toMatchObject({
        slot: "paint",
        id: skinItem(i.index),
        price: 0,
        tradeable: true,
        case: true,
      });
      expect(i.blurb?.length).toBeGreaterThan(0);
      expect(itemById(i.id)).toBe(i);
      expect(isTradeable(i.id)).toBe(true);
      expect(canDropIn(i.id, "town", 7)).toBe(true);
      expect(ITEMS.filter((o) => o.id === i.id)).toHaveLength(1);
    }
  });

  test("a roll gives only skins, reaches every one, and each belongs to this case alone", () => {
    const rand = seeded(11);
    const seen = new Set<string>();
    for (let n = 0; n < 20_000; n++) seen.add(rollCase(def, rand, new Set(), n % 10).item.id);
    expect([...seen].sort()).toEqual(def.items.map((i) => i.id).sort());
    for (const i of def.items) expect(caseOfItem(i.id)).toBe(def);
  });
});
