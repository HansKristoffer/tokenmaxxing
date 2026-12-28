import { expect, test } from "bun:test";
import { Vector3 } from "three";
import { CameraRig, fitView } from "../src/render3d/engine/rig.ts";
import { angleDelta } from "../src/render3d/people/motion.ts";

const room = { minX: 0, maxX: 24, minZ: 0, maxZ: 14, height: 2.6 };
const rig = () => new CameraRig({ getItem: () => null });

test("the widest town view clears the roofs at the bottom and reaches the seabed at the top", () => {
  const r = rig();
  const bounds = { minX: -7, maxX: 140, minZ: -7, maxZ: 119, height: 9 };
  r.frame({ view: 12, bounds });
  r.setAspect(16 / 9);
  r.setInsets(0, 40, 180, 110, 1280, 720);
  r.zoom(-20);
  for (let turn = 0; turn < 4; turn++) {
    r.update(16, 110, 80, true);
    const bottom = new Vector3(0, -1, -1).unproject(r.camera);
    const top = new Vector3(0, 1, 1).unproject(r.camera);
    expect(bottom.y).toBeGreaterThan(bounds.height);
    expect(top.y).toBeLessThan(-8);
    r.rotate(1);
  }
});

test("a bigger room needs a bigger picture, a wider screen needs less", () => {
  const small = { ...room, maxX: 8, maxZ: 8 };
  expect(fitView(room, 1.6)).toBeGreaterThan(fitView(small, 1.6));
  expect(fitView(room, 2.4)).toBeLessThanOrEqual(fitView(room, 1.2));
});

test("zooming stops at the whole room and at a close-up", () => {
  const r = rig();
  r.setAspect(1.6);
  r.frame({ view: 9, bounds: room });
  for (let i = 0; i < 20; i++) r.zoom(-1);
  const out = r.targetView();
  expect(out).toBeLessThanOrEqual(fitView(room, 1.6) + 1e-6);
  expect(out).toBeGreaterThanOrEqual(9);
  for (let i = 0; i < 40; i++) r.zoom(1);
  expect(r.targetView()).toBeGreaterThanOrEqual(3.4);
  expect(r.targetView()).toBeLessThan(out);
  r.zoom(0);
  expect(r.targetView()).toBeCloseTo(9);
});

test("a room smaller than the picture is shown whole", () => {
  const r = rig();
  r.setAspect(1.6);
  const tiny = { minX: 0, maxX: 5, minZ: 0, maxZ: 5, height: 2.6 };
  r.frame({ view: 12, bounds: tiny });
  expect(r.targetView()).toBeLessThan(12);
  // However far the player is from the middle, the picture stays where it is: on the room.
  r.update(16, 2.5, 2.5, true);
  const home = r.focus.clone();
  r.update(16, 40, -30, true);
  expect(r.focus.distanceTo(home)).toBeLessThan(1e-6);
});

test("the camera follows the player inside a big room and stops at its edges", () => {
  const r = rig();
  r.setAspect(1.6);
  const big = { minX: 0, maxX: 60, minZ: 0, maxZ: 60, height: 3 };
  r.frame({ view: 9, bounds: big });
  r.update(16, 30, 30, true);
  expect(r.focus.x).toBeCloseTo(30, 0);
  expect(r.focus.y).toBeCloseTo(30, 0);
  r.update(16, -100, 30, true);
  // Pushed far out of the room: held where the picture still lies on it (the room's own diamond on screen).
  expect(Math.hypot(r.focus.x - 30, r.focus.y - 30)).toBeLessThan(70);
});

test("quarter turns wrap and the azimuth takes the short way", () => {
  const r = rig();
  r.setAspect(1.6);
  r.frame({ view: 9, bounds: room });
  r.update(16, 12, 7, true);
  const start = r.azimuth;
  r.rotate(1);
  r.rotate(1);
  r.rotate(1);
  r.rotate(1);
  expect(r.quarter).toBe(0);
  r.rotate(-1);
  expect(r.quarter).toBe(3);
  for (let i = 0; i < 80; i++) r.update(16, 12, 7);
  // One step the other way is a quarter turn, not three.
  expect(Math.abs(angleDelta(start, r.azimuth))).toBeCloseTo(Math.PI / 2, 2);
});

test("panning moves the view and settles back", () => {
  const r = rig();
  r.setAspect(1.6);
  r.frame({ view: 9, bounds: { minX: 0, maxX: 80, minZ: 0, maxZ: 80, height: 3 } });
  r.update(16, 40, 40, true);
  const before = r.focus.clone();
  r.panBy(100, 0, 800);
  expect(r.panned()).toBe(true);
  r.update(16, 40, 40, true);
  expect(r.focus.distanceTo(before)).toBeGreaterThan(0.5);
  for (let i = 0; i < 200; i++) r.easePan(16);
  expect(r.panned()).toBe(false);
});

