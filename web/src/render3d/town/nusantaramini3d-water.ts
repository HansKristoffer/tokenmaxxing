/**
 * Nusantara Mini's lake with the islands in it, the bridges over it, and the rice. The islands and the rice are in the
 * quarter's own tiles: (0, 0) is its north-west corner. The water itself is the town's.
 */
import * as THREE from "three";
import {
  BAMBOO,
  BAMBOO_DARK,
  boards,
  brick,
  clad,
  facets,
  isLean,
  Kit,
  lit,
  mesh,
  painted,
  pattern,
  pole,
  seeded,
  stone,
  TEAK,
  TEAK_DARK,
  TEAK_LIGHT,
  tint,
  toon,
  type V3,
} from "./nusantaramini3d-kit.ts";
import { WATER_LEVEL } from "./terrain3d.ts";

type P2 = readonly [number, number];

// MARK: The islands

// biome-ignore format: a coast reads best on one line
/** Coasts, roughly, in degrees east and north. West of the Wallace Line, and east of it. */
const WEST: P2[][] = [
  // Sumatra, Java, Bali, Borneo.
  [
    [95.2, 5.6],
    [97.5, 5.3],
    [98.8, 3.8],
    [100.5, 2.5],
    [102, 1.6],
    [103.4, 0.4],
    [103.8, -1],
    [105.4, -2.2],
    [106.1, -3.4],
    [105.9, -5.8],
    [104.5, -5.9],
    [102.6, -4.2],
    [101, -2.6],
    [100.2, -0.8],
    [98.8, 0.6],
    [98.4, 1.9],
    [96.8, 3.4],
    [95.2, 4.9],
  ],
  [
    [105.1, -6.9],
    [106.2, -5.8],
    [108.4, -6.4],
    [110.4, -6.8],
    [111, -6.2],
    [112.7, -6.7],
    [114.5, -7.6],
    [114.6, -8.8],
    [112.4, -8.5],
    [110, -8.1],
    [107.5, -7.7],
  ],
  [
    [114.75, -8],
    [115.6, -8],
    [116, -8.5],
    [115.3, -9],
  ],
  [
    [109, 1.7],
    [109.1, 0],
    [110, -1.6],
    [110.2, -3],
    [111.8, -3.5],
    [113, -3.3],
    [114.6, -4.3],
    [116.1, -3.6],
    [116.5, -1.6],
    [117.6, 0.2],
    [118.9, 0.9],
    [117.9, 2.4],
    [117.7, 3.6],
    [119, 4.9],
    [117.4, 6.4],
    [116.6, 6.6],
    [115.3, 5.2],
    [113.4, 3.6],
    [111.4, 2.5],
    [110, 1.9],
  ],
];
// biome-ignore format: a coast reads best on one line
const EAST: P2[][] = [
  // Sulawesi, Halmahera, Seram, Buru, and Papua, which runs ashore where its other half goes on.
  [
    [119.4, -5.7],
    [120.5, -5.6],
    [120.5, -3.2],
    [121.3, -3],
    [121.7, -4.5],
    [122.9, -4.8],
    [122.7, -3.4],
    [121.9, -2.2],
    [122.6, -1.5],
    [123.5, -0.9],
    [121.7, -0.7],
    [120.9, -1.1],
    [120.5, 0.2],
    [122, 0.3],
    [124.4, 0.2],
    [125.3, 1.6],
    [124.2, 1.4],
    [121, 1.4],
    [119.9, 0.9],
    [119.5, -1],
    [118.8, -2.9],
  ],
  [
    [127.4, -0.3],
    [127.5, 1.9],
    [128.2, 2.2],
    [128.1, 1.1],
    [129, 1.4],
    [128.4, 0.4],
    [128.6, -0.8],
  ],
  [
    [127.9, -3.2],
    [129.4, -2.6],
    [131, -3.3],
    [130.6, -3.8],
    [128, -3.6],
  ],
  [
    [126, -3.2],
    [126.9, -3],
    [127.1, -3.7],
    [126.2, -3.8],
  ],
  [
    [130.9, -0.8],
    [132.6, -0.2],
    [134.2, -0.8],
    [134.3, -2.6],
    [135.1, -3.3],
    [136.6, -2.1],
    [137.9, -1.3],
    [139.7, -2.2],
    [142.8, -2.8],
    [142.8, -9.2],
    [141, -9.2],
    [138.9, -8.3],
    [138.2, -7],
    [138, -5.7],
    [135.4, -4.5],
    [132.8, -4.1],
    [132.8, -2.9],
    [133.8, -2.6],
    [132, -2.3],
    [130.9, -1.4],
  ],
];
// biome-ignore format: a coast reads best on one line
/** Nusa Tenggara, its longitudes drawn in: Lombok, Sumbawa, Sumba, Flores, Timor. */
const NUSA: P2[][] = [
  [
    [116.2, -8.3],
    [117, -8.2],
    [117.1, -9],
    [116.2, -8.9],
  ],
  [
    [117.6, -8.4],
    [119.6, -8.1],
    [120.2, -8.7],
    [118, -9.1],
  ],
  [
    [120.4, -9.9],
    [121.4, -9.6],
    [122.2, -10.3],
    [121.4, -10.5],
  ],
  [
    [121, -8.4],
    [124.4, -8.1],
    [124.6, -8.6],
    [121.6, -9],
  ],
  [
    [124.8, -10.4],
    [127.8, -8.6],
    [128.6, -8.7],
    [126, -10.6],
  ],
];
const south = (lat: number) => 16.32 + (6 - lat) * 0.262;
/** From degrees to the quarter's tiles, on either side of the bridge. */
const west = ([lon, lat]: P2): P2 => [5.45 + (lon - 95) * 0.262, south(lat)];
const east = ([lon, lat]: P2): P2 => [14.22 + (lon - 118.8) * 0.252, south(lat)];
const nusa = ([lon, lat]: P2): P2 => [14.24 + (lon - 116.2) * 0.225, south(lat)];

