import { expect, test } from "bun:test";
import { ITEMS } from "@tokenmaxxing/core/shop.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { hatPreview } from "../src/render3d/shops/clothes-items.ts";
import { lowestOf } from "./support.ts";

installHeadlessGlobals();

const hatIndex = (name: string) => ITEMS.find((i) => i.slot === "hat" && i.name === name)!.index;

test("shop hat brims clear the display head", () => {
  // The display head is a voxel ball: 0.25 * 1.8 * 1.04 / 2 high.
  for (const name of ["Julehue", "Santa hat", "Archmage hat", "Cowboy coder hat", "Lucky lure hat"]) {
    const hat = hatPreview(hatIndex(name)).getObjectByName("hat-preview-gear");
    expect(hat, name).toBeDefined();
    expect(lowestOf(hat!), name).toBeGreaterThan(0.234);
  }
});

test("head-wrapping preview hats retain their original position", () => {
  expect(hatPreview(hatIndex("Viking helmet")).getObjectByName("hat-preview-gear")!.position.y).toBe(0);
});
