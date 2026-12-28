/** The cars one can afford: from the Corollama, which is the town's own as well, to the Tensla. */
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
  lettered,
  line,
  mark,
  mirrors,
  on,
  picture,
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

const CREAM = "#f2ecdc";
/** The town's own colour, on the cars anybody may take. */
const BYBIL = "#2f9a52";

/** Toyota Corolla: utterly plain. What makes it one is that nothing does. */
export const corollama: Design = {
  seats: [
    [2.2, [-0.36, 0.36]],
    [3, [-0.37, 0, 0.37]],
  ],
  build(c, dress) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c);
    c.draw("side", (g) => {
      for (const seam of [
        "1.3,0.3 1.27,0.62 1.34,0.88",
        "2.39,0.27 2.39,0.9",
        "1.3,0.28 2.95,0.28",
        "3.24,0.9 3.22,0.75 2.95,0.45 2.93,0.28",
      ])
        line(g, pts(seam));
      line(g, pts("3.54,0.63 3.71,0.63 3.71,0.8 3.54,0.8 3.54,0.63"), 0.01);
    });
    c.draw("top", (g) => {
      line(g, pts("0.1,0 0.1,0.55 0.3,0.7 1.1,0.72"));
      line(g, pts("3.64,0.66 4.1,0.66 4.16,0.5 4.16,0"));
    });
    c.band("front", 0.24, 0.46, 0.42, 0.035, c.paint);
    c.band("back", 0.26, 0.48, 0.46, 0.035, c.paint);
    c.band("front", 0.4, 0.44, 0.42, 0.046, TRIM);
    c.band("back", 0.42, 0.46, 0.46, 0.046, TRIM);
    c.lay("side", box(2.12, 0.5, 1.7, 0.045), TRIM, { thick: 0.014 });
    c.lay("front", box(0, 0.6, 0.66, 0.115), INK);
    c.lay("front", box(0, 0.6, 0.62, 0.014), STEEL, { lift: 0.014 });
    c.lay("front", box(0, 0.655, 0.68, 0.018), CHROME, { thick: 0.012 });
    mark(c, "front", "llama", [0, 0.6], 0.06, [RED, "#fff6ea"]);
    lampOn(c, "front", box(0.5, 0.6, 0.3, 0.125), LENS, { frame: TRIM, lamp: "head" });
    lampOn(c, "front", box(0.71, 0.6, 0.075, 0.125), AMBER);
    tailLamps(c, 0.77, 0.7, 0.17);
    c.lay("back", box(0, 0.7, 0.66, 0.17), TRIM);
    handle(c, 2.24, 0.79, c.paint);
    handle(c, 3.02, 0.8, c.paint);
    mirrors(c, [1.46, 0.97, 0.78], c.paint);
    plates(c, dress.town ? "FREE 2 U" : "IT RUNS", [-0.05, 0.355], [4.3, 0.7]);
    pipe(c, 4.22, 0.24, 0.5, 0.018);
    if (!dress.town) return;

    // The town's own: a green band with its name on the doors, and FREE on the roof where a taxi has its sign.
    for (const [y, h] of [
      [0.65, 0.25],
      [0.43, 0.03],
    ] as const)
      c.lay("side", box(2.14, y, 4, h), BYBIL, { lift: 0.004, shine: 0.4 });
    const words = (
      g: CanvasRenderingContext2D,
      text: string,
      x: number,
      y: number,
      size: number,
      most: number,
    ) => {
      g.font = `900 ${size}px 'Helvetica Neue', Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, x, y, most);
    };
    c.sheet.swatch("bybil", 0.67, 0.153, [300, 68], (g) => {
      g.fillStyle = BYBIL;
      g.fillRect(0, 0, 300, 68);
      g.fillStyle = "#ffffff";
      words(g, "BYBIL", 150, 38, 64, 280);
    });
    lettered(c, "bybil", 2.2, 0.65, 1.34, 0.23);
    c.sheet.swatch("free", 0.34, 0.12, [200, 71], (g) => {
      g.fillStyle = BYBIL;
      g.fillRect(0, 0, 200, 71);
      g.fillStyle = "#ffffff";
      g.fillRect(6, 6, 188, 59);
      g.fillStyle = "#1f7a3c";
      words(g, "FREE", 100, 38, 58, 170);
    });
    c.block([0.2, 0.03, 0.4], TRIM, [2.2, 1.39, 0], { r: 0 });
    c.block([0.17, 0.2, 0.6], BYBIL, [2.2, 1.49, 0], { r: 0.014, far: "stay" });
    if (c.lean) return;
    picture(c, "front", [2.11, 1.49, 0], 0.34, 0.12, "free");
    picture(c, "back", [2.29, 1.49, 0], 0.34, 0.12, "free");
  },
  rims: [
    {
      size: 0.68,
      dish: 0.012,
      lip: "#a7afb5",
      draw(g) {
        plain(g, "#9aa3aa");
        dot(g, 0, 0, 0.95, "#c3cacf");
        around(g, 8, () => fill(g, pts("-0.08,0.5 0.08,0.5 0.12,0.8 -0.12,0.8"), "#4a4d57"));
        dot(g, 0, 0, 0.34, "#9aa3aa");
        dot(g, 0, 0, 0.26, "#d5dadd");
      },
    },
  ],
};

/** Fiat 500, sixties: tiny, round lamps, chrome whiskers, and one can wave out of the roof. */
export const finetuno: Design = {
  seats: [
    [1.5, [-0.25, 0.25]],
    [2.02, [-0.25, 0.25]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#b5563c");
    grounded(c, 0.22);
    c.draw("side", (g) => {
      for (const seam of ["1,0.3 0.98,0.6 1.02,0.84", "1.73,0.28 1.73,0.86", "1,0.28 1.73,0.28"])
        line(g, pts(seam));
    });
    c.draw("top", (g) => {
      line(g, pts("0.14,0 0.16,0.26 0.3,0.36 0.74,0.4"));
      line(g, pts("2.5,0.36 2.86,0.33"));
      for (let x = 2.62; x < 2.82; x += 0.045)
        line(
          g,
          [
            [x, 0.05],
            [x, 0.26],
          ],
          0.02,
        );
    });
    c.draw("back", (g) => {
      for (let y = 0.62; y < 0.76; y += 0.04)
        line(g, [
          [0.05, y],
          [0.26, y],
        ]);
    });
    // The cloth, in folds behind the hole it leaves.
    for (const [x, y, h] of [
      [1.9, 1.33, 0.075],
      [1.965, 1.32, 0.09],
      [2.03, 1.295, 0.075],
    ] as const)
      c.block([0.075, h, 0.84], CREAM, [x, y, 0], { r: 0.02, far: x === 1.965 ? "stay" : undefined });
    c.block([0.05, 0.03, 0.82], CREAM, [1.26, 1.305, 0], { r: 0.008, turn: [0, 0, 0.2] });
    c.band("front", 0.36, 0.41, 0.3, 0.05, CHROME);
    c.band("back", 0.36, 0.41, 0.34, 0.05, CHROME);
    for (const x of [-0.06, 3.03])
      for (const z of [0.3, -0.3]) c.block([0.05, 0.13, 0.05], CHROME, [x, 0.4, z], { r: 0.01 });
    roundLamps(c, on(c, "front", 0.44, 0.645, 0.03), 0.06, { deep: 0.05 });
    c.lay("front", box(0.17, 0.6, 0.17, 0.022), CHROME, { thick: 0.014, sides: "both" });
    mark(c, "front", "token", [0, 0.6], 0.075, [RED, "#fff6ea"], { out: 0.03 });
    for (const s of [1, -1]) {
      c.disc(0.022, 0.03, AMBER, on(c, "front", 0.43 * s, 0.485, 0.02), { sides: 8, shine: 0.5 });
      c.disc(0.034, 0.03, RED, on(c, "back", 0.43 * s, 0.56, 0.02), {
        to: "tail",
        lamp: "tail",
        sides: 10,
        shine: 0.5,
      });
      c.disc(0.02, 0.03, AMBER, on(c, "back", 0.43 * s, 0.65, 0.02), { to: "tail", sides: 8, shine: 0.5 });
    }
    handle(c, 1.62, 0.72, CHROME, 0.12, 0.022);
    mirrors(c, [1.02, 0.92, 0.55], CHROME, [0.03, 0.09, 0.1]);
    plates(c, "LORA 500", [-0.08, 0.3], [3.02, 0.505]);
    pipe(c, 2.93, 0.22, 0.25, 0.016);
  },
  rims: [
    {
      size: 0.68,
      dish: 0.004,
      lip: "#f0e9d8",
      draw(g) {
        plain(g, "#f0e9d8");
        around(g, 8, () => dot(g, 0, 0.74, 0.075, "#6d6a70"));
        dot(g, 0, 0, 0.56, "#c9ced1");
        dot(g, 0, 0, 0.5, "#eef1f2");
        dot(g, -0.12, -0.14, 0.2, "#ffffff");
        dot(g, 0, 0, 0.12, RED);
      },
    },
  ],
};

/** Volvo 240 estate: a long flat roof, bumpers to sit on, and a bar across the grille from corner to corner. */
export const vollmo: Design = {
  seats: [
    [2.2, [-0.36, 0.36]],
    [3.05, [-0.37, 0, 0.37]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats);
    grounded(c);
    c.draw("side", (g) => {
      for (const seam of [
        "1.4,0.34 1.4,0.95",
        "2.45,0.3 2.45,0.95",
        "1.4,0.3 3.2,0.3",
        "3.33,0.95 3.33,0.78 3.17,0.5 3.17,0.3",
      ])
        line(g, pts(seam));
      line(g, pts("4.32,0.55 4.32,0.95"), 0.01);
    });
    c.draw("top", (g) => line(g, pts("0.16,0 0.16,0.7 1.34,0.76")));
    c.draw("back", (g) => line(g, pts("0,0.52 0.58,0.52 0.6,0.95")));
    c.lay("side", box(2.4, 0.5, 4.3, 0.05), TRIM, { thick: 0.012 });
    for (const end of ["front", "back"] as const) {
      c.band(end, 0.32, 0.52, 0.4, 0.1, TRIM);
      c.band(end, 0.4, 0.44, 0.38, 0.112, STEEL);
    }
    // The grille stands upright in a frame of its own.
    const x = 0.045;
    c.block([0.1, 0.31, 0.62], CHROME, [x, 0.72, 0], { far: "draw" });
    c.block([0.1, 0.25, 0.55], INK, [x - 0.012, 0.715, 0], { r: 0, far: "draw" });
    for (const z of [-0.18, -0.09, 0, 0.09, 0.18])
      c.block([0.1, 0.25, 0.014], STEEL, [x - 0.02, 0.715, z], { r: 0, far: "draw" });
    c.bar(
      [
        [x - 0.09, 0.6, 0.265],
        [x - 0.09, 0.83, -0.265],
      ],
      0.02,
      0.026,
      CHROME,
    );
    if (c.lean) c.lay("front", pts("0.245,0.6 0.285,0.6 -0.245,0.83 -0.285,0.83"), CHROME);
    mark(c, "front", "token", [0, 0.715], 0.075, ["#27406f", "#e9edf0"], { out: 0.18 });
    lampOn(c, "front", box(0.49, 0.72, 0.3, 0.17), LENS, { frame: CHROME, lamp: "head" });
    lampOn(c, "front", box(0.735, 0.72, 0.13, 0.17), AMBER, { frame: CHROME });
    // Tall lamps beside the tailgate.
    lampOn(c, "back", box(0.73, 0.9, 0.17, 0.11), AMBER, { frame: INK });
    lampOn(c, "back", box(0.73, 0.76, 0.17, 0.15), RED, { frame: INK, lamp: "tail" });
    lampOn(c, "back", box(0.73, 0.64, 0.17, 0.08), WHITE, { frame: INK, lamp: "reverse" });
    c.lay("back", box(0, 0.62, 0.7, 0.16), TRIM);
    for (const s of [1, -1]) {
      c.bar(
        [
          [2.3, 1.5, 0.6 * s],
          [4.1, 1.5, 0.6 * s],
        ],
        0.022,
        0.02,
        CHROME,
        { far: "stay" },
      );
      for (const at of [2.35, 3.2, 4.05]) c.block([0.05, 0.06, 0.04], INK, [at, 1.47, 0.6 * s], { r: 0 });
    }
    handle(c, 2.28, 0.85, CHROME);
    handle(c, 3.12, 0.85, CHROME);
    mirrors(c, [1.7, 1.04, 0.8], TRIM);
    plates(c, "240K CTX", [-0.03, 0.27], [4.72, 0.62]);
    pipe(c, 4.62, 0.24, 0.5, 0.018);
  },
  rims: [
    {
      size: 0.7,
      dish: 0.014,
      lip: "#d6dcdf",
      draw(g) {
        plain(g, "#3a3a44");
        around(g, 5, () => fill(g, pts("-0.17,0 0.17,0 0.25,0.98 -0.25,0.98"), "#c9d0d4"));
        around(g, 5, () => fill(g, pts("-0.05,0.3 0.05,0.3 0.1,0.9 -0.1,0.9"), "#a1a9af"));
        dot(g, 0, 0, 0.26, "#d9dee1");
        dot(g, 0, 0, 0.13, TRIM);
      },
    },
  ],
};

/** Volkswagen Golf GTI, the second: a red line round the grille, and a rear pillar one could hide a cow behind. */
export const gpti: Design = {
  seats: [
    [2.1, [-0.35, 0.35]],
    [2.85, [-0.37, 0, 0.37]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#6b3238");
    grounded(c);
    c.draw("side", (g) => {
      for (const seam of ["1.3,0.32 1.27,0.64 1.33,0.92", "2.38,0.94 2.38,0.5 2.34,0.3", "1.2,0.3 2.9,0.3"])
        line(g, pts(seam));
    });
    c.draw("top", (g) => line(g, pts("0.13,0 0.13,0.56 0.24,0.68 1.06,0.72")));
    c.draw("back", (g) => line(g, pts("0,0.5 0.42,0.5 0.47,0.6 0.6,0.62 0.62,0.9")));
    c.band("front", 0.22, 0.47, 0.42, 0.05, TRIM);
    c.band("front", 0.4, 0.42, 0.42, 0.06, RED);
    c.band("back", 0.24, 0.49, 0.4, 0.05, TRIM);
    c.band("back", 0.42, 0.44, 0.4, 0.06, RED);
    c.flare(0, 0.05, 0.03, TRIM);
    c.flare(1, 0.05, 0.03, TRIM);
    c.lay("side", box(2.05, 0.245, 1.62, 0.09), TRIM, { thick: 0.025 });
    c.lay("side", box(2.05, 0.46, 1.66, 0.07), TRIM, { thick: 0.012 });
    c.lay("side", box(2.05, 0.46, 1.66, 0.014), RED, { lift: 0.02 });
    c.lay("front", box(0, 0.635, 1.42, 0.225), RED, { thick: 0.012, shine: 0.5 });
    c.lay("front", box(0, 0.635, 1.375, 0.185), INK, { lift: 0.024 });
    for (const y of [0.59, 0.635, 0.68]) c.lay("front", box(0, y, 0.5, 0.01), "#4a4a54", { lift: 0.03 });
    roundLamps(c, on(c, "front", 0.55, 0.635, 0.05), 0.056, { ring: TRIM, by: 0.006 });
    roundLamps(c, on(c, "front", 0.34, 0.635, 0.045), 0.04, { ring: TRIM, by: 0.005 });
    mark(c, "front", "token", [0, 0.635], 0.085, [INK, "#dfe5e8"], { out: 0.045 });
    c.lay("front", box(0.48, 0.44, 0.2, 0.035), AMBER, { on: "bumper", sides: "both", lift: 0.012 });
    tailLamps(c, 0.75, 0.72, 0.19, [0.13, 0.18, 0.07]);
    mark(c, "back", "token", [0, 0.84], 0.07, [INK, "#dfe5e8"]);
    c.block([0.2, 0.03, 1.16], TRIM, [3.55, 1.315, 0], { r: 0.008, turn: [0, 0, -0.16], far: "stay" });
    handle(c, 2.24, 0.82, INK);
    mirrors(c, [1.42, 1.01, 0.77], INK);
    plates(c, "GPT 2", [-0.06, 0.33], [4.02, 0.69]);
    pipe(c, 3.94, 0.22, 0.42, 0.018);
    pipe(c, 3.94, 0.22, 0.52, 0.018);
  },
  rims: [
    {
      size: 0.72,
      dish: 0.012,
      lip: "#d6dcdf",
      draw(g) {
        plain(g, "#2b2a33");
        around(g, 14, () => {
          for (const x of [0.32, -0.32])
            line(
              g,
              [
                [0, 0.2],
                [x, 0.96],
              ],
              0.055,
              "#cfd5d8",
            );
        });
        dot(g, 0, 0, 0.25, "#cfd5d8");
        dot(g, 0, 0, 0.15, TRIM);
      },
    },
  ],
};

/** Land Rover Defender 110, dressed for the end of the world: a rack, a snorkel and the spare wheel on its back. */
export const defuser: Design = {
  seats: [
    [2.15, [-0.4, 0.4]],
    [3, [-0.37, 0, 0.37]],
  ],
  build(c) {
    c.body();
    c.cabin({ lid: CREAM });
    chairs(c, this.seats);
    grounded(c, 0.2);
    c.draw("side", (g) => {
      for (const seam of [
        "1.5,0.54 1.5,1.12",
        "2.5,0.52 2.5,1.12",
        "3.31,1.12 3.31,0.95 3,0.72 3,0.52",
        "1.5,0.54 3,0.54",
      ])
        line(g, pts(seam), 0.02);
      // Rivets, and the fold one of its panels has always had.
      for (let x = 1.6; x < 4.25; x += 0.11) dot(g, x, 1.085, 0.011, "rgba(20,16,30,0.5)");
      line(g, pts("1.55,0.8 4.3,0.8"), 0.008, "rgba(20,16,30,0.35)");
    });
    c.draw("top", (g) => line(g, pts("0.2,0 0.2,0.56 1.46,0.6"), 0.02));
    c.flare(0, 0.09, 0.07, INK, { square: 6 });
    c.flare(1, 0.09, 0.07, INK, { square: 6 });
    c.lay("side", box(3, 1.905, 0.62, 0.07), DARK_GLASS, { lift: 0.01, shine: 0.8 });
    c.block([0.14, 0.17, 1.72], INK, [0.05, 0.62, 0], { far: "stay" });
    c.block([0.14, 0.11, 0.42], TRIM, [0.02, 0.74, 0], { r: 0.01 });
    for (const z of [0.55, -0.55]) c.disc(0.02, 0.06, "#f2b233", [-0.06, 0.6, z], { sides: 8 });
    // The face: the lamps and a dark grille in a flat panel between the wings.
    c.lay("front", box(0, 0.885, 0.74, 0.25), INK, { thick: 0.02 });
    for (const y of [0.8, 0.84, 0.88, 0.92, 0.96])
      c.lay("front", box(0, y, 0.7, 0.014), "#55555f", { lift: 0.033 });
    roundLamps(c, on(c, "front", 0.53, 0.89, 0.03), 0.068, { ring: INK, by: 0.01, deep: 0.05 });
    for (const s of [1, -1]) {
      c.disc(0.026, 0.03, AMBER, on(c, "front", 0.73 * s, 0.95, 0.02), { sides: 8 });
      c.disc(0.026, 0.03, "#f6f1e2", on(c, "front", 0.73 * s, 0.83, 0.02), { sides: 8 });
      c.disc(0.03, 0.03, RED, on(c, "back", 0.74 * s, 0.86, 0.02), { to: "tail", lamp: "tail", sides: 8 });
      c.disc(0.03, 0.03, AMBER, on(c, "back", 0.74 * s, 0.98, 0.02), { to: "tail", sides: 8 });
    }
    mark(c, "front", "llama", [0, 1.03], 0.08, ["#1f5c37", "#f2e6b8"], { out: 0.03 });
    c.block([0.03, 0.36, 0.78], DARK_GLASS, [4.265, 1.5, 0], { r: 0, shine: 0.8, far: "stay" });
    c.disc(0.235, 0.13, "#2b2a32", [4.46, 1.1, 0.12], { to: "tail", far: "stay" });
    c.disc(0.15, 0.02, CREAM, [4.6, 1.1, 0.12], { to: "tail", far: "stay" });
    if (!c.lean) mark(c, "back", "llama", [0.12, 1.1], 0.13, [CREAM, "#1f5c37"], { out: 0.27 });
    // The snorkel, and the rack with what is on it.
    c.bar(
      [
        [1.2, 1.05, 0.86],
        [1.52, 1.15, 0.87],
        [1.72, 1.94, 0.79],
      ],
      0.035,
      0.04,
      INK,
      { far: "stay" },
    );
    c.block([0.09, 0.12, 0.09], INK, [1.7, 2, 0.79], { r: 0.01 });
    for (const z of [0.62, -0.62]) {
      c.bar(
        [
          [1.95, 2.12, z],
          [4, 2.12, z],
        ],
        0.022,
        0.026,
        INK,
        { far: "stay" },
      );
      for (const x of [2.1, 3.85]) c.block([0.04, 0.12, 0.04], INK, [x, 2.05, z], { r: 0 });
    }
    for (const x of [1.95, 2.45, 2.97, 3.48, 4])
      c.bar(
        [
          [x, 2.1, -0.62],
          [x, 2.1, 0.62],
        ],
        0.022,
        0.018,
        INK,
        { far: x === 1.95 || x === 4 ? "stay" : undefined },
      );
    c.block([0.62, 0.17, 0.44], "#8a5a34", [2.6, 2.2, -0.3], { far: "stay" });
    c.block([0.3, 0.2, 0.3], "#a8452f", [2.45, 2.21, 0.32], { r: 0.015, far: "stay" });
    c.block([0.3, 0.2, 0.3], "#59634a", [2.82, 2.21, 0.32], { r: 0.015, far: "stay" });
    handle(c, 2.36, 0.96, INK);
    handle(c, 3.2, 0.96, INK);
    mirrors(c, [1.6, 1.3, 0.86], INK, [0.05, 0.22, 0.14]);
    for (const z of [0.86, -0.86]) c.block([1.5, 0.05, 0.12], INK, [2.1, 0.46, z], { r: 0, far: "stay" });
    plates(c, "SUDO 4X4", [-0.035, 0.6], [4.37, 0.68]);
    c.exhaust.push(c.point(4.3, 0.42, 0.6));
  },
  rims: [
    {
      size: 0.6,
      dish: 0.026,
      lip: "#e6e2d4",
      draw(g) {
        plain(g, "#e6e2d4");
        around(g, 8, () => dot(g, 0, 0.72, 0.13, "#3a3a42"));
        dot(g, 0, 0, 0.36, "#b9b6ab");
        dot(g, 0, 0, 0.26, "#3a3a42");
      },
    },
  ],
};

/** Tesla Model 3: nothing where the grille was, narrowed eyes, glass from the bonnet to the boot. No pipe. */
export const tensla: Design = {
  seats: [
    [2.1, [-0.38, 0.38]],
    [2.95, [-0.37, 0, 0.37]],
  ],
  build(c) {
    c.body();
    c.cabin();
    chairs(c, this.seats, "#d8d4cc");
    grounded(c, 0.22);
    c.draw("side", (g) => {
      for (const seam of [
        "1.36,0.32 1.33,0.6 1.4,0.93",
        "2.4,0.95 2.42,0.6 2.4,0.28",
        "1.38,0.28 3.1,0.28",
        "3.42,1 3.4,0.8 3.14,0.5 3.1,0.28",
      ])
        line(g, pts(seam));
      // Handles that lie flat in the doors.
      for (const x of [2.24, 3.18])
        line(
          g,
          [
            [x - 0.12, 0.83],
            [x + 0.12, 0.835],
          ],
          0.03,
          "rgba(20,16,30,0.45)",
        );
    });
    c.draw("top", (g) => {
      line(g, pts("0.16,0 0.18,0.42 0.42,0.62 1,0.7"));
      line(g, pts("4.2,0.62 4.5,0.6 4.58,0.4 4.58,0"));
    });
    c.draw("front", (g) => {
      // The lip over an empty face, a low mouth, and a slit by each wheel.
      line(g, pts("0,0.565 0.3,0.57 0.46,0.6"), 0.014, "rgba(20,16,30,0.4)");
      fill(g, pts("0,0.24 0.46,0.24 0.52,0.3 0.44,0.33 0,0.33"), SLOT);
      fill(g, pts("0.6,0.3 0.66,0.28 0.68,0.44 0.63,0.42"), SLOT);
    });
    c.draw("back", (g) => {
      fill(g, pts("0,0.2 0.62,0.2 0.6,0.36 0,0.36"), SLOT);
      line(g, pts("0,0.5 0.6,0.5"), 0.012);
    });
    // Wide open at the inner end, drawn out to a point up the wing: a dark almond with a bright brow and an eye in it.
    c.lay(
      "front",
      pts("0.4,0.615 0.52,0.575 0.7,0.595 0.84,0.68 0.885,0.8 0.76,0.755 0.56,0.7 0.43,0.665"),
      INK,
      {
        sides: "both",
        shine: 0.9,
      },
    );
    lampOn(c, "front", pts("0.5,0.615 0.6,0.598 0.7,0.625 0.72,0.68 0.62,0.685 0.52,0.66"), LENS, {
      lamp: "head",
      thick: 0,
      lift: 0.014,
    });
    lampOn(
      c,
      "front",
      pts("0.47,0.665 0.56,0.683 0.76,0.737 0.86,0.775 0.865,0.792 0.75,0.755 0.55,0.7"),
      WHITE,
      { lamp: "head", thick: 0, lift: 0.014 },
    );
    mark(c, "top", "prompt", 0.13, 0.056, ["#eef0f0", "#a3272a"], { tilt: 0.5 });
    lampOn(c, "back", pts("0.3,0.84 0.76,0.88 0.82,0.78 0.68,0.71 0.66,0.775 0.3,0.775"), RED, {
      lamp: "tail",
      frame: INK,
      by: 0.01,
    });
    c.lay("back", box(0.3, 0.6, 0.16, 0.05), WHITE, { sides: "both", lamp: "reverse", shine: 0.5 });
    c.bar(
      [-0.62, -0.42, 0, 0.42, 0.62].map((z): P3 => [4.52, c.deck(4.52, z) + 0.012, z]),
      0.05,
      0.022,
      INK,
    );
    mirrors(c, [1.46, 1, 0.8], INK, [0.14, 0.1, 0.18]);
    plates(c, "NO HANDS", [-0.02, 0.42], [4.7, 0.63]);
  },
  rims: [
    {
      size: 0.76,
      dish: 0.004,
      lip: "#4a4b54",
      draw(g) {
        plain(g, "#5b5d66");
        around(g, 10, () => fill(g, pts("-0.03,0.24 0.1,0.24 0.26,0.94 0.12,0.98"), "#b9bfc4"));
        dot(g, 0, 0, 0.26, "#8e949a");
        dot(g, 0, 0, 0.14, TRIM);
      },
    },
  ],
};
