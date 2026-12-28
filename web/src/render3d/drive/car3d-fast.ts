/** The cars one saves up for, from the BLLMW to the Debugatti. */

import { curve, soften } from "../../art/car-lines.ts";
import {
  AMBER,
  around,
  chairs,
  DARK_GLASS,
  type Design,
  dot,
  fill,
  grounded,
  handle,
  LENS,
  lampOn,
  line,
  mark,
  mirrors,
  on,
  pipe,
  plain,
  plates,
  pts,
  RED,
  roundLamps,
  SLOT,
  tailLamps,
  WHITE,
} from "./car3d-parts.ts";
import { box, CHROME, INK, type P2, type P3, STEEL, TRIM } from "./car3d-skin.ts";

/** BMW M3 E30: arches like boxes, two kidneys between four round lamps, and a wing on the boot. */
export const bllmw: Design = {
  seats: [
    [2.15, [-0.34, 0.34]],
    [2.85, [-0.32, 0.32]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c, 0.22);
    c.draw("side", (g) => {
      for (const seam of [
        "1.36,0.28 1.34,0.62 1.4,0.89",
        "2.5,0.93 2.5,0.5 2.46,0.26",
        "1.36,0.26 2.46,0.26",
      ])
        line(g, pts(seam));
      line(g, pts("1.22,0.55 2.9,0.55"), 0.03, "rgba(20,16,30,0.5)");
    });
    c.draw("top", (g) => {
      line(g, pts("0.12,0 0.12,0.6 1.2,0.68"));
      line(g, pts("3.62,0.64 4.2,0.62 4.24,0"));
      line(g, pts("0.14,0.24 1.2,0.36"), 0.01, "rgba(20,16,30,0.3)");
    });
    c.band("front", 0.16, 0.48, 0.42, 0.055, c.paint);
    c.band("back", 0.2, 0.5, 0.42, 0.055, c.paint);
    c.flare(0, 0.1, 0.06, c.paint, { square: 3.6 });
    c.flare(1, 0.1, 0.06, c.paint, { square: 3.6 });
    c.lay("side", box(2.1, 0.24, 1.66, 0.1), c.paint, { thick: 0.035 });
    c.lay("front", box(0, 0.29, 0.94, 0.1), INK, { on: "bumper" });
    c.lay("front", box(0, 0.665, 1.44, 0.2), INK, { thick: 0.008 });
    for (const y of [0.62, 0.665, 0.71])
      c.lay("front", box(0.32, y, 0.26, 0.01), "#4a4a54", { lift: 0.02, sides: "both" });
    for (const z of [0.6, 0.41])
      roundLamps(c, on(c, "front", z, 0.665, 0.035), 0.048, { ring: TRIM, by: 0.006 });
    const kidney = (w: number, h: number, r: number) => soften(box(0.07, 0.67, w, h), r, 1);
    c.lay("front", kidney(0.112, 0.21, 0.03), CHROME, { thick: 0.04, sides: "both" });
    c.lay("front", kidney(0.08, 0.175, 0.02), INK, { lift: 0.052, sides: "both" });
    mark(c, "top", "padlock", 0.16, 0.062, ["#f2f0e8", "#23304a"], { tilt: 0.05 });
    c.lay("front", box(0.56, 0.42, 0.24, 0.055), AMBER, { on: "bumper", sides: "both" });
    tailLamps(c, 0.72, 0.7, 0.17, [0.13, 0.2, 0.08]);
    c.lay("back", box(0, 0.7, 0.62, 0.17), TRIM);
    // Three little stripes, in the town's own colours.
    for (const [z, color] of [
      [0.24, "#4db3d6"],
      [0.27, "#2b3f8f"],
      [0.3, "#d8392f"],
    ] as const)
      c.lay("front", box(z, 0.71, 0.022, 0.05), color, { lift: 0.028 });
    c.block([0.24, 0.04, 1.36], c.paint, [4.14, 1.115, 0], { turn: [0, 0, -0.06], far: "stay" });
    c.fin(pts("4,0.93 4.05,1.12 4.26,1.13 4.3,0.92"), 0.66, 0.05, c.paint, { far: "stay" });
    handle(c, 2.36, 0.83, INK);
    mirrors(c, [1.52, 0.98, 0.72], c.paint);
    plates(c, "NO BLINK", [-0.075, 0.42], [4.38, 0.7]);
    pipe(c, 4.34, 0.2, 0.44, 0.02);
    pipe(c, 4.34, 0.2, 0.55, 0.02);
  },
  rims: [
    {
      size: 0.74,
      dish: 0.02,
      lip: "#c6cdd1",
      draw(g) {
        plain(g, "#33323c");
        around(g, 10, () => {
          for (const x of [0.3, -0.3])
            line(
              g,
              [
                [0, 0.18],
                [x, 0.98],
              ],
              0.075,
              "#d2d8db",
            );
        });
        dot(g, 0, 0, 0.24, "#d2d8db");
        dot(g, 0, 0, 0.13, "#23304a");
      },
    },
  ],
};

