/**
 * The two-wheelers one gets about on: the town's own bycykel, for rent at nothing, and a Puch Maxi. The frames are drawn to
 * suit who rides them: a player's legs are short, so the saddles are low.
 */
import { Vector3 } from "three";
import type { P2 } from "../../art/car-lines.ts";
import { type Bike, D, type Hub, pair, SIZE, way } from "./bike3d-parts.ts";
import type { P3 } from "./car3d-mesh.ts";
import { pts, RED } from "./car3d-parts.ts";
import { CHROME, INK, STEEL, TRIM } from "./car3d-skin.ts";

/** The town's own colour, as on its cars (`car3d-everyday.ts`). */
const BYBIL = "#2f9a52";
const LEATHER = "#7a4a2b";
const RUBBER = "#2a2930";
const ALLOY = "#c3cacf";
const CREAM = "#f2ecdc";

// MARK: a bycykel

export const bycykel: Bike = {
  polish: 0.7,
  front: { x: 0.365, r: 0.225, half: 0.021, rim: 0.2 },
  rear: { x: -0.365, r: 0.225, half: 0.021, rim: 0.2 },
  rake: 0.33,
  trail: 0.035,
  pedals: { at: [-0.03, 0.2], crank: 0.075, out: 0.095, turn: 4.2 },
  stand: { lean: 0.13, foot: [-0.1, -0.13] },
  driver: { at: [-0.155, 0.442, 0], size: SIZE, lean: 0.03, knees: 0.12, hands: pair([0.12, 0.695, 0.178]) },
  guest: {
    at: [-0.468, 0.492, 0],
    size: SIZE,
    // The way one sits on a luggage rack: sideways, the legs to the kerb, an arm round whoever pedals.
    facing: Math.PI / 2,
    lean: 0.06,
    knees: 0,
    hands: [
      [-0.63, 0.5, 0.06],
      [-0.21, 0.61, 0.085],
    ],
    feet: [
      [-0.545, 0.25, 0.215],
      [-0.4, 0.235, 0.235],
    ],
  },
  stop: { hips: [0.085, -0.075], out: 0.16, ahead: 0.02, both: true, lean: 0 },
  build(w, dress) {
    const green = dress.town ? BYBIL : w.paint;
    const { front: f, rear: r } = this;
    for (const [part, hub] of [
      ["front", f],
      ["rear", r],
    ] as const) {
      w.tyre(part, hub, CHROME);
      w.spokes(part, hub, 14, 0.0085, STEEL);
      w.hub(part, 0.017, 0.026, STEEL, { near: true });
    }

    // Step-through: two tubes swung down low, for a coat or a skirt.
    const steer = (y: number): P3 => [0.328 - (y - 0.225) * 0.342, y, 0];
    w.tube("frame", [steer(0.462), steer(0.6)], 0.021, w.paint, { sides: 8 });
    w.tube("frame", [steer(0.48), [0.165, 0.36, 0], [0.08, 0.25, 0], [-0.03, 0.2, 0]], 0.0165, w.paint);
    w.tube("frame", [steer(0.565), [0.135, 0.42, 0], [0.04, 0.315, 0], [-0.075, 0.285, 0]], 0.0135, w.paint);
    w.tube("frame", way("-0.03,0.195,0 -0.132,0.385,0"), 0.0155, w.paint);
    w.tube("frame", way("-0.128,0.378,0 -0.15,0.425,0"), 0.01, CHROME);
    w.both((s) => {
      w.tube(
        "frame",
        [
          [-0.03, 0.2, s * 0.012],
          [-0.16, 0.208, s * 0.031],
          [r.x, r.r, s * 0.034],
        ],
        0.009,
        w.paint,
      );
      w.tube(
        "frame",
        [
          [-0.105, 0.342, s * 0.012],
          [-0.16, 0.318, s * 0.031],
          [r.x, r.r, s * 0.034],
        ],
        0.0085,
        w.paint,
      );
      w.tube(
        "frame",
        [
          [r.x, r.r, s * 0.026],
          [r.x, r.r, s * 0.047],
        ],
        0.013,
        STEEL,
        { near: true },
      );
    });

    // The saddle, on its springs.
    w.loft(
      "frame",
      [
        { at: [-0.03, 0.427], out: 0.014, up: 0.008, down: 0.012 },
        { at: [-0.08, 0.43], out: 0.022, up: 0.011, down: 0.014 },
        { at: [-0.15, 0.427], out: 0.045, up: 0.013, down: 0.016 },
        { at: [-0.215, 0.43], out: 0.068, up: 0.015, down: 0.02 },
        { at: [-0.25, 0.43], out: 0.054, up: 0.01, down: 0.012 },
      ],
      LEATHER,
      { sides: 8, few: 4, shine: 0.35 },
    );
    w.both((s) =>
      w.lathe(
        "frame",
        [-0.21, 0.385, s * 0.034],
        [0, 1, 0],
        [
          [0, 0.013],
          [0.032, 0.013],
        ],
        STEEL,
        { sides: 6, near: true },
      ),
    );

    w.guard("frame", [r.x, r.r], r.r + 0.02, [2 * D, 206 * D], 0.03, green, { steps: 12 });
    w.guard("fork", [f.x, f.r], f.r + 0.02, [48 * D, 205 * D], 0.03, green, { steps: 9 });
    // Stays from the axles hold them.
    w.both((s) => {
      const end = (hub: Hub, a: number): P3 => [
        hub.x + Math.cos(a) * (hub.r + 0.004),
        hub.r + Math.sin(a) * (hub.r + 0.004),
        s * 0.027,
      ];
      w.tube("fork", [[f.x, f.r, s * 0.036], end(f, 186 * D)], 0.0045, STEEL, { sides: 4, near: true });
      w.tube("frame", [[r.x, r.r, s * 0.04], end(r, 178 * D)], 0.0045, STEEL, { sides: 4, near: true });
    });

    // The rack: what a friend sits on.
    const deck = 0.486;
    w.both((s) => {
      w.tube(
        "frame",
        [
          [-0.235, deck - 0.015, s * 0.028],
          [-0.3, deck, s * 0.05],
          [-0.56, deck, s * 0.05],
          [-0.585, deck, s * 0.03],
        ],
        0.0085,
        TRIM,
        { sides: 5 },
      );
      w.tube(
        "frame",
        [
          [-0.5, deck, s * 0.046],
          [r.x - 0.005, r.r + 0.01, s * 0.04],
        ],
        0.0075,
        TRIM,
        { sides: 5 },
      );
      w.tube(
        "frame",
        [
          [-0.3, deck, s * 0.046],
          [r.x + 0.012, r.r + 0.012, s * 0.04],
        ],
        0.0065,
        TRIM,
        { sides: 5, near: true },
      );
    });
    w.block("frame", [0.014, 0.012, 0.104], TRIM, [-0.583, deck, 0], { cut: 0 });
    for (const x of [-0.33, -0.4, -0.47])
      w.block("frame", [0.03, 0.01, 0.1], TRIM, [x, deck, 0], { cut: 0, near: true });
    if (w.lean) w.block("frame", [0.2, 0.01, 0.07], TRIM, [-0.42, deck, 0], { cut: 0 });

    // Over the chain, on the right as it should be.
    w.plate(
      "frame",
      pts(
        "0.045,0.2 0.034,0.24 0,0.262 -0.05,0.268 -0.2,0.262 -0.375,0.252 -0.402,0.226 -0.378,0.2 -0.2,0.165 -0.06,0.134 -0.01,0.137 0.03,0.158",
      ),
      0.044,
      0.058,
      green,
      { shine: 0.5 },
    );
    if (dress.town) {
      // Skirt guards with whose it is on them, one to a side: what the town's own is known by.
      const steps = w.lean ? 3 : 7;
      const arc = (d: number, k: number): P2 => {
        const t = (28 + (k / steps) * 118) * D;
        return [r.x + Math.cos(t) * d, r.r + Math.sin(t) * d];
      };
      const fan = [
        ...Array.from({ length: steps + 1 }, (_, k) => arc(0.236, k)),
        ...Array.from({ length: 3 }, (_, k) => arc(0.075, ((2 - k) / 2) * steps)),
      ];
      const name = w.sheet.swatch("name", 0.2, 0.084, [240, 101], (g) => {
        g.fillStyle = "#fbf7ef";
        g.fillRect(-9, -9, 258, 119);
        g.fillStyle = "#1f7a3c";
        g.textAlign = "center";
        g.textBaseline = "middle";
        for (const [word, y, size] of [
          ["TOKEN", 36, 66],
          ["REPUBLIC", 81, 34],
        ] as const) {
          g.font = `900 ${size}px 'Helvetica Neue', Arial, sans-serif`;
          g.fillText(word, 120, y, 222);
        }
      });
      w.both((s) => {
        w.plate("frame", fan, s * 0.05, s * 0.055, BYBIL, { shine: 0.5 });
        w.picture(
          "frame",
          name,
          [-0.367, 0.366, s * 0.0585],
          [s, 0, 0],
          [0, 1, 0],
          [0.195, 0.082],
          [0, 0, s],
        );
      });
    }

    // Round with the legs.
    const { at, crank, out } = this.pedals!;
    w.lathe("cranks", [...at, 0.03], [0, 0, 1], pts("0,0.02 0.036,0.02 0.036,0"), STEEL, {
      sides: 8,
      near: true,
    });
    w.both((s) => {
      const end: P3 = [at[0] + s * crank, at[1], s * 0.068];
      w.tube("cranks", [[...at, s * 0.066], end], 0.009, STEEL, { sides: 4 });
      w.block("cranks", [0.052, 0.018, 0.062], RUBBER, [end[0], end[1], s * out], { cut: 0 });
    });

    // The fork, and bars swept back to whoever sits upright.
    w.both((s) => {
      w.tube(
        "fork",
        [
          [0.247, 0.455, s * 0.012],
          [0.262, 0.43, s * 0.033],
          [0.318, 0.285, s * 0.033],
          [f.x, f.r, s * 0.033],
        ],
        [0.012, 0.0125, 0.011, 0.008],
        w.paint,
        { sides: 6 },
      );
      w.tube(
        "fork",
        [
          [f.x, f.r, s * 0.026],
          [f.x, f.r, s * 0.044],
        ],
        0.012,
        STEEL,
        { near: true },
      );
    });
    w.tube("fork", [steer(0.595), steer(0.66)], 0.011, CHROME);
    w.tube(
      "fork",
      way(
        "0.112,0.695,-0.176 0.17,0.703,-0.15 0.198,0.69,-0.09 0.19,0.662,-0.02 0.19,0.662,0.02 0.198,0.69,0.09 0.17,0.703,0.15 0.112,0.695,0.176",
      ),
      0.0085,
      CHROME,
      { sides: 6 },
    );
    w.both((s) => {
      w.tube("fork", way("0.142,0.7,0.165 0.065,0.69,0.182", s), 0.0145, LEATHER, { ends: true, few: 4 });
      w.tube("fork", way("0.19,0.688,0.115 0.15,0.678,0.17", s), 0.0045, STEEL, { sides: 4, near: true });
    });
    w.lathe(
      "fork",
      [0.192, 0.695, 0.058],
      [-0.2, 1, 0],
      pts("0,0.018 0.009,0.018 0.019,0.009 0.021,0"),
      CHROME,
      { sides: 8, near: true },
    );
    w.headlamp("fork", [0.29, 0.56, 0], [1, -0.08, 0], 0.03, CHROME, { deep: 0.05 });
    w.tube("fork", way("0.215,0.56,0 0.245,0.558,0"), 0.008, STEEL, { sides: 4, near: true });

    w.block("frame", [0.022, 0.034, 0.046], RED, [-0.598, 0.462, 0], {
      cut: 0.004,
      shine: 0.5,
      lamp: "tail",
    });

    w.tube(
      "stand",
      [
        [-0.075, 0.185, -0.03],
        [this.stand.foot[0], 0.02, this.stand.foot[1]],
      ],
      0.0085,
      STEEL,
      { sides: 5 },
    );
    w.block(
      "stand",
      [0.045, 0.01, 0.022],
      INK,
      [this.stand.foot[0] - 0.01, 0.016, this.stand.foot[1] - 0.003],
      { cut: 0, near: true },
    );
  },
};

