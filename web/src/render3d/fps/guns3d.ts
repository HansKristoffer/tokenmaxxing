/**
 * The guns, built from boxes like the people who carry them. Each points along +z with its grip at the origin, x to its
 * left, so the same model lies in a stranger's hands across the square and fills the corner of your own picture. The
 * parts that move in a reload (the magazine, the bolt) are their own groups.
 */
import type { GunId } from "@tokenmaxxing/core/fps/guns.ts";
import type { Skin } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import { Model, toon } from "../kit/kit.ts";
import { putOn } from "./finishes.ts";
import { KNIVES } from "./knives3d.ts";

export interface GunModel {
  root: Model;
  /** Comes out in a reload; null when nothing does. */
  mag: THREE.Object3D | null;
  /** Slides back when it fires, and when a reload ends. */
  bolt: THREE.Object3D | null;
  /** How far back. */
  boltTravel: number;
  /** Where the flash is, where the eye goes to aim, and where the left hand holds it. */
  muzzle: THREE.Vector3;
  sight: THREE.Vector3;
  fore: THREE.Vector3;
  /** Held in two hands, in one, or as a blade. */
  hold: "long" | "short" | "blade";
  /** What a knife can do in the hand (`knives3d.ts`): how long each trick is, s, and its parts posed `t` seconds in. */
  tricks?: { draw: number; look: number };
  trick?: (kind: "draw" | "look", t: number) => Trick;
  /** How a knife is held (`fists3d.ts`). */
  grip?: Grip;
}
/** All of it in the camera's space: x right, y up, z towards you. */
export interface Grip {
  /** Which way the knife lies in the hand: its blade is +z of its own, its keen edge down. */
  lies: [number, number, number];
  /** Where on it the fist closes, and how far that leans over; `hooked`, with the first finger through its ring. */
  at: [number, number, number];
  lean: number;
  /** Angle across the palm when the handle runs diagonally through the fingers. */
  diagonal?: number;
  hooked?: true;
  /** Wrist turn at full extension. */
  cut: readonly [number, number];
  /** On the run: how high the hand rises, and which way it turns, for one that does not go as the guns do. */
  runLift?: number;
  runTurn?: readonly [number, number, number];
  /** Where all of it rests in the picture, and where the elbow is, out of it. */
  rest: { at: [number, number, number]; turn: [number, number, number] };
  elbow: readonly [number, number, number];
}
/** The usual way: the back of the hand to you, the blade out past the thumb, left and up. */
export const HELD: Grip = {
  lies: [0, -Math.PI / 2, 0],
  at: [0.004, 0, 0],
  lean: 0,
  cut: [-0.3, -0.7],
  rest: { at: [0.126, -0.104, -0.35], turn: [0, -0.5, -0.4] },
  elbow: [0.17, -0.6, -0.12],
};
/** A moment of one: how far the hand has let go, and where the wrist has it, on top of where it rests. */
export interface Trick {
  loose: number;
  at: [number, number, number];
  turn: [number, number, number];
}
/** What a skin does to a gun: its paint, and for some knives another shape. */
export type Dressed = Pick<Skin, "finish" | "shape">;

const INK = "#1f2329";
const STEEL = "#343a44";
const STEEL_LIGHT = "#4d5562";
const EDGE = "#7d8796";
const RUBBER = "#262a30";
const SAND = "#a88f66";
const SAND_DARK = "#86704e";
const WOOD = "#8c5a35";
const WOOD_DARK = "#6b4327";
const BRASS = "#d2a545";
const GLOW = "#ff5a3c";
const GLASS = "#7fc4e8";

