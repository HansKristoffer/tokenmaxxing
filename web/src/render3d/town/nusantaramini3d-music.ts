/**
 * The instruments of Nusantara Mini's hall, and the angklung across the water. What is struck is drawn as instances, all
 * the bars in one draw, all the kettles in another, so each can jump by itself and none costs a draw of its own.
 */
import * as THREE from "three";
import {
  BAMBOO,
  BAMBOO_DARK,
  bend,
  CREAM,
  cutout,
  fused,
  GOLD,
  HIBISCUS,
  inOne,
  isLean,
  Kit,
  mesh,
  metal,
  pole,
  RED,
  SAFFRON,
  TEAK_DARK,
  TURQUOISE,
  toon,
  turned,
  type V3,
} from "./nusantaramini3d-kit.ts";

const [BRONZE, BRONZE_DARK, BRONZE_LIT] = ["#a87238", "#7a5224", "#d3a050"];

/** Where a struck piece stands, and what it is: its place in the instrument's own frame, its size, and a turn. */
export interface Struck {
  at: V3;
  size: V3;
  turn?: number;
}
/** An instrument: its frame, and what is struck on it, in the order of its ways. */
export interface Played {
  frame: Kit;
  struck: Struck[];
}

/** A mallet lying where the player left it. */
function tabuh(m: Kit, at: V3, turn: number, long: number, head: string, r = 0.045): void {
  const g = m.part(at, turn);
  g.box([0.018, 0.018, long], BAMBOO);
  g.ball(r, head, [0, 0.01, long / 2]);
}

/** The gayor of the gong ageng and the suwukan: a carved beam with a naga at either end. 2 wide. */
export function gongStand(): { frame: Kit; gongs: Kit[] } {
  const frame = new Kit();
  for (const s of [-1, 1]) {
    frame.box([0.2, 0.1, 0.56], RED, [s * 0.86, 0, 0]);
    frame.box([0.24, 0.05, 0.62], GOLD, [s * 0.86, 0, 0]);
    frame.box([0.1, 1.16, 0.12], RED, [s * 0.86, 0.1, 0]);
    for (const y of [0.3, 0.74]) frame.box([0.13, 0.05, 0.15], GOLD, [s * 0.86, y, 0]);
    // The naga: a neck that curls up off the beam, a head and a crown.
    const n = frame.part([s * 0.96, 1.26, 0]);
    pole(
      n,
      bend(
        [
          [-s * 0.12, 0.05, 0],
          [s * 0.1, 0.04, 0],
          [s * 0.2, 0.2, 0],
          [s * 0.1, 0.36, 0],
        ],
        5,
      ),
      0.065,
      0.05,
      GOLD,
      5,
    );
    n.box([0.18, 0.1, 0.12], GOLD, [s * 0.16, 0.33, 0]);
    n.box([0.09, 0.14, 0.1], RED, [s * 0.06, 0.42, 0]);
  }
  frame.box([1.96, 0.13, 0.13], RED, [0, 1.22, 0]);
  frame.box([1.98, 0.035, 0.15], GOLD, [0, 1.35, 0]);
  cutout(
    frame,
    [
      [-0.2, 0],
      [0.2, 0],
      [0.15, 0.14],
      [0, 0.42],
      [-0.15, 0.14],
    ],
    0.05,
    GOLD,
    [0, 1.38, -0.025],
  );
  // Each hangs from the beam, and swings from there.
  const gongs = (
    [
      [-0.36, 0.42, 0.72],
      [0.46, 0.3, 0.84],
    ] as const
  ).map(([x, r, y]) => {
    const g = new Kit();
    g.position.set(x, 1.24, 0);
    const b = g.part([0, y - 1.24, 0]);
    for (const k of [-1, 1]) b.box([0.02, 1.24 - y, 0.02], CREAM, [k * r * 0.5, 0.02, 0]);
    turned(b.cyl(r, 0.11, BRONZE_DARK, [0, 0, -0.055], r, 16), Math.PI / 2, 0, 0);
    turned(b.cyl(r * 0.96, 0.02, BRONZE, [0, 0, 0.055], r * 0.9, 16), Math.PI / 2, 0, 0);
    turned(b.cyl(r * 0.5, 0.03, BRONZE_LIT, [0, 0, 0.07], r * 0.42, 10), Math.PI / 2, 0, 0);
    b.ball(r * 0.21, BRONZE_LIT, [0, 0, 0.1], [1, 1, 0.75], 7);
    return fused(g);
  });
  tabuh(frame, [0.05, 0.1, 0.24], 1.4, 0.34, "#b8323a", 0.06);
  metal(frame, GOLD);
  return { frame, gongs };
}

