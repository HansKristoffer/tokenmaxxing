/**
 * Ways through town for a car, for the race courses that are not laid down the middle of a road: from spot to spot over
 * a grid of half tiles, with room to spare on either side, by road where there is one. Worked out from the same walls a
 * car runs into, so what it finds can be driven. Town Limits (`town-limits.ts`) and the courses people draw
 * (`race-draw.ts`) both go by it.
 */
import { type DriveGround, DriveMap } from "./drive.ts";
import type { Spot } from "./races.ts";

/** Half the width of what fits all the way round: a third more than the widest car. And what has room to be driven well. */
const ROOM = 0.8;
const ROOMY = 1.1;
/** A tile of road, and what one of rough ground costs beside it, and one between two walls: tenths. */
const SMOOTH = 10;
const ROUGH = 14;
const TIGHT = 40;
const DEAREST = 60_000;
/** So much of a way is straightened at once, tiles. */
const WINDOW = 45;
/** How far either way of where a gate would be a better place is looked for, and how clear of a corner that is. */
const CORNER = 3;

const STEPS = [
  [1, 0, 1],
  [-1, 0, 1],
  [0, 1, 1],
  [0, -1, 1],
  [1, 1, Math.SQRT2],
  [1, -1, Math.SQRT2],
  [-1, 1, Math.SQRT2],
  [-1, -1, Math.SQRT2],
] as const;
const NEVER = 2 ** 31 - 1;

/** What makes the ground of one course other than that of the next. */
interface Rules {
  /** Whether it goes by (x, y) at all. */
  goes?(x: number, y: number): boolean;
  /** How many times as dear (x, y) is. */
  dearer?(x: number, y: number): number;
}

/** The town as a course goes about it: on a grid of half tiles, a spot of it by its number (`at`). */
export class Ways {
  private readonly room: DriveMap;
  private readonly roomy: DriveMap;
  private readonly x0: number;
  private readonly y0: number;
  private readonly cols: number;
  /** What a tile's step onto each spot costs; 0 where nobody goes. */
  private readonly prices: Uint16Array;

  constructor(
    private readonly ground: DriveGround,
    private readonly rules: Rules = {},
  ) {
    this.room = new DriveMap(ground, ROOM);
    this.roomy = new DriveMap(ground, ROOMY);
    const { x0, z0, x1, z1 } = ground.solids.ground;
    this.x0 = x0;
    this.y0 = z0;
    this.cols = Math.ceil((x1 - x0) * 2);
    this.prices = new Uint16Array(this.cols * Math.ceil((z1 - z0) * 2));
    for (let i = 0; i < this.prices.length; i++) this.prices[i] = this.price(...this.at(i));
  }

  /** The middle of spot `i`. */
  at(i: number): Spot {
    return [this.x0 + ((i % this.cols) + 0.5) / 2, this.y0 + (Math.floor(i / this.cols) + 0.5) / 2];
  }

  /** The spot (x, y) is in. */
  spot(x: number, y: number): number {
    return Math.floor((y - this.y0) * 2) * this.cols + Math.floor((x - this.x0) * 2);
  }

  /** What a tile's going by here costs; 0 where nobody goes. */
  price(x: number, y: number): number {
    const { goes, dearer } = this.rules;
    if (!this.room.reaches(x, y) || (goes && !goes(x, y))) return 0;
    const plain = this.ground.isRoad(x, y) ? SMOOTH : this.roomy.reaches(x, y) ? ROUGH : TIGHT;
    return Math.min(DEAREST, Math.round(plain * (dearer?.(x, y) ?? 1)));
  }

  /** Where on the grid nobody goes, spot by spot in rows of `cols` from its north-west corner: for a picture of it. */
  shut(): { x0: number; y0: number; cols: number; rows: number; isShut: boolean[] } {
    const { x0, y0, cols, prices } = this;
    return { x0, y0, cols, rows: prices.length / cols, isShut: Array.from(prices, (price) => price === 0) };
  }

  /** The nearest spot a car goes by, if there is one within `reach` tiles. */
  near([x, y]: Spot, reach: number): number | null {
    let best: number | null = null;
    let bestAt = reach;
    const rows = this.prices.length / this.cols;
    for (let j = Math.floor((y - reach - this.y0) * 2); j <= (y + reach - this.y0) * 2; j++)
      for (let i = Math.floor((x - reach - this.x0) * 2); i <= (x + reach - this.x0) * 2; i++) {
        if (i < 0 || j < 0 || i >= this.cols || j >= rows || !this.prices[j * this.cols + i]) continue;
        const [sx, sy] = this.at(j * this.cols + i);
        const d = Math.hypot(sx - x, sy - y);
        if (d < bestAt) [best, bestAt] = [j * this.cols + i, d];
      }
    return best;
  }