// MARK: Puch Maxi

export const maxxi: Bike = {
  polish: 0.85,
  front: { x: 0.412, r: 0.195, half: 0.025, rim: 0.163 },
  rear: { x: -0.405, r: 0.195, half: 0.026, rim: 0.163 },
  rake: 0.4,
  trail: 0.03,
  stand: { lean: 0.12, foot: [-0.11, -0.14] },
  driver: {
    at: [-0.13, 0.445, 0],
    size: SIZE,
    lean: 0.02,
    knees: 0.16,
    hands: pair([0.125, 0.698, 0.19]),
    feet: [
      [-0.012, 0.187, 0.115],
      [-0.128, 0.187, -0.115],
    ],
  },
  guest: {
    at: [-0.435, 0.455, 0],
    size: SIZE,
    lean: 0.02,
    knees: 0.4,
    hands: pair([-0.165, 0.6, 0.125]),
    feet: pair([-0.35, 0.165, 0.15]),
  },
  stop: { hips: [0.02, -0.02], out: 0.19, ahead: 0, both: false, lean: 0.09 },
  build(w, dress) {
    const { front: f, rear: r } = this;
    for (const [part, hub] of [
      ["front", f],
      ["rear", r],
    ] as const) {
      w.tyre(part, hub, CHROME, 0.014);
      w.spokes(part, hub, 14, 0.0085, STEEL, 0.03);
      // Its brakes are in the hubs.
      w.hub(part, 0.045, 0.03, ALLOY);
    }
    const steer = (y: number): P3 => [0.3795 - (y - 0.195) * 0.4228, y, 0];

    // The frame is one pressing, from the steering down to where one steps through and up under the saddle: the tank is in it.
    w.tube(
      "frame",
      way("0.272,0.468,0 0.2,0.392,0 0.11,0.322,0 0.01,0.287,0 -0.1,0.29,0 -0.2,0.318,0 -0.285,0.33,0"),
      pts("0.03,0.05 0.042,0.052 0.048,0.05 0.05,0.048 0.05,0.056 0.046,0.06 0.036,0.04"),
      w.paint,
      { sides: 8, few: 5, rough: [0, 2, 3, 5, 6] },
    );
    w.tube("frame", [steer(0.4), steer(0.53)], 0.026, w.paint, { sides: 8, few: 4 });
    w.both((s) => {
      // The fork's tail, and the shocks nobody notices.
      w.tube(
        "frame",
        [
          [-0.17, 0.262, s * 0.036],
          [-0.29, 0.222, s * 0.044],
          [r.x, r.r, s * 0.046],
        ],
        [0.021, 0.018, 0.014],
        w.paint,
        { sides: 6 },
      );
      w.tube(
        "frame",
        [
          [-0.272, 0.36, s * 0.05],
          [r.x + 0.015, r.r + 0.02, s * 0.055],
        ],
        0.0145,
        CHROME,
        { sides: 6, near: true },
      );
      w.tube(
        "frame",
        [
          [r.x, r.r, s * 0.04],
          [r.x, r.r, s * 0.066],
        ],
        0.014,
        STEEL,
        { near: true },
      );
      const badge = w.sheet.swatch("batch", 0.13, 0.036, [180, 50], (g) => {
        g.fillStyle = w.paint;
        g.fillRect(-9, -9, 198, 68);
        g.fillStyle = CREAM;
        g.font = "italic 900 46px 'Helvetica Neue', Arial, sans-serif";
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("Batch", 90, 27, 164);
      });
      w.picture(
        "frame",
        badge,
        [0.158, 0.362, s * 0.0485],
        [s * 0.78, s * 0.63, 0],
        [-0.63, 0.78, 0],
        [0.105, 0.03],
        [0, 0, s],
        { near: true, shine: 0.5 },
      );
    });
    // The filler cap.
    w.lathe("frame", [0.17, 0.41, 0], [-0.62, 0.78, 0], pts("0,0.019 0.02,0.019 0.024,0"), CHROME, {
      sides: 8,
      near: true,
    });

    // Fifty cubic centimetres, lying down, and the tin round them.
    w.lathe(
      "frame",
      [-0.085, 0.19, -0.079],
      [0, 0, 1],
      pts("0,0 0,0.05 0.02,0.062 0.125,0.062 0.14,0.048 0.14,0"),
      [STEEL, STEEL, ALLOY, STEEL, STEEL],
      { sides: 10, near: true },
    );
    if (w.lean) w.lathe("frame", [-0.085, 0.19, -0.07], [0, 0, 1], pts("0,0.06 0.13,0.06 0.13,0"), ALLOY);
    for (const x of w.lean ? [0.03] : [-0.008, 0.012, 0.032, 0.052, 0.072])
      w.block("frame", [w.lean ? 0.09 : 0.011, 0.08, 0.082], ALLOY, [x, 0.2, -0.008], { cut: 0, shine: 1 });
    w.block("frame", [0.09, 0.05, 0.052], TRIM, [0.03, 0.2, -0.008], { cut: 0, near: true });
    w.tube(
      "frame",
      way("0.03,0.165,0.01 0.02,0.125,0.045 -0.05,0.108,0.075 -0.17,0.118,0.085"),
      0.0125,
      CHROME,
      { sides: 6 },
    );
    w.lathe(
      "frame",
      [-0.16, 0.118, 0.086],
      [-1, 0.13, 0],
      w.lean ? pts("0,0.013 0.05,0.026 0.27,0.018") : pts("0,0.012 0.03,0.025 0.24,0.027 0.27,0.014 0.27,0"),
      CHROME,
      { sides: 8, few: 4 },
    );
    w.exhaust.push(new Vector3(-0.44, 0.155, 0.086));
    // The chain, behind a strip of tin.
    w.plate(
      "frame",
      pts("-0.06,0.225 -0.39,0.222 -0.415,0.196 -0.39,0.172 -0.06,0.16"),
      -0.075,
      -0.064,
      w.paint,
      { near: true },
    );

    // Pedals: it has to be a bycykel by law.
    w.both((s) => {
      w.tube(
        "frame",
        [
          [-0.07, 0.175, s * 0.076],
          [-0.07 + s * 0.058, 0.175, s * 0.082],
        ],
        0.009,
        STEEL,
        { sides: 4 },
      );
      w.block("frame", [0.05, 0.02, 0.06], RUBBER, [-0.07 + s * 0.058, 0.175, s * 0.115], { cut: 0 });
    });

    // A long saddle, and a rack behind it.
    w.loft(
      "frame",
      [
        { at: [-0.035, 0.418], out: 0.034, up: 0.02, down: 0.024, square: 3 },
        { at: [-0.075, 0.42], out: 0.055, up: 0.026, down: 0.03, square: 3, near: true },
        { at: [-0.22, 0.418], out: 0.066, up: 0.026, down: 0.03, square: 3 },
        { at: [-0.3, 0.424], out: 0.068, up: 0.03, down: 0.034, square: 3, near: true },
        { at: [-0.44, 0.428], out: 0.066, up: 0.03, down: 0.034, square: 3, near: true },
        { at: [-0.475, 0.426], out: 0.05, up: 0.018, down: 0.026, square: 3 },
      ],
      INK,
      { sides: 8, few: 4, shine: 0.55 },
    );
    w.tube("frame", way("-0.09,0.3,0 -0.105,0.4,0"), 0.016, CHROME, { sides: 6 });
    w.both((s) => {
      w.tube("frame", way("-0.42,0.402,0.052 -0.585,0.415,0.052 -0.6,0.415,0.03", s), 0.0085, CHROME, {
        sides: 5,
      });
      w.tube(
        "frame",
        [
          [-0.56, 0.413, s * 0.052],
          [r.x - 0.004, r.r + 0.01, s * 0.06],
        ],
        0.0075,
        CHROME,
        { sides: 5 },
      );
    });
    for (const x of [-0.515, -0.555, -0.595])
      w.block("frame", [0.012, 0.01, 0.104], CHROME, [x, 0.415, 0], { cut: 0, near: x > -0.59 });

    w.guard("frame", [r.x, r.r], r.r + 0.02, [38 * D, 200 * D], 0.036, w.paint, { steps: 9 });
    w.guard("fork", [f.x, f.r], f.r + 0.02, [28 * D, 196 * D], 0.036, w.paint, { steps: 9 });
    w.block("frame", [0.026, 0.04, 0.056], RED, [-0.612, 0.318, 0], { cut: 0.006, shine: 0.5, lamp: "tail" });
    w.plateAt(
      dress.town ? "FREE" : "30 KM/T",
      [-0.622, 0.245, 0],
      0.12,
      [0.115, 0.062],
      ["#ffd84a", "#1d1c26"],
    );

    // Thin legs, and bars as tall as a moped's should be.
    w.both((s) => {
      w.tube(
        "fork",
        [
          [0.262, 0.47, s * 0.043],
          [0.318, 0.34, s * 0.043],
          [f.x, f.r, s * 0.043],
        ],
        [0.018, 0.017, 0.012],
        w.paint,
        { sides: 6 },
      );
      w.tube(
        "fork",
        [
          [f.x, f.r, s * 0.034],
          [f.x, f.r, s * 0.058],
        ],
        0.013,
        STEEL,
        { near: true },
      );
      w.tube(
        "fork",
        [
          [f.x, f.r, s * 0.05],
          [f.x - 0.205, f.r + 0.03, s * 0.036],
        ],
        0.0045,
        STEEL,
        { sides: 4, near: true },
      );
      w.tube("fork", way("0.148,0.7,0.172 0.075,0.688,0.198", s), 0.0155, INK, { ends: true, few: 4 });
      w.tube("fork", way("0.205,0.685,0.128 0.17,0.672,0.19", s), 0.0045, STEEL, { sides: 4, near: true });
    });
    w.block("fork", [0.05, 0.028, 0.112], w.paint, [0.262, 0.478, 0], { cut: 0.008, pitch: -0.4 });
    w.block("fork", [0.05, 0.022, 0.1], w.paint, [0.232, 0.545, 0], { cut: 0.006, pitch: -0.4 });
    w.tube(
      "fork",
      way("0.118,0.698,-0.182 0.178,0.705,-0.158 0.21,0.688,-0.115 0.226,0.6,-0.045 0.232,0.558,-0.03"),
      0.0095,
      CHROME,
      { rough: [0, 2, 3, 4] },
    );
    w.tube(
      "fork",
      way("0.118,0.698,0.182 0.178,0.705,0.158 0.21,0.688,0.115 0.226,0.6,0.045 0.232,0.558,0.03"),
      0.0095,
      CHROME,
      { rough: [0, 2, 3, 4] },
    );
    w.tube("fork", way("0.22,0.642,-0.082 0.22,0.642,0.082"), 0.007, CHROME, { sides: 5, near: true });
    w.headlamp("fork", [0.345, 0.545, 0], [1, -0.06, 0], 0.046, w.paint, { deep: 0.085 });
    w.dial("fork", [0.275, 0.601, 0], [-0.5, 1, 0], 0.022);

    w.tube(
      "stand",
      [
        [-0.1, 0.14, -0.04],
        [this.stand.foot[0], 0.018, this.stand.foot[1]],
      ],
      0.01,
      STEEL,
      { sides: 5 },
    );
    w.block(
      "stand",
      [0.05, 0.01, 0.024],
      INK,
      [this.stand.foot[0] - 0.008, 0.015, this.stand.foot[1] - 0.003],
      { cut: 0, near: true },
    );
  },
};
