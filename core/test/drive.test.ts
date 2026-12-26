/** How a car drives (`drive.ts`), on small towns made of boxes. */
import { describe, expect, test } from "bun:test";
import { CAR_MODELS, type CarModel, carModel, KMH } from "../src/cars.ts";
import {
  type CarBody,
  type CarInput,
  carFree,
  clearSpot,
  couldBeAt,
  type DriveGround,
  kmhOf,
  stepCar,
} from "../src/drive.ts";
import { type Solid, Solids } from "../src/fps/solids.ts";

const wall = (x0: number, z0: number, x1: number, z1: number): Solid => ({
  x0,
  z0,
  x1,
  z1,
  y0: 0,
  y1: 2,
  stuff: "stone",
});
const post = (x: number, z: number, r: number): Solid => ({
  ...wall(x - r, z - r, x + r, z + r),
  r,
});
const land = (solids: Solid[] = [], size = 400, road = (_x: number, _y: number) => true): DriveGround => ({
  solids: new Solids(solids, { x0: -size, z0: -size, x1: size, z1: size }),
  isRoad: road,
  others: [],
});

const sedan = carModel("corollama")!;
const at = (x = 0, y = 0, a = 0): CarBody => ({ x, y, a, vx: 0, vy: 0, steer: 0 });
const pedals = (gas = 0, steer = 0, handbrake = false): CarInput => ({ gas, steer, handbrake });
const speedOf = (b: CarBody) => b.vx * Math.cos(b.a) + b.vy * Math.sin(b.a);

/** Drives `body` for `seconds` at `fps` frames a second. */
function drive(
  body: CarBody,
  input: CarInput,
  seconds: number,
  model: CarModel = sedan,
  ground = land(),
  fps = 60,
) {
  const events = { hit: 0, slid: false };
  for (let i = 0; i < Math.round(seconds * fps); i++) {
    const e = stepCar(body, input, 1 / fps, model, ground);
    events.hit += e.hit;
    events.slid ||= e.sliding;
  }
  return events;
}