/** The lawns' height, a hand over the water. */
const TOP = -0.05;

/** An island: a lawn on a sandbank, each a lid and a skirt that spreads as it goes down. */
function island(m: Kit, coast: readonly P2[], green: string): void {
  const ring = coast.map(([x, z]) => new THREE.Vector2(x, z));
  if (THREE.ShapeUtils.area(ring) > 0) ring.reverse();
  // A long side has its corners cut off, a short one is only its middle: a shore, and not a polygon.
  const shore = isLean()
    ? ring
    : ring.flatMap((p, i) => {
        const n = ring[(i + 1) % ring.length]!;
        return p.distanceTo(n) < 0.42
          ? [p.clone().lerp(n, 0.5)]
          : [p.clone().lerp(n, 0.28), p.clone().lerp(n, 0.72)];
      });
  const out = shore.map((_, i) => {
    const [a, b] = [shore[(i + shore.length - 1) % shore.length]!, shore[(i + 1) % shore.length]!];
    const d = b.clone().sub(a).normalize();
    return new THREE.Vector2(-d.y, d.x);
  });
  const slab = ([foot, y0]: P2, [lid, y1]: P2, paint: THREE.Material) => {
    const at = (i: number, grow: number, y: number): V3 => {
      const [p, o] = [shore[i % shore.length]!, out[i % shore.length]!];
      return [p.x + o.x * grow, y, p.y + o.y * grow];
    };
    // Medium's lake is a sheet the islands lie on: a lid is all one sees of them.
    const skirt = isLean() ? [] : shore;
    const faces: V3[][] = skirt.map((_, i) => [
      at(i, lid, y1),
      at(i + 1, lid, y1),
      at(i + 1, foot, y0),
      at(i, foot, y0),
    ]);
    for (const tri of THREE.ShapeUtils.triangulateShape(shore, [])) {
      const [a, b, c] = tri.map((i) => at(i, lid, y1)) as [V3, V3, V3];
      // Face up, whichever way round its corners came.
      const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
      faces.push(up > 0 ? [a, b, c] : [c, b, a]);
    }
    mesh(m, facets(faces), paint);
  };
  slab([0.15, WATER_LEVEL - 0.27], [0.09, WATER_LEVEL + 0.035], clad("#e3cf9c", "sand"));
  slab([0.02, WATER_LEVEL], [0, TOP], clad(green, "turf"));
}

