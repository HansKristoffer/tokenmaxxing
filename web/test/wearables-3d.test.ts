import { describe, expect, test } from "bun:test";
import { CASE_BASE } from "@tokenmaxxing/core/case.ts";
import { ALL_CASE_ITEMS, CASES } from "@tokenmaxxing/core/cases.ts";
import { STALL_WEARABLES } from "@tokenmaxxing/core/julemarked-shop.ts";
import { PRESTIGE_BASE, PRESTIGE_ITEMS, PRESTIGE_TRACKS } from "@tokenmaxxing/core/prestige.ts";
import type { Item } from "@tokenmaxxing/core/shop.ts";
import type * as THREE from "three";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { countMeshes } from "./support.ts";

installHeadlessGlobals();

const { avatarFor, lookFrom2D, outfitColours } = await import("../src/render3d/people/gear3d.ts");
const { petFrom2D } = await import("../src/render3d/pets/pets3d.ts");
const { speciesAt } = await import("../src/render3d/data/pets.ts");
const { view } = await import("../src/render3d/perf/freeze.ts");
const { buildCaseBox, buildCaseKey } = await import("../src/render3d/case-box3d.ts");

/** Every wearable a case, the pond or a coin stall gives: a new item is covered by being in its catalogue. */
const WEARABLES: readonly Item[] = [...ALL_CASE_ITEMS, ...STALL_WEARABLES].filter(
  (i) => i.slot !== "furniture",
);
const WORN = WEARABLES.filter((i) => i.slot !== "pet");
const PETS = WEARABLES.filter((i) => i.slot === "pet");
const LAST = Math.max(...WEARABLES.map((i) => i.index));
const BARE = { style: 0, skin: 1, hair: 2, outfit: 1 };
const STYLES = ["voxel", "grown"] as const;
/** Outfits and back items are built on the blocky torso only (`gear3d.ts` skips them on the others). */
const builtOn = (item: Item, style: (typeof STYLES)[number]) =>
  style === "voxel" || (item.slot !== "outfit" && item.slot !== "back");

const triangles = (o: THREE.Object3D) => {
  let n = 0;
  o.traverse((c) => {
    const g = (c as THREE.Mesh).isMesh ? (c as THREE.Mesh).geometry : undefined;
    if (g) n += (g.index?.count ?? g.getAttribute("position")?.count ?? 0) / 3;
  });
  return n;
};

describe("worn", () => {
  test("a character wearing each one, blocky or smooth, has more parts than a bare one, not too many, and animates", () => {
    for (const style of STYLES) {
      const base = countMeshes(avatarFor(BARE, undefined, style).root);
      for (const item of WORN) {
        if (!builtOn(item, style)) continue;
        const where = `${style} ${item.slot}: ${item.name}`;
        const a = avatarFor({ ...BARE, [item.slot]: item.index }, undefined, style);
        const meshes = countMeshes(a.root);
        expect(meshes, where).toBeGreaterThan(base);
        expect(meshes, `${where} stays modest`).toBeLessThan(base + 160);
        for (const t of [0, 0.7, 1.9, 3.1]) a.update(1 / 30, t);
        a.pose = "walk";
        a.update(1 / 30, 4.5);
        a.update(1 / 30, 5.2);
        a.dispose();
      }
    }
  });

  test("every outfit has colours of its own, not the shop's default", () => {
    for (const item of WORN.filter((i) => i.slot === "outfit"))
      expect(outfitColours(item.index).outfit[0], item.name).not.toBe(outfitColours(0).outfit[0]);
  });

  test("a hat that covers the crown tucks the hair away; the others leave it out", () => {
    const covering = new Set([
      ...["Straw kasa", "Fox half-mask", "Blangkon", "Peci", "Ojek helmet", "Little Bromo"],
      ...["Fur hood", "Nasal helm", "Opera horns", "Nissehue", "Pomponhue", "Lucky lure hat"],
      ...[
        "Ascendant visor",
        "Event-horizon visor",
        "Architect's diadem",
        "Prismatic crown",
        "Pelshue",
        "Sixpence",
      ],
    ]);
    for (const item of WORN.filter((i) => i.slot === "hat"))
      expect(lookFrom2D({ ...BARE, hat: item.index }).covered, item.name).toBe(covering.has(item.name));
  });

  test("each prestige track's whole set at once is dressed, stays light, and animates", () => {
    for (const style of STYLES) {
      const bare = avatarFor(BARE, undefined, style).root;
      for (const track of PRESTIGE_TRACKS) {
        const set = PRESTIGE_ITEMS.filter((i) => i.index === PRESTIGE_BASE + track.rank - 1);
        const where = `${style}: ${track.name}`;
        const a = avatarFor(
          { ...BARE, ...Object.fromEntries(set.map((i) => [i.slot, i.index])) },
          undefined,
          style,
        );
        expect(countMeshes(a.root), where).toBeGreaterThan(countMeshes(bare) + 10);
        expect(countMeshes(a.root), where).toBeLessThan(900);
        // The Voidwalker's visor and ring come to 15k triangles on the smooth body; the others keep to 12k.
        if (style === "voxel" || track.key !== "voidwalker") {
          expect(triangles(a.root), where).toBeLessThan(12_000);
          expect(triangles(a.root) - triangles(bare), where).toBeLessThan(9_000);
        }
        for (const t of [0, 0.7, 1.9, 3.1]) a.update(1 / 30, t);
        a.pose = "walk";
        a.update(1 / 30, 4.5);
        a.dispose();
      }
    }
  });
});

describe("pets", () => {
  test("each one is named as in its catalogue, stands up, moves on its own, walks and sleeps", () => {
    view.sees = () => true;
    for (const item of PETS) {
      const pet = petFrom2D(item.index);
      expect(pet.label, `${item.index}`).toBe(item.name);
      expect(countMeshes(pet.root), item.name).toBeGreaterThan(5);
      const pose = () => {
        const out: string[] = [];
        pet.root.traverse((c) => out.push(c.rotation.toArray().join()));
        return out;
      };
      pet.update(1);
      const before = pose();
      pet.update(1.6);
      expect(pose(), `${item.name} moves standing still`).not.toEqual(before);
      pet.moving = true;
      for (let t = 1.6; t < 3; t += 0.1) pet.update(t, 0.05);
      pet.moving = false;
      pet.pose = "sleep";
      for (let t = 3; t < 4; t += 0.1) pet.update(t);
      pet.dispose();
    }
  });

  test("only catalogued pets have a 3D species from CASE_BASE up", () => {
    const sold = new Set(PETS.map((i) => i.index));
    for (let index = CASE_BASE; index <= LAST + 20; index++)
      expect(speciesAt(index) !== undefined, `pet ${index}`).toBe(sold.has(index));
  });
});

test("each case has its own 3D box, open box and key; left out, the case is the Night Market's", () => {
  for (const open of [false, true]) {
    const night = countMeshes(buildCaseBox(open));
    for (const { id } of CASES)
      expect(countMeshes(buildCaseBox(open, id)) === night, `${id} open: ${open}`).toBe(
        id === "night-market",
      );
  }
  const key = countMeshes(buildCaseKey());
  for (const { id } of CASES)
    expect(countMeshes(buildCaseKey(id)) === key, `${id} key`).toBe(id === "night-market");
});
