/**
 * The houses of Lille By (`lilleby3d.ts`): the church with its gate and graves, the kro, the baker's, the farmhouse, the
 * allotments' huts and the glasshouse. A house's origin is on the ground in the middle of its front wall and it looks
 * towards +z, unless it says otherwise.
 */
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { glass, glow, Model, seeded, tint, type V3 } from "../kit/kit.ts";
import { plant } from "./foliage3d.ts";
import {
  arched,
  board,
  crown,
  fill,
  flowerHead,
  isFull,
  letter,
  P,
  Pile,
  pane,
  put,
  sash,
  spandrel,
  stepped,
  thatch,
  tiled,
  walls,
} from "./lilleby3d-shapes.ts";
import { nightGlow } from "./props.ts";

const foot = () => clad("#8b8680", "rock");
const step = () => clad("#a9a196", "stone");
const limewash = (color: string) => clad(color, "plaster");

function chimney(m: Model, [x, y, z]: V3, h: number, color: string = P.lime): void {
  const c = m.part([x, y, z]);
  c.box([0.4, h, 0.4], limewash(color), [0, 0, 0], 0);
  c.box([0.5, 0.1, 0.5], clad(P.brick, "brick"), [0, h, 0], 0);
  if (isFull()) c.box([0.26, 0.03, 0.26], "#2b2422", [0, h + 0.1, 0], 0);
  c.part([0, h + 0.14, 0]).userData.smoke = true;
}

/** Hollyhocks (stokroser) against a wall, `n` of them along `len`, taller than a child. */
export function hollyhocks(m: Model, at: V3, len: number, most: number, seed: number): void {
  const rnd = seeded(seed);
  const n = isFull() ? most : Math.ceil(most / 3);
  const pinks = ["#d8487a", "#f2a3bd", "#9e2f50", "#f6e7ea", "#e8688f"];
  const bed = new Pile();
  for (let i = 0; i < n; i++) {
    const [x, z] = [((i + 0.5) / n - 0.5) * len + (rnd() - 0.5) * 0.12, rnd() * 0.12];
    const tall = 0.75 + rnd() * 0.45;
    bed.lean([x, 0, z], [0, 0, (rnd() - 0.5) * 0.12]);
    bed.box([0.03, tall, 0.03], "#5c8f45", [0, 0, 0]);
    for (const s of isFull() ? [-1, 1] : [])
      bed.box([0.15, 0.02, 0.11], P.leaf, [s * 0.07, 0.17 + s * 0.05, 0.03], [0.5, 0, s * 0.45]);
    const pink = pinks[Math.floor(rnd() * pinks.length)]!;
    // Open at the foot, still in bud at the top.
    const heads = isFull() ? 5 : 2;
    for (let k = 0; k < heads; k++) {
      const f = k / (heads - 1);
      const isBud = isFull() && k === heads - 1;
      const on: V3 = [(k % 2 ? 1 : -1) * 0.035, tall * (0.42 + 0.56 * f), 0.03];
      flowerHead(bed, 0.088 - f * 0.05, isBud ? "#87b35a" : pink, on, isBud ? undefined : "#f4e6a0");
    }
  }
  bed.into(m.part(at));
}

/** Where the church's bell hangs, from the north-west corner of its ground. */
export const BELL_AT: V3 = [1.34, 4.32, 2.32];
/** Where jackdaws sit until it rings: along the tower's ridge. */
export const TOWER_RIDGE: V3 = [1.34, 6.35, 1.5];

/**
 * The church, limewashed under red tiles: a tower with stepped gables in the west, nave, lower choir, and the porch
 * (våbenhuset) in the south. Its origin is the north-west corner of its eight by three tiles. The bell is `churchBell`.
 */
