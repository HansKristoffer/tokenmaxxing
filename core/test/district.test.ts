/** Holds whatever the quarters' files say (`src/districts/`) to what a quarter must be. */
import { describe, expect, test } from "bun:test";
import {
  DISTRICTS,
  OLD_TOWN_THINGS,
  THING,
  THING_FLOOR,
  THING_POURS,
  THING_SEAT,
  THINGS,
  type Thing,
  thingAt,
} from "../src/district.ts";
import { LEGEND, townMap } from "../src/maps.ts";
import { type Box, CAR_PARKS, HARBOUR, inOldTown, TOWN_WALL } from "../src/old-town.ts";
import { fixedLots, lanesOf, siteLot } from "../src/town-plan.ts";
import { STONE_WALL } from "../src/town-tiles.ts";
import { AROUND, driven, walked } from "./ground.ts";

const map = townMap(Array.from({ length: 30 }, (_, i) => i));
const things = THINGS;
const within = ([x0, y0, x1, y1]: Box, x: number, y: number) => x >= x0 && y >= y0 && x <= x1 && y <= y1;
const tiles = ({ x, y, w, h }: Pick<Thing, "x" | "y" | "w" | "h">): [number, number][] =>
  Array.from({ length: w * h }, (_, i) => [x + (i % w), y + Math.floor(i / w)]);

describe("the quarters", () => {
  test("no company, shop or lane is in one, however big the town", () => {
    const lots = [...fixedLots().values(), ...Array.from({ length: 200 }, (_, i) => siteLot(i))];
    for (const { box } of DISTRICTS) {
      for (const lot of lots) for (const [x, y] of tiles(lot)) expect(within(box, x, y)).toBe(false);
      for (const [x, y] of lanesOf(200)) expect(within(box, x, y), `${x},${y}`).toBe(false);
    }
  });

  test("everything lies in its own quarter, no two things overlap, and ids are unique", () => {
    const ids = new Set<string>();
    const taken = new Set<string>();
    for (const d of DISTRICTS) {
      const [x0, y0, x1, y1] = d.box;
      for (const { box } of d.ground) {
        expect(within(d.box, box[0], box[1]) && within(d.box, box[2], box[3]), `${d.id} ${box}`).toBe(true);
      }
      for (const t of d.things) {
        expect(t.id.startsWith(`${d.id}.`), t.id).toBe(true);
        expect(t.x >= x0 && t.y >= y0 && t.x + t.w - 1 <= x1 && t.y + t.h - 1 <= y1, t.id).toBe(true);
      }
    }
    for (const t of OLD_TOWN_THINGS) {
      expect(t.id.startsWith("old-town."), t.id).toBe(true);
      // On its own ground: the old town, the quay, or the garage's forecourt.
      for (const [x, y] of tiles(t))
        expect(
          inOldTown(x, y) || [...HARBOUR, ...CAR_PARKS.map((p) => p.box)].some((b) => within(b, x, y)),
          t.id,
        ).toBe(true);
    }
    for (const t of things) {
      expect(ids.has(t.id), t.id).toBe(false);
      ids.add(t.id);
      for (const [x, y] of tiles(t)) {
        expect(taken.has(`${x},${y}`), t.id).toBe(false);
        taken.add(`${x},${y}`);
      }
      for (const [sx0, sy0, sx1, sy1] of t.solid ?? [])
        expect(sx0 >= 0 && sy0 >= 0 && sx1 < t.w && sy1 < t.h && sx0 <= sx1 && sy0 <= sy1, t.id).toBe(true);
      if (t.use) expect(t.use.says.length === 1 || t.use.says.length === t.use.ways, t.id).toBe(true);
    }
  });

  test("each thing is on the map as what it is", () => {
    const char = { seat: THING_SEAT, pours: THING_POURS, floor: THING_FLOOR };
    for (const t of things)
      for (const [x, y] of tiles(t)) {
        expect(map.at(x, y), t.id).toBe(t.is ? char[t.is] : THING);
        expect(thingAt(x, y)).toBe(t);
      }
    expect(LEGEND[THING_SEAT]!.seat).toBe("bench");
    expect(LEGEND[THING_POURS]!.pours).toBe(true);
    expect(LEGEND[THING_FLOOR]!.walk).toBe(true);
    expect(LEGEND[THING]!.walk).toBeUndefined();
  });

  test("whatever can be used, sat on or ordered from can be walked up to, and every floor walked on", () => {
    const seen = walked(map);
    for (const t of things) {
      if (t.is === "floor") for (const at of tiles(t)) expect(seen.has(at.join(",")), t.id).toBe(true);
      if (!t.use && t.is !== "seat" && t.is !== "pours") continue;
      const beside = tiles(t).some(([x, y]) =>
        AROUND.some(
          ([dx, dy]) => seen.has(`${x + dx},${y + dy}`) || (t.is === "floor" && seen.has(`${x},${y}`)),
        ),
      );
      expect(beside, t.id).toBe(true);
    }
  });

  test("where a quarter's edge is shut, no car gets through: not a tile of it, nor between two", () => {
    const reached = driven(map);
    const solidThing = (x: number, y: number) => {
      const t = thingAt(x, y);
      return t !== undefined && t.high > 0 && t.is !== "floor" && !t.solid;
    };
    const shut = (x: number, y: number) =>
      ["^", STONE_WALL, TOWN_WALL].includes(map.at(x, y)) || solidThing(x, y);
    for (const { box } of DISTRICTS) {
      const [x0, y0, x1, y1] = box;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const isEdge = x === x0 || x === x1 || y === y0 || y === y1;
          if (!isEdge || !shut(x, y)) continue;
          expect(reached(x + 0.5, y + 0.5), `${x},${y}`).toBe(false);
          if ((y === y0 || y === y1) && x < x1 && shut(x + 1, y))
            expect(reached(x + 1, y + 0.5), `${x}+,${y}`).toBe(false);
          if ((x === x0 || x === x1) && y < y1 && shut(x, y + 1))
            expect(reached(x + 0.5, y + 1), `${x},${y}+`).toBe(false);
        }
    }
  });
});
