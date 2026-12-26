/**
 * What holds the old town together: the north wall with its walk, two round corner towers, Nørreport (a brick gate tower
 * with bands of chalk), Østerport (two stumps and an arch, low, for it stands on the camera's side) and the rooms over
 * Munkeporten. In tiles, as `old-town.ts` has them.
 */
import { CORNER_TOWERS, GATES, PASSAGE } from "@tokenmaxxing/core/old-town.ts";
import { clad } from "../kit/cladding.ts";
import { Model } from "../kit/kit.ts";
import { dannebrog, ivy } from "./oldtown3d-bits.ts";
import { gableTop } from "./oldtown3d-houses.ts";
import {
  archTop,
  BROWN,
  block,
  drum,
  full,
  GOLD,
  IRON,
  lettering,
  ORANGE,
  type Outline,
  type Paint,
  RED,
  STONE_LIGHT,
  saddle,
  slab,
  spike,
  trim,
  WHITE,
  WOOD,
  WOOD_DARK,
  wallLantern,
  walls,
  whoIsHome,
  windowAt,
} from "./oldtown3d-kit.ts";

const BRICK = "#a94a38";
const CHALK = "#ecdfc4";
const stone = () => clad("#aca294", "rock");

/** The outline of a wall with a round-headed way through its foot. */
const gateway = (half: number, top: Outline, w: number, h: number): Outline => {
  const hole = archTop(w, h, 9).reverse();
  return [[-half, 0], [-w / 2, 0], ...hole, [w / 2, 0], [half, 0], ...top];
};

/** The ring of stones over a round-headed way `w` wide and `h` high, `deep` thick, its back at `z`. */
function voussoirs(m: Model, w: number, h: number, band: number, deep: number, p: Paint, z: number): void {
  const [inner, outer] = [archTop(w, h, 9), archTop(w + band * 2, h + band, 9)];
  slab(m, [...outer, ...inner.reverse()], full() ? deep : 0, p, [0, 0, full() ? z : z + deep]);
  if (!full()) return;
  for (let i = 1; i < 9; i++) {
    const a = (i / 9) * Math.PI;
    const r = w / 2 + band / 2;
    const joint = m.part([Math.cos(a) * r, h - w / 2 + Math.sin(a) * r, z + deep]);
    joint.rotation.z = a - Math.PI / 2;
    block(joint, 0.022, band, 0.006, "#8f8574", 0, -band / 2, 0);
  }
}

/** A run of the standing wall along x, from x0 to x1, its middle at z = 0; its walk is on the +z side. */
function run(m: Model, x0: number, x1: number, covered: boolean): void {
  const long = x1 - x0;
  const mid = (x0 + x1) / 2;
  block(m, long, 1.55, 0.66, stone(), mid, 0, 0);
  block(m, long, 0.09, 0.78, clad(STONE_LIGHT, "stone"), mid, 1.55, 0);
  // Its teeth.
  const n = Math.round(long / (full() ? 0.86 : 1.3));
  for (let i = 0; i < n; i++)
    m.box(
      [full() ? 0.5 : 0.76, 0.42, 0.24],
      clad(BRICK, "brick"),
      [x0 + ((i + 0.5) / n) * long, 1.64, -0.22],
      0,
    );
  if (!covered) return;
  // The walk: planks on brackets, a rail, and a roof of its own.
  block(m, long, 0.07, 0.5, clad(WOOD, "boards"), mid, 1.5, 0.52);
  const posts = Math.round(long / 1.05);
  for (let i = 0; i <= posts; i++) {
    const x = x0 + 0.06 + (i / posts) * (long - 0.12);
    block(m, 0.08, 1.12, 0.08, WOOD_DARK, x, 1.52, 0.7);
    const b = m.part([x, 1.5, 0.36]);
    b.rotation.x = -0.75;
    block(b, 0.07, 0.5, 0.07, WOOD_DARK, 0, -0.5, 0);
  }
  for (const y of [1.78, 1.98]) block(m, long, 0.045, 0.045, WOOD_DARK, mid, y, 0.72);
  block(m, long, 0.08, 0.08, WOOD_DARK, mid, 2.56, 0.7);
  saddle(m, {
    x0,
    x1,
    front: 0.92,
    back: -0.46,
    eave: 2.56,
    rise: 0.5,
    color: "#7f6f5f",
    stuff: "boards",
    dip: [0, 0.03, 0],
    thick: 0.06,
  });
}

