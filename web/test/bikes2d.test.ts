import { afterEach, describe, expect, test } from "bun:test";
import { CAR_MODELS, type CarModel, carModel, onTwoWheels, PAINTS } from "@tokenmaxxing/core/cars.ts";
import { TILE } from "@tokenmaxxing/core/world.ts";
import { bikePixels, bikePlan, bikeSeat, bikeSprite } from "../src/art/bikes2d.ts";
import { BYBIL, type CarLook, TURNS } from "../src/art/car-inks.ts";
import { carLamps, carSprite } from "../src/art/cars2d.ts";
import { characterFrame } from "../src/art/characters.ts";
import type { ShownCar } from "../src/drive/live.ts";
import type { Frame } from "../src/game/frame.ts";
import type { Avatar } from "../src/game/world.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";
import { BARE_LOOK, recordingDocument } from "./support.ts";

installHeadlessGlobals();
const { drawCars } = await import("../src/drive/draw2d.ts");
const { live } = await import("../src/drive/live.ts");
const { world } = await import("../src/game/world.ts");

const PAINT = "#d8392f";
const BIKES = CAR_MODELS.filter(onTwoWheels);
const RIDDEN: CarLook = { ridden: true };
const HELD: CarLook[] = [
  {},
  RIDDEN,
  { ridden: true, lean: 0.6 },
  { ridden: true, lean: -0.6 },
  { ridden: true, dive: -0.35 },
  { ridden: true, dive: -0.35, lean: 0.6 },
];
const SOUTH = Math.PI / 2;

const NEAR = [-2, -1, 0, 1, 2].flatMap((j) => [-2, -1, 0, 1, 2].map((i) => [i, j] as const));

const painted = (rows: readonly (readonly string[])[]): [number, number][] =>
  rows.flatMap((row, y) => row.flatMap((c, x): [number, number][] => (c ? [[x, y]] : [])));
const span = (at: readonly [number, number][], k: 0 | 1): number =>
  Math.max(...at.map((p) => p[k])) - Math.min(...at.map((p) => p[k])) + 1;
const colours = (m: CarModel, turn: number, look: CarLook): Set<string> =>
  new Set(bikePixels(m, PAINT, turn, look).rows.flat());

/** How many pieces a drawing falls into, what has only a line of ink between it holding on to each other. */
function pieces(at: readonly [number, number][]): number {
  const left = new Set(at.map(([x, y]) => `${x},${y}`));
  let n = 0;
  for (const start of at) {
    if (!left.delete(start.join())) continue;
    n++;
    const queue = [start];
    for (const [x, y] of queue)
      for (const [dx, dy] of NEAR) if (left.delete(`${x + dx},${y + dy}`)) queue.push([x + dx, y + dy]);
  }
  return n;
}

describe.each(BIKES.map((m) => [m.id, m] as const))("%s", (_, model) => {
  test("is never cut off nor in bits, whichever way it points and however it is held", () => {
    for (const look of HELD)
      for (let turn = 0; turn < TURNS; turn++) {
        const says = `${turn} ${JSON.stringify(look)}`;
        const { rows, size, y } = bikePixels(model, PAINT, turn, look);
        for (const row of rows) expect(row).toHaveLength(size);
        for (const row of [rows[0]!, rows.at(-1)!]) expect(row.some(Boolean), says).toBe(false);
        expect(
          rows.some((row) => row[0] || row.at(-1)),
          says,
        ).toBe(false);
        expect(y).toBeLessThan(rows.length);
        expect(pieces(painted(rows)), says).toBe(1);
      }
  });

  test("is as long and as wide as the catalogue says", () => {
    const across = span(painted(bikePixels(model, PAINT, 0, RIDDEN).rows), 0);
    const narrow = span(painted(bikePixels(model, PAINT, TURNS / 4, RIDDEN).rows), 0);
    expect(Math.abs(across - model.length * TILE)).toBeLessThanOrEqual(2);
    expect(Math.abs(narrow - model.width * TILE)).toBeLessThanOrEqual(2);
  });

  test("the paint is its own, and it brakes", () => {
    expect(colours(model, 0, RIDDEN)).toContain(PAINT);
    const north = (TURNS * 3) / 4;
    expect(colours(model, north, { ...RIDDEN, brake: true })).not.toEqual(colours(model, north, RIDDEN));
  });

  test("the garage has it from the side and from above, as big as it is", () => {
    const made = recordingDocument();
    bikePlan(model, PAINT, 28, false);
    bikePlan(model, PAINT, 28, true);
    const [side, above] = made;
    expect(Math.abs(side!.width - model.length * 28)).toBeLessThan(6);
    expect(Math.abs(above!.height - model.length * 28)).toBeLessThan(6);
    for (const canvas of made) {
      expect(canvas.bad).toEqual([]);
      expect(canvas.paints.length).toBeGreaterThan(100);
    }
  });
});

