/** The cars a company buys for its people, with its name and colour on them. */
import * as THREE from "three";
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
  livery,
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
import { box, CHROME, INK, type P3, STEEL, TRIM } from "./car3d-skin.ts";

const CREAM = "#f4efe2";

/** Toyota Prius: one line from the nose over the roof, and a bar across the back window. */
export const priors: Design = {
  seats: [
    [2.15, [-0.36, 0.36]],
    [3, [-0.37, 0, 0.37]],
  ],
  build(c, dress) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c, 0.24);
    c.draw("side", (g) => {
      for (const seam of [
        "1.5,0.3 1.47,0.62 1.54,0.96",
        "2.55,1 2.56,0.6 2.54,0.28",
        "1.5,0.28 2.96,0.28",
        "3.5,1 3.46,0.78 3,0.45 2.96,0.28",
      ])
        line(g, pts(seam));
    });
    c.draw("top", (g) => {
      line(g, pts("0.18,0 0.2,0.34 0.36,0.5 0.8,0.66"));
      // Two folds that run up the bonnet from the badge.
      line(g, pts("0.16,0.1 0.8,0.34"), 0.012, "rgba(20,16,30,0.3)");
    });
    c.draw("front", (g) => {
      fill(g, pts("0,0.25 0.5,0.25 0.56,0.31 0.42,0.4 0,0.4"), SLOT);
      line(g, pts("0,0.325 0.5,0.325"), 0.014, "rgba(150,150,165,0.7)");
      fill(g, pts("0,0.575 0.3,0.575 0.35,0.6 0.33,0.625 0,0.615"), SLOT);
    });
    // Tall three-cornered lamps: low by the grille, and up the wing to the foot of the windscreen.
    const lamp = pts("0.4,0.6 0.6,0.565 0.75,0.63 0.825,0.76 0.83,0.87 0.72,0.83 0.56,0.72");
    c.lay(
      "front",
      lamp.map(([z, y]) => [0.62 + (z - 0.62) * 1.09, 0.7 + (y - 0.7) * 1.09]),
      INK,
      { sides: "both", shine: 0.8 },
    );
    lampOn(c, "front", lamp, "#dfe6ea", { lamp: "head", thick: 0, lift: 0.012 });
    lampOn(c, "front", pts("0.47,0.615 0.6,0.59 0.7,0.635 0.7,0.71 0.6,0.7"), LENS, {
      lamp: "head",
      thick: 0,
      lift: 0.018,
    });
    lampOn(c, "front", pts("0.73,0.71 0.79,0.755 0.8,0.83 0.74,0.8"), AMBER, { thick: 0, lift: 0.018 });
    mark(c, "top", "llama", 0.12, 0.07, ["#2f63c4", "#ffffff"], { tilt: 0.55 });
    lampOn(c, "back", pts("0.52,0.66 0.7,0.66 0.7,0.92 0.6,0.92"), RED, { frame: TRIM, lamp: "tail" });
    lampOn(c, "back", box(0.62, 0.6, 0.16, 0.07), WHITE, { frame: TRIM, lamp: "reverse" });
    c.band("back", 0.24, 0.46, 0.4, 0.03, c.paint);
    c.lay("back", box(0, 0.3, 0.9, 0.08), INK, { on: "bumper" });
    handle(c, 2.38, 0.84, c.paint);
    handle(c, 3.28, 0.86, c.paint);
    mirrors(c, [1.42, 1.04, 0.8], c.paint);
    plates(c, "P(A|B)", [-0.02, 0.48], [4.47, 0.74]);
    c.exhaust.push(c.point(4.3, 0.24, 0.5));
    livery(c, dress, 2.24, 0.62, 1.74, 0.24);
  },
  rims: [
    {
      size: 0.72,
      dish: 0.006,
      lip: "#b4bcc2",
      draw(g) {
        plain(g, "#5b5d66");
        around(g, 5, () => fill(g, pts("-0.2,0 0.2,0 0.42,0.9 0,0.99 -0.42,0.9"), "#c6cdd1"));
        around(g, 5, () => fill(g, pts("-0.05,0.3 0.05,0.3 0.1,0.82 -0.1,0.82"), "#8b949b"));
        dot(g, 0, 0, 0.22, "#dfe5e8");
        dot(g, 0, 0, 0.12, "#2f63c4");
      },
    },
  ],
};