/** Seven bars of bronze over a carved trough, `k` as big as the demung: the demung itself, and the saron. Its long side along x. */
export function saron(k: number): Played {
  const frame = new Kit();
  const w = 0.94 * (0.8 + 0.2 * k);
  frame.box([w, 0.17, 0.36 * k], RED, [0, 0.03, 0]);
  for (const y of [0.03, 0.19]) frame.box([w + 0.03, 0.03, 0.38 * k], GOLD, [0, y, 0]);
  // The ends curl up like a boat's.
  const curl = [
    [0, 0],
    [0.12, 0.02],
    [0.17, 0.2],
    [0.13, 0.34],
    [0.03, 0.2],
  ] as const;
  for (const s of [-1, 1]) {
    cutout(frame, curl, 0.3 * k, RED, [s * (w / 2 - 0.02), 0.02, -0.15 * k]).scale.x = s;
    frame.box([0.05, 0.05, 0.32 * k], GOLD, [s * (w / 2 + 0.1), 0.33, 0]);
  }
  metal(frame, GOLD);
  const struck = Array.from({ length: 7 }, (_, i): Struck => ({
    at: [-w / 2 + 0.085 + (i * (w - 0.17)) / 6, 0.235, 0],
    size: [0.1, 0.035, (0.33 - i * 0.012) * k],
  }));
  return { frame, struck };
}

/** The bonang: ten kettles in two rows on a rope bed. Its long side along x, 2 wide. */
export function bonang(): Played {
  const frame = new Kit();
  const [W, D] = [1.8, 0.66];
  for (const x of [-0.8, 0.8]) for (const z of [-0.24, 0.24]) frame.box([0.09, 0.24, 0.09], RED, [x, 0, z]);
  for (const s of [-1, 1]) {
    frame.box([W, 0.14, 0.06], RED, [0, 0.2, s * (D / 2 - 0.03)]);
    frame.box([W + 0.02, 0.03, 0.075], GOLD, [0, 0.33, s * (D / 2 - 0.03)]);
    frame.box([0.08, 0.18, D + 0.08], RED, [s * (W / 2), 0.2, 0]);
    frame.box([0.09, 0.05, D + 0.1], GOLD, [s * (W / 2), 0.38, 0]);
  }
  for (const z of [-0.22, -0.08, 0.08, 0.22]) frame.box([W - 0.1, 0.02, 0.02], CREAM, [0, 0.29, z]);
  tabuh(frame, [-0.18, 0.5, 0.02], 0.3, 0.26, HIBISCUS);
  tabuh(frame, [0.2, 0.5, 0], -0.35, 0.26, HIBISCUS);
  metal(frame, GOLD);
  // The low row runs one way, the high row back again.
  const pot = (x: number, z: number, r: number): Struck => ({ at: [x, 0.31, z], size: [r, r, r] });
  const low = Array.from({ length: 5 }, (_, i) => pot(-0.7 + i * 0.35, 0.15, 0.135 - i * 0.008));
  const high = Array.from({ length: 5 }, (_, i) => pot(0.7 - i * 0.35, -0.15, 0.115 - i * 0.006));
  return { frame, struck: [...low, ...high] };
}

