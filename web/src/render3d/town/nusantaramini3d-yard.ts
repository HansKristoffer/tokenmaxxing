/**
 * What stands about in Nusantara Mini: the warung and its neighbours, the minibus, the batik, the lanterns, the wayang
 * screen and the small things one can use. Each stands with the middle of its ground at the origin and its front along +z.
 */
import * as THREE from "three";
import { fireCard } from "../kit/fire.ts";
import { glass, glow } from "../kit/kit.ts";
import { hangLamp } from "./nusantaramini3d-houses.ts";
import {
  BAMBOO,
  BAMBOO_DARK,
  bend,
  board,
  boards,
  CREAM,
  curved,
  cutout,
  facets,
  flare,
  fused,
  GOLD,
  gable,
  HIBISCUS,
  INDIGO,
  isLean,
  Kit,
  lit,
  mesh,
  metal,
  outlined,
  painted,
  pattern,
  picture,
  pole,
  RED,
  SAFFRON,
  SOGA,
  STEEL,
  STRAW,
  stone,
  TEAK,
  TEAK_DARK,
  TEAK_LIGHT,
  thatch,
  tint,
  turned,
  type V3,
  WHITE,
} from "./nusantaramini3d-kit.ts";

/** Marks where smoke or steam always rises (`life3d.ts`). */
const smokes = (m: Kit, at: V3) => {
  m.part(at).userData.smoke = true;
};

// MARK: Wayang

export type Ink = { ink: string; light: string };
/** By day, unlit: the puppets leaning on the cloth. By night the lamp behind it makes them black. */
export const AT_REST: Ink = { ink: "#8f7c62", light: "#f3ead2" };
export const LAMPLIT: Ink = { ink: "#1f0f08", light: "#ffcf7a" };

/** The gunungan, the tree of life, `h` high with its foot at (x, y). */
export function gunungan(
  g: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  { ink, light }: Ink,
): void {
  g.save();
  g.translate(x, y);
  g.scale(h, h);
  g.fillStyle = ink;
  g.beginPath();
  g.moveTo(-0.2, 0);
  g.lineTo(0.2, 0);
  g.quadraticCurveTo(0.24, -0.12, 0.34, -0.2);
  g.bezierCurveTo(0.42, -0.45, 0.16, -0.62, 0, -1);
  g.bezierCurveTo(-0.16, -0.62, -0.42, -0.45, -0.34, -0.2);
  g.quadraticCurveTo(-0.24, -0.12, -0.2, 0);
  g.fill();
  g.strokeStyle = g.fillStyle = light;
  g.lineWidth = 0.013;
  // Its trunk and boughs, leaves of light between them, and at its foot the little house with its stair.
  g.beginPath();
  g.moveTo(0, -0.2);
  g.lineTo(0, -0.82);
  const bough = (i: number) => 0.24 - i * 0.032;
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1]) {
      const at = -0.34 - i * 0.075;
      g.moveTo(0, at);
      g.quadraticCurveTo(s * bough(i) * 0.5, at + 0.02, s * bough(i), at - 0.05);
    }
  g.stroke();
  const leaf = (lx: number, ly: number, rx: number, ry: number, turn: number) => {
    g.beginPath();
    g.ellipse(lx, ly, rx, ry, turn, 0, 7);
    g.fill();
  };
  for (let i = 0; i < 6; i++)
    for (const s of [-1, 1])
      for (const k of [0.55, 0.95]) leaf(s * bough(i) * k, -0.375 - i * 0.075, 0.016, 0.026, s * 0.6);
  for (const s of [-1, 1]) leaf(s * 0.15, -0.1, 0.03, 0.018, s * 0.5);
  g.fillRect(-0.09, -0.16, 0.18, 0.02);
  g.beginPath();
  g.moveTo(-0.13, -0.17);
  g.lineTo(0, -0.26);
  g.lineTo(0.13, -0.17);
  g.fill();
  for (let i = 0; i < 4; i++) g.fillRect(-0.045 - i * 0.012, -0.12 + i * 0.028, 0.09 + i * 0.024, 0.012);
  g.fillStyle = ink;
  g.fillRect(-0.02, -0.21, 0.04, 0.05);
  g.restore();
}

/** Who may stand before the lamp: a knight; Cakil, all jaw; Semar, round behind and before; a lean clown. */
export type Puppet = "satria" | "cakil" | "semar" | "petruk";
const FACES: Record<Puppet, [number, number][]> = {
  // Bowed and narrow, the nose drawn out to a point.
  satria: [
    [0, -0.66],
    [0.055, -0.74],
    [0.04, -0.83],
    [0.08, -0.885],
    [0.145, -0.885],
    [0.3, -0.765],
    [0.222, -0.783],
    [0.225, -0.762],
    [0.18, -0.74],
    [0.115, -0.735],
    [0.1, -0.65],
  ],
  // Chin up, the lower jaw out in front.
  cakil: [
    [0, -0.66],
    [0.03, -0.76],
    [0.02, -0.86],
    [0.08, -0.92],
    [0.17, -0.9],
    [0.25, -0.85],
    [0.2, -0.82],
    [0.27, -0.8],
    [0.33, -0.83],
    [0.3, -0.74],
    [0.2, -0.71],
    [0.12, -0.72],
    [0.1, -0.65],
  ],
  semar: [
    [0.0, -0.55],
    [-0.02, -0.7],
    [0.05, -0.79],
    [0.15, -0.78],
    [0.2, -0.71],
    [0.25, -0.67],
    [0.205, -0.64],
    [0.21, -0.59],
    [0.12, -0.54],
  ],
  petruk: [
    [0, -0.66],
    [0.03, -0.76],
    [0.03, -0.86],
    [0.1, -0.91],
    [0.17, -0.88],
    [0.42, -0.8],
    [0.19, -0.79],
    [0.22, -0.74],
    [0.13, -0.71],
    [0.1, -0.65],
  ],
};

/** A puppet of leather in shadow, `h` high with its feet at (x, y), looking to +x, or to -x with `way` -1. Its rods end below. */
export function puppet(
  g: CanvasRenderingContext2D,
  who: Puppet,
  x: number,
  y: number,
  h: number,
  way: 1 | -1,
  { ink, light }: Ink,
  arm = 0,
): void {
  g.save();
  g.translate(x, y);
  g.scale(h * way, h);
  g.fillStyle = g.strokeStyle = ink;
  g.lineJoin = g.lineCap = "round";
  const shape = (p: readonly (readonly [number, number])[]) => {
    g.beginPath();
    p.forEach(([a, b], i) => {
      if (i) g.lineTo(a, b);
      else g.moveTo(a, b);
    });
    g.closePath();
    g.fill();
  };
  const isRound = who === "semar";
  if (isRound) {
    for (const [cx, cy, rx, ry] of [
      [-0.02, -0.36, 0.2, 0.2],
      [-0.15, -0.3, 0.15, 0.15],
    ] as const) {
      g.beginPath();
      g.ellipse(cx, cy, rx, ry, 0, 0, 7);
      g.fill();
    }
    // One lock of hair on his brow.
    shape([
      [0.04, -0.77],
      [0.03, -0.93],
      [0.1, -0.78],
    ]);
    shape([
      [-0.2, -0.22],
      [0.14, -0.22],
      [0.12, 0],
      [0.02, 0],
      [0, -0.1],
      [-0.06, 0],
      [-0.16, 0],
    ]);
  } else {
    // Legs apart, a cloth between them and a court's train behind, a wasp waist, broad shoulders.
    shape([
      [-0.12, -0.42],
      [0.09, -0.42],
      [0.2, -0.2],
      [0.24, 0],
      [0.12, 0],
      [0.09, -0.18],
      [-0.02, -0.26],
      [-0.14, -0.16],
      [-0.18, 0],
      [-0.3, 0],
      [-0.25, -0.2],
    ]);
    shape([
      [-0.12, -0.42],
      [-0.05, -0.5],
      [-0.14, -0.66],
      [0.16, -0.68],
      [0.06, -0.5],
      [0.09, -0.42],
    ]);
    if (who !== "petruk")
      shape([
        [-0.1, -0.44],
        [-0.2, -0.36],
        [-0.33, -0.12],
        [-0.4, -0.02],
        [-0.27, -0.06],
        [-0.16, -0.24],
        [-0.04, -0.34],
      ]);
  }
  shape(FACES[who]);
  if (who === "satria") {
    // Supit urang: the hair drawn back and curled up into a ring, like a prawn's claw; a small crown over the brow.
    g.lineWidth = 0.046;
    g.beginPath();
    g.arc(-0.012, -0.895, 0.068, 0.9, 6.1);
    g.stroke();
    shape([
      [0.03, -0.86],
      [0.09, -0.885],
      [0.05, -0.95],
      [0.01, -0.93],
    ]);
    shape([
      [0.075, -0.88],
      [0.105, -0.945],
      [0.135, -0.88],
    ]);
  } else if (!isRound)
    shape([
      [0.0, -0.84],
      [-0.09, -0.9],
      [-0.04, -0.93],
      [0.06, -0.9],
    ]);
  // Arms to the knee, thin as the rods they hang on.
  const hand: [number, number] = [0.42, -0.52 - arm];
  g.lineWidth = 0.032;
  g.beginPath();
  g.moveTo(0.13, -0.64);
  g.lineTo(0.27, -0.42 - arm * 0.6);
  g.lineTo(...hand);
  g.moveTo(-0.12, -0.62);
  g.lineTo(-0.24, -0.42);
  g.lineTo(-0.16, -0.24);
  g.stroke();
  g.lineWidth = 0.01;
  g.beginPath();
  g.moveTo(...hand);
  g.lineTo(0.34, 0.1);
  g.moveTo(-0.16, -0.24);
  g.lineTo(-0.1, 0.1);
  g.stroke();
  // Light through the piercing.
  g.fillStyle = light;
  if (isRound) for (let i = 0; i < 6; i++) g.fillRect(-0.18 + i * 0.05, -0.17, 0.024, 0.024);
  else {
    for (let i = 0; i < 5; i++) g.fillRect(-0.07 + i * 0.035, -0.62 + (i % 2) * 0.03, 0.014, 0.03);
    for (let i = 0; i < 4; i++) g.fillRect(-0.06 + i * 0.04, -0.38, 0.02, 0.05);
  }
  g.fillRect(0.115, isRound ? -0.7 : -0.835, 0.05, 0.008);
  g.restore();
}

