import { expect, test } from "bun:test";
import * as THREE from "three";
import { DustSheet, heights } from "../src/render3d/drive/dustsheet.ts";

/** Something like a car: a body and a cabin on it, standing on the ground. */
function block(): THREE.Group {
  const g = new THREE.Group();
  for (const [w, h, y] of [
    [2, 0.5, 0.25],
    [1, 0.4, 0.7],
  ] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.9));
    m.position.y = y;
    g.add(m);
  }
  return g;
}

test("the height of a model is read off its triangles, wherever it stands and whichever way", () => {
  const car = block();
  const read = () => heights(car, 3, 1.8, 30, 18);
  const at = (h: Float32Array, i: number, j: number) => h[j * 31 + i]!;
  const h = read();
  expect(at(h, 15, 9)).toBeCloseTo(0.9);
  // On the bonnet, and beside the car.
  expect(at(h, 23, 9)).toBeCloseTo(0.5);
  expect(at(h, 1, 9)).toBe(0);
  expect(at(h, 15, 0)).toBe(0);
  // In its own measure: turned on the table it is the same car.
  car.rotation.y = 1.1;
  car.position.x = 4;
  const turned = read();
  for (const [i, v] of h.entries()) expect(turned[i]!).toBeCloseTo(v, 4);
});

test("the sheet lies over all of the car, and comes off all of it over the tail", () => {
  const sheet = new DustSheet(block(), { length: 2, width: 0.9 });
  const pos = sheet.mesh.geometry.getAttribute("position");
  const corners = () =>
    Array.from({ length: pos.count }, (_, k) => [pos.getX(k), pos.getY(k), pos.getZ(k)] as const);
  const overRoof = corners().filter(([x, , z]) => Math.abs(x) < 0.4 && Math.abs(z) < 0.35);
  expect(overRoof.length).toBeGreaterThan(50);
  for (const [, y] of overRoof) expect(y).toBeGreaterThan(0.9);
  // It reaches the floor all round, and goes nowhere under it.
  expect(Math.min(...corners().map(([, y]) => y))).toBeCloseTo(0.015, 2);

  sheet.pull(0.5);
  // The bonnet is bare, the tail is not.
  expect(corners().some(([x]) => x > 0.35)).toBe(false);
  expect(corners().some(([x]) => x < -0.9)).toBe(true);
  sheet.pull(1);
  for (const [x] of corners()) expect(x).toBeLessThan(-0.9);
  sheet.dispose();
});
