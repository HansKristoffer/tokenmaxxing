/**
 * Lille By's farmyard and its allotments (`lilleby3d.ts`): the hen house, the dung heap and the tractor; the rose arch,
 * the radio, the gnome, the trampoline and the kitchen garden. Feet at y = 0, fronts towards +z. What moves when it is
 * used comes in a piece of its own, for `lilleby3d-uses.ts` to move.
 */
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { Model, seeded, tint, toon, type V3 } from "../kit/kit.ts";
import { type PlantKind, plant } from "./foliage3d.ts";
import {
  board,
  dannebrog,
  fill,
  flowerHead,
  isFull,
  letter,
  P,
  Pile,
  put,
  stone,
  vimpel,
} from "./lilleby3d-shapes.ts";

const boards = (color: string = P.plank) => clad(color, "boards");

/** A hen, a brown one like all the others, looking +z. */
export function hen(color: string): Model {
  const m = new Model();
  m.box([0.15, 0.15, 0.24], color, [0, 0.1, -0.01], 0.02);
  m.box([0.1, 0.13, 0.08], tint(color, -0.18), [0, 0.2, -0.13], 0).rotation.x = -0.5;
  m.box([0.09, 0.14, 0.09], color, [0, 0.2, 0.1], 0);
  m.box([0.03, 0.05, 0.08], "#d8232f", [0, 0.33, 0.1], 0);
  m.box([0.03, 0.03, 0.05], "#e6b34a", [0, 0.26, 0.165], 0);
  for (const x of isFull() ? [-0.04, 0.04] : [0]) m.box([0.02, 0.1, 0.02], "#e0a83c", [x, 0, 0.01], 0);
  return m;
}

/** The hen house's hatch when it is shut, and how far it slides up; the foot of its ramp; a gnome's place on its roof. */
export const HATCH_AT: V3 = [-0.18, 0.26, 0.375];
export const HATCH_UP = 0.27;
export const RAMP_FOOT: V3 = [-0.18, 0, 0.9];
export const COOP_ROOF: V3 = [-0.55, 0.8, 0];
/** The hen house, two tiles by one: tarred boards on legs, a ramp, and a nest box with two eggs in it. */
export function henHouse(): Model {
  const m = new Model();
  const house = m.part([-0.38, 0, 0]);
  for (const x of [-0.4, 0.4])
    if (isFull()) for (const z of [-0.26, 0.26]) house.box([0.07, 0.24, 0.07], P.oak, [x, 0, z], 0);
    else house.box([0.07, 0.24, 0.6], P.oak, [x, 0, 0], 0);
  house.box([1, 0.52, 0.7], boards("#3a3436"), [0, 0.22, 0], 0);
  house.box([1.2, 0.06, 0.92], clad("#8f4634", "tile"), [0, 0.76, 0.02], 0).rotation.x = 0.2;
  if (isFull()) for (const x of [-0.5, 0.5]) house.box([0.05, 0.52, 0.05], P.white, [x, 0.22, 0.35], 0);
  house.box([0.34, 0.4, 0.03], P.white, [0.2, 0.24, 0.35], 0);
  house.box([0.26, 0.34, 0.04], "#1f191b", [0.2, 0.25, 0.352], 0);
  house.box([0.24, 0.2, 0.03], P.pane, [-0.24, 0.42, 0.355], 0);
  const ramp = house.part([0.2, 0.24, 0.38]);
  ramp.rotation.x = 0.52;
  ramp.box([0.24, 0.03, 0.5], boards(), [0, -0.02, 0.24], 0);
  for (let i = 0; i < (isFull() ? 4 : 0); i++)
    ramp.box([0.24, 0.025, 0.025], P.oak, [0, 0.01, 0.09 + i * 0.11], 0);
  const nest = m.part([0.4, 0, 0]);
  nest.box([0.5, 0.26, 0.5], boards("#8a6239"), [0, 0.1, 0], 0);
  nest.box([0.42, 0.05, 0.42], "#e0c06f", [0, 0.33, 0], 0);
  for (const [x, z] of [
    [0.05, 0.04],
    [-0.08, -0.03],
  ] as const)
    nest.box([0.07, 0.07, 0.09], "#f3e4cd", [x, 0.37, z], 0);
  return m;
}
export function henHatch(): Model {
  const m = new Model();
  m.box([0.26, 0.32, 0.03], "#c23b2e", [0, 0, 0], 0);
  return m;
}