export function church(): Model {
  const m = new Model();
  const lime = limewash(P.lime);
  const shade = "#d9d2c2";
  // The tower. Its top storey is open to the south and the east, and shuttered on the sides nobody sees.
  const [wide, floor, top] = [2.44, 3.35, 4.62];
  const t = m.part([1.34, 0, 1.5]);
  t.box([wide + 0.16, 0.34, wide + 0.16], foot(), [0, 0, 0], 0);
  t.box([wide, floor, wide], lime, [0, 0, 0], 0);
  const pier = 0.78;
  const gap = wide - pier * 2;
  for (const x of [-1, 1])
    for (const z of [-1, 1])
      t.box([pier, top - floor, pier], lime, [(x * (wide - pier)) / 2, floor, (z * (wide - pier)) / 2], 0);
  for (let i = 0; i < (isFull() ? 4 : 2); i++) {
    const side = t.part([0, 0, 0], (i * Math.PI) / 2);
    spandrel(side, gap + 0.01, top - floor - 0.55, gap, 0.3, lime, [0, floor + 0.55, wide / 2 - 0.151]);
    if (i > 1) side.box([gap, top - floor - 0.05, 0.08], "#6b5a4b", [0, floor, wide / 2 - 0.4], 0);
    side.box([gap + 0.1, 0.06, 0.12], clad("#c9c2b2", "stone"), [0, floor - 0.02, wide / 2], 0);
  }
  t.box([wide - 0.5, 0.02, wide - 0.5], "#4a3d33", [0, floor + 0.002, 0], 0);
  t.box([wide + 0.08, 0.1, wide + 0.08], lime, [0, top, 0], 0);
  // Its saddle roof between two stepped gables, blind niches (blændinger) in the one that shows.
  const rise = 1.5;
  tiled(t.part([0, 0, 0], Math.PI / 2), wide - 0.5, wide, top + 0.1, rise, P.tile, 0.1);
  for (const s of [-1, 1]) {
    const gable = t.part([0, 0, s * (wide / 2 - 0.13)], s < 0 ? Math.PI : 0);
    stepped(gable, wide, top + 0.1, rise, 5, 0.27, lime);
    if (s < 0 || !isFull()) continue;
    for (const [x, h] of [
      [-0.42, 0.62],
      [0, 1.12],
      [0.42, 0.62],
    ] as const)
      arched(gable, 0.24, h, shade, [x, top + 0.24, 0.142]);
    for (const x of [-0.8, 0.8]) gable.box([0.05, 0.42, 0.03], "#3a383b", [x, 2.5, 0.15], 0);
  }
  // What is behind Medium's two openings: nothing one could see the sky through.
  if (!isFull()) t.box([0.1, top - floor, wide], lime, [-wide / 2 + 0.05, floor, 0], 0);
  // The low oak door the rope is behind.
  arched(t, 0.3, 0.62, "#4a4a55", [0, 1.7, wide / 2 + 0.01]);
  arched(t, 0.66, 1.12, shade, [0, 0, wide / 2 + 0.01]);
  arched(t, 0.52, 1.02, clad("#5b4634", "boards"), [0, 0, wide / 2 + 0.02]);
  t.box([0.7, 0.07, 0.3], foot(), [0, 0, wide / 2 + 0.18], 0);
  const cock = t.part([0, top + 1.92, wide / 2 - 0.13]);
  cock.box([0.03, 0.5, 0.03], "#2c2a2c", [0, 0, 0], 0);
  cock.box([0.34, 0.12, 0.03], P.gold, [0, 0.46, 0], 0);
  cock.box([0.1, 0.16, 0.03], P.gold, [0.13, 0.54, 0], 0);
  if (isFull()) cock.box([0.12, 0.22, 0.03], P.gold, [-0.17, 0.52, 0], 0).rotation.z = 0.4;

  const nave = hall(m.part([4.55, 0, 1.5]), [4.05, 2.7, 1.95, 1.62], 0.3, 5);
  for (const x of [-1.35, 1.2]) churchWindow(nave.side, x, 0.78, 1.36, 0.34, 0.78, shade);
  const choir = hall(m.part([7.17, 0, 1.5]), [1.5, 2.1, 1.5, 1.2], 0.2, 4);
  churchWindow(choir.side, 0.1, 0.62, 1.06, 0.28, 0.6, shade);
  churchWindow(choir.gable, 0, 0.62, 0.13, 0.3, 0.72, shade);

  const porch = m.part([4.5, 0, 3.42]);
  const along = porch.part([0, 0, 0], Math.PI / 2);
  walls(along, 1.05, 1.2, 1.02, 0.72, lime);
  tiled(along, 0.9, 1.2, 1.02, 0.72, P.tile, 0.1);
  const front = porch.part([0, 0, 0.45]);
  stepped(front, 1.24, 1.02, 0.72, 3, 0.2, lime);
  arched(front, 0.62, 0.98, shade, [0, 0, 0.11]);
  arched(front, 0.5, 0.9, clad("#4b5d4a", "boards"), [0, 0, 0.12]);
  if (isFull()) for (const y of [0.24, 0.62]) front.box([0.34, 0.035, 0.02], "#2c2a2c", [-0.06, y, 0.13], 0);
  front.box([0.7, 0.07, 0.3], foot(), [0, 0, 0.2], 0);
  return m;
}

