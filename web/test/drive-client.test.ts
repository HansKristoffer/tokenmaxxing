import { describe, expect, test } from "bun:test";
import { type Car, carModel, STEP_OUT_SPEED } from "@tokenmaxxing/core/cars.ts";
import { TICK_MS } from "@tokenmaxxing/core/world.ts";
import { EXTRAPOLATE_MS, followSample, push, type Sample, sampleAt } from "../src/drive/fleet.ts";
import { actionOf, Held, inputOf, keyWheel, passes } from "../src/drive/keys.ts";
import { asideOf, type Box, covers, fadeSlip, outOf, reachTo, slipOf, sway } from "../src/drive/motion.ts";
import { footOffer, nearestCar, seatOffer } from "../src/drive/prompts.ts";
import { advance, BODY, newStroll } from "../src/game/stroll.ts";

const at = (t: number, x: number, more: Partial<Sample> = {}): Sample => ({
  t,
  x,
  y: 0,
  a: 0,
  speed: 10,
  steer: 0,
  flags: 0,
  ...more,
});

describe("another's car, a moment ago", () => {
  test("is between the two words round that moment", () => {
    const past = [at(0, 0), at(100, 1, { speed: 12 })];
    expect(sampleAt(past, 50)).toMatchObject({ x: 0.5, speed: 11 });
  });

  test("turns the short way round", () => {
    const past = [at(0, 0, { a: 3.1 }), at(100, 0, { a: -3.1 })];
    expect(Math.abs(sampleAt(past, 50).a)).toBeCloseTo(Math.PI, 1);
  });

  test("carries on a little when a report is late, and then holds", () => {
    const past = [at(0, 0), at(100, 1)];
    expect(sampleAt(past, 200).x).toBeCloseTo(2);
    expect(sampleAt(past, 100 + EXTRAPOLATE_MS).x).toBeCloseTo(sampleAt(past, 5000).x);
    expect(sampleAt([at(0, 0), at(100, 1, { speed: 0 })], 200).x).toBe(1);
  });

  test("moves off without a jump after standing long", () => {
    const past: Sample[] = [];
    push(past, at(0, 0, { speed: 0 }));
    push(past, at(9000, 0.5));
    expect(sampleAt(past, 9000 - TICK_MS).x).toBe(0);
    expect(sampleAt(past, 9000 - TICK_MS / 2).x).toBeCloseTo(0.25);
  });

  test("an unevenly timed word is put near the town's beat", () => {
    const past: Sample[] = [];
    push(past, at(0, 0));
    push(past, at(TICK_MS + 40, 1));
    expect(past.at(-1)!.t).toBeGreaterThan(TICK_MS);
    expect(past.at(-1)!.t).toBeLessThan(TICK_MS + 20);
  });

  test("goes on at its speed and is only pulled towards what is heard", () => {
    const was = at(0, 0);
    expect(followSample(was, at(0, 1), 100).x).toBeCloseTo(1);
    const ahead = followSample(was, at(0, 3), 100).x;
    expect(ahead).toBeGreaterThan(1);
    expect(ahead).toBeLessThan(3);
    expect(followSample(was, at(0, 30), 16).x).toBe(30);
  });

  test("put far away, is simply there", () => {
    const past = [at(0, 0)];
    push(past, at(100, 30));
    expect(sampleAt(past, 0).x).toBe(30);
  });
});

describe("a correction", () => {
  test("small, is eased in; big, is taken at once", () => {
    const from = { x: 1, y: 0, a: 0 };
    const slip = slipOf({ x: 0, y: 0, a: 0 }, from, { x: 0.5, y: 0, a: 0 });
    expect(slip.x).toBeCloseTo(0.5);
    expect(fadeSlip(slip, 100).x).toBeLessThan(0.3);
    expect(fadeSlip(slip, 1000).x).toBeLessThan(0.01);
    expect(slipOf({ x: 0, y: 0, a: 0 }, from, { x: 9, y: 0, a: 0 })).toEqual({ x: 0, y: 0, a: 0 });
  });
});