const DUNG = ["#5b4029", "#6b4c30", "#4c3522"];
/** Where the fork stands in the dung. */
export const FORK_AT: V3 = [-0.2, 0.3, 0.08];
/** The dung heap (møgbunken) and its wheelbarrow, two tiles along x. */
export function dungHeap(): Model {
  const m = new Model();
  const rnd = seeded(6);
  const heap = m.part([-0.32, 0, 0]);
  const lumps = isFull() ? 9 : 4;
  for (let i = 0; i < lumps; i++) {
    const [a, r] = [i * 2.4, 0.06 + i * (0.38 / lumps)];
    const at: V3 = [Math.cos(a) * r * 1.2, Math.max(0, 0.26 - i * (0.29 / lumps)), Math.sin(a) * r * 0.75];
    stone(heap, i, at, [0.5, 0.34, 0.44]).material = toon(DUNG[i % DUNG.length]!);
  }
  for (let i = 0; i < (isFull() ? 10 : 0); i++)
    heap
      .box([0.2, 0.02, 0.02], "#d9b65f", [(rnd() - 0.5) * 0.8, 0.16 + rnd() * 0.34, (rnd() - 0.5) * 0.5], 0)
      .rotation.set(rnd(), rnd() * 6, rnd());
  const barrow = m.part([0.58, 0, 0.05], 0.5);
  barrow.box([0.36, 0.2, 0.44], "#3f7a5c", [0, 0.22, 0], 0).rotation.x = -0.1;
  barrow.box([0.3, 0.06, 0.36], DUNG[0]!, [0, 0.4, 0], 0);
  barrow.box([0.05, 0.2, 0.2], "#2b2a30", [0, 0.03, 0.32], 0);
  for (const s of [-1, 1]) {
    barrow.box([0.035, 0.035, 0.96], "#b98d5a", [s * 0.15, 0.24, -0.16], 0).rotation.x = 0.16;
    barrow.box([0.035, 0.24, 0.035], P.steel, [s * 0.15, 0, -0.2], 0);
  }
  return m;
}
/** The fork, its tines at the origin, a lump of dung on it. */
export function dungFork(): Model {
  const m = new Model();
  m.box([0.035, 0.7, 0.035], "#b98d5a", [0, 0.1, 0], 0);
  m.box([0.12, 0.03, 0.03], P.steel, [0, 0.1, 0], 0);
  m.box([0.14, 0.035, 0.04], "#b98d5a", [0, 0.8, 0], 0);
  m.box([0.18, 0.12, 0.16], DUNG[1]!, [0, -0.04, 0], 0);
  return m;
}

/** The top of the tractor's exhaust. */
export const EXHAUST: V3 = [0.48, 1.16, 0.09];
/** The little grey tractor, two tiles long with its nose at +x. */
export function tractor(): Model {
  const m = new Model();
  const [grey, dark] = ["#a4a9ad", "#7e8489"];
  m.box([0.72, 0.34, 0.32], grey, [0.34, 0.4, 0], 0.05);
  m.box([0.06, 0.3, 0.26], "#53585d", [0.71, 0.4, 0], 0);
  for (let i = 0; i < (isFull() ? 4 : 0); i++)
    m.box([0.07, 0.03, 0.22], "#c9ced2", [0.712, 0.44 + i * 0.06, 0], 0);
  m.box([0.9, 0.2, 0.26], dark, [0.02, 0.26, 0], 0);
  m.box([0.22, 0.05, 0.34], "#c23b2e", [-0.42, 0.68, 0], 0);
  m.box([0.05, 0.16, 0.3], "#c23b2e", [-0.53, 0.7, 0], 0);
  m.box([0.03, 0.24, 0.03], "#3a3b40", [-0.08, 0.62, 0], 0).rotation.z = 0.4;
  if (isFull())
    put(m, new THREE.TorusGeometry(0.12, 0.018, 4, 8), "#3a3b40", [-0.14, 0.88, 0]).rotation.set(
      0,
      Math.PI / 2,
      0.4,
    );
  m.cyl(0.026, 0.42, "#3a3b40", [0.48, 0.72, 0.09], 0.026, 6);
  // A round thing `wide` across lying on its side, its middle at (x, y, z).
  const disc = (r: number, wide: number, color: string, x: number, y: number, z: number, sides: number) => {
    const c = m.cyl(r, wide, color, [x, y, z - wide / 2], r, sides);
    c.rotation.x = Math.PI / 2;
  };
  for (const s of [-1, 1]) {
    disc(0.38, 0.17, "#2b2a30", -0.4, 0.38, s * 0.36, 12);
    disc(0.22, 0.19, grey, -0.4, 0.38, s * 0.36, 8);
    m.box([0.56, 0.05, 0.2], grey, [-0.38, 0.78, s * 0.36], 0).rotation.z = 0.12;
    disc(0.2, 0.1, "#2b2a30", 0.54, 0.2, s * 0.3, 9);
    if (!isFull()) continue;
    disc(0.1, 0.12, grey, 0.54, 0.2, s * 0.3, 6);
    m.box([0.05, 0.05, 0.03], "#fff3c8", [0.66, 0.66, s * 0.17], 0);
  }
  m.box([0.06, 0.06, 0.62], dark, [0.54, 0.18, 0], 0);
  return m;
}

