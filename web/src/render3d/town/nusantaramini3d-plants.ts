/**
 * What grows in Nusantara Mini. The banyan's crown, the clipped hedge and the hibiscus are the town's own bushes
 * (`foliage3d.ts`), some of them lifted on to boughs, so they move in the same wind and carry the same snow.
 */
import * as THREE from "three";
import { plant } from "./foliage3d.ts";
import {
  bend,
  HIBISCUS,
  isLean,
  Kit,
  mesh,
  pole,
  SAFFRON,
  seeded,
  thatch,
  tint,
  toon,
  type V3,
} from "./nusantaramini3d-kit.ts";

const leaves = new Map<string, THREE.MeshToonMaterial>();
/** Leaf paint, seen from both sides. */
function leaf(c: string): THREE.MeshToonMaterial {
  let mat = leaves.get(c);
  if (!mat) {
    mat = toon(c).clone();
    mat.side = THREE.DoubleSide;
    mat.userData = { shared: true };
    leaves.set(c, mat);
  }
  return mat;
}
/** Triangles, three corners each, as leaves of one colour. */
function foliage(m: THREE.Object3D, pos: number[], c: string): void {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  mesh(m, g, leaf(c));
}

/** A coconut palm `h` high, leaning towards +x. */
export function kelapa(seed: number, h: number): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  const lean = 0.35 + rnd() * 0.35;
  pole(
    m,
    bend(
      [
        [0, 0, 0],
        [lean * 0.35, h * 0.35, 0.02],
        [lean * 0.7, h * 0.7, 0],
        [lean, h, 0],
      ],
      isLean() ? 3 : 5,
    ),
    0.13,
    0.075,
    "#8c7558",
    6,
  );
  const top = m.part([lean, h, 0]);
  const fronds = isLean() ? 6 : 11;
  for (let i = 0; i < fronds; i++) {
    const a = (i / fronds) * Math.PI * 2 + rnd() * 0.3;
    const rise = i % 2 ? 0.55 : 0.15 + rnd() * 0.2;
    const long = 1.15 + rnd() * 0.25;
    // The rib goes out and over. Narrow leaflets hang from either side of it, close together, swept towards the tip.
    const rib = (t: number): readonly [number, number] => [
      long * Math.sin(t * 1.35) * 0.95,
      rise * Math.sin(t * Math.PI * 0.8) - long * 0.72 * t * t,
    ];
    const n = isLean() ? 4 : 11;
    const wide = isLean() ? 0.2 : 0.074;
    const pos: number[] = [];
    for (let k = 0; k < n; k++) {
      const t = (k + 0.6) / n;
      const [[px, py], [qx, qy]] = [rib(t), rib(t + wide)];
      const w = 0.46 * Math.sin((0.16 + 0.84 * t) * Math.PI) ** 0.55 + 0.05;
      for (const s of [-1, 1])
        pos.push(px, py, 0, qx, qy, 0, qx + 0.12 + w * 0.22, qy - w * 0.42 - 0.03, s * w * 0.86);
    }
    foliage(top.part([0, 0, 0], a), pos, ["#4f8f3f", "#5fa046", "#3f7f38"][i % 3]!);
  }
  for (let i = 0; i < 4; i++)
    top.ball(0.1, i % 2 ? "#8fae3f" : "#a88a3a", [Math.cos(i * 1.6) * 0.13, -0.1, Math.sin(i * 1.6) * 0.13]);
  return m;
}