  /** The cheapest way from one spot to another, both in it, that doesn't `shun` where it goes nor cost more than `most`. */
  way(
    from: number,
    to: number,
    { shuns, most = NEVER }: { shuns?(x: number, y: number): boolean; most?: number } = {},
  ): number[] | null {
    const { cols, prices } = this;
    const cost = new Int32Array(prices.length).fill(NEVER);
    const came = new Int32Array(prices.length);
    cost[from] = 0;
    // Every step costs a whole number: spots wait in a queue per cost, and the cheapest is at hand.
    const queues: (number[] | undefined)[] = [[from]];
    for (let c = 0; c < queues.length && c <= most; c++) {
      for (const at of queues[c] ?? []) {
        if (cost[at] !== c) continue;
        if (at === to) {
          const out = [at];
          while (out.at(-1) !== from) out.push(came[out.at(-1)!]!);
          return out.reverse();
        }
        const col = at % cols;
        for (const [dx, dy, long] of STEPS) {
          if (col + dx < 0 || col + dx >= cols) continue;
          const next = at + dy * cols + dx;
          const price = prices[next];
          if (!price) continue;
          const total = c + Math.round(price * long);
          if (total >= cost[next]! || shuns?.(...this.at(next))) continue;
          cost[next] = total;
          came[next] = at;
          queues[total] ??= [];
          queues[total].push(next);
        }
      }
      queues[c] = undefined;
    }
    return null;
  }

  /** Tiles of a way that are not on a road. */
  offRoad(way: readonly number[]): number {
    return way.filter((i) => !this.ground.isRoad(...this.at(i))).length / 2;
  }

  /** What going straight from one spot to another costs, as `way` counts it; none when something is in between. */
  straight([ax, ay]: Spot, [bx, by]: Spot): number {
    const far = Math.hypot(bx - ax, by - ay);
    const steps = Math.max(1, Math.ceil(far * 2));
    let sum = 0;
    for (let s = 1; s <= steps; s++) {
      const price = this.price(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps);
      if (!price) return Number.POSITIVE_INFINITY;
      sum += (price * far) / steps;
    }
    return sum;
  }

  /** Only the corners of a way: from each on to the furthest spot within `WINDOW` that is no dearer to go straight to. */
  corners(way: readonly number[]): Spot[] {
    const spots = way.map((i) => this.at(i));
    const cost = [0];
    const long = [0];
    for (let i = 1; i < spots.length; i++) {
      const step = Math.hypot(spots[i]![0] - spots[i - 1]![0], spots[i]![1] - spots[i - 1]![1]);
      cost.push(cost[i - 1]! + this.prices[way[i]!]! * step);
      long.push(long[i - 1]! + step);
    }
    const out = [spots[0]!];
    for (let i = 0; i < spots.length - 1;) {
      let j = i + 1;
      while (j < spots.length - 1 && long[j + 1]! - long[i]! <= WINDOW) j++;
      while (j > i + 1 && this.straight(spots[i]!, spots[j]!) > (cost[j]! - cost[i]!) * 1.04 + 1) j--;
      out.push(spots[j]!);
      i = j;
    }
    return out;
  }

  /** How much room there is beside a spot on a way going `a`, on the tighter side, tiles. */
  beside([x, y]: Spot, a: number): number {
    let clear = 0;
    while (clear < 2) {
      const d = clear + 0.5;
      const [dx, dy] = [-Math.sin(a) * d, Math.cos(a) * d];
      if (!this.price(x + dx, y + dy) || !this.price(x - dx, y - dy)) break;
      clear = d;
    }
    return clear;
  }
}

/** Where along `line` the gates are, tiles from its start: about evenly, where there is room beside the way. */
export function gatesAlong(line: readonly Spot[], ways: Ways, every: number, shift: number): number[] {
  const legs = line.slice(1).map(([bx, by], i) => {
    const [ax, ay] = line[i]!;
    return { x: ax, y: ay, a: Math.atan2(by - ay, bx - ax), long: Math.hypot(bx - ax, by - ay) };
  });
  const whole = legs.reduce((sum, l) => sum + l.long, 0);
  const n = Math.max(1, Math.round(whole / every));
  const roomAt = (d: number): number => {
    let left = d;
    for (const l of legs) {
      if (left <= l.long) {
        const isCorner = left < CORNER || l.long - left < CORNER;
        const at: Spot = [l.x + Math.cos(l.a) * left, l.y + Math.sin(l.a) * left];
        return ways.beside(at, l.a) - (isCorner ? 3 : 0);
      }
      left -= l.long;
    }
    return Number.NEGATIVE_INFINITY;
  };
  const out = [0];
  for (let k = 1; k < n; k++) {
    const wanted = Math.round((k * whole) / n);
    let [best, bestAt] = [wanted, Number.NEGATIVE_INFINITY];
    for (let by = 0; by <= shift; by++)
      for (const d of [wanted - by, wanted + by]) {
        const room = roomAt(d) - by * 0.01;
        if (room > bestAt) [best, bestAt] = [d, room];
      }
    out.push(best);
  }
  return out;
}