test("the town's own has its green on the mudguards", () => {
  const model = carModel("bycykel")!;
  expect(colours(model, 0, { town: true })).toContain(BYBIL);
  expect(colours(model, 0, {})).not.toContain(BYBIL);
});

test("a sprite is baked once for each way it is held, and leans go in steps", () => {
  const made = recordingDocument();
  const model = carModel("commando")!;
  const upright = carSprite(model, PAINT, 0, RIDDEN);
  expect(carSprite(model, PAINT, 0.01, { ridden: true, lean: 0.02, dive: 0.1 })).toBe(upright);
  expect(carSprite(model, PAINT, 0, {})).not.toBe(upright);
  expect(carSprite(model, PAINT, 0, { ridden: true, lean: 0.5 })).not.toBe(upright);
  expect(carSprite(model, PAINT, 0, { ridden: true, dive: -0.3 })).not.toBe(upright);
  expect(made).toHaveLength(4);
  for (const canvas of made) expect(canvas.bad).toEqual([]);
});

test("whoever rides it goes with it: into the turn, and up with the front wheel", () => {
  const model = carModel("r1")!;
  const seat = (a: number, look: CarLook, i = 0) => bikeSeat(model, a, { ...RIDDEN, ...look }, i);
  // Its right is the west when it points south, and the east when it points north.
  expect(seat(SOUTH, { lean: 0.5 })[0]).toBeLessThan(seat(SOUTH, {})[0] - 2);
  expect(seat(-SOUTH, { lean: 0.5 })[0]).toBeGreaterThan(seat(-SOUTH, {})[0] + 2);
  expect(seat(0, { dive: -0.3 })[1]).toBeLessThan(seat(0, {})[1]);
  // One sits behind the other.
  expect(seat(0, {}, 1)[0]).toBeLessThan(seat(0, {})[0] - 4);
  expect(seat(Math.PI, {}, 1)[0]).toBeGreaterThan(seat(Math.PI, {})[0] + 4);
});

test("one lamp in front and one behind", () => {
  const { head, tail } = carLamps(carModel("maxxi")!, 0);
  expect([head.length, tail.length]).toEqual([1, 1]);
  expect(head[0]![0]).toBeGreaterThan(0);
  expect(tail[0]![0]).toBeLessThan(0);
});

describe("in town", () => {
  afterEach(() => {
    live.cars.clear();
    world.avatars.clear();
  });

  /** What goes on the canvas, first to last, for the driver 1 and somebody 2 behind them on a motorcycle. */
  function drawn(a: number, seats: (number | null)[]): unknown[] {
    recordingDocument();
    const looks = [BARE_LOOK, { ...BARE_LOOK, outfit: 3 }];
    for (const [i, look] of looks.entries())
      world.avatars.set(i + 1, { info: { id: i + 1, name: "Ada", level: 1, look }, bubble: null } as Avatar);
    const model = carModel("maxxi")!;
    const ridden = seats[0] !== null;
    const car = { paint: 1, kind: "own", owner: 1, seats };
    const shown = { x: 2, y: 2, a, lean: 0, dive: 0, rolled: 0, brake: false, ridden, model, car };
    live.cars.set(1, shown as unknown as ShownCar);
    const put: unknown[] = [];
    const items: Frame["items"] = [];
    drawCars({
      g: { drawImage: (what: unknown) => put.push(what) },
      items,
      labels: [],
      now: 0,
      view: { x0: 0, y0: 0, x1: 100, y1: 100 },
      toScreen: (x: number, y: number) => [x, y],
    } as unknown as Frame);
    for (const item of items) item.draw();
    const names = new Map<unknown, string>();
    const paint = PAINTS[1].colour;
    names.set(bikeSprite(model, paint, a, { ridden }).canvas, "bike");
    names.set(bikeSprite(model, paint, a, { ridden }, true).canvas, "bars");
    for (const facing of ["up", "down", "left", "right"] as const)
      for (const [i, look] of looks.entries())
        names.set(characterFrame(look, facing, "sit"), `${i ? "friend" : "driver"} ${facing}`);
    return put.map((p) => names.get(p));
  }

  test("whoever is on it is seen, the nearer over the further, and the bars over whoever comes this way", () => {
    expect(drawn(0, [1, 2])).toEqual(["bike", "friend right", "driver right"]);
    expect(drawn(Math.PI, [1, 2])).toEqual(["bike", "friend left", "driver left"]);
    expect(drawn(SOUTH, [1, 2])).toEqual(["bike", "friend down", "driver down", "bars"]);
    expect(drawn(-SOUTH, [1, 2])).toEqual(["bike", "driver up", "friend up"]);
  });

  test("parked, it stands there alone", () => {
    expect(drawn(0, [null, null])).toEqual(["bike"]);
    expect(drawn(SOUTH, [])).toEqual(["bike"]);
  });
});
