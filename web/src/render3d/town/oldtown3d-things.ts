/**
 * What stands about in the old town's streets and is more than a lamp or a bench, by its id in `OLD_TOWN_THINGS`. Every
 * model has its origin on the ground in the middle of its tiles and faces +z. What moves when somebody uses it is one
 * piece (`userData.rigid`) with a name, for `oldtown3d-uses.ts` to find.
 */
import { clad } from "../kit/cladding.ts";
import { Model, seeded, tint, type V3 } from "../kit/kit.ts";
import { cat, crate, hang, isWinter, rope, sack } from "./oldtown3d-bits.ts";
import {
  bead,
  block,
  drum,
  full,
  GOLD,
  hoop,
  IRON,
  lettering,
  lit,
  STONE_LIGHT,
  slab,
  spike,
  WHITE,
  WOOD,
  WOOD_DARK,
} from "./oldtown3d-kit.ts";

/** A piece of `m` at `at` that will move by itself. */
export function moving(m: Model, name: string, at: V3, turn = 0): Model {
  const p = m.part(at, turn);
  p.name = name;
  p.userData.rigid = true;
  return p;
}

const STRIPES = {
  fruit: "#c8453b",
  flowers: "#4f8a6a",
  fish: "#33699a",
  coffee: "#7a4e33",
} as const;
/** A market stall two tiles wide, its counter to +z, with what it sells heaped on it. */
export function marketStall(kind: keyof typeof STRIPES, sign?: string): Model {
  const m = new Model();
  const stripe = STRIPES[kind];
  const rnd = seeded(kind.length * 91);
  for (const x of [-0.86, 0.86]) {
    m.box([0.07, 1.5, 0.07], WOOD_DARK, [x, 0, 0.36], 0);
    m.box([0.07, 1.78, 0.07], WOOD_DARK, [x, 0, -0.36], 0);
  }
  m.box([1.8, 0.56, 0.66], clad("#a87a4a", "boards"), [0, 0, 0], 0);
  const tray = m.part([0, 0.58, 0.06]);
  tray.rotation.x = 0.2;
  tray.box([1.86, 0.07, 0.8], clad(WOOD, "boards"), [0, 0, 0], 0);
  // The awning, a stripe at a time, each with its scallop.
  const roof = m.part([0, 1.79, -0.42]);
  roof.rotation.x = 0.27;
  const stripes = full() ? 9 : 5;
  const wide = 1.98 / stripes;
  for (let i = 0; i < stripes; i++) {
    const x = -0.99 + (i + 0.5) * wide;
    const paint = i % 2 ? WHITE : stripe;
    roof.box([wide, 0.03, 1.1], paint, [x, 0, 0.52], 0);
    if (full())
      slab(
        roof,
        [
          [-0.11, 0],
          [0.11, 0],
          [0.11, -0.12],
          [0, -0.17],
          [-0.11, -0.12],
        ],
        0.015,
        paint,
        [x, 0.01, 1.06],
      );
  }
  const heap = (x: number, z: number, colour: string, r: number, n: number) => {
    if (!full()) return void tray.box([0.36, 0.14, 0.3], colour, [x, 0.06, z], 0);
    block(tray, 0.38, 0.09, 0.32, "#c99f66", x, 0.06, z);
    const s = Math.round(r * 170) / 100;
    for (let i = 0; i < n; i++)
      tray.box(
        [s, s, s],
        colour,
        [x + (rnd() - 0.5) * 0.26, 0.12 + (i / n) * 0.07, z + (rnd() - 0.5) * 0.2],
        0.03,
      ).rotation.y = rnd() * 2;
  };
  if (kind === "fruit")
    (
      [
        ["#d8402f", 0.06],
        ["#f0a431", 0.065],
        ["#7fae3f", 0.06],
        ["#7a3f7a", 0.045],
      ] as const
    ).forEach(([c, r], i) => {
      heap(-0.66 + i * 0.44, -0.17, c, r, 8);
      heap(-0.66 + i * 0.44, 0.2, tint(c, 0.14), r, 8);
    });
  if (kind === "coffee") {
    // A brass machine with a bell on top, cups in towers, and buns under no glass at all.
    tray.box([0.6, 0.42, 0.42], "#c9963e", [-0.42, 0.07, -0.1], 0.06);
    tray.cyl(0.17, 0.12, "#d9a94e", [-0.42, 0.49, -0.1], 0.03, 10);
    for (const x of [-0.56, -0.28]) block(tray, 0.05, 0.05, 0.16, IRON, x, 0.26, 0.16);
    if (full())
      for (let i = 0; i < 6; i++) {
        const [x, isBack] = [i % 3, i < 3];
        tray.cyl(0.055, 0.2 + x * 0.05, WHITE, [0.12 + x * 0.13, 0.07, isBack ? -0.2 : -0.06], 0.065, 8);
        const bun = i % 2 ? "#c98a45" : "#e0b56f";
        tray.box([0.15, 0.1, 0.13], bun, [0.1 + x * 0.24, 0.07, isBack ? 0.14 : 0.3], 0.04);
      }
    else {
      tray.box([0.36, 0.22, 0.24], WHITE, [0.25, 0.07, -0.13], 0);
      tray.box([0.6, 0.1, 0.24], "#d39f57", [0.35, 0.07, 0.2], 0);
    }
  }
  if (kind === "flowers")
    ["#e0466a", "#f6d14a", "#f6f0ea", "#b46fd0", "#f28bb2", "#ee7d3a", "#e0466a", "#7f9be0"].forEach(
      (c, i) => {
        const [x, z] = [-0.72 + (i % 4) * 0.48, i < 4 ? -0.18 : 0.18];
        tray.cyl(0.09, 0.14, "#8f9aa5", [x, 0.06, z], 0.11, 7);
        if (!full()) tray.box([0.24, 0.14, 0.22], c, [x, 0.2, z], 0);
        for (let k = 0; k < 6; k++)
          bead(
            tray,
            0.06,
            k % 3 ? c : "#5f9a45",
            x + (rnd() - 0.5) * 0.2,
            0.27 + rnd() * 0.08,
            z + (rnd() - 0.5) * 0.18,
          );
      },
    );
  if (kind === "fish") {
    tray.box([1.76, 0.05, 0.7], "#e4eef2", [0, 0.06, 0], 0);
    for (let i = 0; i < 9; i++) {
      const f = tray.part([-0.72 + i * 0.18, 0.12, (i % 2) * 0.2 - 0.1], 0.35);
      f.box([0.09, 0.06, 0.32], i % 4 === 2 ? "#e8856a" : "#8fa6b4", [0, 0, 0], 0.025);
      if (full())
        slab(
          f,
          [
            [-0.06, 0],
            [0.06, 0],
            [0, 0.09],
          ],
          0.02,
          "#7f95a3",
          [0, 0.02, -0.19],
        ).rotation.x = Math.PI / 2;
    }
  }
  if (sign) {
    const b = m.part([0, 1.7, 0.1]);
    b.box([1.16, 0.34, 0.05], "#2b2433", [0, 0, 0], 0);
    for (const s of [-1, 1])
      lettering(b, sign, 1.08, 0.28, [0, 0.17, s * 0.03]).rotation.y = s > 0 ? 0 : Math.PI;
  }
  crate(m, -0.62, 0, 0.56, 0.3);
  sack(m, 0.7, 0.58, kind === "fish" ? "#e4eef2" : "#c9a35c", 0.14);
  lit(m.box([0.14, 0.14, 0.14], "#ffe6a3", [0, 1.31, 0.18], 0), "#ffd060", 2.4, 3);
  block(m, 0.012, 0.3, 0.012, IRON, 0, 1.42, 0.18);
  return m;
}

