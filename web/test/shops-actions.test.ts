import { beforeAll, expect, test } from "bun:test";
import { SHOPS } from "@tokenmaxxing/core/shoprooms.ts";
import type { CompanyInfo } from "@tokenmaxxing/core/world.ts";
import { withTicks } from "../src/render3d/kit/kit.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import type { ShopId, ShopItem } from "../src/render3d/shops/catalog.ts";
import type { ShopBackend } from "../src/render3d/shops/gameBackend.ts";
import { hud } from "../src/store.ts";

installHeadlessGlobals();

let clothes: typeof import("../src/render3d/shops/clothes-items.ts");
let shops: typeof import("../src/render3d/shops/catalog.ts");
let actions: typeof import("../src/render3d/shops/shopActions.ts");
let purchase: typeof import("../src/render3d/shops/purchase.ts");
beforeAll(async () => {
  clothes = await import("../src/render3d/shops/clothes-items.ts");
  shops = await import("../src/render3d/shops/catalog.ts");
  actions = await import("../src/render3d/shops/shopActions.ts");
  purchase = await import("../src/render3d/shops/purchase.ts");
});

/** A player at `level` who holds `held`. */
const player = (level: number, held: string[] = []): ShopBackend =>
  ({
    level: () => level,
    owns: (id: string) => held.includes(id),
    count: (id: string) => Number(held.includes(id)),
    stackable: (id: string) => id.startsWith("furn."),
    inUse: () => false,
    priceOf: (item: ShopItem) => item.price,
  }) as Partial<ShopBackend> as ShopBackend;

const itemIn = (shop: ShopId, id: string) =>
  withTicks(() => shops.shopRoom(shop)).value.displays.find((d) => d.item.id === id)!.item;
const labels = (shop: ShopId, id: string, backend: ShopBackend) =>
  actions
    .actionsOf(shop, itemIn(shop, id), {} as Parameters<typeof actions.actionsOf>[2], backend)
    .map((a) => a.label);

test("a desk with a price is sold below its level, and free from it", () => {
  const desk = itemIn("furniture", "desk.ultrawide");
  const level = desk.level!;
  const gate = (backend: ShopBackend) => actions.infoOf("furniture", desk, backend).gate;
  expect(gate(player(level - 1))).toEqual({ kind: "price", price: desk.price, freeAt: level });
  expect(gate(player(level))).toEqual({ kind: "earned", level });
  expect(actions.infoOf("furniture", desk, player(level - 1, [desk.id])).have).toBe(true);
  // Wallpaper that only a level gives stays locked.
  const wall = itemIn("furniture", "decor.wall.tivoli");
  expect(actions.infoOf("furniture", wall, player(1)).gate).toEqual({ kind: "level", level: wall.level! });
});

test("a piece earned by doing something says what, and is no boss's", () => {
  const grass = itemIn("furniture", "furn.g");
  expect(actions.infoOf("furniture", grass, player(1)).gate).toEqual({
    kind: "feat",
    how: "Sat on a blanket at an outage picnic",
  });
});

test("the barber lets you try a face on and sends you to the shop that sells it", () => {
  const glasses = itemIn("barber", "glasses.1");
  expect(actions.infoOf("barber", glasses, player(1))).toMatchObject({
    gate: { kind: "elsewhere", price: glasses.price, seller: SHOPS.clothes.name },
    have: false,
  });
  expect(labels("barber", glasses.id, player(1))).toEqual(["Try it"]);
  expect(labels("barber", glasses.id, player(1, [glasses.id]))).toEqual(["Try it", "Apply"]);
});

test("the clothes shop shows every wearable it lists and offers nothing the server would refuse", () => {
  const catalogue = Object.values(clothes.buildClothesItems()).flat();
  const companies = [{ id: 7, name: "Acme", brand: null }] as CompanyInfo[];
  hud.set({ companies });
  const { displays } = withTicks(() => shops.SHOP_SPECS.clothes.buildInterior()).value;
  hud.set({ companies: [] });

  const shown = displays.map((d) => d.item);
  const wearables = shown.filter((i) => !i.id.startsWith("merch."));
  expect(wearables.map((i) => i.id).sort()).toEqual(catalogue.map((i) => i.id).sort());
  for (const item of shown) {
    const { gate } = actions.infoOf("clothes", item, player(1));
    const { kind } = purchase.purchaseOf(item.id);
    if (gate.kind === "price") expect(["item", "merch"], item.id).toContain(kind);
    if (gate.kind === "free") expect(kind, item.id).toBe("free");
    expect(purchase.equipOf(item.id).kind, item.id).not.toBe("none");
  }
  // The merch is that of the companies in town.
  const merch = shown.filter((i) => i.id.startsWith("merch."));
  expect(merch.map((i) => i.id)).toContain("merch.7.tee");
  expect(merch.every((i) => i.id.startsWith("merch.7.") && i.name.startsWith("Acme "))).toBe(true);
});