// biome-ignore format: a list of mountains reads best a mountain a line
const PEAKS: readonly [P2, number, number, string?][] = [
  // Kerinci, Gede, Merapi, Semeru, Agung, Rinjani, Lompobattang, Gamalama; Puncak Jaya, with the only snow there is.
  [west([101.2, -1.7]), 0.13, 0.26],
  [west([107, -6.8]), 0.09, 0.17],
  [west([110.4, -7.5]), 0.12, 0.27],
  [west([113, -7.9]), 0.12, 0.25],
  [west([115.4, -8.45]), 0.09, 0.2],
  [nusa([116.6, -8.6]), 0.08, 0.2],
  [east([119.9, -4.9]), 0.08, 0.15],
  [east([127.7, 0.8]), 0.08, 0.17],
  [east([137.2, -4.1]), 0.17, 0.3, "#f4f8fb"],
  [east([139.2, -4.4]), 0.14, 0.22],
];
// biome-ignore format: a journey reads best in its order
/** Cities from Sabang to Merauke, in the order one would sail them. */
export const CITIES: readonly P2[] = [
  west([95.6, 5.2]),
  west([98.6, 3.4]),
  west([100.5, -0.4]),
  west([104.6, -3.2]),
  west([106.7, -6.3]),
  west([112.6, -7.1]),
  west([115.1, -8.7]),
  west([109.4, -0.2]),
  west([116.7, -0.9]),
  east([119.6, -5.2]),
  east([124.8, 1.2]),
  nusa([124, -8.35]),
  nusa([125.4, -10.1]),
  east([128.2, -3.5]),
  east([133.8, -1]),
  east([140.6, -2.7]),
  east([140.4, -8.6]),
];
/** How high over a city its light goes on. */
export const CITY_Y = TOP + 0.2;

/** All the islands with their mountains, the lake where Toba is, forest, and a white house in every city. */
export function archipelago(): Kit {
  const m = new Kit();
  // Medium has no dug lake: its water is a sheet on the ground, and the islands stand on that.
  if (isLean()) m.position.y = -WATER_LEVEL;
  const GREENS = ["#5f9a48", "#6ea64f", "#548f45"];
  const all = [
    ...WEST.map((c) => c.map(west)),
    ...EAST.map((c) => c.map(east)),
    ...NUSA.map((c) => c.map(nusa)),
  ];
  all.forEach((c, i) => void island(m, c, GREENS[i % 3]!));
  const cone = (r: number, h: number, up: number, n: number) =>
    new THREE.ConeGeometry(r, h, n, 1, true).translate(0, h / 2 + up, 0);
  for (const [[x, z], r, h, cap] of PEAKS) {
    mesh(m, cone(r, h, 0, isLean() ? 5 : 7), clad("#6d7a52", "rock"), [x, TOP, z]);
    mesh(m, cone(r * 0.43, h * 0.42, h * 0.595, isLean() ? 5 : 7), cap ?? clad("#8a7564", "rock"), [
      x,
      TOP,
      z,
    ]);
  }
  const [tx, tz] = west([98.9, 2.6]);
  const toba = m.cyl(0.085, 0.012, "#4f9fc0", [tx, TOP - 0.004, tz], 0.085, 7);
  toba.scale.z = 0.6;
  toba.rotation.y = -0.7;
  // Forest: thick on Borneo and Papua, a scatter elsewhere.
  const rnd = seeded(17);
  const wood = (at: (p: P2) => P2, [lon0, lat0, lon1, lat1]: readonly number[], n: number) => {
    for (let i = 0; i < (isLean() ? 0 : n); i++) {
      const [x, z] = at([lon0! + rnd() * (lon1! - lon0!), lat0! + rnd() * (lat1! - lat0!)]);
      const r = 0.055 + rnd() * 0.035;
      const crown = new THREE.OctahedronGeometry(r).scale(1, 1.15, 1);
      mesh(m, crown, ["#2f6b3a", "#3c7d41", "#49884a"][i % 3]!, [x, TOP + r * 0.5, z]);
    }
  };
  wood(west, [110.6, -2.4, 116.2, 0.2], 11);
  wood(west, [114, 0.8, 117, 3.8], 6);
  wood(west, [100.6, -0.8, 102.8, 0.6], 4);
  wood(west, [103.4, -4.6, 104.6, -2.6], 4);
  wood(east, [135.6, -4, 141, -2.9], 6);
  wood(east, [138.8, -7.4, 141.6, -5], 8);
  wood(east, [119.6, -3.2, 120.2, -0.4], 3);
  // On Medium every other one is a house; all of them have their lights.
  for (const [x, z] of isLean() ? CITIES.filter((_, i) => i % 2) : CITIES) {
    lit(mesh(m, new THREE.BoxGeometry(0.07, 0.05, 0.06), "#f6efe0", [x, TOP + 0.025, z]), "#ffd98a");
    mesh(m, new THREE.ConeGeometry(0.062, 0.05, 4, 1, true).rotateY(Math.PI / 4), "#c5533a", [
      x,
      TOP + 0.075,
      z,
    ]);
  }
  return m;
}