const STRIPE = "#f4f0e2";
/** Ford Mustang, 1967: a long bonnet, a back that is all window, two stripes and three bars a side at the back. */
export const mustang: Design = {
  seats: [
    [2.42, [-0.35, 0.35]],
    [2.98, [-0.3, 0.3]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#7a4a35");
    grounded(c, 0.25);
    c.draw("side", (g) => {
      for (const seam of ["1.72,0.3 1.7,0.6 1.76,0.92", "2.82,0.95 2.84,0.6 2.8,0.28", "1.72,0.28 2.8,0.28"])
        line(g, pts(seam));
      // The gills in the rear pillar.
      for (let i = 0; i < 4; i++)
        line(
          g,
          [
            [2.98 + i * 0.075, 0.98],
            [2.92 + i * 0.07, 1.13 - i * 0.01],
          ],
          0.028,
          SLOT,
        );
    });
    c.draw("top", (g) => {
      line(g, pts("0.1,0 0.1,0.62 1.64,0.7"));
      line(g, pts("4.4,0.64 4.58,0.62 4.6,0"));
    });
    for (const [from, to] of [
      [0.04, 1.7],
      [2.13, 3.1],
      [4, 4.64],
    ] as const)
      c.lay("top", box((from + to) / 2, 0.2, to - from, 0.2), STRIPE, {
        sides: "both",
        shine: 1,
        lift: 0.004,
      });
    c.lay("back", box(0.2, 0.895, 0.2, 0.05), STRIPE, { sides: "both", shine: 1 });
    c.lay("side", box(2.28, 0.33, 1.9, 0.075), STRIPE, { lift: 0.005, shine: 0.6 });
    // The mouth: wide and dark, a fork in a frame where another make has a horse, and the lamps out in the wings.
    c.lay("front", pts("-0.52,0.52 0.52,0.52 0.6,0.78 -0.6,0.78"), CHROME, { thick: 0.01 });
    c.lay("front", pts("-0.5,0.54 0.5,0.54 0.57,0.76 -0.57,0.76"), INK, { lift: 0.022 });
    c.lay("front", box(0, 0.65, 0.9, 0.012), STEEL, { lift: 0.028 });
    c.lay("front", box(0, 0.65, 0.2, 0.14), CHROME, { thick: 0.032 });
    mark(c, "front", "fork", [0, 0.65], 0.068, [INK, "#eef2f3"], { out: 0.05, square: true });
    roundLamps(c, on(c, "front", 0.7, 0.66, 0.02), 0.062, { by: 0.01, deep: 0.05 });
    c.band("front", 0.4, 0.49, 0.32, 0.075, CHROME);
    c.band("back", 0.42, 0.51, 0.34, 0.075, CHROME);
    c.lay("front", box(0.5, 0.31, 0.16, 0.05), AMBER, { sides: "both" });
    c.lay("back", box(0, 0.695, 1.5, 0.26), INK, { shine: 0.3 });
    for (const z of [0.38, 0.52, 0.66]) {
      c.lay("back", box(z, 0.695, 0.112, 0.22), CHROME, { thick: 0.012, sides: "both" });
      c.lay("back", box(z, 0.695, 0.078, 0.185), RED, {
        lift: 0.028,
        sides: "both",
        shine: 0.5,
        lamp: "tail",
      });
    }
    c.lay("back", box(0.36, 0.36, 0.14, 0.05), WHITE, { sides: "both", lamp: "reverse", shine: 0.5 });
    c.disc(0.062, 0.03, CHROME, on(c, "back", 0, 0.7, 0.03), { to: "tail" });
    mark(c, "back", "fork", [0, 0.7], 0.09, ["#8c1d24", "#eef2f3"], { out: 0.075 });
    // The scoop behind the door, and the one on the bonnet.
    c.lay("side", pts("2.92,0.5 3,0.5 2.97,0.77 2.89,0.77"), INK, { lift: 0.008 });
    c.lay("side", pts("2.99,0.49 3.3,0.6 3.28,0.72 2.96,0.78"), c.paint, { thick: 0.045 });
    c.block([0.5, 0.06, 0.34], c.paint, [1.15, 0.945, 0], { r: 0.015, turn: [0, 0, 0.05], far: "stay" });
    c.block([0.02, 0.045, 0.28], INK, [0.895, 0.945, 0], { r: 0 });
    handle(c, 2.66, 0.82, CHROME);
    mirrors(c, [1.92, 0.99, 0.76], CHROME, [0.06, 0.1, 0.12]);
    plates(c, "GIT PUSH", [0.01, 0.35], [4.6, 0.34]);
    pipe(c, 4.56, 0.24, 0.5);
    pipe(c, 4.56, 0.24, 0.62);
  },
  rims: [
    {
      size: 0.7,
      dish: 0.028,
      lip: "#d6dcdf",
      draw(g) {
        plain(g, "#4a4a54");
        around(g, 5, () =>
          fill(g, pts("-0.12,0 0.12,0 0.17,0.55 0.13,0.98 -0.13,0.98 -0.17,0.55"), "#d9dfe2"),
        );
        around(g, 5, () => fill(g, pts("-0.03,0.25 0.03,0.25 0.05,0.9 -0.05,0.9"), "#b4bcc2"));
        dot(g, 0, 0, 0.23, "#e8edef");
        dot(g, 0, 0, 0.12, "#8c1d24");
      },
    },
  ],
};

/** Porsche 911: its eyes up on the wings, hips, a red band across the tail, and the whale tail over it. */
export const prompsche: Design = {
  seats: [[2.05, [-0.33, 0.33]]],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c, 0.25);
    c.draw("side", (g) => {
      for (const seam of ["1.42,0.3 1.4,0.6 1.46,0.9", "2.4,0.92 2.44,0.6 2.4,0.28", "1.42,0.28 2.4,0.28"])
        line(g, pts(seam));
    });
    c.draw("top", (g) => {
      line(g, pts("0.16,0 0.18,0.32 0.5,0.46 1.14,0.54"));
      line(g, pts("3.45,0.5 4.08,0.42 4.11,0"));
    });
    // Bumpers on black bellows.
    c.band("front", 0.28, 0.48, 0.42, 0.045, c.paint);
    c.band("front", 0.48, 0.51, 0.42, 0.02, INK);
    c.band("back", 0.3, 0.5, 0.48, 0.045, c.paint);
    c.band("back", 0.5, 0.53, 0.48, 0.02, INK);
    c.lay("front", box(0.5, 0.39, 0.22, 0.065), AMBER, { on: "bumper", sides: "both" });
    c.lay("front", box(0, 0.33, 0.62, 0.05), INK, { on: "bumper" });
    roundLamps(c, [0.2, 0.672, 0.58], 0.072, { ring: c.paint, tilt: 0.36, tail: 0.16 });
    c.lay("back", box(0, 0.615, 1.14, 0.11), RED, { thick: 0.012, shine: 0.5, lamp: "tail" });
    lampOn(c, "back", box(0.625, 0.615, 0.11, 0.11), AMBER);
    c.lay("back", box(0.42, 0.4, 0.14, 0.05), WHITE, { on: "bumper", sides: "both", lamp: "reverse" });
    // A tray on the engine lid with a rubber lip turned up round it.
    c.fin(pts("3.4,0.9 3.5,0.955 4.12,0.985 4.05,0.72 3.6,0.78"), 0.3, 0.6, c.paint);
    c.block([0.62, 0.035, 1.24], c.paint, [3.84, 0.972, 0], { turn: [0, 0, -0.05], far: "stay" });
    c.block([0.075, 0.075, 1.32], INK, [4.17, 1.005, 0], { r: 0.02, far: "stay" });
    for (const z of [0.63, -0.63])
      c.block([0.58, 0.06, 0.07], INK, [3.86, 0.99, z], { r: 0.015, turn: [0, 0, -0.05] });
    c.block([0.4, 0.012, 0.72], TRIM, [3.8, 0.992, 0], { r: 0, turn: [0, 0, -0.05], far: "stay" });
    for (const x of [3.68, 3.76, 3.84, 3.92])
      c.block([0.022, 0.014, 0.66], INK, [x, 0.99 + (x - 3.68) * 0.07, 0], { r: 0 });
    mark(c, "top", "prompt", 0.3, 0.066, ["#e8b53a", "#23222b"], { tilt: 0.33 });
    handle(c, 2.24, 0.76, INK, 0.15);
    mirrors(c, [1.5, 0.97, 0.7], c.paint, [0.12, 0.12, 0.15]);
    plates(c, "SYS PRMT", [-0.05, 0.4], [4.35, 0.4]);
    pipe(c, 4.28, 0.23, 0.46, 0.026);
  },
  rims: [
    {
      size: 0.7,
      dish: 0.024,
      lip: "#d6dcdf",
      draw(g) {
        plain(g, INK);
        around(g, 5, () => {
          fill(g, pts("-0.1,0.1 0.1,0.1 0.27,0.62 0.2,0.96 -0.2,0.96 -0.27,0.62"), "#dde3e6");
          fill(g, pts("-0.045,0.32 0.045,0.32 0.13,0.64 0.1,0.82 -0.1,0.82 -0.13,0.64"), "#b4bcc2");
        });
        dot(g, 0, 0, 0.21, INK);
        dot(g, 0, 0, 0.13, "#e8b53a");
      },
    },
  ],
};

