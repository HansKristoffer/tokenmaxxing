/**
 * The Ship It case in 3D (`case-box3d.ts` picks it by case id), as its pixel art has it: Arsenalet's olive hard case with
 * steel corners, an arrow, and paint run down it that nobody wiped off; open, a gun-shaped hole in the foam, and colour
 * coming out of the light. The key is a pair of dog tags.
 */
import * as THREE from "three";
import { canvasTexture, glow, Model, painted, tint } from "./kit/kit.ts";

const OLIVE = "#66734a";
const OLIVE_D = "#4a5436";
const OLIVE_L = "#7f8d5e";
const STEEL = "#8b949a";
const STEEL_D = "#4b535a";
const AMBER = "#f0a93c";
const FOAM = "#2c3038";
const SPRAY = ["#ff5aa0", "#46d3f0", "#9dff8a", "#ffd27a"];

const [W, D, BODY_H, LID_H] = [0.92, 0.6, 0.42, 0.2];

type Animator = (t: number) => void;
type Register = (model: Model, fn: Animator) => void;

/** The arrow and the words, stencilled: on the front of it and on a tag. */
const stencil = (w: number, h: number, words: boolean, back: string) =>
  canvasTexture(
    w,
    h,
    (g) => {
      g.fillStyle = back;
      g.fillRect(0, 0, w, h);
      g.fillStyle = AMBER;
      const [cx, u] = [w * (words ? 0.2 : 0.5), h / 12];
      for (let i = 0; i < 4; i++) g.fillRect(cx - (i + 0.5) * u, (2 + i) * u, (2 * i + 1) * u, u);
      g.fillRect(cx - u, 6 * u, 2 * u, 4 * u);
      if (!words) return;
      g.font = `900 ${Math.round(h * 0.5)}px ui-monospace, Menlo, monospace`;
      g.textBaseline = "middle";
      g.fillText("SHIP IT", w * 0.34, h * 0.54, w * 0.62);
    },
    false,
  );

/** Steel over the eight corners of a box `w` by `h` by `d` standing on `y0`. */
function corners(m: Model, w: number, h: number, d: number, y0: number): void {
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      for (const y of [y0 - 0.006, y0 + h - 0.084])
        m.box([0.12, 0.09, 0.12], STEEL, [x * (w / 2 - 0.052), y, z * (d / 2 - 0.052)], 0.012);
}

/** Paint that ran: `[x, how far, colour]`, from the lip at `y` down the front at `z`. */
function runs(m: Model, y: number, z: number, list: readonly (readonly [number, number, number])[]): void {
  for (const [x, long, color] of list) {
    m.box([0.034, long, 0.012], SPRAY[color]!, [x, y - long, z], 0.005);
    m.box([0.046, 0.03, 0.018], SPRAY[color]!, [x, y - long - 0.012, z], 0.006);
  }
}

