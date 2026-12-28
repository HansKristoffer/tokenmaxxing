/**
 * How a car is made: a skin pulled over the lines it is drawn up in (`art/car-lines.ts`), a side view, a plan and a
 * cross-section, the way a real one is. Everything is given in the real car's metres (`x` back from the nose, `y` up from
 * the road, `z` out to the right) and lands in tiles at the size the catalogue gives.
 *
 * - The body is ribs across the car, one at every bend of its lines and close together round the arches: up the flank,
 *   over the shoulder and across the deck to the middle.
 * - The cabin is the roof line with a width that gets less going up; its windows are cut out of the sides and the glass is
 *   set in behind a rubber line.
 * - What is on it (`lay`) is a flat outline in one of the four views, cut against the skin's own triangles and lifted off
 *   them: a stripe or a lamp follows every curve, and is shaded like what is under it.
 *
 * A lean car, for Medium and for far off, is the same calls. The skin has fewer ribs, and what would be laid on or bolted
 * on is painted on its sheet instead, unless it is part of the outline (`far: "stay"`).
 */
import type { CarModel } from "@tokenmaxxing/core/cars.ts";
import * as THREE from "three";
import { along, at, type CarLines, inwards, type P2, windowsOf } from "../../art/car-lines.ts";
import { area, type Facet, inside, type P3, shares, slab, triangles } from "./car3d-mesh.ts";
import type { Lamp } from "./car3d-paint.ts";
import { Sheet } from "./car3d-sheet.ts";

export type { P2 } from "../../art/car-lines.ts";
export type { P3 } from "./car3d-mesh.ts";
export type { Lamp } from "./car3d-paint.ts";

export const INK = "#1d1c24";
export const TRIM = "#33323c";
export const CHROME = "#dfe5e8";
export const STEEL = "#a9b2ba";
const RUBBER = "#24232c";
export const INSIDE = "#2a2831";

/** What each metal mirrors (`car3d-paint.ts`). */
const METAL: Record<string, number> = { [CHROME]: 3, [STEEL]: 2.6 };

export type View = "side" | "top" | "front" | "back";
/** Towards whoever looks at a view, and which two measures it shows. */
const VIEWS: Record<View, { away: P3; u: 0 | 2; v: 1 | 2 }> = {
  side: { away: [0, 0, 1], u: 0, v: 1 },
  top: { away: [0, 1, 0], u: 0, v: 2 },
  front: { away: [-1, 0, 0], u: 2, v: 1 },
  back: { away: [1, 0, 0], u: 2, v: 1 },
};

export interface Finish {
  shine?: number;
  region?: string;
  uv?: readonly P2[];
}
/** What a bolted-on piece does on a lean car: it stays, or it is painted on the end it is on. Left out: it goes. */
export interface Far {
  far?: "stay" | "draw";
}

interface TriOptions extends Finish {
  into?: Facet[];
  /** On the skin: it takes the drawing of that view, and things can be laid on it. */
  view?: View;
  /** On a bumper: things can be laid on it (`on: "bumper"`). */
  bumper?: View;
  weight?: number;
  /** Known to be in the cabin: its floor and its lining. */
  roofed?: boolean;
  over?: { facet: Facet; at: readonly P3[] };
}

export interface LayOptions extends Finish {
  /** How far off the skin, metres; with `thick` it stands out that much more, with an edge round it. */
  lift?: number;
  thick?: number;
  /** One shape where it is drawn, or its mirror image on the car's other side as well. The flanks are "both" unless told. */
  sides?: "both" | "right" | "left" | "one";
  /** A swatch across a box of the view, `[u0, v0, u1, v1]`. */
  map?: { region: string; box: readonly [number, number, number, number] };
  lamp?: Lamp;
  on?: "skin" | "bumper";
}

/** One place the skin is cut across. */
interface Rib {
  x: number;
  /** The skin's lower edge there. */
  low: number;
  /** At a bend of the car's lines; the others only follow a wheel arch. */
  bend: boolean;
  arch?: 0 | 1;
}

interface Patch {
  /** Metres. */
  p: [P3, P3, P3];
  n: P3;
  bumper: boolean;
  facet: Facet;
}

/** This far in from the cabin's roof and its sides, metres, is indoors: the skin itself is not, its rounded edges included. */
const IN_ROOF = 0.12;
const IN_SIDE = 0.03;
/** The arch's outline, in steps: in full, and lean. */
const ARCH_STEPS = [10, 6] as const;
/** The deck is cut at these shares of the way out from the middle; inside of the second one it goes under the cabin. */
const DECK = [
  [1, 0.88, 0.5, 0],
  [1, 0.88, 0],
] as const;
/** Bends nearer to each other than this are one, metres, and one as slight as this is none. */
const NEAR = [0.03, 0.07] as const;
const SLIGHT = [0.006, 0.018] as const;
/** On a lean car: how much sooner a facet counts as part of the nose or the tail than of the flank or the bonnet. */
const END_ON = 1.5;
/** The canvas a car is drawn on. */
const SHEET = [
  [1024, 512],
  [512, 256],
] as const;

export class CarSkin {
  readonly sheet: Sheet;
  readonly solid: Facet[] = [];
  readonly glass: Facet[] = [];
  readonly lamps = new Map<Lamp, Facet[]>();
  /** Tiles, in the car's own space. */
  readonly exhaust: THREE.Vector3[] = [];
  /** Tiles to a metre: along, up and out. */
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
  /** Tiles, front and rear. */
  readonly radius: P2;
  readonly tyre: P2;
  private readonly tier: 0 | 1;
  private readonly patches: Record<View, Patch[]> = { side: [], top: [], front: [], back: [] };
  private patch = 0;

  constructor(
    model: Pick<CarModel, "length" | "width" | "height">,
    readonly lines: CarLines,
    readonly paint: string,
    readonly lean = false,
  ) {
    const { L, W, H, r, tyre, big = 1.02 } = lines;
    this.tier = lean ? 1 : 0;
    this.sx = model.length / L;
    this.sy = model.height / H;
    this.sz = model.width / W;
    this.radius = [r[0] * this.sy * big, r[1] * this.sy * big];
    this.tyre = [tyre[0] * this.sz * 1.1, tyre[1] * this.sz * 1.1];
    this.sheet = new Sheet(SHEET[this.tier][0], SHEET[this.tier][1]);
    const ground = lean ? paint : undefined;
    const end = model.width / (lean ? 1 : 2);
    this.sheet.add("side", model.length, model.height, { ground });
    this.sheet.add("top", model.length, model.width / 2, { ground });
    this.sheet.add("front", end, model.height, { ground });
    this.sheet.add("back", end, model.height, { ground });
  }

  /** Metres to tiles: the middle of the car at the origin, its nose at +x. */
  tiles([x, y, z]: P3): P3 {
    return [(this.lines.L / 2 - x) * this.sx, y * this.sy, z * this.sz];
  }
  point(x: number, y: number, z: number): THREE.Vector3 {
    return new THREE.Vector3(...this.tiles([x, y, z]));
  }
  private metres(x: number, y: number, z: number): P3 {
    return [this.lines.L / 2 - x / this.sx, y / this.sy, z / this.sz];
  }

  // MARK: triangles

