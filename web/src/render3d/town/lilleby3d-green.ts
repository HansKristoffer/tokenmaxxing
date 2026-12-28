/**
 * What stands on Lille By's green and along its street (`lilleby3d.ts`): the flagpole, the long table, the stall, the
 * signs, the ice-cream van, the goal, the ducks and their house. Feet at y = 0, fronts towards +z. What moves when it is
 * used comes in a piece of its own, for `lilleby3d-uses.ts` to move.
 */
import type { SeasonLook } from "@tokenmaxxing/core/seasons.ts";
import * as THREE from "three";
import { clad } from "../kit/cladding.ts";
import { canvasTexture, glow, Model, painted, toon, type V3 } from "../kit/kit.ts";
import {
  arched,
  board,
  crown,
  dannebrog,
  fill,
  isFull,
  letter,
  P,
  Pile,
  put,
  SANS,
  stone,
} from "./lilleby3d-shapes.ts";
import { nightGlow } from "./props.ts";

const boards = (color: string = P.plank) => clad(color, "boards");

/** How high the flagpole is to its knob. */
export const POLE_HIGH = 5;
export function flagpole(): Model {
  const m = new Model();
  for (const [seed, x, z] of [
    [3, -0.2, 0.1],
    [4, 0.2, 0.12],
    [1, 0.02, -0.22],
  ].slice(isFull() ? 0 : 2) as V3[])
    stone(m, seed, [x, 0, z], [0.32, 0.22, 0.3]);
  m.box([0.2, 0.5, 0.12], "#d9d4c8", [0, 0, 0], 0);
  m.cyl(0.055, POLE_HIGH - 0.1, "#fbf9f2", [0, 0.1, 0], 0.03, 8);
  m.ball(0.075, P.gold, [0, POLE_HIGH + 0.05, 0], [1, 1, 1], 8);
  m.box([0.012, POLE_HIGH - 0.8, 0.012], "#cfc8b8", [0.075, 0.75, 0.02], 0);
  m.box([0.14, 0.03, 0.03], P.granite, [0.05, 0.95, 0.03], 0);
  return m;
}

/** One stone of the bystævne: low and broad, worn flat by eight hundred years of meetings. */
export function meetingStone(seed: number): Model {
  const m = new Model();
  const color = ["#97918a", "#8a8580", "#a1978b"][seed % 3];
  stone(m, seed, [0, -0.03, 0], [0.84, 0.42, 0.66], { color, turn: seed * 0.9, isFine: true });
  return m;
}

/** Genforeningsstenen: a raw boulder with a polished face, and a chain in front of it. */
export function reunionStone(): Model {
  const m = new Model();
  stone(m, 2, [0, 0, 0], [0.74, 1.3, 0.5], { color: "#8d8580", turn: 0.25, isFine: true });
  const face = m.part([0.02, 0.34, 0.2]);
  face.rotation.x = -0.12;
  arched(face, 0.42, 0.5, "#5b5558", [0, 0, 0], 0.06);
  board(face, "1920", 0.36, 0.36, [0, 0.2, 0.034], (g, W, H) => {
    fill(g, "#5b5558", W, H);
    letter(g, "1920", W / 2, H * 0.36, H * 0.42, { color: "#f0cf6a" });
    letter(g, "GENFORENINGEN", W / 2, H * 0.72, H * 0.13, { color: "#f0cf6a", max: W * 0.96 });
  });
  if (!isFull()) return m;
  for (const x of [-0.42, 0.42]) m.box([0.09, 0.3, 0.09], clad("#a59d92", "stone"), [x, 0, 0.36], 0);
  m.box([0.78, 0.025, 0.025], "#3c3a3c", [0, 0.2, 0.36], 0);
  return m;
}

/** The box with feed for the ducks, and the sign about the bread. */
export function feeder(): Model {
  const m = new Model();
  m.box([0.1, 0.62, 0.1], P.oak, [0, 0, 0], 0);
  m.box([0.4, 0.34, 0.3], boards(P.green), [0, 0.5, 0], 0);
  m.box([0.46, 0.05, 0.38], "#24513c", [0, 0.86, 0], 0).rotation.x = 0.16;
  m.box([0.2, 0.06, 0.1], "#3a3634", [0, 0.54, 0.17], 0);
  const sign = m.part([0, 0.92, -0.02]);
  sign.box([0.07, 0.5, 0.05], P.oak, [0, -0.3, -0.05], 0);
  sign.box([0.72, 0.36, 0.04], P.white, [0, 0.02, 0], 0);
  board(
    sign,
    "feeder",
    0.68,
    0.32,
    [0, 0.2, 0.024],
    (g, W, H) => {
      fill(g, P.white, W, H);
      const print = { color: "#1f2a38", family: SANS, max: W * 0.92 };
      letter(g, "ÆNDERNE MÅ IKKE", W / 2, H * 0.24, H * 0.21, print);
      letter(g, "FODRES MED BRØD", W / 2, H * 0.5, H * 0.21, print);
      letter(g, "Hilsen ænderne", W / 2, H * 0.8, H * 0.17, { color: P.green, weight: "italic 600" });
    },
    320,
  );
  return m;
}

