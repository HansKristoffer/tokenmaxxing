import { expect, test } from "bun:test";
import { FREE_OUTFITS, ITEMS } from "@tokenmaxxing/core/shop.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const gear = await import("../src/render3d/people/gear3d.ts");

test("every wearable item has its 3D model under its id", () => {
  const modelOf: Record<string, (index: number) => unknown> = {
    hat: (index) => gear.hatModel(index)?.build,
    glasses: gear.faceModel,
    held: gear.heldModel,
    back: gear.backModel,
    aura: gear.auraModel,
    outfit: gear.outfitModel,
  };
  // The voxel avatar draws the beanie, the headphones and the crown itself.
  const drawnByTheAvatar = new Set(["hat.1", "hat.2", "hat.3"]);
  const missing = ITEMS.filter((item) => {
    const of = modelOf[item.slot];
    if (!of || drawnByTheAvatar.has(item.id)) return false;
    if (item.slot === "outfit" && item.index < FREE_OUTFITS) return false;
    return typeof of(item.index) !== "function";
  }).map((item) => item.id);
  expect(missing).toEqual([]);
});