/** The cloth of the screen, and how high its foot is over the ground. */
export const KELIR = { w: 2.94, h: 1.4, y: 0.38 };
const KELIR_PX = [840, 400] as const;

/** The cloth with nothing before it: what a lamp makes of it, or the day, and the black band the heroes stand on. */
export function clothPaint(g: CanvasRenderingContext2D, isLit: boolean): void {
  const [W, H] = KELIR_PX;
  g.fillStyle = AT_REST.light;
  if (isLit) {
    const r = g.createRadialGradient(W / 2, 110, 20, W / 2, 170, 520);
    for (const [at, c] of [
      [0, "#fff6d8"],
      [0.35, "#ffdf9c"],
      [0.75, "#e8a85a"],
      [1, "#a8602c"],
    ] as const)
      r.addColorStop(at, c);
    g.fillStyle = r;
  }
  g.fillRect(0, 0, W, H);
  g.fillStyle = isLit ? "#2a120a" : "#4a2a1c";
  g.fillRect(0, H - 46, W, 46);
}
/** Between shows: the gunungan in the middle, the heroes lined up on either side of it. */
function restingCloth(isLit: boolean): THREE.CanvasTexture {
  const [W, H] = KELIR_PX;
  return picture(
    `kelir|${isLit}`,
    W,
    H,
    (g) => {
      clothPaint(g, isLit);
      const ink = isLit ? LAMPLIT : AT_REST;
      gunungan(g, W / 2, H - 44, 330, ink);
      for (const s of [-1, 1] as const)
        for (let i = 0; i < 3; i++)
          puppet(g, "satria", W / 2 + s * (190 + i * 74), H - 44, 190 + i * 26, s === 1 ? -1 : 1, ink);
    },
    true,
  );
}
/** The cloth with the lamp behind it: bright, but not white-hot. */
export function lampBehind(map: THREE.Texture): THREE.MeshBasicMaterial {
  const mat = glow("#ffffff", map);
  mat.color.setScalar(1.1);
  return mat;
}

/** The wayang screen: cotton in a carved frame on a low stage, the banana trunk at its foot. 3 wide, looks along +z. */
export function wayang(): Kit {
  const m = new Kit();
  m.box([3.3, 0.24, 1.0], boards(TEAK), [0, 0, -0.02]);
  m.box([3.36, 0.05, 1.06], TEAK_DARK, [0, 0.22, -0.02]);
  m.box([3.3, 0.17, 0.02], SOGA, [0, 0.03, 0.49]);
  for (let i = 0; i < 12; i++)
    turned(
      m.box([0.09, 0.09, 0.012], i % 2 ? CREAM : SAFFRON, [-1.5 + i * 0.273, 0.06, 0.5]),
      0,
      0,
      Math.PI / 4,
    );
  const { w: W, h: H, y } = KELIR;
  const [day, night] = [painted(restingCloth(false)), lampBehind(restingCloth(true))];
  for (const s of [1, -1]) {
    const cloth = m.plane(W, H, day, [0, y + H / 2, s > 0 ? 0.02 : -0.01]);
    cloth.rotation.y = s > 0 ? 0 : Math.PI;
    lit(cloth, night, { lamp: 1.6, reach: 5.5 });
  }
  const wing = [
    [0, 0],
    [0.34, 0],
    [0.4, 0.14],
    [0.3, 0.26],
    [0.34, 0.44],
    [0.2, 0.52],
    [0.16, 0.78],
    [0, 0.96],
  ] as const;
  const inner = [
    [0, 0],
    [0.22, 0.04],
    [0.26, 0.14],
    [0.18, 0.24],
    [0.2, 0.38],
    [0, 0.66],
  ] as const;
  for (const s of [-1, 1]) {
    const x = s * (W / 2 + 0.07);
    m.box([0.13, H + 0.36, 0.14], RED, [x, 0.24, 0]);
    for (const at of [0.6, 1.5]) m.box([0.17, 0.06, 0.18], GOLD, [x, at, 0]);
    m.cyl(0.07, 0.2, GOLD, [x, H + 0.6, 0], 0.01, 6);
    cutout(m, wing, 0.07, RED, [x + s * 0.06, 0.24, -0.035]).scale.x = s;
    cutout(m, inner, 0.09, GOLD, [x + s * 0.06, 0.3, -0.045]).scale.x = s;
  }
  m.box([W + 0.3, 0.11, 0.13], RED, [0, y + H, 0]);
  m.box([W + 0.3, 0.03, 0.15], GOLD, [0, y + H + 0.1, 0]);
  const crest = [
    [-0.46, 0],
    [0.46, 0],
    [0.36, 0.12],
    [0.16, 0.16],
    [0, 0.42],
    [-0.16, 0.16],
    [-0.36, 0.12],
  ] as const;
  if (!isLean()) cutout(m, crest, 0.07, GOLD, [0, y + H + 0.12, -0.035]);
  // The gedebog, the banana trunk the puppets are stuck in; behind the cloth the blencong, the lamp.
  turned(m.cyl(0.075, 3.0, "#8fae5a", [1.5, 0.33, 0.1], 0.075, 7), 0, 0, Math.PI / 2);
  m.ball(0.12, GOLD, [0, y + H - 0.12, -0.34], [1.2, 0.6, 0.8]);
  metal(m, GOLD);
  return m;
}

/** A plaited mat, `w` by `d`, with a coloured edge. */
export function tikar(w: number, d: number, edge: string): Kit {
  const m = new Kit();
  const [W, D] = [w * 32, d * 32];
  const tex = picture(`tikar|${w}|${d}|${edge}`, W, D, (g) => {
    g.fillStyle = "#d9c184";
    g.fillRect(0, 0, W, D);
    g.fillStyle = "#c8ac68";
    for (let y = 0; y < D; y += 2) for (let x = (y / 2) % 2 ? 0 : 3; x < W; x += 6) g.fillRect(x, y, 3, 1);
    g.fillStyle = edge;
    for (const y of [2, D - 5]) g.fillRect(2, y, W - 4, 3);
    for (let x = 8; x < W - 8; x += 12) for (const y of [9, D - 13]) g.fillRect(x, y, 5, 4);
  });
  m.plane(w - 0.1, d - 0.1, painted(tex), [0, 0.045, 0]).rotation.x = -Math.PI / 2;
  return m;
}

