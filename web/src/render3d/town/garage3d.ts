/**
 * The garage on the coast road, seven tiles by four: a white filling station of the 1930s with a red stripe and a tall
 * sign, two roller doors with a lit office between them, and the pumps under their mushroom, after Arne Jacobsen's at
 * Skovshoved. Its origin is on the ground at the middle of its front, looking along +z.
 */
import type * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { Model } from "../kit/kit.ts";
import { barrel } from "./oldtown3d-bits.ts";
import {
  block,
  full,
  GOLD,
  hoop,
  IRON,
  lettering,
  lit,
  STONE_LIGHT,
  shine,
  slab,
  trim,
  WHITE,
} from "./oldtown3d-kit.ts";

const TILE = "#f1ece0";
const RED = "#c8352c";
const RUBBER = "#26262c";
/** How wide it is, how deep and how high to its parapet; its front stands this far in. */
const [W, D, H, IN] = [6.8, 3.7, 2.26, 0.15] as const;

/** A lightning bolt, `s` high. */
const bolt = (s: number): [number, number][] =>
  (
    [
      [0.17, 1],
      [-0.28, 0.39],
      [-0.03, 0.39],
      [-0.14, 0],
      [0.31, 0.58],
      [0.06, 0.58],
      [0.17, 1],
    ] as const
  ).map(([x, y]) => [x * s, y * s]);

/** A roller door at `x`, rolled up to `up`; a workshop's light behind it when it is. */
function roller(m: Model, x: number, up: number): void {
  block(m, 2.36, 1.74, 0.08, "#4a4f5a", x, 0.04, -0.16);
  if (up) lit(m.plane(2.16, 1.62, "#5a4f47", [x, 0.86, -0.11]), "#e9b36a", 1.4, 3.4);
  const slats = full() ? 9 : 5;
  const high = 1.62 / slats;
  for (let i = 0; i < slats; i++) {
    const y = 0.06 + i * high;
    if (y >= up) trim(m, 2.18, high - 0.02, 0.06, i % 2 ? "#9fb0b6" : "#aebdc2", x, y, -0.09);
  }
  block(m, 2.2, 0.06, 0.1, GOLD, x, Math.max(0.05, up - 0.05), -0.08);
}

/** The nose of a car being seen to, under the half open door. */
function patient(m: Model, x: number): void {
  const p = m.part([x, 0, 0.12]);
  const paint = "#e0a63a";
  p.box([1.12, 0.3, 0.8], paint, [0, 0.2, -0.28], full() ? 0.08 : 0);
  p.box([1, 0.16, 0.3], paint, [0, 0.46, -0.5], full() ? 0.05 : 0);
  block(p, 1.14, 0.07, 0.06, "#dfebea", 0, 0.2, 0.12);
  for (const s of [-1, 1]) {
    p.cyl(0.1, 0.05, "#fff6d8", [s * 0.4, 0.4, 0.1], 0.1, 10).rotation.x = Math.PI / 2;
    p.cyl(0.19, 0.16, RUBBER, [s * 0.56 - 0.08, 0.19, -0.2], 0.19, 10).rotation.z = -Math.PI / 2;
  }
  block(p, 0.5, 0.12, 0.03, IRON, 0, 0.27, 0.13);
}

