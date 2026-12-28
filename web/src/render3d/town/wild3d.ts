/**
 * What stands about in the lanes, the meadows and the woods round the town: boulders, dry stone walls, firewood, and
 * the glade's campfire with its logs and shelter. In the shooter these are cover, and `core/src/fps/solids.ts` has
 * their sizes: change one with the other.
 */
import * as THREE from "three";
import { C } from "../../art/palette.ts";
import { clad } from "../kit/cladding.ts";
import { fireCard } from "../kit/fire.ts";
import { geometryDetail, glow, Model, seeded, ticks, toon } from "../kit/kit.ts";
import { cast } from "./cast3d.ts";

const STONES = ["#8f8a80", "#9b958a", "#847f77", "#a39c8e"];

/** A ball of few faces, pushed in and out, flat side down: `w` by `h` by `d`. */
function rock(seed: number, w: number, h: number, d: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, geometryDetail() ? detail : 0);
  const p = g.getAttribute("position");
  const rnd = seeded(seed);
  // Corners that meet must move together: each is pushed by where it is, not by which face it belongs to.
  const [a, b, c] = [rnd() * 6, rnd() * 6, rnd() * 6];
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const k = 1 + 0.13 * Math.sin(x * 2.7 + a) + 0.11 * Math.sin(y * 3.1 + b) + 0.1 * Math.sin(z * 2.9 + c);
    p.setXYZ(i, (x * k * w) / 2, Math.max(-0.08, ((y * k + 0.72) * h) / 1.76), (z * k * d) / 2);
  }
  g.computeVertexNormals();
  return g;
}
function laid(g: THREE.BufferGeometry, roll: number): THREE.Mesh {
  const color = STONES[Math.floor(roll * STONES.length)]!;
  const m = new THREE.Mesh(g, geometryDetail() ? clad(color, "rock") : toon(color));
  m.castShadow = m.receiveShadow = true;
  return m;
}
/** A knocked-about stone. */
const stone = (seed: number, w: number, h: number, d: number, detail = 1): THREE.Mesh =>
  laid(rock(seed, w, h, d, detail), seeded(seed + 3)());

const moulds: THREE.BufferGeometry[] = [];
const MOULDS = 24;
/** A stone in a wall. There are thousands of those: they come out of a few moulds, stretched to their places. */
function wallStone(rnd: () => number, w: number, h: number, d: number): THREE.Mesh {
  const i = Math.floor(rnd() * MOULDS);
  let g = moulds[i];
  if (!g) {
    g = rock(i * 13, 1, 1, 1, 0);
    g.userData.shared = true;
    moulds[i] = g;
  }
  const m = laid(g, rnd());
  m.scale.set(w, h, d);
  return m;
}

/** A boulder, a good step up to its top and as wide as a tile. */
export function boulder(seed: number): Model {
  const m = new Model();
  const rnd = seeded(seed);
  const big = 0.86 + rnd() * 0.16;
  const main = stone(seed, big, 0.66 + rnd() * 0.14, big * (0.84 + rnd() * 0.12), 2);
  main.rotation.y = rnd() * Math.PI;
  m.add(main);
  const small = stone(seed + 7, 0.34, 0.24, 0.3);
  small.position.set(big * 0.44, 0, 0.26);
  m.add(small);
  // Moss on its shoulder.
  m.ball(0.2, C.leaf, [-0.12, 0.5, 0.1], [1.2, 0.34, 1], 7).userData.plain = true;
  return m;
}

/** Which sides of a tile of wall go on into the next one. */
export interface Joins {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
}

/** One tile of dry stone wall, hip high: two courses of field stones and a row of caps, broken off where it ends. */
export function stoneWall(seed: number, joins: Joins): Model {
  const m = new Model();
  const along = !(joins.up || joins.down);
  const [from, to] = along
    ? [joins.left ? -0.5 : -0.4, joins.right ? 0.5 : 0.4]
    : [joins.down ? -0.5 : -0.4, joins.up ? 0.5 : 0.4];
  const turn = along ? 0 : Math.PI / 2;
  const like = seed % WALLS;
  const run = geometryDetail()
    ? courses(seed, from, to)
    : cast(`wall:${like}:${from}:${to}`, () => courses(like, from, to));
  run.rotation.y = turn;
  m.add(run);
  return m;
}
/** Medium's walls repeat after this many. */
const WALLS = 6;
/** The stones of a tile of wall, laid along x. */
function courses(seed: number, from: number, to: number): Model {
  const run = new Model();
  const rnd = seeded(seed);
  const long = to - from;
  run.box([long, 0.42, 0.24], clad("#77726a", "rock"), [(from + to) / 2, 0, 0], 0.03);
  for (let row = 0; row < 3; row++) {
    const n = 3 + (row % 2);
    for (let i = 0; i < n; i++) {
      const w = (long / n) * (0.94 + rnd() * 0.1);
      const s = wallStone(rnd, w, 0.2, 0.36 - row * 0.03);
      s.position.set(from + ((i + 0.5) / n) * long, row * 0.155, (rnd() - 0.5) * 0.03);
      s.rotation.y = (rnd() - 0.5) * 0.3;
      run.add(s);
    }
  }
  return run;
}

