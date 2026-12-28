/**
 * The cars as they are drawn up: the real one's own measures in metres, `x` back from the nose, `y` up from the road,
 * `z` out from the middle. Both tiers build from these: the 3D one pulls a skin over them (`render3d/drive/car3d.ts`),
 * the 2D one cuts them into little blocks (`cars2d.ts`). The catalogue (`core/src/cars.ts`) says how big a car is in
 * tiles, and that is what makes toys of them: a metre comes out longer upwards and sideways than along the car.
 */

export type P2 = [number, number];

/** A stretch of the cabin's roof line: glass, the cabin's paint, black, or nothing (`open`: a roof rolled back). */
export type Stretch = "glass" | "paint" | "black" | "open";
/** Where a side window begins or ends: `[x at the waist, x at the roof]`, or null for the pillar it runs up to. */
export type Cut = P2 | null;

export interface CabinLines {
  /** From the foot of the windscreen over the roof to the foot of the back window, and what each stretch is. */
  roof: P2[];
  skin: Stretch[];
  /** Half as wide as it is at the waist, and how much narrower it gets, metres a metre up. */
  half: number | P2[];
  lean: number;
  /** The windows' lower edge, where they are cut, how far they stay off the roof line, and how high they go. */
  waist: number | P2[];
  cuts: [Cut, Cut][];
  frame?: number;
  cap?: number;
  /** Windows of a shape of their own. */
  odd?: P2[][];
  /** How round the windows' corners are, metres and in how many steps; the roof's edge; the posts by the windscreen. */
  soft?: readonly [reach: number, steps: number];
  round?: number;
  post?: number;
}

export interface CarLines {
  /** Bumper to bumper, side to side, and up. */
  L: number;
  W: number;
  H: number;
  axles: P2;
  /** Wheel radii and tyre widths, front and rear; `big` is how much more than life. */
  r: P2;
  tyre: P2;
  big?: number;
  /** Down the middle of bonnet and boot, and the tops of the wings where they aren't just under it. */
  spine: P2[];
  rail?: P2[];
  /** How sharply the deck falls to the wings: 2 is a plain curve, 8 a flat bonnet with rolled edges. */
  roll: number;
  sill: number;
  /** Half widths, from above. */
  plan: P2[];
  /** The flank's section: how far in it is, from the sill (0) to the top of the wing (1). */
  flank: P2[];
  /** How far behind the foremost point the nose is at a height, `[y, back]`; the tail likewise. */
  nose: P2[];
  tail: P2[];
  /** Hips: `[x, y, reach along, reach up, out]`. */
  hips?: [number, number, number, number, number][];
  /** Wheel arches of their own shape, in arch radii from the hub; round where null. */
  arch?: [P2[] | null, P2[] | null];
  /** From tyre to arch, tiles. */
  gap?: number;
  /** How deep the paint shines: 1 is a car somebody washes. The dear ones more, a runabout less. */
  polish: number;
  cabin: CabinLines;
}

