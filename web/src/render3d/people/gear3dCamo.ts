/**
 * Arsenalet's camouflage in 3D (`core/src/locker.ts`): blotches of cloth laid over the whole of somebody, shirt, sleeves
 * and trousers, in the colours of its 2D twin (`art/arsenalet-wear.ts`), two hats and war paint. Loaded by `gear3d.ts`.
 */
import { CAMO_BASE } from "@tokenmaxxing/core/locker.ts";
import { CAMO } from "../../art/arsenalet-wear.ts";
import { type Model, seeded } from "../kit/kit.ts";
import { armBand, type BodyCtx, grid, roll } from "./gear3dBody.ts";
import { EYE_Y } from "./gear3dHead.ts";
import { addGear, outfitsFrom } from "./gearModels.ts";
import { isVox, Vx, vpart } from "./voxgear.ts";

const CORNER = 0.004;
/** How far a blotch stands off the cloth, in cubes: enough to be drawn over it, not to be seen from the side. */
const PROUD = 0.12;

/** Blotches of `colors` over a `w` by `h` face, whole cubes across: `put` lays one down by its corner and size. */
function blotch(
  seed: number,
  w: number,
  h: number,
  n: number,
  colors: readonly string[],
  put: (x: number, y: number, bw: number, bh: number, color: string) => void,
): void {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const bw = 1 + Math.floor(rnd() * 2.4);
    const bh = 1 + Math.floor(rnd() * 1.7);
    const x = Math.floor(rnd() * (w - bw + 1));
    // One after the other up the cloth, or they would all lie in a heap and leave the rest bare.
    const y = Math.min(h - bh, Math.floor(((i + rnd() * 0.8) / n) * h));
    put(x, y, bw, bh, colors[i % colors.length]!);
  }
}

function camouflage(n: number): (c: BodyCtx) => void {
  const { dark, blotches } = CAMO[n]!;
  return (c) => {
    const v = grid(c);
    const seed = 31 + n * 17;
    blotch(seed, 7, 7, 9, blotches, (x, y, w, h, color) => v.b(x - 3.5, y + 0.7, 2, w, h, PROUD, color));
    blotch(seed + 1, 7, 7, 9, blotches, (x, y, w, h, color) =>
      v.b(x - 3.5, y + 0.7, -2 - PROUD, w, h, PROUD, color),
    );
    for (const s of [-1, 1])
      blotch(seed + 2 + s, 4, 7, 5, blotches, (z, y, d, h, color) =>
        v.b(s > 0 ? 3.5 : -3.5 - PROUD, y + 0.7, z - 2, PROUD, h, d, color),
      );
    // Webbing: a belt with two pouches, and a collar turned up.
    v.b(-3.7, 0, -2.2, 7.4, 0.8, 4.4, dark);
    for (const x of [-3, 1.4]) v.b(x, -0.4, 2.2, 1.6, 1.6, 0.6, dark);
    roll(c, dark, 0.8, 0.25);
    // Long sleeves, to the gloves.
    armBand(c, c.main, -5.6, 3, 0.04);
    armBand(c, dark, -6, 0.6, 0.12);
    armBand(c, dark, -8.05, 2, 0.05);
    c.arms.forEach((arm, i) => {
      const a = new Vx(vpart(arm));
      const r = 1.04;
      blotch(seed + 7 + i, 2, 5, 3, blotches, (x, y, w, h, color) => {
        const wide = Math.min(w, 2);
        a.b(x - 1, y - 5.4, r, wide, h, PROUD, color);
        a.b(x - 1, y - 5, -r - PROUD, wide, h, PROUD, color);
      });
      blotch(seed + 11 + i, 2, 5, 3, blotches, (z, y, d, h, color) => {
        const out = i ? r : -r - PROUD;
        a.b(out, y - 5.2, z - 1, PROUD, h, Math.min(d, 2), color);
      });
    });
  };
}

const GREEN = CAMO[0]!;
const [LEAF_DARK, EARTH, LEAF_LIGHT] = GREEN.blotches as [string, string, string];

