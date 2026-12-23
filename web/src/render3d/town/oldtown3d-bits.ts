/** Small things that turn up all over the old town and the harbour: flowers, casks and crates, ropes, cats, a flag. */

import { bakedLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { seasonLookNow } from "../../game/seasons.ts";
import { clad } from "../kit/cladding.ts";
import { Model, seeded, tint, type V3 } from "../kit/kit.ts";
import { plant } from "./foliage3d.ts";
import { addMesh, bead, block, bulb, full, IRON, type Paint, picture, spike } from "./oldtown3d-kit.ts";

export const BLOOMS = ["#e0466a", "#f28bb2", "#f6f0ea", "#a8306a", "#f0a63c"] as const;

/** Whether what flowers has died back, as the town is built for the season. */
export const isWinter = (): boolean => bakedLook(seasonLookNow().look).dormant > 0.5;

/** A hollyhock against a wall: a tall stalk, leaves at its foot, blossoms getting smaller to the tip. */
export function hollyhock(m: Model, x: number, z: number, seed: number): void {
  const rnd = seeded(seed * 31 + 5);
  const colour = BLOOMS[Math.floor(rnd() * BLOOMS.length)]!;
  if (isWinter()) {
    // Last year's stalk, which nobody has cut.
    const dry = m.box([0.028, 0.62, 0.028], "#8f7c58", [x, 0, z], 0);
    dry.rotation.z = (rnd() - 0.5) * 0.2;
    return;
  }
  if (!full()) {
    block(m, 0.05, 0.9, 0.05, "#55813f", x, 0, z);
    block(m, 0.13, 0.6, 0.08, colour, x, 0.32, z + 0.02);
    return;
  }
  // A few heights, so that stalks are the same stalks.
  const tall = 0.74 + Math.floor(rnd() * 4) * 0.08;
  const p = m.part([x, 0, z]);
  p.rotation.z = (rnd() - 0.5) * 0.12;
  block(p, 0.028, tall, 0.028, "#55813f");
  for (const [a, y, r] of [
    [-0.06, 0.07, 0.09],
    [0.06, 0.13, 0.08],
    [-0.04, 0.24, 0.06],
  ] as const)
    bead(p, r, "#5f8f45", a, y, 0.02).scale.y = 0.4;
  for (let i = 0; i < 7; i++) {
    const f = i / 7;
    const paint = i % 4 === 3 ? tint(colour, 0.25) : colour;
    bead(p, 0.085 - f * 0.045, paint, (i % 2 ? 1 : -1) * 0.045, 0.34 + f * (tall - 0.3), 0.035).scale.z = 0.5;
  }
  bead(p, 0.028, "#8fb653", 0, tall + 0.02, 0);
}

/** A rose up a wall from (x, 0), as high as `h`. */
export function rose(
  m: Model,
  x: number,
  z: number,
  h: number,
  seed: number,
  bloom: string = BLOOMS[0],
): void {
  if (!full()) {
    m.plane(0.36, h, "#4f7f3f", [x, h / 2, z + 0.04]);
    return;
  }
  const n = Math.round(h / 0.26);
  for (let i = 0; i < n; i++) {
    const y = 0.12 + (i / n) * h;
    const sway = Math.sin(i * 1.9 + seed) * (0.12 + i * 0.03);
    const leaf = plant("sill", ((seed * 7 + i * 13) % 40) * 10 + 5, 0.85);
    leaf.position.set(x + sway, y, z + 0.06);
    m.add(leaf);
    for (let k = 0; k < 3 && !isWinter(); k++)
      bead(
        m,
        0.05,
        k === 1 ? tint(bloom, 0.3) : bloom,
        x + sway + Math.sin(i * 5 + k * 2.1) * 0.17,
        y + 0.06 + ((i * 3 + k * 5) % 7) * 0.025,
        z + 0.13,
      );
  }
  block(m, 0.05, h * 0.8, 0.04, "#6b5238", x, 0, z + 0.02);
}

/** Ivy hanging down a wall from `y`: leaves in clumps, fewer to the edges. */
export function ivy(m: Model, x: number, y: number, z: number, w: number, h: number, seed: number): void {
  if (!full()) {
    m.plane(w * 0.8, h * 0.8, "#4c7d3c", [x, y - h * 0.4, z + 0.02]);
    return;
  }
  const rnd = seeded(seed);
  for (let i = 0; i < Math.round(w * h * 5); i++) {
    const [u, v] = [rnd() - 0.5, rnd()];
    if (Math.abs(u) > 0.5 - v * 0.32 * rnd()) continue;
    const s = 0.7 + rnd() * 0.6;
    const leaf = plant("sill", Math.floor(rnd() * 40) * 10 + 5);
    leaf.position.set(x + u * w, y - v * h, z + 0.03);
    leaf.scale.set(s, s, s * 0.6);
    m.add(leaf);
  }
}

/** Something round lying about: a barrel stood up (`lie` lays it on its side, turned so), its middle on (x, z). */
export function barrel(
  m: Model,
  x: number,
  y: number,
  z: number,
  o: { r?: number; h?: number; lie?: number; color?: string } = {},
): Model {
  const { r = 0.2, h = 0.46, color = "#a06d3e" } = o;
  const b = m.part([x, y, z]);
  if (o.lie !== undefined) {
    b.position.y = y + r;
    b.rotation.set(0, o.lie, Math.PI / 2);
  }
  const y0 = o.lie === undefined ? 0 : -h / 2;
  if (!full()) {
    b.cyl(r, h, color, [0, y0, 0], r * 0.9, 7);
    return b;
  }
  b.cyl(r * 0.84, h / 2, color, [0, y0, 0], r, 10);
  b.cyl(r, h / 2, color, [0, y0 + h / 2, 0], r * 0.84, 10);
  for (const f of [0.16, 0.8]) b.cyl(r * 0.945, 0.035, IRON, [0, y0 + h * f, 0], r * 0.945, 10);
  return b;
}

/** A crate with its lid nailed on. */
export function crate(m: Model, x: number, y: number, z: number, s = 0.4, turn = 0, color = "#b98a56"): void {
  const p = m.part([x, y, z], turn);
  p.box([s, s * 0.82, s], clad(color, "boards"), [0, 0, 0], 0);
  if (full())
    for (const v of [0, 0.7]) block(p, s + 0.03, s * 0.13, s + 0.03, tint(color, -0.2), 0, s * v, 0);
}

/** A sack with its neck rolled down and something bright in it. */
export function sack(m: Model, x: number, z: number, heap: string, r = 0.17): void {
  m.cyl(r * 0.86, 0.24, "#cdb68a", [x, 0, z], r, 8);
  if (full()) m.cyl(r * 1.08, 0.05, "#ddc99f", [x, 0.21, z], r * 1.05, 8);
  m.cyl(r * 0.92, 0.13, heap, [x, 0.24, z], 0.02, 8);
}

/** The points of a rope from `a` to `b` that hangs `sag` low in the middle. */
export function hang(a: V3, b: V3, sag: number, n: number): V3[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const f = i / n;
    return [
      a[0] + (b[0] - a[0]) * f,
      a[1] + (b[1] - a[1]) * f - 4 * sag * f * (1 - f),
      a[2] + (b[2] - a[2]) * f,
    ];
  });
}
const AHEAD = new THREE.Vector3(0, 0, 1);
/** A rope along these points: Medium's goes by every other one. */
export function rope(m: Model, pts: readonly V3[], p: Paint = IRON, thick = 0.018): void {
  const on = full() ? pts : pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);
  for (let i = 0; i + 1 < on.length; i++) {
    const [a, b] = [new THREE.Vector3(...on[i]!), new THREE.Vector3(...on[i + 1]!)];
    const s = m.box([thick, thick, 1], p, [0, 0, 0], 0);
    s.scale.z = a.distanceTo(b);
    s.position.copy(a).add(b).multiplyScalar(0.5);
    s.quaternion.setFromUnitVectors(AHEAD, b.sub(a).normalize());
    s.castShadow = false;
  }
}
/** Bulbs on a wire across a street; the one in the middle shines for all of them. */
export function lightString(m: Model, a: V3, b: V3, sag = 0.35, every = 0.42): void {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const pts = hang(a, b, sag, Math.max(3, Math.round(long / every)));
  // On Medium a dark wire is a row of specks on the pale paving by day.
  rope(m, pts, full() ? "#3a3436" : "#d9cdb4", full() ? 0.01 : 0.016);
  const bulbs = pts.slice(1, -1);
  for (const [i, [x, y, z]] of bulbs.entries())
    bulb(m, x, y - 0.035, z, 0.036, i === bulbs.length >> 1 ? 2.6 : 0);
}
const COATS = { ginger: ["#d98a3d", "#f3dcb8"], grey: ["#8d8f98", "#e6e4df"] } as const;
/** A cat sitting with its tail round its feet, looking along +z. */
export function cat(coat: keyof typeof COATS): Model {
  const [fur, pale] = COATS[coat];
  const c = new Model();
  c.box([0.15, 0.17, 0.17], fur, [0, 0, -0.02], 0.05);
  c.box([0.14, 0.12, 0.12], fur, [0, 0.16, 0.03], 0.035);
  c.box([0.2, 0.045, 0.05], fur, [0.06, 0, 0.09], 0.02);
  for (const s of [-1, 1]) spike(c, 0.045, 0.055, fur, s * 0.045, 0.27, 0.03);
  if (!full()) return c;
  c.box([0.08, 0.1, 0.03], pale, [0, 0.03, 0.065], 0.01);
  c.box([0.06, 0.035, 0.03], pale, [0, 0.175, 0.085], 0.008);
  for (const s of [-1, 1]) block(c, 0.02, 0.024, 0.01, "#2b2433", s * 0.034, 0.215, 0.09);
  return c;
}

