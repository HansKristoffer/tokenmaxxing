/**
 * The harbour: the quay and its piers (`HARBOUR` in core/src/old-town.ts), the boats on their moorings, the lighthouse at
 * the end, and what stands about on the boards. In tiles, as that file has them: x and z are the town's x and y.
 */
import { HARBOUR, LIGHT, MOORINGS } from "@tokenmaxxing/core/old-town.ts";
import { clad } from "../kit/cladding.ts";
import { Model, seeded, tint, type V3 } from "../kit/kit.ts";
import { rowingBoat } from "./coast3d.ts";
import { dannebrog as clothOfFlags, vimpel } from "./lilleby3d-shapes.ts";
import { barrel, bell, crate, dannebrog, hang, rope } from "./oldtown3d-bits.ts";
import {
  addMesh,
  BROWN,
  bead,
  block,
  doorAt,
  drum,
  faces,
  full,
  GOLD,
  hoop,
  IRON,
  lettering,
  lit,
  netting,
  STONE_LIGHT,
  saddle,
  slab,
  spike,
  WHITE,
  WOOD,
  WOOD_DARK,
  windowAt,
} from "./oldtown3d-kit.ts";
import { marketStall, moving } from "./oldtown3d-things.ts";
import { WATER_LEVEL } from "./terrain3d.ts";

/** The top of the boards: people walk at the ground's own height. Medium's lie over its flat sheet of sea. */
export const deck = (): number => (full() ? 0.015 : 0.03);

const TIMBER = ["#b08457", "#a67a4e", "#ba8f61", "#9d734a"];
/** Boards over a run of tiles, laid across the way it runs, on two beams. */
function decking(m: Model, [x0, z0, x1, z1]: (typeof HARBOUR)[number]): void {
  const [w, d] = [x1 + 1 - x0, z1 + 1 - z0];
  const isAlongX = w >= d;
  const [long, wide] = isAlongX ? [w, d] : [d, w];
  const p = m.part([x0 + w / 2, 0, z0 + d / 2], isAlongX ? 0 : Math.PI / 2);
  const rnd = seeded(x0 * 7 + z0);
  const n = Math.round(long / (full() ? 0.32 : 0.5));
  for (let i = 0; i < n; i++) {
    const timber = TIMBER[Math.floor(rnd() * TIMBER.length)]!;
    const x = -long / 2 + ((i + 0.5) * long) / n;
    if (!full()) {
      p.plane(long / n, wide, timber, [x, deck(), 0]).rotation.x = -Math.PI / 2;
      continue;
    }
    // Sawn by hand: some reach a little further than their neighbours.
    const reach = wide + Math.floor(rnd() * 3) * 0.03;
    block(p, long / n - 0.018, 0.07, reach, clad(timber, "grain"), x, deck() - 0.07, 0);
  }
  if (!full()) {
    block(p, long, 0.1, wide, WOOD_DARK, 0, deck() - 0.11, 0);
    return;
  }
  for (const s of [-1, 1]) block(p, long, 0.16, 0.12, WOOD_DARK, 0, deck() - 0.23, s * (wide / 2 - 0.08));
}

/** Piles along an edge from (x0, z0) to (x1, z1), standing up a little over the boards. */
function piles(m: Model, x0: number, z0: number, x1: number, z1: number, every = 2): void {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / every));
  for (let i = 0; i <= n; i++) {
    const [x, z] = [x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n];
    if (!full()) {
      m.box([0.2, 0.36, 0.2], "#5b4433", [x, 0, z], 0);
      continue;
    }
    m.cyl(0.12, 1.6, "#5b4433", [x, -1.3, z], 0.11, 8);
    m.cyl(0.125, 0.05, "#e9e3d4", [x, 0.28, z], 0.125, 8);
  }
}

// MARK: Boats

