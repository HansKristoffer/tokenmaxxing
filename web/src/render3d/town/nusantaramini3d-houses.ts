/**
 * Nusantara Mini's houses and gates, a region each. Every one stands with the middle of its ground at the origin and its
 * front along +z, but for the tongkonan, whose ridge runs along z with its front to the north, as a tongkonan's does.
 */
import * as THREE from "three";
import { glow } from "../kit/kit.ts";
import {
  ALANG,
  BAMBOO,
  BAMBOO_DARK,
  bend,
  board,
  boards,
  brick,
  type Cover,
  CREAM,
  clad,
  curved,
  cutout,
  facets,
  flare,
  GOLD,
  gable,
  genteng,
  grassHat,
  HIBISCUS,
  hip,
  IJUK,
  isLean,
  Kit,
  leaning,
  lit,
  mesh,
  PAPER_LIGHT,
  painted,
  pattern,
  picture,
  plain,
  pole,
  SAFFRON,
  type Size,
  STEEL,
  STRAW,
  stone,
  TEAK,
  TEAK_DARK,
  TEAK_LIGHT,
  thatch,
  toon,
  turned,
  type V3,
  WHITE,
} from "./nusantaramini3d-kit.ts";

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const PALE_BRICK = "#c9764f";
const DARK_BRICK = "#8f4330";

/** A small lamp on a hook, lit after dark. */
export function hangLamp(m: Kit, at: V3, lamp = 3, reach = 3.6): void {
  const p = m.part(at);
  p.box([0.012, 0.16, 0.012], "#2b2433", [0, 0.1, 0]);
  p.box([0.16, 0.03, 0.16], "#6b5226", [0, 0.1, 0]);
  lit(p.box([0.17, 0.14, 0.17], "#f3e2b4", [0, -0.04, 0]), "#ffd28a", { lamp, reach });
}

// MARK: Candi bentar, East Java

/** Each storey of the gate's roof: how far out from the cut, how thick, how high. */
const STOREYS = [
  [1.86, 1.24, 0.26],
  [1.5, 1.02, 0.24],
  [1.16, 0.82, 0.22],
  [0.84, 0.62, 0.2],
  [0.54, 0.42, 0.18],
] as const;

/**
 * Half a split gate, after Wringin Lawang at Trowulan: a tower of rubbed brick cut clean down the middle. It stands on
 * z = 0 to 3, its cut face at z = 0; turned about, it is the other half.
 */
export function candiBentar(): Kit {
  const m = new Kit();
  const [RED, PALE, DARK] = [brick(), brick(PALE_BRICK), brick(DARK_BRICK)];
  let y = 0;
  /** A course from the cut face out to `z`, `x` through. */
  const up = (z: number, x: number, h: number, p = RED) => {
    m.box([x, h, z], p, [0, y, z / 2]);
    y += h;
  };
  up(2.98, 1.84, 0.16, DARK);
  up(2.9, 1.74, 0.16);
  up(2.8, 1.62, 0.1, PALE);
  const body = y;
  up(2.06, 1.24, 1.16);
  for (const s of isLean() ? [] : [-1, 1]) {
    // Mouldings one inside the other on either face, and no figure: the brickwork is the ornament.
    m.box([0.05, 0.92, 1.42], PALE, [s * 0.635, body + 0.12, 1.05]);
    m.box([0.05, 0.78, 1.28], RED, [s * 0.65, body + 0.19, 1.05]);
    m.box([0.05, 0.6, 1.1], PALE, [s * 0.665, body + 0.28, 1.05]);
    m.box([0.05, 0.48, 0.98], RED, [s * 0.68, body + 0.34, 1.05]);
  }
  // The shoulder: a lower pier outside, with a little roof of its own.
  for (const [w, h, d, at, z, p] of [
    [1.06, 0.72, 0.72, 0, 2.42, RED],
    [1.2, 0.09, 0.8, 0.72, 2.42, PALE],
    [0.86, 0.14, 0.56, 0.81, 2.38, RED],
    [0.6, 0.12, 0.4, 0.95, 2.34, PALE],
    [0.3, 0.14, 0.24, 1.07, 2.32, RED],
  ] as const)
    m.box([w, h, d], p, [0, body + at, z]);
  up(2.16, 1.34, 0.08, PALE);
  up(2.28, 1.46, 0.08);
  up(2.38, 1.56, 0.09, DARK);
  for (const [z, x, h] of STOREYS) {
    up(z, x, h);
    const rim = y;
    if (isLean()) continue;
    up(z + 0.12, x + 0.14, 0.07, PALE);
    // A leaf of brick at each corner.
    for (const s of [-1, 1]) m.box([0.08, 0.16, 0.1], RED, [s * (x / 2 + 0.01), rim + 0.07, z + 0.01]);
  }
  up(0.36, 0.3, 0.08, DARK);
  up(0.28, 0.22, 0.16);
  up(0.34, 0.28, 0.05, PALE);
  up(0.18, 0.13, 0.14);
  return m;
}

/** A length of the quarter's wall along x: rubbed brick, a pale rail and a capping, with piers. */
export function brickWall(w: number): Kit {
  const m = new Kit();
  const h = 0.72;
  const PALE = brick(PALE_BRICK);
  m.box([w, 0.12, 0.5], brick(DARK_BRICK), [0, 0, 0]);
  m.box([w, h - 0.12, 0.34], brick(), [0, 0.12, 0]);
  m.box([w, 0.08, 0.46], PALE, [0, h, 0]);
  m.box([w, 0.06, 0.3], brick(), [0, h + 0.08, 0]);
  const n = Math.max(2, Math.round(w / 2.6) + 1);
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.24 + ((w - 0.48) * i) / (n - 1);
    m.box([0.46, h + 0.16, 0.5], brick(), [x, 0, 0]);
    if (isLean()) continue;
    m.box([0.56, 0.08, 0.6], PALE, [x, h + 0.16, 0]);
    m.box([0.34, 0.1, 0.36], brick(DARK_BRICK), [x, h + 0.24, 0]);
  }
  return m;
}

// MARK: Rumah gadang, West Sumatra

/** A tightening curl, the fern's tip that Minangkabau carving is made of. */
function curl(g: CanvasRenderingContext2D, x: number, y: number, r: number, c: string, way: number): void {
  g.strokeStyle = c;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let a = 0; a < 9; a += 0.4) {
    const k = r * (1 - a / 11);
    const [px, py] = [x + way * Math.cos(a) * k, y + Math.sin(a) * k];
    if (a) g.lineTo(px, py);
    else g.moveTo(px, py);
  }
  g.stroke();
}
const lozenge = (g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) => {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + w, y);
  g.lineTo(x, y + h);
  g.lineTo(x - w, y);
  g.fill();
};