/** The flag, `w` wide, flying from its left edge at (x, y, z). It is taken in at sunset (`oldtown3d-uses.ts`). */
export function dannebrog(m: Model, w: number, x: number, y: number, z: number, turn = 0): Model {
  const paint = picture("dannebrog", 148, 112, (g) => {
    g.fillStyle = "#c8232c";
    g.fillRect(0, 0, 148, 112);
    g.fillStyle = "#fbf7f0";
    g.fillRect(48, 0, 16, 112);
    g.fillRect(0, 48, 148, 16);
  });
  const p = m.part([x, y, z], turn);
  p.name = "flag";
  p.userData.rigid = true;
  // It hangs in waves; the back is the same cloth seen from behind.
  const folds = full() ? 5 : 2;
  const g = new THREE.PlaneGeometry(w, w * 0.757, folds, 1);
  const at = g.getAttribute("position");
  for (let i = 0; i < at.count; i++) at.setZ(i, Math.sin(at.getX(i) * (7 / w)) * w * 0.05);
  g.translate(w / 2, 0, 0);
  g.computeVertexNormals();
  addMesh(p, g, paint);
  addMesh(p, g.clone().rotateY(Math.PI), paint, [w, 0, -0.012]);
  return p;
}

/** A yellow duck, looking along +z. It has heard every bug explained to it. */
export function duck(): Model {
  const d = new Model();
  d.box([0.24, 0.17, 0.32], "#f5c531", [0, 0, -0.02], 0.07);
  d.box([0.16, 0.1, 0.12], "#f5c531", [0, 0.11, -0.17], 0.03).rotation.x = -0.4;
  d.box([0.18, 0.17, 0.18], "#f8d24a", [0, 0.16, 0.08], 0.06);
  d.box([0.09, 0.035, 0.09], "#e8752c", [0, 0.21, 0.19], 0.012);
  for (const k of [-1, 1]) block(d, 0.02, 0.035, 0.03, "#2b2433", k * 0.09, 0.26, 0.13);
  return d;
}

