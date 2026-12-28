/** The two that are for going fast: a Norton Commando with low bars, and a Yamaha R1 in all its plastic. */
import { Vector3 } from "three";
import type { P2 } from "../../art/car-lines.ts";
import { type Bike, D, left, pair, SIZE, way } from "./bike3d-parts.ts";
import type { P3 } from "./car3d-mesh.ts";
import { pts, RED } from "./car3d-parts.ts";
import { CHROME, INK, STEEL, TRIM } from "./car3d-skin.ts";

const LEATHER = "#7a4a2b";
const ALLOY = "#c3cacf";
/** Painted iron, a shade off black or its fins would not show. */
const BARREL = "#4c4b55";

// MARK: Norton Commando

export const commando: Bike = {
  polish: 1.25,
  front: { x: 0.46, r: 0.213, half: 0.03, rim: 0.172 },
  rear: { x: -0.452, r: 0.213, half: 0.037, rim: 0.168 },
  rake: 0.44,
  trail: 0.035,
  stand: { lean: 0.15, foot: [-0.08, -0.175] },
  driver: {
    at: [-0.115, 0.44, 0],
    size: SIZE,
    lean: 0.4,
    knees: 0.52,
    hands: pair([0.232, 0.588, 0.185]),
    feet: pair([-0.13, 0.2, 0.155]),
  },
  guest: {
    at: [-0.375, 0.475, 0],
    size: SIZE,
    lean: 0.26,
    knees: 0.5,
    hands: pair([-0.12, 0.57, 0.13]),
    feet: pair([-0.33, 0.22, 0.165]),
  },
  stop: { hips: [0.01, -0.012], out: 0.2, ahead: 0.02, both: false, lean: 0.1 },
  build(w, dress) {
    const { front: f, rear: r } = this;
    for (const [part, hub] of [
      ["front", f],
      ["rear", r],
    ] as const) {
      w.tyre(part, hub, CHROME, 0.016);
      w.spokes(part, hub, 12, 0.0085, STEEL, 0.034);
      w.hub(part, 0.055, 0.036, ALLOY);
    }
    const steer = (y: number): P3 => [0.4213 - (y - 0.213) * 0.4708, y, 0];

    // The cradle: down from the head, under the engine and up behind it, a rail under the saddle, and the arms to the wheel.
    w.tube("frame", [steer(0.44), steer(0.565)], 0.024, INK, { sides: 8, few: 4, shine: 0.8 });
    w.both((s) => {
      w.tube(
        "frame",
        way(
          "0.3,0.462,0.014 0.215,0.26,0.045 0.165,0.125,0.055 0.1,0.1,0.058 -0.13,0.1,0.058 -0.175,0.15,0.058 -0.14,0.4,0.05",
          s,
        ),
        0.0115,
        INK,
        { sides: 5, shine: 0.8, rough: [0, 2, 4, 6] },
      );
      w.tube("frame", way("0.02,0.41,0.04 -0.17,0.4,0.055 -0.42,0.405,0.055", s), 0.0105, INK, {
        sides: 4,
        shine: 0.8,
        near: true,
      });
      w.tube(
        "frame",
        [
          [-0.165, 0.2, s * 0.052],
          [r.x, r.r, s * 0.056],
        ],
        0.0145,
        INK,
        { sides: 6, shine: 0.8 },
      );
      // Shocks, the spring round the lower half.
      const [top, low]: [P3, P3] = [
        [-0.33, 0.4, s * 0.068],
        [-0.425, 0.225, s * 0.07],
      ];
      const at = (t: number): P3 => [top[0] + (low[0] - top[0]) * t, top[1] + (low[1] - top[1]) * t, top[2]];
      w.tube("frame", [top, at(0.3)], 0.019, INK, { near: true });
      w.tube("frame", [at(0.3), at(0.9)], 0.0165, CHROME);
    });

    // The engine: two cylinders in their fins, leaning into the wind over polished cases. Black barrels, a bright head.
    w.loft(
      "frame",
      [
        { at: [0.13, 0.185], out: 0.05, up: 0.05, square: 3 },
        { at: [0.095, 0.19], out: 0.066, up: 0.068, square: 3, near: true },
        { at: [-0.06, 0.2], out: 0.068, up: 0.072, square: 3 },
        { at: [-0.16, 0.215], out: 0.05, up: 0.05, square: 3 },
      ],
      STEEL,
      { sides: 8, few: 4 },
    );
    w.both((s) => {
      w.lathe("frame", [0.05, 0.195, s * 0.06], [0, 0, s], pts("0,0.062 0.026,0.059 0.026,0"), CHROME, {
        sides: 10,
        near: true,
      });
      w.lathe("frame", [-0.085, 0.21, s * 0.058], [0, 0, s], pts("0,0.052 0.02,0.05 0.02,0"), CHROME, {
        sides: 9,
        near: true,
      });
      if (w.lean)
        for (const [x, y, r] of [
          [0.05, 0.195, 0.06],
          [-0.085, 0.21, 0.05],
        ] as const)
          w.face("frame", [x, y, s * 0.088], [0, 0, s], r, CHROME);
    });
    const tilt = 0.3;
    const up = (d: number): P2 => [0.035 + Math.sin(tilt) * d, 0.25 + Math.cos(tilt) * d];
    w.block("frame", [0.085, 0.15, 0.118], TRIM, [...up(0.065), 0], { cut: 0, pitch: -tilt });
    if (!w.lean)
      for (let i = 0; i < 5; i++)
        w.block("frame", [0.118, 0.0105, 0.148], i < 3 ? BARREL : ALLOY, [...up(0.026 + i * 0.026), 0], {
          cut: 0,
          pitch: -tilt,
          shine: 1.1,
        });
    else w.block("frame", [0.11, 0.08, 0.14], ALLOY, [...up(0.075), 0], { pitch: -tilt, shine: 1 });
    w.both((s) => {
      w.block("frame", [0.034, 0.03, 0.1], CHROME, [up(0.163)[0] + s * 0.03, up(0.163)[1] - s * 0.009, 0], {
        cut: 0,
        pitch: -tilt,
        near: true,
      });
      // Carburettors behind, one each.
      w.block("frame", [0.05, 0.045, 0.05], TRIM, [-0.035, 0.348, s * 0.036], {
        cut: 0,
        near: true,
        shine: 0.4,
      });
      // A pipe down each side: out ahead, down in front of the cradle and back past one's heel.
      w.tube(
        "frame",
        way(
          "0.12,0.342,0.036 0.17,0.337,0.05 0.2,0.3,0.068 0.19,0.215,0.086 0.15,0.13,0.098 0.08,0.1,0.102 -0.1,0.103,0.104",
          s,
        ),
        0.0155,
        CHROME,
        { rough: [0, 2, 4, 6] },
      );
      w.lathe(
        "frame",
        [-0.09, 0.103, s * 0.104],
        [-1, 0.13, 0],
        w.lean
          ? pts("0,0.016 0.08,0.032 0.37,0.022")
          : pts("0,0.016 0.07,0.029 0.27,0.031 0.37,0.02 0.355,0"),
        [CHROME, CHROME, CHROME, INK],
        { sides: 8, few: 4 },
      );
      w.exhaust.push(new Vector3(-0.47, 0.152, s * 0.104));
      w.tube("frame", way("-0.14,0.178,0.06 -0.14,0.178,0.19", s), 0.0115, INK, {
        sides: 4,
        ends: true,
        near: true,
      });
      w.tube("frame", way("-0.34,0.2,0.07 -0.34,0.2,0.185", s), 0.0095, INK, {
        sides: 4,
        ends: true,
        near: true,
      });
    });

    // The tank: long and flat on top, and thin between the knees.
    w.loft(
      "frame",
      [
        { at: [0.275, 0.47], out: 0.044, up: 0.04, down: 0.03, square: 2.8 },
        { at: [0.245, 0.47], out: 0.074, up: 0.062, down: 0.042, square: 2.8, near: true },
        { at: [0.18, 0.47], out: 0.086, up: 0.07, down: 0.046, square: 2.8 },
        { at: [0.06, 0.462], out: 0.08, up: 0.068, down: 0.044, square: 2.8, near: true },
        { at: [-0.02, 0.454], out: 0.06, up: 0.058, down: 0.036, square: 2.6 },
        { at: [-0.075, 0.446], out: 0.036, up: 0.028, down: 0.026, square: 2.4 },
      ],
      w.paint,
      { sides: 11, few: 6 },
    );
    w.lathe("frame", [0.13, 0.54, 0], [0.02, 1, 0], pts("0,0.024 0.012,0.024 0.017,0"), CHROME, {
      sides: 8,
      near: true,
    });
    const badge = w.sheet.swatch("badge", 0.12, 0.036, [200, 60], (g) => {
      g.fillStyle = w.paint;
      g.fillRect(-9, -9, 218, 78);
      g.fillStyle = "#e0b34a";
      g.beginPath();
      g.ellipse(100, 30, 98, 25, 0, 0, 7);
      g.fill();
      g.fillStyle = "#23222b";
      g.font = "italic 900 38px Georgia, serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("NEURON", 100, 32, 164);
    });
    w.both((s) =>
      w.picture(
        "frame",
        badge,
        [0.137, 0.476, s * 0.0925],
        [s, 0, 0],
        [0, 1, -s * 0.12],
        [0.115, 0.035],
        [0, 0.1, s],
        { near: true, shine: 0.7 },
      ),
    );

    // One long saddle with a hump, for whoever only came to look fast.
    w.loft(
      "frame",
      [
        { at: [-0.045, 0.424], out: 0.036, up: 0.014, down: 0.02, square: 3 },
        { at: [-0.09, 0.426], out: 0.062, up: 0.016, down: 0.026, square: 3, near: true },
        { at: [-0.24, 0.424], out: 0.074, up: 0.022, down: 0.026, square: 3 },
        { at: [-0.3, 0.426], out: 0.076, up: 0.044, down: 0.026, square: 3 },
        { at: [-0.4, 0.428], out: 0.074, up: 0.05, down: 0.026, square: 3 },
      ],
      LEATHER,
      { sides: 8, few: 4, shine: 0.5 },
    );
    w.loft(
      "frame",
      [
        { at: [-0.4, 0.426], out: 0.074, up: 0.053, down: 0.028, square: 3 },
        { at: [-0.45, 0.432], out: 0.074, up: 0.09, down: 0.034, square: 2.6, near: true },
        { at: [-0.5, 0.436], out: 0.066, up: 0.088, down: 0.034, square: 2.4 },
        { at: [-0.56, 0.436], out: 0.036, up: 0.045, down: 0.026, square: 2.2 },
      ],
      w.paint,
      { sides: 8, few: 5 },
    );
    w.both((s) =>
      w.plate("frame", pts("-0.06,0.4 -0.24,0.395 -0.21,0.29 -0.09,0.3"), s * 0.052, s * 0.064, w.paint, {}),
    );

    w.guard("frame", [r.x, r.r], r.r + 0.022, [70 * D, 172 * D], 0.042, ALLOY, { steps: 5, shine: 1.4 });
    w.guard("fork", [f.x, f.r], f.r + 0.022, [38 * D, 168 * D], 0.038, ALLOY, { steps: 6, shine: 1.4 });
    w.lathe(
      "frame",
      [-0.635, 0.375, 0],
      [-1, 0.1, 0],
      [
        [0, 0.021],
        [0.03, 0.025],
      ],
      CHROME,
      { sides: 8, few: 5 },
    );
    w.face("frame", [-0.665, 0.378, 0], [-1, 0.1, 0], 0.0245, RED, {
      sides: 8,
      few: 5,
      lamp: "tail",
      shine: 0.5,
    });
    w.tube("frame", way("-0.56,0.42,0 -0.64,0.375,0"), 0.011, INK, { sides: 5, near: true });
    w.plateAt(dress.town ? "FREE" : "SYNAPS", [-0.672, 0.3, 0], 0.16, [0.12, 0.072], ["#f7f6ee", "#1d1c26"]);

    // The fork in its gaiters, low bars on it, the lamp between and a clock each for the speed and the noise.
    const leg = (y: number, s: number): P3 => [0.46 - (y - 0.213) * 0.4708, y, s * 0.056];
    w.both((s) => {
      w.tube("fork", [leg(0.56, s), leg(0.43, s)], 0.0145, CHROME, { sides: 6 });
      w.tube("fork", [leg(0.455, s), leg(0.33, s)], [0.021, 0.018], INK);
      w.tube("fork", [leg(0.335, s), leg(0.2, s)], [0.018, 0.016], ALLOY, { sides: 6, shine: 1.4 });
      w.tube("fork", way("0.262,0.572,0.05 0.255,0.592,0.09 0.215,0.585,0.21", s), 0.01, CHROME, {
        sides: 6,
      });
      w.tube("fork", way("0.247,0.59,0.135 0.21,0.583,0.217", s), 0.0155, INK, { ends: true, few: 4 });
      w.tube("fork", way("0.275,0.585,0.105 0.25,0.57,0.2", s), 0.0045, STEEL, { sides: 4, near: true });
      // Mirrors no bigger than a coin.
      w.tube("fork", way("0.222,0.588,0.2 0.235,0.66,0.205", s), 0.0045, STEEL, { sides: 4, near: true });
      w.lathe("fork", [0.247, 0.69, s * 0.205], [-1, 0.1, 0], pts("0,0 0.016,0.029 0.016,0"), [INK, CHROME], {
        sides: 8,
        near: true,
      });
      if (w.lean)
        for (const way of [1, -1])
          w.face("fork", [0.24 + way * 0.002, 0.69, s * 0.205], [way, 0, 0], 0.03, way > 0 ? INK : CHROME, {
            few: 5,
          });
    });
    w.block("fork", [0.06, 0.02, 0.14], ALLOY, [0.27, 0.558, 0], { cut: 0, pitch: -0.44, shine: 1.2 });
    w.block("fork", [0.06, 0.02, 0.135], INK, [0.318, 0.452, 0], { cut: 0, pitch: -0.44 });
    w.headlamp("fork", [0.43, 0.525, 0], [1, -0.05, 0], 0.056, CHROME, { deep: 0.1 });
    w.both((s) => {
      w.lathe(
        "fork",
        [0.287, 0.578, s * 0.031],
        [-0.45, 1, 0],
        [
          [0, 0.024],
          [0.0265, 0.026],
        ],
        CHROME,
        { sides: 7, near: true },
      );
      w.dial("fork", [0.2755, 0.6035, s * 0.031], [-0.45, 1, 0], 0.0235);
    });

    w.tube(
      "stand",
      [
        [-0.02, 0.11, -0.055],
        [this.stand.foot[0], 0.026, this.stand.foot[1]],
      ],
      0.0105,
      INK,
      { sides: 5 },
    );
    w.block(
      "stand",
      [0.05, 0.01, 0.026],
      INK,
      [this.stand.foot[0] - 0.008, 0.0235, this.stand.foot[1] - 0.002],
      { cut: 0, near: true },
    );
  },
};

