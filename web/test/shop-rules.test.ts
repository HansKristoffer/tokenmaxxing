import { expect, test } from "bun:test";
import { ITEMS } from "@tokenmaxxing/core/shop.ts";
import { SHOP_IDS, SHOP_TABS, type ShopId, shopForSlot } from "@tokenmaxxing/core/shoprooms.ts";
import { buyHint } from "../src/hud/shops.ts";

/** The tabs of a shop's page that are item slots (the rest are the barber's looks, wallpaper and so on). */
const NOT_SLOTS = ["look", "decor", "desk", "company", "case", "market"];
const shopSlots = (shop: ShopId) => SHOP_TABS[shop].filter((t) => !NOT_SLOTS.includes(t));

test("a shop's page carries only its own slots", () => {
  expect(shopSlots("pets")).toEqual(["pet", "petwear"]);
  expect(shopSlots("furniture")).toEqual(["furniture"]);
  expect(shopSlots("clothes")).not.toContain("pet");
  expect(shopSlots("barber")).toEqual([]);
  // No slot is on two shops' pages.
  const all = SHOP_IDS.flatMap((s) => shopSlots(s));
  expect(new Set(all).size).toBe(all.length);
});

test("every item you can buy is sold by exactly one shop", () => {
  for (const i of ITEMS) {
    if (i.earned || i.level !== undefined || i.loot || i.price === 0) continue;
    // Cars are sold at the garage's door, which is no shop.
    if (i.slot === "car") continue;
    const shop = shopForSlot(i.slot);
    expect(shop, i.id).not.toBeNull();
    if (i.slot !== "merch") expect(shopSlots(shop!), i.id).toContain(i.slot as never);
  }
});

test("the bag's hint names the shop", () => {
  expect(buyHint("hat", "hats")).toBe("Buy hats at Thread & Token");
  expect(buyHint("pet", "pets")).toBe("Buy pets at Pet shop");
  expect(buyHint("nope", "x")).toBeNull();
});

test("only Møbelhuset carries the wallpaper, monitors and company tabs", () => {
  for (const id of SHOP_IDS) {
    if (id === "furniture") continue;
    for (const t of ["decor", "desk", "company"]) expect(SHOP_TABS[id] as readonly string[]).not.toContain(t);
  }
});