// MARK: The warung and its neighbours

/** The hand-painted banner every tent warung hangs out: a catfish either side of what there is to eat. */
function spanduk(w: number, h: number, isLit: boolean): THREE.CanvasTexture {
  const [W, H] = [w * 170, h * 170];
  return picture(
    `spanduk|${isLit}`,
    W,
    H,
    (g) => {
      g.fillStyle = isLit ? "#fff3cf" : "#f6f0df";
      g.fillRect(0, 0, W, H);
      outlined(g, "PECEL LELE", W * 0.5, H * 0.31, H * 0.34, "#e2352b", "#ffd84a");
      outlined(g, "SOTO AYAM · SATE · KOPI TUBRUK", W * 0.5, H * 0.67, H * 0.165, "#1f7a43", "#fffdf2");
      outlined(g, "WARUNG BU TUTIK", W * 0.5, H * 0.89, H * 0.15, "#1d4fa0", "#fffdf2");
      for (const s of [1, -1]) {
        g.save();
        g.translate(W * (0.5 - s * 0.37), H * 0.3);
        g.scale(s * H, H);
        g.fillStyle = g.strokeStyle = "#4a545c";
        g.beginPath();
        g.ellipse(0, 0, 0.2, 0.075, -0.12, 0, 7);
        g.fill();
        g.beginPath();
        g.moveTo(-0.16, 0);
        g.lineTo(-0.29, -0.07);
        g.lineTo(-0.27, 0.08);
        g.fill();
        g.lineWidth = 0.02;
        for (const k of [-1, 0.3, 1]) {
          g.beginPath();
          g.moveTo(0.17, -0.02);
          g.quadraticCurveTo(0.27, 0.05 * k, 0.29, 0.1 * k);
          g.stroke();
        }
        g.restore();
      }
      g.fillStyle = "#e2352b";
      g.fillRect(0, 0, W, 6);
      for (let x = 0; x < W; x += 24) {
        g.beginPath();
        g.moveTo(x, H);
        g.lineTo(x + 12, H - 9);
        g.lineTo(x + 24, H);
        g.fill();
      }
    },
    true,
  );
}

/** Bu Tutik's warung: a counter, a glass case and a kettle under a blue tarp, the banner out front. 4 wide, 2 deep. */
export function warung(): Kit {
  const m = new Kit();
  const [W, D] = [3.9, 1.7];
  for (const x of [-W / 2, 0, W / 2]) {
    m.box([0.06, 1.78, 0.06], BAMBOO, [x, 0, D / 2 + 0.08]);
    m.box([0.06, 2.12, 0.06], BAMBOO, [x, 0, -D / 2]);
  }
  // The tarp: the blue every roadside knows, sagging between its poles, a strip of orange sewn on where it tore.
  const tarp = (s: number, t: number): V3 => {
    const sag = 0.09 * Math.sin(((s * 2) % 1) * Math.PI) * Math.sin(t * Math.PI * 0.9 + 0.2);
    return [(s - 0.5) * (W + 0.3), 2.16 - 0.4 * t - sag, -D / 2 - 0.12 + (D + 0.44) * t];
  };
  const patch = (s: number, t: number): V3 => {
    const [x, y, z] = tarp(0.62 + s * 0.2, t);
    return [x, y + 0.012, z];
  };
  const nt = isLean() ? 1 : 2;
  curved(m, tarp, [isLean() ? 4 : 8, nt], 0.02, "#2f6fc0");
  curved(m, patch, [2, nt], 0, "#e8803a");
  m.box([W, 1.5, 0.04], thatch("#d8bd78"), [0, 0.1, -D / 2 + 0.02]);
  const banner = m.plane(W - 0.06, 0.74, painted(spanduk(W - 0.06, 0.74, false)), [0, 1.37, D / 2 + 0.13]);
  lit(banner, lampBehind(spanduk(W - 0.06, 0.74, true)), { lamp: 2.6, reach: 6 });
  m.box([W - 0.1, 0.74, 0.02], "#e6dfcb", [0, 1.0, D / 2 + 0.11]).castShadow = false;
  m.box([W - 0.3, 0.07, 0.62], TEAK_LIGHT, [0, 0.62, 0.42]);
  m.box([W - 0.4, 0.62, 0.05], boards("#8f6a3e"), [0, 0, 0.66]);
  // The glass case, with what was fried this morning.
  const c = m.part([-1.1, 0.69, 0.42]);
  c.box([0.9, 0.04, 0.36], TEAK);
  c.box([0.9, 0.34, 0.36], glass("#d8f0f8", 0.22), [0, 0.04, 0]);
  c.box([0.94, 0.04, 0.4], TEAK, [0, 0.38, 0]);
  for (let i = 0; i < 10; i++)
    c.box([0.1, 0.06, 0.08], ["#c98a3a", "#a8631f", "#d9a04a"][i % 3]!, [
      -0.34 + (i % 5) * 0.17,
      0.05,
      i < 5 ? 0.08 : -0.08,
    ]);
  // Kopi tubruk: the kettle on its burner, a row of glasses, and jars.
  const k = m.part([0.1, 0.69, 0.4]);
  k.box([0.3, 0.12, 0.3], "#3a3a40");
  k.cyl(0.13, 0.17, STEEL, [0, 0.12, 0], 0.09, 8);
  turned(k.box([0.03, 0.14, 0.03], STEEL, [0.14, 0.2, 0]), 0, 0, -0.8);
  smokes(k, [0.2, 0.36, 0]);
  for (let i = 0; i < 4; i++)
    m.cyl(0.042, 0.11, i % 2 ? "#3c2216" : "#b5651d", [0.42 + i * 0.13, 0.69, 0.56], 0.045, 6);
  for (const [i, col] of ["#d9a04a", "#8a5a2b", "#e8dcc0"].entries()) {
    m.cyl(0.085, 0.18, col, [1.15 + i * 0.22, 0.69, 0.32], 0.085, 7);
    m.cyl(0.095, 0.04, HIBISCUS, [1.15 + i * 0.22, 0.87, 0.32], 0.09, 7);
  }
  // Sachets in strips.
  const SACHETS = [HIBISCUS, SAFFRON, "#2f8f5b", "#6a3f1f", "#3b7fc4"];
  for (let i = 0; i < 9; i++)
    m.box([0.09, 0.3, 0.012], SACHETS[i % 5]!, [-1.7 + i * 0.42, 0.92, D / 2 - 0.02]);
  for (const x of [-1.1, 0.7])
    lit(m.ball(0.08, "#f7f3e2", [x, 1.5, 0.35]), "#fff0c4", { lamp: 4, reach: 4.6 });
  return m;
}

/** The red plastic stool of every roadside. */
export function stool(c = "#d8383d"): Kit {
  const m = new Kit();
  for (const x of [-0.13, 0.13])
    for (const z of [-0.13, 0.13]) m.box([0.07, 0.28, 0.07], tint(c, -0.18), [x, 0, z]);
  m.box([0.4, 0.06, 0.4], c, [0, 0.28, 0]);
  return m;
}
export const STOOL_SEAT = 0.32;

/** A low table with a checked cloth, sambal, tissue in its plastic apple, and somebody's soto. */
export function table(): Kit {
  const m = new Kit();
  for (const x of [-0.3, 0.3]) for (const z of [-0.26, 0.26]) m.box([0.05, 0.42, 0.05], TEAK_DARK, [x, 0, z]);
  const check = picture("check", 32, 32, (g) => {
    g.fillStyle = WHITE;
    g.fillRect(0, 0, 32, 32);
    g.fillStyle = "#d8505080";
    for (let i = 0; i < 32; i += 8) {
      g.fillRect(i, 0, 4, 32);
      g.fillRect(0, i, 32, 4);
    }
  });
  m.box([0.82, 0.04, 0.72], painted(check), [0, 0.42, 0]);
  m.ball(0.06, "#d63a30", [0.22, 0.52, -0.16]);
  m.cyl(0.045, 0.07, "#c0301c", [0.02, 0.46, -0.2], 0.045, 6);
  for (const [x, z, c] of [
    [-0.24, 0.12, "#e2b43c"],
    [0.2, 0.16, "#7a4a24"],
  ] as const) {
    m.cyl(0.065, 0.06, "#ffffff", [x, 0.46, z], 0.105, 7);
    m.cyl(0.09, 0.01, c, [x, 0.515, z], 0.09, 7);
  }
  return m;
}

