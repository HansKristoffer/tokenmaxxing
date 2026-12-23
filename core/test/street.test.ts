import { expect, test } from "bun:test";
import { stepOf, townMap } from "../src/maps.ts";
import { COBBLE, CROSSING, ROAD } from "../src/old-town.ts";
import {
  CART,
  cartOpen,
  clockMinutes,
  deliveredAt,
  facesCart,
  PAPER,
  POLSE,
  paperboyAt,
  paperRound,
  paperSpot,
  parseClock,
  SNAIL,
  snailAt,
  stepPace,
} from "../src/street.ts";
import { AVENUE } from "../src/town-plan.ts";
import { RUN_STEP_MS, takeStep } from "../src/world.ts";

/** Copenhagen wall time on 21 October 2026 (summer time, UTC+2) as epoch ms. */
const cph = (h: number, m = 0) => Date.UTC(2026, 9, 21, h - 2, m);

test("the clock is Copenhagen's, summer and winter", () => {
  expect(clockMinutes(cph(7, 30))).toBe(7 * 60 + 30);
  // After the clocks go back (25 October): UTC+1.
  expect(clockMinutes(Date.UTC(2026, 11, 1, 11, 0))).toBe(12 * 60);
  expect(parseClock("12:30")).toBe(750);
  expect(parseClock("07:00:30")).toBe(420.5);
  for (const bad of ["24:00", "7", "12:60", "noon", ""]) expect(parseClock(bad)).toBeNull();
});

test("the pølsevogn is open 11 to 14, and a rød pølse is free and short", () => {
  expect(POLSE.ms).toBe(10 * 60_000);
  expect(cartOpen(cph(10, 59))).toBe(false);
  expect(cartOpen(cph(11))).toBe(true);
  expect(cartOpen(cph(13, 59))).toBe(true);
  expect(cartOpen(cph(14))).toBe(false);
  const [x, y] = CART[0]!;
  expect(facesCart(x - 1, y, "right")).toBe(true);
  expect(facesCart(x, y + 1, "up")).toBe(true);
  expect(facesCart(x - 1, y, "left")).toBe(false);
});

test("a pølse lets you step faster, and only while it lasts", () => {
  const now = 1_000_000;
  expect(stepPace(now + 1, now)).toBe(POLSE.pace);
  expect(stepPace(now, now)).toBe(1);
  // Running on a pølse, with steps bunched a little by the network: too fast without one, fine with one.
  const gap = RUN_STEP_MS * POLSE.pace * 0.9;
  const run = (pace: number) => {
    let budget = 1;
    let at = 0;
    for (let i = 1; i <= 40; i++) {
      const next = takeStep(budget, at, i * gap, pace);
      if (next === null) return false;
      budget = next;
      at = i * gap;
    }
    return true;
  };
  expect(run(1)).toBe(false);
  expect(run(POLSE.pace)).toBe(true);
});

test("the snail waits until 07:00, crosses by 17:00, and sits at the flag after", () => {
  expect(snailAt(cph(6))).toMatchObject({ x: SNAIL.from, phase: "queued" });
  expect(snailAt(cph(7))).toMatchObject({ x: SNAIL.from, phase: "deploying" });
  expect(snailAt(cph(12)).x).toBeCloseTo((SNAIL.from + SNAIL.to) / 2);
  expect(snailAt(cph(17))).toMatchObject({ x: SNAIL.to, phase: "deployed" });
  expect(snailAt(cph(23, 59))).toMatchObject({ x: SNAIL.to, phase: "deployed" });
  // Everyone sees it in the same place: it's only the time.
  expect(snailAt(cph(9, 41))).toEqual(snailAt(cph(9, 41)));
});

test("the paperboy rides in from the west, past every door along the lanes, and out again", () => {
  const map = townMap([0, 1, 2, 3, 4]);
  const doors = [...map.find("D"), ...map.find("I")];
  const round = paperRound(map, doors);
  expect(round.way[0]).toEqual([AVENUE.from, AVENUE.y]);
  expect(round.way.at(-1)).toEqual([AVENUE.from, AVENUE.y]);
  // Always on a road, a tile at a time.
  for (const [i, [x, y]] of round.way.entries()) {
    expect([",", ":", COBBLE, ROAD, CROSSING]).toContain(map.at(x, y));
    const next = round.way[i + 1];
    if (next) expect(Math.abs(next[0] - x) + Math.abs(next[1] - y)).toBe(1);
  }
  expect(round.passes.size).toBe(doors.length);
  for (const door of doors) {
    const at = deliveredAt(round, door)!;
    const boy = paperboyAt(round, at + 1e-6)!;
    const [ox, oy] = stepOf(...door).out;
    expect(boy.x).toBeCloseTo(ox, 2);
    expect(boy.y).toBeCloseTo(oy, 2);
    // The paper lands on the grass beside the step.
    const [px, py] = paperSpot(door);
    expect(Math.abs(px - ox) + Math.abs(py - oy)).toBe(1);
  }
  expect(paperboyAt(round, PAPER.at - 1)).toBeNull();
  expect(paperboyAt(round, PAPER.at)).toMatchObject({ x: AVENUE.from, y: AVENUE.y });
  expect(paperboyAt(round, PAPER.at + round.way.length / PAPER.tilesPerSecond / 60)).toBeNull();
  expect(deliveredAt(round, [5, 400])).toBeNull();
});
