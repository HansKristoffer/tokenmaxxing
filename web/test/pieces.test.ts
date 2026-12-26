import { expect, test } from "bun:test";
import * as THREE from "three";
import { cornersOf, type Piece, writePieces } from "../src/render3d/perf/pieces.ts";

const box = new THREE.BoxGeometry(1, 2, 3);
const flat = new THREE.PlaneGeometry(1, 1).toNonIndexed();
const place = (x: number, turn = 0, sx = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, 1, -2),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), turn),
    new THREE.Vector3(sx, 1, 1),
  );
/** The way each triangle faces, by its corners. */
function facings(g: THREE.BufferGeometry): THREE.Vector3[] {
  const p = g.getAttribute("position");
  const at = (i: number) => new THREE.Vector3().fromBufferAttribute(p, g.index ? g.index.getX(i) : i);
  return Array.from({ length: cornersOf(g) / 3 }, (_, i) => {
    const [a, b, c] = [at(i * 3), at(i * 3 + 1), at(i * 3 + 2)];
    return b.sub(a).cross(c.sub(a)).normalize();
  });
}

test("every piece lands where its matrix puts it, faces outwards, mirrored ones too, and keeps its paint", () => {
  const pieces: Piece[] = [
    { geometry: box, matrix: place(4, 0.7), color: new THREE.Color(1, 0, 0) },
    { geometry: flat, matrix: place(-3), color: new THREE.Color(0, 1, 0) },
    { geometry: box, matrix: place(9, 0, -1), color: new THREE.Color(0, 0, 1) },
  ];
  const g = writePieces(pieces);
  expect(cornersOf(g)).toBe(cornersOf(box) * 2 + cornersOf(flat));
  const [position, normal, color, middle] = ["position", "normal", "color", "seeAt"].map((k) =>
    g.getAttribute(k)!,
  );
  let at = 0;
  for (const { geometry, matrix, color: paint } of pieces) {
    const src = geometry.getAttribute("position");
    const whole = new THREE.Box3();
    for (let i = 0; i < src.count; i++) {
      const want = new THREE.Vector3().fromBufferAttribute(src, i).applyMatrix4(matrix);
      whole.expandByPoint(want);
      expect(new THREE.Vector3().fromBufferAttribute(position!, at + i).distanceTo(want)).toBeLessThan(1e-5);
      expect(color!.getX(at + i)).toBe(paint!.r);
    }
    const c = whole.getCenter(new THREE.Vector3());
    expect(new THREE.Vector3().fromBufferAttribute(middle!, at).distanceTo(c)).toBeLessThan(1e-5);
    // And its rank over the 2 (`engine/front.ts`).
    expect(middle!.getW(at)).toBeGreaterThanOrEqual(2);
    at += src.count;
  }
  // A triangle's corners go round the way its normals point.
  facings(g).forEach((f, i) => {
    const n = new THREE.Vector3().fromBufferAttribute(normal!, g.index!.getX(i * 3));
    expect(f.dot(n)).toBeGreaterThan(0.99);
  });
});

test("the pieces themselves are left as they were, and what has no pictures or paint asks for none", () => {
  const before = Array.from(box.getAttribute("position").array);
  const g = writePieces([{ geometry: box, matrix: place(1) }]);
  expect(Array.from(box.getAttribute("position").array)).toEqual(before);
  expect(g.getAttribute("color")).toBeUndefined();
  expect(g.getAttribute("surf")).toBeUndefined();
  expect(g.index!.array).toBeInstanceOf(Uint16Array);
});
