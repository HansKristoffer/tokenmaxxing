import { expect, test } from "bun:test";
import * as THREE from "three";
import { C } from "../src/art/palette.ts";
import { LAYER } from "../src/render3d/engine/surfaces.ts";
import { installHeadlessGlobals } from "../src/render3d/perf/stubs.ts";

installHeadlessGlobals();

const { clad, cladUv, claddingOf } = await import("../src/render3d/kit/cladding.ts");
const { toon } = await import("../src/render3d/kit/kit.ts");

const meshOf = (m: THREE.Material) => new THREE.Mesh(new THREE.BoxGeometry(2, 1, 0.2), m);
const guess = (color: string) => {
  const m = toon(color);
  return claddingOf(meshOf(m), m);
};

test("the kit's browns are wood and its warm greys stone; cloth, leaves and signs stay plain paint", () => {
  for (const wood of [C.wood, C.woodDark, C.woodLight, "#8a5f38"]) expect(guess(wood)).toBe("grain");
  for (const stone of [C.stone, "#e9e0cd", "#e8e0cc"]) expect(guess(stone)).toBe("stone");
  for (const plain of ["#e2443a", "#4f8fe0", "#5fb84f", "#2b2433", "#9b7fe0", "#ffffff"])
    expect(guess(plain)).toBeNull();
});

test("a builder's own word goes over the guess, and a mesh can opt out", () => {
  const brick = clad(C.wood, "brick");
  expect(claddingOf(meshOf(brick), brick)).toBe("brick");
  const wood = toon(C.wood);
  const mesh = meshOf(wood);
  mesh.userData.plain = true;
  expect(claddingOf(mesh, wood)).toBeNull();
});

test("wood's grain runs along a board's longest side", () => {
  const long = new THREE.BoxGeometry(3, 0.1, 0.2);
  const at = cladUv(long, new THREE.Matrix4(), "grain");
  const [u, v] = [new Set<number>(), new Set<number>()];
  const n = long.getAttribute("normal");
  for (let i = 0; i < n.count; i++) {
    if (n.getY(i) < 0.9) continue;
    u.add(Math.round(at[i * 3]! * 100) / 100);
    v.add(Math.round(at[i * 3 + 1]! * 100) / 100);
    expect(at[i * 3 + 2]).toBe(LAYER.grain + 1);
  }
  const span = (s: Set<number>) => Math.max(...s) - Math.min(...s);
  expect(span(u)).toBeCloseTo(3, 1);
  expect(span(v)).toBeCloseTo(0.2, 1);
});

test("what is laid across a room runs on from one piece to the next", () => {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const a = cladUv(box, new THREE.Matrix4().makeTranslation(0, 0, 0), "boards");
  const b = cladUv(box, new THREE.Matrix4().makeTranslation(1, 0, 0), "boards");
  const n = box.getAttribute("normal");
  for (let i = 0; i < n.count; i++) if (n.getY(i) > 0.9) expect(b[i * 3]! - a[i * 3]!).toBeCloseTo(1, 5);
});
