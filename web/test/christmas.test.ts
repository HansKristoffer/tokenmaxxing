import { afterEach, expect, setSystemTime, test } from "bun:test";
import { GIFT_TILES, ORNAMENTS, TREE } from "@tokenmaxxing/core/christmas.ts";
import { FESTIVE } from "@tokenmaxxing/core/festive.ts";
import { plotId, townMap } from "@tokenmaxxing/core/maps.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
// Some of the 3D modules reach the network client, which reads the page origin on import.
Object.assign(globalThis.location, { origin: "http://localhost" });

const { OWN_HEARTS, ornamentPx, TREE_PX } = await import("../src/art/christmas.ts");
const { blocksChristmas, christmasInteract, drawChristmas } = await import("../src/game/christmas.ts");
const { world } = await import("../src/game/world.ts");
const { hud } = await import("../src/store.ts");

const map = townMap([plotId(-2, 0), plotId(0, 2), plotId(1, -1)]);
/** The evening of the 22nd (Copenhagen is an hour ahead), and midsummer. */
const DEC22 = new Date("2026-12-22T17:00:00Z");
const JUNE = new Date("2027-06-10T12:00:00Z");

afterEach(() => setSystemTime());

test("every ornament in front lands inside the tree's sprite, on its foliage", () => {
  let front = 0;
  for (const o of ORNAMENTS) {
    const at = ornamentPx(o);
    if (!at) continue;
    front++;
    expect(at[0]).toBeGreaterThan(2);
    expect(at[0]).toBeLessThan(TREE_PX.w - 2);
    expect(at[1]).toBeGreaterThan(3);
    expect(at[1]).toBeLessThan(40);
  }
  // Most hang on the half the 2D town can see.
  expect(front).toBeGreaterThan(ORNAMENTS.length * 0.8);
  for (const [x, y] of OWN_HEARTS) {
    expect(x).toBeGreaterThan(4);
    expect(x + 3).toBeLessThan(TREE_PX.w - 4);
    expect(y).toBeLessThan(40);
  }
});

test("the tree and Knud block, and E on the tree and the gifts speaks; only in the window", () => {
  Object.assign(world, { room: "town", map });
  setSystemTime(DEC22);
  expect(blocksChristmas(TREE.x, TREE.y)).toBe(true);
  expect(blocksChristmas(FESTIVE.christmas.npc!.x, FESTIVE.christmas.npc!.y)).toBe(true);
  expect(blocksChristmas(TREE.x + 1, TREE.y + 1)).toBe(false);
  hud.set({ dialog: null });
  expect(christmasInteract(GIFT_TILES[0]!.x, GIFT_TILES[0]!.y)).toBe(true);
  expect(hud.get().dialog).toContain("gift");
  expect(christmasInteract(TREE.x, TREE.y)).toBe(true);
  expect(hud.get().dialog).toContain("julehjerte");
  expect(christmasInteract(0, 0)).toBe(false);
  setSystemTime(JUNE);
  expect(blocksChristmas(TREE.x, TREE.y)).toBe(false);
  expect(christmasInteract(TREE.x, TREE.y)).toBe(false);
});

test("the 2D tree is drawn in the window, and nothing is the rest of the year", () => {
  Object.assign(world, { room: "town", map });
  const items: { y: number; draw: () => void }[] = [];
  const frame = {
    g: { drawImage: () => {}, fillRect: () => {}, fillStyle: "" },
    items,
    labels: [],
    now: 0,
    dpr: 1,
    scale: 1,
    view: { x0: -1e6, y0: -1e6, x1: 1e6, y1: 1e6 },
    toScreen: () => [0, 0],
  } as never;
  setSystemTime(JUNE);
  drawChristmas(frame);
  expect(items).toHaveLength(0);
  setSystemTime(DEC22);
  drawChristmas(frame);
  expect(items.length).toBeGreaterThan(10);
  for (const i of items) i.draw();
  // The tree's own item stands on its tile's bottom edge.
  expect(items.some((i) => Math.abs(i.y - ((TREE.y + 1) * TILE - 2)) < 1)).toBe(true);
});