// MARK: The bridges

/** The west bridge, brick and andesite, on the gate's axis. 2 by 2, its way along x. */
export function brickBridge(): Kit {
  const m = new Kit();
  const PALE = stone("#b3ad9d");
  m.box([2.1, 0.5, 2.0], brick("#a9523a"), [0, -0.52, 0]);
  m.box([2.12, 0.05, 2.0], PALE, [0, -0.02, 0]);
  m.box([2.06, 0.012, 1.5], brick("#b4573a"), [0, 0.03, 0]);
  for (const s of [-1, 1]) {
    // An arch's shadow at the waterline.
    m.box([1.1, 0.16, 0.03], "#33241d", [0, -0.24, s]);
    m.box([2.1, 0.34, 0.2], brick(), [0, 0.03, s * 0.92]);
    m.box([2.16, 0.07, 0.28], PALE, [0, 0.37, s * 0.92]);
    for (const x of [-0.98, 0.98]) {
      m.box([0.3, 0.52, 0.3], brick("#a9523a"), [x, 0.03, s * 0.92]);
      m.box([0.38, 0.07, 0.38], PALE, [x, 0.55, s * 0.92]);
      m.ball(0.1, stone("#8b887f"), [x, 0.7, s * 0.92]);
    }
  }
  return m;
}

/** A timber landing with rails, 2 by 2, its way along x. */
export function timberBridge(): Kit {
  const m = new Kit();
  const planks = isLean() ? 1 : 4;
  for (let i = 0; i < planks; i++)
    m.box([2.05 / planks, 0.07, 1.96], boards(i % 2 ? TEAK_LIGHT : TEAK), [
      ((i + 0.5) / planks - 0.5) * 2.05,
      -0.02,
      0,
    ]);
  for (const s of [-1, 1]) {
    for (const x of [-0.95, 0, 0.95]) m.box([0.09, 1.2, 0.09], TEAK_DARK, [x, -0.72, s * 0.95]);
    m.box([2.1, 0.06, 0.07], TEAK_DARK, [0, 0.44, s * 0.95]);
    m.box([2.0, 0.04, 0.05], TEAK, [0, 0.24, s * 0.95]);
  }
  return m;
}

/** How long the bamboo bridge is, and where on it its two lanterns stand. */
const LONG = 5;
export const BRIDGE_LANTERNS: readonly V3[] = [
  [-1.06, 0.08, 0],
  [1.06, 0.08, 0],
];
/** The long bamboo bridge over the Wallace Line: 2 wide, its way along z, its rails bowed like a boat's. */
export function bambooBridge(): Kit {
  const m = new Kit();
  const n = isLean() ? 4 : 10;
  for (let i = 0; i < n; i++)
    m.box([1.92, 0.05, (LONG / n) * 0.98], boards(["#bfa262", "#b0925a", "#c7ac6e"][i % 3]!), [
      0,
      -0.01,
      -LONG / 2 + (i + 0.5) * (LONG / n),
    ]);
  for (const s of [-1, 1]) {
    m.box([0.1, 0.1, LONG], BAMBOO_DARK, [s * 0.94, -0.08, 0]);
    const rail = Array.from({ length: 9 }, (_, i): V3 => {
      const k = i / 4 - 1;
      return [s * (0.98 + 0.03 * (1 - k * k)), 0.42 + 0.34 * (1 - k * k), k * (LONG / 2 + 0.05)];
    });
    pole(m, rail, 0.042, 0.042, BAMBOO, 5);
    if (!isLean())
      pole(
        m,
        rail.map(([x, y, z]): V3 => [x, y * 0.52, z]),
        0.026,
        0.026,
        BAMBOO,
        4,
      );
    rail.forEach(([x, y, z], i) => {
      if (i % 2 === 0)
        pole(
          m,
          [
            [x, -0.95, z * 0.99],
            [x, y + 0.05, z * 0.99],
          ],
          0.042,
          0.038,
          BAMBOO_DARK,
          4,
        );
      const next = rail[i + 1];
      if (next && !isLean())
        pole(
          m,
          [
            [x, i % 2 ? y : 0, z],
            [next[0], i % 2 ? 0 : next[1], next[2]],
          ],
          0.022,
          0.022,
          BAMBOO_DARK,
          3,
        );
    });
  }
  return m;
}

