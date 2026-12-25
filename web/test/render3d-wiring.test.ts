import { beforeAll, expect, test } from "bun:test";
import { lotOf, MAPS } from "@tokenmaxxing/core/maps.ts";
import { withPieces } from "@tokenmaxxing/core/office.ts";
import { SHOP_BODY_CHAR, SHOP_DOOR_CHAR, SHOP_IDS } from "@tokenmaxxing/core/shoprooms.ts";
import { placedIn } from "../src/render3d/furniture/placed.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

type Town = typeof import("../src/render3d/town/town3d.ts");
let town: Town;
beforeAll(async () => {
  town = await import("../src/render3d/town/town3d.ts");
});

test("the 3D town is the core map: each shop's front and door stand where the game's town has them", () => {
  const t = town.buildTown3d([]);
  for (const id of SHOP_IDS) {
    const { door } = lotOf(id);
    expect(t.map.at(...door)).toBe(SHOP_DOOR_CHAR[id]);
    expect(t.map.at(door[0] - 2, door[1])).toBe(SHOP_BODY_CHAR);
    const d = t.doors.find((q) => q.id === `shop:${id}`);
    expect(d?.tile).toEqual([...door]);
  }
  // The 3D map and the game's are one: not a tile differs.
  expect(t.map.rows).toEqual(MAPS.town.rows);
});

test("a company house's furniture is read off the map, a wide piece once", () => {
  const map = withPieces(
    [
      { ch: "Σ", x: 8, y: 4 },
      { ch: "ρ", x: 12, y: 4 },
    ],
    MAPS.hq,
  );
  const placed = placedIn(map);
  expect(placed.filter((p) => p.ch === "Σ")).toEqual([{ ch: "Σ", x: 8, y: 4 }]);
  expect(placed.find((p) => p.ch === "ρ")).toEqual({ ch: "ρ", x: 12, y: 4 });
  // The house's own plan holds none of the company's pieces.
  expect(placedIn(MAPS.hq)).toEqual([]);
});

test("every company house, yard, fence and logo board included, stays on its block's lawn", async () => {
  const THREE = await import("three");
  const { companyHouse } = await import("../src/render3d/town/town3d-houses.ts");
  const brand = {
    roof: "#2b3a67",
    wall: "#f2f2f5",
    trim: "#1d2440",
    plaque: "#ffffff",
    logo: "/logos/1.png",
  };
  // The town puts a house's origin over its door tile, a quarter tile in: x 5.5 and z 6.25 of the block,
  // whose lawn runs from 1 to 10 across and 1 to 9 down (the roads take the first row and column).
  for (let tier = 0; tier <= 5; tier++)
    for (const b of [null, brand]) {
      const box = new THREE.Box3().setFromObject(companyHouse(tier, "Nightshift Labs", b));
      expect(box.min.x).toBeGreaterThanOrEqual(1 - 5.5);
      expect(box.max.x).toBeLessThanOrEqual(10 - 5.5);
      expect(box.min.z).toBeGreaterThanOrEqual(1 - 6.25);
      expect(box.max.z).toBeLessThanOrEqual(9 - 6.25);
    }
});

test("personal room desks keep the owner's setup while empty and update when it changes", async () => {
  const { world, applyInfo } = await import("../src/game/world.ts");
  const { DeskSetups } = await import("../src/render3d/rooms/desk-setups.ts");
  const { fleetDesk } = await import("../src/render3d/rooms/hq3d.ts");
  const { Model, ticks } = await import("../src/render3d/kit/kit.ts");
  const { disposeObject } = await import("../src/render3d/engine/dispose.ts");
  const saved = { owner: world.owner, avatars: world.avatars, room: world.room };
  const model = new Model();
  try {
    world.room = "office:123";
    world.owner = { id: 123, name: "Owner", tier: 0, desk: 3 };
    world.avatars = new Map();
    const desks = new DeskSetups(
      MAPS.office,
      [{ asset: { id: "office-desk" } as never, x: 4, z: 2, turn: 0, model }],
      [1, 1],
    );
    const leaked = ticks.length;
    desks.update(0, 0);
    // The ultrawide's three segments scroll, each a texture of its own.
    const screens = () => {
      const maps = new Set<import("three").Texture>();
      model.traverse((o) => {
        const map = ((o as import("three").Mesh).material as import("three").MeshBasicMaterial | undefined)
          ?.map;
        if (map) maps.add(map);
      });
      return [...maps].map((map) => map.version);
    };
    const before = screens();
    desks.update(1000, 1);
    expect(before).toHaveLength(3);
    expect(screens().every((version, i) => version > before[i]!)).toBe(true);
    expect(ticks.length).toBe(leaked);
    const expected = fleetDesk(3, 3);
    // Compare geometry counts: the ultrawide has three curved screen segments instead of a laptop lid.
    const count = (m: typeof model) => {
      let n = 0;
      m.traverse(() => n++);
      return n;
    };
    expect(count(model)).toBe(count(expected));
    expect(model.userData.live).toBe(true);
    applyInfo({ id: 123, desk: 0 } as never);
    desks.update(1250, 1.25);
    const laptop = fleetDesk(0, 3);
    expect(count(model)).toBe(count(laptop));
    expect(count(model)).not.toBe(count(expected));
    // Shared rooms still use the sitter or fleet, rather than the personal room owner.
    world.owner = null;
    desks.update(1500, 1.5);
    expect(count(model)).toBe(count(laptop));
    disposeObject(expected);
    disposeObject(laptop);
  } finally {
    disposeObject(model);
    Object.assign(world, saved);
  }
});