/** Three kenong, the deep kettles, each on a box of its own. 1 by 1. */
export function kenong(): Played {
  const frame = new Kit();
  const struck = (
    [
      [-0.22, -0.16, 0.2],
      [0.24, -0.14, 0.19],
      [0.02, 0.24, 0.18],
    ] as const
  ).map(([x, z, r]): Struck => {
    frame.box([r * 2.2, 0.16, r * 2.2], RED, [x, 0, z]);
    frame.box([r * 2.3, 0.03, r * 2.3], GOLD, [x, 0.15, z]);
    return { at: [x, 0.18, z], size: [r, r * 1.35, r] };
  });
  metal(frame, GOLD);
  return { frame, struck };
}

/** The kendang: the big drum on its cradle, the little ketipung beside it. 1 by 1. */
export function kendang(): Kit {
  const m = new Kit();
  const drum = (z: number, y: number, r: number, long: number, turn: number) => {
    const g = m.part([0, y, z], turn);
    turned(g.cyl(r, long / 2, "#6e2f1c", [0, 0, 0], r * 0.8, 9), 0, 0, Math.PI / 2);
    turned(g.cyl(r, long / 2, "#6e2f1c", [0, 0, 0], r * 0.72, 9), 0, 0, -Math.PI / 2);
    for (const [s, k] of [
      [-1, 0.8],
      [1, 0.72],
    ] as const)
      turned(
        g.cyl(r * k * 1.03, 0.04, "#f0e4c8", [s * (long / 2 - 0.02), 0, 0], r * k * 1.03, 9),
        0,
        0,
        (-s * Math.PI) / 2,
      );
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      g.box([long * 0.9, 0.014, 0.014], "#e8cf98", [
        0,
        Math.cos(a) * r * 0.93,
        Math.sin(a) * r * 0.93,
      ]).rotation.z = i % 2 ? 0.06 : -0.06;
    }
  };
  for (const x of [-0.22, 0.22]) m.box([0.06, 0.2, 0.4], TEAK_DARK, [x, 0, -0.04]);
  drum(-0.04, 0.36, 0.19, 0.74, 0);
  drum(0.34, 0.12, 0.11, 0.42, 0.25);
  return fused(m);
}

/** Half a set of angklung: four frames of bamboo hung from a rail, the low ones bigger. Its rail along x. */
export function angklung(isLow: boolean): Played {
  const frame = new Kit();
  for (const s of [-1, 1])
    for (const z of [-0.16, 0.16])
      pole(
        frame,
        [
          [s * 0.46, 0, z],
          [s * 0.44, 1.2, 0],
        ],
        0.028,
        0.024,
        BAMBOO_DARK,
        4,
      );
  pole(
    frame,
    [
      [-0.5, 1.2, 0],
      [0.5, 1.2, 0],
    ],
    0.03,
    0.03,
    BAMBOO,
    5,
  );
  frame.box([0.94, 0.035, 0.035], BAMBOO_DARK, [0, 0.2, 0]);
  const struck = Array.from({ length: 4 }, (_, i): Struck => {
    const big = (isLow ? 1 : 0.78) - i * 0.07;
    return { at: [-0.33 + i * 0.22, 1.16, 0], size: [big, big, big] };
  });
  return { frame, struck };
}

// MARK: What is struck

/** From its axis outwards and up from its foot. */
const KETTLE = [
  [0.9, 0],
  [1, 0.82],
  [0.55, 1.0],
  [0.27, 1.16],
  [0, 1.32],
] as const;
const LEAN_KETTLE = [
  [0.95, 0],
  [0.8, 0.95],
  [0, 1.25],
] as const;
/** One kettle, turned in a single piece: a belly, a shoulder, and the boss one strikes. 1 wide either way. */
const kettle = (): THREE.BufferGeometry =>
  new THREE.LatheGeometry(
    (isLean() ? LEAN_KETTLE : KETTLE).map(([r, y]) => new THREE.Vector2(r, y)),
    isLean() ? 4 : 8,
  );
