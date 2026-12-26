/**
 * Whose the 22 old houses are: how each is built (`oldtown3d-houses.ts`), and a line or two that makes it somebody's, what
 * hangs outside, what stands by the door, what is painted on its end wall.
 */
import type { Townhouse } from "@tokenmaxxing/core/old-town.ts";
import { clad } from "../kit/cladding.ts";
import { type Model, seeded, tint } from "../kit/kit.ts";
import { barrel, bell, crate, rose, sack } from "./oldtown3d-bits.ts";
import { clockFace } from "./oldtown3d-clocks.ts";
import { cottage, endWall, framed, gable, hatch, hoist, line, timber } from "./oldtown3d-houses.ts";
import {
  arch,
  BRICKY,
  BROWN,
  bead,
  block,
  COPPER,
  faces,
  full,
  GOLD,
  hoop,
  IRON,
  LIT,
  lettering,
  lit,
  MOSSY,
  netting,
  ORANGE,
  picture,
  RED,
  SLATE,
  saddle,
  slab,
  spike,
  TARRED,
  WHITE,
  WOOD,
  WOOD_DARK,
  wallLantern,
  walls,
  whoIsHome,
  windowAt,
} from "./oldtown3d-kit.ts";

function hung(m: Model, x: number, y: number, z: number, b: Model): void {
  b.position.set(x, y, z);
  m.add(b);
}