test("a pan stops at the room's edge, so dragging back moves the view at once", () => {
  const r = rig();
  r.setAspect(1.6);
  r.frame({ view: 9, bounds: { minX: 0, maxX: 80, minZ: 0, maxZ: 80, height: 3 } });
  r.update(16, 40, 40, true);
  for (let i = 0; i < 50; i++) r.panBy(-400, 0, 800);
  r.update(16, 40, 40, true);
  const edge = r.focus.clone();
  r.panBy(100, 0, 800);
  r.update(16, 40, 40, true);
  expect(r.focus.distanceTo(edge)).toBeGreaterThan(0.5);
});

test("the saved zoom is read back", () => {
  const r = new CameraRig({ getItem: () => "2" });
  expect(r.level).toBe(2);
  expect(new CameraRig({ getItem: () => "nonsense" }).level).toBe(0);
});

function townRig() {
  const r = rig();
  r.frame({ view: 14, bounds: { ...room, maxX: 80, maxZ: 80 } });
  r.update(16, 40, 40);
  return r;
}

test("zoom covers the same distance at different refresh rates in both directions", () => {
  function sample(hz: number, steps: number) {
    const r = townRig();
    const start = r.viewShown;
    r.zoom(steps, true);
    for (let frame = 0; frame < hz / 5; frame++) r.update(1000 / hz, 40, 40);
    return r.viewShown / start;
  }
  for (const steps of [0.25, 2, 4]) {
    const closer = sample(60, steps);
    expect(closer).toBeLessThan(1);
    for (const hz of [30, 60, 120]) {
      expect(sample(hz, steps)).toBeCloseTo(closer, 9);
      expect(sample(hz, -steps)).toBeCloseTo(1 / closer, 9);
    }
  }
});

test("reversing a gesture responds on the next frame even during a long zoom", () => {
  for (const direction of [1, -1]) {
    const r = townRig();
    const start = r.viewShown;
    r.zoom(direction * 3, true);
    r.update(100, 40, 40);
    const before = r.viewShown;
    expect(direction * (start - before)).toBeGreaterThan(0);
    expect(Math.abs(before / start - 1)).toBeLessThan(0.15);
    r.zoom(-direction * 0.1, true);
    r.update(16, 40, 40);
    expect(direction * (r.viewShown - before)).toBeGreaterThan(0);
    for (let i = 0; i < 60; i++) r.update(16, 40, 40);
    expect(r.viewShown).toBe(r.targetView());
  }
});

test("zoom keeps the shadow and trim scale stable until it needs wider coverage or settles", () => {
  const r = townRig();
  const wide = r.detailView;
  for (let i = 0; i < 20; i++) {
    r.zoom(0.1, true);
    r.update(16, 40, 40);
    expect(r.detailView).toBe(wide);
  }
  expect(r.viewShown).toBeLessThan(wide);
  for (let i = 0; i < 60; i++) r.update(16, 40, 40);
  const close = r.detailView;
  expect(close).toBe(r.targetView());
  expect(r.zooming).toBe(false);
  r.zoom(0);
  for (let i = 0; i < 60; i++) {
    r.update(16, 40, 40);
    expect([close, wide]).toContain(r.detailView);
    expect(r.viewShown).toBeLessThanOrEqual(r.detailView * 1.1);
  }
  expect(r.detailView).toBe(wide);
});

test("snap applies fractional zoom immediately and persistence coalesces a gesture", () => {
  const saved: string[] = [];
  const store = {
    getItem: () => saved.at(-1) ?? null,
    setItem: (_key: string, value: string) => saved.push(value),
  };
  const r = new CameraRig(store);
  r.frame({ view: 9, bounds: room });
  r.update(16, 12, 7);
  for (let i = 0; i < 10; i++) {
    r.zoom(0.125, true);
    r.update(16, 12, 7, true);
    expect(r.viewShown).toBe(r.targetView());
  }
  expect(saved).toEqual([]);
  r.zoom(0, true);
  r.zoom(Number.NaN, true);
  for (let i = 0; i < 60; i++) r.update(16, 12, 7, true);
  expect(saved).toEqual(["1.25"]);
  expect(new CameraRig(store).level).toBe(1.25);
  r.zoom(1);
  expect(r.level).toBe(2.25);
  r.zoom(0);
  r.flushZoom();
  r.flushZoom();
  expect(saved).toEqual(["1.25", "0"]);
});

test("the HUD's insets put the player in the middle of the free area", () => {
  const r = rig();
  r.setAspect(2);
  r.frame({ view: 9, bounds: room });
  r.update(16, 12, 7, true);
  const before = r.camera.top;
  // With nothing covered the player still stands a little below the middle: what lies ahead gets the room.
  const rest = r.camera.top + r.camera.bottom;
  expect(rest).toBeGreaterThan(0);
  // 50 px covered at the top and 100 at the bottom of 400: the free middle is above the screen's.
  r.setInsets(0, 50, 0, 100, 800, 400);
  r.update(16, 12, 7, true);
  expect(r.camera.top + r.camera.bottom).toBeLessThan(0);
  expect(r.camera.top - r.camera.bottom).toBeGreaterThan(before * 2);
  r.setInsets(0, 0, 0, 0, 800, 400);
  r.update(16, 12, 7, true);
  expect(r.camera.top + r.camera.bottom).toBeCloseTo(rest);
});