/** A carved wall: rows of bamboo shoots, curled fern and ducks walking home, on red, and shutters thrown open. */
function ukiran(bays: number, hasWindows: boolean, wide = 384): THREE.MeshToonMaterial {
  return painted(
    picture(`ukiran|${bays}|${hasWindows}|${wide}`, wide, 96, (g) => {
      g.fillStyle = "#7a2a1e";
      g.fillRect(0, 0, wide, 96);
      const band = (y: number, h: number, bg: string, step: number, draw: (x: number) => void) => {
        g.fillStyle = bg;
        g.fillRect(0, y, wide, h);
        for (let x = 0; x < wide; x += step) draw(x);
        g.fillStyle = GOLD;
        g.fillRect(0, y, wide, 1);
        g.fillRect(0, y + h - 1, wide, 1);
      };
      // Pucuk rebung.
      band(0, 11, "#2b1c16", 8, (x) => {
        g.fillStyle = (x / 8) % 2 ? GOLD : "#d8d2bd";
        g.beginPath();
        g.moveTo(x, 10);
        g.lineTo(x + 4, 2);
        g.lineTo(x + 8, 10);
        g.fill();
      });
      // Kaluak paku.
      band(12, 17, "#8e2f22", 24, (x) => {
        curl(g, x + 6, 20.5, 5.4, GOLD, 1);
        curl(g, x + 18, 20.5, 5.4, "#4f9a5a", -1);
        g.fillStyle = CREAM;
        g.fillRect(x + 11, 19, 2, 3);
      });
      // Itiak pulang patang.
      band(68, 14, "#24352b", 15, (x) => {
        g.fillStyle = GOLD;
        g.beginPath();
        g.ellipse(x + 6, 76, 4, 2.4, 0, 0, 7);
        g.fill();
        g.fillRect(x + 9, 71, 2, 4);
        g.fillRect(x + 11, 71, 2, 1);
      });
      band(83, 13, "#8e2f22", 12, (x) => lozenge(g, x + 6, 89.5, 5, 4.5, (x / 12) % 2 ? CREAM : GOLD));
      const bay = wide / bays;
      for (let i = 0; i < bays; i++) {
        const x = i * bay;
        const c = x + bay / 2;
        g.fillStyle = "#93392a";
        g.fillRect(x + 3, 31, bay - 6, 35);
        if (hasWindows) {
          g.fillStyle = "#1c1512";
          g.fillRect(c - 7, 33, 14, 31);
          for (const s of [-1, 1]) {
            const left = s < 0 ? c - 17 : c + 7;
            g.fillStyle = "#2f6b4a";
            g.fillRect(left, 33, 10, 31);
            g.fillStyle = GOLD;
            g.fillRect(left + 1, 35, 8, 1);
            g.fillRect(left + 1, 61, 8, 1);
            curl(g, c + s * 12, 44, 3.2, GOLD, s);
            curl(g, c + s * 12, 54, 3.2, CREAM, -s);
          }
        } else {
          curl(g, c - 6, 48, 7, GOLD, 1);
          curl(g, c + 6, 48, 7, "#4f9a5a", -1);
        }
        g.fillStyle = "#3a1c14";
        g.fillRect(x, 30, 3, 38);
        g.fillStyle = GOLD;
        g.fillRect(x + 1, 30, 1, 38);
      }
    }),
  );
}

/** The closed gable of a horned house: lozenges in rows. */
const singok = (): THREE.MeshToonMaterial =>
  painted(
    picture("singok", 96, 64, (g) => {
      g.fillStyle = "#8e2f22";
      g.fillRect(0, 0, 96, 64);
      for (let r = 0; r < 6; r++) {
        g.fillStyle = GOLD;
        g.fillRect(0, 62 - r * 11, 96, 1);
        for (let i = 0; i < 9; i++)
          lozenge(g, i * 12 + (r % 2 ? 4 : 10), 56 - r * 11, 4, 4, [CREAM, GOLD, "#4f9a5a"][(i + r) % 3]!);
      }
    }),
  );

/**
 * A saddle roof whose ends sweep up to a point: `len` along x, `deep` to its eaves, the ridge at `mid` and its points at
 * `tip`. `isHalf`: only the end at +x.
 */
function gonjong(m: Kit, [len, deep]: Size, [eave, mid, tip]: V3, p: Cover, isHalf = false): void {
  const L = len / 2;
  const ridge = (s: number) => mid + (tip - mid) * Math.abs(s) ** 2.7;
  const lip = (s: number) =>
    eave + (tip - eave) * smooth(0.66, 1, Math.abs(s)) ** 1.35 + 0.1 * Math.abs(s) ** 2;
  const half = (s: number) => (deep / 2) * (1 - smooth(0.6, 1, Math.abs(s)) ** 1.1) + 0.012;
  const pieces = (isLean() ? 6 : 10) / (isHalf ? 2 : 1);
  for (const side of [-1, 1]) {
    const f = (i: number, t: number): V3 => {
      // More of the pieces where it bends.
      const k = isHalf ? i : i * 2 - 1;
      const s = Math.sign(k) * Math.abs(k) ** 0.82;
      const y = lip(s) + (ridge(s) - lip(s)) * (1 - t) ** 1.45;
      return [side * s * L, y, side * half(s) * t];
    };
    curved(m, f, [pieces, isLean() ? 2 : 3], 0.06, p, [len * 0.9, deep * 0.55]);
  }
  // Each point ends in a finial of tin.
  for (const s of isHalf ? [1] : [-1, 1]) {
    m.cyl(0.028, 0.34, "#d9dce0", [s * L, tip - 0.03, 0], 0.006);
    m.ball(0.042, "#d9dce0", [s * L, tip + 0.07, 0]);
  }
}

/** Sandals at the foot of some steps, a pair at each `[x, z, turn]`. */
export function sandals(m: Kit, at: readonly V3[]): void {
  at.forEach(([x, z, turn], i) => {
    const s = m.part([x, 0.015, z], turn);
    for (const k of [-1, 1]) {
      s.box([0.075, 0.018, 0.18], ["#2f8f5b", "#3b7fc4", "#d84a4a"][i % 3]!, [k * 0.055, 0, 0]);
      s.box([0.066, 0.016, 0.03], WHITE, [k * 0.055, 0.018, 0.03]);
    }
  });
}