/** Down a hull's length: how far, how wide, how high the rail stands and how deep the keel is, in shares of it. */
const RIBS = [
  [-0.5, 0.62, 1.12, 0.5],
  [-0.36, 0.86, 1.02, 0.85],
  [-0.1, 1, 0.95, 1],
  [0.16, 0.94, 1, 1],
  [0.34, 0.66, 1.16, 0.85],
  [0.44, 0.36, 1.32, 0.6],
  [0.52, 0.02, 1.5, 0.2],
] as const;
/** A hull `long` by `wide`, its bow towards +z, lofted from a few ribs; the origin is on its waterline. */
function hull(m: Model, long: number, wide: number, high: number, paint: string, band: string): void {
  const at = RIBS.map(([t, w, up, down]) => {
    const z = t * long;
    const b = (w * wide) / 2;
    return {
      rail: [b, high * up, z],
      band: [b * 0.985, high * up - 0.09, z],
      water: [b * 0.8, -high * 0.2 * down, z],
      keel: [0, -high * 0.9 * down, z],
    } satisfies Record<string, V3>;
  });
  type Edge = keyof (typeof at)[number];
  const flip = ([x, y, z]: V3): V3 => [-x, y, z];
  const pairs = at.slice(1).map((r, i) => [at[i]!, r] as const);
  /** Both sides between two lines that run from stern to stem. */
  const strake = (a: Edge, b: Edge): V3[][] =>
    pairs.flatMap(([q, r]) => [
      [q[a], r[a], r[b], q[b]],
      [flip(q[b]), flip(r[b]), flip(r[a]), flip(q[a])],
    ]);
  const s = at[0]!;
  const transom = (a: V3, b: V3): V3[] => [flip(a), a, b, flip(b)];
  const bottom = [
    ...strake("band", "water"),
    ...strake("water", "keel"),
    transom(s.band, s.water),
    [flip(s.water), s.water, s.keel],
  ];
  faces(m, bottom, clad(paint, "clap"));
  faces(m, [...strake("rail", "band"), transom(s.rail, s.band)], band);
  const low = ([x, , z]: V3): V3 => [x * 0.94, high * 0.72, z];
  const floor = pairs.map(([q, r]): V3[] => [low(q.rail), low(r.rail), flip(low(r.rail)), flip(low(q.rail))]);
  faces(m, floor, clad("#c79c66", "boards"));
  // The inside of the rail, which one sees from above.
  const inside = pairs.flatMap(([q, r]): V3[][] => [
    [low(q.rail), q.rail, r.rail, low(r.rail)],
    [flip(low(r.rail)), flip(r.rail), flip(q.rail), flip(low(q.rail))],
  ]);
  faces(m, inside, tint(paint, 0.3), false);
}

/** Canvas rolled along a boom that lies along z. */
function furled(
  m: Model,
  at: readonly (readonly [number, number])[],
  long: number,
  y: number,
  paint: string,
): void {
  for (const [z, r] of at) m.cyl(r, long, paint, [0, y, z - long / 2], r, 7).rotation.x = Math.PI / 2;
}