type Put = (x: number, y: number, z: number, w: number, h: number, d: number, color: string) => THREE.Mesh;
/** Boxes by their middle, which is how a gun is thought of. */
const boxes =
  (m: Model): Put =>
  (x, y, z, w, h, d, color) =>
    m.box([w, h, d], toon(color), [x, y - h / 2, z], Math.min(w, h, d) * 0.12);

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function m4(): GunModel {
  const root = new Model();
  const b = boxes(root);
  // Receiver, stock, grip.
  b(0, 0.052, 0.045, 0.034, 0.05, 0.17, STEEL);
  b(0, 0.03, 0.05, 0.03, 0.028, 0.12, STEEL_LIGHT);
  b(0, 0.052, -0.075, 0.02, 0.022, 0.09, INK);
  b(0, 0.042, -0.135, 0.03, 0.06, 0.05, SAND);
  b(0, 0.03, -0.158, 0.032, 0.085, 0.014, RUBBER);
  const grip = b(0, -0.018, -0.012, 0.026, 0.075, 0.032, RUBBER);
  grip.rotation.x = 0.32;
  b(0, 0.008, 0.028, 0.012, 0.006, 0.05, INK);
  // The handguard, its rails, and the barrel out of it.
  b(0, 0.054, 0.19, 0.036, 0.04, 0.13, SAND);
  for (let i = 0; i < 5; i++) b(0, 0.078, 0.137 + i * 0.026, 0.02, 0.008, 0.014, SAND_DARK);
  for (const s of [-1, 1]) b(s * 0.019, 0.054, 0.19, 0.003, 0.014, 0.1, SAND_DARK);
  b(0, 0.056, 0.295, 0.013, 0.013, 0.09, STEEL_LIGHT);
  b(0, 0.056, 0.352, 0.02, 0.02, 0.034, INK);
  // Front post, top rail and a red dot on it.
  b(0, 0.092, 0.248, 0.006, 0.03, 0.006, INK);
  b(0, 0.08, 0.045, 0.018, 0.008, 0.16, INK);
  b(0, 0.09, 0.04, 0.026, 0.012, 0.045, STEEL);
  for (const s of [-1, 1]) b(s * 0.0145, 0.11, 0.045, 0.004, 0.032, 0.03, STEEL);
  b(0, 0.127, 0.045, 0.033, 0.004, 0.03, STEEL);
  b(0, 0.111, 0.045, 0.004, 0.004, 0.002, GLOW).material = new THREE.MeshBasicMaterial({ color: GLOW });
  const mag = root.part([0, 0.012, 0.07]);
  const m = boxes(mag);
  m(0, -0.028, 0, 0.022, 0.06, 0.038, STEEL_LIGHT);
  m(0, -0.066, 0.008, 0.022, 0.03, 0.038, STEEL);
  m(0, -0.083, 0.011, 0.025, 0.007, 0.042, INK);
  const bolt = root.part([0, 0.06, 0.03]);
  boxes(bolt)(-0.017, 0, 0, 0.004, 0.016, 0.05, EDGE);
  boxes(bolt)(0, 0.018, -0.075, 0.03, 0.008, 0.012, INK);
  return {
    root,
    mag,
    bolt,
    boltTravel: 0.035,
    muzzle: v(0, 0.056, 0.375),
    sight: v(0, 0.1115, 0),
    fore: v(0, 0.03, 0.18),
    hold: "long",
  };
}