/** A Minangkabau big house: carved walls that lean outwards, on posts, under two saddles of ijuk. 7 wide, 4 deep with its porch. */
export function rumahGadang(): Kit {
  const m = new Kit();
  const [w, d, floor, top] = [5.7, 2.3, 0.62, 1.86];
  const DECK = "#7b5a34";
  const h = m.part([0, 0, -0.55]);
  for (let i = 0; i < 6; i++) h.box([0.14, floor, 0.14], TEAK_DARK, [-2.6 + i * 1.04, 0, 0.98]);
  h.box([w - 0.5, floor - 0.16, 0.03], clad(DECK, "clap"), [0, 0.08, 0.9]);
  h.box([0.03, floor - 0.16, d - 0.6], clad(DECK, "clap"), [2.58, 0.08, 0]);
  h.box([w - 0.5, floor - 0.1, 0.03], clad(DECK, "clap"), [0, 0.04, -0.95]);
  h.box([w + 0.12, 0.09, d + 0.12], TEAK_DARK, [0, floor - 0.05, 0]);
  // The walls: the long ones have windows, the short ones only the fern.
  const walls = leaning([w, d], floor + 0.04, [w + 0.62, d + 0.3], top, [7, 3]);
  const [long, short] = [ukiran(7, true), ukiran(3, false, 160)];
  walls.forEach((g, i) => void mesh(h, g, i % 2 ? short : long));
  h.box([w + 0.7, 0.07, d + 0.38], TEAK_DARK, [0, top - 0.02, 0]);
  /** On the front, `off` it: from `u` along and `v` up, `wide` and `high`, all in shares of the wall. It leans as the wall does. */
  const onFront = (c: string, off: number, u: number, v: number, wide: number, high: number) => {
    const at = (du: number, dv: number): V3 => {
      const up = v + dv * high;
      return [
        (u + du * wide - 0.5) * (w + 0.62 * up),
        floor + 0.04 + (top - floor - 0.04) * up,
        d / 2 + 0.15 * up + off,
      ];
    };
    return mesh(h, facets([[at(0, 0), at(1, 0), at(1, 1), at(0, 1)]]), toon(c));
  };
  // The door, where the middle window would be.
  onFront(GOLD, 0.012, 0.444, 0, 0.112, 0.74);
  onFront("#1c1512", 0.024, 0.456, 0, 0.088, 0.7);
  // Somebody is home. The panes lie on the windows of the paint.
  for (const i of [0, 1, 2, 4, 5, 6]) {
    const pane = onFront("#1c1512", 0.012, (i + 0.372) / 7, 0.333, 0.0365, 0.323);
    lit(pane, i === 5 ? "#c98a4a" : PAPER_LIGHT, i % 3 === 1 && { lamp: 2.6, reach: 3.4 });
  }
  const gableEnd = singok();
  for (const s of [-1, 1]) {
    const face: V3[] = [
      [0, 0, s * 1.32],
      [0, 0, -s * 1.32],
      [-s * 0.26, 1.2, 0],
    ];
    const uv = [
      [0, 0],
      [1, 0],
      [0.5, 1],
    ] as const;
    mesh(
      h,
      facets([face], (_p, k) => uv[k]!),
      gableEnd,
      [s * 2.78, top + 0.03, 0],
    );
  }
  // Two saddles, the upper riding on the lower: gonjong ampek, four horns.
  gonjong(h, [7.5, 3.1], [top - 0.02, 2.86, 3.86], thatch(IJUK));
  gonjong(h, [4.5, 1.7], [2.62, 3.12, 4.42], thatch("#54483e"));
  // The porch over the steps, with a horn of its own that looks at whoever comes.
  const p = m.part([0, 0, 1.1]);
  for (const x of [-0.62, 0.62]) p.box([0.1, 1.8, 0.1], "#7a2a1e", [x, 0, 0.36]);
  p.box([1.5, 0.08, 1.0], TEAK_DARK, [0, floor - 0.05, -0.05]);
  p.box([1.42, 0.1, 0.05], GOLD, [0, 1.74, 0.38]);
  for (const s of [-1, 1]) p.box([0.05, 0.3, 0.8], "#93392a", [s * 0.68, floor + 0.04, -0.05]);
  gonjong(m.part([0, 0, 0.62], -Math.PI / 2), [2.7, 1.9], [1.8, 2.36, 3.1], thatch(IJUK), true);
  for (let i = 0; i < 5; i++)
    p.box([0.9, 0.07, 0.2], TEAK_LIGHT, [0, floor - 0.13 - i * 0.12, 0.56 + i * 0.17]);
  for (const s of [-1, 1]) p.box([0.05, 0.08, 1.05], TEAK_DARK, [s * 0.48, 0.24, 0.92]).rotation.x = 0.61;
  sandals(m, [
    [-0.75, 2.2, 0.3],
    [0.78, 2.1, -0.4],
    [-0.55, 2.42, -0.2],
  ]);
  return m;
}

/** A rangkiang: the rice barn that stands before a big house, on four posts that lean out. */
export function rangkiang(): Kit {
  const m = new Kit();
  for (const x of [-0.26, 0.26])
    for (const z of [-0.26, 0.26])
      pole(
        m,
        [
          [x * 0.8, 0, z * 0.8],
          [x, 0.62, z],
        ],
        0.05,
        0.05,
        TEAK_DARK,
        4,
      );
  mesh(m, flare([0.66, 0.66], 0.6, [0.96, 0.96], 1.36), ukiran(1, false, 48));
  m.box([0.74, 0.06, 0.74], TEAK_DARK, [0, 0.56, 0]);
  gonjong(m, [1.95, 1.34], [1.34, 1.78, 2.36], thatch(IJUK));
  return m;
}

// MARK: Candi, Central Java

