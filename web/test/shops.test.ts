import { expect, test } from "bun:test";
import { LEGEND, MAPS, townMap } from "@tokenmaxxing/core/maps.ts";
import {
  CASE_BOARD_AT,
  CASE_BOARD_TILE,
  SHOP_DOOR_CHAR,
  SHOP_IDS,
  SHOP_ROOM,
  SHOPS,
  type ShopId,
} from "@tokenmaxxing/core/shoprooms.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { type RecordedCanvas, recordingDocument } from "./support.ts";

/** Every canvas the art bakes, with its size and the rects painted on it. */
const canvases = recordingDocument();

const { objectAt } = await import("../src/art/objects.ts");
const { gunFront } = await import("../src/art/arsenalet.ts");
const { marketFront } = await import("../src/art/market.ts");
const { natmarkedFront } = await import("../src/art/natmarked.ts");
const { barTabSide } = await import("../src/art/tavern.ts");

test("every tile of every shop, and of the Tavern, draws on whole pixels inside its sprite", () => {
  const rooms = [MAPS.inn, ...SHOP_IDS.map((id) => MAPS[SHOP_ROOM[id]])];
  for (const map of rooms)
    for (let y = map.y0; y < map.y0 + map.height; y++)
      for (let x = map.x0; x < map.x0 + map.width; x++) objectAt(map, x, y);
  // And the storefronts in the town (its trees and fountain are older art).
  const town = townMap([]);
  for (const [x, y] of town.find("Ħ")) objectAt(town, x, y);
  expect(canvases.length).toBeGreaterThan(20);
  for (const c of canvases) expect(c.bad).toEqual([]);
});

test("Torvehallen: every display slot draws a case or a shelf, and the price tags draw inside their sprite", async () => {
  const { MARKET_SLOTS, slotTile } = await import("@tokenmaxxing/core/market.ts");
  const { priceTag, tagText } = await import("../src/art/market.ts");
  const before = canvases.length;
  const hall = MAPS["shop-market"];
  for (let slot = 0; slot < MARKET_SLOTS; slot++) {
    const [x, y] = slotTile(slot)!;
    expect(objectAt(hall, x, y)).not.toBeNull();
  }
  for (const price of [1, 99, 150, 999, 1000, 1200, 6000]) priceTag(price, price % 2 === 0);
  expect(canvases.length).toBeGreaterThan(before);
  for (const c of canvases.slice(before)) expect(c.bad).toEqual([]);
  expect([1, 999, 1000, 1200, 6000].map(tagText)).toEqual(["1", "999", "1K", "1.2K", "6K"]);
});

test("the storefronts are five tiles wide and four deep, with a door tile in the middle", () => {
  const town = townMap([]);
  // These are drawn on a canvas of their own and copied onto the front, which the recorder doesn't see.
  const copied: Partial<Record<ShopId, () => HTMLCanvasElement>> = {
    natmarked: natmarkedFront,
    market: marketFront,
    guns: gunFront,
  };
  for (const id of SHOP_IDS) {
    const [dx, dy] = town.find(SHOP_DOOR_CHAR[id])[0]!;
    const front = objectAt(town, dx - 2, dy - 3)!.canvas as unknown as (typeof canvases)[number];
    expect([front.width, front.height], id).toEqual([5 * TILE, 4 * TILE]);
    const drawn = (copied[id]?.() ?? front) as unknown as typeof front;
    expect(drawn.paints.length, id).toBeGreaterThan(40);
    // Only the top-left tile of the front draws it.
    expect(objectAt(town, dx - 1, dy - 3)).toBeNull();
    expect(objectAt(town, dx, dy)).toBeNull();
  }
});

test("the awnings are striped in both their colours", async () => {
  const { storefront } = await import("../src/art/shops.ts");
  for (const id of ["furniture", "clothes", "barber", "pets", "market"] as const) {
    const { paints } = storefront(id) as unknown as RecordedCanvas;
    const stripes = paints.filter((r) => r.endsWith(",21,4,4")).map((r) => r.split("@")[0]);
    expect(new Set(stripes).size, id).toBe(2);
    expect(stripes[0], id).not.toBe(stripes[1]);
  }
});

test("only Natmarked's displays are its glowing cabinets", async () => {
  const { natShelf } = await import("../src/art/natmarked.ts");
  for (const id of ["furniture", "clothes", "barber"] as const) {
    const [x, y] = SHOPS[id].displays[0]!;
    expect(objectAt(MAPS[SHOP_ROOM[id]], x, y)!.canvas, id).not.toBe(natShelf(x));
  }
});

test("the windmill's tower draws on whole pixels inside its sprite", async () => {
  const { millTower } = await import("../src/art/windmill.ts");
  expect((millTower() as unknown as RecordedCanvas).bad).toEqual([]);
});

test("each shop's counter and displays draw, and the shopkeeper's spot is open floor", () => {
  for (const id of SHOP_IDS) {
    const map = MAPS[SHOP_ROOM[id]];
    expect(objectAt(map, ...SHOPS[id].counter)).not.toBeNull();
    for (const [x, y] of SHOPS[id].displays) expect(objectAt(map, x, y)).not.toBeNull();
    expect(LEGEND[map.at(...SHOPS[id].keeper)]!.walk).toBe(true);
  }
});

test("the bar tab on the west wall fits its four tiles and crowns last week's winner", () => {
  const names = ["ADA", "BOB", "CYD"];
  const tab = barTabSide(names, 1);
  expect(tab.width).toBe(TILE);
  expect(tab.height).toBe(4 * TILE);
  expect(MAPS.inn.find("J")).toHaveLength(4);
  const paints = (crown: number) =>
    (barTabSide(names, crown) as unknown as (typeof canvases)[number]).paints.join("|");
  const none = paints(-1);
  expect(paints(1).length).toBeGreaterThan(none.length);
  expect(paints(0)).not.toBe(paints(1));
});

test("Natmarked's entrance board is drawn, reachable and separate from the case shelves", async () => {
  const { shelfAt } = await import("@tokenmaxxing/core/shoprooms.ts");
  const { route } = await import("@tokenmaxxing/core/world.ts");
  const map = MAPS[SHOP_ROOM.natmarked];
  const [x, y] = CASE_BOARD_AT;
  expect(map.at(x, y)).toBe(CASE_BOARD_TILE);
  expect(map.at(x + 1, y)).toBe(CASE_BOARD_TILE);
  expect(map.walkable(x, y)).toBe(false);
  expect(route(map, [9, 12], [x, y + 1])).not.toBeNull();
  expect(objectAt(map, x, y)?.canvas.width).toBe(2 * TILE);
  expect(objectAt(map, x + 1, y)).toBeNull();
  expect(shelfAt(x, y)).toBeNull();
  expect(shelfAt(2, 2)).toBe(0);
});