const RIGGING = "#4a4038";
/** A fishing cutter, home for the day: wheelhouse aft, sails furled, her number on the bow. */
function cutter(paint: string): Model {
  const m = new Model();
  hull(m, 3.5, 1.24, 0.5, paint, WHITE);
  const house = m.part([0, 0.34, -0.72]);
  house.box([0.66, 0.66, 0.72], clad(WHITE, "boards"), [0, 0, 0], 0);
  block(house, 0.8, 0.06, 0.88, paint, 0, 0.66, 0);
  for (const turn of [0, Math.PI / 2, -Math.PI / 2]) {
    const f = house.part([0, 0, 0], turn);
    for (const x of [-0.16, 0.16])
      lit(f.plane(0.22, 0.24, "#a8dcf7", [x, 0.46, turn ? 0.335 : 0.365]), "#ffcf7d");
  }
  const spar = "#8a6844";
  m.cyl(0.045, 2.35, spar, [0, 0.3, 0.42], 0.03, 7);
  m.cyl(0.035, 1.3, spar, [0, 0.3, -1.3], 0.025, 6);
  m.cyl(0.03, 1.4, spar, [0, 0.92, 0.38], 0.03, 6).rotation.x = -1.35;
  const sail = m.part([0, 0.98, -0.28]);
  sail.rotation.x = 0.22;
  furled(
    sail,
    [
      [-0.42, 0.075],
      [0, 0.1],
      [0.4, 0.085],
    ],
    0.44,
    0.06,
    "#a8553c",
  );
  for (const [from, to] of [
    [2.6, [0, 0.76, 1.72]],
    [2.6, [0.5, 0.52, -0.1]],
    [2.6, [-0.5, 0.52, -0.1]],
    [2.6, [0, 1.58, -1.3]],
  ] as const)
    rope(m, [[0, from, 0.42], [...to]], RIGGING, 0.014);
  crate(m, 0.2, 0.36, 0.86, 0.26, 0.2, "#4f7f9b");
  crate(m, -0.18, 0.36, 0.7, 0.24, -0.3, "#c8553b");
  for (const s of [-1, 1]) {
    lettering(m, "AS 128", 0.42, 0.13, [s * 0.435, 0.44, 1.02], paint, WHITE, false).rotation.y = s * 1.24;
    for (const z of [-0.6, 0.3]) bead(m, 0.09, "#e2703a", s * 0.66, 0.26, z).scale.y = 1.4;
  }
  return m;
}

/** A sailing dinghy with her canvas stowed. */
function dinghy(paint: string): Model {
  const m = new Model();
  hull(m, 2.5, 0.92, 0.36, paint, "#d8b27a");
  m.box([0.52, 0.2, 0.66], WHITE, [0, 0.26, 0.24], 0);
  for (const s of [-1, 1]) block(m, 0.02, 0.07, 0.4, "#33475a", s * 0.262, 0.34, 0.24);
  const spar = "#c9a067";
  m.cyl(0.032, 2.3, spar, [0, 0.24, 0.5], 0.022, 7);
  const boom = m.part([0, 0.74, -0.06]);
  block(boom, 0.05, 0.05, 1.15, spar);
  furled(
    boom,
    [
      [-0.36, 0.06],
      [0, 0.085],
      [0.36, 0.075],
    ],
    0.38,
    0.09,
    "#f3eddc",
  );
  for (const [x, y, z] of [
    [0, 0.5, 1.28],
    [0.38, 0.34, 0.3],
    [-0.38, 0.34, 0.3],
    [0, 0.4, -1.2],
  ] as const)
    rope(
      m,
      [
        [0, 2.5, 0.5],
        [x, y, z],
      ],
      RIGGING,
      0.012,
    );
  return m;
}
const BOATS = { cutter, dinghy, rowing: rowingBoat } as const;
/** How far over the water a boat's origin lies: the rowing boat's is at its rail. */
const FREEBOARD = { cutter: 0.02, dinghy: 0.02, rowing: 0.12 } as const;

/** Every boat on its mooring, a line to the nearest pier. They ride the water: each is one piece that moves. */
function moored(m: Model): Model[] {
  // The piers' edges boats lie at, west to east.
  const edges = [30, 32, 44, 46];
  return MOORINGS.map(({ x, y, turn, kind, paint }, i) => {
    const b = BOATS[kind](paint);
    b.position.set(x, (full() ? WATER_LEVEL : 0) + FREEBOARD[kind], y);
    // Every other one has been brought in stern first.
    b.rotation.y = turn - Math.PI / 2 + (i % 2 ? Math.PI : 0);
    b.userData.rigid = full();
    m.add(b);
    const pier = edges.reduce((a, e) => (Math.abs(e - x) < Math.abs(a - x) ? e : a));
    const near = Math.sign(pier - x) * 0.3;
    rope(m, hang([pier, 0.3, y - 0.8], [x + near, 0.25, y - 0.9], 0.12, 4), "#d9c69c", 0.022);
    return b;
  });
}

// MARK: The light