/** The ducks' own house on its raft, the water's surface at y = 0. */
export function duckHouse(): Model {
  const m = new Model();
  m.box([0.8, 0.07, 0.62], boards("#9a7046"), [0, 0.02, 0], 0);
  m.box([0.44, 0.3, 0.36], clad("#b5402f", "clap"), [0, 0.09, -0.06], 0);
  arched(m, 0.17, 0.2, "#2a2024", [0, 0.09, 0.125]);
  for (const s of [-1, 1]) {
    const lid = m.part([0, 0.56, -0.06]);
    lid.rotation.z = s * 0.66;
    lid.box([0.36, 0.04, 0.5], "#4b4a50", [s * -0.17, 0, 0], 0);
    if (isFull()) m.box([0.04, 0.3, 0.04], P.white, [s * 0.21, 0.09, 0.12], 0);
  }
  m.box([0.24, 0.02, 0.26], boards(), [0, 0.03, 0.4], 0).rotation.x = 0.28;
  return m;
}
/** Where a gnome stands on the duck house, from its middle. */
export const DUCK_HOUSE_STEP: V3 = [0.28, 0.09, 0.16];

/** A duck afloat, its breast towards +z. */
export function duck(isDrake: boolean): Model {
  const m = new Model();
  const [body, wing, head] = isDrake ? ["#c4beb4", "#8d8880", "#2f6b4a"] : ["#a98357", "#866440", "#96703f"];
  m.box([0.18, 0.11, 0.3], body, [0, -0.02, -0.02], 0.02);
  if (isDrake) m.box([0.16, 0.09, 0.09], "#6b4030", [0, 0, 0.11], 0);
  if (isFull()) for (const x of [-0.09, 0.09]) m.box([0.03, 0.06, 0.18], wing, [x, 0.03, -0.04], 0);
  m.box([0.1, 0.05, 0.08], isDrake ? "#f1ede2" : wing, [0, 0.06, -0.18], 0).rotation.x = 0.5;
  m.box([0.075, 0.1, 0.075], head, [0, 0.07, 0.13], 0);
  m.box([0.09, 0.09, 0.11], head, [0, 0.14, 0.145], 0);
  m.box([0.05, 0.022, 0.08], "#e0a83c", [0, 0.16, 0.22], 0);
  return m;
}