/** A small temple of andesite after those on the Dieng plateau: a cube with a porch, its roof the same again three times over. */
export function candi(): Kit {
  const m = new Kit();
  const [S, L, MOSS] = [stone(), stone("#9a978c"), stone("#7d8a62")];
  /** A course; the thin ones are only seen close by. */
  const block = (w: number, h: number, y: number, p = S) => {
    if (h > 0.075 || !isLean()) m.box([w, h, w], p, [0, y, 0]);
  };
  block(1.92, 0.14, 0, L);
  block(1.74, 0.2, 0.14);
  block(1.84, 0.07, 0.34, MOSS);
  block(1.32, 0.12, 0.41, L);
  block(1.2, 0.86, 0.53);
  block(1.3, 0.07, 1.33, L);
  block(1.44, 0.08, 1.4);
  block(1.54, 0.07, 1.48, MOSS);
  // Two oil lamps on the lowest step are all the light it has.
  for (const x of [-0.42, 0.42]) {
    m.cyl(0.05, 0.03, "#a8623e", [x, 0, 1.22], 0.065);
    lit(m.ball(0.032, "#c9b48a", [x, 0.06, 1.22]), "#ffbe66", { lamp: 1.4, reach: 2.2 });
  }
  // Pilasters and a niche on the two sides one sees.
  for (const turn of [0, Math.PI / 2]) {
    const f = m.part([0, 0, 0], turn);
    for (const x of [-0.53, 0.53]) f.box([0.13, 0.8, 0.05], L, [x, 0.53, 0.61]);
    if (!turn) continue;
    f.box([0.5, 0.62, 0.07], L, [0, 0.58, 0.61]);
    f.box([0.28, 0.42, 0.04], "#3d3b37", [0, 0.62, 0.64]);
    f.box([0.36, 0.14, 0.09], S, [0, 1.06, 0.63]);
  }
  // The porch, its door, and the kala's head over it.
  m.box([0.74, 0.78, 0.42], S, [0, 0.45, 0.76]);
  m.box([0.86, 0.1, 0.5], L, [0, 1.2, 0.78]);
  m.box([0.56, 0.12, 0.4], S, [0, 1.3, 0.76]);
  m.box([0.34, 0.6, 0.06], "#24221f", [0, 0.45, 0.96]);
  m.box([0.42, 0.2, 0.1], L, [0, 1.02, 0.97]);
  for (const x of [-0.1, 0.1]) m.box([0.07, 0.07, 0.05], S, [x, 1.1, 1.0]);
  for (let i = 0; i < 3; i++) m.box([0.56, 0.14 * (3 - i), 0.16], L, [0, 0, 1.04 + i * 0.15]);
  let y = 1.55;
  for (const [w, h] of [
    [1.12, 0.3],
    [0.8, 0.26],
    [0.5, 0.2],
  ] as const) {
    block(w, h, y);
    block(w + 0.12, 0.06, y + h, L);
    const c = w / 2 - 0.02;
    for (const x of isLean() ? [] : [-c, c])
      for (const z of [-c, c]) m.cyl(0.075, 0.2, S, [x, y + h + 0.06, z], 0.005, 4);
    y += h + 0.06;
  }
  m.cyl(0.17, 0.12, L, [0, y, 0], 0.2, 8);
  m.cyl(0.18, 0.3, S, [0, y + 0.12, 0], 0.03, 8);
  return m;
}

// MARK: Tongkonan, Toraja

/** A Toraja wall in its four colours, `cols` by `rows` panels: the sun, a buffalo's head, and squares in squares. */
function passura(cols: number, rows: number): THREE.MeshToonMaterial {
  const [BLACK, OCHRE, LIME] = ["#241812", "#e4b04a", "#f3ecd8"];
  return painted(
    picture(`passura|${cols}|${rows}`, cols * 32, rows * 32, (g) => {
      g.fillStyle = BLACK;
      g.fillRect(0, 0, cols * 32, rows * 32);
      for (let i = 0; i < cols * rows; i++) {
        const [c, r] = [i % cols, Math.floor(i / cols)];
        const [x, y] = [c * 32, r * 32];
        const kind = (c + r * 2) % 3;
        g.fillStyle = "#8f2d20";
        g.fillRect(x + 2, y + 2, 28, 28);
        g.strokeStyle = g.fillStyle = OCHRE;
        g.lineWidth = 1.5;
        if (kind === 0) {
          // Pa'barre allo.
          for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            g.beginPath();
            g.moveTo(x + 16 + Math.cos(a) * 5, y + 16 + Math.sin(a) * 5);
            g.lineTo(x + 16 + Math.cos(a) * 12, y + 16 + Math.sin(a) * 12);
            g.stroke();
          }
          g.beginPath();
          g.arc(x + 16, y + 16, 4, 0, 7);
          g.fill();
          g.fillStyle = LIME;
          g.fillRect(x + 15, y + 15, 2, 2);
        } else if (kind === 1) {
          // Pa'tedong.
          g.fillStyle = BLACK;
          g.fillRect(x + 11, y + 12, 10, 14);
          g.strokeStyle = LIME;
          g.lineWidth = 2;
          g.beginPath();
          g.arc(x + 16, y + 6, 10, 0.3, Math.PI - 0.3);
          g.stroke();
          g.fillStyle = OCHRE;
          g.fillRect(x + 13, y + 15, 2, 2);
          g.fillRect(x + 17, y + 15, 2, 2);
        } else
          for (let k = 0; k < 4; k++) {
            g.strokeStyle = k % 2 ? LIME : OCHRE;
            g.strokeRect(x + 5 + k * 3, y + 5 + k * 3, 22 - k * 6, 22 - k * 6);
          }
      }
    }),
  );
}

/** A Toraja house: a small carved box under a roof like a boat, its ridge longer than its eaves. 3 wide, 5 deep. */
export function tongkonan(): Kit {
  const m = new Kit();
  const [w, d, floor, top] = [1.75, 3.5, 0.78, 1.7];
  for (const x of [-0.66, 0.66])
    for (const z of [-1.4, -0.47, 0.47, 1.4]) m.box([0.13, floor, 0.13], TEAK_DARK, [x, 0, z]);
  for (const y of [0.24, 0.5]) m.box([0.06, 0.08, 3.1], TEAK, [0.66, y, 0]);
  const [side, end] = [passura(7, 2), passura(4, 2)];
  leaning([w, d], floor, [w + 0.22, d + 0.16], top).forEach((g, i) => void mesh(m, g, i % 2 ? side : end));
  m.box([w + 0.14, 0.09, d + 0.14], TEAK_DARK, [0, floor - 0.04, 0]);
  m.box([w + 0.34, 0.08, d + 0.28], TEAK_DARK, [0, top - 0.02, 0]);
  for (const s of [-1, 1]) {
    const face: V3[] = [
      [-0.98, 0, 0],
      [0.98, 0, 0],
      [0, 1.24, 0.34],
    ];
    const g = mesh(
      m,
      facets([face], (p) => [p[0] / 1.96 + 0.5, p[1] / 1.24]),
      end,
      [0, top + 0.05, s * 1.8],
    );
    g.rotation.y = s < 0 ? Math.PI : 0;
  }
  const [R, E] = [3.75, 2.5];
  const lift = (k: number) => Math.abs(k) ** 2.3;
  const roof =
    (s: number) =>
    (i: number, t: number): V3 => {
      const k = i * 2 - 1;
      const [y0, y1] = [2.92 + 1.36 * lift(k), 1.62 + 0.72 * lift(k)];
      const z = k * (R + (E - R) * t ** 0.8);
      return [s * 1.42 * t ** 0.92 * (1 - 0.12 * lift(k)), y1 + (y0 - y1) * (1 - t) ** 1.22, -s * z];
    };
  const pieces = isLean() ? 6 : 10;
  const EDGE = "#a08752";
  for (const s of [-1, 1]) {
    const f = roof(s);
    curved(m, f, [pieces, isLean() ? 2 : 3], 0.15, thatch("#6a5a45"), [7, 1.6]);
    // The bamboo that shows along the eave and up the raked ends.
    const along = Array.from({ length: pieces + 1 }, (_, i): V3 => {
      const [x, y, z] = f(i / pieces, 1);
      return [x + s * 0.015, y - 0.05, z];
    });
    pole(m, along, 0.04, 0.04, EDGE, 4);
    for (const x of isLean() ? [] : [-1, 1]) {
      // Bent where the thatch is, or it would stand off from it.
      const rake = Array.from({ length: 4 }, (_, i): V3 => {
        const t = i / 3;
        const y = 2.34 + (4.28 - 2.34) * (1 - t) ** 1.22;
        return [x * 1.25 * t ** 0.92, y - 0.09, s * (3.72 + (2.5 - 3.72) * t ** 0.8)];
      });
      pole(m, rake, 0.06, 0.06, EDGE, 4);
    }
    // The post that holds the prow up, and on it a pair of horns for every feast the house has held.
    m.cyl(0.085, 3.6, TEAK_DARK, [0, 0, s * 2.85], 0.07, 6);
    for (let i = 0; i < (s < 0 ? 7 : 3); i += isLean() ? 3 : 1) {
      const y = 0.75 + i * 0.26;
      const z = s * 2.97;
      // Crescents that open upwards, one in the other: flatter, they would cross the post like arms.
      const horns: V3[] = [
        [-0.35, y + 0.34, z],
        [-0.3, y + 0.16, z],
        [-0.16, y + 0.03, z],
        [0, y, z],
        [0.16, y + 0.03, z],
        [0.3, y + 0.16, z],
        [0.35, y + 0.34, z],
      ];
      pole(m, horns, 0.028, 0.022, "#3c332c", 3);
    }
  }
  const ridge = Array.from({ length: pieces + 1 }, (_, i): V3 => {
    const k = (i / pieces) * 2 - 1;
    return [0, 2.95 + 1.36 * lift(k), k * 3.76];
  });
  pole(m, ridge, 0.085, 0.085, "#54462f", 5);
  hangLamp(m, [1.22, 1.42, 1.2], 3.4, 4.2);
  // Steps on the east side.
  for (let i = 0; i < 4; i++)
    m.box([0.14, 0.06, 0.6], TEAK_LIGHT, [0.98 + i * 0.12, floor - 0.14 - i * 0.18, -0.9]);
  return m;
}

