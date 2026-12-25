/**
 * Finding a way over the town: for the bots (`bots.ts`), and for a breakout's boss and its robots
 * (`breakout-sim.ts`), which are wider than a person. The town is a grid of cells, each open when a body that wide can stand at its middle, joined
 * to the next when it can walk straight across. A cell is a tile, and half one for something as wide as the boss,
 * which would otherwise miss every street whose middle runs along a tile's edge. A way is a field of distances from
 * where it leads, so whoever is after the same somebody shares one.
 */
import { isClear } from "./body.ts";
import type { Solids } from "./solids.ts";

/** A line is tried this often along it: close enough that nothing thin slips between, for the narrowest walker. */
const SAMPLE = 0.3;
/** Wider than this and a walker's cells are half a tile. */
const WIDE = 0.5;
/** Further off than this nobody looks for a straight line: the way round is as good and costs less. */
const STRAIGHT_MOST = 16;
/** Cells looked ahead along a way, to cut its corners. */
const AHEAD = 8;
/** Ways kept at a time, by where they lead. */
const FIELDS = 24;

const EAST = 1;
const SOUTH = 2;

export interface Spot {
  x: number;
  z: number;
}

const made = new WeakMap<Solids, Map<number, Paths>>();

const distance = (a: Spot, b: Spot): number => Math.hypot(b.x - a.x, b.z - a.z);
/** Whether `p` is on the line from `a` to `b`, or as good as. */
const isBetween = (p: Spot, a: Spot, b: Spot): boolean =>
  distance(p, a) + distance(p, b) < distance(a, b) + 0.01;

export class Paths {
  private readonly x0: number;
  private readonly z0: number;
  /** A cell's side, tiles. */
  private readonly cell: number;
  private readonly width: number;
  private readonly height: number;
  /** Which cells are joined to the one east and south of them. */
  private readonly links: Uint8Array;
  /** Which open stretch of town a cell is in; -1 where nothing this wide can stand. */
  private readonly part: Int32Array;
  private readonly queue: Int32Array;
  private readonly fields = new Map<number, Int32Array>();

  /** The grid for these walls and this width, made the first time it is asked for. */
  static of(solids: Solids, r: number): Paths {
    let byWidth = made.get(solids);
    if (!byWidth) {
      byWidth = new Map();
      made.set(solids, byWidth);
    }
    let paths = byWidth.get(r);
    if (!paths) {
      paths = new Paths(solids, r);
      byWidth.set(r, paths);
    }
    return paths;
  }

  private constructor(
    readonly solids: Solids,
    private readonly r: number,
  ) {
    const g = solids.ground;
    this.cell = r > WIDE ? 0.5 : 1;
    this.x0 = Math.floor(g.x0);
    this.z0 = Math.floor(g.z0);
    this.width = Math.ceil((g.x1 - this.x0) / this.cell);
    this.height = Math.ceil((g.z1 - this.z0) / this.cell);
    const size = this.width * this.height;
    this.links = new Uint8Array(size);
    this.part = new Int32Array(size).fill(-1);
    this.queue = new Int32Array(size);
    this.join();
  }

  /** Which cells can be stood on, which lead to which, and the stretches that makes. */
  private join(): void {
    const { width, height, links, part, queue } = this;
    const open = Array.from({ length: width * height }, (_, i) => {
      const { x, z } = this.middle(i);
      return isClear(x, z, this.solids, this.r);
    });
    for (let i = 0; i < open.length; i++) {
      if (!open[i]) continue;
      const at = this.middle(i);
      if (i % width < width - 1 && open[i + 1] && this.isStraight(at, this.middle(i + 1))) links[i]! |= EAST;
      if (i + width < open.length && open[i + width] && this.isStraight(at, this.middle(i + width)))
        links[i]! |= SOUTH;
    }
    let parts = 0;
    for (let from = 0; from < open.length; from++) {
      if (!open[from] || part[from] !== -1) continue;
      part[from] = parts;
      queue[0] = from;
      for (let head = 0, tail = 1; head < tail; head++)
        this.neighbours(queue[head]!, (n) => {
          if (part[n] !== -1) return;
          part[n] = parts;
          queue[tail++] = n;
        });
      parts++;
    }
  }

  private neighbours(i: number, fn: (n: number) => void): void {
    const { width, links } = this;
    if (links[i]! & EAST) fn(i + 1);
    if (links[i]! & SOUTH) fn(i + width);
    if (i % width > 0 && links[i - 1]! & EAST) fn(i - 1);
    if (i >= width && links[i - width]! & SOUTH) fn(i - width);
  }

  private middle(i: number): Spot {
    const [tx, tz] = [i % this.width, Math.floor(i / this.width)];
    return { x: this.x0 + (tx + 0.5) * this.cell, z: this.z0 + (tz + 0.5) * this.cell };
  }

  /** The cell (x, z) is in; -1 out of town. */
  private cellAt({ x, z }: Spot): number {
    const [cx, cz] = [Math.floor((x - this.x0) / this.cell), Math.floor((z - this.z0) / this.cell)];
    return cx < 0 || cx >= this.width || cz < 0 || cz >= this.height ? -1 : cz * this.width + cx;
  }

