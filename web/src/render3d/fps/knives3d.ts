/**
 * The knives that aren't the usual one (`KNIFE_SHAPES` in `core/src/skins.ts`): a claw with a ring for the finger, and one
 * that folds into its own handles. What they are for is what the hand does with them, so each has its own tricks, one for
 * being drawn and a longer one for being looked at: `trick` poses its parts at a moment of one, and says where the wrist
 * has it. They cut like any other knife.
 */
import type { KnifeShape } from "@tokenmaxxing/core/skins.ts";
import * as THREE from "three";
import { Model, toon } from "../kit/kit.ts";
import { FIRST_FINGER } from "./fists3d.ts";
import { type GunModel, HELD, type Trick } from "./guns3d.ts";

const INK = "#1f2329";
const RUBBER = "#262a30";
const EDGE = "#7d8796";
const BLADE = "#c9d2dc";
const KEEN = "#eef3f7";
const BRASS = "#d2a545";

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const TURN = Math.PI * 2;

/** A way through moments, `[seconds, value]`, eased from each to the next: held before the first and after the last. */
type Way = readonly (readonly [at: number, value: number])[];
function along(way: Way, t: number): number {
  const next = way.findIndex(([at]) => at > t);
  if (next === 0) return way[0]![1];
  if (next < 0) return way.at(-1)![1];
  const [[a, from], [b, to]] = [way[next - 1]!, way[next]!];
  const k = (t - a) / (b - a);
  return from + (to - from) * k * k * (3 - 2 * k);
}
/** The same for several at once. */
const each = (ways: readonly [Way, Way, Way], t: number): [number, number, number] => [
  along(ways[0], t),
  along(ways[1], t),
  along(ways[2], t),
];

type Put = (
  y: number,
  z: number,
  h: number,
  d: number,
  w: number,
  color: string,
  turn?: number,
) => THREE.Mesh;
/** Boxes in the plane of the blade, by their middle: up, along, how high, how long, how thick; turned in that plane. */
const flats =
  (m: Model): Put =>
  (y, z, h, d, w, color, turn = 0) => {
    const box = m.box([w, h, d], toon(color), [0, 0, 0], Math.min(h, w) * 0.12);
    // The kit has a box by its foot.
    const foot = box.position.y;
    box.position.set(0, y + (foot - h / 2) * Math.cos(turn), z + (foot - h / 2) * Math.sin(turn));
    box.rotation.x = turn;
    return box;
  };

/** Points along an arc in the blade's plane: `[y, z, turn]`, the turn along the arc. */
function arc(
  cy: number,
  cz: number,
  r: number,
  from: number,
  to: number,
  n: number,
): [y: number, z: number, turn: number][] {
  return Array.from({ length: n }, (_, i) => {
    const a = from + ((to - from) * (i + 0.5)) / n;
    return [cy + Math.sin(a) * r, cz + Math.cos(a) * r, -(a - Math.PI / 2)];
  });
}

/** Where the ring sits along the claw and how far the palm tilts relative to the blade. */
const RING = -0.058;
export const CLAW_LEAN = -0.12;

