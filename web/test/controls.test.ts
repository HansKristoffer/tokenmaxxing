import { describe, expect, test } from "bun:test";
import { BUTTON, padOf, stick, trigger } from "../src/game/gamepad.ts";
import { angleOfWay, MAP_UP, resolveStep, vectorOf, wayFromYaw } from "../src/game/heading.ts";
import { act, labelOf } from "../src/game/prompt.ts";

describe("held keys to a way", () => {
  test("on each axis the last pressed wins, so opposite keys cancel to it", () => {
    expect(vectorOf(["left", "right"])).toEqual([1, 0]);
    expect(vectorOf(["right", "up", "left"])).toEqual([-1, 1]);
    expect(vectorOf([])).toEqual([0, 0]);
  });

  test("up the screen with the camera up the map is up the map", () => {
    expect(wayFromYaw(MAP_UP, 0, 1)).toBe("up");
    expect(wayFromYaw(MAP_UP, 1, 1)).toBe("up-right");
    expect(wayFromYaw(MAP_UP, -1, 0)).toBe("left");
    expect(wayFromYaw(MAP_UP, 0, 0)).toBeNull();
  });

  test("a turned camera turns them: the nearest of the eight to where it looks", () => {
    expect(wayFromYaw(0, 0, 1)).toBe("right");
    expect(wayFromYaw(0, 1, 0)).toBe("down");
    expect(wayFromYaw(0.3, 0, 1)).toBe("right");
    expect(wayFromYaw(0.5, 0, 1)).toBe("down-right");
    expect(wayFromYaw(-Math.PI, 0, -1)).toBe("right");
    expect(angleOfWay(wayFromYaw(2, 0, 1)!)).toBeCloseTo((Math.PI * 3) / 4);
  });

  test("a blocked diagonal slides along whichever way is open, the last key first", () => {
    const only = (open: string) => (w: string) => w === open;
    expect(resolveStep("up-right", () => true, "right")).toBe("up-right");
    expect(resolveStep("up-right", only("up"), "right")).toBe("up");
    expect(resolveStep("up-right", only("right"), "up")).toBe("right");
    expect(resolveStep("up-right", (w) => w !== "up-right", "right")).toBe("right");
    expect(resolveStep("up-right", () => false, "right")).toBe("right");
  });
});

describe("the controller", () => {
  test("sticks rest inside the dead zone and reach the whole way outside it", () => {
    expect(stick(0.1, -0.1)).toEqual([0, 0]);
    expect(stick(1, 0)).toEqual([1, 0]);
    expect(Math.hypot(...stick(0.8, 0.8))).toBeCloseTo(1);
    // The look curve is finer near the middle.
    expect(stick(0.5, 0, 2)[0]).toBeLessThan(stick(0.5, 0)[0]);
    expect(trigger(0.02)).toBe(0);
    expect(trigger(1)).toBe(1);
  });

  test("a button is just pressed only on the first frame it is down", () => {
    const raw = {
      axes: [0, -1, 0, 0],
      buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === BUTTON.a, value: 0 })),
    };
    const first = padOf(raw, new Set());
    expect(first.justPressed(BUTTON.a)).toBe(true);
    expect(first.move).toEqual([0, 1]);
    expect(padOf(raw, first.down).justPressed(BUTTON.a)).toBe(false);
  });
});

test("the prompt asks the same chain E runs, and runs nothing", () => {
  let ran = 0;
  const chain = () => void act("Toss a coin", () => ran++);
  expect(labelOf(chain)).toBe("Toss a coin");
  expect(ran).toBe(0);
  chain();
  expect(ran).toBe(1);
  expect(labelOf(() => {})).toBeNull();
});
