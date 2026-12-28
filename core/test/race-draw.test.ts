/** Courses people draw: what of a drawing is a course, where its grid and gates are, and surprises that can be driven. */
import { beforeAll, describe, expect, test } from "bun:test";
import { carModel } from "../src/cars.ts";
import { type DriveGround, groundOf } from "../src/drive.ts";
import { townSolids } from "../src/fps/solids.ts";
import { random } from "../src/games/random.ts";
import { townMap } from "../src/maps.ts";
import { checkDrawing, type Drawing, drawnRoute, drawWays, MAX_POINTS, surprise } from "../src/race-draw.ts";
import { tryOut } from "../src/race-driver.ts";
import type { Ways } from "../src/race-ways.ts";
import {
  COURSES,
  type Course,
  courseOf,
  DRAWN,
  gatesIn,
  gatesOf,
  layOf,
  lengthOf,
  MAX_RACERS,
  slotOf,
  tuned,
  turnsOf,
} from "../src/races.ts";

let ground: DriveGround;
let ways: Ways;
beforeAll(() => {
  const plots = Array.from({ length: 40 }, (_, i) => i);
  const map = townMap(plots);
  ground = groundOf(
    map,
    townSolids(
      map,
      plots.map((plot) => ({ plot, tier: plot % 6 })),
    ),
  );
  ways = drawWays(ground);
});

/** Somebody pointing at these tiles. */
const drawing = (laps: number | null, ...at: [number, number][]): Drawing => ({
  points: at.flat().map((v) => v * 2),
  laps,
});
function courseFrom(d: Drawing): Course {
  const route = drawnRoute(ways, d, "Ada's course");
  if ("refused" in route) throw new Error(route.refused);
  return courseOf(DRAWN.id, route)!;
}
const drive = (course: Course, id = "corollama") =>
  tryOut(course, tuned(carModel(id)!, "level", course), ground);

/** Round Lille By by the roads, pointed at from corner to corner. */
const ROUND = [
  [60, 5],
  [76, 5],
  [76, -21],
  [45, -21],
  [45, 5],
] as [number, number][];

describe("a drawing", () => {
  test("goes where it was pointed, by the roads between, and somebody gets round it", () => {
    const course = courseFrom(drawing(2, ...ROUND));
    expect(course).toMatchObject({ name: "Ada's course", laps: 2 });
    for (const [x, y] of ROUND)
      expect(Math.min(...course.line.map(([a, b]) => Math.hypot(a - x, b - y)), 3)).toBeLessThan(3);
    // As far as the loop that is there anyway, give or take the inside of its corners.
    expect(lengthOf(course) / 2).toBeGreaterThan(100);
    expect(lengthOf(course) / 2).toBeLessThan(118);
    expect(turnsOf(course).turns).toBe(8);
    expect(drive(course)).not.toBeNull();
  });

  test("one way starts a grid's length in, and ends where the pointing did", () => {
    const course = courseFrom(drawing(null, [-6, -21], [45, -21], [45, 30]));
    expect(course.laps).toBeNull();
    const all = gatesOf(course);
    expect(gatesIn(course)).toBe(all.length);
    expect(all[0]!.x).toBeGreaterThan(8);
    expect(Math.hypot(all.at(-1)!.x - 45, all.at(-1)!.y - 30)).toBeLessThan(3);
    expect(drive(course)).not.toBeNull();
  });

  test("the grid stands on the way to the start, in a street as on a road, nobody in a wall", () => {
    const streets = surprise(ways, ground, random(3), [-40, 0])!;
    for (const course of [courseFrom(drawing(1, ...ROUND)), courseFrom(streets)])
      for (let slot = 0; slot < MAX_RACERS; slot++) {
        const { x, y } = slotOf(course, slot);
        expect(ways.price(x, y)).toBeGreaterThan(0);
      }
  });

  test("a point up a dead end is driven past, not into and back out", () => {
    const plain = courseFrom(drawing(1, ...ROUND));
    // Off Fælledvej, among the hedges of the quarter.
    const poked = courseFrom(drawing(1, [60, 5], [68, 8], ...ROUND.slice(1)));
    expect(lengthOf(poked)).toBeLessThan(lengthOf(plain) + 12);
  });

  test("is another course in the book when it goes another way, and the same when it is drawn again", () => {
    const lay = layOf(courseFrom(drawing(1, ...ROUND)));
    expect(layOf(courseFrom(drawing(1, ...ROUND)))).toBe(lay);
    expect(layOf(courseFrom(drawing(3, ...ROUND)))).not.toBe(lay);
    expect(layOf(courseFrom(drawing(1, ...ROUND.toReversed())))).not.toBe(lay);
  });

  test("where no car gets to, too short and too long are refused, with a reason", () => {
    const refused = { refused: expect.any(String) };
    // The square is walled in; the sea is the sea.
    expect(drawnRoute(ways, drawing(1, [9, 11], [45, 5]), "")).toEqual(refused);
    expect(drawnRoute(ways, drawing(1, [45, 5], [30, 55]), "")).toEqual(refused);
    expect(drawnRoute(ways, drawing(null, [50, 5], [58, 5]), "")).toEqual(refused);
    const back = Array.from({ length: 16 }, (_, i): [number, number] => [i % 2 ? 70 : -20, -21]);
    expect(drawnRoute(ways, drawing(1, ...back), "")).toEqual(refused);
  });

  test("what a page sends is checked before anything is worked out", () => {
    const fine = drawing(1, ...ROUND);
    expect(checkDrawing(fine)).toEqual(fine);
    const many = Array.from({ length: MAX_POINTS * 2 + 2 }, () => 1);
    for (const wrong of [
      null,
      {},
      { ...fine, points: "x" },
      { ...fine, points: [1, 2] },
      { ...fine, points: [1, 2, 3] },
      { ...fine, points: [1, 2, 3, Number.NaN] },
      { ...fine, points: [1, 2, 3, 0.5] },
      { ...fine, points: many },
      { ...fine, laps: 400 },
      { points: fine.points },
    ])
      expect(checkDrawing(wrong)).toEqual({ refused: expect.any(String) });
  });
});

describe("a surprise", () => {
  test("is another each time, has more turns to it than any road, and has been driven", () => {
    const got = [1, 2, 3, 4].map((seed) => courseFrom(surprise(ways, ground, random(seed), [0, 5])!));
    expect(new Set(got.map(layOf)).size).toBe(4);
    const per100 = (c: Course) => (turnsOf(c).turns / lengthOf(c)) * 100;
    const twistiestRoad = Math.max(...COURSES.map(per100));
    const mean = got.reduce((sum, c) => sum + per100(c), 0) / got.length;
    expect(mean).toBeGreaterThan(twistiestRoad);
    for (const course of got) {
      expect(turnsOf(course).turns).toBeGreaterThanOrEqual(12);
      // Round, and not up a street and back down it.
      expect(turnsOf(course).sharpest.filter((s) => s > 2.6)).toEqual([]);
      expect(drive(course)).not.toBeNull();
    }
  });
});

test("turns are counted as one takes them", () => {
  const of = (id: string) => turnsOf(COURSES.find((c) => c.id === id)!).turns;
  expect([of("drag"), of("ring"), of("lille-by"), of("eight")]).toEqual([0, 8, 12, 16]);
});