export function garage(): Model {
  const m = new Model();
  m.name = "building:garage";
  const white = clad(TILE, "plaster");
  const mid = -D / 2 - IN;
  block(m, W, H, D, white, 0, 0, mid);
  block(m, W + 0.1, 0.16, D + 0.1, clad("#8f9096", "stone"), 0, 0, mid);
  // A parapet, a stripe right round, and a canopy over the front.
  block(m, W + 0.12, 0.34, D + 0.12, white, 0, H, mid);
  block(m, W + 0.16, 0.12, D + 0.16, RED, 0, H + 0.02, mid);
  m.plane(W - 0.2, D - 0.2, "#6d727b", [0, H + 0.345, mid]).rotation.x = -Math.PI / 2;
  m.box([W + 0.3, 0.13, 0.86], WHITE, [0, H - 0.24, 0.12], full() ? 0.06 : 0);
  roller(m, -2.2, 0);
  roller(m, 2.2, 1);
  patient(m, 2.2);

  // The office between them.
  const o = m.part([0, 0, -0.1]);
  block(o, 1.5, 1.72, 0.06, RED, 0, 0.05, 0);
  for (const [x, w, y, h] of [
    [-0.44, 0.44, 0.62, 1.02],
    [0.44, 0.44, 0.62, 1.02],
    [0, 0.42, 0.16, 1.48],
  ] as const)
    lit(o.plane(w, h, "#ffe2a6", [x, y + h / 2, 0.035]), "#ffd48a");
  block(o, 0.03, 0.4, 0.04, GOLD, 0.15, 0.72, 0.05);
  lettering(o, "ÅBENT", 0.4, 0.13, [-0.44, 1.5, 0.045], RED, WHITE, false);
  block(o, 1, 0.07, 0.4, clad(STONE_LIGHT, "stone"), 0, 0, 0.2);

  // The name along the parapet, and a fin with a bolt for whoever comes along the coast.
  block(m, 3.7, 0.78, 0.1, RED, -0.5, H + 0.34, -0.02);
  const face = "900 {} system-ui, sans-serif";
  const name = lettering(m, "GARAGE", 3.56, 0.7, [-0.5, H + 0.73, 0.04], RED, WHITE, false, face);
  lit(name, shine(name.material as THREE.MeshToonMaterial));
  const fin = m.part([W / 2 - 0.35, 0, -0.55]);
  block(fin, 0.22, 4, 0.7, white);
  for (const z of [-0.36, 0.36]) block(fin, 0.26, 4.06, 0.05, RED, 0, 0, z);
  const sign = slab(fin, bolt(0.72), 0.06, GOLD, [0.11, 3, 0]);
  sign.rotation.y = Math.PI / 2;
  lit(sign, "#ffcb41");

  // Up top: skylights and a vent.
  for (const x of [-1.9, -0.6]) lit(block(m, 0.9, 0.14, 0.9, "#cfe3ea", x, H + 0.34, -2.3), "#ffd48a");
  m.cyl(0.16, 0.36, "#9aa0a8", [1.5, H + 0.34, -2.9], 0.16, 8);
  m.cyl(0.24, 0.06, "#7d838c", [1.5, H + 0.72, -2.9], 0.1, 8);
  // Tyres, and a drum of oil by either door.
  for (const [x, z, n] of [
    [-3.1, 0.24, 4],
    [-2.62, 0.3, 2],
  ] as const)
    for (let i = 0; i < n; i++)
      hoop(m, 0.17, 0.085, RUBBER, [x + (i % 2) * 0.02, 0.08 + i * 0.155, z]).rotation.x = Math.PI / 2;
  for (const [x, c] of [
    [-1, "#3f6f8c"],
    [1, RED],
  ] as const)
    barrel(m, x, 0, 0.26, { r: 0.17, h: 0.5, color: c });
  return m;
}

/** The mushroom: one column, one round roof high enough to drive a van under, and two pumps. */
export function pumps(): Model {
  const m = new Model();
  const sides = full() ? 26 : 12;
  m.box([1.9, 0.1, 0.9], clad(STONE_LIGHT, "stone"), [0, 0, 0], 0);
  m.cyl(0.16, 2, TILE, [0, 0.08, 0], 0.15, 12);
  m.cyl(0.18, 0.3, TILE, [0, 1.86, 0], 0.72, sides);
  m.cyl(1.52, 0.13, WHITE, [0, 2.14, 0], 1.56, sides);
  m.cyl(1.57, 0.05, RED, [0, 2.18, 0], 1.57, sides);
  m.cyl(1.4, 0.1, TILE, [0, 2.26, 0], 1, sides);
  lit(m.cyl(0.95, 0.02, "#f7ecd0", [0, 2.12, 0], 0.95, sides), "#ffe9b8", 1.4, 4.5);
  for (const s of [-1, 1]) {
    const p = m.part([s * 0.56, 0.1, 0.1]);
    p.box([0.32, 0.86, 0.26], RED, [0, 0, 0], full() ? 0.05 : 0);
    block(p, 0.34, 0.12, 0.28, WHITE, 0, 0.42, 0);
    lit(p.plane(0.2, 0.14, "#fff3cf", [0, 0.68, 0.135]), "#fff0c0");
    const globe = p.cyl(0.16, 0.07, WHITE, [0, 1.02, -0.035], 0.16, 14);
    globe.rotation.x = Math.PI / 2;
    lit(globe, "#fff0c8");
    block(p, 0.05, 0.12, 0.05, IRON, 0, 0.8, 0);
    slab(p, bolt(0.18), 0.02, RED, [0, 0.93, 0.03]);
    block(p, 0.05, 0.22, 0.05, IRON, s * 0.19, 0.4, 0);
    hoop(p, 0.14, 0.02, IRON, [s * 0.19, 0.32, 0.02], Math.PI).rotation.set(0, Math.PI / 2, Math.PI);
  }
  return m;
}
