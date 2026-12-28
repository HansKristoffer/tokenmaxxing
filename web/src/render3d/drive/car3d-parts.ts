/** What more than one car has: lamps, plates, bumpers' mirrors, badges, seats, and wheels as they are drawn. */
import type { Vector3 } from "three";
import { along, type P2 } from "../../art/car-lines.ts";
import { drawLogo } from "../town/town3d-houses.ts";
import type { Ink } from "./car3d-sheet.ts";
import {
  box,
  type CarSkin,
  CHROME,
  INK,
  type Lamp,
  outline,
  type P3,
  TRIM,
  type View,
} from "./car3d-skin.ts";

export const RED = "#c5231f";
export const AMBER = "#ee8d22";
export const WHITE = "#f1ede2";
/** A lamp's glass, drawn rather than plain (`lens`). */
export const LENS = "#f7f3e2";
/** A window nobody can look into. */
export const DARK_GLASS = "#25303a";
/** Something let into the paint and dark: a louvre, a gill. */
export const SLOT = "rgba(12,10,20,0.88)";
const SEAM = "rgba(20,16,30,0.62)";

/** An outline, written the way an SVG has it: "x,y x,y x,y". */
export const pts = (path: string): P2[] =>
  path.split(" ").map((p): P2 => {
    const [x, y] = p.split(",");
    return [Number(x), Number(y)];
  });

// MARK: with a pen