function smg(): GunModel {
  const root = new Model();
  const b = boxes(root);
  b(0, 0.05, 0.05, 0.038, 0.056, 0.18, STEEL);
  b(0, 0.05, 0.05, 0.041, 0.018, 0.12, STEEL_LIGHT);
  b(0, 0.05, 0.165, 0.028, 0.034, 0.05, INK);
  b(0, 0.05, 0.21, 0.014, 0.014, 0.05, EDGE);
  // A wire stock, folded out.
  for (const s of [-1, 1]) b(s * 0.013, 0.062, -0.09, 0.005, 0.006, 0.11, EDGE);
  b(0, 0.04, -0.146, 0.034, 0.055, 0.008, RUBBER);
  const grip = b(0, -0.014, -0.004, 0.028, 0.08, 0.034, RUBBER);
  grip.rotation.x = 0.2;
  b(0, 0.006, 0.034, 0.012, 0.006, 0.046, INK);
  const front = b(0, 0.006, 0.142, 0.022, 0.06, 0.024, RUBBER);
  front.rotation.x = -0.15;
  b(0, 0.084, 0.05, 0.016, 0.01, 0.14, INK);
  b(0, 0.096, 0.118, 0.005, 0.016, 0.005, INK);
  for (const s of [-1, 1]) b(s * 0.008, 0.096, -0.012, 0.004, 0.016, 0.006, INK);
  b(0, 0.102, 0.1185, 0.004, 0.004, 0.002, "#7dff8a");
  const mag = root.part([0, 0.02, 0.078]);
  const m = boxes(mag);
  m(0, -0.05, 0.004, 0.018, 0.1, 0.026, STEEL_LIGHT);
  m(0, -0.103, 0.005, 0.021, 0.008, 0.03, INK);
  const bolt = root.part([0, 0.06, 0.05]);
  boxes(bolt)(-0.022, 0, 0, 0.006, 0.01, 0.02, EDGE);
  return {
    root,
    mag,
    bolt,
    boltTravel: 0.04,
    muzzle: v(0, 0.05, 0.24),
    sight: v(0, 0.104, 0),
    fore: v(0, 0.005, 0.142),
    hold: "long",
  };
}

function shotgun(): GunModel {
  const root = new Model();
  const b = boxes(root);
  b(0, 0.052, 0.04, 0.036, 0.052, 0.15, STEEL);
  // Wood behind, wood on the pump.
  const stock = b(0, 0.026, -0.105, 0.032, 0.05, 0.17, WOOD);
  stock.rotation.x = -0.13;
  b(0, 0.008, -0.192, 0.034, 0.08, 0.012, RUBBER);
  const neck = b(0, 0.012, -0.022, 0.028, 0.036, 0.055, WOOD_DARK);
  neck.rotation.x = 0.5;
  b(0, 0.014, 0.03, 0.012, 0.006, 0.05, INK);
  b(0, 0.066, 0.26, 0.02, 0.02, 0.32, STEEL_LIGHT);
  b(0, 0.042, 0.23, 0.02, 0.02, 0.25, STEEL);
  b(0, 0.055, 0.352, 0.026, 0.044, 0.012, INK);
  b(0, 0.082, 0.412, 0.006, 0.008, 0.006, BRASS);
  for (const s of [-1, 1]) b(s * 0.006, 0.083, -0.02, 0.003, 0.01, 0.006, INK);
  for (let i = 0; i < 3; i++)
    b(0.0195, 0.05, 0.005 + i * 0.022, 0.006, 0.026, 0.013, i % 2 ? "#c4463a" : "#b23a30");
  const bolt = root.part([0, 0.043, 0.2]);
  const p = boxes(bolt);
  p(0, 0, 0, 0.036, 0.034, 0.09, WOOD);
  for (let i = 0; i < 4; i++) p(0, 0, -0.033 + i * 0.022, 0.039, 0.028, 0.006, WOOD_DARK);
  // The shell the hand brings up.
  const mag = root.part([0, 0.02, 0.06]);
  boxes(mag)(0, -0.012, 0, 0.018, 0.018, 0.04, "#b23a30");
  boxes(mag)(0, -0.012, -0.022, 0.019, 0.019, 0.01, BRASS);
  mag.visible = false;
  return {
    root,
    mag,
    bolt,
    boltTravel: 0.07,
    muzzle: v(0, 0.066, 0.425),
    sight: v(0, 0.094, 0),
    fore: v(0, 0.026, 0.2),
    hold: "long",
  };
}