/** A round tower on the wall's corner, under a pointed roof. */
function roundTower(r: number, h: number, roof: number, color: string = BROWN): Model {
  const m = new Model();
  const s = 9;
  drum(m, r * 1.1, 0.34, stone(), 0, 0, 0, r * 1.03, s);
  drum(m, r, h, stone(), 0, 0, 0, r * 0.95, s);
  drum(m, r * 1.0, 0.18, clad(STONE_LIGHT, "stone"), 0, h - 0.2, 0, r * 1.15, s);
  drum(m, r * 1.15, 0.3, clad(BRICK, "brick"), 0, h - 0.02, 0, r * 1.15, s);
  spike(m, r * 2.7, roof, clad(color, "tile"), 0, h + 0.26, 0, 9, 0.02);
  m.ball(0.06, GOLD, [0, h + 0.28 + roof, 0], [1, 1, 1], 8);
  for (const a of [0.2, 1.4]) {
    const w = m.part([Math.sin(a) * r * 0.97, 0, Math.cos(a) * r * 0.97], a);
    block(w, 0.13, 0.5, 0.05, "#2b2730", 0, h * 0.55, 0);
    block(w, 0.24, 0.06, 0.08, clad(STONE_LIGHT, "stone"), 0, h * 0.55 - 0.05, 0);
  }
  return m;
}

/** Nørreport, four tiles wide on (7..10, -15): two of them open under the arch. */
function northGate(): Model {
  const m = new Model();
  const [half, deep, eave, rise] = [1.98, 1.5, 3.05, 1.9];
  const brick = clad(BRICK, "brick");
  for (const s of [1, -1]) {
    const f = m.part([0, 0, 0], s > 0 ? 0 : Math.PI);
    const top = gableTop("crow", half, eave, rise, 6);
    slab(f, gateway(half, top, 2.06, 2.3), 0.3, brick, [0, 0, deep / 2 - 0.3]);
    // Stripes of chalk, as on Mølleporten in Stege.
    for (const y of [2.62, 3.05, 3.68, 4.31]) {
      const w = y < eave ? half : half - (Math.floor(((y - eave) / rise) * 6) / 6) * (half - 0.24);
      trim(f, w * 2 - 0.02, 0.13, 0.02, CHALK, 0, y, deep / 2 + 0.003);
    }
    for (const k of [-1, 1])
      for (const y of [0.7, 1.35])
        trim(f, half - 1.05, 0.13, 0.02, CHALK, k * (half + 1.05) * 0.5, y, deep / 2 + 0.003);
    for (let i = 0; i < 6; i++) {
      const x0 = half - (i / 6) * (half - 0.24);
      const x1 = half - ((i + 1) / 6) * (half - 0.24);
      const y = eave + ((i + 1) / 6) * rise;
      if (i < 5)
        for (const k of [-1, 1])
          block(
            f,
            x0 - x1 + 0.06,
            0.07,
            0.36,
            clad(STONE_LIGHT, "stone"),
            (k * (x0 + x1)) / 2,
            y - 0.02,
            deep / 2 - 0.15,
          );
    }
    block(f, 0.6, 0.08, 0.36, clad(STONE_LIGHT, "stone"), 0, eave + rise - 0.01, deep / 2 - 0.15);
    // Its ring of voussoirs, the grille drawn up, and the arrow slits it never needed.
    voussoirs(f, 2.06, 2.3, 0.24, 0.05, clad(STONE_LIGHT, "stone"), deep / 2);
    for (let i = 0; i < 7; i++)
      block(f, 0.045, 0.5, 0.045, IRON, -0.72 + i * 0.24, 1.72 + Math.abs(i - 3) * -0.02, 0.1);
    for (const x of [-0.62, 0.62])
      windowAt(f, x, 3.12, deep / 2 + 0.01, { round: true, w: 0.26, h: 0.46, sill: false });
    windowAt(f, 0, 3.86, deep / 2 + 0.01, { round: true, w: 0.36, h: 0.56, sill: false });
    wallLantern(f, -1.42, 1.62, deep / 2 + 0.02);
    wallLantern(f, 1.42, 1.62, deep / 2 + 0.02);
    lettering(f, "NØRREPORT", 1.5, 0.27, [0, 2.72, deep / 2 + 0.03], CHALK, "#7a2f25", false);
  }
  walls(
    m,
    -half,
    half,
    [
      [-deep / 2 + 0.1, 2.3],
      [deep / 2 - 0.1, 2.3],
      [deep / 2 - 0.1, eave],
      [-deep / 2 + 0.1, eave],
    ],
    brick,
  );
  for (const s of [-1, 1]) block(m, half - 1.03, 2.32, deep - 0.2, brick, (s * (half + 1.03)) / 2, 0, 0);
  saddle(m.part([0, 0, 0], Math.PI / 2), {
    x0: -deep / 2 + 0.24,
    x1: deep / 2 - 0.24,
    front: half - 0.02,
    back: -half + 0.02,
    eave: eave - 0.04,
    rise: rise - 0.24,
    color: RED,
  });
  return m;
}