/** A claw: a ring, a grip that bends with the hand, and a blade that goes on bending. */
function karambit(): GunModel {
  const root = new Model();
  // Everything turns about the ring, which is where the finger is.
  const spun = root.part([0, 0.012, RING]);
  const b = flats(spun);
  const ring = 10;
  for (let i = 0; i < ring; i++) {
    const a = (i / ring) * Math.PI * 2;
    b(Math.sin(a) * 0.0185, Math.cos(a) * 0.0185, 0.0075, 0.0135, 0.011, EDGE, -a + Math.PI / 2);
  }
  // The grip, bowed up a little, with a groove a finger.
  for (const [i, [y, z, turn]] of arc(-0.11, 0.07, 0.12, 2.0, 1.16, 6).entries()) {
    b(y, z, 0.026, 0.0215, 0.019, RUBBER, turn);
    b(y - 0.001, z, 0.0275, 0.005, 0.0205, INK, turn);
    if (i % 2 === 0) b(y + 0.002, z, 0.006, 0.006, 0.0225, BRASS, turn);
  }
  b(-0.004, 0.123, 0.036, 0.008, 0.022, EDGE, 0.36);
  // The blade: along, then down and back to a point, keen on the inside.
  const blade = arc(-0.077, 0.123, 0.074, 1.5, -0.42, 11);
  for (const [i, [y, z, turn]] of blade.entries()) {
    const wide = 0.034 * (1 - (i / blade.length) ** 1.7) + 0.0035;
    b(y, z, wide, 0.0165, 0.007, BLADE, turn);
    // Its edge is on the inner side: towards the middle of the bend.
    const [dy, dz] = [-0.077 - y, 0.123 - z];
    const far = Math.hypot(dy, dz);
    const k = (wide * 0.42) / far;
    b(y + dy * k, z + dz * k, wide * 0.22, 0.0162, 0.0045, KEEN, turn);
  }
  return {
    root,
    mag: null,
    bolt: null,
    boltTravel: 0,
    muzzle: v(0, -0.03, 0.18),
    sight: v(0, 0.06, 0),
    fore: v(0, 0, 0),
    hold: "blade",
    tricks: { draw: 0.95, look: 4 },
    trick: (kind, t): Trick => {
      const isDraw = kind === "draw";
      // Round the finger: twice as it comes up, three times to show off; caught a little too far, and home.
      spun.rotation.x = along(isDraw ? CLAW.drawSpin : CLAW.lookSpin, t);
      return isDraw
        ? { loose: along(CLAW.drawLoose, t), at: each(CLAW.drawAt, t), turn: each(CLAW.drawTurn, t) }
        : { loose: along(CLAW.lookLoose, t), at: each(CLAW.lookAt, t), turn: each(CLAW.lookTurn, t) };
    },
    grip: {
      // The ring sits on the index finger. Pitch the grip forward so the hook points away from the player.
      lies: [Math.PI, Math.PI / 2, 0],
      at: [RING - FIRST_FINGER + 0.009, -0.018, -0.011],
      lean: CLAW_LEAN,
      hooked: true,
      cut: [0.46, 0.52],
      runTurn: [0.08, 0.2, 0.14],
      rest: { at: [0.092, -0.072, -0.35], turn: [-0.92, 0.1, -0.18] },
      elbow: [0.29, -0.45, 0.02],
    },
  };
}

/** The claw's moves. The wrist leads: it dips as the knife goes round, and gives as it is caught. */
const CLAW = {
  drawSpin: [
    [0, -TURN * 2],
    [0.62, 0.24],
    [0.76, -0.07],
    [0.9, 0],
  ],
  drawLoose: [
    [0.5, 1],
    [0.64, 0],
  ],
  drawAt: [
    [
      [0, 0.05],
      [0.4, -0.012],
      [0.9, 0],
    ],
    [
      [0, -0.13],
      [0.26, 0.022],
      [0.6, 0.004],
      [0.72, 0.018],
      [0.95, 0],
    ],
    [
      [0, -0.05],
      [0.5, -0.05],
      [0.85, 0],
    ],
  ],
  drawTurn: [
    [
      [0, 0.5],
      [0.3, -0.05],
      [0.62, 0.12],
      [0.8, -0.03],
      [0.95, 0],
    ],
    [
      [0, -0.4],
      [0.6, -0.08],
      [0.95, 0],
    ],
    [
      [0, -0.6],
      [0.28, 0.2],
      [0.62, -0.14],
      [0.78, 0.05],
      [0.95, 0],
    ],
  ],
  lookSpin: [
    [1.15, 0],
    [1.32, 0.35],
    [2.4, -TURN * 3 - 0.24],
    [2.54, -TURN * 3 + 0.07],
    [2.68, -TURN * 3],
  ],
  lookLoose: [
    [1.15, 0],
    [1.32, 1],
    [2.26, 1],
    [2.42, 0],
  ],
  lookAt: [
    [
      [0, 0],
      [0.35, -0.05],
      [3.45, -0.045],
      [3.95, 0],
    ],
    [
      [0, 0],
      [0.35, 0.042],
      [1.15, 0.036],
      [1.32, 0.02],
      [1.8, 0.046],
      [2.4, 0.024],
      [2.54, 0.042],
      [3.45, 0.044],
      [3.95, 0],
    ],
    [
      [0, 0],
      [0.35, 0.02],
      [1.12, 0.02],
      [1.36, -0.05],
      [2.28, -0.05],
      [2.6, 0.02],
      [3.45, 0.02],
      [3.95, 0],
    ],
  ],
  lookTurn: [
    // Its face to the eye; and once it is caught, over, for the back of it.
    [
      [0, 0],
      [0.35, 0.22],
      [1.1, 0.12],
      [1.32, 0.3],
      [2.4, -0.02],
      [2.95, 0.66],
      [3.45, 0.6],
      [3.95, 0],
    ],
    [
      [0, 0],
      [0.35, -0.28],
      [2.5, -0.24],
      [2.95, 0.3],
      [3.45, 0.26],
      [3.95, 0],
    ],
    [
      [0, 0],
      [0.35, 0.2],
      [1.15, 0.26],
      [1.32, 0.02],
      [2.4, 0.16],
      [2.56, 0.02],
      [2.95, 0.42],
      [3.45, 0.36],
      [3.95, 0],
    ],
  ],
} as const satisfies Record<string, Way | readonly [Way, Way, Way]>;