function sniper(): GunModel {
  const root = new Model();
  const b = boxes(root);
  const GREEN = "#5c6b4a";
  const GREEN_DARK = "#475439";
  b(0, 0.04, 0.04, 0.036, 0.044, 0.24, GREEN);
  b(0, 0.034, -0.12, 0.034, 0.062, 0.11, GREEN);
  b(0, 0.07, -0.13, 0.03, 0.02, 0.07, GREEN_DARK);
  b(0, 0.028, -0.182, 0.036, 0.088, 0.014, RUBBER);
  const grip = b(0, -0.012, -0.02, 0.028, 0.076, 0.032, GREEN_DARK);
  grip.rotation.x = 0.28;
  b(0, 0.012, 0.022, 0.012, 0.006, 0.05, INK);
  b(0, 0.064, 0.06, 0.028, 0.022, 0.18, STEEL);
  b(0, 0.064, 0.32, 0.016, 0.016, 0.36, STEEL_LIGHT);
  b(0, 0.064, 0.51, 0.026, 0.022, 0.046, INK);
  for (const s of [-1, 1]) {
    const leg = b(s * 0.02, 0.012, 0.205, 0.007, 0.007, 0.15, STEEL);
    leg.rotation.x = -0.12;
  }
  // The telescope, in its two rings.
  b(0, 0.112, 0.05, 0.026, 0.026, 0.16, INK);
  b(0, 0.112, 0.142, 0.038, 0.038, 0.045, INK);
  b(0, 0.112, -0.04, 0.033, 0.033, 0.035, INK);
  b(0, 0.112, 0.166, 0.028, 0.028, 0.004, GLASS);
  b(0, 0.112, -0.059, 0.024, 0.024, 0.004, GLASS);
  b(0, 0.133, 0.05, 0.014, 0.016, 0.014, STEEL_LIGHT);
  for (const z of [0.005, 0.1]) b(0, 0.09, z, 0.02, 0.022, 0.014, STEEL);
  const mag = root.part([0, 0.014, 0.075]);
  boxes(mag)(0, -0.022, 0, 0.026, 0.05, 0.056, STEEL_LIGHT);
  boxes(mag)(0, -0.049, 0, 0.029, 0.007, 0.06, INK);
  const bolt = root.part([-0.016, 0.066, 0.0]);
  const h = boxes(bolt);
  h(-0.012, -0.006, 0, 0.03, 0.008, 0.008, EDGE);
  h(-0.03, -0.014, 0, 0.013, 0.013, 0.013, INK);
  return {
    root,
    mag,
    bolt,
    boltTravel: 0.065,
    muzzle: v(0, 0.064, 0.54),
    sight: v(0, 0.112, 0),
    fore: v(0, 0.012, 0.16),
    hold: "long",
  };
}

function pistol(): GunModel {
  const root = new Model();
  const b = boxes(root);
  const grip = b(0, -0.012, -0.004, 0.026, 0.078, 0.036, RUBBER);
  grip.rotation.x = 0.18;
  b(0, 0.03, 0.045, 0.024, 0.018, 0.11, STEEL_LIGHT);
  b(0, 0.012, 0.034, 0.01, 0.005, 0.036, INK);
  b(0, 0.02, 0.052, 0.01, 0.018, 0.005, INK);
  const mag = root.part([0, -0.046, -0.012]);
  boxes(mag)(0, -0.004, 0, 0.022, 0.014, 0.034, INK);
  const bolt = root.part([0, 0.052, 0.04]);
  const s = boxes(bolt);
  s(0, 0, 0, 0.027, 0.028, 0.138, STEEL);
  for (let i = 0; i < 4; i++) s(0, 0, -0.058 + i * 0.01, 0.029, 0.02, 0.004, INK);
  s(-0.0135, 0.004, 0.012, 0.003, 0.012, 0.028, EDGE);
  s(0, 0.018, 0.06, 0.004, 0.008, 0.006, INK);
  for (const x of [-1, 1]) s(x * 0.007, 0.018, -0.062, 0.005, 0.008, 0.006, INK);
  s(0, 0.0215, 0.0565, 0.003, 0.003, 0.002, "#7dff8a");
  b(0, 0.052, 0.112, 0.011, 0.011, 0.008, INK);
  return {
    root,
    mag,
    bolt,
    boltTravel: 0.032,
    muzzle: v(0, 0.052, 0.122),
    sight: v(0, 0.0735, 0),
    fore: v(0.012, -0.018, 0.006),
    hold: "short",
  };
}