/** The lighthouse at the end of the long pier, white and red over a keeper's door, with a gallery round its lamp. */
function lighthouse(): Model {
  const m = new Model();
  drum(m, 1.05, 0.35, clad(STONE_LIGHT, "stone"), 0, 0, 0, 1, full() ? 14 : 8);
  const sides = full() ? 18 : 10;
  const [foot, high] = [0.35, 0.84];
  const wide = (i: number) => 0.78 - i * 0.058;
  for (let i = 0; i < 5; i++)
    m.cyl(wide(i), high, i % 2 ? WHITE : "#cf3f33", [0, foot + i * high, 0], wide(i + 1), sides);
  m.cyl(0.53, 0.12, WHITE, [0, 4.5, 0], 0.76, sides);
  m.cyl(0.78, 0.07, IRON, [0, 4.62, 0], 0.78, sides);
  const round = (n: number, r: number, h: number, thick: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      block(m, thick, h, thick, IRON, Math.sin(a) * r, 4.68, Math.cos(a) * r);
    }
  };
  round(full() ? 10 : 6, 0.72, 0.4, 0.028);
  hoop(m, 0.72, 0.02, IRON, [0, 5.08, 0]).rotation.x = Math.PI / 2;
  lit(m.cyl(0.32, 0.68, "#dfeaf0", [0, 4.69, 0], 0.32, 10), "#ffe9a8", 3, 8);
  round(5, 0.33, 0.7, 0.038);
  spike(m, 0.86, 0.48, "#cf3f33", 0, 5.38, 0, 10, 0.06);
  m.ball(0.08, GOLD, [0, 5.9, 0], [1, 1, 1], 8);
  doorAt(m, 0, 0.35, 0.74, { color: "#33475a", w: 0.46, h: 0.9 });
  const pane = { round: true, w: 0.24, h: 0.42, lit: "#ffcf7d" } as const;
  windowAt(m, 0, 2.45, 0.63, pane);
  windowAt(m.part([0, 0, 0], Math.PI / 2), 0, 1.5, 0.7, pane);
  return m;
}

/** The boards, their piles, the boats and the light. What stands on the boards is `QUAY_MODELS`. */
export function harbour(): { model: Model; boats: readonly Model[] } {
  const m = new Model();
  for (const b of HARBOUR) decking(m, b);
  for (const [x0, z0, x1, z1, every] of [
    [26, 40.4, 26, 45],
    [26, 45, 30, 45],
    [32, 45, 44, 45],
    [46, 45, 48, 45],
    [48, 42.2, 48, 45],
    [30, 46.5, 30, 55, 1.8],
    [32, 46.5, 32, 55, 1.8],
    [44, 46.5, 44, 57, 1.8],
    [46, 46.5, 46, 57, 1.8],
    [42, 57, 42, 61],
    [48, 57, 48, 61],
    [42, 61, 48, 61],
    [42, 57, 44, 57],
  ] as const)
    piles(m, x0, z0, x1, z1, every);
  const boats = moored(m);
  const light = lighthouse();
  light.position.set(LIGHT[0] + 1, deck() - 0.02, LIGHT[1] + 1);
  m.add(light);
  return { model: m, boats };
}

// MARK: On the quay

