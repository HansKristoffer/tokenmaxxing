import { expect, test } from "bun:test";
import {
  PRESTIGE_BASE,
  PRESTIGE_ITEMS,
  PRESTIGE_PIECES,
  PRESTIGE_TRACKS,
  prestigeTag,
  prestigeTrophyId,
  RUN_LEVEL_COINS,
  RUN_LEVELS,
  runLevelCoins,
  trophyItems,
} from "../src/prestige.ts";
import { canDropIn, isTradeable, itemAt, itemById } from "../src/shop.ts";

test("five tracks, four wearables each, at 700 up, never sold or traded", () => {
  expect(PRESTIGE_TRACKS).toHaveLength(5);
  expect(PRESTIGE_ITEMS).toHaveLength(20);
  for (const slot of ["hat", "outfit", "back", "aura"]) {
    const at = PRESTIGE_ITEMS.filter((i) => i.slot === slot).map((i) => i.index);
    expect(at).toEqual([0, 1, 2, 3, 4].map((n) => PRESTIGE_BASE + n));
  }
  for (const i of PRESTIGE_ITEMS) {
    expect(i.price).toBe(0);
    expect(i.tradeable).toBe(false);
    expect(itemAt(i.slot, i.index)).toBe(i);
  }
  expect(new Set(PRESTIGE_ITEMS.map((i) => i.name)).size).toBe(20);
});

test("each track's trophy: a piece with its track's name and footprint, on a character that never moves", () => {
  expect(PRESTIGE_PIECES.map((p) => [p.ch, p.name, p.w, p.art])).toEqual(
    PRESTIGE_TRACKS.map((t, i) => ["ЛПУИЬ"[i], t.trophy.name, t.trophy.w, `prestige-trophy-${t.rank}`]),
  );
  expect(prestigeTrophyId(1)).toBe("furn.Л");
  expect(prestigeTrophyId(0)).toBeUndefined();
  expect(prestigeTrophyId(PRESTIGE_TRACKS.length + 1)).toBeUndefined();
});

test("a trophy is granted at run level 50, never traded, and goes down only in its owner's office", () => {
  expect(trophyItems(3, 49)).toEqual([]);
  expect(trophyItems(3, 50)).toEqual(["furn.У"]);
  expect(trophyItems(99, 50)).toEqual([]);
  for (const p of PRESTIGE_PIECES) {
    const item = itemById(`furn.${p.ch}`)!;
    expect(item).toMatchObject({ slot: "furniture", price: 0, tradeable: false, home: true });
    expect(item.case).toBeUndefined();
    expect(item.earned).toBeDefined();
    expect(isTradeable(item.id)).toBe(false);
    expect(canDropIn(item.id, "office:7", 7)).toBe(true);
    expect(canDropIn(item.id, "office:8", 7)).toBe(false);
    expect(canDropIn(item.id, "hq:1", 7)).toBe(false);
  }
});

test("a completed run pays 2,200 coins and the tag names the track", () => {
  let coins = 0;
  for (let l = 1; l <= RUN_LEVELS; l++) coins += runLevelCoins(l);
  expect(coins).toBe(2200);
  expect(runLevelCoins(7)).toBe(RUN_LEVEL_COINS);
  expect(prestigeTag(5)).toBe("Prestige V · Prismatic");
  expect(prestigeTag(6)).toBe("");
});
