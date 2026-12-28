/**
 * The way by road from one place in town to another, for the gold line on the driver's maps (`hud/drive/`). It goes
 * over the tiles that are asphalt, cobbles or planks, only where a car gets through (the bollards keep it out of the
 * old town), and stays off the kerbs. On two wheels it goes by the paths and over the square as well. Pure over the map
 * and its walls, so it is tested.
 */
import { CAR_MODELS, type CarModel, KMH, TOWN_BIKE } from "@tokenmaxxing/core/cars.ts";
import { carFree, type DriveGround } from "@tokenmaxxing/core/drive.ts";
import type { GameMap } from "@tokenmaxxing/core/maps.ts";
import { COBBLE, CROSSING, PLANKS, ROAD } from "@tokenmaxxing/core/old-town.ts";

export type Point = readonly [x: number, y: number];

/** A line to follow, in tiles going on inside them, and how long it is in tiles. */
export interface Way {
  points: Point[];
  length: number;
}

/** Tiles as the speedometer would have them: what is driven at so many km/h is so many metres long. */
export const metresOf = (tiles: number): number => Math.round((tiles * KMH) / 3.6);

const DRIVEN: readonly string[] = [ROAD, CROSSING, COBBLE, PLANKS];
/** And where else on two wheels: the paths, and the square. */
const RIDDEN: readonly string[] = [...DRIVEN, ",", ":"];
/** What stands in the way is felt for with a short car: turning a long one is the driver's business. */
const PROBE = { ...CAR_MODELS[0]!, length: 1.2 };
const SLIM_PROBE = CAR_MODELS.find((m) => m.id === TOWN_BIKE.model)!;
/** A straight step, a diagonal one, and what a tile by the kerb costs more: tenths of a tile. */
const STRAIGHT = 10;
const DIAGONAL = 14;
const KERB = 7;
/** A place this near the end of the road is driven all the way to. */
const LAST_BIT = 5;
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

/** The town's roads as a net of tiles, worked out once per town. */
export class Roads {
  /** 0 is no road, 1 a road by its kerb, 2 the middle of one. */
  private readonly tiles: Uint8Array;
  private readonly passable = new Map<number, boolean>();
  private readonly probe: CarModel;

  /** `isBike`: the net of what goes on two wheels. */
  constructor(
    private readonly map: GameMap,
    private readonly ground: DriveGround,
    isBike = false,
  ) {
    this.probe = isBike ? SLIM_PROBE : PROBE;
    const goesOn = isBike ? RIDDEN : DRIVEN;
    const { width, height, x0, y0 } = map;
    const isRoad = (x: number, y: number) => goesOn.includes(map.at(x, y));
    this.tiles = new Uint8Array(width * height);
    for (let j = 0; j < height; j++)
      for (let i = 0; i < width; i++) {
        const [x, y] = [x0 + i, y0 + j];
        if (isRoad(x, y))
          this.tiles[j * width + i] = STEPS.every(([dx, dy]) => isRoad(x + dx, y + dy)) ? 2 : 1;
      }
  }

  private at(x: number, y: number): number {
    const [i, j] = [x - this.map.x0, y - this.map.y0];
    return i < 0 || j < 0 || i >= this.map.width || j >= this.map.height
      ? 0
      : this.tiles[j * this.map.width + i]!;
  }

  /** Whether a car gets from the middle of tile (x, y) to the middle of the next. */
  private through(x: number, y: number, step: number): boolean {
    const [dx, dy] = STEPS[step]!;
    if (!this.at(x + dx, y + dy)) return false;
    if (dx && dy && !(this.at(x + dx, y) && this.at(x, y + dy))) return false;
    const key = ((y - this.map.y0) * this.map.width + x - this.map.x0) * STEPS.length + step;
    let ok = this.passable.get(key);
    if (ok === undefined) {
      const a = Math.atan2(dy, dx);
      ok = [0.5, 1].every((k) => carFree(this.ground, x + 0.5 + dx * k, y + 0.5 + dy * k, a, this.probe));
      this.passable.set(key, ok);
    }
    return ok;
  }

  /** The road tile nearest to a point, or null with none within `reach` tiles. */
  near([x, y]: Point, reach = 14): readonly [number, number] | null {
    const [tx, ty] = [Math.floor(x), Math.floor(y)];
    let best: readonly [number, number] | null = null;
    let bestAt = reach;
    for (let j = ty - reach; j <= ty + reach; j++)
      for (let i = tx - reach; i <= tx + reach; i++) {
        if (!this.at(i, j)) continue;
        const d = Math.hypot(i + 0.5 - x, j + 0.5 - y);
        if (d < bestAt) [best, bestAt] = [[i, j], d];
      }
    return best;
  }