// MARK: The rice

interface Terrace {
  /** Its outline, clockwise seen from above. */
  edge: P2[];
  high: number;
  /** The rice's tip and its foot, how tall it stands, and how far apart its tufts. */
  tone: readonly [string, string];
  tall: number;
  apart: number;
  /** It bows under its ears. */
  isRipe?: boolean;
  isDrained?: boolean;
}
// biome-ignore format: a terrace reads best in a few lines
/** From the top down: ripe and drained for the harvest, turning, green, just planted. A village plants in turns, so that the water goes round. */
const TERRACES: Terrace[] = [
  {
    edge: [
      [20.12, 9.1],
      [21.5, 8.98],
      [23.96, 9.02],
      [23.96, 10.8],
      [22.6, 11.0],
      [21.2, 10.8],
      [20.1, 11.0],
    ],
    high: 0.54,
    tone: ["#e0b944", "#b98d2e"],
    tall: 0.36,
    apart: 0.25,
    isRipe: true,
    isDrained: true,
  },
  {
    edge: [
      [20.1, 11.0],
      [21.2, 10.8],
      [22.6, 11.0],
      [23.96, 10.8],
      [23.96, 14.0],
      [22.1, 13.9],
      [22.02, 12.0],
      [20.12, 11.95],
    ],
    high: 0.4,
    tone: ["#b7bd48", "#8f9c38"],
    tall: 0.36,
    apart: 0.29,
    isRipe: true,
  },
  {
    edge: [
      [21.05, 14.05],
      [22.1, 13.9],
      [23.96, 14.0],
      [23.96, 15.9],
      [22.4, 16.1],
      [21.05, 15.95],
      [20.1, 15.9],
      [20.15, 15.02],
    ],
    high: 0.27,
    tone: ["#7cc04a", "#559a38"],
    tall: 0.32,
    apart: 0.32,
  },
  {
    edge: [
      [21.05, 15.95],
      [22.4, 16.1],
      [23.96, 15.9],
      [23.96, 18.0],
      [22.7, 17.86],
      [21.08, 18.02],
    ],
    high: 0.14,
    tone: ["#94d458", "#6cb544"],
    tall: 0.22,
    apart: 0.34,
  },
];
/** Where the scarecrow stands, and over what height. */
export const SCARECROW = { at: [22.5, 15.1] as P2, up: 0.27 };

/** Standing water in a paddy: the sky in it, broken by the furrows. */
function paddy(): THREE.MeshToonMaterial {
  const tex = pattern("paddy", 64, 64, (g) => {
    const r = g.createLinearGradient(0, 0, 64, 64);
    for (const [at, c] of [
      [0, "#63897c"],
      [0.5, "#86a897"],
      [1, "#587c70"],
    ] as const)
      r.addColorStop(at, c);
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    const rnd = seeded(4);
    for (let i = 0; i < 34; i++) {
      g.fillStyle = i % 3 ? "rgba(225,240,236,.22)" : "rgba(70,96,84,.35)";
      g.fillRect(rnd() * 60, rnd() * 64, 4 + rnd() * 12, 1);
    }
  });
  return painted(tex);
}

/** Whether (x, z) is inside `edge`, and further than `keep` from it. */
function isWellInside(x: number, z: number, edge: readonly P2[], keep: number): boolean {
  let isIn = false;
  edge.forEach(([ax, az], i) => {
    const [bx, bz] = edge[(i + edge.length - 1) % edge.length]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) isIn = !isIn;
  });
  return (
    isIn &&
    edge.every(([ax, az], i) => {
      const [bx, bz] = edge[(i + edge.length - 1) % edge.length]!;
      const [vx, vz] = [bx - ax, bz - az];
      const t = Math.min(1, Math.max(0, ((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz)));
      return Math.hypot(x - ax - vx * t, z - az - vz * t) > keep;
    })
  );
}