export function buildShipItBox(open: boolean, register: Register): Model {
  const m = new Model();
  m.box([W, BODY_H, D], OLIVE, [0, 0, 0], 0.03);
  m.box([W + 0.01, 0.05, D + 0.01], OLIVE_D, [0, 0.03, 0], 0.012);
  for (const x of [-0.36, 0.36]) {
    m.box([0.05, BODY_H - 0.08, D + 0.024], OLIVE_L, [x, 0.04, 0], 0.01);
    m.box([0.016, BODY_H - 0.08, D + 0.028], OLIVE_D, [x + 0.03, 0.04, 0], 0.004);
  }
  corners(m, W, BODY_H, D, 0);
  m.plane(0.56, 0.2, painted(stencil(168, 60, true, OLIVE)), [0, 0.2, D / 2 + 0.004]);
  m.box([W + 0.03, 0.028, D + 0.03], STEEL_D, [0, BODY_H - 0.01, 0], 0.008);
  for (const s of [-1, 1]) {
    m.box([0.02, 0.05, 0.2], STEEL, [s * (W / 2 + 0.02), 0.24, 0], 0.006);
    m.box([0.03, 0.03, 0.24], STEEL_D, [s * (W / 2 + 0.034), 0.22, 0], 0.008);
  }

  const hinge = m.part([0, BODY_H + 0.018, -D / 2]);
  const lid = hinge.part([0, 0, D / 2]);
  lid.box([W, LID_H, D], OLIVE, [0, 0, 0], 0.03);
  lid.box([W - 0.16, 0.018, D - 0.16], OLIVE_L, [0, LID_H - 0.004, 0], 0.008);
  for (const x of [-0.36, 0.36]) lid.box([0.05, LID_H - 0.03, D + 0.024], OLIVE_L, [x, 0.01, 0], 0.01);
  corners(lid, W, LID_H, D, 0);
  // Its handle, and the puddles the paint ran from.
  for (const s of [-1, 1]) lid.box([0.04, 0.07, 0.04], STEEL_D, [s * 0.14, LID_H, 0], 0.008);
  lid.box([0.34, 0.035, 0.05], STEEL, [0, LID_H + 0.06, 0], 0.012);
  for (const [x, z, r, color] of [
    [-0.24, 0.16, 0.1, 0],
    [0.25, 0.18, 0.09, 1],
    [0.12, 0.2, 0.05, 2],
  ] as const) {
    lid.cyl(r, 0.012, SPRAY[color]!, [x, LID_H + 0.008, z], r, 12);
    lid.cyl(
      r * 0.5,
      0.012,
      tint(SPRAY[color]!, 0.14),
      [x - r * 0.25, LID_H + 0.014, z - r * 0.2],
      r * 0.5,
      10,
    );
  }
  runs(lid, LID_H, D / 2 + 0.012, [
    [-0.28, 0.13, 0],
    [-0.235, 0.17, 0],
    [-0.19, 0.08, 0],
    [0.24, 0.15, 1],
    [0.29, 0.1, 1],
    [0.13, 0.11, 2],
  ]);
  for (const x of [-0.17, 0.17]) {
    lid.box([0.09, 0.11, 0.03], AMBER, [x, -0.05, D / 2 + 0.01], 0.008);
    lid.box([0.05, 0.03, 0.02], STEEL_D, [x, -0.02, D / 2 + 0.03], 0.005);
  }
  if (!open) {
    runs(m, BODY_H - 0.02, D / 2 + 0.01, [
      [-0.235, 0.16, 0],
      [0.24, 0.1, 1],
    ]);
    return m;
  }

  hinge.rotation.x = -1.95;
  // The lid is lined with foam, and something has been in it.
  lid.box([W - 0.08, 0.014, D - 0.08], FOAM, [0, -0.008, 0], 0.004);
  const hole = "#15171c";
  lid.box([0.5, 0.01, 0.07], hole, [0, -0.014, 0.02], 0.002);
  lid.box([0.07, 0.01, 0.14], hole, [-0.12, -0.014, -0.06], 0.002);
  lid.box([0.06, 0.01, 0.12], hole, [0.04, -0.014, -0.05], 0.002);
  const light = glow("#ffd27a");
  m.box([W - 0.1, 0.02, D - 0.1], light, [0, BODY_H + 0.012, 0], 0.004);
  const beamOf = new THREE.MeshBasicMaterial({
    color: "#ffe9b8",
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
  });
  const beam = m.cyl(0.32, 0.75, beamOf, [0, BODY_H + 0.02, 0], 0.2, 4);
  beam.rotation.y = Math.PI / 4;
  beam.scale.set(1.35, 1, 0.95);
  // Colour coming off it: drops go up in an arc, over and over.
  const drops = Array.from({ length: 14 }, (_, i) =>
    m.box([0.04, 0.04, 0.04], glow(SPRAY[i % SPRAY.length]!), [0, BODY_H, 0], 0.008),
  );
  const animate = (t: number) => {
    beamOf.opacity = 0.23 + 0.06 * Math.sin(t * 2.6);
    for (const [i, d] of drops.entries()) {
      const k = (t * 0.55 + i * 0.618) % 1;
      const turn = i * 2.4;
      const out = 0.1 + 0.42 * k;
      d.position.set(
        Math.sin(turn) * out,
        BODY_H + 0.08 + 1.5 * k - 1.25 * k * k,
        Math.cos(turn) * out * 0.6,
      );
      d.rotation.set(t * 2 + i, t * 3 + i, 0);
      d.scale.setScalar(Math.max(0.01, Math.sin(k * Math.PI)));
    }
  };
  register(m, animate);

  // Pose the model at t = 0 now, so the first frame is not the unanimated rest pose.
  animate(0);
  return m;
}

export function buildShipItKey(register: Register): Model {
  const m = new Model();
  const spin = m.part([0, 0, 0]);
  const tag = (x: number, z: number, turn: number, color: string, face: boolean) => {
    const t = spin.part([x, 0.86, z]);
    t.rotation.z = turn;
    t.box([0.44, 0.7, 0.03], color, [0, -0.8, 0], 0.014);
    t.box([0.36, 0.05, 0.034], tint(color, 0.12), [0, -0.12, 0], 0.01);
    t.box([0.08, 0.05, 0.05], STEEL_D, [0, -0.19, 0], 0.01);
    if (face)
      for (const s of [1, -1]) {
        const p = t.plane(0.3, 0.42, painted(stencil(60, 84, false, color)), [0, -0.5, s * 0.017]);
        if (s < 0) p.rotation.y = Math.PI;
      }
    return t;
  };
  const back = tag(0.05, -0.035, -0.16, STEEL_D, false);
  const front = tag(-0.02, 0.02, 0.06, STEEL, true);
  // Beads in a loop.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    spin.ball(0.021, tint(STEEL, 0.1), [Math.sin(a) * 0.17, 1.02 + Math.cos(a) * 0.24, 0], [1, 1, 1], 6);
  }
  register(m, (t) => {
    spin.rotation.y = t * 0.9;
    front.rotation.z = 0.06 + 0.05 * Math.sin(t * 2.1);
    back.rotation.z = -0.16 + 0.06 * Math.sin(t * 2.1 + 1);
  });
  return m;
}