/** Firewood stacked a tile long under a tarred board: as high as a chest. `along` z rather than x. */
export function woodpile(seed: number, alongZ: boolean): Model {
  const m = new Model();
  const pile = m.part([0, 0, 0], alongZ ? Math.PI / 2 : 0);
  const rnd = seeded(seed);
  const ends = ["#d9b487", "#caa275", "#e2c196", "#bf9468"];
  pile.box([0.98, 0.06, 0.6], C.woodDark, [0, 0, 0], 0.01);
  const rows = geometryDetail() ? 6 : 4;
  const r = 0.72 / rows / 2;
  for (let row = 0; row < rows; row++) {
    const n = Math.floor(0.98 / (r * 2)) - (row % 2);
    for (let i = 0; i < n; i++) {
      const x = -((n - 1) * r) + i * r * 2;
      const y = 0.06 + r + row * r * 1.86;
      // Its pale sawn ends stick out of the bark a hair, front and back.
      const [z, half] = [(rnd() - 0.5) * 0.05, 0.27 + rnd() * 0.03];
      const log = pile.part([x, y, z - half]);
      log.rotation.x = Math.PI / 2;
      log.cyl(r * 0.8, half * 2, ends[Math.floor(rnd() * ends.length)]!, [0, 0, 0], r * 0.8, 7);
    }
  }
  pile.box([0.97, 0.7, 0.5], "#5d4637", [0, 0.06, 0], 0.01);
  const lid = pile.box([1.08, 0.05, 0.72], "#4a4540", [0, 0.82, 0], 0.01);
  lid.rotation.x = 0.07;
  return m;
}

/** A log to sit on, its ends sawn. */
export function logSeat(turn: number): Model {
  const m = new Model();
  const log = m.part([0, 0, 0], turn);
  const lying = log.part([0.48, 0.16, 0]);
  lying.rotation.z = Math.PI / 2;
  lying.cyl(0.18, 0.96, geometryDetail() ? clad("#6f5644", "grain") : "#6f5644", [0, 0, 0], 0.17, 9);
  lying.cyl(0.145, 0.98, "#d9b487", [0, -0.01, 0], 0.145, 9);
  return m;
}

/** The campfire: a ring of stones, crossed logs and, always, a fire. */
export function campfire(): Model {
  const m = new Model();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const s = stone(i + 31, 0.2, 0.17, 0.18, 0);
    s.position.set(Math.cos(a) * 0.4, 0, Math.sin(a) * 0.4);
    m.add(s);
  }
  m.cyl(0.34, 0.02, "#2b2522", [0, 0.005, 0], 0.34, 12);
  for (let i = 0; i < 4; i++) {
    const log = m.part([0, 0.07, 0], (i / 4) * Math.PI + 0.3);
    const stick = log.cyl(0.05, 0.56, "#4a3a2e", [0, 0, 0], 0.045, 7);
    stick.rotation.z = Math.PI / 2 - 0.2;
  }
  if (geometryDetail()) {
    const big = fireCard(0.62, 0.8);
    big.position.y = 0.08;
    const small = fireCard(0.34, 0.44, false);
    small.position.set(0.14, 0.06, 0.08);
    m.add(big, small);
  } else {
    const cones = [0, 1, 2].map((i) => {
      const c = m.cyl(
        0.13 - i * 0.03,
        0.42 - i * 0.08,
        glow(i ? "#ffd45a" : "#ff8a3c"),
        [0, 0.06, 0],
        0.01,
        6,
      );
      c.userData.live = true;
      return c;
    });
    ticks.push((t) => {
      for (const [i, c] of cones.entries()) c.scale.setScalar(0.85 + 0.2 * Math.sin(t * (9 + i * 3) + i));
    });
  }
  return m;
}

/** The shelter: three tiles wide, a tile deep, open to the south, under a roof of split logs with moss on it. */
export function shelter(): Model {
  const m = new Model();
  const log = (w: number, h: number, d: number, at: [number, number, number]) =>
    m.box([w, h, d], geometryDetail() ? clad("#7b5f49", "grain") : "#7b5f49", at, 0.02);
  log(2.9, 0.12, 1.1, [0, 0, -0.02]);
  for (let i = 0; i < 6; i++) log(2.9, 0.15, 0.1, [0, 0.12 + i * 0.155, -0.5]);
  for (const s of [-1, 1])
    for (let i = 0; i < 7; i++) log(0.1, 0.15, 1.02 - i * 0.02, [s * 1.4, 0.12 + i * 0.155, -0.02]);
  for (const x of [-1.38, 0, 1.38]) log(0.12, 1.24, 0.12, [x, 0.1, 0.46]);
  const roof = m.part([0, 1.18, 0]);
  roof.rotation.x = 0.24;
  for (let i = 0; i < 9; i++)
    roof.box([3.2, 0.07, 0.17], i % 2 ? "#5f4938" : "#6b5341", [0, 0, -0.68 + i * 0.17], 0.02);
  for (const [x, z, w] of [
    [-0.9, -0.3, 0.7],
    [0.5, 0.1, 0.9],
    [1.1, -0.4, 0.5],
  ] as const)
    roof.ball(w / 2, C.leafDark, [x, 0.06, z], [1, 0.12, 0.6], 8).userData.plain = true;
  // Two sleeping bags, rolled out.
  m.box([0.5, 0.07, 0.9], "#b3512f", [-0.7, 0.12, 0], 0.03);
  m.box([0.5, 0.07, 0.9], "#3f6f8a", [0.55, 0.12, 0], 0.03);
  return m;
}