// MARK: Pendopo, Java

/** Tegel kunci, the cement tiles of Yogyakarta: a ring at each corner, a lozenge and its gold heart. */
function tegel(): THREE.CanvasTexture {
  const [GROUND, RING] = ["#dcc9a0", "#b5765a"];
  return pattern("tegel", 64, 64, (g) => {
    for (const [ox, oy] of [
      [0, 0],
      [32, 0],
      [0, 32],
      [32, 32],
    ] as const) {
      g.fillStyle = GROUND;
      g.fillRect(ox, oy, 32, 32);
      g.save();
      g.beginPath();
      g.rect(ox, oy, 32, 32);
      g.clip();
      for (const [x, y] of [
        [0, 0],
        [32, 0],
        [0, 32],
        [32, 32],
      ] as const)
        for (const [r, c] of [
          [11, RING],
          [8, GROUND],
        ] as const) {
          g.fillStyle = c;
          g.beginPath();
          g.arc(ox + x, oy + y, r, 0, 7);
          g.fill();
        }
      g.restore();
      // Lozenges, and not petals: four petals leave a cross between them.
      for (const [r, c] of [
        [10, "#87a080"],
        [7, GROUND],
      ] as const) {
        g.fillStyle = c;
        g.beginPath();
        g.moveTo(ox + 16, oy + 16 - r);
        g.lineTo(ox + 16 + r, oy + 16);
        g.lineTo(ox + 16, oy + 16 + r);
        g.lineTo(ox + 16 - r, oy + 16);
        g.fill();
      }
      g.fillStyle = "#c99a4e";
      g.beginPath();
      g.arc(ox + 16, oy + 16, 3, 0, 7);
      g.fill();
      g.fillStyle = "rgba(70,50,30,.18)";
      g.fillRect(ox, oy, 32, 1);
      g.fillRect(ox, oy, 1, 32);
    }
  });
}

/** A post's paint: green, a lotus of gold leaf up from its foot and down from its head; a great one is banded at the waist too. */
function soko(isGreat: boolean): THREE.MeshToonMaterial {
  return painted(
    picture(`soko|${isGreat}`, 16, 128, (g) => {
      const band = (y: number, h: number, c: string) => {
        g.fillStyle = c;
        g.fillRect(0, y, 16, h);
      };
      const teeth = (y: number, long: number) => {
        g.fillStyle = GOLD;
        for (const x of [0, 8]) {
          g.beginPath();
          g.moveTo(x, y);
          g.lineTo(x + 4, y + long);
          g.lineTo(x + 8, y);
          g.fill();
        }
      };
      band(0, 128, "#33634a");
      for (const [y, h, c] of [
        [118, 6, GOLD],
        [112, 4, HIBISCUS],
        [110, 2, GOLD],
        [5, 6, GOLD],
        [11, 4, HIBISCUS],
        [15, 2, GOLD],
      ] as const)
        band(y, h, c);
      teeth(110, -9);
      teeth(17, 9);
      if (!isGreat) return;
      for (const [y, h, c] of [
        [58, 3, GOLD],
        [61, 5, HIBISCUS],
        [66, 3, GOLD],
      ] as const)
        band(y, h, c);
      teeth(58, -9);
      teeth(69, 9);
    }),
  );
}

/** Where a pendopo's posts stand from its middle: the four great ones, soko guru, and the ring round it. None is on a way through. */
const SOKO_GURU = [
  [-2, -1],
  [2, -1],
  [-2, 1],
  [2, 1],
] as const;
const SOKO = [
  ...[-3.86, 3.86].flatMap((x) => [-2.86, -1, 1, 2.86].map((z) => [x, z] as const)),
  ...[-2, 2].flatMap((x) => [-2.86, 2.86].map((z) => [x, z] as const)),
];
/** Where the players sit under the skirt, a small lamp over each corner. */
const LAMPS = [
  [-3, 1.9],
  [3, 1.9],
  [3, -1.9],
  [-3, -1.9],
] as const;