  private gleam(color: string, asked = 0): number {
    return METAL[color] ?? (color === this.paint ? this.lines.polish : asked);
  }

  /** Whether all of it is well inside the cabin: under the roof, and in from its sides. */
  private isRoofed(points: readonly P3[]): boolean {
    const { roof, half, lean } = this.lines.cabin;
    const belt = Math.min(roof[0]![1], roof.at(-1)![1]);
    return points.every(([x, y, z]) => {
      if (x < roof[0]![0] || x > roof.at(-1)![0] || y > along(roof, x) - IN_ROOF) return false;
      return Math.abs(z) < at(half, x) - Math.max(0, y - belt) * lean - IN_SIDE;
    });
  }

  /** Where a point is on a view's drawing. The two flanks share one; so do the halves of the rest, on a car in full. */
  private spot(view: View, [x, y, z]: P3): P2 {
    const { L, W, H } = this.lines;
    if (view === "side") return [x / L, y / H];
    if (view === "top") return [x / L, Math.abs(z) / (W / 2)];
    if (this.lean) return [0.5 + (view === "front" ? -z : z) / W, y / H];
    return [Math.abs(z) / (W / 2), y / H];
  }

  /** One triangle, turned to look towards `facing` (metres, of any length). */
  tri(a: P3, b: P3, c: P3, color: string, facing: P3, o: TriOptions = {}): void {
    const u: P3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const v: P3 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n: P3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const size = Math.hypot(...n);
    if (size < 1e-7) return;
    const out = n[0] * facing[0] + n[1] * facing[1] + n[2] * facing[2] >= 0 ? 1 : -1;
    const normal: P3 = [(out * n[0]) / size, (out * n[1]) / size, (out * n[2]) / size];
    const points: [P3, P3, P3] = [a, b, c];
    // A lean car's drawing is seen from where its skin faces most: round the corner of the nose, from ahead.
    const view = o.view && this.lean ? this.faces(normal) : o.view;
    if (o.view && this.lean && color !== this.paint) this.wash(view!, points, color);
    const uv =
      o.uv ?? (view ? points.map((p) => this.spot(view, p)) : [[0, 0] as P2, [0, 0] as P2, [0, 0] as P2]);
    // Metres run from the nose back and tiles from the tail forwards: what winds one way in these does the other in those.
    const order = out > 0 ? ([0, 2, 1] as const) : ([0, 1, 2] as const);
    const pick = <T>(list: readonly T[]): [T, T, T] => [list[order[0]]!, list[order[1]]!, list[order[2]]!];
    const facet: Facet = {
      p: pick(points.map((p) => this.tiles(p))),
      uv: pick(uv),
      color: view && this.lean ? "#ffffff" : color,
      region: o.region ?? view ?? "white",
      shine: view && this.lean ? this.lines.polish : this.gleam(color, o.shine),
      roofed: o.roofed || o.into === this.glass || this.isRoofed(points),
      patch: this.patch,
      weight: o.weight ?? 1,
      ...(o.over && { on: { facet: o.over.facet, at: pick(o.over.at) } }),
    };
    (o.into ?? this.solid).push(facet);
    const seen = o.view ?? o.bumper;
    if (seen && !o.into) this.patches[seen].push({ p: points, n: normal, bumper: !o.view, facet });
  }

  quad(a: P3, b: P3, c: P3, d: P3, color: string, facing: P3, { uv, ...o }: TriOptions = {}): void {
    this.tri(a, b, c, color, facing, uv ? { ...o, uv: [uv[0]!, uv[1]!, uv[2]!] } : o);
    this.tri(a, c, d, color, facing, uv ? { ...o, uv: [uv[0]!, uv[2]!, uv[3]!] } : o);
  }

  /** What comes next is a piece of its own, shaded apart from what came before. */
  piece(): void {
    this.patch++;
  }

  private faces(n: P3): View {
    const ahead = Math.abs(n[0]) * END_ON;
    if (ahead > Math.abs(n[1]) && ahead > Math.abs(n[2])) return n[0] < 0 ? "front" : "back";
    return Math.abs(n[1]) > Math.abs(n[2]) ? "top" : "side";
  }

  // MARK: on the sheet

  /** Paints on a view's drawing, in metres with y up; on a nose or a tail `x` is out from the middle, both ways. */
  draw(view: View, ink: (g: CanvasRenderingContext2D) => void, sides: "both" | "one" = "both"): void {
    const { L, W, H } = this.lines;
    const end = view === "front" || view === "back";
    if (view === "side") {
      this.upright(view, L, H, 0, 1, ink);
      return;
    }
    if (!end || !this.lean) {
      // Half of it is all there is, and its other half begins right past the edge.
      const [w, h] = end ? [W / 2, H] : [L, W / 2];
      this.upright(view, w, h, 0, 1, ink);
      this.upright(view, w, h, 0, 1, (g) => {
        g.scale(end ? -1 : 1, end ? 1 : -1);
        ink(g);
      });
      return;
    }
    // The whole width of it here, as whoever looks at that end has it: the car's right is on their left at the front.
    const right = view === "front" ? -1 : 1;
    this.upright(view, W, H, W / 2, right, ink);
    if (sides === "both") this.upright(view, W, H, W / 2, -right, ink);
  }
  private upright(
    view: View,
    w: number,
    h: number,
    from: number,
    way: number,
    ink: (g: CanvasRenderingContext2D) => void,
  ): void {
    this.sheet.ink(view, w, h, (g) => {
      g.translate(from, h);
      g.scale(way, -1);
      ink(g);
    });
  }

  private wash(view: View, points: readonly P3[], color: string): void {
    const { u, v } = VIEWS[view];
    const flat = points.map((p): P2 => [p[u], view === "top" ? Math.abs(p[v]) : p[v]]);
    this.draw(
      view,
      (g) => {
        outline(g, flat);
        g.fillStyle = g.strokeStyle = color;
        g.lineWidth = 0.012;
        g.stroke();
        g.fill();
      },
      "one",
    );
  }

  // MARK: the lower body

  spine(x: number): number {
    return along(this.lines.spine, x);
  }
  rail(x: number): number {
    return this.lines.rail ? along(this.lines.rail, x) : this.spine(x) - 0.03;
  }
  /** How high the bonnet or the boot is, `z` out from the middle. */
  deck(x: number, z: number): number {
    const edge = this.flank(x, this.rail(x));
    const [mid, top] = [this.spine(x), this.rail(x)];
    return mid + (top - mid) * Math.min(1, Math.abs(z) / edge) ** this.lines.roll;
  }
  /** How far out the flank is. */
  flank(x: number, y: number): number {
    const { plan, flank, sill, hips = [] } = this.lines;
    const k = (y - sill) / Math.max(0.01, this.rail(x) - sill);
    let z = along(plan, x) - along(flank, Math.max(0, Math.min(1, k)));
    for (const [hx, hy, rx, ry, out] of hips) {
      const d = ((x - hx) / rx) ** 2 + ((y - hy) / ry) ** 2;
      if (d < 1) z += out * (1 - d) ** 2;
    }
    return z;
  }
  /** A point of the flank, on the right: where `x` is once the nose and the tail have their profile. */
  contour(x: number, y: number): P3 {
    return [this.leaned(x, y), y, this.flank(x, y)];
  }
  private leaned(x: number, y: number): number {
    const { nose, tail, L, axles } = this.lines;
    const ahead = Math.min(0.7, axles[0] - this.arch(0).rx - 0.02);
    if (x < ahead) return x + along(nose, y) * (1 - x / ahead);
    const behind = Math.min(0.7, L - axles[1] - this.arch(1).rx - 0.02);
    if (L - x < behind) return x - along(tail, y) * (1 - (L - x) / behind);
    return x;
  }

