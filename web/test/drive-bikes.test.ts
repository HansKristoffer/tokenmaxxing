/** A bycykel and the motorcycles: how they lean and rear, who steps out of their way, and the words for them. */
import { describe, expect, test } from "bun:test";
import {
  CAR_MODELS,
  type Car,
  type CarModel,
  type CarReport,
  carModel,
  onTwoWheels,
  REPORT_MS,
  TOWN_BIKE,
} from "@tokenmaxxing/core/cars.ts";
import { type CarBody, type CarInput, groundOf, stepCar } from "@tokenmaxxing/core/drive.ts";
import { Solids } from "@tokenmaxxing/core/fps/solids.ts";
import { townMap } from "@tokenmaxxing/core/maps.ts";
import { TICK_MS } from "@tokenmaxxing/core/world.ts";
import { bellOf, ENGINES } from "../src/drive/bike-sound.ts";
import { BEHIND_MS, followSample, push, type Sample, sampleAt } from "../src/drive/fleet.ts";
import { hintsOf } from "../src/drive/keys.ts";
import { asideOf, cornering, type Sway, swayOf } from "../src/drive/motion.ts";
import { footOffer, seatOffer } from "../src/drive/prompts.ts";
import { BODY } from "../src/game/stroll.ts";

const [bycykel, maxxi, commando, r1] = ["bycykel", "maxxi", "commando", "r1"].map((id) => carModel(id)!) as [
  CarModel,
  CarModel,
  CarModel,
  CarModel,
];
const golf = carModel("gpti")!;

/** All road, and nothing in the way. */
const ground = {
  ...groundOf(townMap([]), new Solids([], { x0: -500, z0: -500, x1: 500, z1: 500 })),
  isRoad: () => true,
};
const FULL: CarInput = { gas: 1, steer: 0, handbrake: false };

interface Frame {
  t: number;
  body: CarBody;
  sway: Sway;
}
/** `model` driven for `seconds` as `input` says, looked at `fps` times a second. */
function driven(model: CarModel, seconds: number, fps: number, input: (t: number) => CarInput, speed = 0) {
  const body: CarBody = { x: 0, y: 0, a: 0, vx: speed, vy: 0, steer: 0 };
  let sway: Sway = { lean: 0, dive: 0, speed, a: 0 };
  const frames: Frame[] = [];
  for (let i = 1; i <= seconds * fps; i++) {
    stepCar(body, input(i / fps), 1 / fps, model, ground);
    const going = body.vx * Math.cos(body.a) + body.vy * Math.sin(body.a);
    sway = swayOf(sway, { speed: going, steer: body.steer, a: body.a }, 1000 / fps, model);
    frames.push({ t: i / fps, body: { ...body }, sway });
  }
  return frames;
}
const leans = (frames: Frame[]) => frames.map((f) => f.sway.lean);
const noses = (frames: Frame[]) => frames.map((f) => -f.sway.dive);