type G = CanvasRenderingContext2D;
export function line(g: G, points: readonly P2[], width = 0.016, ink = SEAM): void {
  g.lineJoin = g.lineCap = "round";
  g.strokeStyle = ink;
  g.lineWidth = width;
  outline(g, points, false);
  g.stroke();
}
export function fill(g: G, shape: readonly P2[], ink: string): void {
  outline(g, shape);
  g.fillStyle = ink;
  g.fill();
}
export function dot(g: G, x: number, y: number, r: number, ink: string): void {
  g.fillStyle = ink;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
/** The flanks get darker to the sill. */
export function grounded(c: CarSkin, dark = 0.28): void {
  const { sill, L } = c.lines;
  c.draw("side", (g) => {
    const shade = g.createLinearGradient(0, sill, 0, sill + 0.24);
    shade.addColorStop(0, `rgba(24,16,40,${dark})`);
    shade.addColorStop(1, "rgba(24,16,40,0)");
    g.fillStyle = shade;
    g.fillRect(0, sill, L, 0.24);
  });
}

// MARK: lamps

/** Ribbed glass with the light in one corner. */
function lens(c: CarSkin): string {
  return c.sheet.swatch("lens", 0.13, 0.13, [100, 100], (g) => {
    const light = g.createRadialGradient(42, 36, 6, 50, 50, 56);
    light.addColorStop(0, "#fffdf2");
    light.addColorStop(0.55, "#ece8d8");
    light.addColorStop(1, "#a9b3ba");
    g.fillStyle = light;
    g.fillRect(0, 0, 100, 100);
    g.fillStyle = "rgba(90,110,130,0.3)";
    for (let x = 12; x < 100; x += 12) g.fillRect(x, 0, 3, 100);
  });
}

/** Where the nose or the tail is at a point of its view, `out` metres proud of it. */
export function on(c: CarSkin, view: "front" | "back", z: number, y: number, out = 0): P3 {
  const [x] = c.on(view, [z, y]);
  return [x + (view === "front" ? -out : out), y, z];
}

/** A pair of round headlamps: a ring and the glass in it, `r` tiles across the half. `tilt` leans them back with the wing. */
export function roundLamps(
  c: CarSkin,
  [x, y, z]: P3,
  r: number,
  { ring = CHROME, by = 0.012, deep = 0.04, tilt = 0, tail = 0 } = {},
): void {
  const glass = lens(c);
  const [along, up] = [Math.cos(tilt) / c.sx, Math.sin(tilt) / c.sy];
  for (const s of [1, -1]) {
    const turn: P3 = [0, 0, tilt];
    c.disc(r + by, deep, ring, [x, y, z * s], { shine: 0.8, turn });
    // Seen from behind it runs back into the wing, or it would end like a tin.
    if (tail) {
      const back = (deep + tail) / 2;
      if (!c.lean)
        c.disc(r + by, tail, ring, [x + along * back, y - up * back, z * s], {
          shine: 0.8,
          turn,
          from: r * 0.3,
        });
    }
    const front = deep / 2 + 0.002;
    c.disc(r, 0.006, "#ffffff", [x - along * front, y + up * front, z * s], {
      shine: 0.5,
      turn,
      region: glass,
      lamp: "head",
    });
  }
}

/** A lamp with corners: the glass, and round it a frame `by` metres wide. Both sides of the car have one. */
export function lampOn(
  c: CarSkin,
  view: View,
  shape: readonly P2[],
  color: string,
  o: { frame?: string; by?: number; lamp?: Lamp; thick?: number; lift?: number; on?: "skin" | "bumper" } = {},
): void {
  const { thick = 0.012, by = 0.018, lamp } = o;
  if (o.frame) {
    const [x, y] = [0, 1].map((k) => shape.reduce((s, p) => s + p[k as 0 | 1], 0) / shape.length) as P2;
    const grown = shape.map((p): P2 => [p[0] + Math.sign(p[0] - x) * by, p[1] + Math.sign(p[1] - y) * by]);
    c.lay(view, grown, o.frame, { thick: thick * 0.6, sides: "both", shine: 0.4, on: o.on });
  }
  const xs = shape.map((p) => p[0]);
  const ys = shape.map((p) => p[1]);
  const whole = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const;
  c.lay(view, shape, color === LENS ? "#ffffff" : color, {
    thick,
    lift: o.lift,
    sides: "both",
    shine: 0.5,
    on: o.on,
    lamp,
    ...(color === LENS && { map: { region: lens(c), box: whole } }),
  });
}

/** Tail lamps the usual way: colours side by side from the outside in, in one frame. */
export function tailLamps(
  c: CarSkin,
  outer: number,
  y: number,
  h: number,
  [amber, red, white]: P3 = [0.11, 0.17, 0.08],
  frame = TRIM,
): void {
  const all = amber + red + white;
  c.lay("back", box(outer - all / 2, y, all + 0.03, h + 0.03), frame, { thick: 0.01, sides: "both" });
  let z = outer;
  for (const [w, color, lamp] of [
    [amber, AMBER, undefined],
    [red, RED, "tail"],
    [white, WHITE, "reverse"],
  ] as const) {
    c.lay("back", box(z - w / 2, y, w - 0.012, h), color, { thick: 0.018, sides: "both", shine: 0.45, lamp });
    z -= w;
  }
}

// MARK: plates, names and badges

const FONT = "'Arial Narrow', 'Helvetica Neue', Arial, sans-serif";
/** The number plates, `[x, y]` of the front and the back one: how far forward each is, and how high. */
export function plates(c: CarSkin, text: string, front: P2 | null, back: P2 | null): void {
  const [w, h] = [0.36, 0.088];
  c.sheet.swatch("plate", w, h, [360, 88], (g) => {
    g.fillStyle = "#23222b";
    g.fillRect(0, 0, 360, 88);
    g.fillStyle = "#f7f6ee";
    g.fillRect(6, 6, 348, 76);
    g.fillStyle = "#2b57b8";
    g.fillRect(6, 6, 30, 76);
    dot(g, 21, 32, 8, "#ffd84a");
    g.fillStyle = "#1d1c26";
    g.font = `900 70px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, 196, 49, 296);
  });
  for (const [view, at] of [
    ["front", front],
    ["back", back],
  ] as const) {
    if (!at) continue;
    const [x, y] = at;
    const way = view === "front" ? -1 : 1;
    if (!c.lean) c.block([0.02, (h + 0.01) / c.sy, (w + 0.01) / c.sz], INK, [x, y, 0], { r: 0 });
    picture(c, view, [x + way * 0.013, y, 0], w, h, "plate");
  }
}

/** A swatch on a flat plate facing out of the nose or the tail, `w` by `h` tiles. */
export function picture(
  c: CarSkin,
  view: "front" | "back",
  [x, y, z]: P3,
  w: number,
  h: number,
  region: string,
  shine = 0,
): void {
  const way = view === "front" ? -1 : 1;
  const [hw, hh] = [(way * w) / 2 / c.sz, h / 2 / c.sy];
  if (c.lean) {
    c.lay(view, box(z, y, w / c.sz, h / c.sy), "#ffffff", {
      map: { region, box: [z - hw, y - hh, z + hw, y + hh] },
    });
    return;
  }
  c.piece();
  c.quad(
    [x, y - hh, z - hw],
    [x, y - hh, z + hw],
    [x, y + hh, z + hw],
    [x, y + hh, z - hw],
    "#ffffff",
    [way, 0, 0],
    {
      region,
      shine,
      uv: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
  );
}

/** A swatch across a box of both flanks (metres), the right way round on each. */
export function lettered(c: CarSkin, region: string, x: number, y: number, w: number, h: number): void {
  const [x0, x1, y0, y1] = [x - w / 2, x + w / 2, y - h / 2, y + h / 2];
  // Whoever looks at the right flank has the nose on their right.
  const across = { right: [x1, x0], left: [x0, x1] } as const;
  for (const sides of ["right", "left"] as const) {
    const [from, to] = across[sides];
    if (!c.lean) {
      c.lay("side", box(x, y, w, h), "#ffffff", {
        sides,
        lift: 0.008,
        map: { region, box: [from, y0, to, y1] },
      });
      continue;
    }
    // Both flanks have the one drawing: here the words are a plate of their own.
    const s = sides === "right" ? 1 : -1;
    const at = (u: number, v: number): P3 => [u, v, s * (c.flank(u, v) + 0.012)];
    c.quad(at(from, y0), at(to, y0), at(to, y1), at(from, y1), "#ffffff", [0, 0, s], {
      region,
      uv: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    });
  }
}

export interface Dress {
  /** One of the town's own, free to anybody. */
  town?: boolean;
  company?: { name: string; color: string; logo: string | null };
}

const readable = (ground: string): string => {
  const n = Number.parseInt(ground.slice(1), 16);
  const light = 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255);
  return light > 165 ? "#23222b" : "#ffffff";
};
/** The company's logo and name on both flanks, on its own colour: the middle of it and its size, metres. */
export function livery(c: CarSkin, { company }: Dress, x: number, y: number, w: number, h: number): void {
  if (!company) return;
  const { name, color, logo } = company;
  const tall = 80;
  const wide = Math.round((tall * w * c.sx) / (h * c.sy));
  c.sheet.swatch("firm", w * c.sx, h * c.sy, [wide, tall], (g) => {
    g.fillStyle = color;
    g.fillRect(-4, -4, wide + 8, tall + 8);
    let from = 0;
    if (logo) {
      g.fillStyle = "#ffffff";
      g.fillRect(8, 8, 64, 64);
      g.save();
      g.translate(12, 12);
      drawLogo(g, logo, 56, 56, () => c.sheet.redraw());
      g.restore();
      from = 72;
    }
    g.fillStyle = readable(color);
    g.font = "900 60px 'Helvetica Neue', Arial, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(name, (from + wide) / 2, tall * 0.54, (wide - from) * 0.9);
  });
  lettered(c, "firm", x, y, w, h);
}

/** The marks on noses and tails, in a box of 100: small jokes, none of them anybody's. */
const MARKS = {
  llama: (g: G, ink: string) =>
    fill(
      g,
      pts("34,98 34,58 28,50 10,50 6,38 14,28 30,22 30,2 40,14 50,2 54,22 62,34 62,60 94,66 94,98"),
      ink,
    ),
  fork(g: G, ink: string) {
    g.fillStyle = ink;
    for (const x of [26, 44, 62]) g.fillRect(x, 6, 10, 34);
    g.fillRect(26, 34, 46, 16);
    g.fillRect(43, 46, 12, 48);
  },
  lambda: (g: G, ink: string) =>
    fill(g, pts("18,8 38,8 86,92 64,92 44,54 28,92 8,92 35,36 30,26 18,26"), ink),
  bug(g: G, ink: string) {
    for (const legs of ["10,27 50,36 90,27", "10,54 90,54", "10,81 50,72 90,81"]) line(g, pts(legs), 7, ink);
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(50, 56, 22, 32, 0, 0, 7);
    g.fill();
    dot(g, 50, 20, 14, ink);
  },
  /** A coin with a pair of brackets. */
  token(g: G, ink: string) {
    g.strokeStyle = ink;
    g.lineWidth = 9;
    g.beginPath();
    g.arc(50, 50, 43, 0, 7);
    g.stroke();
    line(g, pts("42,28 22,50 42,72"), 10, ink);
    line(g, pts("58,28 78,50 58,72"), 10, ink);
  },
  /** The indicator is a paid feature. */
  padlock(g: G, ink: string) {
    g.strokeStyle = ink;
    g.lineWidth = 11;
    g.beginPath();
    g.arc(50, 40, 20, Math.PI, 0);
    g.stroke();
    g.fillStyle = ink;
    g.fillRect(22, 42, 56, 42);
  },
  duck(g: G, ink: string) {
    g.fillStyle = ink;
    g.beginPath();
    g.ellipse(46, 68, 32, 20, 0, 0, 7);
    g.fill();
    dot(g, 62, 36, 18, ink);
    fill(g, pts("76,32 94,38 76,44"), ink);
    fill(g, pts("18,66 8,44 34,56"), ink);
  },
  prompt(g: G, ink: string) {
    fill(g, pts("14,18 34,18 62,48 34,78 14,78 42,48"), ink);
    g.fillStyle = ink;
    g.fillRect(58, 70, 32, 12);
  },
} as const;

/** A badge of `size` tiles: on the nose or the tail at `[z, y]`, or lying on the bonnet `x` metres back. */
export function mark(
  c: CarSkin,
  view: "front" | "back" | "top",
  what: keyof typeof MARKS,
  at: P2 | number,
  size: number,
  [ground, ink]: readonly [string, string],
  { out = 0.02, tilt = 0, square = false } = {},
): void {
  const region = c.sheet.swatch(
    `mark-${what}`,
    0.07,
    0.07,
    [100, 100],
    (g) => {
      g.fillStyle = ground;
      g.fillRect(0, 0, 100, 100);
      g.translate(11, 11);
      g.scale(0.78, 0.78);
      MARKS[what](g, ink);
    },
    2,
  );
  const o = { region, sides: 10, shine: 0.5 };
  if (typeof at === "number") {
    const [x, y] = c.on("top", [at, 0]);
    c.disc(size / 2, 0.01, "#ffffff", [x, y + 0.01, 0], { ...o, to: "up", turn: [0, 0, tilt] });
  } else if (view !== "top") {
    const p = on(c, view, at[0], at[1], out);
    if (square) picture(c, view, p, size, size, region, 0.4);
    else
      c.disc(size / 2, 0.012, "#ffffff", p, {
        ...o,
        to: view === "front" ? "nose" : "tail",
        turn: [0, 0, view === "front" ? tilt : -tilt],
      });
  }
}

// MARK: small things

/** Door mirrors on their stalks. */
export function mirrors(c: CarSkin, [x, y, z]: P3, color: string, [w, h, d]: P3 = [0.12, 0.12, 0.17]): void {
  for (const s of [1, -1]) {
    c.block([0.05, 0.05, 0.12], INK, [x + 0.01, y - h * 0.35, s * (z - d * 0.4)], { r: 0 });
    c.block([w, h, d], color, [x, y, s * (z + d * 0.3)], { r: 0.02, shine: 0.1, far: "stay" });
  }
}

export const handle = (c: CarSkin, x: number, y: number, color: string, w = 0.17, h = 0.03): void =>
  c.lay("side", box(x, y, w, h), color, { thick: 0.022 });

/** A pipe out at the back, its mouth dark. Smoke comes out of the first one there is. */
export function pipe(c: CarSkin, x: number, y: number, z: number, r = 0.022): void {
  c.exhaust.push(c.point(x + 0.05, y, z));
  if (c.lean) return;
  c.disc(r, 0.09, "#a9b2ba", [x, y, z], { to: "tail", sides: 8 });
  c.disc(r * 0.72, 0.004, INK, [x + 0.047 / c.sx, y, z], { to: "tail", sides: 6 });
}

/** The seats as one sees them through the glass, and a wheel for the driver: low backs, or they hide who sits in them. */
export function chairs(c: CarSkin, rows: readonly SeatRow[], color = "#54505e"): void {
  if (c.lean) return;
  for (const [x, across] of rows)
    for (const z of across)
      c.block([0.1, 0.24, 0.38], color, [x + 0.17, c.deck(x, 0), z], { r: 0, turn: [0, 0, 0.16] });
  const [x, across] = rows[0]!;
  c.disc(0.095, 0.014, INK, [x - 0.44, c.deck(x, 0) + 0.06, Math.min(...across)], {
    sides: 10,
    turn: [0, 0, 0.6],
  });
}

// MARK: who sits where

/** A row of seats: how far back, and where across (the car's left is less than nothing, and has the wheel). */
export type SeatRow = readonly [x: number, across: readonly number[]];
/** A sitting player at full size: from the seat up to the hair, and how much of that is head; tiles. */
const SITTER = 0.75;
const HEAD = 0.36;
/** How big people are drawn in a car, at the least and the most: as big as their heads fit under its roof. */
const SMALLEST = 0.54;
const BIGGEST = 0.74;
/** The roof's own thickness with room for a quiff, and how much of a chin may be below the waist. */
const LINING = 0.085;
const CHIN = 0.06;

export interface Seat {
  /** The top of the cushion, in the car's tiles: where a sitting person's own origin goes. */
  at: Vector3;
  size: number;
  /** Which way they face, radians from straight ahead towards the right; left out, ahead. */
  facing?: number;
}
/** The driver first, then along the rows. */
export function seatsOf(c: CarSkin, rows: readonly SeatRow[]): Seat[] {
  const { roof, waist, cap = Infinity } = c.lines.cabin;
  return rows.flatMap(([x, across]) =>
    across.map((z): Seat => {
      const top = Math.min(along(roof, x), cap + LINING) * c.sy - LINING;
      const belt = (typeof waist === "number" ? waist : along(waist, x)) * c.sy;
      const size = Math.min(BIGGEST, Math.max(SMALLEST, (top - belt + CHIN) / HEAD));
      return { at: c.point(x, 0, z).setY(top - SITTER * size), size };
    }),
  );
}

/** One car: who sits where, everything on it, and its wheels, the rear ones too where they are not the same. */
export interface Design {
  seats: readonly SeatRow[];
  build(c: CarSkin, dress: Dress): void;
  rims: readonly [Rim, Rim?];
}

// MARK: wheels, as drawn

export interface Rim {
  /** Its edge as a share of the wheel, how deep the face lies in tiles, and the bright lip round it. */
  size: number;
  dish: number;
  lip?: string;
  /** The face, in units from the hub: 1 is the edge. */
  draw: (g: G) => void;
}
export const rimInk =
  (rim: Rim): Ink =>
  (g, w) => {
    g.translate(w / 2, w / 2);
    g.scale(w / 2, w / 2);
    rim.draw(g);
  };
/** `n` times round the hub. */
export function around(g: G, n: number, one: (i: number) => void): void {
  for (let i = 0; i < n; i++) {
    g.save();
    g.rotate((i / n) * Math.PI * 2);
    one(i);
    g.restore();
  }
}
/** All of a rim's face in one colour. */
export const plain = (g: G, ink: string): void => {
  g.fillStyle = ink;
  g.fillRect(-1, -1, 2, 2);
};