/** Østerport, on (38, 7..10), looking east: two stumps of tower and what is left of the arch. */
function eastGate(): Model {
  const m = new Model();
  for (const s of [-1, 1]) {
    const t = roundTower(0.56, 2.0, 0.95, RED);
    t.position.set(s * 1.5, 0, 0);
    m.add(t);
  }
  slab(
    m,
    gateway(
      1.24,
      [
        [1.24, 2.5],
        [0.62, 2.5],
        [0.62, 2.72],
        [0.2, 2.72],
        [0.2, 2.5],
        [-0.2, 2.5],
        [-0.2, 2.72],
        [-0.62, 2.72],
        [-0.62, 2.5],
        [-1.24, 2.5],
      ],
      2.0,
      2.2,
    ),
    0.44,
    stone(),
    [0, 0, -0.22],
  );
  for (const s of [-1, 1]) {
    const f = m.part([0, 0, 0], s > 0 ? 0 : Math.PI);
    // The town's arms: a key and a bolt, on a shield.
    slab(
      f,
      [
        [-0.24, 0.5],
        [-0.24, 0.16],
        [0, -0.06],
        [0.24, 0.16],
        [0.24, 0.5],
      ],
      0.05,
      "#c8232c",
      [0, 2.24, 0.22],
    );
    slab(
      f,
      [
        [0.05, 0.42],
        [-0.1, 0.18],
        [-0.01, 0.18],
        [-0.06, 0.02],
        [0.1, 0.25],
        [0.01, 0.25],
      ],
      0.03,
      GOLD,
      [0, 2.24, 0.26],
    );
  }
  return m;
}