const [BRONZE, RUBBED] = ["#5a6a60", "#d8ab4e"];
/** A pig, in bronze rubbed bright where people stroke her, looking along +z. */
function pig(p: Model, isSow = false): void {
  p.box([0.4, 0.4, 0.84], BRONZE, [0, 0.2, 0], 0.15);
  p.box([0.3, 0.32, 0.3], BRONZE, [0, 0.28, 0.46], 0.1);
  p.box([0.15, 0.14, 0.14], RUBBED, [0, 0.3, 0.64], 0.04);
  for (const k of [-1, 1]) {
    spike(p, 0.13, 0.17, BRONZE, k * 0.11, 0.55, 0.4).rotation.x = 0.5;
    for (const l of [-0.28, 0.26]) p.box([0.11, 0.24, 0.11], BRONZE, [k * 0.12, 0, l], 0);
    if (isSow) block(p, 0.05, 0.05, 0.4, RUBBED, k * 0.12, 0.17, 0);
  }
  block(p, 0.04, 0.12, 0.04, BRONZE, 0, 0.46, -0.44).rotation.x = -0.7;
}
/** How high the water stands in Grisebrønden. */
export const PIGS_WATER = 0.55;
/**
 * Grisebrønden: the sow and her litter that Aarhus has in front of its town hall, drinking from a low basin. One of the
 * piglets leaks. Whatever comes up here floats by the name `guest`.
 */