/** Where the coals are: what one fans. */
export const COALS: V3 = [0, 0.62, 0];
/** The sate grill: a trough of coals on legs, the sticks across it, the plaited fan. */
export function sate(): Kit {
  const m = new Kit();
  for (const x of [-0.34, 0.34])
    for (const z of [-0.12, 0.12]) m.box([0.035, 0.46, 0.035], "#3a3a40", [x, 0, z]);
  m.box([0.86, 0.15, 0.32], "#4a4a52", [0, 0.44, 0]);
  m.box([0.78, 0.03, 0.22], glow("#ff6a2a"), [0, 0.575, 0]).castShadow = false;
  for (let i = 0; i < 8; i += isLean() ? 3 : 1) {
    const x = -0.33 + i * 0.094;
    m.box([0.012, 0.012, 0.5], "#d8bd78", [x, 0.64, 0.08]);
    m.box([0.05, 0.035, 0.24], i % 3 ? "#8a4a22" : "#a8612c", [x, 0.632, -0.02]);
  }
  const fan = m.part([0.24, 0.62, 0.34], -0.4);
  fan.rotation.x = -0.9;
  fan.box([0.24, 0.02, 0.2], "#d8bd78", [0, 0, -0.12]);
  fan.box([0.03, 0.02, 0.16], BAMBOO_DARK, [0, 0, 0.04]);
  const fire = fireCard(0.5, 0.18);
  fire.position.set(0, 0.6, 0);
  m.add(fire);
  smokes(m, [0, 0.7, 0]);
  return m;
}

/** The krupuk tin: square, painted, a round of glass in its side to see how many are left. */
export function krupuk(): Kit {
  const m = new Kit();
  m.box([0.52, 0.26, 0.5], TEAK);
  m.box([0.46, 0.5, 0.44], "#d9392e", [0, 0.26, 0]);
  m.box([0.47, 0.08, 0.45], WHITE, [0, 0.3, 0]);
  m.cyl(0.17, 0.06, STEEL, [0, 0.76, 0], 0.17, 9);
  turned(m.cyl(0.15, 0.02, "#f7e9c4", [0, 0.54, 0.215], 0.15, 9), Math.PI / 2, 0, 0);
  for (const [x, y] of [
    [-0.05, 0.02],
    [0.06, -0.04],
    [0.01, 0.07],
  ] as const)
    m.box([0.08, 0.07, 0.02], "#fff8e2", [x, 0.5 + y, 0.235]);
  for (const [x, z] of [
    [-0.05, 0.02],
    [0.06, -0.03],
  ] as const)
    m.ball(0.1, "#f9edcd", [x, 0.85, z], [1, 0.4, 1]);
  return m;
}

/** A bakso cart: blue and white, the pot in its middle, bowls behind glass. */
export function bakso(): Kit {
  const m = new Kit();
  for (const s of [-1, 1])
    turned(m.cyl(0.19, 0.06, "#2a2a30", [s * 0.32 + 0.03, 0.19, -0.02], 0.19, 10), 0, 0, Math.PI / 2);
  m.box([0.9, 0.4, 0.54], "#2f7fc4", [0, 0.24, 0]);
  m.box([0.92, 0.06, 0.56], WHITE, [0, 0.44, 0]);
  m.plane(0.8, 0.2, board(0.8, 0.2, [["BAKSO PAK KUMIS", 0.86, "#ffe28a"]], "#1f5f9c"), [0, 0.35, 0.275]);
  m.box([0.94, 0.04, 0.58], STEEL, [0, 0.64, 0]);
  for (const x of [-0.42, 0.42])
    for (const z of [-0.25, 0.25]) m.box([0.03, 0.62, 0.03], WHITE, [x, 0.68, z]);
  m.box([0.4, 0.4, 0.46], glass("#dff2fa", 0.24), [-0.22, 0.68, 0]);
  m.box([0.38, 0.02, 0.44], WHITE, [-0.22, 0.86, 0]);
  for (let i = 0; i < 4; i++)
    m.ball(0.05, i % 2 ? "#9a8a7a" : "#b09c88", [-0.34 + (i % 2) * 0.14, 0.92, i < 2 ? 0.08 : -0.08]);
  m.cyl(0.07, 0.11, "#e8f0ff", [-0.22, 0.69, 0.06], 0.1, 7);
  m.cyl(0.17, 0.2, "#d4d8de", [0.2, 0.68, 0], 0.17, 9);
  m.cyl(0.18, 0.03, "#aab0ba", [0.2, 0.88, 0], 0.12, 9);
  smokes(m, [0.2, 0.96, 0]);
  hangLamp(m, [0.2, 1.2, 0.1], 2.4, 3.2);
  gable(m.part([0, 1.28, 0]), 1.08, 0.78, 0.2, painted(stripes("#e23a30", "#fbf4e4")), STEEL);
  return m;
}
/** Where on the cart the bowl stands that one taps. */
export const BOWL: V3 = [0.36, 0.68, 0.2];
/** The bowl, and the spoon in it. */
export function bowl(): Kit {
  const m = new Kit();
  m.cyl(0.05, 0.06, "#ffffff", [0, 0, 0], 0.09, 8);
  turned(m.box([0.014, 0.18, 0.014], STEEL, [0.02, 0.04, 0]), 0, 0, -0.6);
  return fused(m);
}
function stripes(a: string, b: string): THREE.CanvasTexture {
  return pattern("stripes", 32, 8, (g) => {
    for (let i = 0; i < 4; i++) {
      g.fillStyle = i % 2 ? a : b;
      g.fillRect(i * 8, 0, 8, 8);
    }
  });
}

export const BECAK_SEAT = 0.55;
/** A becak from Yogyakarta: the bench in front, the saddle behind, its guards painted with a volcano. 2 long, its nose along +x. */
export function becak(): Kit {
  const m = new Kit();
  const BLUE = "#2456a8";
  const R = 0.3;
  for (const [x, z] of [
    [0.42, -0.42],
    [0.42, 0.42],
    [-0.62, 0],
  ] as const) {
    if (isLean()) turned(m.cyl(R, 0.05, "#22222a", [x, R + 0.02, z], R, 7), Math.PI / 2, 0, 0);
    else mesh(m, new THREE.TorusGeometry(R, 0.025, 3, 12), "#22222a", [x, R + 0.02, z]);
    // Laths through the hub and out the other side.
    for (let i = 0; i < 3 && !isLean(); i++) {
      const a = (i * Math.PI) / 3;
      const lath = m.box([0.012, R * 1.95, 0.012], STEEL, [
        x + Math.sin(a) * R * 0.975,
        R + 0.02 - Math.cos(a) * R * 0.975,
        z,
      ]);
      lath.rotation.z = a;
    }
  }
  m.box([0.72, 0.26, 0.66], BLUE, [0.42, 0.24, 0]);
  m.box([0.6, 0.09, 0.6], HIBISCUS, [0.36, 0.49, 0], 0.03);
  m.box([0.1, 0.42, 0.6], HIBISCUS, [0.06, 0.52, 0], 0.03).rotation.z = 0.14;
  m.box([0.34, 0.05, 0.62], STEEL, [0.92, 0.18, 0]);
  const guard = painted(
    picture("becak", 64, 32, (g) => {
      for (const [c, y, h] of [
        ["#f6d56a", 0, 32],
        ["#ef8a4a", 0, 12],
      ] as const) {
        g.fillStyle = c;
        g.fillRect(0, y, 64, h);
      }
      g.fillStyle = "#3f7f9c";
      g.beginPath();
      for (const [x, y] of [
        [12, 24],
        [28, 7],
        [33, 7],
        [50, 24],
      ] as const)
        g.lineTo(x, y);
      g.fill();
      g.fillStyle = "#4f9a4a";
      g.fillRect(0, 22, 64, 10);
      g.fillStyle = "#ffffff";
      g.fillRect(29, 5, 4, 3);
    }),
  );
  for (const s of [-1, 1]) {
    m.box([0.62, 0.05, 0.07], SAFFRON, [0.36, 0.72, s * 0.34]);
    m.box([0.74, 0.26, 0.02], guard, [0.42, 0.42, s * 0.47]);
  }
  // The hood, folded half back.
  const hood = (s: number, t: number): V3 => {
    const a = 0.35 + s * 1.25;
    return [0.42 - Math.cos(a) * 0.36, 0.72 + Math.sin(a) * 0.58, (t - 0.5) * 0.74];
  };
  curved(m, hood, [isLean() ? 3 : 5, 1], 0.02, "#2f8f5b");
  pole(
    m,
    [
      [-0.62, 0.32, 0],
      [-0.44, 0.74, 0],
      [0.04, 0.4, 0],
    ],
    0.026,
    0.026,
    BLUE,
    4,
  );
  m.box([0.24, 0.06, 0.16], "#2a2420", [-0.48, 0.76, 0]);
  m.box([0.03, 0.03, 0.52], STEEL, [0, 0.84, 0]);
  return m;
}
/** Where on the handlebar the bell is. */
export const BELL: V3 = [0, 0.87, 0.16];