/** Two handles and a blade on two pins. The hand keeps one handle; the rest goes round it. */
function butterfly(): GunModel {
  const root = new Model();
  const PIN = 0.052;
  // The whole of it, when it rolls over the knuckles.
  const all = root.part([0, 0, 0.03]);
  const home: [number, number, number] = [0, 0, PIN - 0.03];
  const half = (m: Model, side: 1 | -1) => {
    const b = flats(m);
    // Channels: two cheeks with the gap the blade lies in, and holes down the length of them.
    for (const x of [-1, 1]) {
      const cheek = b(side * 0.0095, -0.052, 0.0145, 0.112, 0.0055, "#343a44");
      cheek.position.x = x * 0.0068;
      for (let i = 0; i < 5; i++) {
        const hole = b(side * 0.0095, -0.016 - i * 0.019, 0.006, 0.008, 0.0012, INK);
        hole.position.x = x * 0.0098;
      }
    }
    b(side * 0.0165, -0.052, 0.002, 0.108, 0.013, "#4d5562");
    b(side * 0.0095, -0.109, 0.0165, 0.006, 0.0205, EDGE);
  };
  const safe = all.part(home);
  half(safe, -1);
  // The blade and the other handle, on the pins.
  const blade = all.part(home);
  const b = flats(blade);
  b(0, 0.006, 0.03, 0.014, 0.008, EDGE);
  for (const y of [-0.0085, 0.0085]) b(y, 0, 0.006, 0.006, 0.022, BRASS);
  b(0.001, 0.066, 0.024, 0.108, 0.0055, BLADE);
  b(-0.0125, 0.066, 0.005, 0.104, 0.0032, KEEN);
  b(0.0055, 0.068, 0.0035, 0.07, 0.0064, EDGE);
  // A clipped point.
  b(-0.0015, 0.123, 0.0185, 0.012, 0.005, BLADE);
  b(-0.0045, 0.131, 0.0125, 0.01, 0.0046, BLADE);
  b(-0.0075, 0.138, 0.0065, 0.008, 0.004, KEEN);
  const bite = all.part(home);
  half(bite, 1);
  const latch = bite.part([0, 0.004, -0.112]);
  flats(latch)(0, -0.006, 0.004, 0.014, 0.008, BRASS);
  return {
    root,
    mag: null,
    bolt: null,
    boltTravel: 0,
    muzzle: v(0, 0, 0.19),
    sight: v(0, 0.06, 0),
    fore: v(0, 0, 0),
    hold: "blade",
    tricks: { draw: 1, look: 4.3 },
    trick: (kind, t): Trick => {
      const moves = kind === "draw" ? FOLD.draw : FOLD.look;
      const shut = along(moves.shut, t);
      const roll = along(moves.roll, t);
      // Shut, the blade lies back between the handles, and the free one has gone all the way round to meet it.
      blade.rotation.x = shut * Math.PI;
      bite.rotation.x = along(moves.free, t) * TURN;
      all.rotation.x = roll;
      latch.rotation.x = Math.sin(t * 31) * 0.8 * Math.min(1, shut + Math.abs(Math.sin(roll / 2)));
      return { loose: along(moves.loose, t), at: each(moves.at, t), turn: each(moves.turn, t) };
    },
    grip: {
      ...HELD,
      // Set by eye on the hand itself: the thumb's side to you, the handles across the palm, the point up at the cross.
      lies: [0.966, -1.314, 1.192],
      at: [-0.002, 0, 0.006],
      lean: -0.56,
      diagonal: 0.42,
      cut: [0.32, -0.34],
      runLift: 0.012,
      runTurn: [-0.06, 0, 0.1],
      rest: { at: [0.152, -0.124, -0.39], turn: [-0.424, 0.095, -0.878] },
      // Behind the hand, so that the arm goes on in the line of the blade and the wrist is straight.
      elbow: [0.21, -0.33, 0.07],
    },
  };
}

