import { afterEach, expect, test } from "bun:test";
import { bindWheel, viewHooks } from "../src/game/camera.ts";
import { bindTouch } from "../src/game/touch.ts";

afterEach(() => {
  delete viewHooks.zoom;
  delete viewHooks.zoomBy;
  delete viewHooks.rotate;
});

test("3D takes fine wheel and trackpad movement while the pixel camera waits for a notch", () => {
  const stage = new EventTarget() as HTMLElement;
  bindWheel(stage);
  const wheel = (deltaY: number, deltaMode = 0, ctrlKey = false) => {
    const event = Object.assign(new Event("wheel", { cancelable: true }), { deltaY, deltaMode, ctrlKey });
    stage.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
  };
  const steps: number[] = [];
  viewHooks.zoom = (step) => steps.push(step);
  wheel(-10);
  expect(steps).toEqual([]);
  viewHooks.zoomBy = (delta) => steps.push(delta);
  for (let i = 0; i < 6; i++) wheel(-10);
  expect(steps).toHaveLength(6);
  expect(steps.reduce((a, b) => a + b)).toBeCloseTo(1);
  wheel(6, 0, true);
  wheel(-3, 1);
  wheel(1, 2);
  wheel(-120);
  wheel(0);
  expect(steps.slice(6)).toEqual([-0.5, 1, -1, 1]);
  delete viewHooks.zoomBy;
  wheel(-50);
  expect(steps).toHaveLength(10);
  wheel(-10);
  expect(steps.at(-1)).toBe(1);
  expect(steps).toHaveLength(11);
});

test("a pinch tracks distance continuously without resetting the twist or zoom", () => {
  const stage = new EventTarget() as HTMLElement;
  bindTouch(stage);
  let level = 0;
  let turns = 0;
  viewHooks.zoomBy = (delta) => {
    expect(Number.isFinite(delta)).toBe(true);
    expect(delta).not.toBe(0);
    level += delta;
  };
  viewHooks.rotate = (step) => {
    turns += step;
  };
  const touch = (type: string, pointerId: number, clientX: number, clientY: number) => {
    stage.dispatchEvent(
      Object.assign(new Event(type), { pointerType: "touch", pointerId, clientX, clientY }),
    );
  };
  touch("pointerdown", 1, 0, 0);
  touch("pointerdown", 2, 100, 0);
  touch("pointermove", 2, 110, 0);
  expect(level).toBeGreaterThan(0);
  expect(level).toBeLessThan(1);
  touch("pointermove", 2, 120 * Math.cos(0.4), 120 * Math.sin(0.4));
  touch("pointermove", 2, 135 * Math.cos(0.8), 135 * Math.sin(0.8));
  expect(level).toBeCloseTo(1);
  expect(turns).toBe(1);
  touch("pointermove", 2, 100 * Math.cos(0.8), 100 * Math.sin(0.8));
  expect(level).toBeCloseTo(0);
  touch("pointermove", 2, 0, 0);
  touch("pointercancel", 2, 0, 0);
  const end = level;
  touch("pointermove", 1, 50, 0);
  expect(level).toBe(end);
});