/** A clump of `n` banana plants; in winter as every banana in Denmark spends it, cut back in a coat of straw with a pot on top. */
export function pisang(seed: number, n: number, isCold: boolean): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const at: V3 = [(i % 2 ? 0.28 : -0.12) + (rnd() - 0.5) * 0.15, 0, (i - 1) * 0.28];
    if (isCold) {
      const coat = m.part(at, i);
      const tall = 0.95 - i * 0.14;
      coat.cyl(0.17, tall, thatch("#d8bd78"), [0, 0, 0], 0.13, 7);
      for (const y of [0.26, 0.62]) coat.cyl(0.18, 0.03, "#7a5a38", [0, y * tall, 0], 0.175, 7);
      coat.cyl(0.15, 0.13, "#a8623e", [0, tall, 0], 0.1, 7);
      continue;
    }
    const h = 1.0 + rnd() * 0.5 - i * 0.16;
    const p = m.part(at, rnd() * 6);
    p.cyl(0.095, h, "#9fb05a", [0, 0, 0], 0.06, 6);
    const count = isLean() ? 4 : 6;
    for (let k = 0; k < count; k++) {
      const long = 0.85 + rnd() * 0.3;
      const up = 0.35 + rnd() * 0.35;
      const rib = (t: number): readonly [number, number] => [
        long * t * 0.9,
        up * Math.sin(t * 2.2) - 0.35 * t * t,
      ];
      const wide = (t: number) => 0.21 * Math.sin(Math.min(1, t * 0.94 + 0.08) * Math.PI) ** 0.55;
      const seg = isLean() ? 2 : 4;
      const pos: number[] = [];
      for (let j = 0; j < seg; j++) {
        const [t0, t1] = [j / seg, (j + 1) / seg];
        const [[ax, ay], [bx, by]] = [rib(t0), rib(t1)];
        for (const s of [-1, 1]) {
          // Torn by the wind: each side a row of strips with gaps between.
          const [w0, w1] = [wide(t0), wide(Math.max(0, t1 - 0.03))];
          const [inner, outer]: V3[] = [
            [ax, ay - w0 * 0.35, w0 * s],
            [bx - 0.02, by - w1 * 0.35, w1 * s],
          ];
          pos.push(ax, ay, 0, bx, by, 0, ...inner!, bx, by, 0, ...outer!, ...inner!);
        }
      }
      foliage(
        p.part([0, h - 0.03, 0], (k / count) * Math.PI * 2 + rnd()),
        pos,
        ["#6fb04a", "#82bf54", "#5f9f45"][k % 3]!,
      );
    }
    if (i > 0) continue;
    // A hand of fruit, and the purple heart under it.
    pole(
      p,
      [
        [0, h, 0],
        [0.2, h + 0.1, 0],
        [0.3, h - 0.25, 0],
      ],
      0.025,
      0.02,
      "#8fae4a",
      4,
    );
    for (let k = 0; k < 3; k++)
      p.box([0.12, 0.05, 0.2], k % 2 ? "#e8cf4a" : "#cfd05a", [0.29, h - 0.1 - k * 0.07, 0]);
    p.ball(0.08, "#7a2f4f", [0.31, h - 0.36, 0], [0.8, 1.3, 0.8]);
  }
  return m;
}

/** A clump of bamboo, `w` long along x, bowed over under its own leaves. */
export function bambu(seed: number, w: number): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  const pos: [number[], number[]] = [[], []];
  for (let i = 0; i < (isLean() ? 4 : 7); i++) {
    const [x, z] = [(rnd() - 0.5) * w, (rnd() - 0.5) * 0.5];
    const h = 1.7 + rnd() * 0.9;
    const [lx, lz] = [(x / w) * 1.3 + (rnd() - 0.5) * 0.4, (rnd() - 0.4) * 0.6];
    const culm = bend(
      [
        [x, 0, z],
        [x + lx * 0.15, h * 0.5, z + lz * 0.15],
        [x + lx * 0.5, h * 0.88, z + lz * 0.5],
        [x + lx, h, z + lz],
      ],
      isLean() ? 3 : 4,
    );
    pole(m, culm, 0.04, 0.012, i % 3 ? "#8fa848" : "#a9b356", 4);
    for (const [px, py, pz] of culm.slice(1))
      for (let j = 0; j < (isLean() ? 3 : 7); j++) {
        const [a, r] = [rnd() * 6.28, 0.2 + rnd() * 0.2];
        const [dx, dz] = [Math.cos(a), Math.sin(a)];
        const [qx, qy, qz] = [
          px + (rnd() - 0.5) * 0.16,
          py + (rnd() - 0.4) * 0.22,
          pz + (rnd() - 0.5) * 0.16,
        ];
        pos[j % 2]!.push(
          qx - dz * 0.04,
          qy,
          qz + dx * 0.04,
          qx + dz * 0.04,
          qy,
          qz - dx * 0.04,
          qx + dx * r,
          qy - r * 0.6,
          qz + dz * r,
        );
      }
  }
  foliage(m, pos[0], "#6f9f42");
  foliage(m, pos[1], "#8db950");
  return m;
}

