/**
 * The town hall: red brick and sandstone under a slate roof, stepped gables at either end and over the council's
 * windows, and over the door the tower, with a clock on each side, the bells in an open lantern and a copper spire.
 * Nine tiles by five; its origin is on the ground at the middle of its front, looking along +z.
 */
import { clad } from "../kit/cladding.ts";
import { Model, tint } from "../kit/kit.ts";
import { bell, dannebrog, duck } from "./oldtown3d-bits.ts";
import { clockFace } from "./oldtown3d-clocks.ts";
import { gableTop } from "./oldtown3d-houses.ts";
import {
  arch,
  archTop,
  bead,
  block,
  COPPER,
  full,
  GOLD,
  IRON,
  LIT,
  lettering,
  SANDSTONE,
  SLATE,
  STONE,
  STONE_LIGHT,
  saddle,
  slab,
  spike,
  trim,
  trimSlab,
  WHITE,
  walls,
  whoIsHome,
  windowAt,
} from "./oldtown3d-kit.ts";

const BRICK = "#ab4a38";

export interface TownHall {
  model: Model;
  /** Each hangs from its own origin, and swings about its x axis. The first is the big one. */
  bells: readonly Model[];
  /** Comes out along its own z, from inside the tower (`DUCK_IN`) to its ledge (`DUCK_OUT`). */
  duck: Model;
}
export const DUCK_IN = -0.5;
export const DUCK_OUT = 0.2;