/** Nave or choir: walls under a tiled roof, their east gable stepped. The parts its windows go on. */
function hall(
  m: Model,
  [w, d, h, rise]: readonly [number, number, number, number],
  inset: number,
  steps: number,
): { side: Model; gable: Model } {
  const lime = limewash(P.lime);
  m.box([w + 0.1, 0.24, d + 0.12], foot(), [0, 0, 0], 0);
  walls(m, w, d, h, rise, lime);
  tiled(m, w - inset, d, h, rise, P.tile, 0.15);
  const gable = m.part([w / 2 - 0.12, 0, 0], Math.PI / 2);
  stepped(gable, d + 0.06, h, rise, steps, 0.25, lime);
  return { side: m, gable };
}

/** A small round-headed window, lit by candles after dark. */
function churchWindow(m: Model, x: number, y: number, z: number, w: number, h: number, shade: string): void {
  arched(m, w + 0.14, h + 0.12, shade, [x, y - 0.05, z]);
  nightGlow(arched(m, w, h, "#5f7f95", [x, y, z + 0.01]), "#ffcf7a");
  if (!isFull()) return;
  m.box([0.025, h - 0.04, 0.01], "#33303a", [x, y, z + 0.014], 0);
  m.box([w, 0.025, 0.01], "#33303a", [x, y + h * 0.5, z + 0.014], 0);
}

/** The bell on its beam, hung from the origin: it swings about x, out over the churchyard. */
export function churchBell(): Model {
  const m = new Model();
  m.box([0.98, 0.1, 0.1], P.oak, [0, -0.04, 0], 0);
  m.cyl(0.25, 0.4, "#c79a45", [0, -0.55, 0], 0.13, 10);
  m.cyl(0.29, 0.08, "#e0b760", [0, -0.62, 0], 0.26, 10);
  m.cyl(0.11, 0.09, "#c79a45", [0, -0.16, 0], 0.04, 8);
  m.box([0.06, 0.12, 0.06], "#4a4240", [0, -0.7, 0], 0);
  return m;
}

/** The churchyard's gate (kirkelågen): two pillars, an arch between them and a wicket that stands open. */
export function churchGate(): Model {
  const m = new Model();
  const lime = limewash(P.lime);
  for (const s of [-1, 1]) {
    m.box([0.62, 1.06, 0.46], lime, [s * 0.84, 0, 0], 0);
    m.box([0.7, 0.16, 0.54], foot(), [s * 0.84, 0, 0], 0);
  }
  spandrel(m, 2.3, 0.66, 1.06, 0.4, lime, [0, 1, 0]);
  for (const s of [-1, 1]) {
    const cap = m.part([0, 1.66, 0]);
    cap.rotation.x = s * 0.5;
    cap.box([2.44, 0.06, 0.36], clad(P.tile, "tile"), [0, 0.06, s * 0.16], 0);
  }
  if (!isFull()) return m;
  for (const [x, turn] of [
    [-0.52, -1.15],
    [0.52, 1.25],
  ] as const) {
    const leaf = m.part([x, 0.06, 0], turn);
    const w = -Math.sign(x) * 0.5;
    for (let i = 0; i < 4; i++)
      leaf.box([0.05, 0.78 + (i % 2) * 0.04, 0.03], "#2f3a36", [(w * (i + 0.5)) / 4, 0, 0], 0);
    for (const y of [0.14, 0.6]) leaf.box([0.5, 0.05, 0.04], "#2f3a36", [w / 2, y, 0], 0);
  }
  return m;
}

/**
 * Graves over `w` by `d` tiles round the origin, each in its own clipped box hedge with raked gravel in it, and flowers;
 * under cut spruce in winter, as every grave in the country is.
 */
