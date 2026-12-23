/**
 * Where everything round the square stands. The old town, the roads and the coast are drawn by hand (`old-town.ts`)
 * and are kept free before anything else, the shops' places among them. The companies the town puts down by itself:
 * one at a time, each on the nearest ground to the square that it fits on, a little to the side of where the last one
 * went, facing south or east; then a lane is trodden from its door to the nearest one there is, a pavement or a
 * cobbled street included. What is left over grows wild: woods, meadows, hedges, boulders.
 *
 * Two rules keep it the same for everyone and at rest. A site only looks at the sites before it, so the server and
 * every client get the same town from the same numbers, and a new house never moves an old one. And a company keeps
 * its site's number (`companies.plot`), so one that closes leaves a clearing until somebody new builds there.
 *
 * Pure geometry: `maps.ts` turns it into tiles.
 */
import { DISTRICTS } from "./district.ts";
import {
  type Box,
  CAR_PARKS,
  COAST,
  FIXED_SITES,
  GARAGE_SITE,
  GATE_TOWERS,
  HALL,
  inOldTown,
  isPavement,
  isRoadway,
  ROADS,
  STREETS,
  TOWNHOUSES,
  WALL_GAPS,
  WALLS,
} from "./old-town.ts";
import type { ShopId } from "./shoprooms.ts";

/** Which way a building looks. Only these two: both fronts show from where the camera first stands. */
export type Front = "down" | "right";

/** A building's ground, in town tiles, and its door in the middle of its front edge. */
export interface Lot {
  x: number;
  y: number;
  w: number;
  h: number;
  front: Front;
  door: readonly [number, number];
}

/** Each company house is 7×5 tiles facing south, with its door in the middle of the bottom row; 5×7 facing east. */
export const PLOT_W = 7;
export const PLOT_H = 5;

/** The square and what stands round it (`CORE` in maps.ts): it never moves. Its last column and row are road. */
export const SQUARE = { x: 0, y: 0, w: 21, h: 19 } as const;
/** The way into the square from the west: the J-dag truck drives in along it (`TRUCK`), and nothing is built on it. */
export const AVENUE = { y: 9, from: -14, to: -1 } as const;
/** Open grass west of the square, where Easter's farmer has his stall and the lambs graze (`paaske.ts`). */
export const MEADOW = { x: -11, y: 2, w: 10, h: 6 } as const;
/** The woods north-west of the meadow, round a glade with a campfire: a middle and how far they reach. */
export const WOODS = { x: -8, y: -8, rx: 9.5, ry: 7.5 } as const;
export const GLADE = { x: -8, y: -8, r: 2.6 } as const;
/** The path through the woods: from the meadow past the campfire and out by the north road. */
const TRAIL: readonly (readonly [number, number])[] = [
  [-6, 1],
  [-7, -4],
  [-8, -6],
  [-3, -9],
  [0, 0],
];

type Fixed = ShopId | "julemarked";
/** No company builds from this row on: the coast road's pavement and all south of it. */
const SHORE = Math.max(...ROADS.map((r) => r.box[1])) - 1;

/** What stands on a tile, as far as finding room for the next thing goes. */
const FREE = 0;
const KEPT = 1;
const BUILT = 2;
const LANE = 3;
const WOOD = 4;

/**
 * The ground the plan is worked out on: `SPAN` tiles square, tile (0, 0) at `MID`.
 * ponytail: room for well over a thousand companies; past that `place` runs off the edge and throws.
 */
const SPAN = 512;
const MID = 256;
const at = (x: number, y: number): number => (y + MID) * SPAN + x + MID;

/** The town's seed. Changing it moves every house in town: tried and looked at, not picked blind. */
const SEED = 7;