export function townHall(): TownHall {
  const m = new Model();
  m.name = "building:town-hall";
  whoIsHome(1588, 3);
  const brick = clad(BRICK, "brick");
  const sand = clad(SANDSTONE, "stone");
  const [half, front, back, eave, rise] = [4.36, -0.42, -4.85, 3.14, 2.05];
  const mid = (front + back) / 2;
  walls(
    m,
    -half + 0.1,
    half - 0.1,
    [
      [back, 0],
      [front, 0],
      [front, eave],
      [mid, eave + rise - 0.2],
      [back, eave],
    ],
    brick,
  );
  block(m, half * 2 + 0.08, 0.34, 4.55, clad(STONE, "stone"), 0, 0, mid);
  for (const [y, h] of [
    [1.62, 0.1],
    [eave - 0.16, 0.14],
  ] as const)
    trim(m, half * 2 - 0.12, h, 0.1, sand, 0, y, front + 0.02);
  saddle(m, {
    x0: -half + 0.2,
    x1: half - 0.2,
    front: front + 0.2,
    back: back - 0.2,
    eave: eave - 0.04,
    rise,
    color: SLATE,
  });

  if (full())
    for (let i = 0; i < 26; i++)
      if (Math.abs(i - 12.5) > 3) block(m, 0.12, 0.14, 0.1, sand, -4.1 + i * 0.328, eave - 0.3, front + 0.03);

  // The stepped gables at the ends.
  const end = (s: number) => {
    const g = m.part([s * (half - 0.09), 0, mid], (s * Math.PI) / 2);
    const w = (front - back) / 2 + 0.04;
    const top = gableTop("crow", w, eave - 0.1, rise + 0.42, 6);
    slab(g, [[-w, 0], [w, 0], ...top], 0.18, brick, [0, 0, -0.09]);
    for (let i = 0; i < 6; i++) {
      const x0 = w - (i / 6) * (w - 0.24);
      const x1 = w - ((i + 1) / 6) * (w - 0.24);
      const y = eave - 0.1 + ((i + 1) / 6) * (rise + 0.42);
      if (i < 5)
        for (const k of [-1, 1]) block(g, x0 - x1 + 0.07, 0.07, 0.28, sand, (k * (x0 + x1)) / 2, y - 0.02, 0);
    }
    block(g, 0.6, 0.08, 0.28, sand, 0, eave + rise + 0.31, 0);
    spike(g, 0.2, 0.34, sand, 0, eave + rise + 0.38, 0);
    for (const y of [1.62, eave - 0.16]) trim(g, w * 2, 0.1, 0.05, sand, 0, y, 0.1);
    for (const x of [-1.3, 0, 1.3]) {
      windowAt(g, x, 0.62, 0.09, { w: 0.4, h: 0.72, bars: [2, 3], frame: SANDSTONE });
      windowAt(g, x, 1.88, 0.09, { round: true, w: 0.44, h: 0.76, bars: [2, 3], frame: SANDSTONE });
    }
    for (const x of [-0.6, 0.6])
      windowAt(g, x, 3.4, 0.09, { round: true, w: 0.34, h: 0.62, frame: SANDSTONE });
    windowAt(g, 0, 4.32, 0.09, { round: true, w: 0.3, h: 0.44, frame: SANDSTONE, sill: false });
  };
  end(1);
  end(-1);

  // The council's windows, under a gable a side.
  for (const s of [-1, 1]) {
    const x = s * 2.7;
    const g = m.part([x, 0, front]);
    const w = 1.12;
    const top = gableTop("steps", w, eave - 0.1, 1.42, 4);
    slab(g, [[-w, 0], [w, 0], ...top], 0.2, brick, [0, 0, -0.06]);
    walls(
      g.part([0, 0, 0], -Math.PI / 2),
      -1.9,
      0,
      [
        [-w + 0.14, eave - 0.3],
        [w - 0.14, eave - 0.3],
        [w - 0.14, eave],
        [0, eave + 0.98],
        [-w + 0.14, eave],
      ],
      brick,
    );
    saddle(g.part([0, 0, 0], Math.PI / 2), {
      x0: 0.04,
      x1: 2.0,
      front: w - 0.02,
      back: -w + 0.02,
      eave: eave - 0.06,
      rise: 1.14,
      color: SLATE,
    });
    for (let i = 0; i < 4; i++) {
      const x0 = w - (i / 4) * (w - 0.24);
      const x1 = w - ((i + 1) / 4) * (w - 0.24);
      const y = eave - 0.1 + ((i + 1) / 4) * 1.42;
      if (i < 3)
        for (const k of [-1, 1])
          block(g, x0 - x1 + 0.06, 0.06, 0.28, sand, (k * (x0 + x1)) / 2, y - 0.02, 0.04);
    }
    block(g, 0.58, 0.07, 0.28, sand, 0, eave + 1.29, 0.04);
    bead(g, 0.09, GOLD, 0, eave + 1.46, 0.04);
    for (const [y, h] of [
      [1.62, 0.1],
      [eave - 0.16, 0.14],
    ] as const)
      trim(g, w * 2 + 0.02, h, 0.07, sand, 0, y, 0.15);
    for (const k of [-1, 1]) {
      windowAt(g, k * 0.52, 0.64, 0.14, { w: 0.5, h: 0.76, bars: [2, 3], frame: SANDSTONE });
      windowAt(g, k * 0.52, 1.86, 0.14, {
        round: true,
        w: 0.54,
        h: 0.86,
        bars: [3, 3],
        frame: SANDSTONE,
        lit: LIT,
      });
    }
    windowAt(g, 0, 3.3, 0.14, { round: true, w: 0.42, h: 0.6, frame: SANDSTONE });
  }

  // The tower.
  const t = m.part([0, 0, front - 0.72]);
  const [w, body] = [1.06, 5.85];
  block(t, w * 2, body, w * 2, brick);
  // Sandstone at its corners, long and short by turns.
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      if (!full()) t.box([0.22, body - 0.34, 0.22], sand, [a * (w - 0.1), 0.34, b * (w - 0.1)], 0);
      else
        for (let i = 0; i < 14; i++) {
          const [long, short] = [0.13, 0.08];
          const [dx, dz] = i % 2 ? [short, long] : [long, short];
          block(t, 0.04 + dx * 2, 0.2, 0.04 + dz * 2, sand, a * (w - dx), 0.34 + i * 0.4, b * (w - dz));
        }
    }
  for (const y of [1.62, 3.24, 4.42]) block(t, w * 2 + 0.1, 0.1, w * 2 + 0.1, sand, 0, y, 0);
  block(t, w * 2 + 0.26, 0.14, w * 2 + 0.26, sand, 0, body, 0);
  block(t, w * 2 + 0.36, 0.08, w * 2 + 0.36, clad(COPPER, "stone"), 0, body + 0.14, 0);
  for (let k = 0; k < 4; k++) {
    const f = t.part([0, 0, 0], (k * Math.PI) / 2);
    trim(f, 1.42, 1.3, 0.05, sand, 0, 4.52, w + 0.005);
    clockFace(f, 0.6, [0, 5.17, w + 0.02], "#fbf3df", GOLD);
    if (k !== 2)
      windowAt(f, 0, 3.44, w + 0.01, {
        round: true,
        w: 0.4,
        h: 0.74,
        bars: [2, 3],
        frame: SANDSTONE,
        lit: LIT,
      });
  }
  // The bells, where one can see them swing.
  const b = t.part([0, body + 0.22, 0]);
  const r = 0.82;
  block(b, r * 2 + 0.06, 0.26, r * 2 + 0.06, clad(COPPER, "stone"));
  for (const a of [-1, 1])
    for (const c of [-1, 1]) block(b, 0.17, 0.96, 0.17, sand, a * (r - 0.08), 0.26, c * (r - 0.08));
  for (let k = 0; k < 4; k++) {
    const f = b.part([0, 0.26, 0], (k * Math.PI) / 2);
    slab(
      f,
      [[-r + 0.1, 0.98], [-r + 0.1, 0.5], ...archTop(1.16, 0.86).reverse(), [r - 0.1, 0.5], [r - 0.1, 0.98]],
      0.09,
      sand,
      [0, 0, r - 0.13],
    );
  }
  const bells = (
    [
      [0, 1.2, 0, 0.72, "#c9963e"],
      [-0.42, 1.16, 0.34, 0.3, "#d9a94e"],
      [0.42, 1.16, 0.34, 0.26, "#d9a94e"],
    ] as const
  ).map(([x, y, z, s, c]) => {
    const one = bell(s, c);
    one.position.set(x, y, z);
    // Each swings as one piece.
    one.userData.rigid = true;
    b.add(one);
    return one;
  });
  block(b, r * 2 + 0.3, 0.1, r * 2 + 0.3, sand, 0, 1.22, 0);
  // The spire: a skirt, a small lantern, and the long point with the town's bolt on it.
  const green = clad(COPPER, "clap");
  spike(b, r * 2 + 0.42, 0.62, green, 0, 1.32, 0, 4, 0.98);
  spike(b, 0.98, 0.34, clad(tint(COPPER, 0.12), "stone"), 0, 1.94, 0, 8, 0.86);
  for (let i = 0; i < 8 && full(); i++) {
    const a = (i / 8) * Math.PI * 2;
    b.cyl(0.035, 0.36, tint(COPPER, -0.2), [Math.sin(a) * 0.34, 2.24, Math.cos(a) * 0.34], 0.035, 5);
  }
  b.cyl(0.18, 0.36, "#3a5a52", [0, 2.24, 0], 0.18, 8);
  spike(b, 0.98, 0.26, green, 0, 2.58, 0, 8, 0.46);
  spike(b, 0.46, 1.62, green, 0, 2.84, 0, 8, 0.03);
  b.ball(0.1, GOLD, [0, 4.42, 0], [1, 1, 1], 10);
  block(b, 0.03, 0.5, 0.03, GOLD, 0, 4.46, 0);
  slab(
    b,
    [
      [0.06, 0.38],
      [-0.12, 0.16],
      [-0.01, 0.16],
      [-0.07, 0],
      [0.13, 0.23],
      [0.01, 0.23],
      [0.06, 0.38],
    ],
    0.03,
    GOLD,
    [0, 4.92, -0.015],
  );

  // The duck's ledge and its doorway. It comes out on the hour.
  const d = t.part([0, 4.08, w + 0.02]);
  d.box([0.86, 0.08, 0.4], sand, [0, 0.1, 0.16], 0);
  slab(d, arch(0.4, 0.4), 0, "#33261f", [0, 0.18, 0.005]);
  const own = duck();
  own.name = "duck";
  own.scale.setScalar(0.9);
  own.position.set(0, 0.18, DUCK_IN);
  own.userData.rigid = true;
  d.add(own);

  // The way in: a wide flight, a sandstone portal, the balcony the mayor never uses, and the flags.
  const p = m.part([0, 0, front + 0.35]);
  for (let i = 0; i < 3; i++)
    block(p, 2.5 - i * 0.24, 0.34 - i * 0.11, 0.26, clad(STONE_LIGHT, "stone"), 0, 0, 0.12 + i * 0.13);
  trimSlab(p, arch(1.42, 1.62), 0.12, sand, [0, 0.3, -0.04]);
  trimSlab(p, arch(1.06, 1.4), 0.04, clad("#3d6353", "boards"), [0, 0.3, 0.07]);
  block(p, 0.03, 1.36, 0.03, "#22382f", 0, 0.3, 0.11);
  for (const s of [-1, 1]) {
    bead(p, 0.035, GOLD, s * 0.09, 0.9, 0.13);
    for (const y of [0.52, 1.02]) block(p, 0.36, 0.05, 0.02, IRON, s * 0.3, y, 0.115);
    p.cyl(0.09, 1.36, sand, [s * 0.86, 0.3, 0.12], 0.075, 9);
    block(p, 0.26, 0.09, 0.26, sand, s * 0.86, 1.66, 0.12);
  }
  block(p, 2.2, 0.12, 0.56, sand, 0, 1.92, 0.16);
  for (let i = 0; i < 9 && full(); i++) block(p, 0.07, 0.24, 0.07, sand, -0.96 + i * 0.24, 2.04, 0.38);
  block(p, 2.2, 0.06, 0.12, sand, 0, 2.27, 0.38);
  lettering(p, "RAADHUS", 1.3, 0.2, [0, 1.985, 0.447], "#e3d3ae", "#7a2f25", false);
  for (const s of [-1, 1]) {
    const pole = p.part([s * 0.96, 2.2, 0.36]);
    pole.rotation.set(0.72, 0, -s * 0.3);
    block(pole, 0.035, 1.25, 0.035, WHITE);
    bead(pole, 0.05, GOLD, 0, 1.27, 0);
    const f = dannebrog(p, 0.74, s * 0.96 + s * 0.27, 2.78, 0.98, 0.25);
    f.rotation.z = -0.24;
  }
  return { model: m, bells, duck: own };
}