/** A joglo on an island of its own, 8 by 6 and open all round, its floor flush with the ways in. */
export function pendopo(): Kit {
  const m = new Kit();
  // Andesite standing in the water, and the tiles.
  m.box([8.0, 1.0, 6.0], stone("#8b887f"), [0, -1.04, 0]);
  m.box([8.14, 0.09, 6.14], stone("#b3ad9d"), [0, -0.06, 0]);
  const [FW, FD] = [7.7, 5.7];
  const tiles = new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2);
  const uv = tiles.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * FW, uv.getY(i) * FD);
  mesh(m, tiles, painted(tegel()), [0, 0.036, 0]).castShadow = false;

  const [e0, e1, e2] = [2.02, 2.42, 2.96];
  const post = (x: number, z: number, h: number, r: number, paint: THREE.Material) => {
    // On Medium the post goes down to the floor.
    if (!isLean())
      mesh(m, flare([r * 3.6, r * 3.6], 0.03, [r * 2.3, r * 2.3], 0.23), stone("#4d4b47"), [x, 0, z]);
    const foot = isLean() ? 0.03 : 0.23;
    m.box([r * 2, h + 0.03 - foot, r * 2], paint, [x, foot, z]);
  };
  const [guru, outer] = [soko(true), soko(false)];
  for (const [x, z] of SOKO_GURU) post(x, z, e2 - 0.02, 0.1, guru);
  for (const [x, z] of SOKO) post(x, z, e0 + 0.02, 0.066, outer);
  // Beams round the outside and round the four, and the tumpang sari, the ceiling that steps up out of sight.
  for (const z of [-2.86, 2.86]) m.box([7.86, 0.13, 0.12], TEAK, [0, e0 - 0.08, z]);
  for (const x of [-3.86, 3.86]) m.box([0.12, 0.13, 5.86], TEAK, [x, e0 - 0.08, 0]);
  const ring = (w: number, d: number, y: number, h: number, c: string) => {
    for (const s of [-1, 1]) {
      m.box([w, h, 0.11], c, [0, y, (s * d) / 2]);
      m.box([0.11, h, d], c, [(s * w) / 2, y, 0]);
    }
  };
  ring(4.1, 2, 2.3, 0.13, TEAK);
  if (!isLean())
    for (let i = 0; i < 4; i++)
      ring(4 - i * 0.55, 1.96 - i * 0.45, 2.64 + i * 0.15, 0.13, i % 2 ? "#a34a30" : GOLD);
  // The three breaks that make a joglo: a flat skirt, a shoulder, and a steep brunjung on the four great posts. Each hangs
  // a little over the one below.
  const T = genteng("#9e5a42");
  const under = boards("#c0925a");
  hip(m, [8.72, 6.72], e0 + 0.06, [6.0, 4.1], e1 + 0.1, T, under, TEAK_DARK);
  hip(m, [6.3, 4.4], e1 + 0.17, [4.2, 2.3], e2 + 0.06, T, under, TEAK_DARK);
  hip(m, [4.5, 2.6], e2 + 0.14, [2.3, 0.14], e2 + 1.62, genteng("#8f4f3b"), under, TEAK_DARK);
  const r = e2 + 1.6;
  const [DARK, FINIAL] = ["#6e3a2c", "#84452f"];
  plain(m.box([2.42, 0.13, 0.18], DARK, [0, r, 0]));
  const wing = [
    [0, 0],
    [0.3, 0],
    [0.34, 0.12],
    [0.22, 0.16],
    [0.3, 0.32],
    [0.14, 0.26],
    [0.06, 0.13],
    [0, 0.13],
  ] as const;
  for (const s of [-1, 1]) plain(cutout(m, wing, 0.1, FINIAL, [s * 1.12, r + 0.06, -0.05])).scale.x = s;
  const crown = [
    [-0.2, 0],
    [0.2, 0],
    [0.08, 0.24],
    [0, 0.36],
    [-0.08, 0.24],
  ] as const;
  plain(cutout(m, crown, 0.08, FINIAL, [0, r + 0.1, -0.04]));
  for (const sx of isLean() ? [] : [-1, 1])
    for (const sz of [-1, 1])
      for (const [a, b] of [
        [
          [4.35, e0 + 0.07, 3.35],
          [3.0, e1 + 0.11, 2.05],
        ],
        [
          [3.14, e1 + 0.18, 2.19],
          [2.1, e2 + 0.07, 1.15],
        ],
        [
          [2.24, e2 + 0.15, 1.29],
          [1.16, e2 + 1.62, 0.08],
        ],
      ] as const)
        plain(
          pole(
            m,
            [
              [sx * a[0], a[1], sz * a[2]],
              [sx * b[0], b[1], sz * b[2]],
            ],
            0.055,
            0.055,
            DARK,
            4,
          ),
        );
  for (const [x, z] of LAMPS) {
    m.box([0.01, 0.3, 0.01], "#6b5226", [x, 1.78, z]);
    lit(m.ball(0.11, "#f6eccf", [x, 1.74, z]), "#ffdc92", { lamp: 3.4, reach: 4.8 });
  }
  // The lamp in the middle, brass and milk glass. It burns by day too: under so wide a roof it is always evening.
  const lamp = m.part([0, 2.0, 0]);
  lamp.box([0.02, 0.9, 0.02], "#6b5226", [0, 0.2, 0]);
  lamp.cyl(0.2, 0.04, "#c99a3a", [0, 0.16, 0], 0.08, 10);
  const milky = glow("#ffdc92");
  milky.userData.hot = 0.3;
  const milk = lamp.ball(0.13, milky, [0, 0.06, 0], [1, 0.85, 1]);
  Object.assign(milk.userData, { lamp: 4.5, reach: 7 });
  sandals(m, [
    [-4.35, -0.6, 1.5],
    [-4.35, 0.5, 1.7],
  ]);
  return m;
}

// MARK: Honai, Papua

/** A dome of grass, `r` wide at its lip. */
function dome(m: Kit, r: number, y: number, h: number, c: string): void {
  const pts = [new THREE.Vector2(r * 0.9, y - 0.08)];
  const n = isLean() ? 3 : 4;
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 0.5;
    pts.push(new THREE.Vector2(r * Math.cos(a) ** 0.8, y + h * Math.sin(a)));
  }
  const g = new THREE.LatheGeometry(pts, isLean() ? 8 : 12);
  const uv = g.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 6, uv.getY(i) * 1.4);
  mesh(m, g, thatch(c));
}
/** Which way the honai's door looks: to where one stands. */
const DOOR = 0.78;

/** Through a honai's door after dark: the fire in the middle of the floor, and the dark over it. */
const hearth = (): THREE.CanvasTexture =>
  picture("hearth", 24, 32, (g) => {
    g.fillStyle = "#160c07";
    g.fillRect(0, 0, 24, 32);
    const r = g.createRadialGradient(12, 27, 1, 12, 26, 17);
    r.addColorStop(0, "#ffb35a");
    r.addColorStop(0.3, "#c4551c");
    r.addColorStop(1, "#160c07");
    g.fillStyle = r;
    g.fillRect(0, 0, 24, 32);
  });

/**
 * A honai from the Baliem valley: a ring of split planks under a dome of thatch, the smoke finding its own way out, and
 * sweet potato in round mounds beside it. 3 by 3.
 */