function pigWell(): Model {
  const m = new Model();
  const [pale, grey] = [clad(STONE_LIGHT, "stone"), clad("#bdb3a3", "stone")];
  drum(m, 1.36, 0.1, pale, 0, 0, 0, 1.33, 14);
  drum(m, 1.06, 0.4, grey, 0, 0.08, 0, 1.14, 14);
  drum(m, 1.2, 0.07, pale, 0, 0.47, 0, 1.2, 14);
  lit(m.cyl(1, 0.012, "#49a9bd", [0, PIGS_WATER, 0], 1, 18), "#58b9cc", 1.7, 3.6);
  drum(m, 0.46, 0.24, grey, 0, 0.5, 0, 0.43, 10);
  const sow = moving(m, "sow", [0, 0.72, -0.02], 0.55);
  pig(sow, true);
  for (const [x, y, z, s, turn] of [
    [0.68, 0.53, 0.66, 0.5, -2.5],
    [-0.8, 0.53, 0.48, 0.47, 2.2],
    [1.12, 0.06, -0.94, 0.48, -0.9],
  ] as const) {
    const p = m.part([x, y, z], turn);
    p.scale.setScalar(s);
    pig(p);
  }
  // It has been reported.
  m.box([0.022, 0.46, 0.022], "#9fe0ee", [0.62, 0.5, 0.44], 0).rotation.x = 0.35;
  return m;
}

/** The barrel organ, with its box in front and a monkey who has had enough. */
function barrelOrgan(): Model {
  const m = new Model();
  for (const s of [-1, 1]) {
    m.cyl(0.26, 0.05, "#c8453b", [s * 0.42, 0.26, 0], 0.26, 12).rotation.z = Math.PI / 2;
    m.cyl(0.07, 0.08, GOLD, [s * 0.44, 0.26, 0], 0.07, 8).rotation.z = Math.PI / 2;
  }
  m.box([0.74, 0.5, 0.52], clad("#3f6f8c", "boards"), [0, 0.26, 0], 0);
  m.box([0.82, 0.06, 0.6], GOLD, [0, 0.76, 0], 0);
  if (full())
    for (let i = 0; i < 9; i++)
      m.cyl(0.03, 0.18 + Math.abs(4 - i) * 0.035, GOLD, [-0.28 + i * 0.07, 0.42, 0.27], 0.03, 6);
  else m.plane(0.6, 0.28, GOLD, [0, 0.58, 0.27]);
  slab(
    m,
    [
      [-0.36, 0],
      [0.36, 0],
      [0.36, 0.1],
      [0.2, 0.24],
      [0, 0.32],
      [-0.2, 0.24],
      [-0.36, 0.1],
    ],
    0.05,
    "#c8453b",
    [0, 0.82, 0.2],
  );
  bead(m, 0.06, GOLD, 0, 1.02, 0.26);
  const crank = moving(m, "crank", [0.4, 0.56, -0.12]);
  crank.box([0.16, 0.035, 0.035], IRON, [0.05, -0.0175, 0], 0);
  crank.box([0.03, 0.2, 0.03], IRON, [0.12, 0, 0], 0);
  const monkey = moving(m, "monkey", [-0.1, 0.82, -0.08]);
  monkey.box([0.13, 0.14, 0.12], "#8a5a3a", [0, 0, 0], 0.04);
  monkey.box([0.12, 0.11, 0.11], "#8a5a3a", [0, 0.13, 0.02], 0.035);
  monkey.box([0.08, 0.06, 0.02], "#e2b58c", [0, 0.15, 0.08], 0);
  monkey.cyl(0.055, 0.08, "#c8453b", [0, 0.24, 0.02], 0.05, 8);
  // The box: velvet, and what people think of the tune.
  const b = m.part([0.1, 0, 0.72], 0.2);
  b.box([0.42, 0.1, 0.28], WOOD_DARK, [0, 0, 0], 0);
  b.box([0.36, 0.02, 0.22], "#8f2f3f", [0, 0.09, 0], 0);
  const coins = moving(b, "coins", [0, 0.11, 0]);
  for (const [x, z] of [
    [-0.1, 0.02],
    [0.04, -0.05],
    [0.1, 0.05],
    [-0.02, 0.06],
  ] as const)
    coins.cyl(0.035, 0.015, GOLD, [x, 0, z], 0.035, 7);
  return m;
}