/** One angklung, hung at the origin: a frame, a foot, two tubes an octave apart, and a ribbon. */
function shaker(): THREE.BufferGeometry {
  const m = new Kit();
  const [W, H] = [0.17, 0.8];
  if (isLean()) {
    m.box([W, H, 0.02], BAMBOO, [0, -H, 0]);
    mesh(m, new THREE.BoxGeometry(0.06, H * 0.74, 0.06), "#e6cf80", [0, -H * 0.62, 0]);
    return inOne(m);
  }
  for (const x of [-W / 2, W / 2]) m.box([0.018, H, 0.018], BAMBOO, [x, -H, 0]);
  m.box([W + 0.05, 0.05, 0.05], BAMBOO_DARK, [0, -H - 0.02, 0]);
  m.cyl(0.034, H * 0.74, "#dcc06a", [-W * 0.2, -H + 0.02, 0], 0.032, 6);
  m.cyl(0.028, H * 0.46, "#e6cf80", [W * 0.27, -H + 0.02, 0], 0.026, 6);
  return inOne(m);
}
/** The ribbons one tells the angklung apart by. */
const RIBBONS = [HIBISCUS, SAFFRON, TURQUOISE, "#8a3b8a"];

/** All of one kind that is struck, wherever it stands: one draw. */
export class StruckSet {
  readonly mesh: THREE.InstancedMesh;
  private readonly places: THREE.Matrix4[] = [];
  private readonly at = new THREE.Matrix4();
  private readonly shake = new THREE.Matrix4();
  private readonly hue = new THREE.Color();
  private count = 0;

  constructor(kind: "bar" | "kettle" | "angklung", room: number) {
    const shapes = {
      bar: () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
      kettle,
      angklung: shaker,
    };
    const g = shapes[kind]();
    const mat = toon(kind === "angklung" ? "#ffffff" : "#c08a3e").clone();
    mat.userData = {};
    mat.vertexColors = kind === "angklung";
    this.mesh = new THREE.InstancedMesh(g, mat, room);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.userData.live = this.mesh.userData.plain = true;
  }

  /** Puts an instrument's pieces where its frame stands. Returns the number of the first of them. */
  add(frame: THREE.Object3D, struck: readonly Struck[]): number {
    const first = this.count;
    frame.updateMatrix();
    for (const s of struck) {
      const place = new THREE.Matrix4().compose(
        new THREE.Vector3(...s.at),
        new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.turn ?? 0),
        new THREE.Vector3(...s.size),
      );
      this.places.push(place.premultiply(frame.matrix));
      this.mesh.setMatrixAt(this.count++, this.places.at(-1)!);
    }
    this.mesh.count = this.count;
    for (let i = first; i < this.count; i++) this.mesh.setColorAt(i, this.hue.setScalar(1));
    return first;
  }

  /** Moves piece `i`: `down` in its own height, `swing` about its own x and z. All zero is at rest. */
  move(i: number, down: number, swingX = 0, swingZ = 0): void {
    this.shake.makeRotationFromEuler(new THREE.Euler(swingX, 0, swingZ)).setPosition(0, down, 0);
    this.mesh.setMatrixAt(i, this.at.multiplyMatrices(this.places[i]!, this.shake));
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  /** How bright piece `i` is, beside its own bronze. */
  shine(i: number, k: number): void {
    this.mesh.setColorAt(i, this.hue.setScalar(k));
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
/** The ribbons on a rack of angklung, which hang still. */
export function ribbons(frame: Kit, struck: readonly Struck[]): void {
  struck.forEach(
    ({ at: [x, y], size: [k] }, i) =>
      void frame.box([0.03, 0.06, 0.012], RIBBONS[i % 4]!, [x + 0.1 * k, y - 0.1, 0.02]),
  );
}