  /** The arch over a wheel: its hub, and its reach along and up, metres. */
  arch(i: 0 | 1): { x: number; y: number; rx: number; ry: number } {
    const r = this.radius[i] + (this.lines.gap ?? 0.022);
    return { x: this.lines.axles[i], y: this.radius[i] / this.sy, rx: r / this.sx, ry: r / this.sy };
  }
  /** Its outline, in reaches from the hub. */
  archLine(i: 0 | 1): P2[] {
    const own = this.lines.arch?.[i];
    if (own) return own;
    const n = ARCH_STEPS[this.tier];
    return Array.from({ length: n + 1 }, (_, k): P2 => {
      const a = (Math.PI * k) / n;
      return [-Math.cos(a), Math.sin(a)];
    });
  }
  private archAt(i: 0 | 1): P2[] {
    const a = this.arch(i);
    return this.archLine(i).map(([t, h]): P2 => [a.x + t * a.rx, a.y + h * a.ry]);
  }

  /** How far out the middle of a wheel is, metres: its face lies a finger inside the wing. */
  track(i: 0 | 1): number {
    const a = this.arch(i);
    return this.flank(a.x, a.y + a.ry) - this.tyre[i] / 2 / this.sz - 0.008;
  }

  /** Where the lines bend enough to show. */
  private bends(): number[] {
    const { L, spine, rail = [], plan, hips = [] } = this.lines;
    const all = [...spine, ...rail, ...plan].map(([x]) => x);
    for (const [x, , reach] of hips)
      for (const k of this.lean ? [-0.5, 0, 0.5] : [-0.6, -0.25, 0, 0.25, 0.6]) all.push(x + reach * k);
    const xs = [...new Set([0, L, ...all])].sort((p, q) => p - q);
    const kept = [0];
    xs.forEach((x, i) => {
      const [from, to] = [kept.at(-1)!, xs[i + 1]];
      if (to === undefined || x <= from) return;
      const t = (x - from) / (to - from);
      const off = [spine, rail, plan].map((line) =>
        line.length ? Math.abs(along(line, x) - along(line, from) * (1 - t) - along(line, to) * t) : 0,
      );
      if (
        Math.max(...off) > SLIGHT[this.tier] ||
        (!this.lean && hips.some(([h, , reach]) => Math.abs(h - x) < reach))
      )
        kept.push(x);
    });
    return [...kept, L];
  }

  private ribs(): Rib[] {
    const { sill } = this.lines;
    // An arch as high as the wing would leave nothing over it.
    const over = (x: number, y: number) => Math.min(Math.max(sill, y), this.rail(x) - 0.035);
    const ribs: Rib[] = [];
    for (const arch of [0, 1] as const) {
      const line = this.archAt(arch);
      ribs.push({ x: line[0]![0], low: sill, bend: false, arch });
      for (const [x, y] of line) ribs.push({ x, low: over(x, y), bend: false, arch });
      ribs.push({ x: line.at(-1)![0], low: sill, bend: false, arch });
    }
    for (const x of this.bends()) {
      const twin = ribs.find((r) => Math.abs(r.x - x) < NEAR[this.tier]);
      if (twin && x > 0 && x < this.lines.L) {
        twin.bend = true;
        continue;
      }
      const arch = ([0, 1] as const).find((i) => Math.abs(x - this.arch(i).x) < this.arch(i).rx);
      const low = arch === undefined ? sill : over(x, along(this.archAt(arch), x));
      ribs.push({ x, low, bend: true, arch });
    }
    // Two straight above each other at an arch's edge: the sill comes first on the way in and last on the way out.
    const goingIn = (r: Rib) => r.x < this.arch(r.arch ?? 0).x;
    return ribs.sort((p, q) => p.x - q.x || (goingIn(p) === p.low < q.low ? -1 : 1));
  }

  /** The cross-section, a lean car's with only its widest line between sill and shoulder. */
  private section(): P2[] {
    const { flank } = this.lines;
    if (!this.lean) return flank;
    const widest = flank.reduce((m, p) => (p[1] < m[1] ? p : m));
    return [flank[0]!, widest, flank.at(-2)!, flank.at(-1)!];
  }

  /** The whole of it, open over the wheels. `skirt` paints the flanks another colour up to a share of their height. */
  body(skirt?: { color: string; to: number }): void {
    this.piece();
    const { sill, L } = this.lines;
    const section = this.section();
    const ribs = this.ribs();
    const points = new Map(
      ribs.map((r) => [
        r,
        section.map(([k]) => this.contour(r.x, Math.max(r.low, sill + (this.rail(r.x) - sill) * k))),
      ]),
    );
    const bends = ribs.filter((r) => r.bend);
    // Over the arches the skin is cut at the bends only: an arch's own ribs go up no further than its band.
    const cutInto = (band: number, arch: 0 | 1) =>
      band < section.length - 1 &&
      ribs.some((r) => r.arch === arch && r.low > sill + (this.rail(r.x) - sill) * section[band]![0] + 0.004);
    /** Rib `r` at line `line` as `band` has it: where the band above skips the rib, on that one's straight edge. */
    const corner = (r: Rib, line: number, band: number): P3 => {
      const own = points.get(r)![line]!;
      if (r.bend || r.arch === undefined || line <= band || cutInto(band + 1, r.arch)) return own;
      const next = bends.findIndex((b) => b.x >= r.x);
      const [p, q] = [bends[Math.max(0, next - 1)]!, bends[next]!];
      return between(
        points.get(p)![line]!,
        points.get(q)![line]!,
        q.x === p.x ? 0 : (r.x - p.x) / (q.x - p.x),
      );
    };
    const colorOf = (band: number) => (skirt && section[band + 1]![0] <= skirt.to ? skirt.color : this.paint);
    for (let band = 0; band + 1 < section.length; band++) {
      const run = ribs.filter((r) => r.bend || (r.arch !== undefined && cutInto(band, r.arch)));
      for (let i = 0; i + 1 < run.length; i++) {
        const [a, b] = [run[i]!, run[i + 1]!];
        const q = [
          corner(a, band, band),
          corner(b, band, band),
          corner(b, band + 1, band),
          corner(a, band + 1, band),
        ] as const;
        for (const s of [1, -1] as const)
          this.quad(side(q[0], s), side(q[1], s), side(q[2], s), side(q[3], s), colorOf(band), [0, 0.2, s], {
            view: "side",
          });
      }
    }
    const across = bends.map((r) => {
      const [, , edge] = points.get(r)!.at(-1)!;
      return DECK[this.tier].map((t): P3 => {
        const y = this.deck(r.x, edge * t);
        return [this.leaned(r.x, y), y, edge * t];
      });
    });
    // What the cabin stands on is its floor, as far as anybody sees: dark, and nothing is laid on it.
    const { roof, half } = this.lines.cabin;
    const indoors = (i: number) =>
      bends[i]!.x > roof[0]![0] && bends[i]!.x < roof.at(-1)![0] && across[i]![1]![2] < at(half, bends[i]!.x);
    for (let i = 0; i + 1 < across.length; i++) {
      const [a, b] = [across[i]!, across[i + 1]!];
      const under = indoors(i) && indoors(i + 1);
      for (let j = 0; j + 1 < a.length; j++)
        for (const s of [1, -1] as const) {
          const floor = under && j > 0;
          this.quad(
            side(a[j]!, s),
            side(b[j]!, s),
            side(b[j + 1]!, s),
            side(a[j + 1]!, s),
            floor ? INSIDE : this.paint,
            [0, 1, 0],
            floor ? { roofed: true } : { view: "top" },
          );
        }
    }
    // The two ends, shut from side to side.
    for (const [rib, deck, view] of [
      [bends[0]!, across[0]!, "front"],
      [bends.at(-1)!, across.at(-1)!, "back"],
    ] as const) {
      const edge = [...points.get(rib)!, ...deck.slice(1)];
      for (let j = 0; j + 1 < edge.length; j++) {
        const [p, q] = [edge[j]!, edge[j + 1]!];
        const color = j + 1 < section.length ? colorOf(j) : this.paint;
        // Met in the middle: the two halves have one drawing.
        const middle = ([x, y]: P3): P3 => [x, y, 0];
        for (const s of [1, -1] as const)
          this.quad(side(p, s), middle(p), middle(q), side(q, s), color, VIEWS[view].away, { view });
      }
    }
    this.piece();
    for (const i of [0, 1] as const) this.well(i);
    // Nobody looks under it, but the sun would shine through.
    const w = along(this.lines.plan, L / 2) - 0.07;
    this.quad([0.1, sill, -w], [L - 0.1, sill, -w], [L - 0.1, sill, w], [0.1, sill, w], INK, [0, -1, 0]);
    this.piece();
  }