/** A kamboja: bare grey elbows with a rosette of leaves at each end, its white flowers on it and under it. Cold, it is bare. */
export function kamboja(seed: number, isCold: boolean): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  const BARK = "#9a9184";
  const ends: V3[] = [];
  const fork = ([px, py, pz]: V3, r: number, a: number, left: number) => {
    const [n, out] = left === 2 ? [3, 0.34] : [2, 0.24];
    for (let i = 0; i < n; i++) {
      const b = a + (i / n) * Math.PI * 2 + rnd() * 0.6;
      const [dx, dz] = [Math.cos(b) * out, Math.sin(b) * out];
      const end: V3 = [px + dx, py + 0.3 + rnd() * 0.12, pz + dz];
      pole(m, [[px, py, pz], [px + dx * 0.75, py + 0.1, pz + dz * 0.75], end], r, r * 0.72, BARK, 4);
      if (left > 1) fork(end, r * 0.72, b, left - 1);
      else ends.push(end);
    }
  };
  pole(
    m,
    [
      [0, 0, 0],
      [0.03, 0.32, 0.02],
    ],
    0.1,
    0.085,
    BARK,
    5,
  );
  fork([0.03, 0.32, 0.02], 0.07, rnd() * 6, 2);
  if (isCold) return m;
  const [green, white, gold]: number[][] = [[], [], []];
  /** One flower, face up. */
  const bunga = (x: number, y: number, z: number) => {
    for (const [r, into, up] of [
      [0.055, white!, 0],
      [0.024, gold!, 0.006],
    ] as const)
      for (let k = 0; k < 4; k++) {
        const [a, b] = [(k / 4) * Math.PI * 2, ((k + 1) / 4) * Math.PI * 2];
        into.push(
          x,
          y + up,
          z,
          x + Math.cos(b) * r,
          y + up,
          z + Math.sin(b) * r,
          x + Math.cos(a) * r,
          y + up,
          z + Math.sin(a) * r,
        );
      }
  };
  for (const [x, y, z] of ends) {
    const n = isLean() ? 4 : 7;
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + rnd();
      const [dx, dz] = [Math.cos(a), Math.sin(a)];
      const [mx, my, mz] = [x + dx * 0.18, y + 0.06, z + dz * 0.18];
      const tip = [mx + dx * 0.15, my - 0.08, mz + dz * 0.15] as const;
      green!.push(
        x,
        y,
        z,
        mx - dz * 0.055,
        my,
        mz + dx * 0.055,
        ...tip,
        x,
        y,
        z,
        ...tip,
        mx + dz * 0.055,
        my,
        mz - dx * 0.055,
      );
    }
    for (let j = 0; j < (isLean() ? 1 : 2); j++)
      bunga(x + (rnd() - 0.5) * 0.14, y + 0.08, z + (rnd() - 0.5) * 0.14);
  }
  for (let i = 0; i < (isLean() ? 0 : 9); i++) bunga((rnd() - 0.5) * 1.5, 0.06, (rnd() - 0.5) * 1.5);
  foliage(m, green!, "#4f8a45");
  foliage(m, white!, "#fffaf0");
  foliage(m, gold!, "#f6cf4a");
  return m;
}

/** The lobes of a banyan's crown: where, and how big. */
const CROWN = [
  [0, 1.95, 0, 3.3],
  [0.95, 1.65, 0.35, 2.5],
  [-0.9, 1.7, 0.4, 2.5],
  [0.25, 1.62, 1.0, 2.4],
  [0.15, 1.75, -0.95, 2.5],
  [-0.55, 2.2, -0.35, 2.2],
] as const;
/** A beringin: a trunk that is many trunks, roots let down like ropes, a crown that is a roof. */
export function beringin(seed: number): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  const BARK = "#85705a";
  const trunks = isLean() ? 4 : 6;
  for (let i = 0; i < trunks; i++) {
    const a = (i / trunks) * Math.PI * 2;
    const r = 0.26 + rnd() * 0.12;
    const at = (turn: number, k: number, y: number): V3 => [
      Math.cos(a + turn) * k,
      y,
      Math.sin(a + turn) * k,
    ];
    pole(
      m,
      bend(
        [at(0, r * 1.5, 0), at(0.5, r * 0.6, 0.55), at(1, r * 0.7, 1.3), at(1.2, 1, 2.1)],
        isLean() ? 2 : 4,
      ),
      0.13,
      0.05,
      i % 2 ? BARK : tint(BARK, -0.12),
      5,
    );
  }
  for (const [x, y, z, size] of CROWN) {
    if (isLean()) {
      mesh(m, new THREE.IcosahedronGeometry(size * 0.3, 0), "#3f7a40", [x, y + size * 0.22, z]).scale.y =
        0.66;
      continue;
    }
    const lobe = plant("bush", Math.floor(rnd() * 1e6), size);
    lobe.position.set(x, y - 0.1, z);
    m.add(lobe);
  }
  for (let i = 0; i < (isLean() ? 3 : 11); i++) {
    const [a, r] = [rnd() * 6.28, 0.55 + rnd() * 0.85];
    // Every third has reached the ground, and is on its way to being a trunk.
    const isDown = i % 3 === 0;
    const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
    pole(
      m,
      [
        [x, 2, z],
        [x + (rnd() - 0.5) * 0.1, isDown ? 0 : 0.5 + rnd() * 0.7, z],
      ],
      0.018,
      isDown ? 0.03 : 0.007,
      tint(BARK, 0.12),
      3,
    );
  }
  return m;
}

