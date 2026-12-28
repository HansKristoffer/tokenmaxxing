/** Street races: every course driven round the real town, and who gets what when it is over. */
import { describe, expect, test } from "bun:test";
import { sumBy } from "hanzio";
import { CAR_MODELS, type CarModel, carModel } from "../src/cars.ts";
import { type CarBody, carFree, couldBeAt, groundOf, kmhOf, NARROWEST, stepCar } from "../src/drive.ts";
import { townSolids } from "../src/fps/solids.ts";
import { townMap } from "../src/maps.ts";
import { RaceDriver } from "../src/race-driver.ts";
import {
  advance,
  betRefused,
  COURSES,
  type Course,
  checkCall,
  fewest,
  type Gate,
  gatesIn,
  gatesOf,
  lapOf,
  layOf,
  lengthOf,
  limitOf,
  MAX_RACERS,
  nextGate,
  type Race,
  type Racer,
  raceTime,
  resultOf,
  slotOf,
  standings,
  through,
  tuned,
} from "../src/races.ts";

const map = townMap([0, 1, 2, 3, 4, 5, 6, 7]);
const ground = groundOf(map, townSolids(map, []));

/** Drives a course from its grid to the flag; `ms` is how long that took. */
function drive(course: Course, model: CarModel, slot = 0) {
  const body: CarBody = { ...slotOf(course, slot), vx: 0, vy: 0, steer: 0 };
  const driver = new RaceDriver(course);
  let passed = 0;
  let ms = 0;
  while (passed < gatesIn(course) && ms < limitOf(course)) {
    const from = { x: body.x, y: body.y };
    stepCar(body, driver.steer(body), 1 / 60, model, ground);
    passed = advance(course, passed, from, body).passed;
    ms += 1000 / 60;
  }
  return { passed, ms };
}

describe("the courses", () => {
  test("every one is driven round in every car, well within the time there is", () => {
    for (const course of COURSES)
      for (const id of ["corollama", "veyrun", "mergecedes"]) {
        const got = drive(course, carModel(id)!);
        expect({ course: course.id, id, passed: got.passed }).toEqual({
          course: course.id,
          id,
          passed: gatesIn(course),
        });
        expect(got.ms).toBeLessThan(limitOf(course) / 2);
      }
  });

  test("the whole grid is on the road, clear of every wall, and behind the start", () => {
    for (const course of COURSES)
      for (let slot = 0; slot < MAX_RACERS; slot++) {
        const { x, y, a } = slotOf(course, slot);
        for (const model of CAR_MODELS)
          expect({ course: course.id, slot, free: carFree(ground, x, y, a, model) }).toEqual({
            course: course.id,
            slot,
            free: true,
          });
        expect(ground.isRoadway!(x, y)).toBe(true);
        const onward = { x: x + Math.cos(a) * 20, y: y + Math.sin(a) * 20 };
        expect(through(gatesOf(course)[0]!, { x, y }, onward)).not.toBeNull();
      }
  });

  test("each has a name of its own in the book of times", () => {
    expect(new Set(COURSES.map(layOf)).size).toBe(COURSES.length);
  });

  test("tuned alike, it makes no difference what one drives; as bought, it does", () => {
    const course = COURSES.find((c) => c.id === "drag")!;
    const time = (id: string, tune: "level" | "open") => drive(course, tuned(carModel(id)!, tune, course)).ms;
    expect(Math.abs(time("corollama", "level") - time("veyrun", "level"))).toBeLessThan(150);
    expect(time("corollama", "open") - time("veyrun", "open")).toBeGreaterThan(2_000);
  });
});

describe("on two wheels", () => {
  test("one races as wide as a car: a bycykel gets round in time too, and nothing goes through the old town", () => {
    for (const id of ["bycykel", "maxxi", "r1"])
      for (const tune of ["level", "open"] as const)
        for (const course of COURSES) {
          const model = tuned(carModel(id)!, tune, course);
          expect(model.width).toBe(NARROWEST);
          // One scale for everybody's speed.
          expect(kmhOf(5, model.dial)).toBe(kmhOf(5));
          const { passed, ms } = drive(course, model);
          expect({ course: course.id, id, tune, passed }).toEqual({
            course: course.id,
            id,
            tune,
            passed: gatesIn(course),
          });
          expect(ms).toBeLessThan(limitOf(course) * 0.6);
        }
    // The square's middle: open to it, and shut while it races.
    const [x, y] = [9.5, 11.5];
    const r1 = carModel("r1")!;
    expect(couldBeAt(ground, x, y, r1.width)).toBe(true);
    expect(couldBeAt(ground, x, y, tuned(r1, "open", COURSES[0]!).width)).toBe(false);
  });
});

describe("gates", () => {
  const ring = COURSES.find((c) => c.id === "ring")!;
  const n = gatesOf(ring).length;

  test("one is driven through forwards, between its posts, once", () => {
    const gate = { x: 10, y: 10, a: 0 };
    expect(through(gate, { x: 9, y: 10 }, { x: 13, y: 10 })).toBeCloseTo(0.25);
    expect(through(gate, { x: 13, y: 10 }, { x: 9, y: 10 })).toBeNull();
    expect(through(gate, { x: 9, y: 20 }, { x: 11, y: 20 })).toBeNull();
    expect(through(gate, { x: 10, y: 10 }, { x: 11, y: 10 })).toBeNull();
  });

  test("they count in order only, and as many as one step goes through", () => {
    // It sets off west along the coast.
    const [g0, g1] = [gatesOf(ring)[0]!, gatesOf(ring)[1]!];
    const beyond = (g: Gate) => ({ x: g.x - 1, y: g.y });
    const before = (g: Gate) => ({ x: g.x + 1, y: g.y });
    expect(advance(ring, 0, before(g1), beyond(g1)).passed).toBe(0);
    expect(advance(ring, 0, before(g0), beyond(g1)).passed).toBe(2);
    expect(advance(ring, 2, before(g1), beyond(g1)).passed).toBe(2);
  });

  test("a circuit ends at its start, after all its laps", () => {
    expect(gatesIn(ring)).toBe(n * 2 + 1);
    expect(nextGate(ring, gatesIn(ring) - 1)).toBe(gatesOf(ring)[0]!);
    expect([0, 1, n, n + 1, gatesIn(ring)].map((p) => lapOf(ring, p))).toEqual([1, 1, 1, 2, 2]);
    expect(lengthOf(ring)).toBe(2 * 2 * (67 + 58));
  });
});

