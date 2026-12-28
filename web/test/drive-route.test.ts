import { expect, test } from "bun:test";
import { carModel, GARAGE_AT, KMH, TOWN_BIKE } from "@tokenmaxxing/core/cars.ts";
import { couldBeAt, groundOf, insideSolid } from "@tokenmaxxing/core/drive.ts";
import { townSolids } from "@tokenmaxxing/core/fps/solids.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { CROSSING, inOldTown, ROAD, streetAt } from "@tokenmaxxing/core/old-town.ts";
import { metresOf, type Point, Roads, restOf, type Way } from "../src/drive/route.ts";
import { PLACES } from "../src/hud/drive/places.ts";

const map = townMap([0, 1, 2, 3, 4]);
const houses = [0, 1, 2, 3, 4].map((plot) => ({ plot, tier: 2 }));
const ground = groundOf(map, townSolids(map, houses));
const roads = new Roads(map, ground);
const place = (id: string): Point => {
  const p = PLACES.find((q) => q.id === id)!;
  return [p.x, p.y];
};
const forecourt: Point = [GARAGE_AT[0] + 0.5, GARAGE_AT[1] + 2.5];

/** Every tile a way passes over. */
function* tiles(way: Way): Generator<[number, number]> {
  for (let i = 0; i + 1 < way.points.length; i++) {
    const [[ax, ay], [bx, by]] = [way.points[i]!, way.points[i + 1]!];
    const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) * 4));
    for (let s = 0; s <= steps; s++)
      yield [Math.floor(ax + ((bx - ax) * s) / steps), Math.floor(ay + ((by - ay) * s) / steps)];
  }
}

test("a tile is as many metres as the speedometer makes of it", () => {
  // A tile a second for an hour is KMH kilometres.
  expect(metresOf(3600)).toBe(KMH * 1000);
});

test("from the garage to the harbour it goes along Coast Road and stays on what is driven on", () => {
  const way = roads.way(forecourt, place("harbour"))!;
  expect(way.points[0]).toEqual(forecourt);
  const streets = new Set([...tiles(way)].map(([x, y]) => streetAt(x, y)));
  expect(streets).toContain("Coast Road");
  // The quay is railed: the road ends by it, and the line goes the last bit.
  expect(way.points.at(-1)).toEqual(place("harbour"));
  const driven = { ...way, points: way.points.slice(0, -1) };
  for (const [x, y] of tiles(driven)) expect(ground.isRoad(x + 0.5, y + 0.5), `${x},${y}`).toBe(true);
  // A few corners, not a dot a tile.
  expect(way.points.length).toBeLessThan(8);
  expect(way.length).toBeGreaterThan(30);
  expect(way.length).toBeLessThan(75);
});

test("it leads to the nearest a car gets: the bollards keep it out of the old town", () => {
  const way = roads.way(forecourt, place("square"))!;
  for (const [x, y] of tiles(way)) if (inOldTown(x, y)) expect([ROAD, CROSSING]).toContain(map.at(x, y));
  const [ex, ey] = way.points.at(-1)!;
  expect(Math.hypot(ex - place("square")[0], ey - place("square")[1])).toBeLessThan(30);
});

test("on two wheels it goes on through the wall and up to the square", () => {
  const slim = new Roads(map, ground, true);
  const way = slim.way(forecourt, place("square"))!;
  // The fountain is the place, so the line goes the last bit.
  expect(way.points.at(-1)).toEqual(place("square"));
  const [ex, ey] = way.points.at(-2)!;
  expect(Math.hypot(ex - place("square")[0], ey - place("square")[1])).toBeLessThan(2);
  const bycykel = carModel(TOWN_BIKE.model)!;
  for (let i = 1; i + 2 < way.points.length; i++) {
    const [[ax, ay], [bx, by]] = [way.points[i]!, way.points[i + 1]!];
    for (let k = 0; k <= 1; k += 0.05)
      expect(insideSolid(ground.solids, ax + (bx - ax) * k, ay + (by - ay) * k)).toBe(false);
  }
  expect(couldBeAt(ground, ex, ey, bycykel.width)).toBe(true);
  // By the lanes it is shorter to the other side of the old town than round it.
  const [across, round] = [slim, roads].map((net) => net.way([-3, 9.5], [44, 9])!.length);
  expect(across!).toBeLessThan(round! * 0.75);
});

test("both quarters are reached by road", () => {
  for (const id of ["lille-by", "nusantara-mini"]) {
    const [ex, ey] = roads.way(forecourt, place(id))!.points.at(-1)!;
    expect(Math.hypot(ex - place(id)[0], ey - place(id)[1]), id).toBeLessThan(18);
  }
});

test("there is no way from a place with no road by it, or to where one already is", () => {
  expect(roads.way([400, 400], forecourt)).toBeNull();
  const onRoad: Point = [10.5, 37.5];
  expect(roads.way(onRoad, onRoad)).toBeNull();
});

test("what is left gets shorter as it is driven, and being off it is noticed", () => {
  const way: Way = {
    points: [
      [0, 0],
      [10, 0],
      [10, 10],
    ],
    length: 20,
  };
  expect(restOf(way, 4, 0)).toEqual({
    points: [
      [4, 0],
      [10, 0],
      [10, 10],
    ],
    length: 16,
    off: 0,
  });
  const beside = restOf(way, 13, 5);
  expect(beside.off).toBe(3);
  expect(beside.length).toBe(5);
  // At the corner it is on to the next bit.
  expect(restOf(way, 10, 0).points).toEqual([
    [10, 0],
    [10, 10],
  ]);
});
