/**
 * What a bycykel and a motorcycle are put together from. A car is a skin over its lines (`car3d-skin.ts`); a frame of
 * tubes is drawn piece by piece instead: tubes along a path, tanks and saddles by their cross-sections, plates, round
 * things on an axle, and wheels one looks through. Everything is in tiles, in the vehicle's own space: +x ahead, y up
 * from the road, +z its right. The triangles are the cars' (`car3d-mesh.ts`), so they shade, shine and take snow alike.
 *
 * A lean one is the same calls with fewer sides to everything, and what is marked `near` left out.
 */
import * as THREE from "three";
import type { P2 } from "../../art/car-lines.ts";
import { type Facet, geometryOf, type P3, slab, triangles } from "./car3d-mesh.ts";
import type { Lamp } from "./car3d-paint.ts";
import type { Dress } from "./car3d-parts.ts";
import { Sheet } from "./car3d-sheet.ts";
import { CHROME, INK, STEEL } from "./car3d-skin.ts";

/** What each metal mirrors (`car3d-paint.ts`). */
const METAL: Record<string, number> = { [CHROME]: 3, [STEEL]: 2.6 };
/** Facets that meet at less than this (radians) are one curve: a tube has few sides, a block has edges. */
const ROUND = 1.15;
const SHARP = 0.6;
/** How far in front of its glass a lamp burns. */
const GLOWS = 0.003;

/** What turns on its own: the fork with all that is on it, either wheel, the pedals. The stand is there when it is down. */
export type Part = "frame" | "fork" | "front" | "rear" | "cranks" | "stand";
const PARTS: readonly Part[] = ["frame", "fork", "front", "rear", "cranks", "stand"];

export interface Finish {
  shine?: number;
  region?: string;
  lamp?: Lamp;
  /** Only on the full build. */
  near?: boolean;
}

/** Half a wheel is `half` wide; `rim` is where the tyre ends, `r` where it meets the road. */
export interface Hub {
  x: number;
  r: number;
  half: number;
  rim: number;
}

/** A cross-section, square to the way ahead: its middle, how far out, up and down it goes, and how square it is (2 is round). */
export interface Rib {
  at: P2;
  out: number;
  up: number;
  down?: number;
  square?: number;
  /** Only on the full build. */
  near?: boolean;
}

const TYRE = "#26252c";

const v = (p: P3): THREE.Vector3 => new THREE.Vector3(...p);
const p3 = (p: THREE.Vector3): P3 => [p.x, p.y, p.z];
const mean = (points: readonly P3[]): P3 => {
  const at = (i: 0 | 1 | 2) => points.reduce((s, p) => s + p[i], 0) / points.length;
  return [at(0), at(1), at(2)];
};
/** The same on the left. */
export const left = ([x, y, z]: P3): P3 => [x, y, -z];
const NOWHERE: [P2, P2, P2] = [
  [0, 0],
  [0, 0],
  [0, 0],
];

export class Works {
  readonly sheet: Sheet;
  private readonly round = new Map<Part, Facet[]>(PARTS.map((p) => [p, []]));
  private readonly sharp = new Map<Part, Facet[]>(PARTS.map((p) => [p, []]));
  readonly glass: Facet[] = [];
  readonly lamps: Record<"frame" | "fork", Map<Lamp, Facet[]>> = { frame: new Map(), fork: new Map() };
  readonly exhaust: THREE.Vector3[] = [];
  private patch = 0;

  constructor(
    readonly paint: string,
    /** How deep its paint shines. */
    readonly polish: number,
    readonly lean: boolean,
  ) {
    this.sheet = lean ? new Sheet(256, 128) : new Sheet(512, 256);
  }

  /** What `part` comes to, moved by `by` so that what it turns about is its origin. */
  geometry(part: Part, by: P3 = [0, 0, 0]): THREE.BufferGeometry[] {
    return [[this.round.get(part)!, ROUND] as const, [this.sharp.get(part)!, SHARP] as const].flatMap(
      ([facets, crease]) => (facets.length ? [geometryOf(facets, this.sheet, crease).translate(...by)] : []),
    );
  }

  private skips(o: Finish): boolean {
    return this.lean && !!o.near;
  }