/** A bronze bell hanging from the origin, `s` across its lip. */
export function bell(s: number, color = "#c9963e"): Model {
  const m = new Model();
  const sides = full() ? 12 : 7;
  m.cyl(s * 0.5, s * 0.16, color, [0, -s * 0.95, 0], s * 0.42, sides);
  m.cyl(s * 0.42, s * 0.66, color, [0, -s * 0.79, 0], s * 0.16, sides);
  bead(m, s * 0.1, IRON, 0, -s * 0.98, 0);
  return m;
}

/** A gull, standing about as if it owned the place. */
export function gull(): Model {
  const p = new Model();
  if (full()) for (const s of [-1, 1]) block(p, 0.015, 0.1, 0.015, "#e8953a", s * 0.03, 0, 0);
  p.box([0.12, 0.11, 0.24], "#fbfaf6", [0, 0.09, 0], 0.045);
  p.box([0.13, 0.05, 0.2], "#a9b4bf", [0, 0.15, -0.04], 0.02);
  p.box([0.09, 0.11, 0.09], "#fbfaf6", [0, 0.17, 0.1], 0.035);
  p.box([0.03, 0.025, 0.08], "#f0b03a", [0, 0.215, 0.17], 0);
  return p;
}

/** A pigeon; some of them are always pecking. */
export function pigeon(pecks: boolean): Model {
  const p = new Model();
  p.box([0.1, 0.09, 0.17], "#8d95a3", [0, 0.04, 0], 0.035);
  const h = p.part([0, 0.1, 0.07]);
  h.rotation.x = pecks ? 1.3 : 0;
  h.box([0.06, 0.1, 0.06], "#5f7d86", [0, 0, 0], 0.02);
  block(h, 0.02, 0.02, 0.04, "#e0a24a", 0, 0.06, 0.045);
  p.box([0.07, 0.03, 0.09], "#6f7786", [0, 0.06, -0.12], 0);
  return p;
}