function revolver(): GunModel {
  const root = new Model();
  const b = boxes(root);
  const grip = b(0, -0.014, -0.012, 0.028, 0.08, 0.036, WOOD);
  grip.rotation.x = 0.36;
  b(0, 0.034, 0.02, 0.022, 0.05, 0.07, EDGE);
  b(0, 0.05, 0.12, 0.018, 0.022, 0.13, EDGE);
  b(0, 0.036, 0.105, 0.012, 0.012, 0.09, STEEL_LIGHT);
  b(0, 0.066, 0.12, 0.006, 0.008, 0.13, STEEL_LIGHT);
  b(0, 0.074, 0.178, 0.005, 0.012, 0.012, INK);
  b(0, 0.07, -0.01, 0.014, 0.01, 0.014, INK);
  b(0, 0.01, 0.03, 0.01, 0.005, 0.04, STEEL_LIGHT);
  const hammer = b(0, 0.064, -0.026, 0.008, 0.022, 0.012, STEEL);
  hammer.rotation.x = -0.4;
  // The drum: swung out and back in a reload.
  const mag = root.part([0, 0.036, 0.028]);
  const d = boxes(mag);
  d(0, 0, 0, 0.044, 0.03, 0.042, STEEL_LIGHT);
  d(0, 0, 0, 0.03, 0.044, 0.042, STEEL_LIGHT);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    d(Math.cos(a) * 0.014, Math.sin(a) * 0.014, -0.0215, 0.007, 0.007, 0.002, BRASS);
  }
  return {
    root,
    mag,
    bolt: null,
    boltTravel: 0,
    muzzle: v(0, 0.05, 0.19),
    sight: v(0, 0.081, 0),
    fore: v(0.012, -0.018, 0.004),
    hold: "short",
  };
}

function knife(): GunModel {
  const root = new Model();
  const b = boxes(root);
  b(0, 0, 0, 0.022, 0.03, 0.095, RUBBER);
  for (let i = 0; i < 4; i++) b(0, 0, -0.033 + i * 0.02, 0.025, 0.026, 0.006, INK);
  b(0, 0.002, 0.052, 0.03, 0.052, 0.01, EDGE);
  b(0, 0.006, 0.115, 0.007, 0.034, 0.12, "#c9d2dc");
  b(0, -0.0075, 0.112, 0.004, 0.008, 0.112, "#eef3f7");
  const tip = b(0, 0.009, 0.181, 0.007, 0.024, 0.024, "#c9d2dc");
  tip.rotation.x = 0.35;
  b(0, 0.018, 0.085, 0.0075, 0.012, 0.04, STEEL_LIGHT);
  return {
    root,
    mag: null,
    bolt: null,
    boltTravel: 0,
    muzzle: v(0, 0, 0.19),
    sight: v(0, 0.06, 0),
    fore: v(0, 0, 0),
    hold: "blade",
    grip: HELD,
  };
}

const MAKE: Record<GunId, () => GunModel> = { knife, pistol, revolver, smg, shotgun, m4, sniper };

/** A gun of its own: its parts move. With a `skin`, painted (`finishes.ts`), or another knife (`knives3d.ts`). */
export function gunModel(id: GunId, skin?: Dressed): GunModel {
  const made = skin?.shape ? KNIVES[skin.shape]() : MAKE[id]();
  if (skin) putOn(made, skin.finish);
  made.root.name = `gun:${id}`;
  // Moved by hand every frame: the still batches leave it alone.
  made.root.userData.live = true;
  made.root.traverse((o) => {
    o.userData.noBlock = true;
  });
  return made;
}
