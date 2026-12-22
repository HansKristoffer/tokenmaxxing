/**
 * The way through town for a bot: a grid of the tiles one can stand in the middle of, and which of their neighbours
 * one can walk straight on to. Worked out from the same solids that stop everybody (`solids.ts`), so a way it finds
 * can be walked.
 */
import { isClear, RADIUS } from "./body.ts";
import type { Solids } from "./solids.ts";

type Spot = readonly [x: number, z: number];

/** A little more than a body, so nobody scrapes along a wall. */
const ROOM = RADIUS + 0.03;
/** How closely a straight line is looked along, tiles. */
const PACE = 0.2;
const ASIDE = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
] as const;

export class Nav {
  private readonly w: number;
  private readonly x0: number;
  private readonly z0: number;
  /** A bit for each of `ASIDE` that can be walked to; 16 for a tile one can stand on at all. */
  private readonly cells: Uint8Array;
  /** Where the search came from to each cell, and in which search that was. */
  private readonly from: Int32Array;
  private readonly found: Uint32Array;
  private search = 0;

  constructor(readonly solids: Solids) {
    const g = solids.ground;
    this.x0 = Math.floor(g.x0);
    this.z0 = Math.floor(g.z0);
    this.w = Math.ceil(g.x1) - this.x0;
    const size = this.w * (Math.ceil(g.z1) - this.z0);
    this.cells = new Uint8Array(size);
    this.from = new Int32Array(size);
    this.found = new Uint32Array(size);
    for (let c = 0; c < size; c++) if (isClear(...this.middle(c), solids, ROOM)) this.cells[c] = 16;
    for (let c = 0; c < size; c++)
      for (const [i, [dx, dz]] of ASIDE.entries()) {
        const [x, z] = this.middle(c);
        const to = this.cellAt(x + dx, z + dz);
        if (this.cells[c] && to >= 0 && this.cells[to] && this.isStraight([x, z], [x + dx, z + dz]))
          this.cells[c]! |= 1 << i;
      }
  }

  private middle(c: number): [number, number] {
    return [this.x0 + (c % this.w) + 0.5, this.z0 + Math.floor(c / this.w) + 0.5];
  }

  private cellAt(x: number, z: number): number {
    const [i, j] = [Math.floor(x) - this.x0, Math.floor(z) - this.z0];
    const c = j * this.w + i;
    return i < 0 || i >= this.w || j < 0 || c >= this.cells.length ? -1 : c;
  }

  /** Whether one can walk from `a` to `b` in a straight line. */
  isStraight(a: Spot, b: Spot): boolean {
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const steps = Math.ceil(Math.hypot(dx, dz) / PACE);
    for (let i = 1; i <= steps; i++)
      if (!isClear(a[0] + (dx * i) / steps, a[1] + (dz * i) / steps, this.solids, ROOM)) return false;
    return true;
  }

  /** The tiles to go by from `a` to `b`, the last of them `b`'s own; null when there is no way. */
  way(a: Spot, b: Spot): [number, number][] | null {
    const goal = this.cellAt(...b);
    if (goal < 0 || !this.cells[goal]) return null;
    const run = ++this.search;
    const queue: number[] = [];
    // Close to a wall one may stand where nobody stands in the middle: from whichever tile is next to it, then.
    for (const [dx, dz] of [[0, 0], ...ASIDE, [1, 1], [1, -1], [-1, 1], [-1, -1]] as const) {
      const c = this.cellAt(a[0] + dx, a[1] + dz);
      if (c < 0 || !this.cells[c]) continue;
      this.found[c] = run;
      this.from[c] = -1;
      queue.push(c);
      if (dx === 0 && dz === 0) break;
    }
    for (let k = 0; k < queue.length; k++) {
      const c = queue[k]!;
      if (c === goal) return this.back(goal);
      for (const [i, [dx, dz]] of ASIDE.entries()) {
        const to = c + dx + dz * this.w;
        if (!(this.cells[c]! & (1 << i)) || this.found[to] === run) continue;
        this.found[to] = run;
        this.from[to] = c;
        queue.push(to);
      }
    }
    return null;
  }

  private back(goal: number): [number, number][] {
    const out: [number, number][] = [];
    for (let c = goal; c >= 0; c = this.from[c]!) out.unshift(this.middle(c));
    return out;
  }
}