/** Lamborghini Countach: a wedge, doors that go up, scoops behind them and a wing like a V. */
export const contextach: Design = {
  seats: [[2.12, [-0.34, 0.34]]],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#a8765a");
    grounded(c, 0.22);
    c.draw("side", (g) => {
      // The scissor door: up from behind the arch, and back down on a slant.
      line(g, pts("1.42,0.24 1.36,0.5 1.18,0.66"), 0.02);
      line(g, pts("1.42,0.24 2.36,0.24 2.52,0.55 2.38,0.74"), 0.02);
      line(g, pts("0.2,0.33 0.62,0.36"), 0.012);
    });
    c.draw("top", (g) => {
      line(g, pts("0.18,0 0.18,0.5 0.95,0.6 1,0"));
      line(g, pts("0.32,0.46 0.32,0.72 0.62,0.74 0.62,0.46 0.32,0.46"), 0.018);
      for (let i = 0; i < 7; i++)
        line(
          g,
          [
            [2.86 + i * 0.13, 0.08],
            [2.86 + i * 0.13, 0.42],
          ],
          0.055,
          SLOT,
        );
    });
    c.draw("back", (g) => fill(g, pts("0,0.42 0.74,0.42 0.78,0.7 0,0.7"), SLOT));
    c.flare(0, 0.055, 0.05, c.paint);
    c.flare(1, 0.075, 0.05, c.paint);
    c.lay("side", pts("1.95,0.5 2.72,0.66 2.78,0.6 2.78,0.4 2.72,0.36"), INK);
    c.fin(pts("2.56,0.78 2.62,0.95 2.95,0.97 3.25,0.82"), 0.68, 0.24, c.paint, { far: "stay" });
    c.fin(pts("2.54,0.8 2.6,0.93 2.62,0.93 2.6,0.8"), 0.68, 0.19, INK);
    // Everything on the nose is folded away but two slits of lamp.
    c.band("front", 0.13, 0.19, 0.55, 0.06, INK);
    lampOn(c, "front", box(0.52, 0.31, 0.24, 0.05), "#f6f1e2", { frame: INK, lamp: "head" });
    lampOn(c, "front", box(0.7, 0.31, 0.12, 0.05), AMBER, { frame: INK });
    mark(c, "top", "lambda", 0.13, 0.066, [INK, "#e8b53a"], { tilt: 0.33 });
    // The tail is a slab cut under, with a trapeze of lamps and four pipes.
    for (const [z, w, color, lamp] of [
      [0.7, 0.1, AMBER, undefined],
      [0.56, 0.16, RED, "tail"],
      [0.44, 0.07, WHITE, "reverse"],
    ] as const) {
      const shape: P2[] = [
        [z - w / 2, 0.5],
        [z + w / 2 - 0.01, 0.5],
        [z + w / 2 + 0.005, 0.64],
        [z - w / 2 + 0.015, 0.64],
      ];
      c.lay("back", shape, color, { thick: 0.02, sides: "both", shine: 0.5, lamp });
    }
    for (const z of [-0.17, -0.07, 0.07, 0.17]) pipe(c, 4.02, 0.3, z, 0.026);
    // The wing: two blades from a point in the middle, swept back and up a little.
    for (const s of [1, -1]) {
      c.piece();
      const at = (x: number, y: number, z: number): P3 => [x, y, z * s];
      const [a, b, e, f] = [at(3.72, 1, 0), at(4.06, 1.01, 0), at(4.28, 1.07, 0.84), at(4, 1.06, 0.84)];
      const over = ([x, y, z]: P3): P3 => [x, y + 0.04, z];
      c.quad(over(a), over(b), over(e), over(f), c.paint, [0, 1, 0]);
      c.quad(a, b, e, f, c.paint, [0, -1, 0]);
      c.quad(a, over(a), over(f), f, c.paint, [-1, 0, 0]);
      c.quad(b, over(b), over(e), e, INK, [1, 0, 0]);
    }
    c.fin(pts("3.97,1 3.98,1.15 4.3,1.17 4.3,1.01"), 0.85, 0.03, c.paint, { far: "stay" });
    c.fin(pts("3.66,0.8 3.86,1.02 4.02,1.03 3.92,0.79"), 0.34, 0.05, INK, { far: "stay" });
    mirrors(c, [1.5, 0.79, 0.74], c.paint, [0.13, 0.09, 0.14]);
    plates(c, "NO LOOK", null, [4.1, 0.58]);
  },
  rims: [
    {
      size: 0.74,
      dish: 0.01,
      lip: "#c6cdd1",
      // The dial of an old telephone.
      draw(g) {
        plain(g, "#d3d9dc");
        around(g, 5, () => {
          dot(g, 0, 0.6, 0.25, "#8b949b");
          dot(g, 0, 0.6, 0.215, "#22212a");
        });
        dot(g, 0, 0, 0.2, "#8b949b");
        dot(g, 0, 0, 0.13, "#e8b53a");
      },
    },
  ],
};