/** The pillory: head and hands through the board, whose upper half lifts. For whoever pushed to main. */
function pillory(): Model {
  const m = new Model();
  m.cyl(0.62, 0.18, clad(STONE_LIGHT, "stone"), [0, 0, 0], 0.58, 8);
  for (const s of [-1, 1]) m.box([0.11, 1.42, 0.11], WOOD_DARK, [s * 0.5, 0.16, 0], 0);
  const boards = clad(WOOD, "boards");
  m.box([1, 0.19, 0.09], boards, [0, 0.92, 0], 0);
  const holes = (p: Model, y: number) => {
    for (const [x, r] of [
      [0, 0.12],
      [-0.3, 0.06],
      [0.3, 0.06],
    ] as const)
      p.cyl(r, 0.1, "#2a201b", [x, y, -0.05], r, 10).rotation.x = Math.PI / 2;
  };
  const lid = moving(m, "lid", [0, 1.11, 0]);
  lid.box([1, 0.19, 0.09], boards, [0, 0, 0], 0);
  lid.box([1.02, 0.02, 0.1], IRON, [0, -0.01, 0], 0);
  holes(lid, 0);
  m.box([0.88, 0.18, 0.03], "#f3ead2", [0, 0.67, 0.03], 0);
  lettering(m, "PUSHED TO MAIN", 0.82, 0.14, [0, 0.76, 0.05], "#f3ead2", "#4a2f25", false);
  return m;
}

/** A handcart with its load of cheeses. */
function handcart(): Model {
  const m = new Model();
  const turned = m.part([0, 0, 0], -1.1);
  for (const s of [-1, 1]) {
    const w = turned.part([s * 0.42, 0.32, 0]);
    hoop(w, 0.29, 0.03, WOOD_DARK, [0, 0, 0]).rotation.y = Math.PI / 2;
    for (let i = 0; i < 3; i++) {
      const spoke = w.part([0, 0, 0]);
      spoke.rotation.x = (i * Math.PI) / 3;
      spoke.box([0.03, 0.56, 0.03], WOOD, [0, -0.28, 0], 0);
    }
  }
  const bed = turned.part([0, 0.36, 0]);
  bed.rotation.x = 0.1;
  const blue = clad("#4f7f9b", "boards");
  bed.box([0.72, 0.05, 1.05], clad(WOOD, "boards"), [0, 0, 0], 0);
  bed.box([0.72, 0.24, 0.04], blue, [0, 0.02, -0.52], 0);
  for (const s of [-1, 1]) {
    bed.box([0.04, 0.24, 1.05], blue, [s * 0.36, 0.02, 0], 0);
    bed.box([0.04, 0.05, 0.7], WOOD_DARK, [s * 0.3, 0, 0.84], 0);
  }
  for (const [x, z, r] of [
    [-0.14, -0.28, 0.17],
    [0.17, -0.2, 0.15],
    [-0.1, 0.12, 0.16],
    [0.16, 0.2, 0.17],
  ] as const) {
    bed.cyl(r, 0.13, "#e2a83c", [x, 0.05, z], r, 10);
    if (r > 0.16) bed.cyl(r * 0.95, 0.12, "#c8453b", [x + 0.02, 0.18, z], r * 0.95, 10);
  }
  return m;
}

/** The rope to the tower's bells: striped like a barber's pole, out of a hole under the hall's eaves. */
function bellRope(): Model {
  const m = new Model();
  m.box([0.34, 0.5, 0.05], clad(WOOD, "boards"), [-0.36, 0.95, -0.87], 0);
  hoop(m, 0.06, 0.018, IRON, [-0.36, 1.3, -0.8]);
  const cord = moving(m, "cord", [-0.36, 0, -0.78]);
  for (let i = 0; i < 12; i++)
    cord.box([0.05, 0.2, 0.05], i % 2 ? "#c8453b" : WHITE, [0, 0.62 + i * 0.2, 0], 0);
  cord.box([0.1, 0.22, 0.1], "#c8453b", [0, 0.42, 0], 0);
  return m;
}