export function graves(w: number, d: number, seed: number, isWinter: boolean): Model {
  const m = new Model();
  const rnd = seeded(seed);
  const n = Math.round(w / 0.94);
  const [a, b] = [0.41, 0.39];
  const plot = new Pile();
  const gravel = clad("#b9ae9c", "gravel");
  for (let j = 0; j < d; j++)
    for (let i = 0; i < n; i++) {
      const [x, z] = [((i + 0.5) / n - 0.5) * w, (j - (d - 1) / 2) * 0.98];
      plot.lean([x, 0, z]);
      const box = clad(["#4c7040", "#44683b", "#547847"][Math.floor(rnd() * 3)]!, "turf");
      if (isFull())
        for (const s of [-1, 1]) {
          plot.box([a * 2 + 0.1, 0.2, 0.1], box, [0, 0, s * b]);
          plot.box([0.1, 0.2, b * 2 - 0.1], box, [s * a, 0, 0]);
        }
      plot.box([a * 2 - 0.1, 0.03, b * 2 - 0.1], gravel, [0, isFull() ? 0.01 : 0.09, 0]);
      headstone(m.part([x, 0, z]), rnd);
      const bloom = ["#e8588f", "#f5d14a", "#fbf7ef", "#b04a8a"][Math.floor(rnd() * 4)]!;
      for (const at of isFull() ? [-0.12, 0.02, 0.14] : []) {
        const color = isWinter ? "#2d5140" : rnd() < 0.3 ? "#5f9a48" : bloom;
        const size: V3 = isWinter ? [0.22, 0.05, 0.3] : [0.1, 0.1 + rnd() * 0.05, 0.1];
        plot.box(size, color, [at, 0.03, 0.08 + rnd() * 0.1], [0, isWinter ? at * 4 : 0, 0]);
      }
    }
  plot.into(m);
  if (!isFull()) m.box([w, 0.1, d], "#4c7040", [0, 0, 0], 0);
  return m;
}
function headstone(g: Model, rnd: () => number): void {
  const color = ["#7d7a7c", "#a59d92", "#5f5c60", "#8f8a86"][Math.floor(rnd() * 4)]!;
  const kind = rnd();
  if (kind < 0.55 && isFull())
    arched(g, 0.34, 0.34 + rnd() * 0.12, clad(color, "stone"), [0, 0.02, -0.18], 0.11);
  else if (kind < 0.8) g.box([0.4, 0.3, 0.12], clad(color, "stone"), [0, 0.02, -0.18], 0);
  else {
    g.box([0.05, 0.44, 0.05], "#f3efe6", [0, 0.02, -0.18], 0);
    g.box([0.24, 0.05, 0.05], "#f3efe6", [0, 0.3, -0.18], 0);
  }
}

/** The kro's ridge, from its front door: where a gnome may turn up. */
export const KRO_RIDGE: V3 = [1.2, 3.2, -1.25];