describe("the body", () => {
  test("dips braking and rolls outwards in a turn", () => {
    const still = { lean: 0, dive: 0, speed: 10, a: 0 };
    expect(sway(still, 8, 0, 100).dive).toBeGreaterThan(0);
    expect(sway(still, 10, 0.2, 100).lean).toBeLessThan(0);
  });
});

const car = (more: Partial<Car> = {}): Car => ({
  id: 1,
  model: "mustang",
  paint: 0,
  kind: "town",
  owner: 0,
  x: 10,
  y: 10,
  a: 0,
  speed: 0,
  steer: 0,
  flags: 0,
  seats: [null, null, null, null],
  ...more,
});
const near = (c: Car, speed = 0) => ({ car: c, x: c.x, y: c.y, a: c.a, speed, length: 2.3, width: 1.1 });

describe("people and cars", () => {
  test("a car covers the tiles under it", () => {
    const box = near(car({ x: 10.5, y: 10.5 }));
    expect(covers(box, 10, 10)).toBe(true);
    expect(covers(box, 11, 10)).toBe(true);
    expect(covers(box, 10, 12)).toBe(false);
  });

  test("in the way of a moving one, somebody is pushed out to their own side", () => {
    const moving = { ...near(car()), speed: 10 };
    expect(asideOf(12, 10.2, [moving])[1]).toBeGreaterThan(0.5);
    expect(asideOf(12, 9.8, [moving])[1]).toBeLessThan(-0.5);
    // Behind it, well ahead, beside it, or with the car standing: left alone.
    expect(asideOf(7, 10, [moving])).toEqual([0, 0]);
    expect(asideOf(22, 10, [moving])).toEqual([0, 0]);
    expect(asideOf(12, 12, [moving])).toEqual([0, 0]);
    expect(asideOf(12, 10, [near(car())])).toEqual([0, 0]);
    // Backing up, what is behind it moves.
    expect(asideOf(8, 10.2, [{ ...moving, speed: -5 }])[1]).toBeGreaterThan(0);
  });

  test("where one has stopped on somebody they stand beside it, between two of them as well", () => {
    const parked = { ...near(car()), a: 0.5 };
    const next = { ...parked, x: 10.8, y: 8.6 };
    for (let i = 0; i < 200; i++) {
      const [x, y] = [8.6 + (i % 20) * 0.14, 9 + Math.floor(i / 20) * 0.2];
      const [dx, dy] = asideOf(x, y, [parked]);
      expect(reachTo(parked, x + dx, y + dy)).toBeGreaterThanOrEqual(BODY - 1e-9);
      expect(Math.hypot(dx, dy)).toBeLessThan(1);
    }
    const [dx, dy] = asideOf(10, 10.1, [next, parked]);
    for (const c of [parked, next])
      expect(reachTo(c, 10 + dx, 10.1 + dy)).toBeGreaterThanOrEqual(BODY - 1e-9);
  });
});

const names = { person: (id: number) => (id === 2 ? "Ada" : undefined), company: () => "Acme" };
const me = { id: 1, companyId: 5 };
const model = carModel("mustang")!.name;

describe("what a car offers", () => {
  test("from outside: get in, ride, or why not", () => {
    expect(footOffer(car(), me, names)).toMatchObject({
      does: "enter",
      prompt: { text: `Get in the ${model}` },
    });
    const driven = car({ seats: [2, null, null, null] });
    expect(footOffer(driven, me, names).prompt.text).toBe("Ride with Ada");
    expect(footOffer(car({ kind: "own", owner: 2 }), me, names)).toMatchObject({
      does: "none",
      prompt: { text: "🔒 Ada's Fork" },
    });
    expect(footOffer(car({ kind: "company", owner: 9 }), me, names).prompt.text).toBe("🔒 Acme's Fork");
    expect(footOffer(car({ seats: [2, 3, 4, 5] }), me, names).does).toBe("none");
  });

  test("the nearest car within reach, one that is standing", () => {
    const [a, b] = [near(car()), near(car({ id: 2, x: 13 }))];
    expect(nearestCar([a, b], 12.5, 10)?.car.id).toBe(2);
    expect(nearestCar([a], 20, 10)).toBeNull();
    expect(nearestCar([near(car(), STEP_OUT_SPEED)], 10, 10)).toBeNull();
  });

  test("from the seat: the free wheel, else out when slow", () => {
    const left = car({ seats: [null, 1, null, null] });
    expect(seatOffer(left, 1, 0, me)).toMatchObject({ does: "wheel", prompt: { key: "E" } });
    expect(seatOffer({ ...left, kind: "own", owner: 2 }, 1, 0, me)?.does).toBe("leave");
    expect(seatOffer(car({ seats: [1, null] }), 0, 0, me)?.does).toBe("leave");
    expect(seatOffer(car({ seats: [1, null] }), 0, 10, me)).toBeNull();
  });
});