interface Fold {
  /** How far shut the blade is, and how far round the free handle: that one runs ahead. */
  shut: Way;
  free: Way;
  roll: Way;
  loose: Way;
  at: readonly [Way, Way, Way];
  turn: readonly [Way, Way, Way];
}
/** The folding one's moves: every throw is the wrist's, a moment before. */
const FOLD: Record<"draw" | "look", Fold> = {
  draw: {
    // Thrown open on the way up, once over the hand, and shut to the pins with a snap.
    shut: [
      [0.06, 1],
      [0.3, 0],
      [0.4, 0.05],
      [0.52, 0.42],
      [0.72, -0.035],
      [0.82, 0],
    ],
    free: [
      [0.02, 1],
      [0.27, 0.06],
      [0.42, 0.02],
      [0.54, 0.36],
      [0.7, 0],
    ],
    roll: [
      [0.36, 0],
      [0.72, -TURN - 0.16],
      [0.86, -TURN],
    ],
    loose: [
      [0.32, 0],
      [0.42, 1],
      [0.64, 1],
      [0.74, 0],
    ],
    at: [
      [
        [0, 0.03],
        [0.4, -0.025],
        [1, 0],
      ],
      [
        [0, -0.12],
        [0.2, 0.062],
        [0.36, 0.025],
        [0.54, 0.061],
        [0.74, 0.006],
        [1, 0],
      ],
      [
        [0, -0.02],
        [0.6, -0.03],
        [1, 0],
      ],
    ],
    turn: [
      [
        [0, 0.4],
        [0.3, 0.05],
        [1, 0],
      ],
      [
        [0, 0.25],
        [0.7, 0.2],
        [1, 0],
      ],
      // The flick: down with it, and up again.
      [
        [0, 0.5],
        [0.2, -0.3],
        [0.38, 0.2],
        [0.6, -0.12],
        [0.74, 0.12],
        [0.88, -0.04],
        [1, 0],
      ],
    ],
  },
  look: {
    // Shut and open; a look at it; then the fan, two fast ones and over the hand.
    shut: [
      [0.35, 0],
      [0.62, 1],
      [0.76, 1],
      [1.0, -0.04],
      [1.1, 0],
      [2.0, 0],
      [2.2, 0.9],
      [2.4, 0.04],
      [2.58, 0.9],
      [2.8, 0],
      [2.94, 0.36],
      [3.14, -0.035],
      [3.24, 0],
    ],
    free: [
      [0.32, 0],
      [0.64, 1],
      [0.73, 1],
      [0.97, 0],
      [1.97, 0],
      [2.18, 0.94],
      [2.37, 0.02],
      [2.55, 0.94],
      [2.77, 0.02],
      [2.94, 0.34],
      [3.12, 0],
    ],
    roll: [
      [2.76, 0],
      [3.14, -TURN - 0.16],
      [3.28, -TURN],
    ],
    loose: [
      [2.72, 0],
      [2.82, 1],
      [3.06, 1],
      [3.16, 0],
    ],
    at: [
      [
        [0, 0],
        [0.32, -0.055],
        [3.8, -0.05],
        [4.25, 0],
      ],
      [
        [0, 0],
        [0.32, 0.045],
        [0.5, 0.032],
        [0.9, 0.054],
        [2.0, 0.042],
        [2.2, 0.056],
        [2.4, 0.038],
        [2.6, 0.056],
        [2.8, 0.036],
        [2.96, 0.062],
        [3.16, 0.034],
        [3.8, 0.044],
        [4.25, 0],
      ],
      [
        [0, 0],
        [0.32, 0.01],
        [3.8, 0.01],
        [4.25, 0],
      ],
    ],
    turn: [
      [
        [0, 0],
        [0.32, 0.12],
        [3.2, 0.1],
        [3.55, 0.75],
        [3.8, 0.7],
        [4.25, 0],
      ],
      // Its flat side to the eye; and at the end over, for the other one.
      [
        [0, 0],
        [0.32, 0.34],
        [3.2, 0.36],
        [3.55, 0.1],
        [3.8, 0.12],
        [4.25, 0],
      ],
      // The wrist, a moment ahead of every throw.
      [
        [0, 0],
        [0.32, 0.12],
        [0.52, 0.42],
        [0.74, 0.3],
        [0.92, -0.22],
        [1.12, 0.12],
        [1.95, 0.08],
        [2.1, 0.32],
        [2.3, -0.06],
        [2.48, 0.32],
        [2.7, -0.08],
        [2.94, 0.2],
        [3.14, -0.06],
        [3.3, 0.1],
        [3.8, 0.12],
        [4.25, 0],
      ],
    ],
  },
};

export const KNIVES: Record<KnifeShape, () => GunModel> = { karambit, butterfly };