/** The rooms over Munkeporten, on (29..30, 11..13): an arch at either end, a lantern in it, and somebody up there. */
function friarsPassage(): Model {
  const m = new Model();
  whoIsHome(77);
  const [w, z0, z1, floor, eave] = [1.0, -2.93, -0.2, 1.62, 2.24];
  const wall = "#e9d9b8";
  const beam = clad("#6b4a35", "grain");
  for (const [z, back] of [
    [z1 - 0.16, false],
    [z0, true],
  ] as const) {
    slab(
      m,
      gateway(
        w + 0.01,
        [
          [w + 0.01, floor],
          [-w - 0.01, floor],
        ],
        1.66,
        1.5,
      ),
      0.16,
      clad("#b4654a", "brick"),
      [0, 0, z],
    );
    if (back) continue;
    voussoirs(m, 1.66, 1.5, 0.11, 0.04, clad(STONE_LIGHT, "stone"), z + 0.16);
  }
  walls(
    m,
    -w,
    w,
    [
      [z0, floor - 0.06],
      [z1 + 0.12, floor - 0.06],
      [z1 + 0.12, eave],
      [(z0 + z1) / 2, eave + 0.92],
      [z0, eave],
    ],
    clad(wall, "plaster"),
  );
  trim(m, w * 2, 0.13, 0.09, beam, 0, floor - 0.08, z1 + 0.14);
  trim(m, w * 2, 0.09, 0.07, beam, 0, eave - 0.12, z1 + 0.13);
  for (const x of [-0.94, -0.33, 0.33, 0.94]) trim(m, 0.08, eave - floor, 0.06, beam, x, floor, z1 + 0.13);
  for (const x of [-0.63, 0, 0.63])
    windowAt(m, x, floor + 0.14, z1 + 0.13, { w: 0.34, h: 0.34, sill: false });
  saddle(m, {
    x0: -w - 0.02,
    x1: w + 0.02,
    front: z1 + 0.34,
    back: z0 - 0.05,
    eave: eave - 0.05,
    rise: 1.02,
    color: ORANGE,
    dip: [0, 0.03, 0],
  });
  lettering(m, "MUNKEPORTEN", 1.2, 0.17, [0, 1.62, z1 + 0.2], "#e9d9b8", "#6b3a2a", false);
  wallLantern(m, 0, 1.2, z1 - 1.4);
  return m;
}

export function townWalls(): Model {
  const m = new Model();
  // Along the middle of its tiles, up to the towers on its corners and either side of Nørreport.
  const [[west, y], [east]] = CORNER_TOWERS as [readonly [number, number], readonly [number, number]];
  const [porch, port] = GATES as [(typeof GATES)[number], (typeof GATES)[number]];
  const [gate0, , gate1] = porch.box;
  const at = y + 0.5;
  const north = m.part([0, 0, at]);
  run(north, west + 0.9, gate0 + 0.02, false);
  run(north, gate1 + 0.98, 19.4, true);
  run(north, 19.4, 30, false);
  run(north, 30, east + 0.1, true);
  const down = m.part([west + 0.5, 0, 0], Math.PI / 2);
  run(down, 2, 13.9, false);
  for (const [x, w, seed] of [
    [5.5, 1.5, 31],
    [22, 2, 93],
    [35.2, 1.2, 62],
  ] as const)
    ivy(north, x, 1.6, 0.36, w, 1.4, seed);
  // The far end of the west wall, where it was sold off for building stone.
  const stub = m.part([west + 0.5, 0, -1.6]);
  for (const [x, z, h, d] of [
    [0, 0.1, 1, 0.7],
    [0.1, 0.62, 0.55, 0.5],
    [-0.1, 1, 0.3, 0.4],
  ] as const)
    block(stub, 0.6, h, d, stone(), x, 0, z);
  const place = (what: Model, x: number, z: number, turn = 0) => {
    what.position.set(x, 0, z);
    what.rotation.y = turn;
    m.add(what);
  };
  place(roundTower(0.86, 2.5, 1.5), west + 0.5, at);
  place(roundTower(0.86, 2.7, 1.6), east + 0.5, at);
  place(northGate(), (gate0 + gate1 + 1) / 2, at);
  place(eastGate(), port.box[0] + 0.5, (port.box[1] + port.box[3] + 1) / 2, Math.PI / 2);
  place(friarsPassage(), (PASSAGE[0] + PASSAGE[2] + 1) / 2, PASSAGE[3] + 1);
  const pole = m.part([east + 0.5, 4.2, at]);
  pole.box([0.035, 1.2, 0.035], WHITE, [0, 0, 0], 0);
  dannebrog(pole, 0.72, 0.02, 0.92, 0, -0.5);
  return m;
}