/** Lille By Kro: long, low and yellow under thatch, a gabled loft over the door. Seven tiles by three. */
export function kro(): Model {
  const m = new Model();
  const [w, d, h, rise] = [6.5, 2.5, 1.42, 1.5];
  const lime = limewash(P.yellow);
  const house = m.part([0, 0, -d / 2]);
  house.box([w + 0.06, 0.22, d + 0.06], P.tar, [0, 0, 0], 0);
  walls(house, w, d, h, rise, lime, 0.55);
  thatch(house, w, d, h, rise, { cut: 0.55 });
  const loft = m.part([0, 0, -0.72], Math.PI / 2);
  walls(loft, 1.5, 1.95, 2.1, 0.92, lime, 1, 1.2);
  thatch(loft, 1.44, 1.95, 2.1, 0.92, { over: 0.16, sticks: false });
  for (const x of [-2.72, -1.78, 1.78, 2.72]) {
    sash(m, [x, 0.6, 0.03]);
    // Geraniums on the sill, as in every window in the country.
    if (isFull())
      for (const s of [-0.11, 0.1]) {
        m.box([0.1, 0.08, 0.03], "#b0603c", [x + s, 0.6, 0.065], 0);
        m.box([0.14, 0.09, 0.03], s > 0 ? "#d63b46" : "#e8688f", [x + s, 0.69, 0.066], 0);
      }
  }
  for (const s of [-1, 1]) {
    const gable = m.part([(s * w) / 2, 0, -d / 2], (s * Math.PI) / 2);
    for (const x of isFull() ? [-0.5, 0.5] : [0]) sash(gable, [x, 0.6, 0.01]);
    if (isFull()) sash(gable, [0, 1.52, 0.01], 0.34, 0.4);
  }
  sash(m, [0, 2.12, 0.05], 0.42, 0.44);
  // The double door with its fanlight, two steps up.
  m.box([1.12, 1.3, 0.07], P.white, [0, 0.1, 0.02], 0);
  for (const s of [-1, 1]) {
    m.box([0.46, 0.96, 0.06], clad(P.green, "boards"), [s * 0.24, 0.14, 0.05], 0);
    pane(m, [0.28, 0.34, 0.02], [s * 0.24, 0.66, 0.085]);
    if (!isFull()) continue;
    m.box([0.28, 0.3, 0.02], tint(P.green, 0.16), [s * 0.24, 0.24, 0.085], 0);
    m.box([0.05, 0.05, 0.05], P.gold, [s * 0.06, 0.56, 0.1], 0);
  }
  pane(m, [0.94, 0.16, 0.04], [0, 1.17, 0.045]);
  m.box([1.5, 0.1, 0.62], step(), [0, 0, 0.3], 0);
  m.box([1.2, 0.09, 0.36], step(), [0, 0.1, 0.2], 0);
  const name = m.part([0, 1.52, 0.09]);
  name.box([1.82, 0.42, 0.07], P.green, [0, 0, 0], 0);
  board(name, "kro", 1.76, 0.36, [0, 0.21, 0.04], (g, W, H) => {
    fill(g, "#23523c", W, H);
    g.strokeStyle = P.gold;
    g.lineWidth = 4;
    g.strokeRect(7, 7, W - 14, H - 14);
    letter(g, "LILLE BY KRO", W / 2, H * 0.43, H * 0.5, { color: "#ffdf86", max: W * 0.86 });
    letter(g, "KGL. PRIVILEGERET 1734", W / 2, H * 0.78, H * 0.17, { color: "#f1e2b4", weight: "600" });
  });
  crown(name, [0, 0.42, 0], 0.11);
  for (const s of [-1, 1]) {
    nightGlow(m.box([0.14, 0.2, 0.14], "#f5e3ad", [s * 0.86, 1, 0.18], 0), "#ffe28a");
    m.box([0.18, 0.04, 0.24], P.tar, [s * 0.86, 1.2, 0.13], 0);
    chimney(m, [s * 2.15, h + 0.9, -d / 2 - 0.1], 1.05);
  }
  roses(m, [
    [-3, 5],
    [-2.25, 12],
    [2.26, 22],
    [1.24, 9],
  ]);
  return m;
}
/** Roses at a wall's foot, `[x, seed]` each. */
function roses(m: Model, at: readonly (readonly [number, number])[]): void {
  if (!isFull()) return;
  for (const [x, seed] of at) {
    const rose = plant("bloom", seed, 0.72);
    rose.position.set(x, 0, 0.16);
    m.add(rose);
  }
}

/** The baker's gold kringle under its crown, about `r` from its middle: one rope of dough, crossed. */
function kringle(m: Model, at: V3, r: number): void {
  const k = m.part(at);
  // Up through the knot, round a loop, along the bottom, round the other loop and down through the knot.
  const half: [number, number][] = [
    [-0.36, -0.5],
    [-0.1, -0.12],
    [0.14, 0.2],
    [0.36, 0.44],
    [0.62, 0.4],
    [0.76, 0.08],
    [0.66, -0.3],
    [0.38, -0.58],
  ];
  const rope = [...half, [0, -0.66] as const, ...half.toReversed().map(([x, y]) => [-x, y] as const)];
  const over = (i: number) => (i < 3 ? 0.09 : i > rope.length - 4 ? -0.09 : 0);
  const curve = new THREE.CatmullRomCurve3(
    rope.map(([x, y], i) => new THREE.Vector3(x * r, y * r, over(i) * r)),
  );
  put(k, new THREE.TubeGeometry(curve, isFull() ? 34 : 14, r * 0.125, isFull() ? 5 : 3), P.gold);
  crown(k, [0, r * 0.66, 0], r * 0.42);
}

