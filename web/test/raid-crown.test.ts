import { expect, test } from "bun:test";
import { lootById } from "@tokenmaxxing/core/loot.ts";
import { LOOT_HATS as pixelHats } from "../src/art/loot.ts";
import { hatModel } from "../src/render3d/people/gear3d.ts";
import { VoxModel } from "../src/render3d/people/voxgear.ts";
import { CLOTHES } from "../src/render3d/shops/clothes-items.ts";

test("the Hallucination legendary keeps its owned item ID and agrees across displays", () => {
  const crown = lootById("hat.31")!;
  expect(crown).toMatchObject({
    id: "hat.31",
    index: 31,
    name: "Mirage Crown",
    boss: "hallucination",
    rarity: "legendary",
  });
  expect(CLOTHES.find((item) => item.id === crown.id)).toMatchObject({
    name: crown.name,
    boss: crown.boss,
    rarity: crown.rarity,
  });
  const two = pixelHats[3]!;
  for (const rows of Object.values(two.rows)) {
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      expect(row).toHaveLength(16);
      for (const ch of row.replaceAll(".", "")) expect(two.pal[ch]).toBeDefined();
    }
  }
});

test("the crown's golden sparks orbit", () => {
  const root = new VoxModel();
  const ticks: ((t: number) => void)[] = [];
  hatModel(lootById("hat.31")!.index)!.build!(root, { hair: "#754b34", tick: (fn) => ticks.push(fn) });
  const orbit = root.getObjectByName("mirage-orbit")!;
  const crest = root.getObjectByName("mirage-crest")!;
  expect(orbit.children).toHaveLength(4);
  expect(crest.children.length).toBeGreaterThan(0);
  expect(ticks).toHaveLength(1);
  const start = orbit.position.y;
  ticks[0]!(1);
  expect(orbit.rotation.y).not.toBe(0);
  expect(orbit.position.y).not.toBe(start);
  expect(crest.scale.x).not.toBe(1);
});