/** A milk churn, as one stands by a farmhouse's door. */
export function churn(): Model {
  const m = new Model();
  m.cyl(0.13, 0.36, "#b4babf", [0, 0, 0], 0.13, 8);
  m.cyl(0.13, 0.1, "#b4babf", [0, 0.36, 0], 0.07, 8);
  m.cyl(0.085, 0.05, "#d0d5d8", [0, 0.46, 0], 0.085, 8);
  return m;
}

/** The white arch into the allotments, a tile wide, roses up it and its name on both sides. */
export function gardenArch(): Model {
  const m = new Model();
  const wood = new Pile();
  for (const x of [-0.5, 0.5]) {
    for (const z of [-0.13, 0.13]) wood.box([0.05, 1.62, 0.05], P.white, [x, 0, z]);
    for (let i = 0; i < (isFull() ? 6 : 0); i++)
      wood.box([0.03, 0.03, 0.26], P.white, [x, 0.2 + i * 0.25, 0]);
  }
  wood.box([1.2, 0.06, 0.42], P.white, [0, 1.62, 0]);
  wood.box([1.36, 0.3, 0.05], P.green, [0, 1.68, 0]);
  for (const turn of [0, Math.PI])
    board(m.part([0, 0, 0], turn), "H/F", 1.3, 0.25, [0, 1.83, 0.028], (g, W, H) => {
      fill(g, "#23523c", W, H);
      letter(g, "H/F SOLVANG", W / 2, H * 0.55, H * 0.66, { color: "#fdf4da", max: W * 0.92 });
    });
  const rnd = seeded(41);
  const n = isFull() ? 40 : 4;
  for (let i = 0; i < n; i++) {
    const isRose = i % (isFull() ? 5 : 2) === 0;
    const at: V3 = [(i % 2 ? 1 : -1) * (0.52 + rnd() * 0.07), 0.04 + (i / n) * 1.55, (rnd() - 0.5) * 0.34];
    const size: V3 = isRose ? [0.075, 0.075, 0.075] : isFull() ? [0.035, 0.13, 0.1] : [0.07, 0.3, 0.3];
    const color = isRose ? "#e8688f" : [P.leaf, "#5f9a48", "#3f7238"][i % 3]!;
    wood.box(size, color, at, [(rnd() - 0.5) * 2, rnd() * 3, (rnd() - 0.5) * 1.4]);
  }
  wood.into(m);
  return m;
}

/** Kaj's radio on its garden table, the aerial out. */
export function radio(): Model {
  const m = new Model();
  m.cyl(0.26, 0.03, P.white, [0, 0.38, 0], 0.26, 10);
  m.box([0.05, 0.38, 0.05], P.white, [0, 0, 0], 0);
  m.box([0.34, 0.025, 0.06], P.white, [0, 0, 0], 0);
  const r = m.part([0, 0.41, 0], 0.35);
  r.box([0.34, 0.2, 0.1], "#c8452e", [0, 0, 0], 0);
  r.box([0.2, 0.15, 0.02], "#e7dfcf", [-0.055, 0.025, 0.046], 0);
  for (let i = 0; i < (isFull() ? 5 : 0); i++)
    r.box([0.18, 0.012, 0.022], "#8a7f70", [-0.055, 0.04 + i * 0.027, 0.048], 0);
  r.box([0.06, 0.06, 0.02], "#2c2a2c", [0.11, 0.06, 0.05], 0);
  r.box([0.3, 0.02, 0.03], "#4b3a30", [0, 0.24, 0], 0);
  for (const s of isFull() ? [-1, 1] : []) r.box([0.02, 0.05, 0.03], "#4b3a30", [s * 0.15, 0.2, 0], 0);
  r.box([0.01, 0.42, 0.01], "#dfe3e6", [0.15, 0.2, -0.03], 0).rotation.z = -0.35;
  if (isFull()) m.box([0.06, 0.13, 0.06], "#3e7d4f", [0.14, 0.41, 0.12], 0);
  return m;
}