  /** Inside an arch: dark, as deep as its wheel. */
  private well(i: 0 | 1): void {
    const a = this.arch(i);
    const deep = this.track(i) - this.tyre[i] / 2 / this.sz - 0.03;
    const line = this.archAt(i);
    const lip: P2[] = [[line[0]![0], this.lines.sill], ...line, [line.at(-1)![0], this.lines.sill]];
    // Never out through a bonnet that lies lower than its wings.
    const wall = lip.map(([x, y]): P2 => [x, Math.min(y, this.deck(x, deep) - 0.04)]);
    for (const s of [1, -1] as const) {
      for (const t of triangles(wall)) {
        const [p, q, r] = t.map((k): P3 => [wall[k]![0], wall[k]![1], s * deep]) as [P3, P3, P3];
        this.tri(p, q, r, INK, [0, 0, s]);
      }
      for (let k = 0; k + 1 < lip.length; k++) {
        const [p, q] = [lip[k]!, lip[k + 1]!];
        const rim = ([x, y]: P2): P3 => [x, y, s * (this.flank(x, y) - 0.004)];
        this.quad(rim(p), rim(q), [q[0], wall[k + 1]![1], s * deep], [p[0], wall[k]![1], s * deep], INK, [
          a.x - (p[0] + q[0]) / 2,
          a.y - 0.2 - (p[1] + q[1]) / 2,
          0,
        ]);
      }
    }
  }

  // MARK: the cabin

  /** `color` is its paint where that isn't the car's, `lid` the roof's. */
  cabin({ color = this.paint, lid = color }: { color?: string; lid?: string } = {}): void {
    const { cabin } = this.lines;
    const { roof, skin, round = 0.055, post = 0.035 } = cabin;
    const crown = 0.025;
    const belt = Math.min(roof[0]![1], roof.at(-1)![1]);
    const wide = (x: number, y: number) => at(cabin.half, x) - Math.max(0, y - belt) * cabin.lean;
    const n = inwards(roof);
    const inner = (i: number, d: number): P2 => [roof[i]![0] + n[i]![0] * d, roof[i]![1] + n[i]![1] * d];
    const hole = (i: number) => skin[i] === "glass" || skin[i] === "open";
    this.piece();

    // The sides: one flat panel each, reaching down into the body, with the windows cut out.
    const edge = roof.map((_, i) => inner(i, round + crown));
    const foot = belt - 0.09;
    const panel = wound(
      [...edge.map(([x, y]): P2 => [x, Math.max(foot, y)]), [roof.at(-1)![0], foot], [roof[0]![0], foot]],
      1,
    );
    const windows = windowsOf(cabin).map((w) => wound(this.lean ? fewer(w) : w, -1));
    const corners = [panel, ...windows].flat();
    const faces = triangles(panel, windows);
    for (const s of [1, -1] as const) {
      const put = (k: number): P3 => [corners[k]![0], corners[k]![1], s * wide(...corners[k]!)];
      for (const [i, j, k] of faces)
        this.tri(put(i!), put(j!), put(k!), color, [0, 0.2, s], { view: "side", weight: 40 });
    }

    // Over the top: windscreen, roof and back window, and the rounded edge down to the sides.
    this.piece();
    const reach = roof.map(([x, y]) => wide(x, y) - round);
    /** Arched across, but straight where a pane begins: glass is flat, and would leave a gap under an arch. */
    const across = (i: number, z: number): P3 => {
      const straight = hole(i) || (i > 0 && hole(i - 1));
      const [x, y] = inner(i, straight ? crown : crown * (z / reach[i]!) ** 2);
      return [x, y, z];
    };
    const up = (i: number, j: number): P3 => [-n[i]![0] - n[j]![0], -n[i]![1] - n[j]![1], 0];
    for (let i = 0; i + 1 < roof.length; i++) {
      const kind = skin[i]!;
      // The lid is what one sees from above: what stands up below it has the cabin's own colour.
      const steep = Math.abs(roof[i + 1]![1] - roof[i]![1]) > Math.abs(roof[i + 1]![0] - roof[i]![0]);
      const [z0, z1] = [reach[i]!, reach[i + 1]!];
      const top = kind === "black" ? INK : steep ? color : lid;
      const rim = hole(i) ? color : top;
      const facing = up(i, i + 1);
      const cuts = hole(i) ? [1] : DECK[this.tier].filter((t) => t !== 0.88);
      for (const s of [1, -1] as const) {
        const low = (k: number): P3 => [edge[k]![0], edge[k]![1], s * wide(...edge[k]!)];
        this.quad(
          across(i, s * z0),
          across(i + 1, s * z1),
          low(i + 1),
          low(i),
          rim,
          [facing[0], facing[1], s * 1.5],
          { view: "side" },
        );
        if (hole(i))
          this.quad(
            across(i, s * z0),
            across(i + 1, s * z1),
            across(i + 1, s * (z1 - post)),
            across(i, s * (z0 - post)),
            color,
            facing,
            { view: "top" },
          );
        for (let j = 0; j + 1 < cuts.length; j++) {
          const [t0, t1] = [s * cuts[j]!, s * cuts[j + 1]!];
          this.quad(
            across(i, z0 * t0),
            across(i + 1, z1 * t0),
            across(i + 1, z1 * t1),
            across(i, z0 * t1),
            top,
            facing,
            { view: "top" },
          );
        }
      }
    }

    for (const w of windows)
      this.pane(
        w.map(([x, y]): P3 => [x, y, wide(x, y)]),
        [0, 0.2, 1],
        { twin: true },
      );
    for (let i = 0; i + 1 < roof.length; i++) {
      if (skin[i] !== "glass") continue;
      let j = i + 1;
      while (skin[j] === "glass") j++;
      const down = Array.from({ length: j - i + 1 }, (_, k) => across(i + k, reach[i + k]! - post));
      this.pane([...down, ...down.map((p) => side(p, -1)).reverse()], up(i, j), { strips: down.length });
      i = j - 1;
    }
    this.lining(panel, corners, faces, wide, (i) => inner(i, crown + 0.05), reach);
  }