/** The long table's top, above which the glasses stand. */
export const TABLE_TOP = 0.57;
/** The long table, five tiles along x, laid for more people than are coming: white paper, flags, layer cake. */
export function longTable(): Model {
  const m = new Model();
  m.box([4.9, 0.05, 0.86], boards(), [0, 0.5, 0], 0);
  m.box([4.94, 0.02, 0.7], "#fdfbf5", [0, 0.55, 0], 0);
  for (const s of [-1, 1]) m.box([0.02, 0.13, 0.7], "#f1ede2", [s * 2.47, 0.44, 0], 0);
  for (const x of [-2, 0, 2]) m.box([0.07, 0.5, 0.7], P.oak, [x, 0, 0], 0);
  // Plates and knives are on the paper: nobody has ever looked closer than that.
  board(m, "places", 4.92, 0.68, [0, TABLE_TOP + 0.003, 0], places, 110).rotation.x = -Math.PI / 2;
  const cake = m.part([0.02, TABLE_TOP, 0]);
  if (isFull()) {
    cake.cyl(0.19, 0.05, "#d9a35f", [0, 0, 0], 0.19, 10);
    cake.cyl(0.195, 0.05, "#fff6e6", [0, 0.05, 0], 0.195, 10);
    cake.cyl(0.19, 0.04, "#d9a35f", [0, 0.1, 0], 0.19, 10);
  }
  cake.cyl(0.2, isFull() ? 0.05 : 0.19, "#fffaf0", [0, isFull() ? 0.14 : 0, 0], 0.18, 10);
  for (let i = 0; i < (isFull() ? 6 : 1); i++)
    cake.box([0.045, 0.05, 0.045], P.red, [Math.cos(i * 1.05) * 0.12, 0.19, Math.sin(i * 1.05) * 0.12], 0);
  const flags = dannebrog();
  for (const x of isFull() ? [-1.55, 0.42, 1.55] : [0.42]) {
    m.box([0.1, 0.02, 0.1], P.gold, [x, TABLE_TOP, 0], 0);
    m.box([0.014, 0.42, 0.014], P.white, [x, TABLE_TOP, 0], 0);
    m.plane(0.2, 0.15, flags, [x + 0.1, TABLE_TOP + 0.33, 0]).rotation.y = -0.4;
  }
  if (!isFull()) return m;
  for (const [x, color, high] of [
    [-1.05, "#3e7d4f", 0.2],
    [-0.5, "#3e7d4f", 0.2],
    [0.95, "#dfeaf0", 0.24],
    [1.95, "#3e7d4f", 0.2],
    [-2.1, "#3e7d4f", 0.2],
  ] as const) {
    m.box([0.07, high, 0.07], color, [x, TABLE_TOP, 0.02], 0);
    m.box([0.03, 0.07, 0.03], color, [x, TABLE_TOP + high, 0.02], 0);
  }
  for (const [x, color] of [
    [-1.3, "#e6cf8a"],
    [1.25, "#7fb04f"],
    [2.2, "#d9343c"],
  ] as const) {
    m.cyl(0.1, 0.08, P.white, [x, TABLE_TOP, 0], 0.14, 8);
    m.cyl(0.12, 0.03, color, [x, TABLE_TOP + 0.07, 0], 0.09, 6);
  }
  return m;
}
/** Nine places a side, painted. */
function places(g: CanvasRenderingContext2D, W: number, H: number): void {
  fill(g, "#fdfbf5", W, H);
  for (let i = 0; i < 9; i++)
    for (const s of [0.22, 0.78]) {
      const [x, y, r] = [W * (0.07 + i * 0.1075), H * s, H * 0.15];
      for (const [k, color] of [
        [1, "#2f5f9e"],
        [0.84, "#ffffff"],
        [0.62, "#dbe5ee"],
        [0.55, "#ffffff"],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.arc(x, y, r * k, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#aab4bc";
      g.fillRect(x - r * 1.45, y - r * 0.8, 2, r * 1.6);
      g.fillRect(x + r * 1.35, y - r * 0.8, 2, r * 1.6);
      g.fillStyle = P.red;
      g.fillRect(x - r * 0.3, y - r * 0.2, r * 0.6, r * 0.4);
    }
}
/** The glasses on it, beer and snaps, their feet at y = 0: they go up together. */
export function glasses(): Model {
  const m = new Model();
  const n = isFull() ? 9 : 3;
  for (let i = 0; i < n; i++)
    for (const s of [-1, 1])
      m.box(
        [0.045, 0.1, 0.045],
        (i + s) % 3 ? "#e8b23e" : "#dceaf0",
        [(i - (n - 1) / 2) * (4.77 / n) + 0.16, 0, s * 0.11],
        0,
      );
  return m;
}

/** A plank bench, `len` long along x. */
export function bench(len: number): Model {
  const m = new Model();
  m.box([len, 0.05, 0.3], boards(), [0, 0.32, 0], 0);
  for (const s of [-1, 1]) m.box([0.07, 0.32, 0.26], P.oak, [s * (len / 2 - 0.25), 0, 0], 0);
  return m;
}
/** The white bench by the pond. */
export function pondBench(): Model {
  const m = new Model();
  if (!isFull()) m.box([1.7, 0.05, 0.4], P.white, [0, 0.32, 0.06], 0);
  for (const z of isFull() ? [-0.08, 0.06, 0.2] : []) m.box([1.7, 0.035, 0.11], P.white, [0, 0.33, z], 0);
  for (const y of isFull() ? [0.48, 0.64] : [0.6])
    m.box([1.7, 0.11, 0.035], P.white, [0, y, -0.2], 0).rotation.x = -0.14;
  for (const x of [-0.7, 0.7]) {
    m.box([0.07, 0.33, 0.4], "#dcd6c8", [x, 0, 0.05], 0);
    m.box([0.07, 0.78, 0.06], "#dcd6c8", [x, 0, -0.17], 0);
  }
  return m;
}

const BULBS = ["#ffcf5a", "#ff7a66", "#8fe08a", "#8ec6ff"].map((color) => {
  const lit = glow(color);
  lit.userData = { shared: true, hot: 0.5 };
  return { color, lit };
});
/** A string of small paper Dannebrogs from `a` to `b`, sagging by `sag`, with coloured lamps (kulørte lamper) between. */
export function guirlande(m: Model, a: THREE.Vector3, b: THREE.Vector3, sag: number): void {
  const n = Math.round(a.distanceTo(b) / (isFull() ? 0.34 : 0.8));
  const at = (f: number) =>
    a
      .clone()
      .lerp(b, f)
      .add(new THREE.Vector3(0, -4 * sag * f * (1 - f), 0));
  const turn = Math.atan2(a.z - b.z, b.x - a.x);
  const string = new Pile();
  const paper = new THREE.PlaneGeometry(0.15, 0.2);
  for (let i = 0; i < n; i++) {
    const [p, q] = [at(i / n), at((i + 1) / n)];
    const mid: V3 = [(p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2];
    string.lean(mid, [0, turn, 0]);
    const slope = Math.atan2(q.y - p.y, Math.hypot(q.x - p.x, q.z - p.z));
    string.box([p.distanceTo(q) + 0.01, 0.014, 0.014], P.lime, [0, 0, 0], [0, 0, slope]);
    if (i % 2 === 0) string.add(paper, dannebrog(), [0, -0.1, 0.004], [0, 0, -Math.PI / 2]);
    else if (isFull()) {
      const { color, lit } = BULBS[(i >> 1) % BULBS.length]!;
      nightGlow(m.part(mid, turn).box([0.07, 0.09, 0.07], color, [0, -0.1, 0], 0), lit);
    }
  }
  string.into(m);
}

/** A tray from the stall, full: strawberries, eggs or potatoes. */
export function tray(color: string, load: string): Model {
  const m = new Model();
  const it = new Pile();
  it.box([0.24, 0.07, 0.3], color, [0, 0, 0]);
  if (!isFull()) it.box([0.2, 0.05, 0.26], load, [0, 0.06, 0]);
  for (let i = 0; i < (isFull() ? 6 : 0); i++)
    it.box(
      [0.075, 0.06, 0.075],
      load,
      [((i % 2) - 0.5) * 0.1, 0.06, -0.09 + Math.floor(i / 2) * 0.09],
      [0, i, 0],
    );
  it.into(m);
  return m;
}
/** Where the tray one takes stands in the stall, and the slot in the tin. */
export const TRAY_AT: V3 = [-0.01, 0.66, 0.04];
export const TIN_AT: V3 = [0.3, 0.85, 0.08];
/** What the stall has: its sign, the tray it stands in and what is in it. */
export interface Goods {
  sign: string;
  tray: string;
  load: string;
}
/** By the season (`core/src/seasons.ts`): nobody sells Danish strawberries at Christmas. */
export function goodsOf({ turn, dormant }: SeasonLook): Goods {
  if (dormant > 0.5) return { sign: "GRØNKÅL", tray: "#8a6239", load: "#3f6b45" };
  if (turn > 0.15) return { sign: "ÆBLER", tray: "#8a6239", load: "#c8452e" };
  return { sign: "DANSKE JORDBÆR", tray: "#3f8a55", load: P.red };
}
/** The stall by the road (vejboden): two shelves under a sloping roof, and the tin. */
export function stall(goods: Goods): Model {
  const m = new Model();
  const w = 0.92;
  for (const x of [-w / 2, w / 2]) {
    m.box([0.06, 1.16, 0.06], P.white, [x, 0, 0.26], 0);
    m.box([0.06, 1.34, 0.06], P.white, [x, 0, -0.26], 0);
  }
  m.box([w, 0.96, 0.03], clad("#d9e4dc", "clap"), [0, 0.3, -0.27], 0);
  for (const y of [0.3, 0.62]) m.box([w, 0.04, 0.52], boards(), [0, y, 0], 0);
  m.box([w + 0.26, 0.05, 0.82], boards("#c2402f"), [0, 1.24, 0.02], 0).rotation.x = 0.27;
  for (const [x, y, color, load] of [
    [-0.29, 0.66, goods.tray, goods.load],
    [-0.29, 0.34, "#c9b48a", "#f0dcc2"],
    [-0.01, 0.34, "#8a6239", "#e0c98e"],
    [0.28, 0.34, "#8a6239", "#e0c98e"],
  ] as const) {
    const t = tray(color, load);
    t.position.set(x, y, 0.04);
    m.add(t);
  }
  m.cyl(0.09, 0.16, "#b9c2c9", [0.3, 0.66, 0.08], 0.09, 8);
  if (isFull()) m.cyl(0.095, 0.02, "#7f8a92", [0.3, 0.82, 0.08], 0.095, 8);
  // Along the front edge of the roof.
  const sign = m.part([0, 0.885, 0.45]);
  sign.box([0.94, 0.24, 0.03], P.white, [0, 0, 0], 0);
  board(
    sign,
    `stall ${goods.sign}`,
    0.9,
    0.2,
    [0, 0.12, 0.018],
    (g, W, H) => {
      fill(g, P.white, W, H);
      const max = W * 0.94;
      letter(g, goods.sign, W / 2, H * 0.32, H * 0.36, {
        color: P.red,
        weight: "800",
        family: SANS,
        max,
      });
      letter(g, "35 kr. · læg dem i dåsen", W / 2, H * 0.74, H * 0.28, {
        color: "#26304a",
        family: SANS,
        max,
      });
    },
    320,
  );
  return m;
}

/** What hangs on the notice board: where, how big, on which paper, and its lines (shares of the board). */
const NOTES: readonly (readonly [number, number, number, number, string, readonly string[]])[] = [
  [0.04, 0.06, 0.3, 0.52, "#fff6c9", ["BANKO", "torsdag kl. 19", "forsamlingshuset"]],
  [0.38, 0.06, 0.26, 0.4, "#ffffff", ["KAT VÆK", "grå, lyder ikke", "sit navn"]],
  [0.68, 0.08, 0.28, 0.46, "#ffd7d2", ["VEJFEST", "tag selv stol med"]],
  [0.38, 0.52, 0.26, 0.4, "#dff0ff", ["FUNDET", "ét kontekstvindue"]],
  [0.05, 0.64, 0.28, 0.3, "#ffffff", ["ZUMBA", "aflyst"]],
  [0.69, 0.6, 0.26, 0.32, "#e6f5d8", ["BRÆNDE", "sælges"]],
];
/** Opslagstavlen, under a small roof: everything that is happening, and some that has. */
export function noticeBoard(): Model {
  const m = new Model();
  for (const x of [-0.42, 0.42]) m.box([0.08, 1.3, 0.08], P.oak, [x, 0, 0], 0);
  m.box([0.92, 0.66, 0.06], boards("#2f5f4a"), [0, 0.52, 0], 0);
  board(
    m,
    "notices",
    0.84,
    0.58,
    [0, 0.85, 0.032],
    (g, W, H) => {
      fill(g, "#c79a63", W, H);
      for (const [x, y, w, h, paper, lines] of NOTES) {
        g.fillStyle = paper;
        g.fillRect(x * W, y * H, w * W, h * H);
        lines.forEach((line, i) => {
          const at = (y + (h * (i + 0.8)) / (lines.length + 0.6)) * H;
          const [size, weight] = i ? [H * 0.055, "600"] : [H * 0.085, "800"];
          const max = w * W * 0.92;
          letter(g, line, (x + w / 2) * W, at, size, { color: "#26304a", weight, family: SANS, max });
        });
      }
    },
    360,
  );
  for (const s of [-1, 1]) {
    const lid = m.part([0, 1.42, 0]);
    lid.rotation.x = s * 0.62;
    lid.box([1.1, 0.04, 0.28], clad("#8f4634", "tile"), [0, -0.02, s * 0.13], 0);
  }
  return m;
}

/** The slot of the post box, where a letter goes in, and its underside, where it comes out. */
export const SLOT_AT: V3 = [0, 0.905, 0.2];
/** The red post box on its post, a crown and a horn on it. */
export function postBox(): Model {
  const m = new Model();
  m.box([0.09, 0.62, 0.09], "#6f7378", [0, 0, -0.02], 0);
  m.box([0.44, 0.5, 0.32], P.red, [0, 0.5, 0], 0.02);
  const lid = m.cyl(0.16, 0.44, P.red, [0, 0, 0], 0.16, 10);
  lid.rotation.z = Math.PI / 2;
  lid.position.set(0.22, 1, 0);
  m.box([0.3, 0.05, 0.02], "#2b1416", [0, 0.88, 0.165], 0);
  m.box([0.36, 0.025, 0.05], "#a80d24", [0, 0.94, 0.175], 0);
  const badge = m.part([0, 0.6, 0.17]);
  if (isFull()) crown(badge, [0, 0.12, 0], 0.075);
  if (isFull())
    put(badge, new THREE.TorusGeometry(0.05, 0.014, 4, 8), P.gold, [0, 0.05, 0]).castShadow = false;
  return m;
}

/** The bus stop, two tiles along x: the sign, the timetable, and a bench that has seen no buses. */
export function busStop(): Model {
  const m = new Model();
  const post = -0.72;
  m.cyl(0.035, 1.72, P.steel, [post, 0, 0], 0.035, 6);
  const plate = m.part([post, 1.36, 0]);
  plate.box([0.5, 0.5, 0.035], "#1f5fa8", [0, 0, 0], 0);
  for (const turn of [0, Math.PI])
    board(plate.part([0, 0, 0], turn), "404", 0.46, 0.46, [0, 0.25, 0.02], busSign);
  m.box([0.3, 0.4, 0.04], "#dfe3e6", [post, 0.72, 0.03], 0);
  board(
    m,
    "timetable",
    0.26,
    0.36,
    [post, 0.92, 0.052],
    (g, W, H) => {
      fill(g, "#ffffff", W, H);
      const row = (words: string, y: number, size: number, color: string, weight: string) =>
        letter(g, words, W / 2, H * y, H * size, { color, weight, family: SANS, max: W * 0.9 });
      row("RUTE 404", 0.14, 0.12, "#1f5fa8", "800");
      row("07.12", 0.36, 0.16, "#26304a", "800");
      row("kun skoledage", 0.56, 0.09, "#26304a", "600");
      row("ikke uge 7", 0.7, 0.09, "#26304a", "600");
      row("ikke uge 42", 0.83, 0.09, "#26304a", "600");
    },
    360,
  );
  const seat = m.part([0.25, 0, -0.05]);
  if (!isFull()) seat.box([1.2, 0.04, 0.34], boards(), [0, 0.34, 0.03], 0);
  for (const z of isFull() ? [-0.09, 0.03, 0.15] : []) seat.box([1.2, 0.035, 0.1], boards(), [0, 0.34, z], 0);
  for (const x of [-0.45, 0.45]) seat.box([0.07, 0.34, 0.32], "#6f7378", [x, 0, 0.03], 0);
  m.cyl(0.13, 0.4, "#3d6f52", [-0.38, 0, -0.18], 0.15, 8);
  return m;
}
function busSign(g: CanvasRenderingContext2D, W: number, H: number): void {
  fill(g, "#1f5fa8", W, H);
  g.fillStyle = "#ffffff";
  g.beginPath();
  g.roundRect(W * 0.16, H * 0.14, W * 0.68, H * 0.42, 8);
  g.fill();
  for (const x of [0.31, 0.69]) {
    g.beginPath();
    g.arc(W * x, H * 0.57, W * 0.075, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = "#1f5fa8";
  for (let i = 0; i < 4; i++) g.fillRect(W * (0.21 + i * 0.155), H * 0.2, W * 0.115, H * 0.15);
  letter(g, "404", W / 2, H * 0.82, H * 0.26, { color: "#ffd84a", weight: "800", family: SANS });
}

/** Byskiltet as the Danish one is: the village in black on white over its name, and struck out in red on the back. */
export function townSign(): Model {
  const m = new Model();
  for (const x of [-0.42, 0.42]) m.cyl(0.03, 1.16, P.steel, [x, 0, 0], 0.03, 6);
  m.box([1.14, 0.56, 0.075], "#dfe3e6", [0, 0.62, 0], 0);
  for (const isBack of [false, true])
    board(
      m.part([0, 0, 0], isBack ? Math.PI : 0),
      `Lille By ${isBack}`,
      1.1,
      0.52,
      [0, 0.9, 0.041],
      (g, W, H) => {
        fill(g, "#ffffff", W, H);
        g.strokeStyle = "#15171c";
        g.lineWidth = 4;
        g.beginPath();
        g.roundRect(5, 5, W - 10, H - 10, 9);
        g.stroke();
        skyline(g, W, H);
        letter(g, "Lille By", W / 2, H * 0.76, H * 0.34, { color: "#15171c", family: SANS });
        if (!isBack) return;
        g.strokeStyle = "#d4202c";
        g.lineWidth = H * 0.075;
        g.beginPath();
        g.moveTo(W * 0.06, H * 0.92);
        g.lineTo(W * 0.94, H * 0.08);
        g.stroke();
      },
    );
  return m;
}
/** A stepped tower, roofs and two trees, in black. */
function skyline(g: CanvasRenderingContext2D, W: number, H: number): void {
  const ground = H * 0.52;
  g.fillStyle = "#15171c";
  const block = (x: number, w: number, h: number) => g.fillRect(x * W, ground - h * H, w * W, h * H);
  block(0.14, 0.72, 0.05);
  block(0.24, 0.07, 0.3);
  block(0.252, 0.046, 0.34);
  block(0.264, 0.022, 0.38);
  for (const [x, w, h, rise] of [
    [0.32, 0.13, 0.12, 0.13],
    [0.5, 0.15, 0.08, 0.13],
    [0.7, 0.1, 0.09, 0.1],
  ] as const) {
    block(x, w, h);
    g.beginPath();
    g.moveTo((x - 0.012) * W, ground - h * H);
    g.lineTo((x + w / 2) * W, ground - (h + rise) * H);
    g.lineTo((x + w + 0.012) * W, ground - h * H);
    g.fill();
  }
  for (const [x, y, r] of [
    [0.675, 0.16, 0.09],
    [0.19, 0.12, 0.07],
  ] as const) {
    g.beginPath();
    g.arc(W * x, ground - H * y, H * r, 0, Math.PI * 2);
    g.fill();
  }
}

/** A granite post in a way in: a person goes between two, a car does not. */
export function granitePost(): Model {
  const m = new Model();
  m.box([0.24, 0.54, 0.24], clad("#a39d95", "stone"), [0, 0, 0], 0);
  if (isFull()) m.box([0.17, 0.05, 0.17], clad("#b5afa6", "stone"), [0, 0.54, 0], 0);
  return m;
}

const VAN_BLUE = "#8ecbe6";
/** Where the van's bell hangs, its hatch is hinged and its cone stands, and where a gnome may stand on its roof. */
export const VAN_BELL: V3 = [0, 1.48, 0.3];
export const VAN_FLAP: V3 = [0.515, 1.08, -0.38];
export const VAN_CONE: V3 = [-0.12, 1.23, -0.62];
export const VAN_ROOF: V3 = [-0.25, 1.24, 0.02];
/** The ice-cream van, Hjem-AI, two tiles along z with its nose at +z and its hatch towards +x. */
export function van(): Model {
  const m = new Model();
  m.box([0.9, 0.16, 1.78], "#39424e", [0, 0.12, 0], 0);
  m.box([0.98, 0.92, 1.34], VAN_BLUE, [0, 0.24, -0.24], 0.05);
  m.box([0.98, 0.42, 0.5], VAN_BLUE, [0, 0.24, 0.66], 0.04);
  m.box([0.92, 0.5, 0.44], VAN_BLUE, [0, 0.62, 0.52], 0.04).rotation.x = -0.16;
  m.box([1, 0.1, 1.42], P.white, [0, 1.14, -0.22], 0.03);
  m.box([1, 0.1, 1.86], P.white, [0, 0.36, 0], 0);
  m.box([0.8, 0.36, 0.04], P.pane, [0, 0.72, 0.755], 0).rotation.x = -0.3;
  m.box([0.86, 0.08, 0.06], "#e6e9ec", [0, 0.26, 0.93], 0);
  for (const s of [-1, 1]) {
    m.box([0.02, 0.26, 0.26], P.pane, [s * 0.475, 0.74, 0.5], 0);
    m.box([0.14, 0.11, 0.03], "#fff3c8", [s * 0.34, 0.44, 0.92], 0);
    for (const z of [-0.56, 0.52]) {
      m.cyl(0.17, 0.14, "#25252b", [s * 0.42, 0.17, z], 0.17, 8).rotation.z = (-s * Math.PI) / 2;
      if (isFull())
        m.cyl(0.09, 0.02, "#e6e9ec", [s * 0.55, 0.17, z], 0.09, 6).rotation.z = (-s * Math.PI) / 2;
    }
  }
  const side = m.part([0.495, 0, -0.26], Math.PI / 2);
  nightGlow(side.box([0.74, 0.36, 0.02], "#39322e", [0.12, 0.7, 0], 0), "#ffd98a");
  side.box([0.8, 0.04, 0.16], P.white, [0.12, 0.67, 0.06], 0);
  if (isFull())
    for (const [x, color] of [
      [-0.1, "#f4b6c8"],
      [0.06, "#fdf3dd"],
      [0.22, "#8b5a3c"],
      [0.36, "#bfe3c4"],
    ] as const) {
      side.box([0.05, 0.1, 0.05], "#d9a35f", [x, 0.71, 0.06], 0);
      side.box([0.08, 0.08, 0.08], color, [x, 0.8, 0.06], 0);
    }
  const name = m.part([0.34, 1.23, -0.26], Math.PI / 2);
  name.box([1.32, 0.3, 0.05], P.white, [0, 0, 0], 0);
  for (const turn of [0, Math.PI])
    board(name.part([0, 0, 0], turn), "Hjem-AI roof", 1.28, 0.27, [0, 0.15, 0.028], vanName);
  board(m.part([-0.495, 0, -0.26], -Math.PI / 2), "Hjem-AI side", 1.16, 0.36, [0, 0.8, 0.004], vanName);
  m.box([0.3, 0.03, 0.05], "#39424e", [0, 1.48, 0.3], 0);
  for (const s of [-1, 1]) m.box([0.03, 0.26, 0.05], "#39424e", [s * 0.14, 1.24, 0.3], 0);
  return m;
}
function vanName(g: CanvasRenderingContext2D, W: number, H: number): void {
  fill(g, VAN_BLUE, W, H);
  letter(g, "Hjem-AI", W / 2, H * 0.55, H * 0.86, {
    color: P.red,
    weight: "italic 900",
    family: SANS,
    max: W * 0.94,
  });
}
/** Its bell, hung from the origin; the one the whole parish knows. */
export function vanBell(): Model {
  const m = new Model();
  m.cyl(0.1, 0.15, P.gold, [0, -0.17, 0], 0.05, 8);
  m.cyl(0.115, 0.03, P.gold, [0, -0.19, 0], 0.105, 8);
  return m;
}
/** Its hatch, hinged along z at the origin and opening towards +x. */
export function vanFlap(): Model {
  const m = new Model();
  const flap = m.part([0, 0, 0], Math.PI / 2);
  const cloth = new Pile();
  for (let i = 0; i < 6; i++)
    cloth.box([0.135, 0.03, 0.34], i % 2 ? P.white : P.red, [(i - 2.5) * 0.135, 0, 0.17]);
  cloth.into(flap);
  return m;
}
/** The cone on its roof, as tall as a child. */
export function vanCone(): Model {
  const m = new Model();
  const cone = m.part();
  cone.rotation.x = -0.3;
  cone.cyl(0.03, 0.34, "#d9a35f", [0, 0, 0], 0.13, 8);
  cone.ball(0.15, "#fdf3dd", [0, 0.4, 0], [1, 0.9, 1], 8);
  cone.ball(0.12, "#f4a9bf", [0, 0.54, 0], [1, 0.9, 1], 8);
  cone.box([0.04, 0.16, 0.08], "#8b5a3c", [0.07, 0.56, 0], 0).rotation.z = -0.3;
  return m;
}

const wheel = (m: Model, r: number, at: V3): void => {
  put(m, new THREE.TorusGeometry(r, r * 0.12, isFull() ? 4 : 3, isFull() ? 12 : 6), toon("#2b2a30"), at);
};
/** A bicycle leaning on something, its front wheel at +x. */
export function bike(color: string, hasBasket = false): Model {
  const m = new Model();
  for (const x of [-0.34, 0.34]) wheel(m, 0.2, [x, 0.22, 0]);
  const tube = (x0: number, y0: number, x1: number, y1: number, paint = color) => {
    const t = m.box(
      [Math.hypot(x1 - x0, y1 - y0), 0.035, 0.035],
      paint,
      [(x0 + x1) / 2, (y0 + y1) / 2, 0],
      0,
    );
    t.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  };
  tube(-0.34, 0.22, -0.04, 0.2);
  tube(-0.04, 0.2, 0.25, 0.5);
  tube(-0.13, 0.5, 0.25, 0.52);
  tube(-0.04, 0.2, -0.15, 0.56);
  tube(-0.34, 0.22, -0.13, 0.5);
  tube(0.34, 0.22, 0.23, 0.66, "#c9ced2");
  m.box([0.17, 0.05, 0.1], "#3a2c26", [-0.16, 0.57, 0], 0);
  m.box([0.05, 0.03, 0.36], "#c9ced2", [0.2, 0.67, 0], 0);
  if (hasBasket) m.box([0.2, 0.16, 0.22], clad("#b98d5a", "weave"), [0.36, 0.5, 0], 0);
  return m;
}
/** Where the cargo bike's bell sits on its bar. */
export const BIKE_BELL: V3 = [-0.02, 0.8, 0.14];
/** The cargo bike (ladcykel), its box in front between two wheels at +x, rye bread in it. */
export function cargoBike(): Model {
  const m = new Model();
  wheel(m, 0.19, [-0.42, 0.21, 0]);
  for (const z of [-0.27, 0.27]) wheel(m, 0.19, [0.2, 0.21, z]);
  m.box([0.58, 0.3, 0.46], boards("#6f5238"), [0.24, 0.22, 0], 0);
  m.box([0.6, 0.04, 0.48], "#2f3338", [0.24, 0.51, 0], 0);
  for (const [x, color] of [
    [0.1, "#c98a45"],
    [0.26, "#8a4c2a"],
    [0.4, "#c98a45"],
  ] as const)
    m.box([0.12, 0.1, 0.3], color, [x, 0.55, 0], 0);
  m.box([0.44, 0.04, 0.04], "#24262c", [-0.22, 0.24, 0], 0).rotation.z = 0.06;
  m.box([0.38, 0.04, 0.04], "#24262c", [-0.3, 0.4, 0], 0).rotation.z = -1.1;
  m.box([0.17, 0.05, 0.12], "#3a2c26", [-0.36, 0.6, 0], 0);
  m.box([0.04, 0.26, 0.04], "#c9ced2", [-0.04, 0.5, 0], 0);
  m.box([0.05, 0.035, 0.46], "#c9ced2", [-0.05, 0.75, 0], 0);
  return m;
}

/** The goal's mouth: how wide and high it is, and how deep its net. */
export const GOAL = { wide: 1.84, high: 1.12, deep: 0.62 } as const;
export function goal(): Model {
  const m = new Model();
  const { wide, high, deep } = GOAL;
  for (const s of [-1, 1]) {
    m.cyl(0.04, high, P.white, [(s * wide) / 2, 0, 0.25], 0.04, 6);
    const stay = m.box([0.03, Math.hypot(high, deep), 0.03], "#dcd8ce", [(s * wide) / 2, 0, 0.25 - deep], 0);
    stay.rotation.x = Math.atan2(deep, high);
  }
  const bar = m.cyl(0.04, wide + 0.08, P.white, [0, 0, 0], 0.04, 6);
  bar.rotation.z = Math.PI / 2;
  bar.position.set(wide / 2 + 0.04, high, 0.25);
  return m;
}
/** Its net, hung from the bar: `rest` is how it hangs, for a ball to push out of shape. */
export function net(): { mesh: THREE.Mesh; rest: Float32Array } {
  const { wide, high, deep } = GOAL;
  const holes = canvasTexture(
    32,
    32,
    (g) => {
      g.clearRect(0, 0, 32, 32);
      g.fillStyle = "#ffffff";
      g.fillRect(0, 0, 32, 4);
      g.fillRect(0, 0, 4, 32);
    },
    true,
  );
  holes.wrapS = holes.wrapT = THREE.RepeatWrapping;
  const long = Math.hypot(high, deep);
  const back = new THREE.PlaneGeometry(wide, long, 6, 4).rotateX(Math.atan2(deep, high));
  back.translate(0, high / 2, 0.25 - deep / 2);
  const uv = back.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 15, uv.getY(i) * 10);
  const mat = painted(holes);
  Object.assign(mat, { transparent: true, opacity: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const mesh = new THREE.Mesh(back, mat);
  return { mesh, rest: Float32Array.from(back.getAttribute("position").array) };
}
/** The ball, leather, about its own middle. */
export function football(): Model {
  const m = new Model();
  m.ball(0.12, "#f7f4ec", [0, 0, 0], [1, 1, 1], 10);
  if (!isFull()) return m;
  for (const [x, y, z] of [
    [0, 0.09, 0],
    [0.08, 0.01, 0.05],
    [-0.07, 0, 0.065],
    [0.02, -0.05, 0.08],
    [0.05, 0.01, -0.08],
  ] as const)
    m.box([0.06, 0.06, 0.06], "#26262c", [x, y - 0.03, z], 0);
  return m;
}

/** The kro's parasol, in the brewery's green. */
export function parasol(): Model {
  const m = new Model();
  m.cyl(0.2, 0.08, "#5f6368", [0, 0, 0], 0.2, 8);
  m.box([0.05, 1.75, 0.05], P.white, [0, 0, 0], 0);
  const [reach, ribs] = [0.95, 8];
  const rim = (i: number): V3 => {
    const a = (i / ribs) * Math.PI * 2;
    return [Math.cos(a) * reach, 1.52, Math.sin(a) * reach];
  };
  for (const [half, color] of ["#2c6b46", "#f4efe2"].entries()) {
    const pos: number[] = [];
    for (let i = half; i < ribs; i += 2) pos.push(0, 1.86, 0, ...rim(i + 1), ...rim(i));
    const cloth = new THREE.BufferGeometry();
    cloth.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    cloth.computeVertexNormals();
    const mat = toon(color).clone();
    mat.userData = {};
    mat.side = THREE.DoubleSide;
    put(m, cloth, mat);
  }
  return m;
}
