/**
 * The hanging signs of the old terraces: a board on an iron arm with a picture of the trade that named the house,
 * so a street can be read without a word of it.
 */
import { type Model, tint, type V3 } from "../kit/kit.ts";
import { block, GOLD, IRON, picture } from "./oldtown3d-kit.ts";

type G = CanvasRenderingContext2D;
type Pictogram =
  | "press"
  | "loom"
  | "clock"
  | "mortar"
  | "bell"
  | "barrier"
  | "barrel"
  | "book"
  | "chat"
  | "tankard"
  | "quill"
  | "leaf"
  | "key"
  | "wheel"
  | "fish"
  | "scales"
  | "coin"
  | "crate"
  | "anchor"
  | "lantern"
  | "pepper"
  | "teapot";

/** A word in a house's name, and the picture that goes with it. */
const TRADES: readonly (readonly [string, Pictogram])[] = [
  ["Printer", "press"],
  ["Weaver", "loom"],
  ["Clockmaker", "clock"],
  ["Apothecary", "mortar"],
  ["Bell", "bell"],
  ["Toll", "barrier"],
  ["Cooper", "barrel"],
  ["Bookbinder", "book"],
  ["Friary", "chat"],
  ["Brewhouse", "tankard"],
  ["Scriptorium", "quill"],
  ["Herb", "leaf"],
  ["Gatekeeper", "key"],
  ["Pilot", "wheel"],
  ["Net", "fish"],
  ["Customs", "scales"],
  ["Yellow", "coin"],
  ["Warehouse", "crate"],
  ["Captain", "anchor"],
  ["Chandler", "lantern"],
  ["Spice", "pepper"],
  ["Widow", "teapot"],
];

const pictogramFor = (name: string): Pictogram => TRADES.find(([word]) => name.includes(word))?.[1] ?? "key";

const circle = (g: G, x: number, y: number, r: number, fill = true): void => {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  if (fill) g.fill();
  else g.stroke();
};
const poly = (g: G, pts: readonly (readonly [number, number])[], fill = true): void => {
  g.beginPath();
  for (const [i, [x, y]] of pts.entries())
    if (i) g.lineTo(x, y);
    else g.moveTo(x, y);
  if (fill) {
    g.closePath();
    g.fill();
  } else g.stroke();
};