  /** Whether a body this wide can walk straight from `a` to `b`. Where it starts is taken as read. */
  isStraight(a: Spot, b: Spot): boolean {
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const steps = Math.max(1, Math.ceil(Math.sqrt(dx * dx + dz * dz) / SAMPLE));
    for (let i = 1; i <= steps; i++)
      if (!isClear(a.x + (dx * i) / steps, a.z + (dz * i) / steps, this.solids, this.r)) return false;
    return true;
  }

  /** The open cell nearest to (x, z), of stretch `part` if one is asked for; -1 when there is none. */
  private nearest(x: number, z: number, part?: number): number {
    const { width, height } = this;
    const cx = Math.min(width - 1, Math.max(0, Math.floor((x - this.x0) / this.cell)));
    const cz = Math.min(height - 1, Math.max(0, Math.floor((z - this.z0) / this.cell)));
    let best = -1;
    let least = Number.POSITIVE_INFINITY;
    const look = (tx: number, tz: number) => {
      if (tx < 0 || tz < 0 || tx >= width || tz >= height) return;
      const i = tz * width + tx;
      const in_ = this.part[i]!;
      if (in_ === -1 || (part !== undefined && in_ !== part)) return;
      const at = this.middle(i);
      const far = (at.x - x) ** 2 + (at.z - z) ** 2;
      if (far < least) [best, least] = [i, far];
    };
    look(cx, cz);
    // Ring by ring round it, until one has something.
    for (let k = 1; best < 0 && k < Math.max(width, height); k++)
      for (let j = -k; j <= k; j++) {
        look(cx + j, cz - k);
        look(cx + j, cz + k);
        look(cx - k, cz + j);
        look(cx + k, cz + j);
      }
    return best;
  }

  /** How many cells it is to `goal` from every cell that leads there; -1 from the rest. */
  private field(goal: number): Int32Array {
    const kept = this.fields.get(goal);
    if (kept) return kept;
    if (this.fields.size >= FIELDS) this.fields.clear();
    const { queue } = this;
    const far = new Int32Array(this.part.length).fill(-1);
    far[goal] = 0;
    queue[0] = goal;
    for (let head = 0, tail = 1; head < tail; head++) {
      const i = queue[head]!;
      this.neighbours(i, (n) => {
        if (far[n] !== -1) return;
        far[n] = far[i]! + 1;
        queue[tail++] = n;
      });
    }
    this.fields.set(goal, far);
    return far;
  }

  /**
   * Where to walk, straight, to get from `from` towards `to`: `to` itself when nothing is between, else a place on the
   * way. Where `to` is somewhere this cannot go, the nearest it can get. Null when there is nowhere to walk at all.
   */
  towards(from: Spot, to: Spot): Spot | null {
    if (Math.hypot(to.x - from.x, to.z - from.z) <= STRAIGHT_MOST && this.isStraight(from, to)) return to;
    const start = this.nearest(from.x, from.z);
    if (start < 0) return null;
    const goal = this.nearest(to.x, to.z, this.part[start]);
    if (goal < 0) return null;
    const far = this.field(goal);
    let at = start;
    let best = this.middle(start);
    for (let i = 0; i < AHEAD && at !== goal; i++) {
      const here = at;
      this.neighbours(here, (n) => {
        if (far[n]! < far[at]!) at = n;
      });
      const next = this.middle(at);
      // Already between this cell's middle and the next, they are joined whatever another sample says: turning back
      // would be for ever.
      const isOnIt = i === 0 && isBetween(from, best, next);
      if (!isOnIt && !this.isStraight(from, next)) break;
      best = next;
    }
    return best;
  }

  /**
   * The middles of the cells to go by from `from` to `to`, the last of them `to`'s own; null when there is no way, or
   * nobody this wide can stand in the middle of `to`'s.
   */
  way(from: Spot, to: Spot): Spot[] | null {
    const goal = this.cellAt(to);
    const part = this.part[goal] ?? -1;
    if (part < 0) return null;
    // Close to a wall one may stand where nobody stands in the middle: from the nearest cell that leads there, then.
    const own = this.cellAt(from);
    let at = (this.part[own] ?? -1) < 0 ? this.nearest(from.x, from.z, part) : own;
    if (this.part[at] !== part) return null;
    const far = this.field(goal);
    const out = [this.middle(at)];
    while (at !== goal) {
      this.neighbours(at, (n) => {
        if (far[n]! < far[at]!) at = n;
      });
      out.push(this.middle(at));
    }
    return out;
  }

  /** About how far it is to walk from `from` to `to`, tiles: never less than it is. */
  length(from: Spot, to: Spot): number {
    const straight = distance(from, to);
    if (straight <= STRAIGHT_MOST && this.isStraight(from, to)) return straight;
    const start = this.nearest(from.x, from.z);
    const goal = start < 0 ? -1 : this.nearest(to.x, to.z, this.part[start]);
    return goal < 0 ? straight : Math.max(straight, (this.field(goal)[start]! + 2) * this.cell);
  }

  /** Whether one can walk from `a` to somewhere by `b`: both on the same stretch of town. */
  joins(a: Spot, b: Spot): boolean {
    const [i, j] = [this.nearest(a.x, a.z), this.nearest(b.x, b.z)];
    return i >= 0 && j >= 0 && this.part[i] === this.part[j];
  }
}