  /** One triangle looking towards `facing`. */
  tri(
    part: Part,
    points: [P3, P3, P3],
    color: string,
    facing: P3,
    o: Finish & { uv?: [P2, P2, P2]; into?: Facet[]; sharp?: boolean } = {},
  ): void {
    const [a, b, c] = points;
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const n: P3 = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
    const size = Math.hypot(...n);
    if (size < 1e-8) return;
    const flip = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2] < 0;
    const order = <T>([p, q, r]: readonly [T, T, T]): [T, T, T] => (flip ? [p, r, q] : [p, q, r]);
    const facet: Facet = {
      p: order(points),
      uv: order(o.uv ?? NOWHERE),
      color,
      region: o.region ?? "white",
      shine: METAL[color] ?? (color === this.paint ? this.polish : (o.shine ?? 0)),
      roofed: false,
      patch: this.patch,
      weight: 1,
    };
    (o.into ?? (o.sharp ? this.sharp : this.round).get(part)!).push(facet);
    if (o.lamp && (part === "frame" || part === "fork")) {
      const by = ((flip ? -1 : 1) * GLOWS) / size;
      const burning: Facet = {
        ...facet,
        p: facet.p.map(([x, y, z]): P3 => [x + n[0] * by, y + n[1] * by, z + n[2] * by]) as [P3, P3, P3],
      };
      // The brakes burn with the tail.
      for (const lamp of o.lamp === "tail" ? (["tail", "brake"] as const) : [o.lamp]) {
        const list = this.lamps[part].get(lamp) ?? [];
        this.lamps[part].set(lamp, [...list, burning]);
      }
    }
  }

  quad(
    part: Part,
    [a, b, c, d]: readonly [P3, P3, P3, P3],
    color: string,
    facing: P3,
    { uv, ...o }: Finish & { uv?: readonly [P2, P2, P2, P2]; into?: Facet[]; sharp?: boolean } = {},
  ): void {
    this.tri(part, [a, b, c], color, facing, { ...o, ...(uv && { uv: [uv[0], uv[1], uv[2]] }) });
    this.tri(part, [a, c, d], color, facing, { ...o, ...(uv && { uv: [uv[0], uv[2], uv[3]] }) });
  }

  /**
   * A tube through `points`, as thick as `r` says all along or at each: a number, or how far it goes to the sides and
   * up and down. On a lean one it has `few` sides. Its `ends` are shut where they show, and
   * of its points a lean one may keep only the `rough` ones.
   */
  tube(
    part: Part,
    points: readonly P3[],
    r: number | readonly (number | P2)[],
    color: string,
    {
      sides = 6,
      few = 3,
      ends = false,
      rough,
      ...o
    }: Finish & { sides?: number; few?: number; ends?: boolean; rough?: readonly number[] } = {},
  ): void {
    if (this.skips(o)) return;
    if (this.lean && rough) {
      const some = <T>(list: readonly T[]) => rough.map((i) => list[i]!);
      this.tube(part, some(points), typeof r === "number" ? r : some(r), color, { few, ends, ...o });
      return;
    }
    this.patch++;
    const n = this.lean ? few : sides;
    const at = points.map(v);
    const across = new THREE.Vector3();
    const rings = at.map((p, i) => {
      const along = at[Math.min(at.length - 1, i + 1)]!.clone()
        .sub(at[Math.max(0, i - 1)]!)
        .normalize();
      if (!i) across.set(0, 0, 1).addScaledVector(along, -along.z);
      if (!i && across.length() < 0.5) across.set(1, 0, 0);
      across.addScaledVector(along, -across.dot(along)).normalize();
      const up = new THREE.Vector3().crossVectors(along, across);
      const wide = typeof r === "number" ? r : r[i]!;
      const [a, b] = typeof wide === "number" ? [wide, wide] : wide;
      return Array.from({ length: n }, (_, k): P3 => {
        const t = ((k + 0.5) / n) * Math.PI * 2;
        return p3(
          p
            .clone()
            .addScaledVector(across, Math.cos(t) * a)
            .addScaledVector(up, Math.sin(t) * b),
        );
      });
    });
    this.between(part, rings, points, () => color, o, !ends);
  }

  /** Rings joined to each other, round `middles`, and shut at the ends unless `open`. */
  private between(
    part: Part,
    rings: readonly P3[][],
    middles: readonly P3[],
    colorOf: (ring: number, side: number) => string,
    o: Finish = {},
    open = false,
  ): void {
    const n = rings[0]!.length;
    for (let i = 0; i + 1 < rings.length; i++) {
      const mid = mean([middles[i]!, middles[i + 1]!]);
      for (let k = 0; k < n; k++) {
        const q = [
          rings[i]![k]!,
          rings[i]![(k + 1) % n]!,
          rings[i + 1]![(k + 1) % n]!,
          rings[i + 1]![k]!,
        ] as const;
        const m = mean(q);
        this.quad(part, q, colorOf(i, k), [m[0] - mid[0], m[1] - mid[1], m[2] - mid[2]], o);
      }
    }
    if (open) return;
    this.patch++;
    for (const [end, next] of [
      [0, 1],
      [rings.length - 1, rings.length - 2],
    ] as const) {
      const [m, k] = [middles[end]!, middles[next]!];
      const ring = rings[end]!;
      for (let s = 1; s + 1 < n; s++)
        this.tri(
          part,
          [ring[0]!, ring[s]!, ring[s + 1]!],
          colorOf(Math.min(end, next), s),
          [m[0] - k[0], m[1] - k[1], m[2] - k[2]],
          o,
        );
    }
  }

  /** A tank, a saddle: cross-sections from front to back. `color` may go by how far round one is, 0 the right side, a quarter the top. */
  loft(
    part: Part,
    all: readonly Rib[],
    color: string | ((round: number, rib: number) => string),
    { sides = 10, few = 6, ...o }: Finish & { sides?: number; few?: number } = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const n = this.lean ? few : sides;
    const ribs = this.lean ? all.filter((r) => !r.near) : all;
    const rings = ribs.map(({ at: [x, y], out, up, down = up, square = 2 }) =>
      Array.from({ length: n }, (_, k): P3 => {
        const t = ((k + 0.5) / n) * Math.PI * 2;
        const pull = (c: number) => Math.sign(c) * Math.abs(c) ** (2 / square);
        const s = pull(Math.sin(t));
        return [x, y + s * (s > 0 ? up : down), pull(Math.cos(t)) * out];
      }),
    );
    const colorOf = typeof color === "string" ? () => color : (i: number, k: number) => color((k + 1) / n, i);
    this.between(
      part,
      rings,
      ribs.map(({ at: [x, y] }): P3 => [x, y, 0]),
      colorOf,
      o,
    );
  }

  /** Something turned: `[how far along, radius]` from `at` on along `way`. A radius of nothing shuts it. */
  lathe(
    part: Part,
    at: P3,
    way: P3,
    profile: readonly P2[],
    color: string | readonly string[],
    { sides = 10, few = 6, ...o }: Finish & { sides?: number; few?: number } = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const n = this.lean ? few : sides;
    const along = v(way).normalize();
    const u = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y);
    if (u.length() < 0.3) u.set(1, 0, 0).addScaledVector(along, -along.x);
    u.normalize();
    const w = new THREE.Vector3().crossVectors(along, u);
    const spot = ([d, r]: P2, k: number): P3 => {
      const t = ((k + 0.5) / n) * Math.PI * 2;
      return p3(
        v(at)
          .addScaledVector(along, d)
          .addScaledVector(u, Math.cos(t) * r)
          .addScaledVector(w, Math.sin(t) * r),
      );
    };
    for (let i = 0; i + 1 < profile.length; i++) {
      const [a, b] = [profile[i]!, profile[i + 1]!];
      const [dd, dr] = [b[0] - a[0], b[1] - a[1]];
      for (let k = 0; k < n; k++) {
        const t = ((k + 1) / n) * Math.PI * 2;
        // Outwards is to one's right hand going along the profile.
        const facing = u
          .clone()
          .multiplyScalar(Math.cos(t) * dd)
          .addScaledVector(w, Math.sin(t) * dd)
          .addScaledVector(along, -dr);
        this.quad(
          part,
          [spot(a, k), spot(a, k + 1), spot(b, k + 1), spot(b, k)],
          typeof color === "string" ? color : color[i]!,
          p3(facing),
          o,
        );
      }
    }
  }

  /** A flat round face of radius `r` looking `way`, with a picture on it or none. */
  face(
    part: Part,
    at: P3,
    way: P3,
    r: number,
    color: string,
    { sides = 12, few = 6, ...o }: Finish & { sides?: number; few?: number } = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const n = this.lean ? few : sides;
    const along = v(way).normalize();
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(along, -along.y);
    if (up.length() < 0.05) up.set(1, 0, 0);
    up.normalize();
    const right = new THREE.Vector3().crossVectors(up, along);
    const spot = (k: number): [P3, P2] => {
      const t = ((k + 0.5) / n) * Math.PI * 2;
      const [c, s] = [Math.cos(t), Math.sin(t)];
      return [
        p3(
          v(at)
            .addScaledVector(right, c * r)
            .addScaledVector(up, s * r),
        ),
        [0.5 + c / 2, 0.5 + s / 2],
      ];
    };
    for (let k = 1; k + 1 < n; k++) {
      const [a, b, c] = [spot(0), spot(k), spot(k + 1)];
      this.tri(part, [a[0], b[0], c[0]], color, way, { ...o, uv: [a[1], b[1], c[1]] });
    }
  }

  /** A block by its middle, `size` along, up and across, its edges cut by `cut`; turned nose up by `pitch`. */
  block(
    part: Part,
    size: P3,
    color: string,
    at: P3,
    { cut = 0.008, pitch = 0, yaw = 0, ...o }: Finish & { cut?: number; pitch?: number; yaw?: number } = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const g = slab(...size, this.lean ? 0 : cut);
    const flat = g.index ? g.toNonIndexed() : g;
    flat.applyMatrix4(
      new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, yaw, pitch, "YZX")).setPosition(...at),
    );
    const place = flat.getAttribute("position");
    const corner = (i: number): P3 => [place.getX(i), place.getY(i), place.getZ(i)];
    for (let i = 0; i < place.count; i += 3) {
      const q: [P3, P3, P3] = [corner(i), corner(i + 1), corner(i + 2)];
      const m = mean(q);
      this.tri(part, q, color, [m[0] - at[0], m[1] - at[1], m[2] - at[2]], { ...o, sharp: true });
    }
    if (flat !== g) flat.dispose();
    g.dispose();
  }

  /** A plate cut to an outline seen from the side, from `z0` out to `z1`. */
  plate(part: Part, shape: readonly P2[], z0: number, z1: number, color: string, o: Finish = {}): void {
    if (this.skips(o)) return;
    this.patch++;
    const mid = mean(shape.map(([x, y]): P3 => [x, y, 0]));
    for (const [z, way] of [
      [z0, Math.sign(z0 - z1)],
      [z1, Math.sign(z1 - z0)],
    ] as const)
      for (const t of triangles(shape)) {
        const q = t.map((i): P3 => [...shape[i]!, z]) as [P3, P3, P3];
        this.tri(part, q, color, [0, 0, way], { ...o, sharp: true });
      }
    if (this.lean) return;
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      this.quad(
        part,
        [
          [...a, z0],
          [...b, z0],
          [...b, z1],
          [...a, z1],
        ],
        color,
        [(a[0] + b[0]) / 2 - mid[0], (a[1] + b[1]) / 2 - mid[1], 0],
        { ...o, sharp: true },
      );
    });
  }

  /**
   * Bodywork: panels between rows of points on the right, and the same on the left. They face away from the middle line
   * at `core`'s height; `lined` is what is seen of them from the inside.
   */
  shell(
    part: Part,
    rows: readonly (readonly P3[])[],
    color: string | ((row: number, column: number) => string),
    { core, lined = INK, ...o }: Finish & { core: P2; lined?: string | null },
  ): void {
    if (this.skips(o)) return;
    for (const s of [1, -1]) {
      this.patch++;
      const at = ([x, y, z]: P3, by = 0): P3 => [x, y - by * 0.3, s * Math.max(0, z - by)];
      for (let i = 0; i + 1 < rows.length; i++)
        for (let k = 0; k + 1 < rows[i]!.length; k++) {
          const q = [rows[i]![k]!, rows[i]![k + 1]!, rows[i + 1]![k + 1]!, rows[i + 1]![k]!] as const;
          const paint = typeof color === "string" ? color : color(i, k);
          const m = mean(q.map((p) => at(p)));
          const out: P3 = [(m[0] - core[0]) * 0.35, m[1] - core[1], m[2] * 2.2];
          this.quad(part, [at(q[0]), at(q[1]), at(q[2]), at(q[3])], paint, out, { ...o, sharp: true });
          if (lined && !this.lean)
            this.quad(
              part,
              [at(q[0], 0.006), at(q[1], 0.006), at(q[2], 0.006), at(q[3], 0.006)],
              lined,
              [-out[0], -out[1], -out[2]],
              { sharp: true },
            );
        }
    }
  }

  /** A mudguard round the hub at `[x, y]`, from one angle to another (0 is ahead, up is a quarter): both its sides. */
  guard(
    part: Part,
    [x, y]: P2,
    r: number,
    [from, to]: P2,
    half: number,
    color: string,
    { skirt = 0.4, steps = 9, ...o }: Finish & { skirt?: number; steps?: number } = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const n = this.lean ? Math.ceil(steps / 2) : steps;
    const outside: P2[] = this.lean
      ? [
          [r, -half],
          [r, half],
        ]
      : [
          [r - half * skirt * 1.6, -half],
          [r - half * 0.18, -half * 0.78],
          [r - half * 0.18, half * 0.78],
          [r - half * skirt * 1.6, half],
        ];
    const inside: P2[] = [
      [outside[0]![0] - 0.004, -half],
      [outside[0]![0] - 0.004, half],
    ];
    const spot = ([d, z]: P2, k: number): P3 => {
      const t = from + ((to - from) * k) / n;
      return [x + Math.cos(t) * d, y + Math.sin(t) * d, z];
    };
    for (const [line, way, ink] of [
      [outside, 1, color],
      [inside, -1, INK],
    ] as const)
      for (let i = 0; i + 1 < line.length; i++)
        for (let k = 0; k < n; k++) {
          const [a, b] = [line[i]!, line[i + 1]!];
          const q = [spot(a, k), spot(a, k + 1), spot(b, k + 1), spot(b, k)] as const;
          const m = mean(q);
          this.quad(part, q, ink, [way * (m[0] - x), way * (m[1] - y), way * m[2] * 2], way > 0 ? o : {});
        }
  }

  /** A picture on a flat plate at `at` (its middle), `wide` along `across` and `high` along `up`, looking `way`. */
  picture(
    part: Part,
    region: string,
    at: P3,
    across: P3,
    up: P3,
    [wide, high]: P2,
    way: P3,
    o: Finish = {},
  ): void {
    if (this.skips(o)) return;
    this.patch++;
    const corner = (a: number, b: number): P3 =>
      p3(
        v(at)
          .addScaledVector(v(across).normalize(), a * wide)
          .addScaledVector(v(up).normalize(), b * high),
      );
    this.quad(
      part,
      [corner(-0.5, -0.5), corner(0.5, -0.5), corner(0.5, 0.5), corner(-0.5, 0.5)],
      "#ffffff",
      way,
      {
        ...o,
        region,
        sharp: true,
        uv: [
          [0, 0],
          [1, 0],
          [1, 1],
          [0, 1],
        ],
      },
    );
  }

  // MARK: wheels

  /** A tyre and its rim about their own hub, the axle along z; one looks through between the spokes. */
  tyre(part: "front" | "rear", { r, half, rim }: Hub, metal: string, deep = 0.016): void {
    this.patch++;
    const n = this.lean ? 11 : 14;
    const mid = (r + rim) / 2;
    const ring: [P2, string][] = this.lean
      ? [
          [[rim - deep * 0.6, -half], TYRE],
          [[r, 0], TYRE],
          [[rim - deep * 0.6, half], metal],
        ]
      : [
          [[rim - deep, -half * 0.5], metal],
          [[rim, -half * 0.72], TYRE],
          [[mid, -half], TYRE],
          [[r, 0], TYRE],
          [[mid, half], TYRE],
          [[rim, half * 0.72], metal],
          [[rim - deep, half * 0.5], metal],
        ];
    // A corner of it stands on the road, not a side.
    const spot = ([d, z]: P2, k: number): P3 => {
      const t = (k / n - 0.25) * Math.PI * 2;
      return [Math.cos(t) * d, Math.sin(t) * d, z];
    };
    ring.forEach(([a, color], i) => {
      const [b] = ring[(i + 1) % ring.length]!;
      const isInner = i === ring.length - 1;
      for (let k = 0; k < n; k++) {
        const q = [spot(a, k), spot(a, k + 1), spot(b, k + 1), spot(b, k)] as const;
        const [x, y, z] = mean(q);
        this.quad(part, q, color, isInner ? [-x, -y, 0] : [x * 0.6, y * 0.6, z * 4], {});
      }
    });
  }

  /** Thin ones, from alternate ends of the hub to the middle of the rim; three right across on a lean one. */
  spokes(
    part: "front" | "rear",
    { rim }: Hub,
    count: number,
    thick: number,
    color: string,
    hub = 0.02,
  ): void {
    const n = this.lean ? 3 : count;
    const w = thick / 2;
    const end = rim - 0.01;
    for (let i = 0; i < n; i++) {
      this.patch++;
      const t = ((i + 0.5) / n) * Math.PI * (this.lean ? 1 : 2);
      const [c, s] = [Math.cos(t), Math.sin(t)];
      const spot = (d: number, side: number, out: number): P3 => [c * d - s * side, s * d + c * side, out];
      if (this.lean) {
        for (const way of [1, -1])
          this.quad(part, [spot(-end, -w, 0), spot(-end, w, 0), spot(end, w, 0), spot(end, -w, 0)], color, [
            0,
            0,
            way,
          ]);
        continue;
      }
      const z = (i % 2 ? 1 : -1) * hub * 0.9;
      const [p, q, tip] = [
        spot(0.008, -w, z),
        spot(0.008, w, z),
        [spot(end, w, 0), spot(end, -w, 0)] as const,
      ];
      for (const way of [1, -1]) this.quad(part, [p, q, ...tip], color, [0, 0, way]);
    }
  }

  /** A hub, `half` out to either side. */
  hub(part: "front" | "rear", r: number, half: number, color: string, o: Finish = {}): void {
    this.lathe(
      part,
      [0, 0, 0],
      [0, 0, 1],
      [
        [-half, 0],
        [-half, r],
        [half, r],
        [half, 0],
      ],
      color,
      { sides: 8, few: 4, ...o },
    );
  }

  // MARK: lamps and plates

  /** Ribbed glass with the light in one corner. */
  lens(): string {
    return this.sheet.swatch("lens", 0.13, 0.13, [100, 100], (g) => {
      const light = g.createRadialGradient(42, 36, 6, 50, 50, 56);
      light.addColorStop(0, "#fffdf2");
      light.addColorStop(0.55, "#ece8d8");
      light.addColorStop(1, "#a9b3ba");
      g.fillStyle = light;
      g.fillRect(0, 0, 100, 100);
      g.fillStyle = "rgba(90,110,130,0.3)";
      for (let x = 12; x < 100; x += 12) g.fillRect(x, 0, 3, 100);
    });
  }

  /** A round headlamp in its bowl, `at` the middle of the glass, looking `way`. */
  headlamp(
    part: "frame" | "fork",
    at: P3,
    way: P3,
    r: number,
    bowl: string,
    { deep = r * 1.5, ring = CHROME } = {},
  ): void {
    const back = v(at).addScaledVector(v(way).normalize(), -deep);
    const profile: P2[] = [
      [0, 0],
      [deep * 0.12, r * 0.62],
      [deep * 0.7, r * 1.06],
      [deep * 1.02, r * 1.04],
    ];
    this.lathe(
      part,
      p3(back),
      way,
      this.lean ? [profile[0]!, profile[1]!, profile[3]!] : profile,
      [bowl, bowl, ring],
      {
        sides: 10,
        few: 6,
        shine: 0.8,
      },
    );
    this.face(part, at, way, r, "#ffffff", {
      sides: 10,
      few: 6,
      region: this.lens(),
      shine: 0.5,
      lamp: "head",
    });
  }

  /** What a clock shows: a white hand on black. */
  dial(part: Part, at: P3, way: P3, r: number): void {
    const region = this.sheet.swatch("dial", 0.07, 0.07, [100, 100], (g) => {
      g.fillStyle = "#e8e6dc";
      g.fillRect(0, 0, 100, 100);
      g.fillStyle = "#1b1a22";
      g.beginPath();
      g.arc(50, 50, 42, 0, 7);
      g.fill();
      g.strokeStyle = "#f4f1e6";
      g.lineWidth = 5;
      for (let i = 0; i <= 8; i++) {
        const t = Math.PI * (0.8 + (i / 8) * 1.4);
        g.beginPath();
        g.moveTo(50 + Math.cos(t) * 36, 50 + Math.sin(t) * 36);
        g.lineTo(50 + Math.cos(t) * 26, 50 + Math.sin(t) * 26);
        g.stroke();
      }
      g.strokeStyle = "#ff5a3c";
      g.lineWidth = 6;
      g.beginPath();
      g.moveTo(50, 50);
      g.lineTo(28, 34);
      g.stroke();
    });
    this.face(part, at, way, r, "#ffffff", { sides: 6, region, near: true, shine: 0.6 });
  }

  /** A number plate at the back, `[ground, ink]`. */
  plateAt(
    text: string,
    at: P3,
    tilt: number,
    [wide, high]: P2,
    [ground, ink]: readonly [string, string],
  ): void {
    const region = this.sheet.swatch("plate", wide, high, [200, (200 * high) / wide], (g, w, h) => {
      g.fillStyle = "#23222b";
      g.fillRect(0, 0, w, h);
      g.fillStyle = ground;
      g.fillRect(7, 7, w - 14, h - 14);
      g.fillStyle = ink;
      g.font = `900 ${h * 0.62}px 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(text, w / 2, h * 0.54, w - 26);
    });
    const up: P3 = [Math.sin(tilt), Math.cos(tilt), 0];
    const way: P3 = [-Math.cos(tilt), Math.sin(tilt), 0];
    this.block(
      "frame",
      [0.006, high * 1.04, wide * 1.04],
      INK,
      [at[0] - way[0] * 0.006, at[1] - way[1] * 0.006, 0],
      {
        cut: 0,
        pitch: -tilt,
        near: true,
      },
    );
    this.picture("frame", region, at, [0, 0, 1], up, [wide, high], way);
  }

  /** Something on both sides. */
  both(draw: (s: 1 | -1) => void): void {
    draw(1);
    draw(-1);
  }
}

// MARK: a design

/** People in the open stand next to people on foot, and are nearly as big. */
export const SIZE = 0.9;

/** Somebody's place: the top of the cushion, how far the back leans, and the knees out. All in the vehicle's space. */
export interface Place {
  at: P3;
  size: number;
  /** Which way they face, from straight ahead towards the right. */
  facing?: number;
  lean: number;
  knees: number;
  /** The right one and the left one. */
  hands: [P3, P3];
  /** Left out: on the pedals. */
  feet?: [P3, P3];
}

export interface Bike {
  polish: number;
  front: Hub;
  rear: Hub;
  /** The steering: how far it leans back, and how far ahead of it the hub is. */
  rake: number;
  trail: number;
  /** The pedals: their axle, how long the cranks are, how far out the pedals, and tiles to a turn of them; none turn on what has an engine. */
  pedals?: { at: P2; crank: number; out: number; turn: number };
  /** What stands under it when it is parked: how far over it leans on it, and where its foot is, to the left. */
  stand: { lean: number; foot: P2 };
  driver: Place;
  guest: Place;
  /** At a stop: where the hips go, and how far out and ahead the feet are on the ground (the left one, or both). */
  stop: { hips: P2; out: number; ahead: number; both: boolean; lean: number };
  build(w: Works, dress: Dress): void;
}

/** A point on the right, and the same on the left. */
export const pair = (p: P3): [P3, P3] => [p, left(p)];
/** A path, written "x,y,z x,y,z"; `s` is the side it is on, for what there are two of. */
export const way = (path: string, s: 1 | -1 = 1): P3[] =>
  path.split(" ").map((p): P3 => {
    const [x, y, z] = p.split(",");
    return [Number(x), Number(y), s * Number(z)];
  });
/** A degree. */
export const D = Math.PI / 180;