/** A whole-number point's own number in 0..1, the same on every machine. */
export function speck(x: number, y: number, k: number): number {
  let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(k, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h = Math.imul(h ^ (h >>> 16), 1597334677);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

/** Smooth noise in 0..1: where the ground is wooded, where a lane bends. */
export function drift(x: number, y: number, k: number): number {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const f = x - i;
  const g = y - j;
  const a = f * f * (3 - 2 * f);
  const b = g * g * (3 - 2 * g);
  const top = speck(i, j, k) * (1 - a) + speck(i + 1, j, k) * a;
  const low = speck(i, j + 1, k) * (1 - a) + speck(i + 1, j + 1, k) * a;
  return top * (1 - b) + low * b;
}

/** A run of numbers in 0..1 from a seed (mulberry32). */
function dice(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const doorIn = (x: number, y: number, w: number, h: number, front: Front): [number, number] =>
  front === "down" ? [x + Math.floor(w / 2), y + h - 1] : [x + w - 1, y + Math.floor(h / 2)];

const makeLot = (x: number, y: number, w: number, h: number, front: Front): Lot => ({
  x,
  y,
  w,
  h,
  front,
  door: doorIn(x, y, w, h, front),
});

/** The tile in front of a door, and the two either side of that one: where things are left on a doorstep. */
export function doorstep(
  door: readonly [number, number],
  front: Front,
): { out: [number, number]; left: [number, number]; right: [number, number] } {
  const [x, y] = door;
  return front === "down"
    ? { out: [x, y + 1], left: [x - 1, y + 1], right: [x + 1, y + 1] }
    : { out: [x + 1, y], left: [x + 1, y + 1], right: [x + 1, y - 1] };
}

const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Sites are tried on rings round the square's middle, this wide and high at the first and a tile more at each next. */
const RING = { x: 10, y: 9, rx: 14, ry: 13 };
/** Tiles of open ground kept between two buildings, and in front of a door before another may stand there. */
const GAP = 2;
const FORECOURT = 4;

/** Is (x, y) in the woods round the glade? Their edge wanders. */
export function inWoods(x: number, y: number): boolean {
  const d = Math.hypot((x - WOODS.x) / WOODS.rx, (y - WOODS.y) / WOODS.ry);
  return d < 0.82 + drift(x * 0.3, y * 0.3, 11) * 0.36;
}

class Plan {
  readonly ground = new Uint8Array(SPAN * SPAN);
  readonly fixed = new Map<Fixed, Lot>();
  readonly companies: Lot[] = [];
  /** How many lane tiles there were once each company was in: a town of fewer has only its own lanes. */
  readonly lanes: number[] = [];
  /** `lanesAtFixed`: the same before the first company. */
  lanesAtFixed = 0;
  /** Every lane tile, in the order they were trodden. */
  readonly laneTiles: [number, number][] = [];

  constructor() {
    const { ground } = this;
    this.keep();
    for (let y = WOODS.y - 14; y <= WOODS.y + 14; y++)
      for (let x = WOODS.x - 16; x <= WOODS.x + 16; x++)
        if (ground[at(x, y)] === FREE && inWoods(x, y)) ground[at(x, y)] = WOOD;
    for (let y = MEADOW.y - 1; y <= MEADOW.y + MEADOW.h; y++)
      for (let x = MEADOW.x; x < MEADOW.x + MEADOW.w; x++) ground[at(x, y)] = WOOD;
    // The road round the square, the avenue, and the ways through the wall.
    for (let x = 0; x < SQUARE.w; x++) for (const y of [0, SQUARE.h - 1]) this.tread(x, y);
    for (let y = 0; y < SQUARE.h; y++) for (const x of [0, SQUARE.w - 1]) this.tread(x, y);
    for (let x = AVENUE.from; x <= AVENUE.to; x++) this.tread(x, AVENUE.y);
    for (const [x, y] of WALL_GAPS) this.tread(x, y);
    // From every shop's door straight out to its street.
    for (const [id, s] of Object.entries(FIXED_SITES)) {
      const lot = makeLot(s.x, s.y, s.w, s.h, s.front);
      this.fixed.set(id as Fixed, lot);
      const [x, door] = lot.door;
      for (let y = door + 1; ground[at(x, y)] !== LANE; y++) this.tread(x, y);
    }
    for (let i = 0; i + 1 < TRAIL.length; i++) this.walk(TRAIL[i]!, (x, y) => this.is(TRAIL[i + 1]!, x, y));
    // Through the gap south of the square, down to the coast road: the spine of the company quarter.
    const [gx, gy] = WALL_GAPS.at(-1)!;
    this.walk([gx, gy + 1], (x, y) => y > SQUARE.h && isPavement(x, y));
    this.lanesAtFixed = this.laneTiles.length;
  }

  /** Marks the ground that is drawn by hand, before anything is placed or trodden on what is left. */
  private keep(): void {
    const { ground } = this;
    const mark = ([x0, y0, x1, y1]: Box, what: number) => {
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) ground[at(x, y)] = what;
    };
    mark([-MID, COAST, SPAN - MID - 1, SPAN - MID - 1], KEPT);
    for (let y = -MID; y < COAST; y++)
      for (let x = -MID; x < SPAN - MID; x++) if (inOldTown(x, y)) ground[at(x, y)] = KEPT;
    mark([SQUARE.x, SQUARE.y, SQUARE.x + SQUARE.w - 1, SQUARE.y + SQUARE.h - 1], KEPT);
    for (const {
      box: [x0, y0, x1, y1],
    } of ROADS)
      for (let y = y0 - 1; y <= y1 + 1; y++)
        for (let x = x0 - 1; x <= x1 + 1; x++) {
          if (isPavement(x, y)) ground[at(x, y)] = LANE;
          else if (isRoadway(x, y)) ground[at(x, y)] = KEPT;
        }
    for (const { box } of CAR_PARKS) mark(box, KEPT);
    for (const { box } of STREETS) mark(box, LANE);
    // The quarters are their own files' ground (`district.ts`).
    for (const { box } of DISTRICTS) mark(box, KEPT);
    // A wall is as good as a house: nobody builds against it, or with their door to it.
    for (const {
      box: [x0, y0, x1, y1],
    } of WALLS)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) if (ground[at(x, y)] !== LANE) ground[at(x, y)] = BUILT;
    for (const [x, y] of GATE_TOWERS) ground[at(x, y)] = BUILT;
    for (const [x, y] of WALL_GAPS) ground[at(x, y)] = FREE;
    for (const s of [...Object.values(FIXED_SITES), ...TOWNHOUSES, HALL, GARAGE_SITE])
      mark([s.x, s.y, s.x + s.w - 1, s.y + s.h - 1], BUILT);
  }

  private is([x, y]: readonly [number, number], px: number, py: number): boolean {
    return x === px && y === py;
  }

  private tread(x: number, y: number): void {
    const i = at(x, y);
    if (this.ground[i] === LANE) return;
    this.ground[i] = LANE;
    this.laneTiles.push([x, y]);
  }

  /** Grows to `n` companies. */
  grow(n: number): void {
    while (this.companies.length < n) {
      const k = this.companies.length;
      const rnd = dice(SEED * 15485863 + k * 32452843 + 5);
      const front: Front = rnd() < 0.5 ? "right" : "down";
      const size: [number, number, Front] =
        front === "down" ? [PLOT_W, PLOT_H, front] : [PLOT_H, PLOT_W, front];
      this.companies.push(this.build(size, rnd));
      this.lanes.push(this.laneTiles.length);
    }
  }

  /** Finds a building its ground, stands it there and treads its lanes. */
  private build([w, h, front]: readonly [number, number, Front], rnd: () => number): Lot {
    const lot = this.place(w, h, front, rnd);
    for (let y = lot.y; y < lot.y + h; y++)
      for (let x = lot.x; x < lot.x + w; x++) this.ground[at(x, y)] = BUILT;
    const { out, left, right } = doorstep(lot.door, front);
    // Grass either side of the step, whoever's lane comes by: the paper and the pumpkins land there.
    for (const [x, y] of [left, right]) this.ground[at(x, y)] = KEPT;
    this.walk(out, (x, y) => this.ground[at(x, y)] === LANE);
    this.shortcut(out);
    return lot;
  }

  private place(w: number, h: number, front: Front, rnd: () => number): Lot {
    for (let r = 0; r < MID - RING.rx - 12; r++) {
      const tries = 14 + r * 3;
      for (let i = 0; i < tries; i++) {
        const a = rnd() * Math.PI * 2;
        const x = Math.round(RING.x + Math.cos(a) * (RING.rx + r) - w / 2);
        const y = Math.round(RING.y + Math.sin(a) * (RING.ry + r) - h / 2);
        const lot = makeLot(x, y, w, h, front);
        if (this.fits(lot)) return lot;
      }
    }
    throw new Error("the town has run out of ground");
  }

  /** Room for `lot`: nothing on it or right beside it, no neighbour within `GAP`, and nobody across its door. */
  private fits(lot: Lot): boolean {
    const { x, y, w, h, front } = lot;
    if (y + h > SHORE) return false;
    for (let dy = -GAP; dy < h + GAP; dy++)
      for (let dx = -GAP; dx < w + GAP; dx++) {
        const g = this.ground[at(x + dx, y + dy)];
        if (g === FREE) continue;
        if (g === BUILT) return false;
        // The square's road may run right past, woods and lanes a tile off.
        const beside = dx >= -1 && dy >= -1 && dx <= w && dy <= h;
        if (beside) return false;
      }
    const [ox, oy] = front === "down" ? [0, 1] : [1, 0];
    const wide = front === "down" ? w : h;
    for (let d = 1; d <= FORECOURT; d++)
      for (let i = -1; i <= wide; i++) {
        const px = front === "down" ? x + i : x + w - 1 + d * ox;
        const py = front === "down" ? y + h - 1 + d * oy : y + i;
        if (this.ground[at(px, py)] === BUILT) return false;
      }
    // Nor may it stand on somebody else's forecourt.
    for (const o of [...this.fixed.values(), ...this.companies]) {
      const { out } = doorstep(o.door, o.front);
      const [fx, fy] = o.front === "down" ? [0, 1] : [1, 0];
      for (let d = 0; d < FORECOURT; d++) {
        const [px, py] = [out[0] + fx * d, out[1] + fy * d];
        if (px >= x - 1 && px <= x + w && py >= y - 1 && py <= y + h) return false;
      }
    }
    return true;
  }

  /** What a step onto (x, y) costs a lane: more over rough ground, so that no two run straight. */
  private toll(x: number, y: number): number {
    const g = this.ground[at(x, y)];
    if (g === LANE) return 0.35;
    if (g === BUILT || g === KEPT) return Number.POSITIVE_INFINITY;
    // Rough ground is a good deal dearer than smooth, or every lane would be a ruler's edge.
    let cost = 1 + drift(x * 0.24, y * 0.24, 3) ** 2 * 9 + speck(x, y, 4) * 0.8;
    if (g === WOOD) cost += 1.2;
    // Not along a wall: there is a yard to get round.
    for (const [dx, dy] of SIDES) if (this.ground[at(x + dx, y + dy)] === BUILT) cost += 2.5;
    return cost;
  }

  /** Treads the easiest way from `from` to the first tile `to` says yes to. Returns whether there was one. */
  private walk(from: readonly [number, number], to: (x: number, y: number) => boolean): boolean {
    const [sx, sy] = from;
    const cost = new Map<number, number>([[at(sx, sy), 0]]);
    const prev = new Map<number, number>();
    const open = new Heap();
    open.push(0, at(sx, sy));
    const done = new Set<number>();
    for (let i = open.pop(); i !== undefined; i = open.pop()) {
      if (done.has(i)) continue;
      done.add(i);
      const x = (i % SPAN) - MID;
      const y = Math.floor(i / SPAN) - MID;
      if (to(x, y)) {
        const way: number[] = [];
        for (let k: number | undefined = i; k !== undefined; k = prev.get(k)) way.push(k);
        for (const k of way.reverse()) this.tread((k % SPAN) - MID, Math.floor(k / SPAN) - MID);
        return true;
      }
      if (done.size > 9000) return false;
      const here = cost.get(i)!;
      for (const [dx, dy] of SIDES) {
        const n = at(x + dx, y + dy);
        const c = here + this.toll(x + dx, y + dy);
        if (c < (cost.get(n) ?? Number.POSITIVE_INFINITY)) {
          cost.set(n, c);
          prev.set(n, i);
          open.push(c, n);
        }
      }
    }
    return false;
  }

  /**
   * A second way out, where the lane is a long way round to somewhere near by: so the town has corners to turn and
   * no street is a sack.
   */
  private shortcut(from: readonly [number, number]): void {
    const far = this.laneDistances(from);
    let best: [number, number] | null = null;
    let gain = 14;
    for (const [x, y] of this.laneTiles) {
      const straight = Math.abs(x - from[0]) + Math.abs(y - from[1]);
      if (straight < 4 || straight > 13) continue;
      const round = far.get(at(x, y)) ?? 0;
      if (round - straight * 2.2 > gain) {
        gain = round - straight * 2.2;
        best = [x, y];
      }
    }
    if (!best) return;
    const goal = best;
    this.walk(from, (x, y) => this.is(goal, x, y));
  }

  /** How far each lane tile is from `from` along the lanes. */
  private laneDistances(from: readonly [number, number]): Map<number, number> {
    const out = new Map<number, number>([[at(...from), 0]]);
    const queue: (readonly [number, number])[] = [from];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i]!;
      const d = out.get(at(x, y))!;
      for (const [dx, dy] of SIDES) {
        const n = at(x + dx, y + dy);
        if (out.has(n) || this.ground[n] !== LANE) continue;
        out.set(n, d + 1);
        queue.push([x + dx, y + dy]);
      }
    }
    return out;
  }
}