  /**
   * The way from `from` to `to`, or to where the road comes nearest to it. Null when there is no road by `from`, or
   * none that leads any nearer.
   */
  way(from: Point, to: Point): Way | null {
    const start = this.near(from);
    if (!start) return null;
    const { width, x0, y0 } = this.map;
    const index = (x: number, y: number) => (y - y0) * width + (x - x0);
    const cost = new Map<number, number>([[index(...start), 0]]);
    const came = new Map<number, number>();
    // Every step costs a small whole number, so tiles wait in a queue per cost and the cheapest is at hand.
    const queues: number[][] = [[index(...start)]];
    let end = index(...start);
    let endAt = Math.hypot(from[0] - to[0], from[1] - to[1]);
    for (let c = 0; c < queues.length; c++)
      for (const at of queues[c] ?? []) {
        if (cost.get(at) !== c) continue;
        const x = (at % width) + x0;
        const y = Math.floor(at / width) + y0;
        const far = Math.hypot(x + 0.5 - to[0], y + 0.5 - to[1]);
        // The nearest one gets, and of two as near the one reached first.
        if (far < endAt - 0.01) [end, endAt] = [at, far];
        for (let s = 0; s < STEPS.length; s++) {
          if (!this.through(x, y, s)) continue;
          const [dx, dy] = STEPS[s]!;
          const next = index(x + dx, y + dy);
          const total = c + (dx && dy ? DIAGONAL : STRAIGHT) + (this.at(x + dx, y + dy) === 1 ? KERB : 0);
          if (total >= (cost.get(next) ?? Infinity)) continue;
          cost.set(next, total);
          came.set(next, at);
          queues[total] ??= [];
          queues[total].push(next);
        }
      }
    const tiles: Point[] = [];
    for (let at: number | undefined = end; at !== undefined; at = came.get(at))
      tiles.push([(at % width) + x0 + 0.5, Math.floor(at / width) + y0 + 0.5]);
    tiles.reverse();
    if (tiles.length < 2) return null;
    const points = this.straighten(tiles);
    points[0] = from;
    if (endAt > 0.75 && endAt <= LAST_BIT) points.push(to);
    return { points, length: lengthOf(points) };
  }

  /** Only the corners: from each, on to the furthest tile the straight line to keeps to the road. */
  private straighten(tiles: readonly Point[]): Point[] {
    const out: Point[] = [tiles[0]!];
    let i = 0;
    while (i < tiles.length - 1) {
      let j = tiles.length - 1;
      while (j > i + 1 && !this.clear(tiles[i]!, tiles[j]!)) j--;
      out.push(tiles[j]!);
      i = j;
    }
    return out;
  }

  private clear([ax, ay]: Point, [bx, by]: Point): boolean {
    const far = Math.hypot(bx - ax, by - ay);
    const steps = Math.ceil(far * 2);
    const a = Math.atan2(by - ay, bx - ax);
    // Along a kerb only straight: across a corner it would cut it.
    const straight = ax === bx || ay === by;
    for (let s = 0; s <= steps; s++) {
      const [x, y] = [ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps];
      const tile = this.at(Math.floor(x), Math.floor(y));
      if (tile === 0 || (tile === 1 && !straight)) return false;
      if (tile === 1 && !carFree(this.ground, x, y, a, this.probe)) return false;
    }
    return true;
  }
}

const lengthOf = (points: readonly Point[]): number =>
  points.slice(1).reduce((sum, p, i) => sum + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]), 0);

/** What is left of `way` for somebody at (x, y), and how far beside it they are, in tiles. */
export function restOf(way: Way, x: number, y: number): Way & { off: number } {
  let best = { off: Infinity, i: 0, at: way.points[0]! };
  for (let i = 0; i + 1 < way.points.length; i++) {
    const [ax, ay] = way.points[i]!;
    const [bx, by] = way.points[i + 1]!;
    const [dx, dy] = [bx - ax, by - ay];
    const k = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    const at: Point = [ax + dx * k, ay + dy * k];
    const off = Math.hypot(at[0] - x, at[1] - y);
    // Of two bits as near, the later one: where the way passes the same place twice.
    if (off <= best.off + 1e-6) best = { off, i, at };
  }
  const points = [best.at, ...way.points.slice(best.i + 1)];
  return { points, length: lengthOf(points), off: best.off };
}