/** A minibus from Padang, 3 long, its nose along +x: low, loud, and painted by somebody who meant it. It dances as one. */
export function angkot(): Kit {
  const m = new Kit();
  const [L, W] = [2.6, 1.02];
  const [BODY, BLUE] = ["#f3a51f", "#1d4fa0"];
  // Both its sides and the board in its windscreen, one under the other in one picture.
  const [PW, PH] = [520, 200];
  const SIGN = 80;
  const ALL = PH * 2 + SIGN;
  const paint = picture(
    "angkot",
    PW,
    ALL,
    (g) => {
      for (const isFar of [false, true]) {
        g.save();
        g.beginPath();
        g.rect(0, isFar ? PH : 0, PW, PH);
        g.clip();
        g.translate(0, isFar ? PH : 0);
        g.fillStyle = BODY;
        g.fillRect(0, 0, PW, PH);
        g.save();
        if (isFar) {
          g.translate(PW, 0);
          g.scale(-1, 1);
        }
        // Flames from the front wheel back.
        for (const [c, k] of [
          ["#d8342c", 1],
          ["#ffd94a", 0.62],
          ["#fff7e0", 0.3],
        ] as const) {
          g.fillStyle = c;
          g.beginPath();
          g.moveTo(PW, PH);
          g.lineTo(PW, PH - 118 * k);
          for (let i = 0; i < 6; i++) {
            const x = 470 - i * 70 * k;
            g.quadraticCurveTo(x + 10, 170 - 62 * k, x - 42 * k, 150 - 22 * k + (i % 2) * 14);
            g.quadraticCurveTo(x - 8, 186 - 20 * k, x - 28 * k, PH - (i % 2) * 10);
          }
          g.fill();
        }
        g.fillStyle = BLUE;
        g.fillRect(0, 92, PW, 7);
        g.restore();
        // Either side of the open door.
        outlined(g, "MINANG", isFar ? 420 : 100, 146, 44, BLUE, "#ffffff", 176);
        outlined(g, "SAIYO", isFar ? 108 : 412, 146, 44, BLUE, "#ffffff", 176);
        g.restore();
      }
      g.fillStyle = "#7a1c1c";
      g.fillRect(0, PH * 2, PW, SIGN);
      outlined(g, "PASAR RAYA – AARHUS", PW / 2, PH * 2 + SIGN * 0.52, 52, "#ffe28a", "#7a1c1c", PW * 0.94);
    },
    true,
  );
  const [hx, y0, y1, z] = [(L - 0.14) / 2, 0.23, 0.67, W / 2 + 0.006];
  const front = L / 2 - 0.2;
  const faces: V3[][] = [
    [
      [-hx, y0, z],
      [hx, y0, z],
      [hx, y1, z],
      [-hx, y1, z],
    ],
    [
      [hx, y0, -z],
      [-hx, y0, -z],
      [-hx, y1, -z],
      [hx, y1, -z],
    ],
    [
      [front, 0.985, 0.38],
      [front, 0.985, -0.38],
      [front, 1.115, -0.38],
      [front, 1.115, 0.38],
    ],
  ];
  const rows = [
    [1 - PH / ALL, 1],
    [SIGN / ALL, 1 - PH / ALL],
    [0, SIGN / ALL],
  ] as const;
  const uv = (_p: V3, k: number, face: number) =>
    [k === 1 || k === 2 ? 1 : 0, rows[face]![k > 1 ? 1 : 0]] as const;
  mesh(m, facets(faces, uv), painted(paint));
  m.box([L - 0.02, 0.12, W - 0.02], "#22222a", [0, 0.1, 0]);
  m.box([L, 0.5, W], BODY, [0, 0.2, 0], 0.05);
  mesh(m, flare([2.5, W - 0.03], 0.68, [2.16, W - 0.14], 1.16), "#26323e", [-0.03, 0, 0]);
  m.box([2.2, 0.07, W - 0.1], BODY, [-0.06, 1.15, 0]);
  for (const x of isLean() ? [-1.12, 0.92] : [-1.12, -0.42, 0.3, 0.92])
    for (const s of [-1, 1])
      turned(m.box([0.07, 0.5, 0.03], BODY, [x, 0.67, s * 0.485]), s * -0.1, 0, x > 0.8 ? 0.28 : 0);
  // The door that is never shut, on the kerb's side, which is the left.
  m.box([0.6, 0.86, 0.03], "#141a20", [-0.06, 0.24, -W / 2 - 0.004]);
  // Neon under the sills, which is not strictly in the manual.
  for (const s of [-1, 1])
    lit(m.box([2.1, 0.03, 0.03], "#3a3f4a", [0, 0.08, s * 0.5]), s > 0 ? "#3fe0ff" : "#ff4fd0", {
      lamp: 2.4,
      reach: 2.4,
    });
  for (const x of [-0.82, 0.84])
    for (const s of [-1, 1]) {
      turned(m.cyl(0.21, 0.14, "#1b1b20", [x, 0.2, s * (W / 2 - 0.1) - 0.07], 0.21, 10), Math.PI / 2, 0, 0);
      turned(
        m.cyl(0.13, 0.02, "#e8ecf2", [x, 0.2, s > 0 ? W / 2 - 0.04 : -W / 2 + 0.02], 0.13, 7),
        Math.PI / 2,
        0,
        0,
      );
    }
  for (const s of [-1, 1]) {
    lit(m.box([0.03, 0.13, 0.2], "#f4f0dc", [L / 2 + 0.005, 0.42, s * 0.34]), "#fff2c8");
    m.box([0.03, 0.2, 0.12], "#d8342c", [-L / 2 - 0.005, 0.4, s * 0.42]);
    m.box([0.1, 0.22, 0.04], BLUE, [-1.12, 1.2, s * 0.36]);
    // Speakers, where other people have a back window.
    turned(m.cyl(0.13, 0.03, "#22222a", [-L / 2 - 0.02, 0.86, s * 0.2], 0.13, 8), 0, 0, Math.PI / 2);
  }
  m.box([0.26, 0.04, 1.0], BLUE, [-1.14, 1.4, 0]);
  m.box([0.05, 0.1, W], STEEL, [L / 2 + 0.02, 0.2, 0]);
  return fused(m);
}