/** Ford Transit: tall, white by nature, a ladder on the roof and a flank to write on. */
export const transit: Design = {
  seats: [[1.95, [-0.55, 0.06, 0.55]]],
  build(c, dress) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c, 0.2);
    c.draw("side", (g) => {
      for (const seam of [
        "1.46,0.36 1.42,0.8 1.3,1.24",
        "2.18,0.34 2.18,2.1",
        "1.46,0.34 3.5,0.34",
        "3.52,0.34 3.52,2.14",
        "2.2,2.14 3.52,2.14",
      ])
        line(g, pts(seam), 0.02);
      // The sliding door's rail, and the pressing where another one would have a window.
      line(g, pts("3.5,1.22 5,1.22"), 0.03, "rgba(20,16,30,0.4)");
      line(g, pts("3.72,1.45 4.98,1.45 4.98,2.14 3.72,2.14 3.72,1.45"), 0.012, "rgba(20,16,30,0.28)");
    });
    c.draw("top", (g) => line(g, pts("0.14,0 0.16,0.6 0.4,0.8 0.84,0.86"), 0.02));
    c.draw("back", (g) => {
      line(g, pts("0.01,0.5 0.01,2.3"), 0.026);
      line(g, pts("0.8,0.5 0.8,2.2"), 0.012);
    });
    c.band("front", 0.28, 0.62, 0.5, 0.05, TRIM);
    c.band("back", 0.3, 0.5, 0.36, 0.06, TRIM);
    c.lay("side", box(2.56, 0.58, 2.1, 0.09), TRIM, { thick: 0.014 });
    lampOn(c, "front", pts("0.42,0.74 0.8,0.74 0.88,1.04 0.8,1.08 0.5,0.92"), LENS, {
      frame: INK,
      lamp: "head",
    });
    lampOn(c, "front", pts("0.82,0.74 0.9,0.74 0.92,0.98 0.88,0.98"), AMBER);
    c.lay("front", pts("-0.36,0.76 0.36,0.76 0.42,0.92 -0.42,0.92"), INK, { thick: 0.01 });
    for (const y of [0.81, 0.87]) c.lay("front", box(0, y, 0.72, 0.016), STEEL, { lift: 0.022 });
    c.lay("front", box(0, 0.42, 1, 0.13), INK, { on: "bumper" });
    mark(c, "front", "fork", [0, 0.99], 0.085, ["#27406f", "#ffffff"], { out: 0.012, tilt: 0.5 });
    c.lay("back", box(0.4, 1.72, 0.56, 0.52), INK, { sides: "both", lift: 0.004 });
    c.lay("back", box(0.4, 1.72, 0.5, 0.46), DARK_GLASS, { sides: "both", lift: 0.01, shine: 1 });
    lampOn(c, "back", box(0.87, 1.18, 0.11, 0.12), AMBER, { frame: INK });
    lampOn(c, "back", box(0.87, 0.99, 0.11, 0.22), RED, { frame: INK, lamp: "tail" });
    lampOn(c, "back", box(0.87, 0.8, 0.11, 0.12), WHITE, { frame: INK, lamp: "reverse" });
    const across = (x: number, y: number, from: number, to: number): P3[] => [
      [x, y, from],
      [x, y, to],
    ];
    for (const z of [-0.06, -0.38])
      c.bar(
        [
          [2.2, 2.51, z],
          [4.9, 2.51, z],
        ],
        0.026,
        0.04,
        STEEL,
        { far: "stay" },
      );
    for (let x = 2.4; x < 4.9; x += 0.4) c.bar(across(x, 2.51, -0.38, -0.06), 0.02, 0.02, STEEL);
    for (const x of [2.5, 4.6]) c.bar(across(x, 2.46, -0.8, 0.8), 0.03, 0.03, INK, { far: "stay" });
    if (dress.company)
      for (const [from, to, top] of [
        [1.32, 2.14, 1.2],
        [2.24, 5.1, 1.3],
      ] as const)
        c.lay("side", box((from + to) / 2, (1 + top) / 2, to - from, top - 1), dress.company.color, {
          lift: 0.004,
          shine: 0.5,
        });
    livery(c, dress, 3.6, 1.72, 2.4, 0.5);
    handle(c, 2.04, 1.1, INK);
    handle(c, 2.3, 0.86, INK, 0.05, 0.13);
    mirrors(c, [1.24, 1.5, 0.95], INK, [0.1, 0.3, 0.16]);
    plates(c, "TO PROD", [-0.07, 0.56], [5.25, 0.74]);
    pipe(c, 5.1, 0.28, 0.5);
  },
  rims: [
    {
      size: 0.62,
      dish: 0.02,
      lip: "#c6cdd1",
      draw(g) {
        plain(g, "#aab3b9");
        around(g, 10, () => dot(g, 0, 0.74, 0.1, "#3a3a42"));
        dot(g, 0, 0, 0.42, "#c9d0d4");
        around(g, 5, () => dot(g, 0, 0.27, 0.05, "#6b737a"));
        dot(g, 0, 0, 0.15, "#6b737a");
      },
    },
  ],
};