/** A wide soft brim that dips at the front, a low crown with a cloth band, two leaves stuck in it. */
function boonie(m: Model): void {
  const vox = isVox(m);
  const top = vox ? 0.33 : 0.25;
  const w = vox ? 0.5 : 0.46;
  m.box([w, 0.13, w], GREEN.main, [0, top, 0], CORNER);
  m.box([w - 0.08, 0.03, w - 0.08], GREEN.dark, [0, top + 0.075, 0], CORNER);
  m.box([w + 0.015, 0.035, w + 0.015], GREEN.dark, [0, top - 0.04, 0], CORNER);
  const y = top - 0.075;
  m.box([w + 0.26, 0.022, w + 0.18], GREEN.main, [0, y, 0], CORNER);
  m.box([w + 0.18, 0.022, w + 0.26], GREEN.main, [0, y, 0], CORNER);
  for (const [x, z, bw, bd, color] of [
    [-0.22, 0.24, 0.16, 0.1, LEAF_DARK],
    [0.2, 0.22, 0.12, 0.14, EARTH],
    [-0.02, 0.3, 0.12, 0.07, LEAF_LIGHT],
    [0.27, -0.12, 0.1, 0.18, LEAF_DARK],
    [-0.28, -0.1, 0.1, 0.16, LEAF_LIGHT],
    [0.04, -0.29, 0.2, 0.08, EARTH],
  ] as const)
    m.box([bw, 0.008, bd], color, [x, y + 0.014, z], 0.002);
  for (const [x, z, bw, bd, color] of [
    [-0.09, 0.05, 0.14, 0.12, LEAF_DARK],
    [0.1, -0.07, 0.12, 0.14, EARTH],
  ] as const)
    m.box([bw, 0.008, bd], color, [x, top + 0.092, z], 0.002);
  for (const [dx, lean] of [
    [0, 0.5],
    [0.045, 0.95],
  ] as const) {
    const leaf = m.box(
      [0.035, 0.12, 0.02],
      LEAF_LIGHT,
      [-w / 2 - 0.012 - dx * 0.4, top + 0.05, 0.05 + dx],
      0.002,
    );
    leaf.rotation.z = lean;
  }
}

/** A cloth-covered shell with a rim, low at the back, and goggles pushed up on its brow. */
function helmet(m: Model): void {
  const vox = isVox(m);
  const top = vox ? 0.33 : 0.25;
  const w = vox ? 0.58 : 0.55;
  m.box([w, 0.17, w], GREEN.main, [0, top - 0.02, 0], CORNER);
  m.box([w - 0.1, 0.05, w - 0.1], GREEN.main, [0, top + 0.09, 0], CORNER);
  m.box([w + 0.03, 0.03, w + 0.03], GREEN.dark, [0, top - 0.105, 0], CORNER);
  // Down over the ears and the neck, open in front.
  for (const s of [-1, 1]) m.box([0.05, 0.14, 0.34], GREEN.main, [s * (w / 2), top - 0.17, -0.09], CORNER);
  m.box([w, 0.14, 0.05], GREEN.main, [0, top - 0.17, -w / 2], CORNER);
  for (const [x, y, bw, bh, color] of [
    [-0.18, 0.03, 0.14, 0.07, LEAF_DARK],
    [0.17, 0.04, 0.12, 0.06, EARTH],
    [0.02, -0.06, 0.16, 0.04, LEAF_LIGHT],
  ] as const) {
    m.box([bw, bh, 0.008], color, [x, top + y, w / 2 + 0.003], 0.002);
    m.box([bw, bh, 0.008], color, [-x, top + y - 0.02, -w / 2 - 0.003], 0.002);
    for (const s of [-1, 1]) m.box([0.008, bh, bw], color, [s * (w / 2 + 0.003), top + y - 0.01, x], 0.002);
  }
  m.box([w + 0.02, 0.035, w + 0.02], "#23262e", [0, top + 0.01, 0], CORNER);
  m.box([0.36, 0.1, 0.05], "#23262e", [0, top + 0.01, w / 2 + 0.02], 0.01);
  for (const s of [-1, 1]) {
    m.box([0.14, 0.066, 0.02], "#e8a23c", [s * 0.085, top + 0.01, w / 2 + 0.042], 0.006);
    m.box([0.05, 0.014, 0.022], "#fff0c4", [s * 0.085 - 0.025, top + 0.026, w / 2 + 0.043], 0.002);
  }
}

/** Two stripes on each cheek, right under the eyes. */
function warPaint(m: Model): void {
  const z = isVox(m) ? 0.244 : 0.236;
  for (const s of [-1, 1]) {
    m.box([0.1, 0.02, 0.012], LEAF_DARK, [s * 0.1, EYE_Y - 0.052, z], 0.001);
    m.box([0.084, 0.018, 0.012], GREEN.main, [s * 0.1, EYE_Y - 0.08, z], 0.001);
  }
}

addGear(
  outfitsFrom(
    CAMO_BASE,
    Object.fromEntries(Object.keys(CAMO).map((n) => [Number(n), camouflage(Number(n))])),
  ),
);
addGear({
  [`hat.${CAMO_BASE}`]: { coversHair: true, build: boonie },
  [`hat.${CAMO_BASE + 1}`]: { coversHair: true, build: helmet },
  [`glasses.${CAMO_BASE}`]: warPaint,
});
