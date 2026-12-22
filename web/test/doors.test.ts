import { describe, expect, test } from "bun:test";
import { frontOf, stepOf, townMap } from "@tokenmaxxing/core/maps.ts";
import { doorOf } from "../src/game/houses.ts";

describe("doorOf", () => {
  const town = townMap([0, 1, 2, 3, 4, 5]);
  const doors: [number, number][] = [];
  for (let y = town.y0; y < town.y0 + town.height; y++)
    for (let x = town.x0; x < town.x0 + town.width; x++) {
      const name = town.kind(x, y).name;
      // The Julemarked gate's opening is three door tiles side by side: they are tested apart (below).
      if (town.kind(x, y).portal && name !== "dungeon gate" && name !== "julemarked gate door")
        doors.push([x, y]);
    }

  test("every tile of a house, a shop and the Inn leads to its own door", () => {
    expect(doors.length).toBeGreaterThan(5);
    expect(new Set(doors.map((d) => frontOf(...d)))).toEqual(new Set(["down", "right"]));
    // Back from the door: up the map behind one that faces south, to the left of one that faces east.
    for (const [dx, dy] of doors)
      for (let back = 1; back <= 3; back++)
        for (let side = -2; side <= 2; side++) {
          const [x, y] = frontOf(dx, dy) === "down" ? [dx + side, dy - back] : [dx - back, dy + side];
          if (!town.walkable(x, y)) expect(doorOf(town, x, y)).toEqual([dx, dy]);
        }
  });

  test("a click on the Julemarked gate leads to one of its three door tiles", () => {
    const gate = town.find("Ȣ");
    expect(gate).toHaveLength(3);
    const [body] = town.find("Ǻ");
    const door = doorOf(town, body![0], body![1]);
    expect(gate.some(([gx, gy]) => gx === door?.[0] && gy === door?.[1])).toBe(true);
  });

  test("not from the door itself or open ground", () => {
    const [dx, dy] = doors[0]!;
    expect(doorOf(town, dx, dy)).toBeNull();
    expect(doorOf(town, ...stepOf(dx, dy).out)).toBeNull();
  });
});
