/**
 * Many small pieces written into one geometry, each where its matrix puts it. A room has thousands (a window's bars, a
 * fence's posts), so they go straight from their own buffers into the batch's: copying each first, as three's
 * `mergeGeometries` needs, was most of what batching a town cost.
 */
import * as THREE from "three";
import { type Atlas, type Rect, remapUv } from "./atlas.ts";

export interface Piece {
  geometry: THREE.BufferGeometry;
  matrix: THREE.Matrix4;
  /** Its paint, when the batch keeps that on the vertices. */
  color?: THREE.Color;
  /** What it is made of (`cladUv`). */
  surf?: Float32Array;
  /** Its picture's place in an atlas. */
  picture?: { rect: Rect; atlas: Atlas };
}

type Attribute = THREE.BufferAttribute | THREE.InterleavedBufferAttribute;

/** An attribute's numbers, packed: its own array when it is one already. */
function packed(a: Attribute): Float32Array {
  const { count, itemSize } = a;
  if (a instanceof THREE.BufferAttribute && a.array instanceof Float32Array && !a.normalized) return a.array;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++)
    for (let k = 0; k < itemSize; k++) out[i * itemSize + k] = a.getComponent(i, k);
  return out;
}

const facing = new THREE.Matrix3();

/** How many corners a piece's triangles have: what its share of the batch's index is long. */
export const cornersOf = (g: THREE.BufferGeometry): number =>
  g.index?.count ?? g.getAttribute("position").count;

/** The pieces as one geometry, in the order they come, with each one's middle on its vertices (`engine/seethrough.ts`). */
export function writePieces(pieces: readonly Piece[]): THREE.BufferGeometry {
  let count = 0;
  let corners = 0;
  let isIndexed = false;
  let isPainted = false;
  let isClad = false;
  for (const { geometry: g, matrix, color, surf } of pieces) {
    count += g.getAttribute("position").count;
    corners += cornersOf(g);
    // A mirrored piece is turned the right way out by its index.
    isIndexed ||= g.index !== null || matrix.determinant() < 0;
    isPainted ||= color !== undefined || g.getAttribute("color") !== undefined;
    isClad ||= surf !== undefined;
  }
  const position = new Float32Array(count * 3);
  const normal = new Float32Array(count * 3);
  const uv = new Float32Array(count * 2);
  const middle = new Float32Array(count * 4);
  const paint = isPainted ? new Float32Array(count * 3).fill(1) : null;
  const clad = isClad ? new Float32Array(count * 3) : null;
  const index = isIndexed ? new (count > 65_535 ? Uint32Array : Uint16Array)(corners) : null;
  const box = new THREE.Box3();
  let at = 0;
  let corner = 0;
  for (const { geometry, matrix, color, surf, picture } of pieces) {
    let g = geometry;
    if (!g.getAttribute("normal")) {
      g = geometry.clone();
      g.computeVertexNormals();
    }
    const n = g.getAttribute("position").count;
    const [from, out] = [packed(g.getAttribute("position")), packed(g.getAttribute("normal"))];
    let [x0, y0, z0, x1, y1, z1] = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
    // A matrix's numbers by name, and no pairs in the loop: this is a town's million corners.
    const [xx, xy, xz, , yx, yy, yz, , zx, zy, zz, , ox, oy, oz] = matrix.elements;
    const [axx, axy, axz, ayx, ayy, ayz, azx, azy, azz] = facing.getNormalMatrix(matrix).elements;
    for (let s = 0, d = at * 3; s < n * 3; s += 3, d += 3) {
      const x = from[s]!;
      const y = from[s + 1]!;
      const z = from[s + 2]!;
      const px = xx * x + yx * y + zx * z + ox;
      const py = xy * x + yy * y + zy * z + oy;
      const pz = xz * x + yz * y + zz * z + oz;
      position[d] = px;
      position[d + 1] = py;
      position[d + 2] = pz;
      if (px < x0) x0 = px;
      if (px > x1) x1 = px;
      if (py < y0) y0 = py;
      if (py > y1) y1 = py;
      if (pz < z0) z0 = pz;
      if (pz > z1) z1 = pz;
      const a = out[s]!;
      const b = out[s + 1]!;
      const c = out[s + 2]!;
      const nx = axx * a + ayx * b + azx * c;
      const ny = axy * a + ayy * b + azy * c;
      const nz = axz * a + ayz * b + azz * c;
      const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      normal[d] = nx / l;
      normal[d + 1] = ny / l;
      normal[d + 2] = nz / l;
    }
    const [cx, cy, cz] = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    box.min.set(Math.min(box.min.x, x0), Math.min(box.min.y, y0), Math.min(box.min.z, z0));
    box.max.set(Math.max(box.max.x, x1), Math.max(box.max.y, y1), Math.max(box.max.z, z1));
    for (let o = at * 4; o < (at + n) * 4; o += 4) {
      middle[o] = cx;
      middle[o + 1] = cy;
      middle[o + 2] = cz;
      middle[o + 3] = 2;
    }
    const pictured = g.getAttribute("uv");
    if (pictured) uv.set(packed(pictured), at * 2);
    if (picture) remapUv(uv.subarray(at * 2, (at + n) * 2), picture.rect, picture.atlas);
    if (paint && color)
      for (let o = at * 3; o < (at + n) * 3; o += 3) {
        paint[o] = color.r;
        paint[o + 1] = color.g;
        paint[o + 2] = color.b;
      }
    else if (paint && g.getAttribute("color")) {
      const own = g.getAttribute("color");
      for (let i = 0; i < n; i++)
        for (let k = 0; k < 3; k++) paint[(at + i) * 3 + k] = own.getComponent(i, k);
    }
    if (clad && surf) clad.set(surf, at * 3);
    if (index) {
      const own = g.index?.array;
      const turned = matrix.determinant() < 0;
      const long = own?.length ?? n;
      for (let i = 0; i < long; i++) {
        // Turned inside out by the mirroring: its last two corners change places.
        const j = turned && i % 3 ? i + (i % 3 === 1 ? 1 : -1) : i;
        index[corner + i] = at + (own ? own[j]! : j);
      }
      corner += long;
    }
    at += n;
    if (g !== geometry) g.dispose();
  }
  const merged = new THREE.BufferGeometry();
  if (index) merged.setIndex(new THREE.BufferAttribute(index, 1));
  merged.setAttribute("position", new THREE.BufferAttribute(position, 3));
  merged.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  merged.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  if (paint) merged.setAttribute("color", new THREE.BufferAttribute(paint, 3));
  if (clad) merged.setAttribute("surf", new THREE.BufferAttribute(clad, 3));
  merged.setAttribute("seeAt", new THREE.BufferAttribute(middle, 4));
  // Known already. The ball round the box is a little wide, which only ever keeps a batch in the picture.
  merged.boundingBox = box;
  merged.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  return merged;
}