/** A repeatable stream of numbers from 0 to 1. */
function random(seed: number) {
  let s = seed;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

describe("driving", () => {
  test("every model gets to its top speed and no further, and brakes shorter than it gets there", () => {
    for (const model of CAR_MODELS) {
      const car = at();
      let most = 0;
      let toTop = 0;
      for (let i = 0; i < 60 * 12; i++) {
        stepCar(car, pedals(1), 1 / 60, model, land());
        most = Math.max(most, speedOf(car));
        if (!toTop && speedOf(car) > model.top * 0.99) toTop = car.x;
      }
      expect(most, model.id).toBeLessThanOrEqual(model.top + 1e-9);
      expect(speedOf(car), model.id).toBeGreaterThan(model.top * 0.99);
      const from = car.x;
      while (speedOf(car) > 0.2) stepCar(car, pedals(-1), 1 / 60, model, land());
      expect(car.x - from, model.id).toBeLessThan(toTop * 0.6);
    }
  });

  test("the brake holds a moment at a standstill, then it reverses", () => {
    const car = at();
    drive(car, pedals(-1), 0.1);
    expect(car.x).toBe(0);
    drive(car, pedals(-1), 1);
    expect(speedOf(car)).toBeLessThan(-2);
    drive(car, pedals(1), 0.6);
    expect(speedOf(car)).toBeGreaterThan(0);
  });

  test("coasting slows gently, and rough ground holds a car to its share of top speed", () => {
    const car = at();
    drive(car, pedals(1), 5);
    drive(car, pedals(), 1);
    expect(speedOf(car)).toBeGreaterThan(sedan.top * 0.6);
    const off = at();
    drive(
      off,
      pedals(1),
      10,
      sedan,
      land([], 400, () => false),
    );
    expect(speedOf(off)).toBeCloseTo(sedan.top * sedan.rough, 1);
  });

  test("the lock narrows with speed", () => {
    const turnRate = (speed: number) => {
      const car = { ...at(), vx: speed, steer: 1 };
      stepCar(car, pedals(0, 1), 1 / 120, sedan, land());
      return car.a * 120;
    };
    const radius = (speed: number) => speed / turnRate(speed);
    expect(radius(3)).toBeLessThan(2);
    expect(radius(12)).toBeGreaterThan(radius(3) * 2);
  });

  test("every model turns round in a roadway with a three-point turn or so", () => {
    // A roadway four tiles across, running along x.
    const street = land([wall(-50, -1, 50, 0), wall(-50, 4, 50, 5)]);
    for (const model of CAR_MODELS) {
      const car = at(0, 2.9);
      let gas = 1;
      let legs = 1;
      let still = 0;
      for (let i = 0; i < 60 * 40 && Math.abs(car.a) < Math.PI - 0.2; i++) {
        const { x, y } = car;
        // Full lock one way going forward, the other going back; turn about on meeting a kerb.
        const near = !carFree(street, x + car.vx * 0.12, y + car.vy * 0.12, car.a, model);
        if (near && speedOf(car) * gas > 0.3) {
          gas = -gas;
          legs++;
        }
        const careful = Math.abs(speedOf(car)) > 2.5 && speedOf(car) * gas > 0 ? 0 : gas;
        stepCar(car, pedals(careful, -gas), 1 / 60, model, street);
        still = Math.abs(speedOf(car)) < 0.05 ? still + 1 : 0;
        if (still > 40) {
          gas = -gas;
          legs++;
          still = 0;
        }
      }
      expect(Math.abs(car.a), model.id).toBeGreaterThan(Math.PI - 0.3);
      expect(legs, model.id).toBeLessThanOrEqual(7);
    }
  });

  test("the handbrake at speed swings the rear out, and it is caught again", () => {
    for (const model of CAR_MODELS) {
      const car = at();
      drive(car, pedals(1), 4, model);
      const slipNow = () => {
        const side = car.vy * Math.cos(car.a) - car.vx * Math.sin(car.a);
        return Math.abs(Math.atan2(side, Math.abs(speedOf(car))));
      };
      let slip = 0;
      for (let i = 0; i < 40; i++) {
        stepCar(car, pedals(1, 1, true), 1 / 60, model, land());
        slip = Math.max(slip, slipNow());
      }
      expect(slip, model.id).toBeGreaterThan(0.35);
      expect(slip, model.id).toBeLessThan(1.4);
      drive(car, pedals(1), 1.5, model);
      expect(slipNow(), model.id).toBeLessThan(0.05);
      expect(speedOf(car), model.id).toBeGreaterThan(5);
    }
  });

  test("the same drive ends in the same place at 30, 60 and 144 frames a second", () => {
    const run = (fps: number) => {
      const car = at();
      drive(car, pedals(1), 2, sedan, land(), fps);
      drive(car, pedals(1, 0.7), 1, sedan, land(), fps);
      drive(car, pedals(1, -1, true), 0.5, sedan, land(), fps);
      drive(car, pedals(-1), 1.5, sedan, land(), fps);
      return car;
    };
    const base = run(60);
    for (const fps of [30, 144]) {
      const car = run(fps);
      expect(Math.hypot(car.x - base.x, car.y - base.y)).toBeLessThan(0.3);
      expect(Math.abs(car.a - base.a)).toBeLessThan(0.08);
    }
  });

  test("a wall is slid along, not stopped at or bounced off", () => {
    const ground = land([wall(-50, 3, 200, 4)]);
    const car = at(0, 0, 0.4);
    const { hit } = drive(car, pedals(1), 4, sedan, ground);
    expect(hit).toBeGreaterThan(0);
    expect(car.x).toBeGreaterThan(sedan.top * 2);
    expect(car.y).toBeLessThan(3 - sedan.width / 2 + 0.02);
  });

  test("two minutes of wild driving never puts any model inside anything", () => {
    const solids: Solid[] = [
      wall(-21, -21, 21, -20),
      wall(-21, 20, 21, 21),
      wall(-21, -20, -20, 20),
      wall(20, -20, 21, 20),
    ];
    const rand = random(7);
    for (let i = 0; i < 40; i++) {
      const [x, z] = [rand() * 34 - 17, rand() * 34 - 17];
      if (Math.hypot(x, z) < 3) continue;
      if (i % 3 === 0) solids.push(post(x, z, 0.12));
      else if (i % 3 === 1) solids.push(wall(x, z, x + 0.14, z + 1 + rand() * 3));
      else solids.push(wall(x, z, x + 1 + rand() * 2, z + 1 + rand() * 2));
    }
    for (const model of CAR_MODELS) {
      const ground: DriveGround = { ...land(), solids: land(solids, 30).solids };
      const car = at();
      const next = random(model.length * 1000);
      let input = pedals(1);
      let far = 0;
      for (let i = 0; i < 60 * 120; i++) {
        if (i % 30 === 0) input = pedals(next() < 0.7 ? 1 : -1, Math.round(next() * 2 - 1), next() < 0.1);
        stepCar(car, input, 1 / 60, model, ground);
        far = Math.max(far, Math.hypot(car.x, car.y));
        if (!carFree(ground, car.x, car.y, car.a, model)) {
          expect({ model: model.id, i, x: car.x, y: car.y }).toBeUndefined();
        }
      }
      expect(far, model.id).toBeGreaterThan(5);
    }
  });

  test("flat out at a thin fence, nothing goes through", () => {
    const veyrun = carModel("veyrun")!;
    const ground = land([wall(30, -400, 30.1, 400)]);
    for (const a of [0, 0.3, 0.9]) {
      const car = at(0, 0, a);
      drive(car, pedals(1), 5, veyrun, ground, 30);
      expect(car.x).toBeLessThan(30);
    }
  });

  test("any model driven into a corner backs out of it", () => {
    const corner = land([wall(5, -10, 6, 10), wall(-10, 5, 6, 6)]);
    for (const model of CAR_MODELS)
      for (const heading of [0, 0.3, Math.PI / 4, 1.3]) {
        const car = at(0, 0, heading);
        drive(car, pedals(1), 3, model, corner);
        const from = { ...car };
        drive(car, pedals(-1), 2, model, corner);
        expect(Math.hypot(car.x - from.x, car.y - from.y), `${model.id} ${heading}`).toBeGreaterThan(2);
      }
  });

  test("another car is in the way", () => {
    const ground = { ...land(), others: [{ x: 8, y: 0, a: Math.PI / 2, length: 2.2, width: 1.1 }] };
    const car = at();
    expect(drive(car, pedals(1), 3, sedan, ground).hit).toBeGreaterThan(0);
    expect(car.x).toBeLessThan(8 - 0.55 - sedan.length / 2 + 0.05);
  });

  test("the fast ones are really quicker round a lap than the boring ones", () => {
    // A ring of road 8 tiles wide round a block, walls both sides.
    const ground = land([
      wall(-5, -5, 65, -4),
      wall(-5, 44, 65, 45),
      wall(-5, -4, -4, 44),
      wall(64, -4, 65, 44),
      wall(4, 4, 56, 36),
    ]);
    const marks = [
      [56, 0],
      [60, 4],
      [60, 36],
      [56, 40],
      [4, 40],
      [0, 36],
      [0, 4],
      [4, 0],
    ] as const;
    const lap = (id: string) => {
      const model = carModel(id)!;
      const car = at(4, 0);
      let next = 0;
      for (let i = 0; i < 60 * 120; i++) {
        const [x, y] = marks[next]!;
        if (Math.hypot(x - car.x, y - car.y) < 4) {
          next = (next + 1) % marks.length;
          if (next === 0) return i / 60;
        }
        const [tx, ty] = marks[next]!;
        let off = Math.atan2(ty - car.y, tx - car.x) - car.a;
        off = Math.atan2(Math.sin(off), Math.cos(off));
        // Slows for the bends it is coming up to.
        const slow = Math.abs(off) > 0.5 || Math.hypot(tx - car.x, ty - car.y) < 9;
        const gas = slow && speedOf(car) > 4 + model.grip * 8 ? -1 : 1;
        stepCar(car, pedals(gas, Math.max(-1, Math.min(1, off * 3))), 1 / 60, model, ground);
      }
      return Number.POSITIVE_INFINITY;
    };
    const boring = ["corollama", "finetuno", "vollmo"].map(lap);
    const fast = ["prompsche", "contextach", "f40", "veyrun"].map(lap);
    expect(Math.max(...fast)).toBeLessThan(Math.min(...boring) * 0.85);
  });

  test("the speedometer", () => {
    expect(kmhOf(-10)).toBe(Math.round(10 * KMH));
  });
});

describe("somewhere to put a car", () => {
  // A road along x, rough ground round it, a walled pen with no way in.
  const road = (_x: number, y: number) => y > 0 && y < 4;
  const pen = [wall(8, 8, 16, 9), wall(8, 15, 16, 16), wall(8, 9, 9, 15), wall(15, 9, 16, 15)];
  const ground = land(pen, 30, road);

  test("free, on the road when there is one near, along it", () => {
    const spot = clearSpot(ground, 0, 5, sedan)!;
    expect(road(spot.x, spot.y)).toBe(true);
    expect(Math.abs(Math.sin(spot.a))).toBeLessThan(0.1);
    expect(carFree(ground, spot.x, spot.y, spot.a, sedan)).toBe(true);
  });

  test("never where no road can be reached, and never on another car", () => {
    expect(clearSpot(ground, 12, 12, sedan, 2)).toBeNull();
    const taken = { ...ground, others: [{ x: 0, y: 2, a: 0, length: 3, width: 4 }] };
    const spot = clearSpot(taken, 0, 2, sedan)!;
    expect(carFree(taken, spot.x, spot.y, spot.a, sedan)).toBe(true);
    expect(Math.hypot(spot.x, spot.y - 2)).toBeGreaterThan(2);
  });

  test("a car can be where one can drive, along a wall too, but not in the pen", () => {
    expect(couldBeAt(ground, 0, 2)).toBe(true);
    expect(couldBeAt(ground, -10, 12)).toBe(true);
    // Its side against the pen's outer wall.
    expect(couldBeAt(ground, 8 - sedan.width / 2, 12)).toBe(true);
    expect(couldBeAt(ground, 12, 12)).toBe(false);
  });
});
