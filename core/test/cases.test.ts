import { describe, expect, test } from "bun:test";
import {
  CASE_SHELVES,
  type CaseDef,
  caseById,
  NATMARKED_CASES,
  rollCase,
  slideOfShelf,
  VENDOR_COINS,
} from "../src/cases.ts";
import { RARITIES, type Rarity } from "../src/rarity.ts";
import type { Item } from "../src/shop.ts";
import { SHOPS, shelfAt } from "../src/shoprooms.ts";

/** A small seeded generator, so the distribution test is repeatable. */
const seeded = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const night = caseById("night-market")!;
const fake = (id: string, rarity: Rarity): Item => ({
  id,
  slot: "hat",
  index: 0,
  name: id,
  price: 0,
  tradeable: true,
  rarity,
});
const mini = (items: Item[]): CaseDef => ({ ...night, items });
const none = new Set<string>();

describe("cases", () => {
  test("every case has a shelf on Natmarked's back wall", () => {
    // The Julemarked case is sold at its own stall, so only the Natmarked cases take a shelf.
    expect(NATMARKED_CASES.length).toBeLessThanOrEqual(CASE_SHELVES);
    expect(NATMARKED_CASES.map((c) => c.id)).not.toContain("julemarked");
  });

  test("E on a shelf opens the case on it: both tiles of a shelf, locked shelves on Coming soon", () => {
    const tiles = SHOPS.natmarked.displays.map(([x, y]) => shelfAt(x, y));
    expect(tiles).toEqual(Array.from({ length: CASE_SHELVES * 2 }, (_, i) => Math.floor(i / 2)));
    expect(shelfAt(0, 0)).toBeNull();
    // A case's shelf opens on that case; the counter (no shelf) on the first.
    for (let i = 0; i < NATMARKED_CASES.length; i++) expect(slideOfShelf(i)).toBe(i);
    expect(slideOfShelf(undefined)).toBe(0);
    // A shelf with no case yet opens the locked slide, one past the last case, while a shelf is empty.
    if (NATMARKED_CASES.length < CASE_SHELVES)
      expect(slideOfShelf(NATMARKED_CASES.length)).toBe(NATMARKED_CASES.length);
    expect(slideOfShelf(CASE_SHELVES + 3)).toBe(
      NATMARKED_CASES.length < CASE_SHELVES ? NATMARKED_CASES.length : 0,
    );
  });

  test("no case by an unknown id; the vendor pays by rarity", () => {
    expect(caseById("nope")).toBeUndefined();
    expect(VENDOR_COINS.legendary).toBe(50);
  });

  test("tier distribution over 200k rolls follows the odds", () => {
    // A pool with every tier, so nothing falls through.
    const def = mini(RARITIES.flatMap((r) => [fake(`${r}1`, r), fake(`${r}2`, r)]));
    const rand = seeded(42);
    const n = 200_000;
    const seen: Record<string, number> = {};
    for (let i = 0; i < n; i++) {
      const { tier } = rollCase(def, rand, none, 0);
      seen[tier] = (seen[tier] ?? 0) + 1;
    }
    for (const r of RARITIES) expect(Math.abs((seen[r] ?? 0) / n - def.odds[r])).toBeLessThan(0.006);
  });

  test("the tenth opening is rare or better after nine dry ones, whatever the dice say", () => {
    const def = mini(RARITIES.flatMap((r) => [fake(`${r}1`, r)]));
    const low = () => 0; // always common when unguaranteed
    expect(rollCase(def, low, none, 8).tier).toBe("common");
    expect(rollCase(def, low, none, 9).tier).toBe("rare");
    // Over a long run with a counter, no 10 in a row below rare.
    const rand = seeded(7);
    let dry = 0;
    let worst = 0;
    for (let i = 0; i < 50_000; i++) {
      const { tier } = rollCase(def, rand, none, dry);
      dry = RARITIES.indexOf(tier) >= 2 ? 0 : dry + 1;
      worst = Math.max(worst, dry);
    }
    expect(worst).toBeLessThanOrEqual(9);
  });

  test("a dupe is drawn again once, within its tier", () => {
    const def = mini([fake("a", "common"), fake("b", "common"), fake("c", "rare")]);
    const owned = new Set(["a"]);
    // First draw 0 -> a (owned), second 0.9 -> b.
    const seq = [0, 0, 0.9];
    expect(rollCase(def, () => seq.shift() ?? 0, owned, 0).item.id).toBe("b");
    // Both draws land on the owned one: it stays (one reroll only).
    const same = [0, 0, 0];
    expect(rollCase(def, () => same.shift() ?? 0, owned, 0).item.id).toBe("a");
    // Never leaves the tier.
    for (let i = 0; i < 100; i++) {
      const r = rollCase(def, seeded(i), new Set(["a", "b"]), 0);
      expect(r.item.rarity).toBe(r.tier);
    }
  });

  test("an empty tier falls to the next lower one with items", () => {
    const def = mini([fake("a", "common"), fake("r", "rare")]);
    // legendary roll (0.99) with no legendary, epic or uncommon items: lands on rare.
    expect(rollCase(def, () => 0.99, none, 0)).toMatchObject({ tier: "rare" });
    // uncommon roll (0.6) falls to common.
    const seq = [0.6, 0];
    expect(rollCase(def, () => seq.shift() ?? 0, none, 0).tier).toBe("common");
    // Nothing below common: goes up.
    const up = mini([fake("r", "rare")]);
    expect(rollCase(up, () => 0, none, 0).tier).toBe("rare");
  });
});