/** What is in the baker's window, three shelves of it, painted. */
function cakes(g: CanvasRenderingContext2D, W: number, H: number): void {
  fill(g, "#5a3d2a", W, H);
  const tones = ["#c98a45", "#e2b36a", "#8a4c2a", "#f3ddc0", "#d9747f", "#b8712f"];
  for (let j = 0; j < 3; j++) {
    const y = H * (0.31 + j * 0.32);
    for (let i = 0; i < 9; i++) {
      const [x, w, h] = [W * (0.03 + i * 0.106), W * 0.085, H * (0.1 + ((i * 7 + j) % 3) * 0.035)];
      g.fillStyle = tones[(i * 2 + j * 3) % tones.length]!;
      g.beginPath();
      g.roundRect(x, y - h, w, h, [w * 0.4, w * 0.4, 3, 3]);
      g.fill();
      g.fillStyle = (i + j) % 3 ? "rgba(255,255,255,0.35)" : P.red;
      g.fillRect(x + w * 0.25, y - h + 2, w * 0.5, h * 0.22);
    }
    g.fillStyle = "#efe2c8";
    g.fillRect(0, y, W, H * 0.045);
  }
}

/** The baker's: red brick with its gable to the street, the kringle over the door. Four tiles by three. */
export function baker(): Model {
  const m = new Model();
  const [w, d, h, rise] = [3.5, 2.6, 1.62, 1.55];
  const house = m.part([0, 0, -d / 2], Math.PI / 2);
  walls(house, d, w, h, rise, clad(P.brick, "brick"));
  tiled(house, d, w, h, rise, "#8f4634", 0.18, 0.14, P.white);
  m.box([w + 0.08, 0.2, d + 0.08], foot(), [0, 0, -d / 2], 0);
  m.box([w + 0.02, 0.08, 0.06], P.white, [0, h + 0.06, 0.01], 0);
  const shop = m.part([-0.62, 0.52, 0.03]);
  shop.box([1.66, 1, 0.06], P.white, [0, -0.06, 0], 0);
  const shown = board(shop, "cakes", 1.52, 0.86, [0, 0.43, 0.034], cakes);
  nightGlow(shown, glow("#ffffff", (shown.material as THREE.MeshToonMaterial).map!));
  if (isFull()) for (const x of [-0.27, 0.27]) shop.box([0.035, 0.86, 0.06], P.white, [x, 0, 0.02], 0);
  m.box([0.78, 1.24, 0.06], P.white, [1.02, 0.1, 0.02], 0);
  m.box([0.62, 1.1, 0.06], clad("#2f5f86", "boards"), [1.02, 0.1, 0.05], 0);
  pane(m, [0.44, 0.56, 0.03], [1.02, 0.56, 0.075]);
  m.box([1, 0.1, 0.4], step(), [1.02, 0, 0.2], 0);
  // The awning over all of it, in stripes.
  const blind = m.part([0, 1.62, 0.04]);
  blind.rotation.x = 0.5;
  const cloth = new Pile();
  const stripes = isFull() ? 12 : 6;
  for (let i = 0; i < stripes; i++) {
    const [wide, color] = [3.42 / stripes, i % 2 ? P.white : "#3a7d5c"];
    const x = (i - (stripes - 1) / 2) * wide;
    cloth.box([wide, 0.035, 0.66], color, [x, 0, 0.33]);
    if (isFull()) cloth.box([wide, 0.12, 0.03], color, [x, -0.1, 0.65]);
  }
  cloth.into(blind);
  board(m, "bageri", 1.5, 0.36, [0, 2.02, 0.012], (g, W, H) => {
    fill(g, "#8d4231", W, H);
    letter(g, "BAGERI", W / 2, H * 0.55, H * 0.78, { color: "#fbf3e2", max: W * 0.94 });
  });
  sash(m, [0, 2.34, 0.02], 0.32, 0.36);
  const arm = m.part([w / 2 - 0.12, 1.98, 0.1]);
  arm.box([0.05, 0.05, 0.86], P.tar, [0, 0.5, 0.36], 0);
  kringle(arm.part([0, 0.48, 0.56], Math.PI / 4), [0, -0.4, 0], 0.34);
  chimney(m, [-0.95, h + 0.6, -d + 0.5], 1.2, "#b45f45");
  return m;
}

/**
 * The farmhouse: limewash between blue timber, thatched, its half door ajar at the top. Seven tiles by three.
 * Hollyhocks along it, but not in winter.
 */