/** The stump the gnome stands on, or did a moment ago. */
export const STUMP_HIGH = 0.27;
export function stump(): Model {
  const m = new Model();
  m.cyl(0.19, STUMP_HIGH - 0.01, clad(P.oak, "grain"), [0, 0, 0], 0.17, 8);
  m.cyl(0.155, 0.015, "#d9b487", [0, STUMP_HIGH - 0.01, 0], 0.155, 8);
  return m;
}
/** Kaj's gnome, red cap and all, with a laptop where the fishing rod was. */
export function gnome(): Model {
  const m = new Model();
  for (const s of [-1, 1]) m.box([0.08, 0.06, 0.13], "#3a2c26", [s * 0.055, 0, 0.03], 0);
  m.cyl(0.11, 0.17, "#3f6fa8", [0, 0.05, 0], 0.08, 8);
  m.ball(0.075, "#f0c3a0", [0, 0.27, 0.01], [1, 1, 1], 8);
  m.box([0.13, 0.13, 0.06], P.white, [0, 0.16, 0.065], 0);
  m.cyl(0.085, 0.22, P.red, [0, 0.31, -0.005], 0.004, 8);
  m.box([0.17, 0.012, 0.11], "#c9ced2", [0, 0.14, 0.15], 0);
  m.box([0.17, 0.11, 0.012], "#c9ced2", [0, 0.145, 0.2], 0).rotation.x = 0.25;
  return m;
}

/** How big round the trampoline is. */
const TRAMPOLINE_R = 0.94;
/** The trampoline, dug in: only its blue pad stands up out of the lawn. The mat is `trampolineMat`. */
export function trampoline(): Model {
  const m = new Model();
  const R = TRAMPOLINE_R;
  const sides = isFull() ? 16 : 10;
  put(m, new THREE.RingGeometry(R * 0.76, R, sides), "#2f6fc2", [0, 0.055, 0]).rotation.x = -Math.PI / 2;
  put(m, new THREE.CylinderGeometry(R, R, 0.055, sides, 1, true), "#2a5fa8", [0, 0.027, 0]);
  for (let i = 0; i < (isFull() ? 8 : 0); i++) {
    const a = (i / 8) * Math.PI * 2;
    m.box(
      [0.1, 0.012, 0.03],
      P.white,
      [Math.cos(a) * R * 0.87, 0.052, Math.sin(a) * R * 0.87],
      0,
    ).rotation.y = -a;
  }
  return m;
}
export function trampolineMat(): Model {
  const m = new Model();
  m.cyl(TRAMPOLINE_R * 0.78, 0.012, "#26262c", [0, 0, 0], TRAMPOLINE_R * 0.78, isFull() ? 16 : 10);
  return m;
}

/** The kettle grill, its lid on. */
export function grill(): Model {
  const m = new Model();
  for (let i = 0; i < (isFull() ? 3 : 1); i++)
    m.box([0.03, 0.34, 0.03], P.steel, [Math.cos(i * 2.1) * 0.13, 0, Math.sin(i * 2.1) * 0.13], 0);
  m.ball(0.2, "#26262c", [0, 0.44, 0], [1, 0.8, 1], 8);
  m.box([0.1, 0.03, 0.03], "#b98d5a", [0, 0.6, 0], 0);
  return m;
}

/** A deck chair in stripes. */
export function deckChair(color: string): Model {
  const m = new Model();
  for (const s of isFull() ? [-1, 1] : []) {
    m.box([0.035, 0.035, 0.72], "#b98d5a", [s * 0.2, 0.18, 0], 0).rotation.x = 0.55;
    m.box([0.035, 0.035, 0.6], "#b98d5a", [s * 0.17, 0.14, 0.02], 0).rotation.x = -0.6;
  }
  for (let i = 0; i < 5; i++)
    m.box([0.074, 0.02, 0.7], i % 2 ? P.white : color, [(i - 2) * 0.074, 0.2, -0.02], 0).rotation.x = 0.5;
  return m;
}