/** A row of pucuk merah, clipped, `long` tiles along x: green below, its new shoots red. */
export function pucukMerah(long: number, seed: number): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  if (isLean()) m.box([long, 0.5, 0.56], "#3f7a40");
  else {
    const n = Math.round(long / 1.35);
    for (let i = 0; i < n; i++) {
      const p = plant("clipped", seed * 31 + i);
      p.position.x = ((i + 0.5) / n - 0.5) * long;
      p.scale.set((long / n) * 1.02, 0.96, 1);
      m.add(p);
    }
  }
  const pos: [number[], number[]] = [[], []];
  for (let k = 0; k < long * (isLean() ? 6 : 20); k++) {
    const x = (rnd() - 0.5) * long * 0.98;
    // Most stand on top; some look out at the side one sees.
    const [y, z] = k % 4 ? [0.47 + rnd() * 0.05, (rnd() - 0.5) * 0.56] : [0.28 + rnd() * 0.15, 0.32];
    const [a, tall] = [rnd() * 6.28, 0.1 + rnd() * 0.08];
    const [dx, dz] = [Math.cos(a) * 0.045, Math.sin(a) * 0.045];
    pos[k % 2]!.push(
      x - dx,
      y,
      z - dz,
      x + dx,
      y,
      z + dz,
      x + (rnd() - 0.5) * 0.08,
      y + tall,
      z + (rnd() - 0.5) * 0.08,
    );
  }
  foliage(m, pos[0], "#d8462f");
  foliage(m, pos[1], "#ef7a4a");
  return m;
}

/** A fence of split bamboo, `long` tiles along x, tied to two rails. */
export function pagar(long: number): Kit {
  const m = new Kit();
  const pos: [number[], number[], number[]] = [[], [], []];
  const n = long * (isLean() ? 2 : 3);
  // Each split is a face and a cut top, drawn from both sides: there are a great many of them.
  for (let i = 0; i < n; i++) {
    const x = -long / 2 + ((i + 0.5) / n) * long;
    const [h, w] = [0.5 + (i % 3) * 0.045, 0.085];
    pos[i % 3]!.push(x - w, 0, 0, x + w, 0, 0, x + w, h, 0, x - w, 0, 0, x + w, h, 0, x - w, h - 0.05, 0);
  }
  pos.forEach((p, i) => void foliage(m, p, ["#b39a5c", "#a58c50", "#bda668"][i]!));
  for (const y of [0.15, 0.38])
    for (const z of [-0.025, 0.025]) m.box([long, 0.045, 0.03], "#8f7840", [0, y, z]);
  return m;
}

/** Kembang sepatu, hibiscus: the town's own flowering bush. */
export function kembangSepatu(seed: number, size: number): Kit {
  const m = new Kit();
  if (isLean()) m.ball(0.34 * size, "#467a44", [0, 0.24 * size, 0], [1.1, 0.8, 1]);
  else m.add(plant("bloom", seed, size));
  return m;
}

/** Heliconia and keladi: a low bed of big leaves and red beaks, for a corner. In winter only its stalks. */
export function semak(seed: number, isCold: boolean): Kit {
  const m = new Kit();
  const rnd = seeded(seed);
  const pos: [number[], number[]] = [[], []];
  for (let i = 0; i < (isLean() ? 5 : 11); i++) {
    const a = rnd() * 6.28;
    const [x, z] = [(rnd() - 0.5) * 0.6, (rnd() - 0.5) * 0.6];
    const h = (0.35 + rnd() * 0.35) * (isCold ? 0.4 : 1);
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const mid = [x + dx * 0.16, h * 0.8, z + dz * 0.16] as const;
    const tip = [x + dx * 0.34, h, z + dz * 0.34] as const;
    const w = isCold ? 0.03 : 0.09;
    pos[i % 2]!.push(
      x,
      0,
      z,
      mid[0] - dz * w,
      mid[1],
      mid[2] + dx * w,
      ...tip,
      x,
      0,
      z,
      ...tip,
      mid[0] + dz * w,
      mid[1],
      mid[2] - dx * w,
    );
    if (i % 4 === 0 && !isCold)
      for (let k = 0; k < 3; k++)
        m.box([0.1, 0.035, 0.035], k % 2 ? SAFFRON : HIBISCUS, [
          x + (k % 2 ? 0.03 : -0.03),
          h * 0.7 + k * 0.05,
          z,
        ]);
  }
  foliage(m, pos[0], isCold ? "#8a7a4e" : "#4f9a45");
  foliage(m, pos[1], isCold ? "#9a8a5a" : "#6cb04f");
  return m;
}