describe("on two wheels", () => {
  test("one leans into a turn, where a car is thrown out of it", () => {
    const right = { ...FULL, steer: 1 };
    for (const model of [bycykel, maxxi, commando, r1]) {
      expect(leans(driven(model, 1, 60, () => right, 8)).at(-1)).toBeGreaterThan(0.25);
      expect(leans(driven(model, 1, 60, () => ({ ...right, steer: -1 }), 8)).at(-1)).toBeLessThan(-0.25);
    }
    expect(leans(driven(golf, 1, 60, () => right, 8)).at(-1)).toBeLessThan(0);
  });

  test("never further than it can, a bycykel least, whatever is done to it", () => {
    const wild = (t: number): CarInput => ({
      gas: 1,
      steer: Math.sign(Math.sin(t * 5)),
      handbrake: t % 1 > 0.6,
    });
    const most = (model: CarModel) => Math.max(...leans(driven(model, 8, 60, wild, model.top)).map(Math.abs));
    expect(most(r1)).toBeLessThanOrEqual(0.6);
    expect(most(r1)).toBeGreaterThan(0.45);
    expect(most(bycykel)).toBeLessThan(most(maxxi));
    expect(most(maxxi)).toBeLessThan(most(commando));
  });

  test("upright at walking pace, backwards, and once it stands", () => {
    const at = (speed: number) => {
      let s: Sway = { lean: 0, dive: 0, speed, a: 0 };
      for (let i = 1; i < 60; i++) s = swayOf(s, { speed, steer: 1, a: i * 0.05 }, 1000 / 60, bycykel);
      return s.lean;
    };
    expect(at(0.8)).toBe(0);
    expect(at(-3)).toBe(0);
    const stops = driven(r1, 4, 60, (t) => (t < 1 ? { ...FULL, steer: 1 } : { ...FULL, gas: 0 }), 10);
    const end = stops.at(-1)!.sway;
    const rest = swayOf({ ...end, speed: 0 }, { speed: 0, steer: 0, a: end.a }, 1500, r1);
    expect(rest.lean).toBeCloseTo(0, 3);
  });

  test("falls in over a moment, and the same at any frame rate", () => {
    const turns = (fps: number) => driven(commando, 1.5, fps, () => ({ ...FULL, steer: 1 }), 9);
    const at = (frames: Frame[], t: number) => frames.findLast((f) => f.t <= t + 1e-9)!.sway.lean;
    const [slow, usual, fast] = [30, 60, 144].map(turns) as [Frame[], Frame[], Frame[]];
    expect(at(usual, 0.05)).toBeLessThan(at(usual, 1) / 5);
    expect(at(usual, 0.5)).toBeGreaterThan(at(usual, 1) * 0.8);
    for (const t of [0.1, 0.2, 0.3, 0.5, 1, 1.5]) {
      expect(Math.abs(at(slow, t) - at(usual, t))).toBeLessThan(0.03);
      expect(Math.abs(at(fast, t) - at(usual, t))).toBeLessThan(0.03);
    }
  });

  test("the nose of what pulls hard comes up, and of anything with a fork goes down braking", () => {
    const off = (model: CarModel, fps = 60) => Math.max(...noses(driven(model, 2, fps, () => FULL)));
    expect(off(r1)).toBeGreaterThan(0.25);
    expect(off(r1)).toBeLessThanOrEqual(0.35);
    expect(off(commando)).toBeGreaterThan(0.03);
    expect(off(commando)).toBeLessThan(0.1);
    expect(Math.max(off(maxxi), off(bycykel))).toBeCloseTo(0);
    expect(Math.abs(off(r1, 30) - off(r1, 144))).toBeLessThan(0.03);
    // Down again well before its top speed.
    expect(noses(driven(r1, 3, 60, () => FULL)).at(-1)).toBeCloseTo(0, 2);
    const brakes = (model: CarModel) =>
      Math.min(...noses(driven(model, 1, 60, () => ({ ...FULL, gas: -1 }), 9)));
    expect(brakes(r1)).toBeLessThan(-0.03);
    expect(brakes(bycykel)).toBeCloseTo(0);
  });

  test("leans by the wheel as the handling turns by it", () => {
    for (const model of [bycykel, maxxi, commando, r1])
      for (const speed of [2, 5, model.top * 0.95]) {
        const [was, is] = driven(
          model,
          0.5,
          60,
          () => ({ gas: 0, steer: 0.7, handbrake: false }),
          speed,
        ).slice(-2);
        const turned = (is!.body.a - was!.body.a) * 60;
        const going = is!.sway.speed;
        expect(cornering(model, going, is!.body.steer) / (turned * going)).toBeCloseTo(1, 1);
      }
  });
});

/**
 * How `model` is seen by somebody else: its driver reports at the end of a frame, the line wavers, the town tells of it
 * on its beat, some beats with no news, and that comes down another line.
 */
function seenByOthers(model: CarModel, seconds: number, input: (t: number) => CarInput, speed = 0): Sway[] {
  const fps = 60;
  const waver = (n: number, most: number) => (((n * 7919) % 101) / 101) * most;
  const rides = driven(model, seconds, fps, input, speed);
  const reports = rides.filter((_, i) => i % Math.ceil((REPORT_MS * fps) / 1000) === 0);
  const past: Sample[] = [];
  const out: Sway[] = [];
  let [told, was, sway] = [-1, null as CarReport | null, null as Sway | null];
  for (let i = 0, tick = 1; i < seconds * fps; i++) {
    const now = (i * 1000) / fps;
    for (; tick * TICK_MS + waver(tick, 40) <= now; tick++) {
      const known = reports.findLastIndex((r, n) => r.t * 1000 + 15 + waver(n, 60) <= tick * TICK_MS);
      if (known === told) continue;
      told = known;
      const { body, sway } = reports[known]!;
      const at = { x: body.x, y: body.y, a: body.a, speed: sway.speed, steer: body.steer, flags: 0 };
      push(past, { t: tick * TICK_MS + waver(tick, 40), ...at });
    }
    if (!past.length) continue;
    const at = sampleAt(past, now - BEHIND_MS);
    was = was ? followSample(was, at, 1000 / fps) : at;
    sway = swayOf(sway ?? { lean: 0, dive: 0, speed: was.speed, a: was.a }, was, 1000 / fps, model);
    out.push(sway);
  }
  return out;
}
const steps = (of: number[]) => Math.max(...of.slice(1).map((v, i) => Math.abs(v - of[i]!)));