/** Every house by its name: how it is built, and what is its own. */
const HOUSES: Record<string, (h: Townhouse) => Model> = {
  "The Printer's": (h) =>
    cottage(h, {
      eave: 1.42,
      rise: 1.0,
      dip: [0, 0.1, 0.03],
      roof: RED,
      sign: -1.32,
      door: { x: -0.86, color: h.paint[1], kind: "half" },
      windows: [[0.02], [0.92, { shutters: h.paint[1] }]],
      dormers: [0.5],
      chimney: { x: -0.75, lean: 0.05 },
      tall: [-0.42, 0.46],
      more: (m, z) => {
        // Proofs hung up to dry along the wall, and more on the sill.
        line(m, -0.36, 1.38, 1.2, z + 0.12, 5, (x, y, i) => {
          const p = m.part([x, y - 0.27, z + 0.12]);
          p.rotation.z = (i % 2 ? 1 : -1) * 0.05;
          block(p, 0.2, 0.26, 0.008, "#fbf7ea");
          for (const v of [0.19, 0.14, 0.09])
            block(p, v === 0.19 ? 0.14 : 0.12, 0.018, 0.012, "#4a4450", 0, v, 0);
        });
        crate(m, 1.22, 0, z + 0.3, 0.3, 0.3);
        for (let i = 0; i < 4; i++)
          block(
            m,
            0.24,
            0.03,
            0.18,
            i % 2 ? "#efe7d2" : "#fbf7ea",
            1.22,
            0.25 + i * 0.03,
            z + 0.3,
          ).rotation.y = 0.3 + i * 0.1;
      },
    }),
  "Weaver's Cottage": (h) =>
    cottage(h, {
      eave: 1.3,
      rise: 1.06,
      dip: [0.04, 0.13, 0],
      roof: MOSSY,
      sign: 1.32,
      door: { x: 0.82, color: "#4d6b7e", kind: "plank" },
      windows: [[-0.5, { w: 1.12, h: 0.52, bars: [5, 2], lit: LIT, box: 4 }]],
      dormers: [-0.72, 0.3],
      chimney: { x: 0.95, smoke: true },
      tall: [0.36, 1.36],
      more: (m, z) => {
        // Skeins just out of the dye, on a rail; the cat keeps an eye on them (`oldtown3d-things.ts`).
        block(m, 0.9, 0.035, 0.035, WOOD_DARK, -0.55, 1.16, z + 0.14);
        ["#c8453b", "#e0a63a", "#3f7f8c", "#7a4f8f", "#4f8a4a"].forEach((c, i) => {
          block(m, 0.1, 0.16 + (i % 2) * 0.03, 0.06, c, -0.91 + i * 0.18, 1.01 - (i % 2) * 0.03, z + 0.14);
        });
      },
    }),
  "The Clockmaker's": (h) =>
    cottage(h, {
      eave: 1.36,
      rise: 1.02,
      dip: [0.02, 0.07, 0.08],
      roof: ORANGE,
      sign: 1.32,
      door: { x: 0, color: h.paint[1] },
      windows: [
        [-0.92, { shutters: h.paint[1], lit: LIT }],
        [0.92, { shutters: h.paint[1], lit: LIT }],
      ],
      chimney: { x: 0.85, lean: -0.07, pots: 2 },
      tall: [-1.38, 0.44],
      more: (m, z) => {
        // Round the corner the oldest clock he has: it only works when the sun does.
        const e = endWall(m, 1, z);
        const dial = e.part([0.42, 1.3, 0.02]);
        const disc = dial.cyl(0.42, 0.03, "#f6ead0", [0, 0, 0], 0.42, 18);
        disc.rotation.x = Math.PI / 2;
        for (let i = 0; i < 9; i++) {
          const r = dial.part([0, 0.12, 0.035]);
          r.rotation.z = Math.PI + (i - 4) * 0.36;
          block(r, i % 4 ? 0.016 : 0.03, 0.2, 0.01, "#7a3527", 0, 0.26, 0);
        }
        const pin = dial.part([0, 0.12, 0.03]);
        pin.rotation.x = 1.05;
        block(pin, 0.025, 0.3, 0.025, IRON);
        for (let i = 0; i < 12; i++)
          spike(
            dial,
            0.1,
            0.13,
            GOLD,
            Math.sin((i / 6) * Math.PI) * 0.47,
            Math.cos((i / 6) * Math.PI) * 0.47,
            0.01,
          ).rotation.z = (-i / 6) * Math.PI;
        windowAt(e, -0.72, 0.62, 0.0, { w: 0.4, h: 0.48, shutters: h.paint[1] });
        rose(e, 1.12, 0, 1.1, 3, "#f0a63c");
        // A gable over the door just for the big clock, and small ones wherever a nail would go.
        const g = m.part([0, 1.24, z + 0.06]);
        walls(
          g.part([0, 0, 0], -Math.PI / 2),
          -1,
          0,
          [
            [-0.5, 0],
            [0.5, 0],
            [0.5, 0.42],
            [0, 0.86],
            [-0.5, 0.42],
          ],
          clad(h.paint[0], "plaster"),
        );
        saddle(g.part([0, 0, 0], Math.PI / 2), {
          x0: -0.12,
          x1: 1.1,
          front: 0.6,
          back: -0.6,
          eave: 0.36,
          rise: 0.58,
          color: ORANGE,
          thick: 0.06,
        });
        clockFace(g, 0.29, [0, 0.36, 0.01], "#fbf5e6", h.paint[1]);
        [
          ["#fff6dc", -0.44, 0.92],
          ["#e9d9b4", -0.44, 0.62],
          ["#fff6dc", 0.44, 1.0],
        ].forEach(([c, x, y]) => {
          const w = m.cyl(0.085, 0.04, GOLD, [x as number, y as number, z + 0.02], 0.085, 10);
          w.rotation.x = Math.PI / 2;
          const f = m.cyl(0.066, 0.045, c as string, [x as number, y as number, z + 0.025], 0.066, 10);
          f.rotation.x = Math.PI / 2;
          block(m, 0.012, 0.055, 0.01, IRON, x as number, y as number, z + 0.072);
        });
      },
    }),
  "The Gatekeeper's": (h) =>
    cottage(h, {
      eave: 1.24,
      rise: 1.24,
      dip: [0.02, 0.05, 0.03],
      roof: "#b39660",
      thatch: true,
      sign: -1.32,
      door: { x: -0.72, color: h.paint[1], kind: "half" },
      windows: [[0.1], [0.92]],
      chimney: { x: 0.2, smoke: true },
      tall: [-1.2, 0.52],
      more: (m, z) => {
        const e = endWall(m, -1, z);
        windowAt(e, 0.35, 0.56, 0, { w: 0.42, h: 0.46, shutters: h.paint[1] });
        windowAt(e, 0, 1.42, 0, { w: 0.3, h: 0.32, sill: false });
        rose(e, -0.75, 0, 1.35, 9, "#f28bb2");
        // Straw pinned down along the ridge with crossed sticks, a bench, and the lectern with his log on it.
        for (let i = 0; i < 6; i++)
          for (const s of [-1, 1]) {
            const stick = m.part([-1.2 + i * 0.48, 2.46, -1.54]);
            stick.rotation.set(-s * 0.93, 0, 0);
            block(stick, 0.05, 0.46, 0.05, WOOD_DARK, 0, -0.4, 0);
          }
        block(m, 0.9, 0.06, 0.26, WOOD, 0.78, 0.3, z + 0.28);
        for (const x of [0.42, 1.14]) block(m, 0.06, 0.3, 0.22, WOOD_DARK, x, 0, z + 0.28);
        const l = m.part([-0.12, 0, z + 0.5], 0.3);
        block(l, 0.06, 0.62, 0.06, WOOD_DARK);
        const top = l.part([0, 0.62, 0]);
        top.rotation.x = 0.5;
        block(top, 0.4, 0.03, 0.28, WOOD);
        for (const s of [-1, 1]) block(top, 0.16, 0.03, 0.22, "#fbf7ea", s * 0.085, 0.03, 0);
        wallLantern(m, -0.28, 0.92, z);
      },
    }),

  "The Apothecary": (h) =>
    timber(h, {
      low: 1.2,
      up: 0.95,
      rise: 1.08,
      roof: MOSSY,
      braces: "arch",
      sign: -1.32,
      door: { x: 0, color: h.paint[1], kind: "double", w: 0.62 },
      windows: [],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      dormers: [0],
      chimney: { x: 1.0 },
      more: (m, z) => {
        // Two bow windows of jars, every one a different colour at night.
        for (const s of [-1, 1]) {
          const b = m.part([s * 0.94, 0.42, z]);
          block(b, 0.86, 0.1, 0.26, clad(h.paint[1], "boards"), 0, -0.08, 0.13);
          block(b, 0.86, 0.09, 0.26, clad(h.paint[1], "boards"), 0, 0.6, 0.13);
          b.plane(0.78, 0.58, "#4a3428", [0, 0.31, 0.03]);
          ["#d9453c", "#3fa56a", "#e8b84a", "#4f8fc4", "#9a5fb0"].forEach((c, i) => {
            const j = b.cyl(0.055, 0.19, c, [-0.3 + i * 0.15, 0.03 + (i % 2) * 0.27, 0.13], 0.055, 7);
            lit(j, c);
            const k = b.cyl(
              0.05,
              0.15,
              tint(c, 0.25),
              [-0.3 + i * 0.15, 0.03 + ((i + 1) % 2) * 0.27, 0.13],
              0.05,
              7,
            );
            lit(k, tint(c, 0.25), i === 2 ? 1.4 : 0);
          });
          block(b, 0.8, 0.02, 0.2, WOOD, 0, 0.27, 0.12);
          for (const x of [-0.41, 0, 0.41]) block(b, 0.035, 0.6, 0.035, WHITE, x, 0, 0.245);
        }
        lettering(m, "APOTEK", 1.0, 0.2, [0, 1.33, z + 0.2], h.paint[1], "#ffe9a8", false);
        for (const s of [-1, 1]) {
          m.cyl(0.11, 0.2, "#b8674a", [s * 0.42, 0, z + 0.42], 0.15, 8);
          block(m, 0.03, 0.34, 0.03, WOOD_DARK, s * 0.42, 0.2, z + 0.42);
          m.ball(0.17, "#4f8a3f", [s * 0.42, 0.62, z + 0.42], [1, 1, 1], 9);
          for (const [a, b] of [
            [0.12, 0.08],
            [-0.08, -0.05],
            [0.02, 0.12],
          ] as const)
            bead(m, 0.04, "#f2c93a", s * 0.42 + a, 0.6 + b, z + 0.56);
        }
      },
    }),
  "The Bell Founder's": (h) =>
    timber(h, {
      low: 1.12,
      up: 0.92,
      rise: 1.02,
      roof: RED,
      braces: "k",
      gablet: 0,
      sign: 1.32,
      door: { x: 0.86, color: "#7c3b2c" },
      windows: [[-0.86], [-0.12]],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: -1.0, w: 0.4, pots: 2, smoke: true },
      more: (m, z) => {
        const e = endWall(m, 1, z + 0.16);
        framed(e, 2.76, 1.16, 2.0, 1.0, "#4a4733");
        for (const x of [-0.68, 0.0, 0.68]) windowAt(e, x, 1.4, 0.0, { w: 0.34, h: 0.4, sill: false });
        windowAt(e, 0.55, 0.46, 0, { w: 0.44, h: 0.5, shutters: "#4a4733" });
        // Charcoal and birch for the furnace.
        if (!full()) block(e, 0.8, 0.42, 0.42, "#c9a575", -0.8, 0, 0.2);
        else
          for (let i = 0; i < 15; i++) {
            const l = e.cyl(
              0.075,
              0.42,
              i % 3 ? "#d8b98a" : "#c9a575",
              [
                -1.12 + (i % 5) * 0.155 + (Math.floor(i / 5) % 2) * 0.07,
                0.08 + Math.floor(i / 5) * 0.135,
                0.02,
              ],
              0.075,
              6,
            );
            l.rotation.x = Math.PI / 2;
          }
        // His one alert, in the gable where everybody can hear it; the ones that did not make it are by the door.
        const y = 2.04;
        slab(m, arch(0.56, 0.6), 0.03, "#33261f", [0, y + 0.06, z + 0.19]);
        block(m, 0.62, 0.06, 0.12, WOOD_DARK, 0, y + 0.62, z + 0.26);
        hung(m, 0, y + 0.62, z + 0.3, bell(0.42));
        block(m, 1.0, 0.05, 0.3, WOOD, -0.5, 0.3, z + 0.3);
        for (const x of [-0.94, -0.06]) block(m, 0.05, 0.3, 0.26, WOOD_DARK, x, 0, z + 0.3);
        for (const [i, s] of [0.26, 0.2, 0.15].entries())
          hung(m, -0.82 + i * 0.32, 0.35 + s * 1.03, z + 0.3, bell(s, i % 2 ? "#a97b35" : "#c9963e"));
      },
    }),
  "The Cooper's": (h) =>
    timber(h, {
      low: 1.22,
      up: 0.86,
      rise: 1.0,
      roof: TARRED,
      braces: "x",
      sign: -1.32,
      ground: "boards",
      groundColor: "#a8794c",
      door: { x: -0.42, color: h.paint[1], kind: "arch", w: 1.05, h: 1.0 },
      windows: [[0.98, { w: 0.46 }]],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: 0.9 },
      more: (m, z) => {
        // Containers, stacked.
        for (const [x, y] of [
          [0.52, 0],
          [0.94, 0],
          [0.73, 0.35],
        ] as const)
          barrel(m, x, y, z + 0.42, { lie: Math.PI / 2, r: 0.2, h: 0.5, color: y ? "#b98350" : "#a06d3e" });
        barrel(m, 1.32, 0, z + 0.4, { r: 0.17, h: 0.42 });
        for (const [x, r] of [
          [-1.24, 0.2],
          [-1.16, 0.15],
        ] as const) {
          hoop(m, r, 0.018, IRON, [x, 0.78, z + 0.05]);
        }
      },
    }),
  "The Bookbinder's": (h) =>
    timber(h, {
      low: 1.16,
      up: 1.0,
      rise: 1.0,
      roof: BROWN,
      braces: "arch",
      gablet: 0.6,
      beam: "#2f4438",
      sign: 1.32,
      door: { x: -0.9, color: "#8a3f35" },
      windows: [
        [-0.08, { w: 0.5, h: 0.56, bars: [3, 3], lit: LIT }],
        [0.8, { w: 0.7, h: 0.56, bars: [4, 3], lit: LIT }],
      ],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: -0.95 },
      more: (m, z) => {
        const e = endWall(m, -1, z + 0.16);
        framed(e, 2.76, 1.2, 2.12, 1.0, "#2f4438");
        for (const x of [-0.68, 0.0, 0.68]) windowAt(e, x, 1.46, 0.0, { w: 0.34, h: 0.44, sill: false });
        windowAt(e, 0.5, 0.5, 0, { w: 0.44, h: 0.5, shutters: "#2f4438" });
        rose(e, -0.85, 0, 1.8, 5, "#f6f0ea");
        // The bargain table: spines up.
        const y = 0.46;
        block(m, 1.3, 0.05, 0.42, WOOD, 0.55, y, z + 0.46);
        for (const x of [-0.02, 1.12]) block(m, 0.06, y, 0.34, WOOD_DARK, x, 0, z + 0.46);
        const c = ["#b8473b", "#2f6f8c", "#e0b04a", "#4c7a4c", "#6d4a7a", "#d8c9a4"];
        for (let i = 0; i < 13; i++)
          block(
            m,
            0.072,
            0.17 + ((i * 7) % 5) * 0.014,
            0.2,
            c[(i * 5 + (i >> 2)) % 6]!,
            0.0 + i * 0.086,
            y + 0.05,
            z + 0.4,
          );
        for (let i = 0; i < 3; i++)
          block(m, 0.24, 0.05, 0.17, c[i * 2]!, 0.98, y + 0.05 + i * 0.05, z + 0.56).rotation.y = i * 0.3;
        windowAt(m, 0.6, 2.32, z + 0.2, { w: 0.28, h: 0.32, sill: false });
      },
    }),
  "The Friary": (h) =>
    timber(h, {
      low: 1.2,
      up: 0.88,
      rise: 1.12,
      roof: RED,
      braces: "none",
      posts: 9,
      jetty: 0.1,
      sign: 1.32,
      door: { x: 0.0, color: h.paint[1], kind: "arch", w: 0.62, h: 1.0 },
      windows: [
        [-1.02, { round: true, w: 0.3, h: 0.6 }],
        [-0.6, { round: true, w: 0.3, h: 0.6 }],
        [0.6, { round: true, w: 0.3, h: 0.6 }],
        [1.02, { round: true, w: 0.3, h: 0.6 }],
      ],
      upper: [[-1.1], [-0.37], [0.37], [1.1]],
      chimney: { x: 1.15, w: 0.26 },
      more: (m) => {
        // A little turret on the ridge, for the bell that ends the silence.
        const t = m.part([-0.35, 3.1, -1.6]);
        block(t, 0.42, 0.24, 0.42, clad(WHITE, "boards"));
        for (const a of [-1, 1])
          for (const b of [-1, 1]) block(t, 0.06, 0.34, 0.06, h.paint[1], a * 0.17, 0.24, b * 0.17);
        hung(t, 0, 0.56, 0, bell(0.22));
        spike(t, 0.58, 0.62, COPPER, 0, 0.58, 0);
        block(t, 0.03, 0.26, 0.03, GOLD, 0, 1.16, 0);
        block(t, 0.14, 0.03, 0.03, GOLD, 0, 1.3, 0);
      },
    }),
  "The Brewhouse": (h) =>
    timber(h, {
      low: 1.18,
      up: 0.82,
      rise: 1.02,
      roof: TARRED,
      braces: "k",
      ground: "brick",
      groundColor: "#b4654a",
      sign: -1.32,
      door: { x: 0.78, color: h.paint[1], kind: "double", w: 0.8 },
      windows: [[-0.95, { w: 0.4 }]],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: -0.7, w: 0.56, pots: 2, smoke: true },
      more: (m, z) => {
        // The serving hatch with its copper, and two casks tapped; hops over the lot.
        const p = m.part([-0.2, 0, z]);
        lit(p.plane(0.72, 0.56, "#4a372a", [0, 0.82, 0.012]), "#ffb75e");
        block(p, 0.92, 0.07, 0.34, clad(WOOD, "boards"), 0, 0.46, 0.16);
        const k = p.part([0.12, 0.53, 0.12]);
        k.cyl(0.17, 0.2, "#c8743c", [0, 0, 0], 0.17, 10);
        k.cyl(0.17, 0.12, "#d98a4e", [0, 0.2, 0], 0.04, 10);
        for (const x of [-0.3, -0.16]) p.cyl(0.05, 0.1, "#f3e4b4", [x, 0.53, 0.2], 0.05, 8);
        for (const [x, s] of [
          [-0.62, 1],
          [-0.24, 1],
        ] as const)
          barrel(m, x + 0.24, 0, z + 0.42, { r: 0.18 * s, h: 0.42 });
        for (let i = 0; i < 17; i++)
          bead(
            m,
            0.075 + (i % 3) * 0.015,
            i % 3 ? "#7fa84a" : "#b4cc72",
            -1.38 + i * 0.165,
            1.05 + Math.sin(i * 1.4) * 0.05,
            z + 0.13,
          ).rotation.set(i, i * 2, 0);
      },
    }),
  "The Scriptorium": (h) =>
    timber(h, {
      low: 1.18,
      up: 1.0,
      rise: 1.08,
      roof: ORANGE,
      braces: "none",
      beam: h.paint[1],
      sign: 1.32,
      door: { x: 0.92, color: h.paint[1], kind: "arch", w: 0.56, h: 0.98 },
      windows: [
        [-0.9, { round: true, w: 0.42, h: 0.62 }],
        [-0.1, { round: true, w: 0.42, h: 0.62 }],
      ],
      // North light would do; they took all of the south.
      upper: [[0, { w: 2.3, h: 0.5, bars: [9, 2], lit: LIT }]],
      dormers: [-0.7, 0.7],
      chimney: { x: 0.0, w: 0.28 },
      more: (m, z) => {
        const s = m.part([-0.5, 0, z + 0.36], 0.2);
        block(s, 0.5, 0.05, 0.34, WOOD, 0, 0.5, 0).rotation.x = 0.35;
        for (const x of [-0.2, 0.2]) block(s, 0.05, 0.5, 0.05, WOOD_DARK, x, 0, 0);
        const page = s.part([0, 0.57, 0.02]);
        page.rotation.x = 0.35;
        block(page, 0.34, 0.02, 0.24, "#fbf3dc");
        block(page, 0.09, 0.024, 0.09, "#c8453b", -0.1, 0, -0.05);
      },
    }),
  "The Herb House": (h) =>
    timber(h, {
      low: 1.12,
      up: 0.86,
      rise: 1.0,
      roof: BRICKY,
      braces: "x",
      gablet: -0.6,
      sign: 1.32,
      door: { x: -0.6, color: "#7f9a6a", kind: "half" },
      windows: [
        [0.2, { box: 11 }],
        [0.95, { box: 12 }],
      ],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: 0.8 },
      more: (m, z) => {
        const e = endWall(m, 1, z + 0.16);
        framed(e, 2.76, 1.16, 1.94, 1.0, h.paint[1]);
        for (const x of [-0.68, 0.68]) windowAt(e, x, 1.4, 0.0, { w: 0.34, h: 0.36, sill: false });
        windowAt(e, -0.1, 0.46, 0, { w: 0.44, h: 0.5, box: 13 });
        rose(e, 0.98, 0, 1.9, 7);
        // Two skeps on a shelf: the bees do their own deployments.
        block(e, 0.92, 0.05, 0.36, WOOD, -0.92, 0.3, 0.22);
        for (const x of [-1.3, -0.54]) block(e, 0.05, 0.3, 0.3, WOOD_DARK, x, 0, 0.22);
        for (const x of [-1.14, -0.7]) {
          e.cyl(0.19, 0.16, "#d6b067", [x, 0.35, 0.22], 0.19, 10);
          e.cyl(0.19, 0.17, "#caa259", [x, 0.51, 0.22], 0.06, 10);
          block(e, 0.08, 0.06, 0.02, "#3a2a1c", x, 0.36, 0.41);
        }
        // Tokens, dried in bundles.
        line(m, -0.2, 1.42, 1.08, z + 0.17, 6, (x, y, i) => {
          const c = ["#8a9a5a", "#a88fc0", "#c9b25a", "#6f8f5f"][i % 4]!;
          spike(m, 0.13, 0.2, c, x, y - 0.2, z + 0.17, 5, 0.03);
          block(m, 0.04, 0.07, 0.04, "#b98a56", x, y - 0.04, z + 0.17);
        });
        for (const [x, c] of [
          [-1.26, "#a88fc0"],
          [-1.0, "#6f9f55"],
          [0.58, "#7faa5c"],
        ] as const) {
          m.cyl(0.1, 0.17, "#b8674a", [x, 0, z + 0.3], 0.13, 8);
          for (const [a, b] of [
            [0, 0],
            [0.07, 0.04],
            [-0.06, 0.05],
            [0.02, -0.06],
          ] as const)
            bead(m, 0.085, c, x + a, 0.24 + Math.abs(a), z + 0.3 + b);
        }
        windowAt(m, -0.6, 2.12, z + 0.2, { w: 0.28, h: 0.32, sill: false });
      },
    }),
  "The Net Maker's": (h) =>
    timber(h, {
      low: 1.16,
      up: 0.88,
      rise: 1.0,
      roof: MOSSY,
      braces: "k",
      ground: "boards",
      groundColor: "#5f86a0",
      sign: -1.32,
      door: { x: -0.85, color: "#f0e6cf" },
      windows: [[0.7, { w: 0.6, bars: [3, 2] }]],
      upper: [[-1.02], [-0.34], [0.34], [1.02]],
      chimney: { x: 0.95 },
      more: (m, z) => {
        // Layer upon layer, over a rail to dry, with its floats.
        const net = netting();
        const p = m.part([0.45, 0, z + 0.5]);
        block(p, 1.7, 0.06, 0.06, WOOD_DARK, 0, 0.74, 0);
        for (const s of [-1, 1]) block(p, 0.07, 0.8, 0.07, WOOD_DARK, s * 0.8, 0, 0);
        const drape = (x: number, w: number, low: number, zz: number) =>
          faces(
            p,
            [
              [
                [x - w / 2, low, zz + 0.1],
                [x + w / 2, low + 0.06, zz + 0.12],
                [x + w / 2, 0.8, zz],
                [x - w / 2, 0.8, zz],
              ],
            ],
            net,
          );
        drape(-0.36, 0.74, 0.12, 0.05);
        drape(0.32, 0.7, 0.26, 0.05);
        for (let i = 0; i < 6; i++)
          bead(p, 0.065, i % 2 ? "#f2ead4" : "#e2703a", -0.72 + i * 0.27, 0.16 + (i > 2 ? 0.14 : 0), 0.2);
        const oar = m.part([-1.36, 0, z + 0.1]);
        oar.rotation.z = -0.08;
        block(oar, 0.04, 1.5, 0.04, "#c99a62");
        block(oar, 0.12, 0.4, 0.03, "#b8473b", 0, 1.1, 0);
      },
    }),

  "The Toll House": (h) =>
    gable(h, {
      floors: [1.2, 0.9, 0.82],
      rise: 1.36,
      top: "steps",
      steps: 4,
      brick: true,
      trim: WHITE,
      roof: BROWN,
      bands: true,
      anchors: true,
      sign: -1.32,
      door: { x: 0.7, color: "#2f4a5c", kind: "arch", w: 0.62, h: 1.02 },
      windows: [[[-0.35], [-1.0]], [[-0.9], [0], [0.9]], [[-0.9], [0], [0.9]], [[0]]],
      more: (m, z) => {
        lettering(m, "TOLD", 0.8, 0.24, [-0.66, 1.3, z + 0.045], "#f7f2e4", "#7a2f25", false);
      },
    }),
  "The Pilot's": (h) =>
    gable(h, {
      floors: [1.18, 0.92, 0.82],
      rise: 1.4,
      top: "spout",
      trim: WHITE,
      roof: RED,
      bands: false,
      sign: 1.32,
      door: { x: -0.86, color: "#f2ead4", steps: 2 },
      windows: [
        [[0.02], [0.86]],
        [
          [-0.9, { shutters: WHITE }],
          [0, { shutters: WHITE }],
          [0.9, { shutters: WHITE }],
        ],
        [[-0.9], [0], [0.9]],
        [[0, { round: true, w: 0.44, h: 0.56 }]],
      ],
      more: (m, z) => {
        // A mast on the gable with its signal flags, and a ship for a weathercock.
        const p = m.part([0, 4.34, z - 0.08]);
        block(p, 0.045, 0.95, 0.045, WOOD_DARK);
        block(p, 0.5, 0.035, 0.035, WOOD_DARK, 0, 0.5, 0);
        slab(
          p,
          [
            [-0.24, 0],
            [0.18, 0],
            [0.26, 0.1],
            [-0.28, 0.1],
          ],
          0.03,
          GOLD,
          [0, 0.95, -0.015],
        );
        slab(
          p,
          [
            [-0.02, 0.1],
            [0.2, 0.12],
            [-0.02, 0.42],
          ],
          0.02,
          GOLD,
          [0, 0.95, -0.01],
        );
        for (const [c, x, y] of [
          ["#e0453a", 0.2, 0.32],
          ["#f2c93a", -0.2, 0.32],
          ["#3b6fb0", -0.2, 0.14],
        ] as const)
          block(p, 0.2, 0.15, 0.015, c, x, y, 0);
        const ring = hoop(m, 0.17, 0.05, WHITE, [0.44, 0.86, z + 0.06]);
        ring.rotation.z = 0.4;
        for (let i = 0; i < 4; i++)
          block(
            m,
            0.07,
            0.11,
            0.11,
            "#d8432f",
            0.44 + Math.cos(i * 1.57 + 0.4) * 0.17,
            0.86 - 0.055 + Math.sin(i * 1.57 + 0.4) * 0.17,
            z + 0.06,
          ).rotation.z = i * 1.57 + 0.4;
      },
    }),
  "The Customs House": (h) =>
    gable(h, {
      floors: [1.3, 0.9, 0.8],
      rise: 1.45,
      top: "crow",
      steps: 6,
      brick: true,
      trim: "#e9dcc0",
      roof: BRICKY,
      bands: true,
      sign: -1.32,
      door: { x: 0, color: "#3a5a4c", kind: "arch", w: 0.92, h: 1.12 },
      windows: [
        [
          [-0.98, { round: true }],
          [0.98, { round: true }],
        ],
        [
          [-0.98, { round: true }],
          [-0.33, { round: true }],
          [0.33, { round: true }],
          [0.98, { round: true }],
        ],
        [
          [-0.98, { w: 0.3 }],
          [-0.33, { w: 0.3 }],
          [0.33, { w: 0.3 }],
          [0.98, { w: 0.3 }],
        ],
        [
          [-0.3, { round: true, w: 0.28 }],
          [0.3, { round: true, w: 0.28 }],
        ],
      ],
      more: (m, z) => {
        // What the water side sees: blind arches, and the day's rates on a board.
        const e = endWall(m, -1, z);
        for (const x of [-0.82, 0.02, 0.86]) {
          windowAt(e, x, 0.56, 0.01, { round: true, w: 0.42, h: 0.7, bars: [2, 3], frame: "#e9dcc0" });
          windowAt(e, x, 1.6, 0.01, { round: true, w: 0.38, h: 0.52, frame: "#e9dcc0" });
        }
        for (const x of [-0.82, 0.02, 0.86])
          windowAt(e, x, 2.38, 0.01, { w: 0.32, h: 0.38, frame: "#e9dcc0" });
        for (const y of [1.3, 2.2]) block(e, 2.62, 0.08, 0.04, clad("#e9dcc0", "stone"), 0, y, 0.01);
        lettering(m, "TOLDBOD", 1.1, 0.2, [0, 1.32, z + 0.05], "#e9dcc0", "#5a2a24", false);
        // The king's crown over the attic windows, and somebody's whole life in crates.
        const c = m.part([0, 3.86, z + 0.02]);
        for (const [x, y] of [
          [-0.13, 0.12],
          [0, 0.18],
          [0.13, 0.12],
        ] as const)
          spike(c, 0.12, y, GOLD, x, 0.07, 0.03);
        block(c, 0.36, 0.08, 0.06, GOLD, 0, 0, 0.03);
        crate(m, 0.86, 0, z + 0.44, 0.44, 0.2);
        crate(m, 1.26, 0, z + 0.34, 0.32, -0.3, "#a87a4a");
        crate(m, 0.9, 0.36, z + 0.42, 0.3, 0.6, "#c99a62");
      },
    }),
  "The Yellow Merchant": (h) =>
    gable(h, {
      floors: [1.26, 0.96, 0.8],
      rise: 1.36,
      top: "neck",
      trim: WHITE,
      roof: TARRED,
      bands: true,
      sign: -1.32,
      door: { x: 0, color: "#7a3527", kind: "double", w: 0.72, steps: 3 },
      windows: [
        [
          [-0.95, { h: 0.62 }],
          [0.95, { h: 0.62 }],
        ],
        [[-0.9], [0, { h: 0.62 }], [0.9]],
        [[-0.9], [0], [0.9]],
        [[0, { round: true, w: 0.4, h: 0.56 }]],
      ],
      more: (m, z) => {
        // He had it gilded.
        m.ball(0.15, GOLD, [0, 4.56, z - 0.08], [1, 1, 1], 10);
        for (const s of [-1, 1]) m.ball(0.11, GOLD, [s * 1.36, 3.28, z - 0.08], [1, 1, 1], 8);
        for (const x of [-1.34, 1.34]) block(m, 0.16, 2.84, 0.05, WHITE, x, 0.2, z + 0.015);
        block(m, 1.0, 0.09, 0.2, WHITE, 0, 1.3, z + 0.08);
      },
    }),
  "The Red Warehouse": (h) =>
    gable(h, {
      floors: [1.22, 0.94, 0.86],
      rise: 1.5,
      top: "spout",
      brick: true,
      trim: h.paint[1],
      roof: BRICKY,
      bands: false,
      anchors: true,
      sign: 1.32,
      door: { x: 0, color: "#4f6b58", kind: "arch", w: 1.0, h: 1.02, steps: 1 },
      windows: [
        [
          [-1.0, { w: 0.3 }],
          [1.0, { w: 0.3 }],
        ],
        [
          [-1.0, { w: 0.3 }],
          [1.0, { w: 0.3 }],
        ],
        [
          [-1.0, { w: 0.3 }],
          [1.0, { w: 0.3 }],
        ],
        [],
      ],
      more: (m, z) => {
        // A door on every floor and a crate that has been on its way up since.
        hatch(m, 1.34, z, "#4f6b58");
        hatch(m, 2.28, z, "#4f6b58", true);
        hatch(m, 3.14, z, "#4f6b58");
        hoist(m, 4.1, z, 2.0, (l) => {
          crate(l, 0, -0.44, 0, 0.42, 0.5);
          for (const s of [-1, 1])
            block(l, 0.5, 0.014, 0.014, "#cdb68a", 0, -0.09, 0).rotation.y = 0.5 + s * 0.78;
        });
        lettering(m, "1742", 0.56, 0.17, [0, 3.99, z + 0.045], "#a8483a", "#f1e6d0", false);
      },
    }),
  "The Captain's": (h) =>
    gable(h, {
      floors: [1.24, 0.92, 0.82],
      rise: 1.2,
      top: "steps",
      steps: 3,
      trim: h.paint[1],
      roof: SLATE,
      bands: true,
      sign: 1.32,
      door: { x: -0.88, color: "#e0b04a", kind: "plank", steps: 3 },
      windows: [
        [[0], [0.88]],
        [
          [-0.88, { shutters: h.paint[1] }],
          [0.0, { shutters: h.paint[1] }],
          [0.88, { shutters: h.paint[1] }],
        ],
        [[-0.88], [0], [0.88]],
        [[0, { w: 0.44, h: 0.44, bars: [3, 3] }]],
      ],
      more: (m, z) => {
        // His anchor, up against the wall where he can see it, and a glass at the attic window.
        const a = m.part([1.08, 0.05, z + 0.24]);
        a.rotation.set(-0.16, 0, 0.12);
        block(a, 0.07, 0.86, 0.07, IRON);
        block(a, 0.4, 0.06, 0.06, WOOD_DARK, 0, 0.68, 0);
        const arc = hoop(a, 0.28, 0.04, IRON, [0, 0.3, 0], Math.PI);
        arc.rotation.z = Math.PI;
        hoop(a, 0.07, 0.022, IRON, [0, 0.93, 0]);
        const t = m.part([0.1, 3.36, z + 0.1]);
        t.rotation.set(1.2, 0.5, 0);
        t.cyl(0.035, 0.42, "#c9963e", [0, 0, 0], 0.055, 8);
      },
    }),
  "The Chandler's": (h) =>
    gable(h, {
      floors: [1.26, 0.92, 0.76],
      rise: 1.3,
      top: "round",
      trim: "#d9caa6",
      roof: RED,
      bands: false,
      sign: 1.32,
      door: { x: 0.86, color: h.paint[1], kind: "half", steps: 2 },
      windows: [
        [
          [-0.95, { w: 0.5, bars: [3, 3] }],
          [-0.12, { w: 0.5, bars: [3, 3] }],
        ],
        [
          [-0.9, { shutters: h.paint[1] }],
          [0, { shutters: h.paint[1] }],
          [0.9, { shutters: h.paint[1] }],
        ],
        [[-0.9], [0], [0.9]],
        [[0, { round: true, w: 0.5, h: 0.6 }]],
      ],
      more: (m, z) => {
        // Lanterns on a rail, all of them lit so nobody has to guess what he sells.
        block(m, 1.7, 0.035, 0.035, IRON, -0.5, 1.28, z + 0.24);
        for (const x of [-1.3, 0.3]) block(m, 0.03, 0.03, 0.24, IRON, x, 1.28, z + 0.12);
        ["#f6d98a", "#e2574a", "#f6d98a", "#4fae7a", "#f6d98a"].forEach((c, i) => {
          const x = -1.2 + i * 0.36;
          const low = i % 2 ? 0.06 : 0;
          lit(
            block(m, 0.17, 0.2, 0.17, c, x, 0.98 - low, z + 0.24),
            i % 2 ? c : "#ffdf96",
            i === 2 ? 2.2 : 0,
            3.6,
          );
          spike(m, 0.25, 0.11, IRON, x, 1.18 - low, z + 0.24);
        });
        for (const [x, y, r] of [
          [-1.24, 0.05, 0.2],
          [-1.24, 0.13, 0.17],
          [-0.74, 0.05, 0.17],
        ] as const) {
          const coil = hoop(m, r, 0.05, "#c9ab74", [x, y, z + 0.42]);
          coil.rotation.x = Math.PI / 2;
        }
      },
    }),
  "The Spice Trader": (h) =>
    gable(h, {
      floors: [1.28, 0.92, 0.78],
      rise: 1.42,
      top: "neck",
      trim: h.paint[1],
      roof: ORANGE,
      bands: true,
      sign: -1.32,
      door: { x: 0.9, color: "#8c4a2c", steps: 2 },
      windows: [
        [[-0.42, { w: 1.2, h: 0.62, bars: [4, 2], lit: LIT }]],
        [[-0.9], [0], [0.9]],
        [[-0.9], [0], [0.9]],
        [[0, { round: true, w: 0.36, h: 0.54 }]],
      ],
      more: (m, z) => {
        // Turmeric, chilli, pepper, saffron, matcha: a mountain range under an awning.
        const a = m.part([-0.42, 1.34, z]);
        for (let i = 0; i < 7; i++) {
          const s = a.part([-0.72 + i * 0.24, 0, 0]);
          s.rotation.x = 0.42;
          block(s, 0.24, 0.025, 0.66, i % 2 ? WHITE : "#d9772e", 0, 0, 0.33);
          block(s, 0.24, 0.1, 0.02, i % 2 ? WHITE : "#d9772e", 0, -0.1, 0.65);
        }
        for (const [i, c] of ["#e3a21f", "#c23a26", "#5b4336", "#e8702a", "#8fae4a"].entries())
          sack(m, -1.14 + i * 0.36, z + 0.42 + (i % 2) * 0.05, c, 0.155);
      },
    }),
  "The Widow's House": (h) =>
    gable(h, {
      floors: [1.2, 0.88, 0.76],
      rise: 1.22,
      top: "round",
      trim: WHITE,
      roof: BROWN,
      bands: false,
      sign: 1.32,
      door: { x: 0, color: "#5d8a86", steps: 2 },
      windows: [
        [
          [-0.92, { box: 21, curtains: "#fff8ec" }],
          [0.92, { box: 22, curtains: "#fff8ec" }],
        ],
        [
          [-0.92, { box: 23, curtains: "#fff8ec" }],
          [0, { box: 24, curtains: "#fff8ec" }],
          [0.92, { box: 25, curtains: "#fff8ec" }],
        ],
        [
          [-0.92, { curtains: "#fff8ec", lit: LIT }],
          [0, { curtains: "#fff8ec" }],
          [0.92, { curtains: "#fff8ec" }],
        ],
        [[0, { round: true, w: 0.42, h: 0.52 }]],
      ],
      more: (m, z) => {
        // The wall she rents out. It has been fading since the last hype.
        const e = endWall(m, 1, z);
        const ad = picture("ad", 320, 256, (g) => {
          g.fillStyle = "#d9977c";
          g.fillRect(0, 0, 320, 256);
          g.fillStyle = "#3f5f5a";
          g.fillRect(10, 10, 300, 236);
          g.strokeStyle = "#efdcb4";
          g.lineWidth = 5;
          g.strokeRect(20, 20, 280, 216);
          g.fillStyle = "#f3e2ba";
          g.textAlign = "center";
          g.font = "700 34px Georgia, serif";
          g.fillText("Drik mere", 160, 66);
          g.font = "900 78px Georgia, serif";
          g.fillText("KAFFE", 160, 142, 260);
          g.font = "italic 700 27px Georgia, serif";
          g.fillText("Det er en investering", 160, 186, 260);
          g.font = "700 20px Georgia, serif";
          g.fillText("· anno 1951 ·", 160, 220);
          // Rain and sun have had it.
          const rnd = seeded(5);
          g.fillStyle = "rgba(217,151,124,0.5)";
          for (let i = 0; i < 260; i++) g.fillRect(rnd() * 320, rnd() * 256, 2 + rnd() * 9, 1 + rnd() * 3);
        });
        e.plane(2.0, 1.6, ad, [-0.12, 1.92, 0.012]);
        for (const x of [-0.75, 0.62])
          windowAt(e, x, 0.48, 0, { w: 0.4, h: 0.5, box: 30 + Math.round(x * 3), curtains: "#fff8ec" });
        rose(e, 1.12, 0, 2.2, 11, "#a8306a");
      },
    }),
};

/** The house as it stands: `h` is its place in `TOWNHOUSES`. */
export function townhouse(h: Townhouse): Model {
  whoIsHome([...h.name].reduce((a, c) => a * 31 + c.charCodeAt(0), 7));
  const build = HOUSES[h.name];
  if (!build) throw new Error(`nobody has built ${h.name}`);
  const m = build(h);
  m.name = `townhouse:${h.name}`;
  return m;
}