/** The old treadwheel crane: a tarred hut on a post, its jib out over the water, a cask on the hook. */
function crane(): Model {
  const m = new Model();
  const p = m.part([-0.2, 0, 0.4], -0.62);
  const post = "#3f322b";
  drum(p, 0.62, 0.18, clad(STONE_LIGHT, "stone"), 0, 0, 0, 0.58, 10);
  p.cyl(0.3, 0.76, WOOD_DARK, [0, 0.18, 0], 0.26, 9);
  const h = p.part([0, 0.92, 0]);
  block(h, 1, 1.02, 1.15, clad("#5a463a", "boards"));
  for (const x of [-0.5, 0.5]) for (const z of [-0.56, 0.56]) block(h, 0.09, 1.02, 0.09, post, x, 0, z);
  windowAt(h.part([0, 0, 0], Math.PI / 2), 0, 0.42, 0.5, { w: 0.34, h: 0.32, lit: "#ffcf7d" });
  saddle(h.part([0, 0, 0], Math.PI / 2), {
    x0: -0.72,
    x1: 0.72,
    front: 0.66,
    back: -0.66,
    eave: 0.98,
    rise: 0.56,
    color: BROWN,
    thick: 0.07,
  });
  const wheel = h.part([-0.54, 0.44, 0]);
  hoop(wheel, 0.52, 0.05, WOOD, [0, 0, 0]).rotation.y = Math.PI / 2;
  for (let i = 0; i < 4; i++) {
    const spoke = wheel.part();
    spoke.rotation.x = (i * Math.PI) / 4;
    block(spoke, 0.05, 1, 0.05, WOOD, 0, -0.5, 0);
  }
  for (const s of [-1, 1]) {
    const jib = h.part([s * 0.2, 0.52, 0.5]);
    jib.rotation.x = 0.92;
    block(jib, 0.11, 2, 0.11, WOOD_DARK, -s * 0.06, 0, 0).rotation.z = s * 0.075;
  }
  h.cyl(0.12, 0.12, IRON, [-0.06, 1.72, 2.08], 0.12, 9).rotation.z = -Math.PI / 2;
  rope(
    h,
    [
      [0, 1.42, 0.3],
      [0, 1.82, 2.08],
    ],
    "#cdb68a",
    0.022,
  );
  h.box([0.022, 1.25, 0.022], "#cdb68a", [0, 0.46, 2.2], 0);
  barrel(h, 0, 0.02, 2.2, { r: 0.21, h: 0.46 });
  return m;
}

/** Nets hung to dry on a frame, with their corks. */
function netRack(): Model {
  const m = new Model();
  for (const x of [-1, 0, 1]) block(m, 0.07, 1.05, 0.07, WOOD_DARK, x, 0, 0);
  block(m, 2.2, 0.06, 0.06, WOOD_DARK, 0, 1, 0);
  for (const [a, b, low, out] of [
    [-1, -0.1, 0.16, 0.26],
    [0, 0.92, 0.34, 0.3],
  ] as const) {
    const sheets: V3[][] = [
      [
        [a, low, out],
        [b, low + 0.08, out],
        [b, 1.05, 0.03],
        [a, 1.05, 0.03],
      ],
      [
        [b, low + 0.2, -out],
        [a, low + 0.1, -out],
        [a, 1.05, -0.03],
        [b, 1.05, -0.03],
      ],
    ];
    faces(m, sheets, netting(), true, ([x, y]) => [(x - a) / (b - a), y / 1.05]);
    for (let i = 0; i < 4; i++)
      bead(m, 0.06, i % 2 ? "#e2703a" : WHITE, a + 0.12 + i * 0.24, low + 0.02, out + 0.02);
  }
  return m;
}

/** Three lobster pots, one on top. */
function pots(): Model {
  const m = new Model();
  for (const [x, y, z, turn] of [
    [-0.24, 0, 0.02, 0.1],
    [0.25, 0, 0.08, -0.2],
    [-0.02, 0.21, 0.04, 0.3],
  ] as const) {
    const p = m.part([x, y, z], turn);
    p.box([0.42, 0.04, 0.3], WOOD, [0, 0, 0], 0);
    if (full())
      for (const s of [-0.18, 0, 0.18])
        hoop(p, 0.14, 0.014, "#7f9a8c", [s, 0.03, 0], Math.PI).rotation.y = Math.PI / 2;
    const half = [
      [-0.14, 0.03],
      [0.14, 0.03],
      [0.1, 0.13],
      [0, 0.17],
      [-0.1, 0.13],
    ] as const;
    slab(p, half, 0.36, "#5f7f74", [-0.18, 0, 0]).rotation.y = Math.PI / 2;
  }
  return m;
}

