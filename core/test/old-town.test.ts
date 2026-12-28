import { describe, expect, test } from "bun:test";
import { OLD_TOWN_THINGS } from "../src/district.ts";
import { couldBeAt, groundOf, insideSolid } from "../src/drive.ts";
import { fishingWater } from "../src/fishing.ts";
import { TOWN_HEIGHTS, townSolids } from "../src/fps/solids.ts";
import { LEGEND, lotOf, townMap } from "../src/maps.ts";
import * as old from "../src/old-town.ts";
import { fixedLots } from "../src/town-plan.ts";
import { AROUND, BIKE, driven, walked } from "./ground.ts";

const towns = [0, 8, 30].map((n) => ({ n, map: townMap(Array.from({ length: n }, (_, i) => i)) }));

describe("the old town", () => {
  test("no building, wall or street's fitting is on another's ground", () => {
    const sites = [...Object.values(old.FIXED_SITES), ...old.TOWNHOUSES, old.HALL, old.GARAGE_SITE];
    const taken = new Set<string>();
    for (const s of sites)
      for (let y = s.y; y < s.y + s.h; y++)
        for (let x = s.x; x < s.x + s.w; x++) {
          expect(taken.has(`${x},${y}`), `${x},${y}`).toBe(false);
          taken.add(`${x},${y}`);
          expect(
            old.STREETS.some(({ box }) => x >= box[0] && y >= box[1] && x <= box[2] && y <= box[3]),
          ).toBe(false);
          expect(old.isRoadway(x, y) || old.isPavement(x, y)).toBe(false);
          expect(y).toBeLessThan(old.COAST);
        }
    for (const [x, y] of old.FITTINGS) {
      expect(taken.has(`${x},${y}`), `${x},${y}`).toBe(false);
      taken.add(`${x},${y}`);
    }
    // What stands about is on the street: only the weaver's cat is on somebody's doorstep.
    for (const t of OLD_TOWN_THINGS)
      for (let y = t.y; y < t.y + t.h; y++)
        for (let x = t.x; x < t.x + t.w; x++) {
          expect(taken.has(`${x},${y}`), t.id).toBe(t.id === "old-town.ginger-cat");
          taken.add(`${x},${y}`);
        }
  });

  test("every fitting stands on the cobbles or the planks, and is in the map", () => {
    const { map } = towns[0]!;
    for (const [x, y, ch] of old.FITTINGS) {
      expect(map.at(x, y)).toBe(ch);
      expect(LEGEND[ch], ch).toBeDefined();
      const floor = AROUND.map(([dx, dy]) => map.at(x + dx, y + dy));
      expect(
        floor.some((c) => c === old.COBBLE || c === old.PLANKS),
        `${x},${y}`,
      ).toBe(true);
    }
    expect(LEGEND[old.CAFE_CHAIR]!.seat).toBe("chair");
    expect(LEGEND[old.GARAGE_DOOR]!.portal).toBeUndefined();
  });

  for (const { n, map } of towns) {
    test(`${n} companies: every cobble, road, plank and grain of sand can be walked to`, () => {
      const seen = walked(map);
      for (const ch of [old.COBBLE, old.ROAD, old.CROSSING, old.PLANKS, old.SAND, ",", "."])
        for (const t of map.find(ch)) expect(seen.has(t.join(",")), `${ch} ${t}`).toBe(true);
      const [dx, dy] = map.find(old.GARAGE_DOOR)[0]!;
      expect(seen.has(`${dx},${dy + 1}`)).toBe(true);
      for (const [x, y] of old.WALL_GAPS) expect(seen.has(`${x},${y}`)).toBe(true);
    });

    test(`${n} companies: a car gets all round the ring road and into every car park, and not into the old town`, () => {
      const reached = driven(map);
      for (const {
        box: [x0, y0, x1, y1],
      } of old.ROADS) {
        const across = x1 - x0 > y1 - y0;
        for (let a = across ? x0 + 1 : y0 + 1; a < (across ? x1 : y1); a++)
          expect(reached(...((across ? [a, y0 + 2] : [x0 + 2, a]) as [number, number])), `road at ${a}`).toBe(
            true,
          );
      }
      for (const { name, box } of old.CAR_PARKS)
        expect(reached((box[0] + box[2] + 1) / 2, (box[1] + box[3] + 1) / 2), name).toBe(true);
      // Nowhere within the walls, the square included.
      for (let y = -14; y < 34; y += 0.25)
        for (let x = 3.75; x < 38; x += 0.25) expect(reached(x, y), `${x},${y}`).toBe(false);
      for (let y = -1; y < 19; y += 0.25)
        for (let x = 0.75; x < 3.75; x += 0.25) expect(reached(x, y), `${x},${y}`).toBe(false);
    });

    test(`${n} companies: on two wheels one gets through every gate and gap, down every lane and over the square`, () => {
      const reached = driven(map, BIKE);
      const ground = groundOf(map, townSolids(map, []));
      const near = (x: number, y: number) =>
        [-0.25, 0, 0.25].some((dy) => [-0.25, 0, 0.25].some((dx) => reached(x + dx, y + dy)));
      for (const [x, y] of [...map.find(old.COBBLE), ...map.find(":"), ...old.WALL_GAPS]) {
        // A sign or a bench fills its tile.
        if (insideSolid(ground.solids, x + 0.5, y + 0.5)) continue;
        expect(near(x + 0.5, y + 0.5), `${x},${y}`).toBe(true);
        expect(couldBeAt(ground, x + 0.5, y + 0.5, 2 * BIKE), `the server's word on ${x},${y}`).toBe(true);
        if (map.at(x, y) === ":")
          expect(couldBeAt(ground, x + 0.5, y + 0.5), `a car at ${x},${y}`).toBe(false);
      }
    });
  }

  test("the shops stand where they were drawn", () => {
    for (const [id, lot] of fixedLots()) {
      const { x, y, w, h } = old.FIXED_SITES[id];
      expect([lot.x, lot.y, lot.w, lot.h]).toEqual([x, y, w, h]);
    }
  });

  test("no company stands south of the coast road or within the walls, and no lane runs onto the beach", () => {
    const map = townMap(Array.from({ length: 200 }, (_, i) => i));
    for (let plot = 0; plot < 200; plot++) {
      const { x, y, w, h } = lotOf(plot);
      expect(y + h).toBeLessThanOrEqual(old.ROADS[2]!.box[1] - 1);
      for (const [cx, cy] of [
        [x, y],
        [x + w - 1, y],
        [x, y + h - 1],
        [x + w - 1, y + h - 1],
      ] as const)
        expect(old.inOldTown(cx, cy)).toBe(false);
    }
    for (const [, y] of map.find(",")) expect(y).toBeLessThan(old.COAST);
    expect(map.y0 + map.height - 1).toBe(old.SEA_ENDS);
  });

  test("the gates are as high as they are drawn, and open under their arch", () => {
    const solids = townSolids(towns[0]!.map, []);
    const over = (x: number, z: number) =>
      solids.at(Math.floor(x), Math.floor(z)).filter((s) => x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1);
    for (const {
      box: [x0, y0, x1, y1],
      towers,
      top,
    } of old.GATES) {
      const arch = over((x0 + x1 + 1) / 2 + 0.3, (y0 + y1 + 1) / 2 + 0.3);
      expect(Math.min(...arch.map((s) => s.y0))).toBe(TOWN_HEIGHTS.arch);
      expect(Math.max(...arch.map((s) => s.y1))).toBe(top);
      expect(Math.max(...over(x0 + 0.5, y0 + 0.5).map((s) => s.y1))).toBe(towers);
    }
  });

  test("streets, roads and houses answer for their tiles", () => {
    expect(old.streetAt(8, -10)).toBe("Nørregade");
    expect(old.isRoadway(0, -22)).toBe(true);
    expect(old.isPavement(0, -19)).toBe(true);
    expect(old.isPavement(0, -22)).toBe(false);
    expect(old.townhouseAt(10, -12)?.name).toBe("The Printer's");
    expect(old.townhouseAt(9, -12)).toBeNull();
  });

  test("the sea is fished from the planks, not from the sand", () => {
    const { map } = towns[0]!;
    // The west side of the long pier, and the beach far from the harbour.
    expect(fishingWater(map, 30, 51, "left")).toEqual([29, 51]);
    expect(fishingWater(map, 0, old.BEACH_ENDS, "down")).toBeNull();
    expect(map.at(0, old.BEACH_ENDS + 1)).toBe(old.SEA);
  });
});