  /** Inside it: dark walls and a dark roof, so nobody looks through the paint. */
  private lining(
    panel: readonly P2[],
    corners: readonly P2[],
    faces: readonly number[][],
    wide: (x: number, y: number) => number,
    under: (i: number) => P2,
    reach: readonly number[],
  ): void {
    this.piece();
    const { roof, skin } = this.lines.cabin;
    if (this.lean && !skin.includes("open")) return;
    for (let i = 0; i + 1 < roof.length; i++) {
      if (skin[i] === "glass" || skin[i] === "open") continue;
      const p = (k: number, s: number): P3 => [...under(k), s * (reach[k]! - 0.01)];
      this.quad(p(i, -1), p(i + 1, -1), p(i + 1, 1), p(i, 1), INSIDE, [0, -1, 0], { roofed: true });
    }
    // Under an open roof one would look down over the seats and out of the far window: there the walls have none.
    const [points, cut] = skin.includes("open") ? [panel, triangles(panel)] : [corners, faces];
    for (const s of [1, -1] as const) {
      const put = (k: number): P3 => [points[k]![0], points[k]![1], s * (wide(...points[k]!) - 0.045)];
      for (const [i, j, k] of cut) this.tri(put(i!), put(j!), put(k!), INSIDE, [0, 0, -s], { roofed: true });
    }
    this.piece();
  }

  /**
   * One window: a rubber line round it and the glass set in behind. A `twin` is on both flanks; one bent along its length
   * is laid in `strips`, its rim going down the right side and back up the left.
   */
  private pane(
    rim: readonly P3[],
    facing: P3,
    { twin = false, strips = 0 }: { twin?: boolean; strips?: number },
  ): void {
    const n = rim.length;
    let glass = rim;
    if (this.lean) {
      const view = twin ? "side" : this.faces(unit(facing));
      const { u, v } = VIEWS[view];
      const seal = rim.map((p): P2 => [p[u], p[v]]);
      this.draw(view, (g) => {
        outline(g, seal);
        g.strokeStyle = RUBBER;
        g.lineWidth = 0.06;
        g.stroke();
      });
    } else {
      glass = setIn(rim, facing);
      for (const s of twin ? ([1, -1] as const) : ([1] as const))
        for (let i = 0; i < n; i++) {
          const j = (i + 1) % n;
          this.quad(
            side(rim[i]!, s),
            side(rim[j]!, s),
            side(glass[j]!, s),
            side(glass[i]!, s),
            RUBBER,
            side(facing, s),
            { shine: 0.25 },
          );
        }
    }
    // Where the light lies across it (`car3d-paint.ts`): the bands run on from window to window.
    const sheen = (p: P3): number => 100 + (twin ? p[0] : p[2]) * 0.62 + p[1] * 0.5;
    const lay = (a: P3, b: P3, c: P3) => {
      const uv: P2[] = [
        [sheen(a), 0],
        [sheen(b), 0],
        [sheen(c), 0],
      ];
      for (const s of twin ? ([1, -1] as const) : ([1] as const))
        this.tri(side(a, s), side(b, s), side(c, s), "#ffffff", side(facing, s), { into: this.glass, uv });
    };
    if (strips)
      for (let k = 0; k + 1 < strips; k++) {
        lay(glass[k]!, glass[k + 1]!, glass[n - 2 - k]!);
        lay(glass[k]!, glass[n - 2 - k]!, glass[n - 1 - k]!);
      }
    else
      for (const [i, j, k] of triangles(glass.map(([x, y]): P2 => [x, y])))
        lay(glass[i!]!, glass[j!]!, glass[k!]!);
  }

  // MARK: laid on

  /** The skin that shows in a view: from ahead that is also the wings where they turn into the nose. */
  private seen(view: View, bumper: boolean): Patch[] {
    const { away } = VIEWS[view];
    const end = view === "front" || view === "back";
    const middle = this.lines.L / 2;
    const all = end ? [...this.patches[view], ...this.patches.side, ...this.patches.top] : this.patches[view];
    return all.filter(({ p, n, bumper: b }) => {
      if (b !== bumper) return false;
      if (end && p[0][0] < middle !== (view === "front")) return false;
      if (view === "side" && p[0][2] + p[1][2] + p[2][2] <= 0) return false;
      return n[0] * away[0] + n[1] * away[1] + n[2] * away[2] > 0.2;
    });
  }

  /** The skin under a point of a view, or as near as makes no difference. */
  private under(patches: readonly Patch[], view: View, spot: P2): P3 | null {
    const { u, v } = VIEWS[view];
    let best: P3 | null = null;
    let miss = 0.03;
    for (const { p } of patches) {
      if (apart(p[0][u], p[1][u], p[2][u], spot[0] - 0.2, spot[0] + 0.2)) continue;
      if (apart(p[0][v], p[1][v], p[2][v], spot[1] - 0.2, spot[1] + 0.2)) continue;
      const w = shares(
        [
          [p[0][u], p[0][v]],
          [p[1][u], p[1][v]],
          [p[2][u], p[2][v]],
        ],
        spot,
      );
      if (!w) continue;
      const out = -Math.min(...w, 0);
      if (out >= miss) continue;
      best = mix(p, w);
      if (out === 0) break;
      miss = out;
    }
    return best;
  }
  /** Where the skin is at a point of a view: `[x, y]` of the side, `[x, z]` of the top, `[z, y]` of nose and tail. */
  on(view: View, spot: P2): P3 {
    const hit = this.under(this.seen(view, false), view, spot);
    if (hit) return hit;
    const [a, b] = spot;
    if (view === "side") return [a, b, this.flank(a, b)];
    if (view === "top") return [a, this.deck(a, b), b];
    return [view === "front" ? 0 : this.lines.L, b, a];
  }