/** Ferrari F40: a low nose, ducts wherever there was room, slats over the engine, and flanks that grow into the wing. */
export const f40: Design = {
  seats: [[2.2, [-0.34, 0.34]]],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#a8322b");
    grounded(c, 0.22);
    c.draw("side", (g) => {
      for (const seam of [
        "1.44,0.24 1.38,0.5 1.46,0.72",
        "2.34,0.8 2.46,0.55 2.34,0.22",
        "1.44,0.22 2.34,0.22",
      ])
        line(g, pts(seam));
      line(g, pts("0.05,0.42 4.3,0.46"), 0.022, "rgba(12,10,20,0.75)");
      for (let i = 0; i < 4; i++)
        line(
          g,
          [
            [3.86 + i * 0.07, 0.6],
            [3.86 + i * 0.07, 0.74],
          ],
          0.03,
          SLOT,
        );
    });
    c.draw("top", (g) => {
      line(g, pts("0.2,0 0.2,0.6 1.1,0.7"));
      line(g, pts("0.42,0.5 0.42,0.78 0.72,0.8 0.72,0.52 0.42,0.5"));
      fill(g, pts("0.55,0.2 0.92,0.12 0.96,0.3 0.92,0.36"), SLOT);
      line(g, pts("2.8,0.7 4.2,0.7"), 0.012);
    });
    for (let i = 0; i < 7; i++) {
      const x = 2.76 + i * 0.13;
      const y = 1.1 - (x - 2.62) * 0.213;
      c.block([0.075, 0.02, 1.02 - i * 0.03], c.paint, [x, y, 0], {
        r: 0,
        turn: [0, 0, 0.18],
        far: i % 2 ? undefined : "stay",
      });
    }
    for (const duct of [
      "1.62,0.34 2.1,0.46 2.14,0.42 2.14,0.32 2.1,0.28",
      "2.48,0.6 2.88,0.73 2.94,0.68 2.94,0.52 2.88,0.48",
      "2.44,0.26 2.88,0.38 2.94,0.34 2.94,0.24 2.88,0.2",
    ])
      c.lay("side", pts(duct), INK);
    // A wide low mouth, and the lamps lying flat under glass.
    c.band("front", 0.13, 0.18, 0.5, 0.05, INK);
    c.lay("front", box(0, 0.27, 0.9, 0.12), INK);
    lampOn(c, "front", box(0.63, 0.29, 0.2, 0.09), "#f6f1e2", { frame: INK });
    c.lay("top", pts("0.2,0.5 0.44,0.52 0.46,0.76 0.26,0.72"), DARK_GLASS, {
      sides: "both",
      shine: 1,
      lift: 0.004,
    });
    c.lay("top", pts("0.25,0.54 0.4,0.55 0.41,0.72 0.29,0.69"), "#f6f1e2", {
      sides: "both",
      shine: 1,
      lift: 0.01,
      lamp: "head",
    });
    mark(c, "top", "duck", 0.14, 0.064, ["#f2c531", "#23222b"], { tilt: 0.3 });
    c.fin(pts("3.34,0.84 3.86,1.13 4.42,1.15 4.42,1.02 4.34,0.82"), 0.895, 0.055, c.paint, {
      lean: 0.08,
      far: "stay",
    });
    c.block([0.42, 0.05, 1.76], c.paint, [4.19, 1.125, 0], { turn: [0, 0, -0.03], far: "stay" });
    c.block([0.03, 0.055, 1.7], INK, [4.41, 1.13, 0], { r: 0 });
    // Mesh from side to side, four round lamps in it and three pipes in the middle.
    c.lay("back", box(0, 0.63, 1.66, 0.3), INK);
    for (const [z, lamp, inner] of [
      [0.7, "tail", AMBER],
      [0.52, "brake", WHITE],
    ] as const)
      for (const s of [1, -1]) {
        const [x, y, out] = on(c, "back", z * s, 0.65, 0.03);
        c.disc(0.066, 0.03, TRIM, [x, y, out], { to: "tail" });
        c.disc(0.054, 0.012, RED, [x + 0.035, y, out], { to: "tail", lamp, shine: 0.6 });
        c.disc(0.022, 0.012, inner, [x + 0.045, y, out], {
          to: "tail",
          lamp: inner === WHITE ? "reverse" : undefined,
          sides: 8,
          shine: 0.6,
        });
      }
    c.band("back", 0.16, 0.4, 0.5, 0.03, INK);
    for (const [z, r] of [
      [-0.1, 0.03],
      [0, 0.036],
      [0.1, 0.03],
    ] as const)
      pipe(c, 4.38, 0.33, z, r);
    handle(c, 2.26, 0.62, INK, 0.12);
    mirrors(c, [1.55, 0.86, 0.76], c.paint, [0.13, 0.09, 0.15]);
    plates(c, "P99 4MS", null, [4.39, 0.66]);
  },
  rims: [
    {
      size: 0.76,
      dish: 0.024,
      lip: "#c6cdd1",
      draw(g) {
        plain(g, INK);
        around(g, 5, () => {
          fill(g, pts("-0.16,0 0.16,0 0.12,0.6 0.26,0.98 -0.26,0.98 -0.12,0.6"), "#c9d0d4");
          fill(g, pts("-0.04,0.2 0.04,0.2 0.05,0.9 -0.05,0.9"), "#a4adb3");
        });
        dot(g, 0, 0, 0.2, "#8b949b");
        dot(g, 0, 0, 0.12, "#f2c531");
      },
    },
  ],
};