/** The barrier at the Toll House, down. */
function tollBarrier(): Model {
  const m = new Model();
  m.box([0.16, 0.86, 0.16], WHITE, [-0.2, 0, 0.2], 0);
  m.box([0.2, 0.08, 0.2], IRON, [-0.2, 0.86, 0.2], 0);
  const arm = moving(m, "arm", [-0.2, 0.74, 0.08]);
  // It points north, along the front of its house, with a weight at the short end.
  for (let i = 0; i < 7; i++)
    arm.box([0.05, 0.075, 0.25], i % 2 ? WHITE : "#cf3f33", [0, 0, 0.12 - i * 0.25], 0);
  arm.box([0.12, 0.16, 0.14], IRON, [0, -0.04, 0.28], 0);
  return m;
}

/** The weaver's cat, on the doorstep. */
function gingerCat(): Model {
  const m = new Model();
  const c = cat("ginger");
  c.position.y = 0.12;
  const p = moving(m, "cat", [0.3, 0, 0.36], 0.7);
  p.add(c);
  return m;
}

/** The widow's rocking chair, her tea beside it. The cat has the chair. */
function greyCat(): Model {
  const m = new Model();
  const teal = "#4f7f7c";
  const chair = moving(m, "chair", [0, 0, -0.25], -0.35);
  chair.box([0.4, 0.05, 0.38], teal, [0, 0.28, 0], 0);
  chair.box([0.4, 0.5, 0.05], teal, [0, 0.3, -0.19], 0).rotation.x = -0.18;
  for (const s of [-1, 1]) {
    chair.box([0.04, 0.24, 0.3], "#3f6663", [s * 0.18, 0.05, 0], 0);
    chair.box([0.04, 0.05, 0.62], "#3f6663", [s * 0.18, 0, 0], 0);
  }
  const c = cat("grey");
  c.position.set(0, 0.33, 0.02);
  c.rotation.y = 0.2;
  chair.add(c);
  m.cyl(0.13, 0.03, WOOD, [-0.4, 0.36, -0.2], 0.13, 8);
  m.box([0.04, 0.36, 0.04], WOOD_DARK, [-0.4, 0, -0.2], 0);
  m.ball(0.06, "#5b93c9", [-0.4, 0.44, -0.2], [1, 0.9, 1], 8);
  return m;
}

/** The brewhouse's long table with a bench either side, over two rows of tiles: its middle is on the line between. */
function longTable(): Model {
  const m = new Model();
  const t = m.part([0, 0, 0.5]);
  const boards = clad(WOOD, "boards");
  t.box([2.7, 0.06, 0.5], boards, [0, 0.5, 0], 0);
  for (const x of [-1.05, 1.05]) t.box([0.07, 0.5, 0.42], WOOD_DARK, [x, 0, 0], 0);
  for (const z of [-0.48, 0.48]) {
    t.box([2.6, 0.05, 0.22], boards, [0, 0.25, z], 0);
    for (const x of [-1, 1]) t.box([0.06, 0.25, 0.18], WOOD_DARK, [x, 0, z], 0);
  }
  for (const [x, z] of [
    [-0.9, 0.08],
    [-0.25, -0.1],
    [0.4, 0.12],
    [0.95, -0.06],
  ] as const) {
    t.cyl(0.055, 0.12, "#e0a63a", [x, 0.56, z], 0.055, 8);
    t.cyl(0.058, 0.04, WHITE, [x, 0.67, z], 0.058, 8);
  }
  return m;
}

/** A raised bed of herbs in low boards, three tiles by one. */
function herbBed(seed: number): Model {
  const m = new Model();
  m.box([2.6, 0.2, 0.8], clad(WOOD_DARK, "boards"), [0, 0, 0], 0);
  m.box([2.5, 0.03, 0.7], "#4f3a2a", [0, 0.19, 0], 0);
  const rnd = seeded(seed);
  const isBare = isWinter();
  const greens = isBare ? ["#7d7a58", "#8a8460", "#6f7350"] : ["#547f3d", "#5f8f45", "#6e9c55"];
  const rows = isBare ? greens : ["#a88fc0", "#6f9f55", "#d9c55a", "#7faa5c", "#b8d08a"];
  for (let i = 0; i < 16; i++) {
    const row = Math.floor(i / 2);
    const c = rows[(row + seed) % rows.length]!;
    const [x, z] = [-1.1 + row * 0.314, i % 2 ? 0.17 : -0.17];
    if (!full()) {
      m.box([0.2, 0.16, 0.24], i % 2 ? c : greens[row % 3]!, [x, 0.2, z], 0);
      continue;
    }
    for (let k = 0; k < 5; k++) {
      const isBloom = k > 2;
      bead(
        m,
        isBloom ? 0.05 : 0.085,
        isBloom ? c : greens[(i + k) % 3]!,
        x + (rnd() - 0.5) * 0.16,
        0.26 + k * 0.035,
        z + (rnd() - 0.5) * 0.14,
      ).rotation.y = rnd();
    }
  }
  return m;
}