describe("the keys", () => {
  test("let go all at once, and two keys of one action hold it", () => {
    const held = new Held();
    held.down("KeyW");
    held.down("ArrowUp");
    held.up("KeyW");
    expect(inputOf(held, null, 0).gas).toBe(1);
    held.down("Space");
    held.clear();
    expect(inputOf(held, null, 0)).toEqual({ gas: 0, steer: 0, handbrake: false });
  });

  test("the table: E the horn, H the keys, and only chat, menu, map and zoom pass", () => {
    expect([actionOf("KeyE"), actionOf("KeyH"), actionOf("KeyF")]).toEqual(["use", "help", "enter"]);
    expect(["Enter", "Escape", "KeyM", "F5"].every(passes)).toBe(true);
    expect(["KeyP", "BracketLeft", "KeyT", "KeyG"].some(passes)).toBe(false);
  });

  test("a keyboard's wheel reaches full lock later at speed, and comes back quickly", () => {
    const after = (speed: number) => keyWheel(0, 1, 0.1, speed);
    expect(after(20)).toBeLessThan(after(0) / 2);
    expect(keyWheel(1, 0, 0.1, 20)).toBeCloseTo(0);
    expect(keyWheel(0.5, -1, 0.1, 20)).toBeCloseTo(-0.5);
  });

  test("a screen's pedals and wheel add to the keys", () => {
    const touch = { gas: -1, steer: 0.5, handbrake: true };
    expect(inputOf(new Held(), null, 0.2, touch)).toEqual({ gas: -1, steer: 0.5, handbrake: true });
  });
});

test("somebody on foot is kept out of a car's body, however it stands", () => {
  const box: Box = { x: 10, y: 10, a: 0.6, length: 2.2, width: 1.1 };
  for (let i = 0; i < 400; i++) {
    const [x, y] = [8.4 + (i % 20) * 0.16, 8.4 + Math.floor(i / 20) * 0.16];
    const out = outOf(box, x, y, 0.25);
    expect(reachTo(box, ...out)).toBeGreaterThanOrEqual(0.25 - 1e-9);
    // Whoever is clear of it already is left alone.
    if (reachTo(box, x, y) >= 0.25) expect(out).toEqual([x, y]);
  }
});

test("nobody squeezes through between a wall and a car at a slant, nor is stuck there", () => {
  const box: Box = { x: 3, y: -0.2, a: 0.5, length: 2.2, width: 1.1 };
  const isWall = (_x: number, y: number) => y >= 1;
  const clear = (x: number, y: number, body: number): [number, number] => {
    const [ox, oy] = outOf(box, x + 0.5, y + 0.5, body);
    return [ox - 0.5, oy - 0.5];
  };
  const s = newStroll(0, 0, 0);
  const go = (want: [number, number]) => {
    for (let i = 0; i < 180; i++) {
      advance(s, want, 1000 / 60, isWall, [0, 0], clear);
      expect(reachTo(box, s.x + 0.5, s.y + 0.5)).toBeGreaterThan(BODY - 0.02);
      expect(s.y).toBeLessThanOrEqual(0.5 - BODY + 1e-6);
    }
  };
  go([4, 0]);
  // The car's nearest corner to the wall is further on than they get.
  const corner = box.x + (box.length / 2) * Math.cos(box.a) - (box.width / 2) * Math.sin(box.a);
  expect(s.x + 0.5).toBeLessThan(corner - BODY);
  const there = s.x;
  go([-4, 0]);
  expect(s.x).toBeLessThan(there - 2);
});