  /** A shape drawn in a view, on whatever the skin does there. */
  lay(view: View, shape: readonly P2[], color: string, o: LayOptions = {}): void {
    const { away, u, v } = VIEWS[view];
    const sides = o.sides ?? (view === "side" ? "both" : "one");
    const mirrors: readonly (1 | -1)[] = sides === "both" ? [1, -1] : sides === "left" ? [-1] : [1];
    if (this.lean) this.paintOn(view, shape, color, sides, o);
    // A lean car has only its lamps to lay on, for when they burn.
    if (this.lean && !o.lamp) return;
    this.piece();
    const patches = this.seen(view, o.on === "bumper" && !this.lean);
    const lift = (o.lift ?? 0.006) + (o.thick ?? 0);
    const raise = (p: P3): P3 => [p[0] + away[0] * lift, p[1] + away[1] * lift, p[2] + away[2] * lift];
    const pieces = triangles(shape).map((t) => t.map((i) => shape[i]!));
    const box = o.map?.box;
    const spot = ([x, y]: P2): P2 =>
      box ? [(x - box[0]) / (box[2] - box[0]), (y - box[1]) / (box[3] - box[1])] : [0, 0];
    const us = shape.map((p) => p[0]);
    const vs = shape.map((p) => p[1]);
    const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
    for (const { p, n, facet } of patches) {
      if (apart(p[0][u], p[1][u], p[2][u], u0, u1) || apart(p[0][v], p[1][v], p[2][v], v0, v1)) continue;
      const flat = p.map((q): P2 => [q[u], q[v]]);
      if (area(flat) === 0) continue;
      // The facet keeps its corners in an order of its own.
      const own = facet.p.map((q) => p.findIndex((m) => near(this.tiles(m), q)));
      for (const shapePiece of pieces) {
        const cut = inside(shapePiece, flat);
        const w = cut.map((c) => shares(flat, c) ?? ([1, 0, 0] as P3));
        const points = w.map((k) => raise(mix(p, k)));
        const spots = w.map((k): P3 => [k[own[0]!] ?? 0, k[own[1]!] ?? 0, k[own[2]!] ?? 0]);
        for (let i = 1; i + 1 < cut.length; i++) {
          for (const s of mirrors) {
            const [a, b, c] = [side(points[0]!, s), side(points[i]!, s), side(points[i + 1]!, s)];
            const facing = side(n, s);
            if (!this.lean)
              this.tri(a, b, c, color, facing, {
                shine: o.shine,
                over: { facet, at: [spots[0]!, spots[i]!, spots[i + 1]!] },
                ...(o.map && { region: o.map.region, uv: [spot(cut[0]!), spot(cut[i]!), spot(cut[i + 1]!)] }),
              });
            if (o.lamp) this.burn(o.lamp, [a, b, c], facing);
          }
        }
      }
    }
    if (o.thick && !this.lean) this.rim(view, shape, patches, raise, mirrors, color, o.shine);
  }