/** Volkswagen Transporter: two tones that come to a V on the nose, a split windscreen, and somebody's surfboard. */
export const transformer: Design = {
  seats: [
    [1.05, [-0.42, 0.42]],
    [2, [-0.37, 0, 0.37]],
    [2.9, [-0.37, 0, 0.37]],
  ],
  build(c, dress) {
    c.body();
    c.cabin({ color: CREAM });
    chairs(c, this.seats, "#8a6a4a");
    grounded(c, 0.2);
    c.draw("side", (g) => {
      for (const seam of [
        "0.62,0.5 0.58,0.9 0.62,1.2",
        "1.3,0.34 1.3,1.2",
        "2.08,0.34 2.08,1.2",
        "2.86,0.34 2.86,1.2",
        "1.3,0.34 2.86,0.34",
      ])
        line(g, pts(seam), 0.02);
      for (let i = 0; i < 6; i++)
        line(
          g,
          [
            [3.32 + i * 0.075, 1.05],
            [3.32 + i * 0.075, 1.15],
          ],
          0.03,
          "rgba(20,16,30,0.6)",
        );
    });
    c.draw("back", (g) => line(g, pts("0,0.98 0.44,0.98 0.46,0.6 0,0.6")));
    // The roof's cream comes down over the nose to a point.
    const vee = pts("0,0.5 0.07,0.62 0.2,0.9 0.4,1.06 0.66,1.18");
    c.lay(
      "front",
      [
        ...vee,
        [-0.66, 1.18],
        ...vee
          .slice(1, 4)
          .map(([z, y]): [number, number] => [-z, y])
          .reverse(),
      ],
      CREAM,
      {
        lift: 0.008,
        shine: 1,
      },
    );
    c.lay("side", box(2.2, 1.17, 3.7, 0.05), CREAM, { shine: 1 });
    mark(c, "front", "token", [0, 0.93], 0.17, [CREAM, "#23304a"], { out: 0.03 });
    roundLamps(c, on(c, "front", 0.5, 0.79, 0.025), 0.07, { deep: 0.045 });
    for (const s of [1, -1]) {
      c.disc(0.026, 0.05, AMBER, on(c, "front", 0.5 * s, 1, 0.03), { sides: 8, shine: 0.5 });
      c.disc(0.034, 0.03, RED, on(c, "back", 0.56 * s, 0.86, 0.02), {
        to: "tail",
        lamp: "tail",
        sides: 10,
        shine: 0.5,
      });
    }
    c.bar(
      [
        [0.07, 1.2, 0],
        [0.335, 1.69, 0],
      ],
      0.035,
      0.03,
      CREAM,
      { shine: 1, far: "stay" },
    );
    c.band("front", 0.36, 0.48, 0.42, 0.06, CREAM, 1);
    c.band("back", 0.36, 0.48, 0.42, 0.06, CREAM, 1);
    // It was somebody's before it was the company's: nobody has taken the board down.
    for (const x of [1.1, 3.1])
      c.bar(
        [
          [x, 2.02, -0.62],
          [x, 2.02, 0.62],
        ],
        0.025,
        0.03,
        INK,
        { far: "stay" },
      );
    const board = pts("0.75,0.12 1.1,0.27 2.2,0.33 3.2,0.26 3.65,0.12 3.2,-0.02 2.2,-0.09 1.1,-0.03");
    c.piece();
    board.forEach(([x, z], i) => {
      const [u, v] = board[(i + 1) % board.length]!;
      const edge: P3 = [(x + u) / 2 - 2.2, 0, (z + v) / 2 - 0.12];
      c.quad([x, 2.045, z], [u, 2.045, v], [u, 2.095, v], [x, 2.095, z], "#2f9a8a", edge);
      c.tri([2.2, 2.095, 0.12], [x, 2.095, z], [u, 2.095, v], "#f2d27a", [0, 1, 0], { shine: 0.6 });
    });
    c.block([2.8, 0.008, 0.03], RED, [2.2, 2.1, 0.12], { r: 0 });
    livery(c, dress, 2.2, 0.76, 1.7, 0.36);
    handle(c, 1.18, 1.06, CHROME, 0.12, 0.03);
    mirrors(c, [0.5, 1.36, 0.8], CHROME, [0.03, 0.13, 0.1]);
    plates(c, "8 HEADS", [-0.07, 0.56], [4.29, 0.72]);
    pipe(c, 4.2, 0.28, 0.4, 0.018);
  },
  rims: [
    {
      size: 0.66,
      dish: 0.004,
      lip: CREAM,
      draw(g) {
        plain(g, CREAM);
        around(g, 10, () => dot(g, 0, 0.8, 0.06, "#6d6a70"));
        dot(g, 0, 0, 0.6, "#b4bcc2");
        dot(g, 0, 0, 0.55, "#e8edef");
        dot(g, -0.14, -0.16, 0.2, "#ffffff");
        dot(g, 0, 0, 0.12, "#8b949b");
      },
    },
  ],
};