const racer = (id: number, more: Partial<Racer> = {}): Racer => ({
  id,
  name: `p${id}`,
  car: "corollama",
  slot: id - 1,
  passed: 5,
  ms: null,
  isOut: false,
  ...more,
});
const race = (more: Partial<Race> = {}): Race => ({
  id: 1,
  route: null,
  course: "drag",
  tune: "level",
  stake: 100,
  split: "all",
  by: 1,
  phase: "racing",
  until: 0,
  goAt: 0,
  racers: [racer(1), racer(2), racer(3)],
  bets: [],
  result: null,
  isPaid: false,
  record: null,
  ...more,
});

describe("the end of a race", () => {
  test("first home takes the pot, and whoever backed them the bets; not a coin is made or lost", () => {
    const over = race({
      racers: [racer(1, { ms: 9_000 }), racer(2, { ms: 8_500 }), racer(3, { isOut: true })],
      bets: [
        { userId: 7, on: 2, amount: 30 },
        { userId: 8, on: 1, amount: 51 },
        { userId: 9, on: 2, amount: 10 },
      ],
    });
    const result = resultOf(over);
    expect(result.places).toEqual([[2], [1], [3]]);
    expect(result.pot).toEqual([{ id: 2, coins: 300 }]);
    expect(result.isBetsBack).toBe(false);
    expect(sumBy(result.bets, "coins")).toBe(91);
    expect(result.bets.map((b) => b.id).sort()).toEqual([7, 9]);
  });

  test("a dead heat shares the pot; who isn't home comes in by how far they got", () => {
    const over = race({
      racers: [
        racer(1, { ms: 9_000 }),
        racer(2, { ms: 9_000 }),
        racer(3, { passed: 2 }),
        racer(4, { passed: 4 }),
      ],
      stake: 25,
    });
    expect(resultOf(over).places).toEqual([[1, 2], [4], [3]]);
    expect(resultOf(over).pot).toEqual([
      { id: 1, coins: 50 },
      { id: 2, coins: 50 },
    ]);
  });

  test("with nobody home, or called off, everybody has their coins back", () => {
    const nobody = race({ racers: [racer(1, { isOut: true }), racer(2, { isOut: true })] });
    expect(resultOf(nobody)).toMatchObject({ places: [], pot: [], calledOff: expect.any(String) });
    expect(resultOf(race(), "Rain.")).toMatchObject({ places: [], isBetsBack: true, calledOff: "Rain." });
  });

  test("a bet nobody won goes back", () => {
    const over = race({ racers: [racer(1, { ms: 1 }), racer(2)], bets: [{ userId: 9, on: 2, amount: 40 }] });
    expect(resultOf(over)).toMatchObject({ isBetsBack: true, bets: [{ id: 9, coins: 40 }] });
  });
});

describe("along the way", () => {
  test("they lie by time, then by gates, then by how near the next one they are", () => {
    const now = race({
      racers: [
        racer(1, { passed: 1 }),
        racer(2, { passed: 1 }),
        racer(3, { passed: 2 }),
        racer(4, { ms: 5 }),
      ],
    });
    const at: Record<number, { x: number; y: number }> = {
      1: { x: 0, y: 37 },
      2: { x: 3, y: 37 },
      3: { x: 9, y: 37 },
    };
    expect(standings(now, (id) => at[id]).map((r) => r.id)).toEqual([4, 3, 2, 1]);
  });

  test("bets are for onlookers, one each, until the lights go out", () => {
    const grid = race({ phase: "grid", goAt: 1_000, bets: [{ userId: 8, on: 1, amount: 5 }] });
    expect(betRefused(grid, 9, 1, 20, 999)).toBeNull();
    expect(betRefused(grid, 9, 1, 20, 1_000)).toEqual(expect.any(String));
    expect(betRefused(grid, 8, 1, 20, 0)).toEqual(expect.any(String));
    expect(betRefused(grid, 2, 1, 20, 0)).toEqual(expect.any(String));
    expect(betRefused(grid, 9, 12, 20, 0)).toEqual(expect.any(String));
    for (const amount of [0, -5, 1.5, 201, "20", Number.NaN])
      expect(betRefused(grid, 9, 1, amount, 0)).toEqual(expect.any(String));
  });

  test("what a page asks for is checked", () => {
    const call = { course: "ring", tune: "open", stake: 50, split: "top3" } as const;
    expect(checkCall(call)).toEqual(call);
    for (const wrong of [
      { course: "moon" },
      { tune: "x" },
      { stake: 0.5 },
      { stake: 501 },
      { split: "toString" },
    ])
      expect(checkCall({ ...call, ...wrong })).toEqual({ refused: expect.any(String) });
    expect(checkCall(null)).toEqual({ refused: expect.any(String) });
    expect([fewest({ stake: 0 }), fewest({ stake: 1 })]).toEqual([1, 2]);
  });

  test("a time reads as one", () => {
    expect([raceTime(0), raceTime(9_876), raceTime(62_349)]).toEqual(["0:00.00", "0:09.87", "1:02.34"]);
  });
});