/** A smokehouse no bigger than a wardrobe. */
function smokehouse(): Model {
  const m = new Model();
  const p = m.part([0.1, 0, 0.1]);
  const tar = "#4a3d35";
  block(p, 0.9, 1.15, 0.8, clad(tar, "boards"));
  saddle(p.part([0, 0, 0], Math.PI / 2), {
    x0: -0.52,
    x1: 0.52,
    front: 0.56,
    back: -0.56,
    eave: 1.12,
    rise: 0.42,
    color: BROWN,
    thick: 0.06,
  });
  block(p, 0.24, 0.5, 0.24, clad("#a5523f", "brick"), 0.1, 1.2, -0.1);
  p.part([0.1, 1.8, -0.1]).userData.smoke = true;
  lettering(p, "RØGERI", 0.7, 0.17, [0, 0.98, 0.41], tar, "#f3e2ba", false);
  block(p, 0.46, 0.72, 0.03, clad("#6b5243", "boards"), 0, 0.06, 0.4);
  return m;
}

function fishCrates(): Model {
  const m = new Model();
  const blue = "#6f9fb4";
  crate(m, -0.12, 0, -0.16, 0.42, 0.1, blue);
  crate(m, 0.3, 0, 0.12, 0.34, 0.5, blue);
  crate(m, -0.08, 0.345, -0.18, 0.3, -0.2, blue);
  // Ice, and somebody's tail.
  m.box([0.24, 0.04, 0.24], "#e4eef2", [-0.08, 0.59, -0.18], 0).rotation.y = -0.2;
  block(m, 0.07, 0.05, 0.28, "#8fa6b4", -0.02, 0.62, -0.14).rotation.y = 0.5;
  return m;
}

function caskPile(): Model {
  const m = new Model();
  barrel(m, -0.45, 0, 0.1);
  barrel(m, 0.02, 0, 0.02, { r: 0.17, h: 0.4 });
  barrel(m, 0.55, 0, 0.12, { lie: 0.6 });
  return m;
}

/** The bell they ring in fog, on an arm that reaches out over the way along the pier. */
function fogBell(): Model {
  const m = new Model();
  const [x, z] = [0.1, 0.1];
  block(m, 0.1, 1.35, 0.1, WOOD_DARK, x, 0, z);
  block(m, 0.46, 0.07, 0.07, WOOD_DARK, x + 0.17, 1.28, z);
  const swings = moving(m, "bell", [x + 0.28, 1.28, z]);
  swings.add(bell(0.26));
  swings.box([0.016, 0.36, 0.016], "#d9c69c", [0, -0.6, 0], 0);
  return m;
}

/** The pole at the harbour mouth. Its flag goes by the sun (`oldtown3d-uses.ts`), and the pennant has the night. */
function flagpole(): Model {
  const m = new Model();
  const high = 3.4;
  m.cyl(0.13, 0.12, clad(STONE_LIGHT, "stone"), [0, 0, 0], 0.12, 8);
  m.cyl(0.05, high, WHITE, [0, 0, 0], 0.03, 8);
  m.ball(0.06, GOLD, [0, high + 0.04, 0], [1, 1, 1], 7);
  dannebrog(m, 1, 0.04, high - 0.45, 0, -0.45);
  const pennant = moving(m, "pennant", [0, high - 0.12, 0], -0.45);
  pennant.visible = false;
  addMesh(pennant, vimpel(1.7, 0.15), clothOfFlags());
  return m;
}

/** What stands on the boards, by its id in `OLD_TOWN_THINGS` without the `old-town.` before it. */
export const QUAY_MODELS: Record<string, () => Model> = {
  coffee: () => marketStall("coffee", "KAFFE"),
  fish: () => marketStall("fish", "FISK"),
  crates: fishCrates,
  crane,
  barrels: caskPile,
  pots,
  "nets-west": netRack,
  "nets-east": netRack,
  smokehouse,
  "pots-east": pots,
  "fog-bell": fogBell,
  flagpole,
};