// MARK: Yamaha R1

const GOLD = "#d9a441";
const TITAN = "#8b929b";

export const r1: Bike = {
  polish: 1.4,
  front: { x: 0.47, r: 0.205, half: 0.036, rim: 0.152 },
  rear: { x: -0.452, r: 0.205, half: 0.056, rim: 0.146 },
  rake: 0.42,
  trail: 0.03,
  stand: { lean: 0.14, foot: [-0.08, -0.185] },
  driver: {
    at: [-0.15, 0.442, 0],
    size: SIZE,
    lean: 0.76,
    knees: 0.62,
    hands: pair([0.3, 0.505, 0.188]),
    feet: pair([-0.17, 0.247, 0.145]),
  },
  guest: {
    at: [-0.4, 0.592, 0],
    size: SIZE,
    lean: 0.5,
    knees: 0.55,
    hands: pair([-0.07, 0.6, 0.13]),
    feet: pair([-0.35, 0.335, 0.145]),
  },
  stop: { hips: [0.02, -0.005], out: 0.2, ahead: 0.02, both: false, lean: 0.1 },
  build(w, dress) {
    const { front: f, rear: r } = this;
    for (const [part, hub] of [
      ["front", f],
      ["rear", r],
    ] as const) {
      w.tyre(part, hub, w.paint, 0.012);
      // Cast, in five.
      for (let i = 0; i < 5; i++) {
        const t = ((i + 0.25) / 5) * Math.PI * 2;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const wide = part === "front" ? 0.02 : 0.034;
        w.tube(
          part,
          [
            [c * 0.02, s * 0.02, 0],
            [c * (hub.rim - 0.008), s * (hub.rim - 0.008), 0],
          ],
          [
            [wide, 0.021],
            [wide * 0.75, 0.013],
          ],
          INK,
          { sides: 4, shine: 0.6 },
        );
      }
      w.hub(part, 0.034, part === "front" ? 0.042 : 0.055, INK, { near: true });
      const disc = part === "front" ? 0.105 : 0.075;
      for (const s of part === "front" ? [1, -1] : [1])
        w.lathe(
          part,
          [0, 0, s * (part === "front" ? 0.045 : 0.06)],
          [0, 0, s],
          [
            [0, disc],
            [0, disc * 0.6],
          ],
          STEEL,
          { sides: 12, near: true },
        );
    }

    // What the plastic hides: the engine, and what it doesn't: the two bright beams it hangs in.
    w.loft(
      "frame",
      [
        { at: [0.21, 0.26], out: 0.06, up: 0.12, square: 4, near: true },
        { at: [0.16, 0.26], out: 0.1, up: 0.14, square: 4 },
        { at: [-0.06, 0.26], out: 0.1, up: 0.13, square: 4, near: true },
        { at: [-0.15, 0.28], out: 0.07, up: 0.1, square: 4 },
      ],
      TRIM,
      { sides: 8, few: 4 },
    );
    w.both((s) => {
      w.tube(
        "frame",
        way("0.3,0.462,0.06 0.14,0.42,0.108 -0.03,0.36,0.112 -0.14,0.27,0.092", s),
        pts("0.014,0.03 0.016,0.036 0.016,0.036 0.014,0.03"),
        ALLOY,
        { sides: 4, few: 4, shine: 1.2, rough: [0, 3] },
      );
      w.tube(
        "frame",
        [
          [-0.12, 0.24, s * 0.07],
          [-0.3, 0.232, s * 0.082],
          [r.x - 0.01, r.r, s * 0.08],
        ],
        pts("0.014,0.03 0.014,0.028 0.012,0.018"),
        ALLOY,
        { sides: 4, few: 4, shine: 1, rough: [0, 2] },
      );
      w.tube(
        "frame",
        [
          [r.x, r.r, s * 0.05],
          [r.x, r.r, s * 0.098],
        ],
        0.014,
        INK,
        { near: true },
      );
      w.tube("frame", way("-0.17,0.235,0.09 -0.17,0.235,0.185", s), 0.0105, STEEL, { sides: 4, ends: true });
      w.plate(
        "frame",
        pts("-0.1,0.33 -0.12,0.21 -0.18,0.205 -0.215,0.235 -0.16,0.35"),
        s * 0.094,
        s * 0.101,
        INK,
        { near: true },
      );
      w.tube("frame", way("-0.26,0.44,0.066 -0.35,0.325,0.1 -0.35,0.322,0.175", s), 0.0085, INK, {
        sides: 4,
        ends: true,
        near: true,
      });
    });

    // The nose: a beak, a pair of fox's eyes, and cheeks that run back over the hands.
    const black = (paint: string) => (_: number, k: number) => (k === 1 ? INK : paint);
    const cowl: P3[][] = [
      way("0.505,0.603,0 0.578,0.562,0 0.614,0.5,0 0.575,0.462,0"),
      way("0.47,0.6,0.062 0.533,0.553,0.064 0.557,0.494,0.057 0.532,0.452,0.042"),
      way("0.39,0.59,0.11 0.442,0.54,0.122 0.452,0.472,0.117 0.446,0.426,0.09"),
      way("0.3,0.578,0.13 0.322,0.522,0.148 0.345,0.452,0.147 0.345,0.36,0.142"),
    ];
    w.shell("frame", cowl, black(w.paint), { core: [0.36, 0.5], shine: 0.9 });
    w.shell(
      "frame",
      [cowl[3]!.slice(0, 3), way("0.212,0.538,0.112 0.218,0.507,0.136 0.235,0.47,0.153")],
      w.paint,
      { core: [0.3, 0.45] },
    );
    const on = (u: number, t: number): P3 => {
      const at = (i: number, k: number, axis: 0 | 1 | 2) => cowl[i]![k]![axis];
      const mix = (axis: 0 | 1 | 2) =>
        (at(1, 1, axis) * (1 - t) + at(1, 2, axis) * t) * (1 - u) +
        (at(2, 1, axis) * (1 - t) + at(2, 2, axis) * t) * u;
      return [mix(0) + 0.004, mix(1), mix(2) + 0.0035];
    };
    w.both((s) => {
      const eye = [on(0.05, 0.42), on(0.03, 1), on(0.74, 0.92), on(1, 0)].map(([x, y, z]): P3 => [
        x,
        y,
        s * z,
      ]);
      w.quad("frame", eye as [P3, P3, P3, P3], "#ffffff", [1, 0, s], {
        region: w.lens(),
        shine: 0.6,
        lamp: "head",
        sharp: true,
        uv: [
          [0, 1],
          [0, 0],
          [1, 0],
          [1, 1],
        ],
      });
    });

    // The sides, down to the belly: paint above, black below, and a gill where the heat gets out.
    const flank: P3[][] = [
      way("0.345,0.452,0.147 0.345,0.36,0.142 0.302,0.225,0.132 0.24,0.105,0.085"),
      way("0.235,0.47,0.153 0.222,0.36,0.16 0.2,0.22,0.146 0.165,0.093,0.092"),
      way("0.125,0.448,0.138 0.09,0.335,0.148 0.05,0.2,0.138 0.03,0.088,0.09"),
      way("0.065,0.42,0.115 -0.015,0.31,0.13 -0.075,0.185,0.122 -0.11,0.1,0.078"),
    ];
    w.shell("frame", flank, (_, k) => (k === 2 ? INK : w.paint), { core: [0.12, 0.26], shine: 0.7 });
    // Shut underneath.
    for (let i = 0; i + 1 < flank.length; i++) {
      const [a, b] = [flank[i]![3]!, flank[i + 1]![3]!];
      w.quad("frame", [a, b, left(b), left(a)], INK, [0, -1, 0], { sharp: true });
    }
    w.both((s) =>
      w.quad(
        "frame",
        [
          [0.075, 0.372, s * 0.1475],
          [0.045, 0.302, s * 0.146],
          [0.01, 0.3, s * 0.1405],
          [0.052, 0.38, s * 0.1415],
        ],
        INK,
        [0, 0, s],
        { near: true, sharp: true },
      ),
    );
    const onPaint = (g: CanvasRenderingContext2D, wide: number, high: number) => {
      g.fillStyle = w.paint;
      g.fillRect(-9, -9, wide + 18, high + 18);
      const light = Number.parseInt(w.paint.slice(1, 3), 16) + Number.parseInt(w.paint.slice(3, 5), 16) > 330;
      g.fillStyle = light ? "#23222b" : "#ffffff";
      g.textAlign = "center";
      g.textBaseline = "middle";
    };
    const name = w.sheet.swatch("r1", 0.12, 0.074, [170, 105], (g) => {
      onPaint(g, 170, 105);
      g.font = "italic 900 100px 'Arial Black', 'Helvetica Neue', Arial, sans-serif";
      g.fillText("R1", 84, 57, 158);
    });
    const make = w.sheet.swatch("make", 0.13, 0.03, [240, 55], (g) => {
      onPaint(g, 240, 55);
      g.font = "900 50px 'Helvetica Neue', Arial, sans-serif";
      g.fillText("YAMLha", 120, 30, 224);
    });
    w.both((s) => {
      w.picture(
        "frame",
        name,
        [0.165, 0.3, s * 0.1605],
        [s * 0.985, s * 0.12, s * 0.09],
        [0.05, 1, s * 0.1],
        [0.118, 0.072],
        [0, 0, s],
        { shine: 0.9 },
      );
      w.picture(
        "frame",
        make,
        [0.105, 0.5, s * 0.1085],
        [s, s * 0.14, 0],
        [-0.14, 1, 0],
        [0.12, 0.028],
        [0, 0, s],
        { near: true, shine: 0.9 },
      );
    });

    // The screen, and the clocks behind it.
    const foot: P3[] = way("0.503,0.606,0 0.468,0.603,0.062 0.389,0.593,0.109 0.3,0.581,0.129");
    const brow: P3[] = way("0.372,0.772,0 0.358,0.766,0.045 0.325,0.735,0.082 0.275,0.675,0.108");
    for (const s of [1, -1])
      for (let k = 0; k < 3; k++) {
        const at = ([x, y, z]: P3): P3 => [x, y, z * s];
        const q = [at(foot[k]!), at(foot[k + 1]!), at(brow[k + 1]!), at(brow[k]!)] as const;
        // Seen from the saddle as well.
        for (const way of [1, -1])
          w.quad("frame", q, "#ffffff", [way, way * 0.6, way * s * 0.8], { into: w.glass });
      }
    w.block("frame", [0.02, 0.075, 0.15], INK, [0.352, 0.612, 0], { cut: 0, pitch: -0.5 });
    w.dial("frame", [0.342, 0.6175, -0.034], [-1, 0.546, 0], 0.029);
    w.block("frame", [0.004, 0.036, 0.055], "#8fd3c0", [0.3432, 0.6168, 0.035], {
      cut: 0,
      pitch: -0.5,
      near: true,
      shine: 0.4,
    });

    // The tank, high in the middle for a chest to lie on.
    w.loft(
      "frame",
      [
        { at: [0.262, 0.485], out: 0.05, up: 0.03, down: 0.02, square: 2.6 },
        { at: [0.225, 0.49], out: 0.088, up: 0.062, down: 0.05, square: 2.6, near: true },
        { at: [0.14, 0.485], out: 0.105, up: 0.095, down: 0.06, square: 2.6 },
        { at: [0.05, 0.47], out: 0.1, up: 0.09, down: 0.06, square: 2.6 },
        { at: [-0.04, 0.445], out: 0.07, up: 0.058, down: 0.05, square: 2.6, near: true },
        { at: [-0.095, 0.432], out: 0.045, up: 0.02, down: 0.03, square: 2.6 },
      ],
      w.paint,
      { sides: 12, few: 6 },
    );
    w.lathe("frame", [0.165, 0.578, 0], [0.05, 1, 0], pts("0,0.024 0.01,0.024 0.013,0"), INK, {
      sides: 8,
      near: true,
      shine: 0.6,
    });

    // The seat, the tail kicked up behind it, and a perch for somebody brave.
    w.loft(
      "frame",
      [
        { at: [-0.07, 0.42], out: 0.05, up: 0.018, down: 0.03, square: 3 },
        { at: [-0.13, 0.416], out: 0.082, up: 0.026, down: 0.04, square: 3 },
        { at: [-0.23, 0.42], out: 0.088, up: 0.03, down: 0.05, square: 3, near: true },
        { at: [-0.29, 0.446], out: 0.08, up: 0.05, down: 0.06, square: 3 },
      ],
      INK,
      { sides: 8, few: 4, shine: 0.3 },
    );
    w.loft(
      "frame",
      [
        { at: [-0.2, 0.42], out: 0.074, up: 0.012, down: 0.06, square: 3 },
        { at: [-0.3, 0.468], out: 0.092, up: 0.045, down: 0.062, square: 3 },
        { at: [-0.44, 0.532], out: 0.08, up: 0.045, down: 0.05, square: 3, near: true },
        { at: [-0.58, 0.592], out: 0.056, up: 0.034, down: 0.034, square: 2.6 },
        { at: [-0.68, 0.632], out: 0.026, up: 0.016, down: 0.016, square: 2.4 },
      ],
      (round) => (round > 0.5 ? INK : w.paint),
      { sides: 8, few: 6 },
    );
    w.loft(
      "frame",
      [
        { at: [-0.31, 0.526], out: 0.045, up: 0.012, down: 0.03, square: 3 },
        { at: [-0.345, 0.545], out: 0.064, up: 0.026, down: 0.04, square: 3, near: true },
        { at: [-0.45, 0.582], out: 0.058, up: 0.024, down: 0.04, square: 3 },
        { at: [-0.5, 0.594], out: 0.04, up: 0.012, down: 0.03, square: 3 },
      ],
      INK,
      { sides: 8, few: 4, shine: 0.3 },
    );
    w.block("frame", [0.03, 0.02, 0.07], RED, [-0.677, 0.63, 0], {
      cut: 0.004,
      pitch: -0.4,
      shine: 0.6,
      lamp: "tail",
    });
    w.tube(
      "frame",
      way("-0.6,0.575,0 -0.662,0.455,0"),
      [
        [0.022, 0.008],
        [0.016, 0.006],
      ],
      INK,
      { sides: 4, few: 4 },
    );
    w.plateAt(dress.town ? "FREE" : "R: 1", [-0.679, 0.452, 0], 0.35, [0.12, 0.066], ["#f7f6ee", "#1d1c26"]);
    w.guard("frame", [r.x, r.r], r.r + 0.016, [52 * D, 128 * D], 0.058, INK, { steps: 4, shine: 0.6 });

    // One fat can on the right, and all of the noise.
    w.tube("frame", way("-0.03,0.115,0.05 -0.13,0.135,0.09 -0.2,0.19,0.118"), 0.022, TITAN, {
      sides: 6,
      few: 4,
      shine: 2.4,
      rough: [0, 2],
    });
    w.tube(
      "frame",
      way("-0.185,0.18,0.12 -0.225,0.205,0.128 -0.42,0.325,0.142"),
      [0.027, [0.04, 0.05], [0.042, 0.053]],
      TITAN,
      { sides: 8, few: 5, shine: 2.4 },
    );
    w.tube(
      "frame",
      way("-0.42,0.325,0.142 -0.455,0.3465,0.1445 -0.475,0.359,0.146"),
      pts("0.042,0.053 0.038,0.048 0.024,0.03"),
      INK,
      { sides: 8, few: 5, shine: 0.8, ends: true, rough: [0, 2] },
    );
    w.exhaust.push(new Vector3(-0.49, 0.368, 0.147));

    // Legs of gold, the bars low on them, and a mirror for each ear.
    const steer = (y: number): number => 0.47 - (y - 0.205) * 0.4466;
    w.both((s) => {
      w.tube(
        "fork",
        [
          [steer(0.5), 0.5, s * 0.066],
          [steer(0.31), 0.31, s * 0.066],
        ],
        0.0215,
        GOLD,
        { sides: 8, few: 4, shine: 1.6 },
      );
      w.tube(
        "fork",
        [
          [steer(0.32), 0.32, s * 0.066],
          [steer(0.2), 0.2, s * 0.066],
        ],
        0.0145,
        CHROME,
        { sides: 6, few: 3 },
      );
      w.block("fork", [0.05, 0.062, 0.024], INK, [0.432, 0.17, s * 0.068], { cut: 0.006, near: true });
      w.tube("fork", way("0.325,0.505,0.06 0.31,0.51,0.14", s), 0.0105, INK, { near: true });
      w.tube("fork", way("0.31,0.51,0.135 0.29,0.502,0.222", s), 0.0155, INK, { ends: true, few: 4 });
      w.tube("fork", way("0.34,0.51,0.155 0.325,0.502,0.215", s), 0.0045, STEEL, { sides: 4, near: true });
      w.tube("frame", way("0.37,0.59,0.112 0.345,0.65,0.185", s), 0.0075, INK, { sides: 4 });
      w.block("frame", [0.03, 0.04, 0.078], w.paint, [0.337, 0.666, s * 0.208], { cut: 0.01, yaw: s * 0.25 });
    });
    w.guard("fork", [f.x, f.r], f.r + 0.016, [40 * D, 142 * D], 0.044, w.paint, { steps: 6 });

    w.tube(
      "stand",
      [
        [-0.02, 0.12, -0.075],
        [this.stand.foot[0], 0.026, this.stand.foot[1]],
      ],
      0.0105,
      INK,
      { sides: 5 },
    );
    w.block(
      "stand",
      [0.05, 0.01, 0.026],
      INK,
      [this.stand.foot[0] - 0.008, 0.0235, this.stand.foot[1] - 0.002],
      { cut: 0, near: true },
    );
  },
};
