import { expect, test } from "bun:test";
import * as THREE from "three";
import { Steady } from "../src/render3d/engine/steady.ts";

const [W, H] = [960, 600];
/** The game's camera: `view` world units tall, looking down at (x, z) from the corner. */
function camera(x: number, z: number, view = 12): THREE.OrthographicCamera {
  const half = view / 2;
  const c = new THREE.OrthographicCamera((-half * W) / H, (half * W) / H, half, -half, 0.1, 200);
  c.position.set(x + 38, 27, z + 38);
  c.lookAt(x, 0.5, z);
  c.updateMatrixWorld();
  return c;
}
/** Where a point of the world is in the picture, in pixels. */
const pixel = (c: THREE.OrthographicCamera, x: number, y: number, z: number): [number, number] => {
  const v = new THREE.Vector3(x, y, z).project(c);
  return [((v.x + 1) / 2) * W, ((v.y + 1) / 2) * H];
};
const fraction = (v: number) => v - Math.floor(v);

test("what stands still is drawn at the same place within its pixel however far the camera has glided", () => {
  const s = new Steady();
  s.hold(camera(0, 0), W, H, 0);
  const seen: [number, number][] = [];
  for (let i = 1; i <= 40; i++) {
    const c = camera(i * 0.0431, i * -0.0177);
    s.hold(c, W, H, i * 16);
    seen.push(pixel(c, 7.3, 1.1, 4.9));
    // Never by more than half a pixel: nobody sees where it went.
    expect(Math.max(Math.abs(s.slid.x), Math.abs(s.slid.y))).toBeLessThanOrEqual(0.5);
    s.release(c);
  }
  for (const [x, y] of seen) {
    expect(fraction(x)).toBeCloseTo(fraction(seen[0]![0]), 3);
    expect(fraction(y)).toBeCloseTo(fraction(seen[0]![1]), 3);
  }
});

test("putting it back shows whoever the camera follows where they were all along", () => {
  const s = new Steady();
  s.hold(camera(0, 0), W, H, 0);
  for (let i = 1; i <= 30; i++) {
    const c = camera(i * 0.05, 0);
    const [x, y] = pixel(c, i * 0.05, 0, 0);
    s.hold(c, W, H, i * 16);
    const [heldX, heldY] = pixel(c, i * 0.05, 0, 0);
    // Shown `slid` further back, they are where the camera had them.
    expect(heldX - s.slid.x).toBeCloseTo(x, 3);
    expect(heldY - s.slid.y).toBeCloseTo(y, 3);
    s.release(c);
  }
});

test("the camera is given back as it was", () => {
  const s = new Steady();
  s.hold(camera(0, 0), W, H, 0);
  const c = camera(1.234, 5.678);
  const before = c.projectionMatrix.clone();
  s.hold(c, W, H, 16);
  expect(c.projectionMatrix.equals(before)).toBe(false);
  s.release(c);
  for (const [i, v] of c.projectionMatrix.elements.entries()) expect(v).toBeCloseTo(before.elements[i]!, 10);
});

test("at rest the picture is shown untouched, and a zoom is left alone", () => {
  const s = new Steady();
  let now = 0;
  const show = (c: THREE.OrthographicCamera) => {
    now += 16;
    s.hold(c, W, H, now);
    s.release(c);
  };
  for (let i = 0; i < 20; i++) show(camera(i * 0.05, 0));
  expect(s.back.equals(s.slid)).toBe(true);
  for (let i = 0; i < 20; i++) show(camera(1, 0));
  expect(s.back.length()).toBe(0);
  for (let i = 0; i < 5; i++) {
    show(camera(1, 0, 12 - i));
    if (i) expect(s.slid.length()).toBe(0);
  }
});
