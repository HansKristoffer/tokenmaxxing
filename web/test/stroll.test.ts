import { describe, expect, test } from "bun:test";
import { STEP_BURST, stepCost, takeStep, WAYS, type Way } from "@tokenmaxxing/core/world.ts";
import {
  advance,
  ahead,
  BODY,
  correct,
  headFor,
  newStroll,
  nextStep,
  type Point,
  pointsAlong,
  type Shut,
  SPEED,
  type Stroll,
  tileOf,
} from "../src/game/stroll.ts";

const none: Shut = () => false;

/** Walks `s` for `ms` at `want`, sending steps as the game does; returns them with when each went. */
function walk(s: Stroll, want: Point, ms: number, shut: Shut = none, frame = 1000 / 60) {
  let sent = tileOf(s);
  const steps: { way: Way; at: number }[] = [];
  const open = (way: Way) => {
    const [dx, dy] = WAYS[way];
    if (shut(sent[0] + dx, sent[1] + dy)) return null;
    if (dx && dy && (shut(sent[0] + dx, sent[1]) || shut(sent[0], sent[1] + dy))) return null;
    return "move" as const;
  };
  for (let now = 0; now < ms; now += frame) {
    advance(s, want, frame, shut, sent);
    for (let way = nextStep(sent, s, true, open); way; way = nextStep(sent, s, true, open)) {
      sent = [sent[0] + WAYS[way][0], sent[1] + WAYS[way][1]];
      steps.push({ way, at: now });
    }
    // The sent tile trails the figure by no more than a tile.
    expect(Math.max(Math.abs(s.x - sent[0]), Math.abs(s.y - sent[1]))).toBeLessThanOrEqual(1);
  }
  return { steps, sent };
}

describe("walking freely", () => {
  test("running at any angle, the server never refuses a step, with 40 ms of jitter", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let degrees = 0; degrees < 360; degrees += 3) {
      const a = (degrees * Math.PI) / 180;
      // Off the middle of the tile, so the two axes cross at all sorts of moments.
      const s = newStroll(random() - 0.5, random() - 0.5, a);
      const { steps } = walk(s, [Math.cos(a) * SPEED.run, Math.sin(a) * SPEED.run], 8_000);
      let budget = STEP_BURST;
      let last = 0;
      let arrived = 0;
      for (const { way, at } of steps) {
        arrived = Math.max(arrived, at + random() * 40);
        const next = takeStep(budget, last, arrived, 1, stepCost(way));
        expect(next).not.toBeNull();
        budget = next!;
        last = arrived;
      }
    }
  });

  test("slides along a wall, never closer than the body, and goes no step into it", () => {
    const wall: Shut = (_x, y) => y === -1;
    const s = newStroll(0, 0, 0);
    const { steps, sent } = walk(s, [3, -3], 2_000, wall);
    expect(s.y).toBeGreaterThanOrEqual(-0.5 + BODY - 1e-6);
    expect(s.x).toBeGreaterThan(4);
    expect(sent[1]).toBe(0);
    expect(steps.every((p) => p.way === "right")).toBe(true);
  });

  test("goes round a corner it cannot cut in two straight steps", () => {
    const post: Shut = (x, y) => x === 1 && y === 0;
    const s = newStroll(0, 0, 0);
    const { steps } = walk(s, [3, 3], 600, post);
    expect(steps.map((p) => p.way)[0]).toBe("down");
  });

  test("is off and stopped within about a tenth of a second", () => {
    const s = newStroll(0, 0, 0);
    for (let i = 0; i < 6; i++) advance(s, [4, 0], 1000 / 60, none, [0, 0]);
    expect(s.vx).toBeGreaterThan(3.7);
    for (let i = 0; i < 6; i++) advance(s, [0, 0], 1000 / 60, none, [0, 0]);
    expect(s.vx).toBe(0);
  });

  test("standing still, the step it was holding back is sent", () => {
    expect(nextStep([0, 0], { x: 0.6, y: 0 }, true, () => "move")).toBeNull();
    expect(nextStep([0, 0], { x: 0.6, y: 0 }, false, () => "move")).toBe("right");
    expect(nextStep([0, 0], { x: 0.55, y: 0 }, true, () => "portal")).toBe("right");
  });

  test("follows a clicked walk and arrives", () => {
    const s = newStroll(0, 0, 0);
    s.points = pointsAlong([0, 0], ["right", "down-right", "down"]);
    for (let i = 0; i < 200; i++) advance(s, headFor(s, SPEED.walk), 1000 / 60, none, [0, 0]);
    expect(Math.hypot(s.x - 2, s.y - 2)).toBeLessThan(0.1);
    expect(s.points).toEqual([]);
  });

  test("a correction near by is walked off, a far one is taken at once", () => {
    const s = newStroll(1, 0, 0);
    correct(s, [0, 0]);
    expect(s.x).toBe(1);
    for (let i = 0; i < 60; i++) advance(s, [4, 0], 1000 / 60, none, [0, 0]);
    expect(s.pull).toBeNull();
    correct(s, [20, 0]);
    expect(s.x).toBe(20);
  });

  test("reaches for what is ahead, nearest first, and not for what is behind", () => {
    const s = newStroll(0.2, 0, 0.9);
    expect(ahead(s, [0, 0])).toEqual(["right", "down"]);
  });
});