/** A jukung from the floating market, 2 long along z, low in the water with oranges, its paddler's hat on the seat. */
export function jukung(): Kit {
  const m = new Kit();
  const hull = (s: number, t: number): V3 => {
    const k = s * 2 - 1;
    const a = (t - 0.5) * Math.PI;
    const half = 0.34 * (1 - Math.abs(k) ** 2.6) + 0.015;
    const deep = -0.02 - Math.cos(a) * 0.22 * (1 - Math.abs(k) ** 3) + 0.2 * Math.abs(k) ** 3;
    return [Math.sin(a) * half, deep, k * 1.02];
  };
  curved(m, hull, [isLean() ? 6 : 8, 4], 0.03, "#6b4a2c").position.y = 0.02;
  m.box([0.5, 0.03, 0.12], TEAK_LIGHT, [0, -0.06, -0.5]);
  const heap = (z: number, c: string, n: number, r: number) => {
    m.cyl(0.17, 0.09, "#c9a265", [0, -0.12, z], 0.21, 7);
    for (let i = 0; i < n; i++) {
      const [a, q] = [i * 2.4, Math.sqrt(i / n) * 0.15];
      m.ball(r, i % 4 === 3 ? tint(c, -0.15) : c, [
        Math.cos(a) * q,
        -0.02 + (1 - q * 5) * 0.05,
        z + Math.sin(a) * q,
      ]);
    }
  };
  heap(0.12, "#f08a24", 7, 0.062);
  heap(0.56, "#8fc04a", 5, 0.066);
  m.box([0.24, 0.05, 0.2], "#f2cf3a", [0, -0.08, -0.18]);
  // The tanggui, the wide leaf hat of the market women.
  m.cyl(0.29, 0.15, thatch("#d9b46a"), [0, -0.01, -0.5], 0.01, 9);
  m.box([0.03, 0.03, 1.2], BAMBOO_DARK, [0.28, 0.05, -0.1]);
  m.box([0.02, 0.1, 0.26], BAMBOO_DARK, [0.28, 0.02, 0.6]);
  return m;
}

/** A coffee stand from Toraja: beans in sacks, a grinder, a small roof with lifted ends. */
export function kopiToraja(): Kit {
  const m = new Kit();
  m.box([0.86, 0.6, 0.44], boards("#6e4a2a"), [0, 0, 0.06]);
  m.box([0.94, 0.06, 0.54], TEAK_LIGHT, [0, 0.6, 0.06]);
  const sign = board(
    0.78,
    0.3,
    [
      ["KOPI", 0.48, "#f3ecd8"],
      ["TORAJA", 0.4, "#e4b04a"],
    ],
    "#8f2d20",
    "#241812",
  );
  m.plane(0.78, 0.3, sign, [0, 0.32, 0.29]);
  for (const x of [-0.42, 0.42]) m.box([0.05, 1.5, 0.05], TEAK_DARK, [x, 0, -0.16]);
  for (const s of [-1, 1]) {
    const f = (i: number, t: number): V3 => {
      const k = i * 2 - 1;
      const u = Math.abs(k) ** 2.2;
      return [s * k * (0.72 - 0.12 * t), 1.44 + 0.2 * u + (0.3 + 0.12 * u) * (1 - t), -0.02 + s * t * 0.42];
    };
    curved(m, f, [isLean() ? 4 : 6, 1], 0.06, thatch("#6a5a45"), [3, 0.8]);
  }
  hangLamp(m, [0, 1.3, 0.1], 2.8);
  m.cyl(0.06, 0.18, "#2f6b4a", [-0.26, 0.66, 0.06], 0.08, 7);
  m.cyl(0.07, 0.15, STEEL, [0.04, 0.66, 0.02], 0.05, 7);
  for (const x of [0.22, 0.33]) m.box([0.07, 0.06, 0.07], "#ffffff", [x, 0.66, 0.14]);
  smokes(m, [0.04, 0.82, 0.02]);
  for (const [x, z] of [
    [-0.62, 0.1],
    [0.6, -0.12],
  ] as const) {
    m.cyl(0.16, 0.3, "#b99a62", [x, 0, z], 0.14, 7);
    m.cyl(0.12, 0.03, "#4a2c1a", [x, 0.29, z], 0.08, 7);
  }
  return m;
}

// MARK: The yard

/** How the pestle one lifts leans in the trough, from its foot. */
export const PESTLE: V3 = [0.32, 0.32, -0.02];
/** A lesung: a trough cut from one log, one pestle leaning in it, and a tampah to winnow in. 2 long. */
export function lesung(): Kit {
  const m = new Kit();
  mesh(m, flare([1.4, 0.34], 0, [1.72, 0.46], 0.36), "#6e4c2e");
  m.box([1.42, 0.02, 0.26], "#efe4c4", [0, 0.352, 0]);
  pole(
    m,
    [
      [-0.3, 0.32, 0.02],
      [-0.5, 1.12, 0.3],
    ],
    0.035,
    0.028,
    TEAK_LIGHT,
    5,
  );
  m.cyl(0.26, 0.04, "#d8bd78", [1.02, 0, 0.3], 0.28, 9);
  m.cyl(0.23, 0.02, "#f3ead0", [1.02, 0.032, 0.3], 0.23, 9);
  return m;
}
/** The other pestle, its foot at the origin: the one that falls. */
export function pestle(): Kit {
  const m = new Kit();
  pole(
    m,
    [
      [0, 0, 0],
      [0.12, 0.86, -0.08],
    ],
    0.035,
    0.028,
    TEAK_LIGHT,
    5,
  );
  return fused(m);
}