export function honai(): Kit {
  const m = new Kit();
  const seg = isLean() ? 8 : 12;
  mesh(
    m,
    new THREE.CylinderGeometry(0.98, 0.98, 0.72, seg, 1, true).translate(0, 0.36, 0),
    boards("#7d6244"),
  );
  // The planks' tops stand up unevenly.
  for (let i = 0; i < seg && !isLean(); i++) {
    const a = (i / seg) * Math.PI * 2 + 0.52;
    if (Math.abs(a - DOOR) < 0.3) continue;
    m.box([0.26, 0.7 + (i % 3) * 0.05, 0.05], i % 2 ? "#8c6c48" : "#6d5338", [
      Math.sin(a),
      0,
      Math.cos(a),
    ]).rotation.y = a;
  }
  m.cyl(1.04, 0.05, "#b99a62", [0, 0.5, 0], 1.04, seg);
  // The door is low, so one bows on the way in.
  const door = m.part([0, 0, 0], DOOR);
  lit(door.box([0.46, 0.6, 0.12], "#1d1510", [0, 0, 0.99]), glow("#ffffff", hearth()), {
    lamp: 8,
    reach: 3.4,
  });
  for (const x of [-0.27, 0.27]) door.box([0.07, 0.66, 0.1], "#5b442c", [x, 0, 1.05]);
  door.box([0.62, 0.07, 0.12], "#5b442c", [0, 0.62, 1.05]);
  dome(m, 1.42, 0.68, 0.96, "#9b8350");
  dome(m, 0.98, 1.06, 0.72, "#ab9059");
  m.cyl(0.13, 0.12, "#6d5338", [0, 1.74, 0], 0.05);
  m.part([0, 1.8, 0]).userData.smoke = true;
  if (isLean()) return m;
  for (const [x, z, r] of [
    [1.15, 1.2, 0.26],
    [0.62, 1.36, 0.2],
    [1.36, 0.62, 0.2],
  ] as const) {
    m.cyl(r, r * 0.5, clad("#6a4a30", "soil"), [x, 0, z], r * 0.55, 7);
    for (let k = 0; k < 3; k++)
      m.ball(
        0.09,
        k % 2 ? "#4f8f3f" : "#6aa84a",
        [x + Math.cos(k * 2.1) * r * 0.4, r * 0.55, z + Math.sin(k * 2.1) * r * 0.4],
        [1.3, 0.5, 1],
      );
  }
  // Noken, the knotted bags, by the door.
  for (const [a, c] of [
    [0.32, "#c8743a"],
    [1.28, "#8a3b5a"],
  ] as const) {
    const p = m.part([Math.sin(a) * 1.06, 0.3, Math.cos(a) * 1.06], a);
    p.ball(0.1, c, [0, 0.02, 0.03], [1, 1.15, 0.6]);
    p.box([0.1, 0.2, 0.012], c, [0, 0.1, 0.01]);
  }
  return m;
}

// MARK: Bali

/** How high one sits in the bale. */
export const BALE_SEAT = 0.42;
/** A bale bengong: a raised square of boards under a hat of alang-alang, 2 by 2. */
export function baleBengong(): Kit {
  const m = new Kit();
  m.box([1.84, 0.1, 1.84], stone("#b3ad9d"), [0, 0, 0]);
  for (const x of [-0.72, 0.72])
    for (const z of [-0.72, 0.72]) {
      m.box([0.16, 0.12, 0.16], stone("#6f6c66"), [x, 0.1, z]);
      m.box([0.09, 1.42, 0.09], TEAK_DARK, [x, 0.22, z]);
    }
  m.box([1.66, 0.08, 1.66], boards(TEAK), [0, 0.3, 0]);
  m.box([1.5, 0.05, 1.5], "#e9d9ae", [0, 0.38, 0]);
  for (const [x, z, c] of [
    [-0.5, -0.5, HIBISCUS],
    [0.45, -0.52, SAFFRON],
    [-0.52, 0.4, "#2f7f8a"],
  ] as const)
    m.box([0.34, 0.1, 0.3], c, [x, 0.43, z], 0.04);
  for (const s of [-0.72, 0.72]) {
    m.box([1.6, 0.09, 0.08], TEAK_DARK, [0, 1.58, s]);
    m.box([0.08, 0.09, 1.6], TEAK_DARK, [s, 1.58, 0]);
  }
  hangLamp(m, [0, 1.36, 0]);
  grassHat(m, 2.36, 1.52, 2.5, ALANG);
  return m;
}

let janur: THREE.MeshToonMaterial | null = null;
/** Young coconut leaf, seen from both sides. */
function janurLeaf(): THREE.MeshToonMaterial {
  if (!janur) {
    janur = toon("#e8dc8a").clone();
    janur.side = THREE.DoubleSide;
    janur.userData.shared = true;
  }
  return janur;
}