/** `y` at `x` on straight lines through points that go up in `x`. */
export function along(points: readonly P2[], x: number): number {
  if (x <= points[0]![0]) return points[0]![1];
  for (let i = 1; i < points.length; i++) {
    const [x1, y1] = points[i]!;
    if (x > x1) continue;
    const [x0, y0] = points[i - 1]!;
    return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return points.at(-1)![1];
}
export const at = (line: number | readonly P2[], x: number): number =>
  typeof line === "number" ? line : along(line, x);

/** A smooth curve through a few points (Catmull-Rom), `n` steps from each to the next. */
export function curve(points: readonly P2[], n = 2): P2[] {
  const out: P2[] = [];
  const spot = (i: number) => points[Math.max(0, Math.min(points.length - 1, i))]!;
  const between = (p: readonly [number, number, number, number], t: number) =>
    0.5 *
    (2 * p[1] +
      (p[2] - p[0]) * t +
      (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * t * t +
      (3 * p[1] - p[0] - 3 * p[2] + p[3]) * t ** 3);
  for (let i = 0; i + 1 < points.length; i++) {
    const [a, b, c, d] = [spot(i - 1), spot(i), spot(i + 1), spot(i + 2)];
    for (let k = 0; k < n; k++)
      out.push([between([a[0], b[0], c[0], d[0]], k / n), between([a[1], b[1], c[1], d[1]], k / n)]);
  }
  out.push(points.at(-1)!);
  return out;
}

/** Which way is in from each point of a roof line, a metre long. */
export function inwards(line: readonly P2[]): P2[] {
  return line.map((_, i) => {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dx, dy) || 1;
    return [dy / l, -dx / l];
  });
}

/** Takes the corners off a shape, in `steps`. */
export function soften(shape: readonly P2[], r: number, steps = 2): P2[] {
  const n = shape.length;
  return shape.flatMap((p, i) => {
    const a = shape[(i + n - 1) % n]!;
    const b = shape[(i + 1) % n]!;
    const [la, lb] = [Math.hypot(a[0] - p[0], a[1] - p[1]), Math.hypot(b[0] - p[0], b[1] - p[1])];
    const turn = ((a[0] - p[0]) * (b[0] - p[0]) + (a[1] - p[1]) * (b[1] - p[1])) / (la * lb || 1);
    if (turn < -0.9) return [p];
    const [ka, kb] = [Math.min(r, la * 0.42) / la, Math.min(r, lb * 0.42) / lb];
    const from: P2 = [p[0] + (a[0] - p[0]) * ka, p[1] + (a[1] - p[1]) * ka];
    const to: P2 = [p[0] + (b[0] - p[0]) * kb, p[1] + (b[1] - p[1]) * kb];
    return Array.from({ length: steps + 1 }, (_, k): P2 => {
      const t = k / steps;
      const [u, v, w] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [from[0] * u + p[0] * v + to[0] * w, from[1] * u + p[1] * v + to[1] * w];
    });
  });
}

/** The side windows: each runs from cut to cut under the roof line, `frame` metres inside it. */
export function windowsOf(cabin: CabinLines): P2[][] {
  const { roof, waist, cuts, cap = Infinity, frame = 0.105, soft, odd = [] } = cabin;
  const n = inwards(roof);
  const line = roof.map(([x, y], i): P2 => [x + n[i]![0] * frame, y + n[i]![1] * frame]);
  const low = (x: number) => at(waist, x);
  const top = (x: number) => Math.min(cap, along(line, x));
  /** Where the line comes up through the waist: the foot of the pillar. */
  const foot = (chain: readonly P2[]): P2 => {
    for (let i = 0; i + 1 < chain.length; i++) {
      const [a, b] = [chain[i]!, chain[i + 1]!];
      if (a[1] > low(a[0]) || b[1] <= low(b[0])) continue;
      const x = a[0] + ((b[0] - a[0]) * (low(a[0]) - a[1])) / (b[1] - a[1]);
      return [x, low(x)];
    }
    return [chain[0]![0], low(chain[0]![0])];
  };
  const cut = cuts.map(([from, to]) => {
    const start = from ? ([from[0], low(from[0])] satisfies P2) : foot(line);
    const end = to ? ([to[0], low(to[0])] satisfies P2) : foot([...line].reverse());
    const [x0, x1] = [from ? from[1] : start[0], to ? to[1] : end[0]];
    const out: P2[] = from ? [start, [x0, top(x0)]] : [start];
    line.forEach((p, i) => {
      const next = line[i + 1];
      const within = (x: number) => x > x0 + 0.02 && x < x1 - 0.02;
      if (within(p[0]) && p[1] > low(p[0]) + 0.02 && p[1] <= cap) out.push(p);
      // Where the roof line passes the cap the window has a corner.
      if (!next || p[1] > cap === next[1] > cap) return;
      const x = p[0] + ((next[0] - p[0]) * (cap - p[1])) / (next[1] - p[1]);
      if (within(x)) out.push([x, cap]);
    });
    if (to) out.push([x1, top(x1)]);
    out.push(end);
    return out;
  });
  return [...cut, ...odd].map((w) => (soft ? soften(w, ...soft) : w));
}

const BOXED: P2[] = [
  [-1, 0],
  [-1, 0.42],
  [-0.62, 0.98],
  [0.62, 0.98],
  [1, 0.42],
  [1, 0],
];
/** The slashed rear arch of a wedge. */
const SLASHED: P2[] = [
  [-1, 0],
  [-1, 0.18],
  [-0.62, 0.9],
  [-0.45, 1],
  [0.62, 1],
  [0.9, 0.78],
  [1.02, 0.3],
  [1.02, 0],
];

// Drawings read best with a line of the car to a line of the file.
// prettier-ignore
export const CAR_LINES: Record<string, CarLines> = {
  // Three boxes, nothing else.
  corollama: {
    L: 4.27, W: 1.685, H: 1.38, polish: 0.45,
    axles: [0.86, 3.32], r: [0.295, 0.295], tyre: [0.16, 0.16], big: 0.98,
    spine: [[0, 0.7], [0.07, 0.76], [1.2, 0.89], [3.5, 0.94], [4.14, 0.93], [4.27, 0.85]],
    rail: [[0, 0.68], [0.07, 0.735], [1.2, 0.86], [3.5, 0.905], [4.14, 0.9], [4.27, 0.83]],
    roll: 6, sill: 0.22,
    plan: [[0, 0.7], [0.07, 0.78], [0.3, 0.825], [1, 0.842], [3.5, 0.842], [4, 0.82], [4.2, 0.77], [4.27, 0.7]],
    flank: [[0, 0.06], [0.08, 0.015], [0.6, 0], [0.66, 0.012], [0.94, 0.025], [1, 0.065]],
    nose: [[0.2, 0.05], [0.45, 0], [0.62, 0.01], [0.76, 0.05]],
    tail: [[0.2, 0.05], [0.45, 0], [0.7, 0.01], [0.93, 0.05]],
    cabin: {
      roof: [[1.1, 0.89], [1.74, 1.305], [1.9, 1.36], [2.4, 1.38], [2.96, 1.365], [3.12, 1.315], [3.62, 0.95]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass"],
      half: 0.75, lean: 0.24, waist: 0.925,
      cuts: [[null, [2.34, 2.34]], [[2.44, 2.44], [3.14, 3.04]]],
    },
  },
  // An egg with a face, its cloth roof rolled back.
  finetuno: {
    L: 2.97, W: 1.32, H: 1.32, polish: 0.7,
    axles: [0.56, 2.4], r: [0.25, 0.25], tyre: [0.125, 0.125],
    spine: curve([[0, 0.5], [0.07, 0.65], [0.3, 0.77], [0.8, 0.86], [2.45, 0.9], [2.72, 0.8], [2.89, 0.62], [2.97, 0.46]]),
    rail: curve([[0, 0.47], [0.08, 0.63], [0.3, 0.73], [0.8, 0.8], [2.3, 0.84], [2.65, 0.76], [2.88, 0.58], [2.97, 0.43]]),
    roll: 3, sill: 0.22,
    plan: [[0, 0.42], [0.06, 0.52], [0.25, 0.6], [0.8, 0.645], [2.2, 0.655], [2.7, 0.59], [2.9, 0.49], [2.97, 0.4]],
    flank: [[0, 0.07], [0.14, 0.02], [0.45, 0], [0.7, 0.005], [0.76, 0.03], [0.93, 0.055], [1, 0.1]],
    nose: [[0.2, 0.08], [0.36, 0], [0.5, 0.01], [0.6, 0.05]],
    tail: [[0.2, 0.08], [0.36, 0], [0.5, 0.02]],
    cabin: {
      roof: [[0.74, 0.84], [1.04, 1.16], [1.15, 1.245], [1.27, 1.29], [1.58, 1.32], [1.88, 1.3], [2.1, 1.235], [2.26, 1.13], [2.5, 0.86]],
      skin: ["glass", "paint", "paint", "open", "open", "paint", "paint", "glass"],
      half: [[0.7, 0.52], [1.4, 0.56], [2.1, 0.555], [2.5, 0.48]], lean: 0.2, waist: 0.885, frame: 0.12, soft: [0.06, 2], round: 0.07,
      cuts: [[null, [1.68, 1.66]], [[1.77, 1.75], null]],
    },
  },
  // Drawn with a ruler.
  vollmo: {
    L: 4.79, W: 1.71, H: 1.46, polish: 0.55,
    axles: [0.98, 3.6], r: [0.31, 0.31], tyre: [0.18, 0.18], big: 0.98,
    spine: [[0, 0.86], [0.05, 0.89], [1.4, 0.975], [4.6, 0.985], [4.74, 0.97], [4.79, 0.93]],
    rail: [[0, 0.84], [0.05, 0.865], [1.4, 0.945], [4.6, 0.955], [4.74, 0.945], [4.79, 0.91]],
    roll: 8, sill: 0.24,
    plan: [[0, 0.8], [0.06, 0.83], [0.5, 0.85], [4.4, 0.855], [4.72, 0.84], [4.79, 0.81]],
    flank: [[0, 0.04], [0.07, 0.01], [0.68, 0], [0.73, 0.014], [0.95, 0.02], [1, 0.045]],
    nose: [[0.2, 0.12], [0.5, 0.09], [0.86, 0.1]],
    tail: [[0.2, 0.12], [0.5, 0.09], [0.94, 0.1]],
    cabin: {
      roof: [[1.34, 0.96], [1.9, 1.36], [2.06, 1.42], [2.5, 1.46], [4.1, 1.455], [4.32, 1.425], [4.6, 1]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass"],
      half: 0.785, lean: 0.17, waist: 1, round: 0.045,
      cuts: [[null, [2.4, 2.39]], [[2.5, 2.49], [3.28, 3.27]], [[3.38, 3.37], [4.4, 4.2]]],
    },
  },
  gpti: {
    L: 3.985, W: 1.68, H: 1.405, polish: 0.8,
    axles: [0.83, 3.28], r: [0.295, 0.295], tyre: [0.2, 0.2],
    spine: [[0, 0.75], [0.06, 0.8], [0.5, 0.86], [1.12, 0.94], [3.72, 0.96], [3.93, 0.93], [3.985, 0.88]],
    rail: [[0, 0.72], [0.06, 0.77], [0.5, 0.825], [1.12, 0.9], [3.72, 0.92], [3.93, 0.9], [3.985, 0.85]],
    roll: 5, sill: 0.21,
    plan: [[0, 0.73], [0.07, 0.785], [0.35, 0.82], [1, 0.832], [3.3, 0.835], [3.75, 0.81], [3.93, 0.76], [3.985, 0.71]],
    flank: [[0, 0.05], [0.08, 0.015], [0.55, 0], [0.62, 0.014], [0.93, 0.03], [1, 0.07]],
    nose: [[0.2, 0.04], [0.45, 0], [0.8, 0.045]],
    tail: [[0.2, 0.05], [0.45, 0], [0.9, 0.04]],
    cabin: {
      roof: [[1.06, 0.93], [1.62, 1.315], [1.78, 1.375], [2.2, 1.4], [3.05, 1.395], [3.42, 1.36], [3.54, 1.3], [3.84, 0.94]],
      skin: ["glass", "paint", "paint", "paint", "paint", "paint", "glass"],
      half: [[1, 0.735], [2.6, 0.745], [3.8, 0.7]], lean: 0.23, waist: 0.96, round: 0.06,
      cuts: [[null, [2.3, 2.29]], [[2.41, 2.4], [3.1, 3]]],
    },
  },
  // Flat sides, and the length has the spare wheel in it.
  defuser: {
    L: 4.6, W: 1.79, H: 2.035, polish: 0.45,
    axles: [0.78, 3.42], r: [0.4, 0.4], tyre: [0.23, 0.23], big: 1, gap: 0.03,
    spine: [[0, 1], [0.1, 1.1], [0.2, 1.13], [1.5, 1.17], [4.5, 1.17], [4.6, 1.14]],
    rail: [[0, 0.99], [0.1, 1.02], [0.2, 1.03], [1.36, 1.05], [1.5, 1.13], [4.5, 1.13], [4.6, 1.1]],
    roll: 14, sill: 0.5,
    plan: [[0, 0.81], [0.06, 0.83], [4.5, 0.83], [4.6, 0.82]],
    flank: [[0, 0.015], [0.06, 0], [0.86, 0], [0.92, 0.012], [1, 0.03]],
    nose: [[0.3, 0.14], [2, 0.14]],
    tail: [[0.3, 0.26], [2, 0.26]],
    arch: [BOXED, BOXED],
    cabin: {
      roof: [[1.5, 1.14], [1.68, 1.86], [1.8, 1.965], [2.2, 2.01], [4.02, 2.01], [4.2, 1.97], [4.28, 1.14]],
      skin: ["glass", "paint", "paint", "paint", "paint", "paint"],
      half: 0.8, lean: 0.075, waist: 1.2, frame: 0.2, cap: 1.74, round: 0.05,
      cuts: [[[1.68, 1.8], [2.44, 2.44]], [[2.56, 2.56], [3.24, 3.24]], [[3.38, 3.38], [4.12, 4.1]]],
    },
  },
  // A river pebble with a screen in it.
  tensla: {
    L: 4.694, W: 1.849, H: 1.44, polish: 1,
    axles: [0.86, 3.72], r: [0.34, 0.34], tyre: [0.22, 0.22],
    spine: curve([[0, 0.58], [0.07, 0.7], [0.3, 0.8], [1, 0.945], [3.6, 1.02], [4.3, 1.045], [4.6, 1.035], [4.694, 0.93]]),
    rail: curve([[0, 0.55], [0.08, 0.68], [0.35, 0.8], [1, 0.905], [2.4, 0.925], [3.6, 0.985], [4.3, 0.975], [4.6, 0.935], [4.694, 0.85]]),
    roll: 4, sill: 0.2,
    plan: [[0, 0.55], [0.08, 0.7], [0.35, 0.83], [0.95, 0.9], [2, 0.905], [3.7, 0.915], [4.3, 0.86], [4.6, 0.73], [4.694, 0.6]],
    flank: [[0, 0.09], [0.12, 0.025], [0.42, 0], [0.7, 0.008], [0.9, 0.05], [1, 0.11]],
    nose: [[0.18, 0.08], [0.35, 0], [0.55, 0.01], [0.7, 0.05]],
    tail: [[0.2, 0.1], [0.5, 0.02], [0.8, 0]],
    cabin: {
      roof: [[0.95, 0.92], [1.56, 1.265], [1.86, 1.38], [1.98, 1.41], [2.3, 1.44], [2.8, 1.432], [2.9, 1.42], [3.42, 1.3], [4.16, 1.04]],
      skin: ["glass", "glass", "black", "glass", "glass", "black", "glass", "glass"],
      half: [[0.9, 0.76], [2.4, 0.8], [4.1, 0.67]], lean: 0.4, waist: [[0.9, 0.935], [3.9, 1.01]], frame: 0.115, soft: [0.03, 1], round: 0.07,
      cuts: [[null, [2.36, 2.34]], [[2.44, 2.42], null]],
    },
  },
  // A neat little saloon that swallowed four boxes.
  bllmw: {
    L: 4.345, W: 1.68, H: 1.37, polish: 1.1,
    axles: [0.82, 3.36], r: [0.31, 0.31], tyre: [0.22, 0.24], big: 1.04, gap: 0.02,
    spine: [[0, 0.79], [0.05, 0.82], [1.28, 0.905], [3.55, 0.95], [4.2, 0.95], [4.345, 0.92]],
    rail: [[0, 0.77], [0.05, 0.795], [1.28, 0.875], [3.55, 0.92], [4.2, 0.92], [4.345, 0.895]],
    roll: 7, sill: 0.18,
    plan: [[0, 0.73], [0.07, 0.765], [0.5, 0.785], [3.8, 0.785], [4.2, 0.77], [4.345, 0.73]],
    flank: [[0, 0.04], [0.08, 0.01], [0.6, 0], [0.66, 0.014], [0.95, 0.02], [1, 0.05]],
    nose: [[0.18, 0], [0.42, 0.02], [0.55, 0.06], [0.8, 0]],
    tail: [[0.2, 0.05], [0.45, 0], [0.92, 0.03]],
    cabin: {
      roof: [[1.22, 0.9], [1.8, 1.3], [1.96, 1.355], [2.4, 1.37], [2.96, 1.36], [3.14, 1.31], [3.62, 0.96]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass"],
      half: 0.7, lean: 0.25, waist: 0.955, round: 0.05,
      cuts: [[null, [2.42, 2.42]]],
      // The kink at the foot of the rear pillar.
      odd: [[[2.52, 0.955], [2.52, 1.253], [2.94, 1.245], [3.05, 1.205], [3.24, 1.05], [3.13, 0.955]]],
    },
  },
  mustang: {
    L: 4.663, W: 1.8, H: 1.31, polish: 1.15,
    axles: [0.94, 3.64], r: [0.33, 0.33], tyre: [0.21, 0.24], big: 1.03,
    spine: [[0, 0.8], [0.06, 0.85], [0.6, 0.9], [1.7, 0.955], [4.4, 0.96], [4.55, 0.95], [4.663, 0.9]],
    rail: [[0, 0.79], [0.06, 0.83], [0.6, 0.86], [1.7, 0.89], [2.6, 0.87], [3.15, 0.9], [3.7, 0.925], [4.45, 0.93], [4.663, 0.88]],
    roll: 5, sill: 0.22,
    plan: [[0, 0.83], [0.08, 0.85], [0.9, 0.875], [2.3, 0.855], [2.9, 0.865], [3.6, 0.9], [4.3, 0.875], [4.6, 0.84], [4.663, 0.81]],
    flank: [[0, 0.09], [0.1, 0.03], [0.38, 0.012], [0.62, 0.025], [0.7, 0], [0.92, 0.02], [1, 0.06]],
    nose: [[0.2, 0.16], [0.45, 0.08], [0.62, 0.05], [0.82, 0]],
    tail: [[0.2, 0.15], [0.48, 0.06], [0.7, 0.045], [0.9, 0]],
    cabin: {
      roof: [[1.66, 0.94], [2.1, 1.225], [2.24, 1.285], [2.55, 1.31], [2.95, 1.285], [3.12, 1.25], [4.02, 1.02], [4.38, 0.955]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass", "paint"],
      half: [[1.6, 0.72], [2.8, 0.74], [4.4, 0.7]], lean: 0.32, waist: 0.955, round: 0.055,
      cuts: [[null, [2.78, 2.72]]],
    },
  },
  // The bonnet lies lower than the wings, and the lamps stand on those.
  prompsche: {
    L: 4.29, W: 1.775, H: 1.31, polish: 1.25,
    axles: [0.98, 3.2], r: [0.31, 0.325], tyre: [0.2, 0.27], big: 1.04,
    spine: curve([[0, 0.52], [0.14, 0.58], [0.55, 0.71], [1.18, 0.895], [2.4, 0.9], [3.2, 0.93], [3.7, 0.84], [4.1, 0.69], [4.29, 0.56]]),
    rail: [[0, 0.5], [0.11, 0.53], [0.16, 0.56], [0.275, 0.79], [0.45, 0.825], [0.9, 0.86], [1.4, 0.875], [2.3, 0.85], [2.75, 0.885], [3.2, 0.905], [3.6, 0.845], [4, 0.72], [4.29, 0.54]],
    roll: 5, sill: 0.2,
    plan: [[0, 0.56], [0.08, 0.68], [0.25, 0.755], [0.7, 0.81], [1, 0.82], [1.6, 0.785], [2.4, 0.795], [3.2, 0.8], [3.8, 0.785], [4.1, 0.71], [4.24, 0.6], [4.29, 0.5]],
    flank: [[0, 0.08], [0.14, 0.02], [0.45, 0], [0.72, 0.02], [0.9, 0.08], [1, 0.15]],
    hips: [[3.22, 0.5, 0.95, 0.62, 0.09], [0.95, 0.5, 0.7, 0.5, 0.03]],
    nose: [[0.18, 0.1], [0.34, 0.01], [0.5, 0], [0.62, 0.06]],
    tail: [[0.2, 0.1], [0.36, 0.01], [0.5, 0], [0.7, 0.06]],
    cabin: {
      roof: [[1.18, 0.9], [1.78, 1.235], [1.95, 1.29], [2.22, 1.31], [2.55, 1.27], [2.85, 1.19], [3.42, 0.97], [3.8, 0.8]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass", "paint"],
      half: [[1.2, 0.655], [2.4, 0.695], [3.2, 0.63], [3.8, 0.54]], lean: 0.36, waist: [[1.2, 0.935], [3.4, 0.945]], frame: 0.125, soft: [0.05, 2], round: 0.08,
      cuts: [[null, [2.36, 2.34]], [[2.45, 2.42], null]],
    },
  },
  // One line from the bumper to the roof.
  contextach: {
    L: 4.14, W: 2, H: 1.07, polish: 1.35,
    axles: [0.93, 3.3], r: [0.285, 0.325], tyre: [0.21, 0.34], big: 1, gap: 0.016,
    spine: [[0, 0.38], [0.06, 0.42], [1.05, 0.655], [2.5, 0.85], [3.9, 0.8], [4.14, 0.76]],
    rail: [[0, 0.36], [0.06, 0.4], [0.6, 0.59], [0.95, 0.665], [1.4, 0.68], [2.3, 0.71], [2.75, 0.81], [3.9, 0.79], [4.14, 0.74]],
    roll: 9, sill: 0.17,
    plan: [[0, 0.68], [0.12, 0.78], [0.5, 0.85], [1, 0.88], [1.7, 0.86], [2.6, 0.895], [3.4, 0.93], [4.05, 0.91], [4.14, 0.89]],
    flank: [[0, 0.1], [0.14, 0.02], [0.5, 0], [0.56, 0.02], [1, 0.15]],
    nose: [[0.12, 0.2], [0.26, 0.04], [0.4, 0]],
    tail: [[0.2, 0.22], [0.42, 0.12], [0.62, 0.02], [0.8, 0]],
    arch: [null, SLASHED],
    cabin: {
      roof: [[1, 0.64], [1.86, 1], [1.98, 1.045], [2.3, 1.07], [2.52, 1.045], [2.68, 0.98], [3.95, 0.8]],
      skin: ["glass", "paint", "paint", "paint", "black", "paint"],
      half: [[1, 0.7], [1.9, 0.72], [2.6, 0.7], [3.95, 0.56]], lean: 0.62, waist: [[1, 0.7], [2.5, 0.77]], frame: 0.085, round: 0.04, post: 0.03,
      cuts: [[null, [2.32, 2.18]]],
      odd: [[[2.4, 0.785], [2.29, 0.965], [2.46, 0.95], [2.72, 0.8]]],
    },
  },
  f40: {
    L: 4.36, W: 1.97, H: 1.124, polish: 1.45,
    axles: [1.02, 3.44], r: [0.32, 0.34], tyre: [0.24, 0.33], big: 1.06, gap: 0.016,
    spine: [[0, 0.44], [0.06, 0.49], [0.6, 0.63], [1.25, 0.76], [2.4, 0.84], [3.5, 0.87], [4.25, 0.85], [4.36, 0.83]],
    rail: [[0, 0.42], [0.06, 0.47], [0.5, 0.63], [1, 0.72], [1.5, 0.72], [2.2, 0.745], [2.9, 0.84], [3.5, 0.87], [4.25, 0.85], [4.36, 0.83]],
    roll: 5, sill: 0.16,
    plan: [[0, 0.64], [0.07, 0.76], [0.3, 0.86], [1, 0.925], [1.9, 0.89], [2.8, 0.93], [3.5, 0.965], [4.2, 0.94], [4.36, 0.92]],
    flank: [[0, 0.05], [0.1, 0.015], [0.46, 0], [0.9, 0.03], [1, 0.09]],
    nose: [[0.12, 0.08], [0.3, 0], [0.44, 0.01]],
    tail: [[0.2, 0.12], [0.45, 0.01], [0.8, 0]],
    cabin: {
      roof: [[1.2, 0.74], [1.94, 1.06], [2.08, 1.1], [2.4, 1.124], [2.62, 1.09], [3.7, 0.86]],
      skin: ["glass", "paint", "paint", "paint", "black"],
      half: [[1.2, 0.72], [2.4, 0.76], [3.7, 0.66]], lean: 0.5, waist: [[1.2, 0.78], [2.6, 0.83]], frame: 0.09, round: 0.05, post: 0.03,
      cuts: [[null, [2.24, 2.18]]],
      odd: [[[2.33, 0.83], [2.28, 1.02], [2.5, 1.01], [2.86, 0.87]]],
    },
  },
  veyrun: {
    L: 4.462, W: 1.998, H: 1.204, polish: 1.7,
    axles: [0.98, 3.62], r: [0.35, 0.365], tyre: [0.26, 0.36], big: 1.06, gap: 0.016,
    spine: curve([[0, 0.56], [0.08, 0.68], [0.35, 0.78], [1.15, 0.89], [2.5, 0.93], [3.5, 0.95], [4.1, 0.91], [4.38, 0.82], [4.462, 0.7]]),
    rail: [[0, 0.52], [0.09, 0.65], [0.35, 0.79], [0.7, 0.86], [1.05, 0.885], [1.5, 0.85], [2.2, 0.82], [2.8, 0.88], [3.3, 0.95], [3.7, 0.95], [4.1, 0.88], [4.38, 0.77], [4.462, 0.65]],
    roll: 4, sill: 0.18,
    plan: [[0, 0.52], [0.06, 0.66], [0.22, 0.8], [0.6, 0.915], [1, 0.95], [1.6, 0.915], [2.4, 0.91], [3.3, 0.95], [3.8, 0.935], [4.2, 0.82], [4.4, 0.67], [4.462, 0.54]],
    flank: [[0, 0.09], [0.14, 0.02], [0.45, 0], [0.7, 0.02], [0.9, 0.09], [1, 0.17]],
    hips: [[3.6, 0.55, 0.8, 0.5, 0.035]],
    nose: [[0.18, 0.06], [0.4, 0], [0.62, 0.02]],
    tail: [[0.2, 0.12], [0.45, 0.01], [0.7, 0]],
    cabin: {
      roof: [[1.12, 0.88], [1.8, 1.12], [2.02, 1.175], [2.32, 1.204], [2.7, 1.175], [3.2, 1.065], [3.95, 0.93]],
      skin: ["glass", "paint", "paint", "paint", "glass", "paint"],
      half: [[1.1, 0.72], [2.3, 0.77], [3.95, 0.52]], lean: 0.52, waist: [[1.1, 0.915], [3.5, 0.945]], frame: 0.12, soft: [0.04, 1], round: 0.08, post: 0.03,
      cuts: [[null, [2.46, 2.38]], [[2.55, 2.46], null]],
    },
  },
  // A drop of water with a bar across its back window.
  priors: {
    L: 4.45, W: 1.725, H: 1.49, polish: 0.6,
    axles: [0.92, 3.58], r: [0.31, 0.31], tyre: [0.17, 0.17], big: 1,
    spine: curve([[0, 0.58], [0.07, 0.69], [0.3, 0.79], [0.9, 0.985], [3.6, 1], [4.2, 0.98], [4.38, 0.93], [4.45, 0.84]]),
    rail: [[0, 0.55], [0.08, 0.67], [0.35, 0.79], [0.9, 0.915], [2.2, 0.93], [3.8, 0.97], [4.2, 0.95], [4.38, 0.9], [4.45, 0.81]],
    roll: 4, sill: 0.21,
    plan: [[0, 0.56], [0.07, 0.68], [0.3, 0.79], [0.9, 0.845], [3.5, 0.855], [4.05, 0.81], [4.33, 0.72], [4.45, 0.62]],
    flank: [[0, 0.07], [0.1, 0.015], [0.5, 0], [0.76, 0.012], [0.94, 0.05], [1, 0.09]],
    nose: [[0.2, 0.06], [0.42, 0], [0.7, 0.05]],
    tail: [[0.2, 0.06], [0.45, 0], [0.9, 0.05]],
    cabin: {
      roof: [[0.78, 0.94], [1.66, 1.38], [1.92, 1.465], [2.25, 1.49], [2.95, 1.45], [3.15, 1.42], [3.96, 1.25], [4.07, 1.2], [4.26, 0.93]],
      skin: ["glass", "paint", "paint", "paint", "paint", "glass", "black", "glass"],
      half: [[0.8, 0.72], [2.2, 0.77], [4.3, 0.7]], lean: 0.27, waist: [[1, 0.985], [3.8, 1.02]], frame: 0.115, round: 0.06,
      cuts: [[null, [1.52, 1.5]], [[1.6, 1.62], [2.5, 2.5]], [[2.6, 2.6], [3.62, 3.4]]],
    },
  },
  transit: {
    L: 5.23, W: 1.974, H: 2.4, polish: 0.5,
    axles: [1.02, 4.12], r: [0.355, 0.355], tyre: [0.2, 0.2], big: 1,
    spine: [[0, 0.98], [0.08, 1.08], [0.35, 1.2], [0.95, 1.34], [5.1, 1.36], [5.23, 1.34]],
    rail: [[0, 0.94], [0.08, 1.04], [0.35, 1.14], [0.95, 1.26], [5.1, 1.32], [5.23, 1.3]],
    roll: 5, sill: 0.28,
    plan: [[0, 0.7], [0.08, 0.82], [0.35, 0.92], [1, 0.965], [5.1, 0.967], [5.23, 0.945]],
    flank: [[0, 0.04], [0.07, 0.01], [0.42, 0], [0.48, 0.012], [0.96, 0.02], [1, 0.035]],
    nose: [[0.3, 0.05], [0.6, 0], [0.9, 0.02], [1.08, 0.06]],
    tail: [[0.3, 0.03], [0.6, 0], [1.3, 0.02]],
    cabin: {
      roof: [[0.86, 1.3], [1.5, 2.02], [1.66, 2.18], [1.95, 2.34], [2.4, 2.4], [4.95, 2.4], [5.13, 2.33], [5.17, 1.3]],
      skin: ["glass", "paint", "paint", "paint", "paint", "paint", "paint"],
      half: [[0.8, 0.86], [1.6, 0.935], [5.2, 0.935]], lean: 0.075, waist: 1.37, frame: 0.16, cap: 1.98, round: 0.09,
      cuts: [[null, [2.1, 2.08]]],
    },
  },
  transformer: {
    L: 4.28, W: 1.72, H: 1.94, polish: 0.7,
    axles: [1.02, 3.38], r: [0.33, 0.33], tyre: [0.16, 0.16], big: 1,
    spine: [[0, 1.14], [0.06, 1.2], [0.3, 1.23], [4, 1.23], [4.22, 1.2], [4.28, 1.12]],
    rail: [[0, 1.12], [0.06, 1.18], [0.3, 1.205], [4, 1.205], [4.22, 1.18], [4.28, 1.1]],
    roll: 4, sill: 0.27,
    plan: [[0, 0.5], [0.05, 0.62], [0.16, 0.73], [0.4, 0.82], [0.9, 0.855], [3.5, 0.855], [3.95, 0.82], [4.17, 0.72], [4.25, 0.6], [4.28, 0.5]],
    flank: [[0, 0.07], [0.09, 0.02], [0.35, 0], [0.88, 0], [0.94, 0.018], [1, 0.035]],
    nose: [[0.25, 0.12], [0.45, 0.03], [0.7, 0], [1, 0.01], [1.2, 0.06]],
    tail: [[0.25, 0.12], [0.5, 0.02], [0.8, 0], [1.2, 0.05]],
    cabin: {
      roof: [[0.1, 1.2], [0.36, 1.68], [0.47, 1.79], [0.75, 1.89], [1.3, 1.94], [3.4, 1.94], [3.88, 1.88], [4.06, 1.76], [4.2, 1.22]],
      skin: ["glass", "paint", "paint", "paint", "paint", "paint", "paint", "glass"],
      half: [[0.1, 0.62], [0.36, 0.76], [0.55, 0.8], [3.75, 0.8], [3.98, 0.76], [4.2, 0.62]], lean: 0.13, waist: 1.255, frame: 0.19, cap: 1.75, soft: [0.06, 1], round: 0.1, post: 0.03,
      cuts: [[[0.6, 0.72], [1.25, 1.25]], [[1.35, 1.35], [2.03, 2.03]], [[2.13, 2.13], [2.81, 2.81]], [[2.91, 2.91], [3.58, 3.54]]],
    },
  },
  // The saloon, with two metres of meeting room let in.
  mergecedes: {
    L: 6.2, W: 1.82, H: 1.44, polish: 1.3,
    axles: [0.95, 5.02], r: [0.33, 0.33], tyre: [0.2, 0.2],
    spine: [[0, 0.86], [0.06, 0.91], [1.55, 0.985], [5.3, 1], [5.98, 0.985], [6.13, 0.96], [6.2, 0.9]],
    rail: [[0, 0.83], [0.06, 0.87], [1.55, 0.94], [5.3, 0.955], [5.98, 0.945], [6.13, 0.925], [6.2, 0.87]],
    roll: 5, sill: 0.21,
    plan: [[0, 0.77], [0.07, 0.83], [0.5, 0.88], [1.2, 0.895], [5.2, 0.895], [5.9, 0.87], [6.13, 0.82], [6.2, 0.76]],
    flank: [[0, 0.05], [0.07, 0.01], [0.42, 0], [0.44, 0.016], [0.68, 0.01], [0.93, 0.025], [1, 0.07]],
    nose: [[0.2, 0.07], [0.5, 0.02], [0.86, 0.05]],
    tail: [[0.2, 0.07], [0.5, 0], [0.94, 0.05]],
    cabin: {
      roof: [[1.5, 0.98], [2.08, 1.365], [2.26, 1.42], [2.7, 1.44], [4.4, 1.44], [4.76, 1.41], [4.92, 1.355], [5.46, 1.01]],
      skin: ["glass", "paint", "paint", "paint", "paint", "paint", "glass"],
      half: 0.79, lean: 0.24, waist: 1.02, round: 0.055,
      cuts: [[null, [2.62, 2.62]], [[2.72, 2.72], [3.44, 3.44]], [[3.54, 3.54], [4.2, 4.2]], [[4.3, 4.3], [5, 4.88]]],
    },
  },
};