/** A length of batik: kawung in soga, truntum on dark blue; or what somebody has just dipped, in indigo with clouds. */
export type Batik = "kawung" | "truntum" | "plain" | "indigo" | "soga" | "mengkudu";
const DYES: Record<Batik, string> = {
  kawung: SOGA,
  truntum: "#1d2b52",
  plain: "#efe7d2",
  indigo: INDIGO,
  soga: "#7a4a24",
  mengkudu: "#9c2f2a",
};
type Dab = (x: number, y: number, r: number) => void;
/** Truntum, small stars, of dots: with strokes they would be so many crosses. */
function stars(dot: Dab): void {
  for (let y = 10, j = 0; y < 160; y += 18, j++)
    for (let x = j % 2 ? 19 : 9; x < 128; x += 20) {
      dot(x, y, 2);
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        dot(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 1.1);
      }
    }
}
/** Kawung, the fruits of the sugar palm cut across, laid end to end: what one sees is rings over rings. */
function fruits(g: CanvasRenderingContext2D, dot: Dab, wax: string, dye: string): void {
  for (let y = 0; y <= 160; y += 16) {
    const isOdd = (y / 16) % 2 > 0;
    for (let x = isOdd ? 0 : 16; x <= 128; x += 32)
      for (const s of [1, -1]) {
        g.fillStyle = wax;
        g.beginPath();
        g.ellipse(x + 8, y + 8 * s, 11, 4.8, (s * Math.PI) / 4, 0, 7);
        g.fill();
        g.fillStyle = dye;
        dot(x + 8, y + 8 * s, 1.4);
      }
    g.fillStyle = wax;
    for (let x = isOdd ? 16 : 0; x <= 128; x += 32) dot(x, y, 2.2);
  }
}
/** Mega mendung, the clouds of Cirebon: one inside the other, each a step deeper in the blue. */
function clouds(g: CanvasRenderingContext2D, dot: Dab): void {
  for (let y = 16, j = 0; y < 170; y += 30, j++)
    for (let x = j % 2 ? 0 : 34; x < 150; x += 68)
      ["#eef0ea", "#b9c9df", "#7f9cc9", "#4c6cab", "#2c4788"].forEach((c, i) => {
        g.fillStyle = c;
        for (const [dx, dy, r] of [
          [-17, 3, 9],
          [-6, -4, 13],
          [9, -1, 11],
          [21, 4, 8],
        ] as const)
          if (r > i * 2.2) dot(x + dx, y + dy, r - i * 2.2);
      });
}
export function batikPaint(kind: Batik): THREE.CanvasTexture {
  const [W, H] = [128, 160];
  const paint = (g: CanvasRenderingContext2D) => {
    const dye = DYES[kind];
    const fill = (c: string, y: number) => {
      g.fillStyle = c;
      g.fillRect(0, y, W, H - y);
    };
    const dot: Dab = (x, y, r) => {
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    fill(dye, 0);
    // Nothing is written on a fresh one yet.
    if (kind === "plain") return;
    // Where the wax was, the cloth stays as it was.
    g.fillStyle = "#e8d8b0";
    if (kind === "truntum") stars(dot);
    else if (kind === "indigo") clouds(g, dot);
    else fruits(g, dot, kind === "kawung" ? CREAM : tint(dye, 0.72), dye);
    fill("#3a2114", H - 14);
    g.fillStyle = CREAM;
    for (let x = 0; x < W; x += 16) {
      g.beginPath();
      g.moveTo(x, H);
      g.lineTo(x + 8, H - 12);
      g.lineTo(x + 16, H);
      g.fill();
    }
  };
  return picture(`batik|${kind}`, W, H, paint, true);
}
/** One cloth, hung by its top edge at the origin. */
export function cloth(paint: THREE.MeshToonMaterial): Kit {
  const m = new Kit();
  paint.side = THREE.DoubleSide;
  const f = (s: number, t: number): V3 => [
    (s - 0.5) * 0.8,
    -(1 - t) * 1.06,
    0.03 * Math.sin(s * 9) * (1 - t),
  ];
  curved(m, f, [isLean() ? 2 : 5, 1], 0, paint);
  return m;
}
/** Where on the line the cloth hangs that somebody dips. */
export const DIPPED: V3 = [0.9, 1.6, 0];
/** Two lengths of batik on a bamboo line, and room for a third. 3 wide, looks along +z. */
export function batikLine(): Kit {
  const m = new Kit();
  for (const s of [-1, 1])
    for (const z of [-0.16, 0.16])
      pole(
        m,
        [
          [s * 1.42, 0, z],
          [s * 1.4, 1.72, 0],
        ],
        0.032,
        0.026,
        BAMBOO_DARK,
        4,
      );
  pole(
    m,
    [
      [-1.52, 1.62, 0],
      [0, 1.58, 0],
      [1.52, 1.62, 0],
    ],
    0.026,
    0.026,
    BAMBOO,
    4,
  );
  (["kawung", "truntum"] as const).forEach((kind, i) => {
    const c = cloth(painted(batikPaint(kind)));
    c.position.set(-0.9 + i * 0.9, 1.6, 0);
    m.add(c);
  });
  return m;
}

/** Two vats of dye, and the pole one stirs with. */
export function vats(): Kit {
  const m = new Kit();
  for (const [x, z, r, c] of [
    [-0.16, -0.1, 0.27, INDIGO],
    [0.28, 0.22, 0.2, "#7a2f22"],
  ] as const) {
    const h = r * 1.55;
    m.cyl(r * 0.78, h, "#a8623e", [x, 0, z], r, 9);
    m.cyl(r * 1.06, 0.05, "#8f4f30", [x, h - 0.02, z], r * 1.06, 9);
    m.cyl(r * 0.88, 0.012, c, [x, h + 0.03, z], r * 0.88, 9);
  }
  turned(m.box([0.03, 0.62, 0.03], BAMBOO, [-0.1, 0.36, -0.12]), 0.2, 0, 0.45);
  return m;
}

/** How high over its post's foot a lantern's paper begins. */
export const PAPER_Y = 1.12;
/** The paper box of a damar kurung, on the lantern's own origin at its foot. */
export const paperBox = (): THREE.BufferGeometry =>
  new THREE.BoxGeometry(0.29, 0.36, 0.29).translate(0, 0.18, 0);
/** What is painted on its four sides: flat figures in clear colours, two rows to a side. */
export function kurung(isLit: boolean): THREE.CanvasTexture {
  return picture(`kurung|${isLit}`, 48, 60, (g) => {
    g.fillStyle = isLit ? "#ffdf94" : "#f7ecd0";
    g.fillRect(0, 0, 48, 60);
    const COLOURS = [HIBISCUS, "#1f7a43", "#24509c", "#e08a1c", "#8a3b8a"];
    for (let r = 0; r < 2; r++) {
      const y = 27 + r * 29;
      g.fillStyle = "#1f7a43";
      g.fillRect(2, y, 44, 1);
      for (let i = 0; i < 4; i++) {
        const x = 6 + i * 11;
        g.fillStyle = COLOURS[(i + r * 2) % 5]!;
        g.beginPath();
        for (const [dx, dy] of [
          [-3, 0],
          [3, 0],
          [1.5, -11],
          [-1.5, -11],
        ] as const)
          g.lineTo(x + dx, y + dy);
        g.fill();
        g.fillStyle = "#6b3a22";
        g.fillRect(x - 1.5, y - 15, 3, 4);
        g.fillStyle = COLOURS[(i + r + 3) % 5]!;
        g.fillRect(x - 5, y - 10, 10, 1);
      }
    }
    g.fillStyle = HIBISCUS;
    for (let x = 0; x < 48; x += 6) {
      g.fillRect(x, 0, 3, 3);
      g.fillRect(x, 29, 3, 2);
    }
  });
}
/** A damar kurung, the painted lantern of Gresik, on its post: all but the paper, which is lit by hand. */
export function damarKurung(): Kit {
  const m = new Kit();
  m.box([0.24, 0.1, 0.24], stone("#8b887f"));
  m.box([0.075, PAPER_Y - 0.1, 0.075], TEAK_DARK, [0, 0.08, 0]);
  const l = m.part([0, PAPER_Y - 0.02, 0]);
  l.box([0.36, 0.035, 0.36], RED);
  for (const x of isLean() ? [] : [-0.15, 0.15])
    for (const z of [-0.15, 0.15]) l.box([0.025, 0.4, 0.025], RED, [x, 0, z]);
  mesh(l, flare([0.42, 0.42], 0.38, [0.06, 0.06], 0.58), "#7a2a1e");
  return m;
}

/** Where the slit log hangs from. */
export const LOG: V3 = [0, 1.2, 0];
/** The kentongan's frame and its little roof. */
export function kentonganFrame(): Kit {
  const m = new Kit();
  for (const x of [-0.26, 0.26]) m.box([0.06, 1.3, 0.06], TEAK_DARK, [x, 0, 0]);
  m.box([0.66, 0.07, 0.08], TEAK_DARK, [0, 1.24, 0]);
  gable(m.part([0, 1.28, 0]), 0.84, 0.52, 0.2, thatch("#8f7a4e"), TEAK_DARK);
  return m;
}
/** The log itself, hung by its string at the origin. */
export function kentongan(): Kit {
  const m = new Kit();
  m.box([0.02, 0.18, 0.02], CREAM, [0, -0.17, 0]);
  m.cyl(0.115, 0.66, "#7a4e28", [0, -0.82, 0], 0.115, 8);
  m.cyl(0.118, 0.05, SOGA, [0, -0.2, 0], 0.09, 8);
  m.box([0.045, 0.46, 0.05], "#1d130c", [0, -0.73, 0.09]);
  return fused(m);
}

/** The map of the islands: a slanted board with the archipelago in gold, and a brass button. */
export function mapBoard(): Kit {
  const m = new Kit();
  for (const x of [-0.36, 0.36]) m.box([0.07, 0.62, 0.07], TEAK_DARK, [x, 0, -0.04]);
  const p = m.part([0, 0.62, 0]);
  p.rotation.x = -0.75;
  p.box([0.96, 0.6, 0.05], TEAK_DARK, [0, -0.24, -0.03]);
  const text = [
    ["NUSANTARA", 0.2, "#ffe28a"],
    [" ", 0.42, "#ffffff"],
    ["Sabang – Merauke", 0.15, "#f3ecd8"],
  ] as const;
  p.plane(0.88, 0.52, board(0.88, 0.52, text, "#1c5a6e", GOLD), [0, 0.06, 0.025]);
  // Sumatra, Java, Borneo, Sulawesi, Nusa Tenggara, Halmahera and Papua.
  const isles = [
    [-0.3, 0.09, 0.17, 0.035, -0.75],
    [-0.17, 0, 0.16, 0.022, -0.08],
    [-0.13, 0.1, 0.1, 0.09, 0],
    [0.02, 0.09, 0.05, 0.09, 0.3],
    [0.02, -0.02, 0.16, 0.016, 0],
    [0.14, 0.09, 0.03, 0.05, 0],
    [0.29, 0.06, 0.17, 0.07, -0.15],
  ] as const;
  for (const [x, y, w, h, a] of isles)
    mesh(p, new THREE.BoxGeometry(w, h, 0.012), GOLD, [x, y + h / 2, 0.032]).rotation.z = a;
  p.ball(0.04, "#d3a050", [0.38, -0.14, 0.03], [1, 1, 0.7]);
  metal(m, GOLD, "#d3a050");
  return m;
}

/** The scarecrow, `up` over the ground in its paddy: somebody's old shirt, or in winter a knitted jumper and a red hat. */
export function scarecrow(up: number, isCold: boolean): Kit {
  const m = new Kit();
  const [shirt, stripe] = isCold ? ["#33475f", "#f1ead8"] : ["#c94f3a", CREAM];
  m.box([0.05, 1.12 + up, 0.05], BAMBOO_DARK);
  const s = m.part([0, up, 0]);
  s.box([0.86, 0.05, 0.05], BAMBOO_DARK, [0, 0.74, 0]);
  s.box([0.36, 0.42, 0.16], shirt, [0, 0.44, 0]);
  for (const k of [-1, 1]) s.box([0.28, 0.12, 0.13], shirt, [k * 0.27, 0.68, 0]);
  for (const k of [-1, 0, 1]) s.box([0.365, 0.025, 0.165], stripe, [0, 0.62 + k * 0.1, 0]);
  s.ball(0.12, STRAW, [0, 0.97, 0]);
  for (const k of [-1, 1]) s.box([0.022, 0.03, 0.01], "#2a2420", [k * 0.045, 0.97, 0.115]);
  if (isCold) s.cyl(0.13, 0.34, HIBISCUS, [0, 1.03, 0], 0.01, 7);
  else s.cyl(0.27, 0.18, thatch(STRAW), [0, 1.03, 0], 0.01, 9);
  return m;
}

/** The kite's reel: a tin wound with line, on a stump. */
export function kiteReel(): Kit {
  const m = new Kit();
  m.cyl(0.17, 0.28, "#7a5a38", [0, 0, 0], 0.16, 8);
  turned(m.cyl(0.085, 0.2, CREAM, [0.1, 0.38, 0], 0.085, 7), 0, 0, Math.PI / 2);
  for (const x of [-0.12, 0.1])
    turned(m.cyl(0.1, 0.02, HIBISCUS, [x + 0.02, 0.38, 0], 0.1, 7), 0, 0, Math.PI / 2);
  return m;
}
/** A kite: the plain diamond of Java, the fish of Bali, or the one with a bow that hums. Its nose at +y, its bridle at the origin. */
export function kite(kind: number): Kit {
  const m = new Kit();
  const cut = (pts: readonly (readonly [number, number])[], c: string, z = 0) =>
    void cutout(m, pts, 0.014, c, [0, 0, z]);
  if (kind === 2) {
    // Bebean: a fish, mouth to the wind, black, white and red.
    cut(
      [
        [-0.34, -0.3],
        [0.34, -0.3],
        [0.52, 0.1],
        [0.2, 0.52],
        [-0.2, 0.52],
        [-0.52, 0.1],
      ],
      "#ffffff",
    );
    cut(
      [
        [-0.2, 0.3],
        [0.2, 0.3],
        [0.2, 0.52],
        [-0.2, 0.52],
      ],
      "#22222a",
      0.004,
    );
    cut(
      [
        [-0.18, -0.95],
        [0.18, -0.95],
        [0.34, -0.3],
        [-0.34, -0.3],
      ],
      HIBISCUS,
      0.004,
    );
    cut(
      [
        [-0.42, -1.3],
        [0.42, -1.3],
        [0.14, -0.9],
        [-0.14, -0.9],
      ],
      "#22222a",
    );
  } else {
    const [a, b] = kind === 3 ? ["#24509c", "#f2b632"] : [HIBISCUS, "#f7ecd0"];
    const [w, up, down] = kind === 3 ? [0.62, 0.38, 0.56] : [0.41, 0.38, 0.62];
    cut(
      [
        [0, -down],
        [w, 0],
        [0, up],
        [-w, 0],
      ],
      b,
    );
    cut(
      [
        [0, -down],
        [w, 0],
        [0, 0],
      ],
      a,
      0.004,
    );
    cut(
      [
        [0, 0],
        [0, up],
        [-w, 0],
      ],
      a,
      0.004,
    );
    if (kind === 3)
      pole(
        m,
        bend(
          [
            [-0.5, 0.3, 0.02],
            [0, 0.56, 0.02],
            [0.5, 0.3, 0.02],
          ],
          5,
        ),
        0.018,
        0.018,
        BAMBOO,
        3,
      );
    for (let i = 0; i < 5; i++)
      m.box([0.05, 0.16, 0.008], i % 2 ? a : b, [Math.sin(i * 1.3) * 0.05, -down - 0.2 - i * 0.17, 0]);
  }
  return m;
}

/** A bamboo torch, an obor, `h` high: the ember it keeps, and the flame it has after dark. */
export function obor(h: number): { model: Kit; flame: THREE.Mesh } {
  const model = new Kit();
  pole(
    model,
    [
      [0, 0, 0],
      [0, h, 0],
    ],
    0.035,
    0.045,
    BAMBOO_DARK,
    5,
  );
  lit(mesh(model, new THREE.IcosahedronGeometry(0.04, 0), "#3a2a1c", [0, h + 0.01, 0]), "#ffb468", {
    lamp: 4.4,
    reach: 4.8,
  });
  const flame = fireCard(0.2, 0.34, false);
  flame.position.set(0, h - 0.02, 0);
  model.add(flame);
  return { model, flame };
}

/** A thin cord through `pts`. */
export const wire = (m: Kit, pts: V3[]): void => void pole(m, pts, 0.008, 0.008, CREAM, 3);

/** Bulbs on a wire from `a` to `b`, sagging: what makes a yard into an evening. */
export function bulbs(m: Kit, a: V3, b: V3, n = 8): void {
  const at = (t: number): V3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t - 0.34 * Math.sin(t * Math.PI),
    a[2] + (b[2] - a[2]) * t,
  ];
  pole(
    m,
    Array.from({ length: 5 }, (_, i) => at(i / 4)),
    0.007,
    0.007,
    "#2b2433",
    3,
  );
  for (let i = 1; i < n; i++) {
    const [x, y, z] = at(i / n);
    // Bulbs are for the eye; every fourth is enough to light the yard.
    lit(
      mesh(m, new THREE.OctahedronGeometry(0.045), "#f3ead0", [x, y - 0.05, z]),
      "#ffd98a",
      i % 4 === 2 && { lamp: 3.4, reach: 3.6 },
    );
  }
}