/** The terraces, their rice, the seedlings in the pool below them, and the spouts that let the water down. */
export function sawah(): Kit {
  const m = new Kit();
  const rnd = seeded(31);
  const [pos, col]: [number[], number[]] = [[], []];
  const hue = new THREE.Color();
  /** A tuft: blades that lean out, each drawn from both sides and lit from above, or its back would be black. */
  const tuft = (
    x: number,
    y: number,
    z: number,
    h: number,
    [tip, foot]: readonly [string, string],
    isRipe = false,
  ) => {
    const blades = isLean() ? 1 : 2;
    const wide = isLean() ? 0.09 : 0.06;
    for (let k = 0; k < blades; k++) {
      const a = (k / blades) * Math.PI * 2 + rnd() * 1.4;
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const tall = h * (0.8 + rnd() * 0.4);
      const out = tall * (isRipe ? 0.62 : 0.4);
      const [l, r]: V3[] = [
        [x - dz * wide, y, z + dx * wide],
        [x + dz * wide, y, z - dx * wide],
      ];
      const top: V3 = [x + dx * out, y + tall * (isRipe ? 0.82 : 1), z + dz * out];
      pos.push(...l!, ...r!, ...top, ...r!, ...l!, ...top);
      const low = hue.set(foot).toArray();
      const high = hue.set(k % 2 ? tip : tint(tip, 0.15)).toArray();
      col.push(...low, ...low, ...high, ...low, ...low, ...high);
    }
  };
  const water = paddy();
  for (const { edge, high, tone, tall, apart, isRipe, isDrained } of TERRACES) {
    // The bank goes down under the lawn: the ground beside a pond gives way a little.
    const walls = edge.map(([ax, az], i): V3[] => {
      const [bx, bz] = edge[(i + 1) % edge.length]!;
      return [
        [bx, -0.3, bz],
        [ax, -0.3, az],
        [ax, high, az],
        [bx, high, bz],
      ];
    });
    mesh(m, facets(walls), clad("#7d6040", "soil"));
    const flat = new THREE.ShapeGeometry(
      new THREE.Shape(edge.map(([x, z]) => new THREE.Vector2(x, -z))),
    ).rotateX(-Math.PI / 2);
    mesh(m, flat, isDrained ? clad("#a07a3c", "soil") : water, [0, high + 0.006, 0]).castShadow = false;
    // The pematang, the bund one walks along: grassed.
    const bund = [...edge, edge[0]!].map(([x, z]): V3 => [x, high + 0.01, z]);
    pole(m, bund, 0.085, 0.085, clad("#6f9a45", "turf"), 5);
    const gap = apart * (isLean() ? 2.2 : 1);
    for (let z = 8.8; z < 18.4; z += gap)
      for (let x = 20; x < 24; x += gap) {
        const [tx, tz] = [x + (rnd() - 0.5) * 0.06, z + (rnd() - 0.5) * 0.06];
        if (isWellInside(tx, tz, edge, 0.14)) tuft(tx, high, tz, tall, tone, isRipe);
      }
  }
  // Seedlings in a corner of the pool, thick as a carpet, waiting to be planted out.
  const step = isLean() ? 0.5 : 0.24;
  const level = isLean() ? 0.03 : WATER_LEVEL - 0.02;
  for (let z = 18.5; z < 19.7; z += step)
    for (let x = 22.5; x < 23.7; x += step) tuft(x, level, z, 0.26, ["#a9e060", "#74bd48"]);
  const rice = new THREE.BufferGeometry();
  rice.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  rice.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  rice.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      pos.map((_, i) => [0.1, 0.95, 0.2][i % 3]!),
      3,
    ),
  );
  const paint = toon("#ffffff").clone();
  paint.userData = {};
  paint.vertexColors = true;
  mesh(m, rice, paint).castShadow = false;
  // Bamboo spouts from terrace to terrace, and the water in them.
  for (const [x, z, y, drop] of [
    [23.2, 13.95, 0.36, 0.14],
    [21.8, 16.05, 0.23, 0.14],
    [22.2, 17.95, 0.12, 0.28],
  ] as const) {
    pole(
      m,
      [
        [x, y + 0.05, z - 0.14],
        [x, y + 0.02, z + 0.2],
      ],
      0.04,
      0.04,
      BAMBOO,
      5,
    );
    m.box([0.05, drop + 0.02, 0.03], "#dff2f6", [x, y - drop, z + 0.21]).castShadow = false;
  }
  return m;
}