/** Sunflowers against a hut, three of them, all looking the same way. */
export function sunflowers(): Model {
  const m = new Model();
  const all = new Pile();
  for (const [x, high] of [
    [-0.24, 1.15],
    [0, 1.34],
    [0.26, 1.02],
  ] as const) {
    all.box([0.035, high, 0.035], "#5c8f45", [x, 0, 0]);
    for (const s of isFull() ? [-1, 1] : [])
      all.box([0.24, 0.03, 0.13], P.leaf, [x + s * 0.05, high * (0.48 + s * 0.12), 0.03], [0, 0, s * 0.4]);
    flowerHead(all, 0.15, "#f2bd2f", [x, high, 0.03], "#5a3a22");
  }
  all.into(m);
  return m;
}

/** A hut's small pole with its pennant (vimplen), `high` up. */
export function pennant(high: number): Model {
  const m = new Model();
  m.cyl(0.026, high, P.white, [0, 0, 0], 0.016, 6);
  m.box([0.05, 0.05, 0.05], P.gold, [0, high, 0], 0);
  put(m, vimpel(0.95, 0.12), dannebrog(), [0.02, high - 0.03, 0]).rotation.y = -0.3;
  return m;
}

/**
 * The kitchen garden, four tiles by two: rows in dark soil, beans on poles, a scarecrow in a founder's hoodie. In winter
 * the poles are bare.
 */
export function kitchenGarden(isWinter: boolean): Model {
  const m = new Model();
  const greens = [P.leaf, "#5f9a48", "#6fae52"];
  for (const z of [-0.6, 0, 0.6]) m.box([3.7, 0.09, 0.44], clad("#5a3f2b", "soil"), [0, 0, z], 0);
  const row = (kind: PlantKind, z: number, from: number, to: number, n: number, size: V3) => {
    if (!isFull()) return m.box([to - from, 0.16, 0.26], P.leaf, [(from + to) / 2, 0.08, z], 0);
    for (let i = 0; i < n; i++) {
      const p = plant(kind, i * 7 + n);
      p.position.set(from + ((i + 0.5) / n) * (to - from), 0.07, z);
      p.scale.set(...size);
      m.add(p);
    }
  };
  // Rhubarb, new potatoes in flower, dill. Of these only the last stands the winter.
  if (!isWinter) {
    row("bush", -0.6, -0.55, 0.75, 3, [0.5, 0.42, 0.5]);
    row("sill", 0, -1.8, 1.8, 7, [0.95, 1.15, 1.2]);
  }
  row("clipped", 0.6, -1.8, 0.4, 4, [0.5, 0.4, 0.5]);
  for (let i = 0; i < 4; i++)
    for (const s of isFull() ? [-1, 1] : [1]) {
      const x = 1.05 + i * 0.24;
      m.box([0.03, 1, 0.03], "#b98d5a", [x, 0.05, -0.6 + s * 0.17], 0).rotation.x = -s * 0.17;
      if (isWinter) continue;
      const vine = [0.1, 0.62 + ((i + s) % 2) * 0.12, 0.07] satisfies V3;
      m.box(vine, greens[(i + s + 1) % 3]!, [x, 0.12, -0.6 + s * 0.14], 0).rotation.x = -s * 0.17;
      if (isFull()) m.box([0.05, 0.05, 0.05], "#e2402f", [x, 0.5, -0.6 + s * 0.15], 0);
    }
  const crow = m.part([-1, 0, -0.28], 0.5);
  crow.box([0.05, 1.08, 0.05], P.oak, [0, 0, 0], 0);
  crow.box([0.86, 0.05, 0.05], P.oak, [0, 0.72, 0], 0);
  crow.box([0.32, 0.4, 0.2], "#6d7480", [0, 0.42, 0], 0);
  for (const s of [-1, 1]) crow.box([0.28, 0.13, 0.14], "#6d7480", [s * 0.28, 0.68, 0], 0);
  if (isFull()) crow.ball(0.13, "#dcbf7c", [0, 0.98, 0], [1, 1, 1], 8);
  else crow.box([0.22, 0.22, 0.22], "#dcbf7c", [0, 0.87, 0], 0);
  if (isFull()) crow.box([0.26, 0.1, 0.22], "#5f6570", [0, 0.86, -0.02], 0);
  crow.cyl(0.21, 0.03, "#caa35a", [0, 1.07, 0], 0.21, 8);
  crow.cyl(0.12, 0.12, "#caa35a", [0, 1.09, 0], 0.1, 6);
  return m;
}