/** Winter at the warung: a gas heater with its glowing hat. */
export function heater(): Kit {
  const m = new Kit();
  m.cyl(0.19, 0.34, STEEL, [0, 0, 0], 0.17);
  m.box([0.06, 1.1, 0.06], "#9aa0aa", [0, 0.34, 0]);
  const hot = m.cyl(0.1, 0.16, glow("#ff7a35"), [0, 1.36, 0], 0.12);
  Object.assign(hot.userData, { lamp: 3.4, reach: 3.8 });
  m.cyl(0.36, 0.1, STEEL, [0, 1.52, 0], 0.08, 10);
  return m;
}
/** A snowman in a caping, with a scarf of batik. */
export function orangSalju(): Kit {
  const m = new Kit();
  const SNOW = "#f4f8fc";
  m.ball(0.27, SNOW, [0, 0.22, 0]);
  m.ball(0.19, SNOW, [0, 0.58, 0]);
  m.ball(0.14, SNOW, [0, 0.86, 0]);
  m.cyl(0.155, 0.07, SOGA, [0, 0.7, 0], 0.15);
  m.box([0.08, 0.24, 0.03], SOGA, [0.08, 0.5, 0.17]).rotation.z = 0.12;
  for (const x of [-0.05, 0.05]) m.box([0.03, 0.03, 0.02], "#22222a", [x, 0.88, 0.125]);
  turned(m.cyl(0.02, 0.12, "#f08a24", [0, 0.86, 0.12], 0.004), Math.PI / 2, 0, 0);
  m.cyl(0.3, 0.19, thatch(STRAW), [0, 0.95, 0], 0.01, 9);
  for (const s of [-1, 1])
    pole(
      m,
      [
        [s * 0.17, 0.6, 0],
        [s * 0.42, 0.78, 0.05],
      ],
      0.014,
      0.01,
      TEAK_DARK,
      3,
    );
  return m;
}