/** A queue that hands out the cheapest tile first. */
class Heap {
  private readonly keys: number[] = [];
  private readonly values: number[] = [];

  push(key: number, value: number): void {
    const { keys, values } = this;
    let i = keys.length;
    keys.push(key);
    values.push(value);
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (keys[up]! <= key) break;
      keys[i] = keys[up]!;
      values[i] = values[up]!;
      i = up;
    }
    keys[i] = key;
    values[i] = value;
  }

  pop(): number | undefined {
    const { keys, values } = this;
    if (keys.length === 0) return undefined;
    const top = values[0]!;
    const key = keys.pop()!;
    const value = values.pop()!;
    const n = keys.length;
    if (n === 0) return top;
    let i = 0;
    for (;;) {
      let next = i * 2 + 1;
      if (next >= n) break;
      if (next + 1 < n && keys[next + 1]! < keys[next]!) next++;
      if (keys[next]! >= key) break;
      keys[i] = keys[next]!;
      values[i] = values[next]!;
      i = next;
    }
    keys[i] = key;
    values[i] = value;
    return top;
  }
}

/** One plan for everyone in this process: it only ever grows, and what stands in it never moves. */
let plan: Plan | null = null;
const planFor = (n: number): Plan => {
  plan ??= new Plan();
  plan.grow(n);
  return plan;
};

/** The ground company site `n` stands on. */
export const siteLot = (n: number): Lot => planFor(n + 1).companies[n]!;
/** The site whose door is on (x, y), among those the town has grown to. */
export function siteAtDoor(x: number, y: number): number | null {
  const n = planFor(0).companies.findIndex((l) => l.door[0] === x && l.door[1] === y);
  return n < 0 ? null : n;
}
/** Where a shop or the Julemarked gate stands. */
export const fixedLot = (id: Fixed): Lot => planFor(0).fixed.get(id)!;
export const fixedLots = (): ReadonlyMap<Fixed, Lot> => planFor(0).fixed;

/** The lanes of a town with sites up to `n` (not counting it), the square's road among them. */
export function lanesOf(n: number): readonly (readonly [number, number])[] {
  const p = planFor(n);
  return p.laneTiles.slice(0, n > 0 ? p.lanes[n - 1] : p.lanesAtFixed);
}