/** A penjor: a whole bamboo bent over by what hangs from it, 4 high. It leans along +x. */
export function penjor(): Kit {
  const m = new Kit();
  const line = bend(
    [
      [0, 0, 0],
      [0.02, 1.4, 0],
      [0.12, 2.7, 0],
      [0.42, 3.7, 0],
      [0.92, 4.05, 0],
      [1.34, 3.72, 0],
    ],
    isLean() ? 6 : 10,
  );
  pole(m, line, 0.05, 0.012, BAMBOO, 5);
  // Yellow cloth and white round its foot, tassels of leaf down its back.
  for (let i = 0; i < 5; i++)
    m.box([0.12, 0.1, 0.12], i % 2 ? "#ffffff" : SAFFRON, [0.004 * i, 0.3 + i * 0.2, 0]);
  const pos: number[] = [];
  for (const [x, y, z] of line.slice(2))
    for (const k of [-1, 1]) pos.push(x, y, z, x + k * 0.16, y - 0.1, z + 0.05, x + k * 0.07, y - 0.26, z);
  const [ex, ey] = line.at(-1)!;
  // The sampian at its tip: a little parasol with streamers.
  for (let i = 0; i < 6; i++) {
    const [a, b] = [(i / 6) * Math.PI * 2, ((i + 1) / 6) * Math.PI * 2];
    const at = (t: number, r: number, y: number) => [ex + Math.cos(t) * r, ey + y, Math.sin(t) * r];
    pos.push(ex, ey - 0.24, 0, ...at(b, 0.21, -0.48), ...at(a, 0.21, -0.48));
    pos.push(...at(a, 0.13, -0.48), ...at(a + 0.3, 0.13, -0.48), ...at(a + 0.15, 0.13, -0.92));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  mesh(m, g, janurLeaf());
  return m;
}

// MARK: The guard post, and the hut in the rice

export const RONDA_SEAT = 0.46;
/** The pos ronda: a hut a step off the ground, open towards +z, with a floor to lie on. 2 by 2. */
export function posRonda(): Kit {
  const m = new Kit();
  for (const x of [-0.78, 0.78])
    for (const z of [-0.7, 0.72]) m.box([0.09, 1.56, 0.09], "#e8e2d2", [x, 0, z]);
  m.box([1.66, 0.1, 1.56], boards(TEAK_LIGHT), [0, 0.34, 0]);
  m.box([1.66, 0.2, 0.06], "#2f7f5a", [0, 0.16, 0.75]);
  // White above, and below the green every kampung has.
  const wall = (w: number, x: number, z: number, turn: number, h: number) => {
    const p = m.part([x, 0.42, z], turn);
    p.box([w, 0.34, 0.05], "#3c9468");
    p.box([w, h, 0.05], clad("#efe9d8", "plaster"), [0, 0.34, 0]);
  };
  wall(1.6, 0, -0.7, 0, 0.72);
  wall(1.42, -0.78, 0, Math.PI / 2, 0.16);
  wall(1.42, 0.78, 0, Math.PI / 2, 0.16);
  // The notice every guest reads, a clock that is a little fast, and a game of chess left standing.
  const notice = board(
    0.92,
    0.36,
    [
      ["TAMU 1 × 24 JAM", 0.44, "#ffffff"],
      ["HARAP LAPOR", 0.44, "#ffe28a"],
    ],
    "#b3292e",
    "#ffffff",
  );
  m.plane(0.92, 0.36, notice, [0.16, 1.24, -0.665]);
  turned(m.cyl(0.11, 0.03, "#ffffff", [-0.52, 1.24, -0.66]), Math.PI / 2, 0, 0);
  m.box([0.34, 0.04, 0.34], "#e8d8ac", [0.3, 0.44, 0.1]);
  for (let i = 0; i < 6; i++)
    m.box([0.03, 0.06, 0.03], i % 2 ? "#2a2420" : "#ffffff", [
      0.2 + (i % 3) * 0.09,
      0.48,
      0.02 + (i % 2) * 0.14,
    ]);
  const roof = m.part([0, 1.54, 0]);
  gable(roof, 2.02, 2.0, 0.52, genteng("#a8513a"), TEAK_DARK);
  roof.plane(
    1.36,
    0.24,
    board(1.36, 0.24, [["POS RONDA  RT 08 / RW 26", 0.8, "#fff4d0"]], "#22624a"),
    [0, 0.02, 1.02],
  );
  hangLamp(m, [0, 1.36, 0.3], 3.2, 4);
  return m;
}

export const DANGAU_SEAT = 0.48;
/** A dangau: four bamboo legs, a floor, a mat and a roof of palm leaf, out where the rice is. 2 by 2, open towards -x. */
export function dangau(): Kit {
  const m = new Kit();
  for (const x of [-0.72, 0.72])
    for (const z of [-0.72, 0.72])
      pole(
        m,
        [
          [x, 0, z],
          [x * 0.98, 1.56, z * 0.98],
        ],
        0.05,
        0.045,
        BAMBOO_DARK,
        4,
      );
  m.box([1.62, 0.05, 1.58], boards("#c4a64e"), [0, 0.42, 0]);
  m.box([1.1, 0.02, 0.9], "#c98a3a", [0.1, 0.475, 0]);
  for (const z of [-0.74, 0.74]) m.box([1.5, 0.05, 0.05], BAMBOO, [0, 0.72, z]);
  m.box([0.05, 0.05, 1.5], BAMBOO, [0.74, 0.72, 0]);
  const roof = m.part([0, 1.5, 0], Math.PI / 2);
  for (const s of [-1, 1]) {
    const f = (i: number, t: number): V3 => [s * (i * 2 - 1) * 1.12, 0.62 * (1 - t) ** 1.05, s * t * 1.12];
    curved(roof, f, [1, isLean() ? 1 : 2], 0.09, thatch("#8f7a4e"), [2.2, 1]);
  }
  pole(
    roof,
    [
      [-1.16, 0.64, 0],
      [1.16, 0.64, 0],
    ],
    0.05,
    0.05,
    BAMBOO_DARK,
    4,
  );
  hangLamp(m, [0, 1.36, 0], 2.8);
  // A kettle, two cups, and somebody's caping, the hat of the fields.
  m.cyl(0.075, 0.1, STEEL, [0.35, 0.49, 0.36], 0.05);
  for (const x of [0.12, 0.2]) m.box([0.05, 0.05, 0.05], "#ffffff", [x, 0.49, 0.42]);
  m.cyl(0.24, 0.16, thatch(STRAW), [-0.42, 0.49, -0.36], 0.01, 8);
  return m;
}

/** Two painted posts and a board across them over the north way in, 2 wide between them. */
export function gapura(): Kit {
  const m = new Kit();
  const slow = board(
    0.5,
    0.34,
    [
      ["NGEBUT", 0.42, "#ffffff"],
      ["BENJOL!", 0.44, "#ffe28a"],
    ],
    "#b3292e",
    "#ffffff",
  );
  for (const s of [-1, 1]) {
    m.box([0.34, 0.3, 0.34], stone("#b3ad9d"), [s * 1.5, 0, 0]);
    m.box([0.2, 2.3, 0.2], WHITE, [s * 1.5, 0.3, 0]);
    for (let i = 0; i < 4; i += isLean() ? 2 : 1)
      m.box([0.21, 0.24, 0.21], "#c8322c", [s * 1.5, 0.42 + i * 0.5, 0]);
    m.box([0.28, 0.08, 0.28], GOLD, [s * 1.5, 2.6, 0]);
    m.box([0.03, 0.9, 0.03], "#e8e2d2", [s * 1.5, 2.66, 0]);
    // For drivers, on the way in from either side.
    m.plane(0.5, 0.34, slow, [s * 1.5, 1.25, s * 0.2]).rotation.y = s < 0 ? Math.PI : 0;
  }
  const text = board(
    2.74,
    0.54,
    [
      ["SELAMAT DATANG", 0.38, "#ffe28a"],
      ["NUSANTARA MINI", 0.46, "#ffffff"],
    ],
    "#1f5f46",
    GOLD,
  );
  m.box([2.86, 0.62, 0.08], TEAK_DARK, [0, 2.02, 0]);
  for (const s of [-1, 1]) m.plane(2.74, 0.54, text, [0, 2.33, s * 0.045]).rotation.y = s < 0 ? Math.PI : 0;
  return m;
}

/** A stone bench: a slab on two blocks. 2 wide. */
export function stoneBench(): Kit {
  const m = new Kit();
  for (const x of [-0.6, 0.6]) m.box([0.24, 0.26, 0.4], stone("#6f6c66"), [x, 0, 0]);
  m.box([1.7, 0.1, 0.48], stone("#a09c90"), [0, 0.26, 0]);
  return m;
}
