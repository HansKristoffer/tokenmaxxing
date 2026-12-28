/** Town Limits, the course that grows: worked out for towns of many sizes, and driven round each of them. */
import { describe, expect, test } from "bun:test";
import { carModel } from "../src/cars.ts";
import { type CarBody, groundOf, stepCar } from "../src/drive.ts";
import { townSolids } from "../src/fps/solids.ts";
import { lotOf, townMap } from "../src/maps.ts";
import { RaceDriver } from "../src/race-driver.ts";
import {
  advance,
  courseOf,
  gatesIn,
  gatesOf,
  LIMITS,
  layOf,
  lengthOf,
  limitOf,
  nextGate,
  type Route,
  slotOf,
  tuned,
} from "../src/races.ts";
import { townLimits } from "../src/town-limits.ts";

/** A town with companies on these plots, its houses of every size, and its course. */
function townOf(plots: readonly number[]) {
  const map = townMap(plots);
  const houses = plots.map((plot) => ({ plot, tier: plot % 6 }));
  const ground = groundOf(map, townSolids(map, houses));
  const route = townLimits(ground, plots.map(lotOf));
  return { ground, route, course: courseOf(LIMITS.id, route) };
}
const upTo = (n: number) => Array.from({ length: n }, (_, i) => i);
/** The same with every third company closed again. */
const thinned = (n: number) => upTo(n).filter((i) => i % 3 !== 1);

describe("Town Limits", () => {
  test("is no course while the town keeps within its roads, and gets longer as it grows", () => {
    expect(townOf([]).route).toBeNull();
    expect(townOf(upTo(5)).route).toBeNull();
    const lengths = [25, 60, 120, 200].map((n) => lengthOf(townOf(upTo(n)).course!));
    expect(lengths).toEqual(lengths.toSorted((a, b) => a - b));
    expect(lengths.at(-1)!).toBeGreaterThan(lengths[0]! * 1.6);
  });

  test("goes round past the houses furthest out, and starts on the road with room for a grid", () => {
    const { course, ground } = townOf(upTo(90));
    const xs = course!.line.map((p) => p[0]);
    const ys = course!.line.map((p) => p[1]);
    // Beyond the ring of roads on all three sides the town grows.
    expect(Math.min(...xs)).toBeLessThan(-45);
    expect(Math.max(...xs)).toBeGreaterThan(85);
    expect(Math.min(...ys)).toBeLessThan(-45);
    for (let slot = 0; slot < 8; slot++) {
      const { x, y } = slotOf(course!, slot);
      expect(ground.isRoadway!(x, y)).toBe(true);
    }
  });

  test("is driven round in every town, by the small and the long, well within the time there is", () => {
    for (const plots of [upTo(25), upTo(48), upTo(104), thinned(75), thinned(160)]) {
      const { ground, course } = townOf(plots);
      for (const id of ["corollama", "mergecedes"]) {
        const model = tuned(carModel(id)!, "open", course!);
        const body: CarBody = { ...slotOf(course!, 0), vx: 0, vy: 0, steer: 0 };
        const driver = new RaceDriver(course!);
        let passed = 0;
        let ms = 0;
        while (passed < gatesIn(course!) && ms < limitOf(course!)) {
          const from = { x: body.x, y: body.y };
          stepCar(body, driver.steer(body), 1 / 60, model, ground);
          passed = advance(course!, passed, from, body).passed;
          ms += 1000 / 60;
        }
        expect({ town: plots.length, id, passed }).toEqual({
          town: plots.length,
          id,
          passed: gatesIn(course!),
        });
        expect(ms).toBeLessThan(limitOf(course!) * 0.7);
      }
    }
  });

  test("is the same from the same town, whoever's house is told first; a new house makes it another course", () => {
    const plots = upTo(60);
    const { ground, route, course } = townOf(plots);
    expect(townLimits(ground, plots.toReversed().map(lotOf))).toEqual(route);
    expect(layOf(courseOf(LIMITS.id, structuredClone(route) as Route)!)).toBe(layOf(course!));
    expect(layOf(townOf(upTo(90)).course!)).not.toBe(layOf(course!));
  });

  test("goes over the line in whole numbers, and little of it", () => {
    const { route, course } = townOf(upTo(200));
    for (const n of [...route!.line, ...route!.gates]) expect(Number.isInteger(n)).toBe(true);
    expect(JSON.stringify(route).length).toBeLessThan(2_500);
    expect(gatesOf(course!)).toHaveLength(route!.gates.length);
    expect(nextGate(course!, gatesIn(course!) - 1)).toBe(gatesOf(course!)[0]!);
  });
});