export function farmhouse(isWinter: boolean): Model {
  const m = new Model();
  const [w, d, h, rise] = [6.5, 2.45, 1.36, 1.5];
  const house = m.part([0, 0, -d / 2]);
  house.box([w + 0.06, 0.2, d + 0.06], P.tar, [0, 0, 0], 0);
  walls(house, w, d, h, rise, limewash("#f6f0e2"), 0.5);
  thatch(house, w, d, h, rise, { cut: 0.5, color: "#a99065" });
  const timber = (wall: Model, len: number, posts: number) => {
    const beams = new Pile();
    for (let i = 0; i <= posts; i++)
      beams.box([0.1, h - 0.2, 0.05], P.blue, [(i / posts - 0.5) * (len - 0.1), 0.2, 0.012]);
    beams.box([len, 0.09, 0.05], P.blue, [0, 0.72, 0.01]);
    beams.box([len, 0.11, 0.06], P.blue, [0, h - 0.13, 0.012]);
    beams.into(wall);
  };
  timber(m, w, isFull() ? 9 : 4);
  if (isFull())
    for (const s of [-1, 1])
      m.box([0.08, 0.72, 0.045], P.blue, [s * (w / 2 - 0.3), 0.68, 0.01], 0).rotation.z = s * 0.72;
  for (const x of [-2.48, -1.42, 1.42, 2.48]) sash(m, [x, 0.72, 0.02], 0.42, 0.42);
  const door = clad("#3f7587", "boards");
  m.box([0.76, 1.16, 0.06], P.blue, [0, 0.04, 0.02], 0);
  m.box([0.62, 1.06, 0.05], "#2c2320", [0, 0.06, 0.035], 0);
  m.box([0.62, 0.52, 0.06], door, [0, 0.06, 0.05], 0);
  m.part([-0.31, 0.6, 0.08], -1.9).box([0.6, 0.5, 0.05], door, [0.3, 0, 0], 0);
  m.box([1, 0.08, 0.46], step(), [0, 0, 0.22], 0);
  for (const s of [-1, 1]) {
    const gable = m.part([(s * w) / 2, 0, -d / 2], (s * Math.PI) / 2);
    timber(gable, d, 3);
    gable.box([d * 0.8, 0.09, 0.05], P.blue, [0, h + 0.22, 0.012], 0);
    // The hatch the hay goes in at.
    gable.box([0.5, 0.56, 0.05], door, [0, h + 0.06, 0.03], 0);
    sash(gable, [-0.42, 0.78, 0.02], 0.34, 0.38);
    if (!isWinter) hollyhocks(gable, [0, 0, 0.2], d - 0.3, s > 0 ? 5 : 3, 31 + s);
  }
  if (!isWinter) for (const x of [1.7, -1.95]) hollyhocks(m, [x, 0, 0.22], 1.6, 3, Math.round(70 + x));
  chimney(m, [-0.7, h + 0.95, -d / 2], 1);
  return m;
}

interface Hut {
  color: string;
  roof: string;
  name: string;
}
/** An allotment's hut with its porch, two tiles by two: boards in a cheerful colour, a felt roof, a name. */
export function hut({ color, roof, name }: Hut): Model {
  const m = new Model();
  const [w, d, h, rise] = [1.78, 1.2, 1.02, 0.46];
  walls(m.part([0, 0, -d / 2 - 0.2]), w, d, h, rise, clad(color, "clap"));
  const felt = clad(roof, "boards");
  const ridge: V3 = [0, h + rise + 0.03, -d / 2 - 0.2];
  const back = m.part(ridge);
  back.rotation.x = -Math.atan2(rise, d / 2);
  back.box([w + 0.24, 0.05, 0.86], felt, [0, 0, -0.43], 0);
  // The front slope runs on over the porch, a little flatter.
  const front = m.part(ridge);
  front.rotation.x = Math.atan2(rise - 0.02, 1);
  front.box([w + 0.24, 0.05, 1.16], felt, [0, 0, 0.56], 0);
  front.box([w + 0.28, 0.1, 0.04], P.white, [0, -0.04, 1.14], 0);
  for (const s of [-1, 1]) {
    m.box([0.07, 1, 0.07], P.white, [s * (w / 2 - 0.03), 0, 0.28], 0);
    if (isFull()) m.box([0.06, h, 0.06], P.white, [(s * w) / 2, 0, -0.2], 0);
  }
  m.box([w + 0.1, 0.07, 0.62], clad(P.plank, "boards"), [0, 0, 0.04], 0);
  const face = m.part([0, 0.05, -0.19]);
  face.box([0.52, 0.86, 0.04], P.white, [0.38, 0, 0], 0);
  face.box([0.42, 0.8, 0.05], clad(tint(color, -0.3), "boards"), [0.38, 0, 0.005], 0);
  sash(face, [-0.38, 0.36, 0], 0.4, 0.38);
  sash(m.part([w / 2, 0.05, -d / 2 - 0.2], Math.PI / 2), [0, 0.4, 0.01], 0.36, 0.36);
  m.box([1.36, 0.22, 0.03], P.white, [0, 0.9, 0.33], 0);
  board(m, name, 1.34, 0.2, [0, 1.01, 0.347], (g, W, H) => {
    fill(g, P.white, W, H);
    letter(g, name, W / 2, H * 0.54, H * 0.72, { color: "#2d3550", max: W * 0.92 });
  });
  return m;
}