  /** The edge of something thick: down to the skin all the way round, in pieces only where the skin bends away under it. */
  private rim(
    view: View,
    shape: readonly P2[],
    patches: readonly Patch[],
    raise: (p: P3) => P3,
    mirrors: readonly (1 | -1)[],
    color: string,
    shine?: number,
  ): void {
    const { u, v } = VIEWS[view];
    const mid = middle(shape);
    shape.forEach((a, i) => {
      const b = shape[(i + 1) % shape.length]!;
      const spot = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, m, q] = [0, 0.5, 1].map((t) => this.under(patches, view, spot(t)));
      const bent = !p || !m || !q || [0, 1, 2].some((k) => Math.abs(m[k]! - (p[k]! + q[k]!) / 2) > 0.012);
      const steps = bent ? 3 : 1;
      const out: P3 = [0, 0, 0];
      out[u] = (a[0] + b[0]) / 2 - mid[0];
      out[v] = (a[1] + b[1]) / 2 - mid[1];
      for (let k = 0; k < steps; k++) {
        const from = this.under(patches, view, spot(k / steps));
        const to = this.under(patches, view, spot((k + 1) / steps));
        if (!from || !to) continue;
        for (const s of mirrors)
          this.quad(
            side(from, s),
            side(to, s),
            side(raise(to), s),
            side(raise(from), s),
            color,
            side(out, s),
            { shine },
          );
      }
    });
  }

  /** The same shape on the sheet. */
  private paintOn(view: View, shape: readonly P2[], color: string, sides: string, o: LayOptions): void {
    const { map } = o;
    this.draw(
      view,
      (g) => {
        outline(g, shape);
        g.fillStyle = color;
        g.fill();
        if (!map) return;
        g.clip();
        const [x0, y0, x1, y1] = map.box;
        g.translate(x0, y1);
        g.scale(Math.sign(x1 - x0) || 1, -1);
        this.sheet.stamp(g, map.region, 0, 0, Math.abs(x1 - x0), Math.abs(y1 - y0));
      },
      sides === "both" ? "both" : "one",
    );
  }

  /** The same piece once more, a hair in front, for when it burns. The brakes burn with the tail. */
  private burn(lamp: Lamp, at: readonly [P3, P3, P3], facing: P3): void {
    const l = Math.hypot(...facing) || 1;
    const front = at.map((p): P3 => [
      p[0] + (facing[0] / l) * 0.005,
      p[1] + (facing[1] / l) * 0.005,
      p[2] + (facing[2] / l) * 0.005,
    ]);
    for (const kind of lamp === "tail" ? (["tail", "brake"] as const) : ([lamp] as const)) {
      let into = this.lamps.get(kind);
      if (!into) {
        into = [];
        this.lamps.set(kind, into);
      }
      this.tri(front[0]!, front[1]!, front[2]!, "#ffffff", facing, { into });
    }
  }

  // MARK: bolted on

  /** Any shape made in tiles about its own middle, put at `at` (metres). */
  add(g: THREE.BufferGeometry, at: P3, color: string, o: Finish & { turn?: P3; lamp?: Lamp } = {}): void {
    this.piece();
    const flat = g.index ? g.toNonIndexed() : g;
    const place = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...(o.turn ?? [0, 0, 0]), "YXZ"));
    flat.applyMatrix4(place.setPosition(...this.tiles(at)));
    const position = flat.getAttribute("position");
    const uvs = flat.getAttribute("uv");
    for (let i = 0; i < position.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) =>
        this.metres(position.getX(i + k), position.getY(i + k), position.getZ(i + k)),
      ) as [P3, P3, P3];
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
      const v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
      // It winds outwards in tiles, so inwards in metres.
      const out: P3 = [u[2] * v[1] - u[1] * v[2], u[0] * v[2] - u[2] * v[0], u[1] * v[0] - u[0] * v[1]];
      const uv = o.region ? [0, 1, 2].map((k): P2 => [uvs.getX(i + k), uvs.getY(i + k)]) : undefined;
      this.tri(a, b, c, color, out, { shine: o.shine, region: o.region, uv });
      if (o.lamp) this.burn(o.lamp, [a, b, c], out);
    }
    if (flat !== g) flat.dispose();
    g.dispose();
  }

  /** A block, `size` metres long, high and wide, its edges cut by `r` tiles. */
  block(size: P3, color: string, at: P3, o: Finish & Far & { r?: number; turn?: P3 } = {}): void {
    if (this.lean && o.far !== "stay") {
      if (o.far === "draw")
        this.lay(at[0] < this.lines.L / 2 ? "front" : "back", box(at[2], at[1], size[2], size[1]), color);
      return;
    }
    const r = this.lean ? 0 : (o.r ?? 0.012);
    this.add(slab(size[0] * this.sx, size[1] * this.sy, size[2] * this.sz, r), at, color, o);
  }

  /** A round thing of `radius` tiles, its face towards the nose, the tail, up, or out of the flank; `from` is the radius of its back. */
  disc(
    radius: number,
    depth: number,
    color: string,
    at: P3,
    o: Finish &
      Far & { to?: "nose" | "tail" | "up"; from?: number; sides?: number; turn?: P3; lamp?: Lamp } = {},
  ): void {
    const to = o.to ?? "nose";
    if (this.lean && o.far !== "stay") {
      if (to === "up") return;
      const [rz, ry] = [radius / this.sz, radius / this.sy];
      const round = Array.from({ length: 12 }, (_, i): P2 => {
        const a = (i / 12) * Math.PI * 2;
        return [at[2] + Math.cos(a) * rz, at[1] + Math.sin(a) * ry];
      });
      const way = to === "nose" ? -1 : 1;
      this.lay(to === "nose" ? "front" : "back", round, color, {
        lamp: o.lamp,
        ...(o.region && {
          map: { region: o.region, box: [at[2] - way * rz, at[1] - ry, at[2] + way * rz, at[1] + ry] },
        }),
      });
      return;
    }
    const face = [new THREE.Vector2(radius, depth / 2), new THREE.Vector2(0.0001, depth / 2)];
    // Its back is against something, and as thin as paint it has no side either.
    const profile = depth > 0.012 ? [new THREE.Vector2(o.from ?? radius, -depth / 2), ...face] : face;
    const g = new THREE.LatheGeometry(profile, this.lean ? 10 : (o.sides ?? 14)).toNonIndexed();
    const position = g.getAttribute("position");
    const uv = g.getAttribute("uv");
    for (let i = 0; i < uv.count; i++) {
      const [x, z] = [position.getX(i) / radius / 2, position.getZ(i) / radius / 2];
      uv.setXY(i, to === "tail" ? 0.5 + z : 0.5 - z, to === "tail" ? 0.5 + x : 0.5 - x);
    }
    if (to !== "up") g.rotateZ(to === "nose" ? -Math.PI / 2 : Math.PI / 2);
    this.add(g, at, color, o);
  }

  /** A bar through points in metres, `w` by `h` tiles. */
  bar(
    points: readonly P3[],
    w: number,
    h: number,
    color: string,
    o: Finish & Far & { twin?: boolean } = {},
  ): void {
    if (this.lean && o.far !== "stay") return;
    this.piece();
    for (const s of o.twin ? ([1, -1] as const) : ([1] as const)) {
      const at = points.map((p) => new THREE.Vector3(...this.tiles(side(p, s))));
      const rings = at.map((p, i) => {
        const along = at[Math.min(at.length - 1, i + 1)]!.clone()
          .sub(at[Math.max(0, i - 1)]!)
          .normalize();
        const ref = Math.abs(along.y) > 0.92 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const out = new THREE.Vector3()
          .crossVectors(along, ref)
          .normalize()
          .multiplyScalar(w / 2);
        const up = new THREE.Vector3()
          .crossVectors(out, along)
          .normalize()
          .multiplyScalar(h / 2);
        const corner = (a: number, b: number): P3 => {
          const v = p.clone().addScaledVector(out, a).addScaledVector(up, b);
          return this.metres(v.x, v.y, v.z);
        };
        return [corner(1, 1), corner(-1, 1), corner(-1, -1), corner(1, -1)] as const;
      });
      for (let i = 0; i + 1 < rings.length; i++) {
        const [from, to] = [rings[i]!, rings[i + 1]!];
        const mid = mix3([...from, ...to]);
        for (let k = 0; k < 4; k++) {
          const q = [from[k]!, to[k]!, to[(k + 1) % 4]!, from[(k + 1) % 4]!] as const;
          const m = mix3(q);
          this.quad(...q, color, [m[0] - mid[0], m[1] - mid[1], m[2] - mid[2]], { shine: o.shine });
        }
      }
      if (this.lean) continue;
      for (const [end, next] of [
        [rings[0]!, rings[1]!],
        [rings.at(-1)!, rings.at(-2)!],
      ] as const) {
        const [m, k] = [mix3(end), mix3(next)];
        this.quad(...end, color, [m[0] - k[0], m[1] - k[1], m[2] - k[2]], { shine: o.shine });
      }
    }
  }

  /** A plate cut to an outline of the side view, standing lengthways: a fin, the end of a wing, a scoop. */
  fin(
    shape: readonly P2[],
    z: number,
    thick: number,
    color: string,
    o: Finish & Far & { lean?: number } = {},
  ): void {
    if (this.lean && o.far !== "stay") return;
    this.piece();
    const mid = middle(shape);
    const low = Math.min(...shape.map(([, y]) => y));
    const put = ([x, y]: P2, face: number, s: number): P3 => [
      x,
      y,
      s * (z - (y - low) * (o.lean ?? 0) + (face * thick) / 2),
    ];
    for (const s of [1, -1] as const) {
      for (const face of [1, -1])
        for (const t of triangles(shape)) {
          const [a, b, c] = t.map((i) => put(shape[i]!, face, s)) as [P3, P3, P3];
          this.tri(a, b, c, color, [0, 0, face * s], { shine: o.shine });
        }
      shape.forEach((p, i) => {
        const q = shape[(i + 1) % shape.length]!;
        this.quad(
          put(p, 1, s),
          put(q, 1, s),
          put(q, -1, s),
          put(p, -1, s),
          color,
          [(p[0] + q[0]) / 2 - mid[0], (p[1] + q[1]) / 2 - mid[1], 0],
          { shine: o.shine },
        );
      });
    }
  }

  /**
   * A lip round a wheel arch, `wide` metres of it and `out` proud of the wing. `square` pushes its outer edge into the
   * corners, as if the arch were a block let into the wing: 2 is round.
   */
  flare(i: 0 | 1, wide: number, out: number, color: string, { square = 2 } = {}): void {
    this.piece();
    const a = this.arch(i);
    const { sill } = this.lines;
    const path = (grown: boolean): P2[] => {
      const run = this.archLine(i).map(([t, h]): P2 => {
        const k =
          grown && square > 2 ? (Math.abs(t) ** square + Math.abs(h) ** square || 1) ** (-1 / square) : 1;
        const [gx, gy] = grown ? [a.rx + wide, a.ry + wide * 0.8] : [a.rx, a.ry];
        return [a.x + t * gx * k, a.y + h * gy * k];
      });
      return [[run[0]![0], sill], ...run, [run.at(-1)![0], sill]];
    };
    const [near, far] = [path(false), path(true)];
    if (this.lean) {
      const ring = [...near, ...[...far].reverse()];
      this.draw("side", (g) => {
        outline(g, ring);
        g.fillStyle = color;
        g.fill();
        g.strokeStyle = "rgba(20,16,30,0.45)";
        g.lineWidth = 0.02;
        g.stroke();
      });
      return;
    }
    const put = ([x, y]: P2, d: number, s: number): P3 => [
      x,
      y,
      s * (this.flank(Math.max(0.01, x), Math.min(y, this.rail(x))) + d),
    ];
    for (const s of [1, -1] as const)
      for (let k = 0; k + 1 < near.length; k++) {
        const [a0, a1, b0, b1] = [near[k]!, near[k + 1]!, far[k]!, far[k + 1]!];
        const away: P2 = [(a0[0] + b1[0]) / 2 - a.x, (a0[1] + b1[1]) / 2 - a.y];
        this.quad(put(a0, out, s), put(a1, out, s), put(b1, out * 0.8, s), put(b0, out * 0.8, s), color, [
          0,
          0,
          s,
        ]);
        this.quad(put(b0, out * 0.8, s), put(b1, out * 0.8, s), put(b1, -0.02, s), put(b0, -0.02, s), color, [
          ...away,
          0,
        ]);
        this.quad(put(a0, out, s), put(a1, out, s), put(a1, -0.02, s), put(a0, -0.02, s), INK, [
          -away[0],
          -away[1],
          0,
        ]);
      }
  }

  /**
   * A band round one end of the car between two heights, `out` proud of the skin and back along the flanks to `reach`
   * metres from the end: a bumper, a chrome strip, a lip. A deep one has its upper edge broken.
   */
  band(
    end: "front" | "back",
    y0: number,
    y1: number,
    reach: number,
    out: number,
    color: string,
    shine?: number,
  ): void {
    const { L, W, plan } = this.lines;
    if (this.lean) {
      this.lay(end, box(0, (y0 + y1) / 2, W, y1 - y0), color);
      this.lay(
        "side",
        box(end === "front" ? reach / 2 : L - reach / 2, (y0 + y1) / 2, reach, y1 - y0),
        color,
      );
      if (color !== this.paint) return;
      // The paint's own colour: only its edges show.
      for (const y of [y0, y1]) {
        this.lay(end, box(0, y, W, 0.014), "rgba(20,16,30,0.4)");
        this.lay(
          "side",
          box(end === "front" ? reach / 2 : L - reach / 2, y, reach, 0.014),
          "rgba(20,16,30,0.4)",
        );
      }
      return;
    }
    this.piece();
    const from = (d: number) => (end === "front" ? d : L - d);
    const stops = new Set([reach, reach / 2, 0]);
    for (const [x] of plan) if (from(x) > 0.005 && from(x) < reach - 0.02) stops.add(from(x));
    const half = [...stops].sort((a, b) => b - a).map((d) => this.contour(from(d), (y0 + y1) / 2));
    const line = [...half.map(([x, , z]): P2 => [x, z]), ...half.map(([x, , z]): P2 => [x, -z]).reverse()];
    const n = line.length;
    const way = end === "front" ? 1 : -1;
    const push = (d: number): P2[] =>
      line.map((p, i) => {
        const [a, b] = [line[Math.max(0, i - 1)]!, line[Math.min(n - 1, i + 1)]!];
        const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
        const l = Math.hypot(dx, dz) || 1;
        return [p[0] + (way * dz * d) / l, p[1] - (way * dx * d) / l];
      });
    const soft = y1 - y0 > 0.12 ? 0.022 : 0;
    const rows = soft
      ? [
          { y: y0, line: push(out) },
          { y: y1 - soft, line: push(out) },
          { y: y1, line: push(out - soft) },
          { y: y1, line: push(-0.03) },
        ]
      : [
          { y: y0, line: push(out) },
          { y: y1, line: push(out) },
          { y: y1, line: push(-0.03) },
        ];
    const middleX = from(reach + 0.4);
    for (let r = 0; r + 1 < rows.length; r++) {
      const [a, b] = [rows[r]!, rows[r + 1]!];
      const top = r === rows.length - 2;
      for (let i = 0; i + 1 < n; i++) {
        const q = [
          [a.line[i]![0], a.y, a.line[i]![1]],
          [a.line[i + 1]![0], a.y, a.line[i + 1]![1]],
          [b.line[i + 1]![0], b.y, b.line[i + 1]![1]],
          [b.line[i]![0], b.y, b.line[i]![1]],
        ] satisfies P3[];
        const m = mix3(q);
        this.quad(q[0]!, q[1]!, q[2]!, q[3]!, color, top ? [0, 1, 0] : [m[0] - middleX, 0, m[2] * 0.8], {
          shine,
          ...(!top && { bumper: end }),
        });
      }
    }
    for (const i of [0, n - 1]) {
      const p = rows.map((row): P3 => [row.line[i]![0], row.y, row.line[i]![1]]);
      const back = p.at(-1)!;
      this.quad(p[0]!, p.at(-2)!, back, [back[0], y0, back[2]], color, [way, 0, 0], { shine });
    }
  }
}