describe("somebody else's, heard of in fits", () => {
  test("is held steady in a steady turn, with its nose down", () => {
    for (const model of [bycykel, r1]) {
      const seen = seenByOthers(model, 5, () => ({ gas: 0.5, steer: 0.5, handbrake: false }), 7).slice(120);
      expect(Math.min(...seen.map((s) => s.lean))).toBeGreaterThan(0.2);
      expect(steps(seen.map((s) => s.lean))).toBeLessThan(0.002);
      expect(Math.max(...seen.map((s) => Math.abs(s.dive)))).toBeLessThan(0.03);
    }
  });

  test("goes over from one side to the other, and rears once, in one movement", () => {
    const weaves = seenByOthers(r1, 5, (t) => ({ ...FULL, gas: 0.5, steer: Math.sin(t * 2.5) }), 9);
    expect(steps(weaves.map((s) => s.lean))).toBeLessThan(0.05);
    const nose = seenByOthers(r1, 3, () => FULL).map((s) => -s.dive);
    const top = nose.indexOf(Math.max(...nose));
    expect(nose[top]).toBeGreaterThan(0.2);
    expect(steps(nose)).toBeLessThan(0.03);
    for (let i = 1; i < top; i++) expect(nose[i]!).toBeGreaterThan(nose[i - 1]! - 0.004);
  });
});

describe("in a narrow street", () => {
  const bike = { x: 10.5, y: 10.5, a: 0, speed: bycykel.top, length: bycykel.length, width: bycykel.width };

  test("a bycykel is let by with half a step, by who is in its way and nobody else", () => {
    // Right ahead of it: out of the way of its handlebars, and not into the wall on the other side of the lane.
    const [, dy] = asideOf(12, 10.6, [bike]);
    expect(10.6 + dy - bike.y).toBeGreaterThan(bycykel.width / 2 + BODY);
    expect(dy).toBeLessThan(0.6);
    // On the next tile over, two tiles further on, and behind it.
    expect(asideOf(11.5, 11.5, [bike])).toEqual([0, 0]);
    expect(asideOf(13.5, 10.5, [bike])).toEqual([0, 0]);
    expect(asideOf(9, 10.5, [bike])).toEqual([0, 0]);
  });
});

const car = (model: CarModel, more: Partial<Car> = {}): Car => ({
  id: 1,
  ...TOWN_BIKE,
  model: model.id,
  kind: model.town ? "town" : "own",
  owner: model.town ? 0 : 1,
  x: 10,
  y: 10,
  a: 0,
  speed: 0,
  steer: 0,
  flags: 0,
  seats: [null, null],
  ...more,
});
const names = { person: (id: number) => ({ 2: "Ada", 3: "Bo" })[id], company: () => "Acme" };
const me = { id: 1, companyId: 5 };

describe("in words", () => {
  test("one gets on, hops on behind and gets off", () => {
    const says = (c: Car) => footOffer(c, me, names).prompt.text;
    expect(says(car(bycykel))).toBe("Get on the Token Republic");
    expect(says(car(r1))).toBe("Get on the YAMLha R1");
    expect(says(car(bycykel, { seats: [2, null] }))).toBe("Hop on behind Ada");
    expect(says(car(bycykel, { seats: [2, 3] }))).toBe("The luggage rack is taken");
    expect(says(car(maxxi, { owner: 2, seats: [2, 3] }))).toBe("No room behind Ada");
    expect(says(car(commando, { owner: 2 }))).toBe("🔒 Ada's Commando");
    expect(says(car(maxxi, { owner: 2 }))).toBe("🔒 Ada's Maxxi");

    expect(seatOffer(car(bycykel, { seats: [null, 1] }), 1, 0, me)?.prompt).toEqual({
      key: "E",
      text: "Take the handlebars",
    });
    expect(seatOffer(car(r1, { seats: [1, null] }), 0, 0, me)?.prompt.text).toBe("Get off");
  });

  test("the same keys do what it has: a bell, pedals and a skid", () => {
    const does = (model: CarModel, isDriver = true) => hintsOf(isDriver, model).map(([, what]) => what);
    expect(does(bycykel).slice(0, 4)).toEqual(["pedal, brake", "steer", "skid", "bell"]);
    expect(does(r1).slice(0, 4)).toEqual(["gas, brake", "steer", "rear brake", "horn"]);
    expect(does(golf).slice(0, 4)).toEqual(["gas, brake", "steer", "handbrake", "horn"]);
    for (const model of [bycykel, r1]) {
      expect(does(model)).toContain("get off");
      expect(does(model, false)).toContain("get off");
    }
    expect(hintsOf(true, bycykel).map(([key]) => key)).toEqual(hintsOf(true, golf).map(([key]) => key));
  });

  test("everything with an engine and two wheels has a sound of its own", () => {
    const ridden = CAR_MODELS.filter((m) => onTwoWheels(m) && m.build !== "bicycle");
    expect(Object.keys(ENGINES)).toEqual(ridden.map((m) => m.id));
  });

  test("two bycykler in a rack have two bells", () => {
    for (let id = 1; id < 20; id++) expect(Math.abs(bellOf(id) - bellOf(id + 1))).toBeGreaterThan(80);
  });
});
