import { describe, expect, test } from "bun:test";
import { MAPS } from "../src/maps.ts";
import { MARKET_SLOTS, slotAt, slotTile } from "../src/market.ts";
import { displayTab, SHOP_DISPLAY_CHAR, SHOPS } from "../src/shoprooms.ts";

describe("Torvehallen's floor", () => {
  const map = MAPS["shop-market"];

  test("every display tile is a slot, in order, and nothing else is", () => {
    const tiles = [...map.find(SHOP_DISPLAY_CHAR.market)];
    expect(MARKET_SLOTS).toBe(tiles.length);
    // Row by row, left to right: the back wall's sixteen, then the two rows of cases.
    tiles.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    tiles.forEach(([x, y], slot) => {
      expect(slotTile(slot)).toEqual([x, y]);
      expect(slotAt(x, y)).toBe(slot);
      expect(displayTab("market", x, y)).toBe("market");
    });
    expect(slotAt(0, 0)).toBeNull();
    expect(slotTile(MARKET_SLOTS)).toBeUndefined();
    expect(tiles.slice(0, 16).every(([, y]) => y === SHOPS.market.displays[0]![1])).toBe(true);
  });
});