/** The friars' dry well: a stone ring one can sit on the edge of, and a bucket nobody has sent down for years. */
function dryWell(): Model {
  const m = new Model();
  const pale = clad(STONE_LIGHT, "stone");
  drum(m, 0.6, 0.1, pale, 0, 0, 0, 0.6, 12);
  drum(m, 0.42, 0.52, clad("#aca294", "rock"), 0, 0.08, 0, 0.4, 12);
  drum(m, 0.46, 0.08, pale, 0, 0.58, 0, 0.46, 12);
  m.cyl(0.33, 0.01, "#14191f", [0, 0.66, 0], 0.33, 12);
  for (const s of [-1, 1]) m.box([0.05, 0.62, 0.05], IRON, [s * 0.39, 0.62, 0], 0);
  m.box([0.84, 0.05, 0.05], IRON, [0, 1.22, 0], 0);
  const bucket = moving(m, "bucket", [0.06, 1.22, 0]);
  bucket.box([0.018, 0.3, 0.018], "#cdb68a", [0, -0.3, 0], 0);
  bucket.cyl(0.09, 0.16, WOOD, [0, -0.44, 0], 0.11, 8);
  return m;
}

/** Washing between two points: sheets, shirts and one sock that never found the other. */
export function laundry(m: Model, a: V3, b: V3, seed: number): void {
  const long = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const pts = hang(a, b, 0.22, Math.round(long / 0.62) + 1);
  rope(m, pts, "#e9dcc0", 0.014);
  const turn = -Math.atan2(b[2] - a[2], b[0] - a[0]);
  const cloth = ["#fbf7ee", "#f0c9cf", "#fbf7ee", "#9fc0d8", "#e9b949", "#fbf7ee", "#c9584a"];
  pts.slice(1, -1).forEach(([x, y, z], i) => {
    const p = m.part([x, y, z], turn);
    p.rotation.x = 0.06 * (i % 2 ? 1 : -1);
    const c = cloth[(i + seed) % cloth.length]!;
    // Top left corner, width and height of each piece of it.
    const pieces: readonly (readonly [number, number, number])[] = (
      [
        [[0, 0.5, 0.62]],
        [
          [0, 0.28, 0.42],
          [-0.2, 0.14, 0.18],
          [0.2, 0.14, 0.18],
        ],
        [
          [-0.08, 0.13, 0.56],
          [0.08, 0.13, 0.56],
        ],
        [
          [-0.12, 0.09, 0.22],
          [0.16, 0.36, 0.3],
        ],
      ] as const
    )[(i + seed) % 4]!;
    for (const [dx, w, h] of pieces) p.box([w, h, 0.014], c, [dx, -h, 0], 0);
  });
}

/** Everything here by its id, without the `old-town.` before it. */
export const THING_MODELS: Record<string, () => Model> = {
  "bell-rope": bellRope,
  pillory,
  pigs: pigWell,
  fruit: () => marketStall("fruit"),
  flowers: () => marketStall("flowers"),
  organ: barrelOrgan,
  handcart,
  "ginger-cat": gingerCat,
  barrier: tollBarrier,
  "grey-cat": greyCat,
  "table-north": longTable,
  // The other half of the same table.
  "table-south": () => new Model(),
  "herbs-north": () => herbBed(1),
  "herbs-south": () => herbBed(3),
  well: dryWell,
  // The post, and what is on the lines from it (`oldtown3d.ts`).
  washing: () => {
    const m = new Model();
    m.box([0.08, 1.9, 0.08], WOOD_DARK, [-0.1, 0, 0], 0);
    bead(m, 0.07, WOOD, -0.1, 1.93, 0);
    return m;
  },
};