/** Bugatti Veyron: a horseshoe, and two tones that meet in a sweep behind the door. */
export const veyrun: Design = {
  seats: [[2.2, [-0.36, 0.36]]],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#c98b5a");
    // Over the middle and the tail the same paint, nearly black. It is ink on the drawing, so it goes with any paint and
    // lies on the curves as that does.
    const night = (g: CanvasRenderingContext2D, shape: readonly P2[]) => {
      g.globalCompositeOperation = "multiply";
      fill(g, shape, "#4c4e5a");
      g.globalCompositeOperation = "source-over";
    };
    const curl = curve(pts("2.62,0.95 2.44,0.7 2.56,0.42 3,0.22 3.05,0.05"), 6);
    c.draw("side", (g) => {
      night(g, [...pts("0.9,0.9 1.6,0.855 2.3,0.845"), ...curl, ...pts("5,0.05 5,2 0.9,2")]);
      for (const seam of [
        "1.5,0.26 1.46,0.55 1.54,0.85",
        "2.5,0.88 2.6,0.55 2.46,0.24",
        "1.5,0.24 2.46,0.24",
      ])
        line(g, pts(seam));
    });
    c.draw("top", (g) =>
      night(g, pts("0,0 0,0.17 0.3,0.26 0.9,0.52 1.2,0.66 1.2,0.8 2.3,0.85 2.66,2 5,2 5,0")),
    );
    c.draw("back", (g) => night(g, pts("0,0 2,0 2,2 0,2")));
    c.draw("front", (g) => night(g, pts("0,0.6 0.17,0.62 0.2,2 0,2")));
    grounded(c, 0.22);
    const shoe = (k: number) =>
      Array.from({ length: 9 }, (_, i): P2 => {
        const a = -0.45 + (i / 8) * (Math.PI + 0.9);
        return [Math.cos(a) * 0.185 * k, 0.53 + Math.sin(a) * 0.21 * k];
      });
    c.lay("front", shoe(1), CHROME, { thick: 0.05 });
    c.lay("front", shoe(0.8), INK, { lift: 0.063 });
    for (const y of [0.44, 0.5, 0.56, 0.62]) c.lay("front", box(0, y, 0.24, 0.01), STEEL, { lift: 0.068 });
    c.lay("front", pts("0.27,0.25 0.66,0.27 0.66,0.42 0.27,0.45"), INK, { sides: "both" });
    for (const y of [0.31, 0.37])
      c.lay("front", box(0.465, y, 0.36, 0.013), STEEL, { sides: "both", lift: 0.012 });
    c.band("front", 0.16, 0.2, 0.4, 0.03, INK);
    lampOn(c, "front", pts("0.42,0.63 0.7,0.6 0.8,0.7 0.76,0.76 0.5,0.71"), LENS, {
      frame: INK,
      lamp: "head",
    });
    mark(c, "front", "bug", [0, 0.685], 0.058, ["#a3272a", "#f7f3e2"], { out: 0.09 });
    c.lay("side", box(2.2, 0.25, 1.36, 0.045), CHROME, { thick: 0.012 });
    c.lay("side", pts("2.62,0.4 2.8,0.42 2.84,0.66 2.72,0.66"), INK, { lift: 0.01 });
    // Two trumpets behind the roof, for the sixteen cylinders to breathe through.
    for (const z of [0.33, -0.33]) {
      c.block([0.42, 0.13, 0.2], CHROME, [2.86, 1.16, z], { r: 0.03, turn: [0, 0, 0.12], far: "stay" });
      c.block([0.02, 0.09, 0.15], INK, [2.648, 1.175, z], { r: 0 });
    }
    for (const [z, y, lamp] of [
      [0.62, 0.64, "tail"],
      [0.42, 0.66, "brake"],
    ] as const)
      for (const s of [1, -1]) {
        const [x, up, out] = on(c, "back", z * s, y, 0.02);
        c.disc(0.052, 0.03, CHROME, [x, up, out], { to: "tail" });
        c.disc(0.042, 0.012, RED, [x + 0.035, up, out], { to: "tail", lamp, shine: 0.6 });
      }
    c.lay("back", box(0, 0.38, 1.1, 0.12), INK, { lift: 0.012 });
    c.lay("back", box(0.4, 0.38, 0.12, 0.04), WHITE, { lift: 0.018, sides: "both", lamp: "reverse" });
    c.block([0.1, 0.11, 0.34], CHROME, [4.44, 0.37, 0], { r: 0.015, far: "draw" });
    c.block([0.02, 0.075, 0.28], INK, [4.495, 0.37, 0], { r: 0, far: "draw" });
    c.exhaust.push(c.point(4.5, 0.37, 0));
    c.block([0.22, 0.03, 1.3], TRIM, [4.16, 0.96, 0], {
      r: 0.01,
      shine: 1.4,
      turn: [0, 0, -0.05],
      far: "stay",
    });
    for (const z of [0.4, -0.4]) c.block([0.06, 0.08, 0.05], CHROME, [4.14, 0.92, z], { r: 0 });
    mark(c, "back", "bug", [0, 0.76], 0.07, ["#a3272a", "#f7f3e2"]);
    handle(c, 2.36, 0.75, CHROME, 0.13, 0.024);
    mirrors(c, [1.56, 0.98, 0.78], CHROME, [0.12, 0.1, 0.16]);
    plates(c, "F9 F9 F9", null, [4.485, 0.56]);
  },
  rims: [
    {
      size: 0.8,
      dish: 0.016,
      lip: "#dfe5e8",
      draw(g) {
        plain(g, INK);
        const fork = pts(
          "-0.06,0.1 0.06,0.1 0.05,0.6 0.2,0.98 0.1,0.98 0,0.72 -0.1,0.98 -0.2,0.98 -0.05,0.6",
        );
        around(g, 9, () => fill(g, fork, "#e8edef"));
        dot(g, 0, 0, 0.2, "#e8edef");
        dot(g, 0, 0, 0.12, "#a3272a");
      },
    },
  ],
};