/** The glasshouse's sizes: across, deep, to its eaves, and its roof's rise. */
const GLASSHOUSE = [1.7, 1.3, 0.92, 0.46] as const;
/** The glasshouse, two tiles by two round its origin: white bars, tomatoes. Its west roof pane is `loosePane`. */
export function glasshouse(): Model {
  const m = new Model();
  const [w, d, h, r] = GLASSHOUSE;
  const slope = Math.hypot(r, d / 2);
  m.box([w + 0.06, 0.1, d + 0.06], step(), [0, 0, 0], 0);
  m.box([w - 0.1, 0.06, d - 0.1], "#5b4029", [0, 0.1, 0], 0);
  const sheet = glass("#cfeaf2", 0.3);
  const bars = isFull() ? 4 : 1;
  const frame = new Pile();
  for (const s of [-1, 1]) {
    m.box([w, h - 0.1, 0.015], sheet, [0, 0.1, (s * d) / 2], 0).castShadow = false;
    m.box([0.015, h - 0.1, d], sheet, [(s * w) / 2, 0.1, 0], 0).castShadow = false;
    const pitch = s * Math.atan2(r, d / 2);
    const lie = m.part([0, h + r, 0]);
    lie.rotation.x = pitch;
    lie.box([w * 0.75, 0.015, slope], sheet, [w * 0.125, 0, (s * slope) / 2], 0).castShadow = false;
    for (let i = 0; i <= bars; i++) {
      const x = (i / bars - 0.5) * w;
      frame.frame = null;
      frame.box([0.04, h - 0.1, 0.04], P.white, [x, 0.1, (s * d) / 2]);
      frame.lean([0, h + r, 0], [pitch, 0, 0]);
      frame.box([0.035, 0.035, slope], P.white, [x, 0, (s * slope) / 2]);
    }
    frame.frame = null;
    frame.box([w + 0.06, 0.05, 0.06], P.white, [0, h - 0.02, (s * d) / 2]);
  }
  frame.box([w + 0.06, 0.05, 0.05], P.white, [0, h + r - 0.02, 0]);
  for (let i = 0; i < (isFull() ? 5 : 2); i++) {
    frame.lean([(i - 2) * 0.32, 0.12, -0.25 + (i % 2) * 0.5]);
    frame.box([0.2, 0.62, 0.2], P.leaf, [0, 0, 0]);
    for (let k = 0; k < (isFull() ? 2 : 0); k++)
      frame.box([0.07, 0.07, 0.07], "#dc3d2c", [0.1 * (k % 2 ? 1 : -1), 0.14 + k * 0.17, 0.09]);
  }
  frame.into(m);
  return m;
}
/** The two panes at the glasshouse's west end, over the goal: the ones a ball goes through. */
export function loosePanes(): Model {
  const m = new Model();
  const [w, d, h, r] = GLASSHOUSE;
  const slope = Math.hypot(r, d / 2);
  const sheet = glass("#cfeaf2", 0.3);
  for (const s of [-1, 1]) {
    const lie = m.part([0, h + r, 0]);
    lie.rotation.x = s * Math.atan2(r, d / 2);
    lie.box([w * 0.25, 0.015, slope], sheet, [-w * 0.375, 0, (s * slope) / 2], 0).castShadow = false;
  }
  return m;
}
