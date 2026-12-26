/** The labels over the 3D world (`engine/overlay.ts`), on a page made of nothing: which show, and what they keep clear of. */
import { afterAll, expect, test } from "bun:test";
import * as THREE from "three";
import { LABEL_FAR, LABEL_NEAR } from "../src/game/near.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();
const real = document.createElement;
afterAll(() => {
  document.createElement = real;
});
/** An element as far as a label needs one: a hundred by eighteen, whatever it says. */
const made = () => ({
  style: {} as Record<string, string>,
  textContent: "",
  offsetWidth: 100,
  offsetHeight: 18,
  append() {},
});
Object.assign(document, { createElement: made, getElementById: () => ({}) });

const { Overlay } = await import("../src/render3d/engine/overlay.ts");

const camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 100);
camera.position.set(0, 50, 0);
camera.lookAt(0, 0, 0);
camera.updateMatrixWorld();
function layer() {
  const o = new Overlay();
  o.resize(1000, 1000);
  o.focusAt([0, 0], null, 0);
  return o;
}
const label = () => made() as unknown as HTMLElement;
const at = (x: number, z = 0) => new THREE.Vector3(x, 0, z);
/** How far up from its place a label ends once it has settled there. */
function settled(o: InstanceType<typeof Overlay>, el: HTMLElement, x: number, before: () => void): number {
  for (let i = 0; i < 60; i++) {
    o.focusAt([0, 0], null, 0);
    before();
    o.place(el, at(x), camera, 0, 0, true);
  }
  return o.py - Number(/, ([\d.-]+)px\)/.exec(el.style.transform!)![1]);
}

test("a thing's label shows once one is near it, and not before", () => {
  const o = layer();
  const [here, there, between] = [label(), label(), label()];
  expect(o.place(here, at(LABEL_NEAR - 1), camera, 0, 0, true)).toBe(true);
  expect(o.place(there, at(-LABEL_FAR - 1), camera, 0, 0, true)).toBe(false);
  o.place(between, at(0, (LABEL_NEAR + LABEL_FAR) / 2), camera, 0, 0, true);
  expect(Number(between.style.opacity)).toBeCloseTo(0.5);
});

test("a label that would lie over somebody's name stands clear above it, and alone it stays in its place", () => {
  const o = layer();
  const name = label();
  const claimed = () => {
    o.place(name, at(1), camera);
    o.claim(name);
  };
  expect(settled(o, label(), 1, () => {})).toBeCloseTo(0, 0);
  expect(settled(o, label(), 1, claimed)).toBeGreaterThanOrEqual(18);
});

test("where there is no room at all it waits, out of sight and out of the pointer's way", () => {
  const o = layer();
  const pile = [0, 20, 40, 60, 80].map((dy) => ({ el: label(), dy }));
  const sign = label();
  for (let i = 0; i < 3; i++) {
    o.focusAt([0, 0], null, 0);
    for (const { el, dy } of pile) {
      o.place(el, at(1), camera, 0, -dy);
      o.claim(el);
    }
    o.place(sign, at(1), camera, 0, 0, true);
  }
  expect(sign.style.opacity).toBe("0");
  expect(sign.style.pointerEvents).toBe("none");
});