/** Mercedes S-Class, stretched: a chrome temple on the nose and, standing on it, two lines that merge into an arrow. */
export const mergecedes: Design = {
  seats: [
    [2.3, [-0.38, 0.38]],
    [3.3, [-0.38, 0.38]],
    [4.3, [-0.38, 0.38]],
  ],
  build(c, dress) {
    const skirt = "#565b66";
    c.body({ color: skirt, to: 0.44 });
    c.cabin();
    chairs(c, this.seats, "#c9b48a");
    grounded(c, 0.2);
    c.draw("side", (g) => {
      for (const seam of [
        "1.66,0.3 1.62,0.65 1.68,0.96",
        "1.66,0.28 4.55,0.28",
        "2.67,0.98 2.67,0.28",
        "3.49,0.98 3.49,0.28",
        "4.25,0.98 4.25,0.28",
        "4.98,0.98 4.94,0.8 4.6,0.5 4.55,0.28",
      ])
        line(g, pts(seam));
    });
    c.draw("top", (g) => {
      line(g, pts("0.14,0 0.14,0.66 1.48,0.78"));
      line(g, pts("5.5,0.7 6,0.7 6.08,0"));
      line(g, pts("0.16,0.3 1.48,0.4"), 0.012, "rgba(20,16,30,0.4)");
    });
    for (const [end, y, reach] of [
      ["front", 0.26, 0.44],
      ["back", 0.28, 0.5],
    ] as const) {
      c.band(end, y, y + 0.24, reach, 0.06, skirt, 0.8);
      c.band(end, y + 0.19, y + 0.246, reach, 0.075, CHROME);
    }
    c.lay("side", box(3.1, 0.525, 3.6, 0.022), CHROME, { thick: 0.012 });
    c.lay("side", box(3.4, 0.99, 3.5, 0.018), CHROME, { lift: 0.01 });
    c.block([0.12, 0.38, 0.66], CHROME, [0.03, 0.725, 0], { r: 0.02, far: "draw" });
    c.block([0.12, 0.31, 0.6], INK, [0.015, 0.71, 0], { r: 0, far: "draw" });
    for (let z = -0.225; z < 0.23; z += 0.075)
      c.block([0.12, 0.31, Math.abs(z) < 0.01 ? 0.026 : 0.011], CHROME, [0.005, 0.71, z], {
        r: 0,
        far: "draw",
      });
    for (const y of [0.66, 0.76]) c.block([0.12, 0.008, 0.6], STEEL, [0.002, y, 0], { r: 0, far: "draw" });
    c.bar(
      [
        [0.05, 0.93, 0.07],
        [0.05, 0.985, 0],
      ],
      0.014,
      0.014,
      CHROME,
      { twin: true },
    );
    c.bar(
      [
        [0.05, 0.98, 0],
        [0.05, 1.06, 0],
      ],
      0.014,
      0.014,
      CHROME,
      { far: "stay" },
    );
    if (!c.lean) c.add(new THREE.ConeGeometry(0.028, 0.045, 6), [0.05, 1.09, 0], CHROME);
    lampOn(c, "front", box(0.53, 0.71, 0.3, 0.19), LENS, { frame: CHROME, lamp: "head" });
    lampOn(c, "front", box(0.755, 0.71, 0.1, 0.19), AMBER, { frame: CHROME });
    tailLamps(c, 0.8, 0.74, 0.2, [0.16, 0.2, 0.1], CHROME);
    c.lay("back", box(0, 0.74, 0.56, 0.18), TRIM);
    c.lay("back", box(0, 0.86, 0.66, 0.03), CHROME, { thick: 0.012 });
    // Flags on the wings, for the visits that matter.
    for (const z of [0.72, -0.72]) {
      c.bar(
        [
          [0.3, 0.85, z],
          [0.3, 1.13, z],
        ],
        0.01,
        0.01,
        CHROME,
        { far: "stay" },
      );
      c.block([0.18, 0.1, 0.008], dress.company?.color ?? RED, [0.4, 1.07, z], { r: 0, far: "stay" });
    }
    c.bar(
      [
        [5.3, 1, 0.6],
        [5.6, 1.5, 0.6],
      ],
      0.008,
      0.008,
      INK,
    );
    for (const x of [2.5, 3.32, 4.1, 4.75]) handle(c, x, 0.86, CHROME, 0.17, 0.028);
    mirrors(c, [1.88, 1.07, 0.84], c.paint);
    livery(c, dress, 3.08, 0.68, 0.7, 0.17);
    plates(c, "LGTM 1", [-0.07, 0.38], [6.22, 0.73]);
    pipe(c, 6.1, 0.24, 0.5, 0.02);
    pipe(c, 6.1, 0.24, 0.62, 0.02);
  },
  rims: [
    {
      size: 0.7,
      dish: 0.008,
      lip: "#d9dfe2",
      draw(g) {
        plain(g, "#aab3b9");
        dot(g, 0, 0, 0.96, "#ccd3d7");
        around(g, 15, () => dot(g, 0, 0.72, 0.085, "#3a3a42"));
        dot(g, 0, 0, 0.46, "#b4bcc2");
        dot(g, 0, 0, 0.36, "#e3e8ea");
        dot(g, 0, 0, 0.16, "#23262f");
      },
    },
  ],
};