/** Each drawn in gold on a dark board 96 texels square, thick enough to read from across a street. */
const DRAW: Record<Pictogram, (g: G) => void> = {
  press: (g) => {
    g.fillRect(22, 22, 52, 10);
    g.fillRect(43, 30, 10, 20);
    g.fillRect(28, 48, 40, 9);
    g.fillRect(24, 66, 48, 10);
  },
  loom: (g) => {
    poly(
      g,
      [
        [24, 20],
        [24, 76],
        [72, 76],
        [72, 20],
      ],
      false,
    );
    for (let x = 34; x <= 62; x += 9)
      poly(
        g,
        [
          [x, 20],
          [x, 76],
        ],
        false,
      );
    g.fillRect(20, 46, 56, 10);
  },
  clock: (g) => {
    circle(g, 48, 48, 30, false);
    poly(
      g,
      [
        [48, 28],
        [48, 48],
        [64, 56],
      ],
      false,
    );
    circle(g, 48, 48, 5);
  },
  mortar: (g) => {
    poly(g, [
      [22, 46],
      [74, 46],
      [66, 70],
      [30, 70],
    ]);
    g.fillRect(34, 70, 28, 8);
    g.lineWidth = 10;
    poly(
      g,
      [
        [50, 44],
        [70, 18],
      ],
      false,
    );
  },
  bell: (g) => {
    g.beginPath();
    g.moveTo(22, 68);
    g.quadraticCurveTo(34, 60, 34, 42);
    g.quadraticCurveTo(36, 22, 48, 22);
    g.quadraticCurveTo(60, 22, 62, 42);
    g.quadraticCurveTo(62, 60, 74, 68);
    g.fill();
    circle(g, 48, 75, 7);
  },
  barrier: (g) => {
    g.fillRect(22, 36, 10, 42);
    g.save();
    g.translate(28, 42);
    g.rotate(-0.35);
    g.fillRect(0, -6, 52, 11);
    g.restore();
    circle(g, 58, 66, 11);
  },
  barrel: (g) => {
    g.beginPath();
    g.moveTo(32, 20);
    g.lineTo(64, 20);
    g.quadraticCurveTo(80, 48, 64, 76);
    g.lineTo(32, 76);
    g.quadraticCurveTo(16, 48, 32, 20);
    g.fill();
    g.fillStyle = "#3a2a1c";
    g.fillRect(22, 34, 52, 6);
    g.fillRect(22, 57, 52, 6);
  },
  book: (g) => {
    poly(g, [
      [48, 30],
      [20, 22],
      [20, 68],
      [48, 76],
    ]);
    poly(g, [
      [50, 30],
      [76, 22],
      [76, 68],
      [50, 76],
    ]);
  },
  chat: (g) => {
    g.beginPath();
    g.roundRect(18, 24, 60, 38, 14);
    g.fill();
    poly(g, [
      [30, 56],
      [30, 78],
      [50, 58],
    ]);
    g.fillStyle = "#3a2a1c";
    for (const x of [34, 48, 62]) circle(g, x, 43, 4.5);
  },
  tankard: (g) => {
    g.fillRect(28, 36, 34, 40);
    g.lineWidth = 7;
    circle(g, 64, 54, 12, false);
    for (const [x, y] of [
      [32, 34],
      [45, 29],
      [58, 34],
    ] as const)
      circle(g, x, y, 9);
  },
  quill: (g) => {
    poly(g, [
      [76, 16],
      [52, 24],
      [38, 46],
      [36, 62],
      [56, 54],
      [72, 36],
    ]);
    poly(
      g,
      [
        [60, 34],
        [24, 78],
      ],
      false,
    );
  },
  leaf: (g) => {
    g.beginPath();
    g.moveTo(26, 72);
    g.quadraticCurveTo(20, 24, 74, 20);
    g.quadraticCurveTo(76, 70, 26, 72);
    g.fill();
    g.strokeStyle = "#3a2a1c";
    g.lineWidth = 4;
    poly(
      g,
      [
        [24, 76],
        [62, 34],
      ],
      false,
    );
  },
  key: (g) => {
    g.lineWidth = 9;
    circle(g, 32, 48, 13, false);
    g.fillRect(44, 44, 36, 9);
    g.fillRect(64, 52, 7, 14);
    g.fillRect(74, 52, 6, 10);
  },
  wheel: (g) => {
    circle(g, 48, 48, 22, false);
    circle(g, 48, 48, 7);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      poly(
        g,
        [
          [48, 48],
          [48 + Math.cos(a) * 34, 48 + Math.sin(a) * 34],
        ],
        false,
      );
    }
  },
  fish: (g) => {
    g.beginPath();
    g.ellipse(42, 48, 27, 17, 0, 0, Math.PI * 2);
    g.fill();
    poly(g, [
      [62, 48],
      [82, 30],
      [82, 66],
    ]);
    g.fillStyle = "#3a2a1c";
    circle(g, 28, 44, 4);
  },
  scales: (g) => {
    g.fillRect(45, 20, 6, 56);
    g.fillRect(32, 72, 32, 7);
    g.fillRect(20, 28, 56, 6);
    for (const x of [22, 74]) {
      poly(
        g,
        [
          [x, 32],
          [x - 12, 54],
          [x + 12, 54],
        ],
        false,
      );
      poly(g, [
        [x - 14, 54],
        [x + 14, 54],
        [x, 64],
      ]);
    }
  },
  coin: (g) => {
    circle(g, 48, 48, 29);
    g.fillStyle = "#3a2a1c";
    g.font = "900 36px Georgia, serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("T", 48, 50);
  },
  crate: (g) => {
    poly(
      g,
      [
        [22, 28],
        [74, 28],
        [74, 74],
        [22, 74],
      ],
      false,
    );
    poly(
      g,
      [
        [22, 28],
        [74, 74],
      ],
      false,
    );
    poly(
      g,
      [
        [74, 28],
        [22, 74],
      ],
      false,
    );
  },
  anchor: (g) => {
    g.lineWidth = 8;
    circle(g, 48, 22, 8, false);
    poly(
      g,
      [
        [48, 30],
        [48, 76],
      ],
      false,
    );
    poly(
      g,
      [
        [34, 40],
        [62, 40],
      ],
      false,
    );
    g.beginPath();
    g.arc(48, 50, 27, 0.25, Math.PI - 0.25);
    g.stroke();
  },
  lantern: (g) => {
    poly(g, [
      [48, 16],
      [68, 32],
      [28, 32],
    ]);
    poly(
      g,
      [
        [32, 34],
        [64, 34],
        [60, 72],
        [36, 72],
      ],
      false,
    );
    g.fillRect(30, 72, 36, 7);
    g.beginPath();
    g.ellipse(48, 56, 7, 12, 0, 0, Math.PI * 2);
    g.fill();
  },
  pepper: (g) => {
    g.beginPath();
    g.moveTo(34, 28);
    g.quadraticCurveTo(80, 30, 68, 58);
    g.quadraticCurveTo(58, 78, 24, 78);
    g.quadraticCurveTo(54, 60, 34, 28);
    g.fill();
    poly(
      g,
      [
        [44, 30],
        [40, 16],
      ],
      false,
    );
  },
  teapot: (g) => {
    g.beginPath();
    g.ellipse(46, 54, 22, 19, 0, 0, Math.PI * 2);
    g.fill();
    poly(g, [
      [62, 52],
      [82, 34],
      [74, 60],
    ]);
    circle(g, 46, 30, 6);
    g.lineWidth = 7;
    circle(g, 22, 52, 9, false);
  },
};

/**
 * The sign of the trade on an iron arm out of the wall at `at` (x, the arm's height, the wall's z), its board
 * across the wall so it is read from along the street.
 */
export function hangingSign(m: Model, name: string, at: V3, colour: string): void {
  const [x, y, z] = at;
  const kind = pictogramFor(name);
  const board = tint(colour, -0.35);
  block(m, 0.035, 0.035, 0.62, IRON, x, y, z + 0.31);
  block(m, 0.025, 0.22, 0.025, IRON, x, y - 0.19, z + 0.02);
  for (const d of [0.16, 0.5]) block(m, 0.012, 0.07, 0.012, IRON, x, y - 0.06, z + d);
  block(m, 0.05, 0.5, 0.5, GOLD, x, y - 0.56, z + 0.33);
  const paint = picture(`sign:${kind}:${board}`, 96, 96, (g) => {
    g.fillStyle = board;
    g.fillRect(0, 0, 96, 96);
    g.translate(48, 48);
    g.scale(1.12, 1.12);
    g.translate(-48, -48);
    g.fillStyle = g.strokeStyle = "#ffdf8e";
    g.lineWidth = 7;
    g.lineCap = g.lineJoin = "round";
    DRAW[kind](g);
  });
  for (const s of [-1, 1]) {
    m.plane(0.45, 0.45, paint, [x + s * 0.028, y - 0.31, z + 0.33]).rotation.y = (s * Math.PI) / 2;
  }
}