// MARK: small sums

const side = ([x, y, z]: P3, s: 1 | -1): P3 => [x, y, z * s];
const mix = (p: readonly [P3, P3, P3], w: P3): P3 => {
  const at = (i: 0 | 1 | 2) => p[0][i] * w[0] + p[1][i] * w[1] + p[2][i] * w[2];
  return [at(0), at(1), at(2)];
};
const mix3 = (points: readonly P3[]): P3 => {
  const at = (i: 0 | 1 | 2) => points.reduce((s, p) => s + p[i], 0) / points.length;
  return [at(0), at(1), at(2)];
};
const between = (a: P3, b: P3, t: number): P3 => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
/** Whether three numbers all lie to one side of a stretch: nothing of a facet is there. */
const apart = (a: number, b: number, c: number, from: number, to: number): boolean =>
  (a < from && b < from && c < from) || (a > to && b > to && c > to);
const unit = ([x, y, z]: P3): P3 => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const near = (a: P3, b: P3): boolean =>
  Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
const middle = (shape: readonly P2[]): P2 => [
  shape.reduce((s, p) => s + p[0], 0) / shape.length,
  shape.reduce((s, p) => s + p[1], 0) / shape.length,
];
/** Going round one way or the other. */
const wound = (shape: readonly P2[], way: 1 | -1): P2[] =>
  area(shape) * way < 0 ? [...shape].reverse() : [...shape];
/** A window without the corners that only make it round. */
const fewer = (shape: readonly P2[]): P2[] => {
  const out = shape.filter((p, i) => {
    const q = shape[(i + shape.length - 1) % shape.length]!;
    return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.09;
  });
  return out.length > 2 ? out : [...shape];
};

/** `rim` moved in all round and back behind the paint: where the glass is. */
function setIn(rim: readonly P3[], facing: P3): P3[] {
  const f = new THREE.Vector3(...facing).normalize();
  const mid = new THREE.Vector3(...mix3(rim));
  const n = rim.length;
  return rim.map((p, i) => {
    const at = new THREE.Vector3(...p);
    const inFrom = (a: P3, b: P3) => {
      const q = new THREE.Vector3(...b)
        .sub(new THREE.Vector3(...a))
        .cross(f)
        .normalize();
      return q.dot(mid.clone().sub(at)) < 0 ? q.negate() : q;
    };
    const [q0, q1] = [inFrom(rim[(i + n - 1) % n]!, p), inFrom(p, rim[(i + 1) % n]!)];
    const out = q0.clone().add(q1).normalize();
    at.addScaledVector(out, 0.028 / Math.max(0.45, out.dot(q0))).addScaledVector(f, -0.014);
    return [at.x, at.y, at.z];
  });
}

/** The path round a shape, for a pen. */
export function outline(g: CanvasRenderingContext2D, shape: readonly P2[], closed = true): void {
  g.beginPath();
  for (const [x, y] of shape) g.lineTo(x, y);
  if (closed) g.closePath();
}

/** A rectangle by its middle. */
export const box = (x: number, y: number, w: number, h: number): P2[] => [
  [x - w / 2, y - h / 2],
  [x + w / 2, y - h / 2],
  [x + w / 2, y + h / 2],
  [x - w / 2, y + h / 2],
];
