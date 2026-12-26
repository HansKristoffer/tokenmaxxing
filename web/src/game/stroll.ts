/**
 * Walking freely, in the follow view: the figure has a place between the tiles and goes any way at all, while the
 * server and everybody else stay on tiles. Here is the pure part: how the figure moves and slides along what is shut,
 * and which steps to send as it passes from tile to tile. Positions are in the tiles `drawPos` draws by: a tile's
 * middle is its number.
 */
import {
  type Facing,
  RUN_STEP_MS,
  SNEAK_STEP_MS,
  WALK_STEP_MS,
  WAYS,
  type Way,
} from "@tokenmaxxing/core/world.ts";

/** Tiles a second. Running is a little under the pace the server counts steps by: at a slant more tiles are crossed. */
export const SPEED = {
  walk: 1000 / WALK_STEP_MS,
  run: (1000 / RUN_STEP_MS) * 0.95,
  sneak: 1000 / SNEAK_STEP_MS,
};
/** How much room a person takes, in tiles: what they cannot get closer to a wall than. */
export const BODY = 0.25;
/** Each of these ms closes two thirds of what is left of a change of pace: off and stopped within a tenth of a second. */
const PACE_MS = 30;
/** How far into a tile a straight crossing gets before it is sent: until then the other axis may make it a diagonal. */
const LINGER = 0.48;
/** A correction nearer than this is walked off gently; further, the figure is simply there. */
export const GENTLE = 1.5;
const PULL_MS = 70;
/** A point of a clicked walk is rounded from this far, the last one walked right up to. */
const ROUNDED = 0.4;
const THERE = 0.06;

export type Point = [x: number, y: number];
export type Shut = (x: number, y: number) => boolean;
/** Where one ends up who would stand at (x, y): out of what lies anyhow on the tiles, a car at a slant. */
export type Clear = (x: number, y: number, body: number) => Point;

export interface Stroll {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Where the body points, radians: 0 is +x, a quarter turn is +y (down the map). */
  a: number;
  /** A clicked walk still to go. */
  points: Point[];
  /** Where a correction is taking the figure; the keys wait until it is there. */
  pull: Point | null;
}

export const newStroll = (x: number, y: number, a: number): Stroll => ({
  x,
  y,
  vx: 0,
  vy: 0,
  a,
  points: [],
  pull: null,
});

export const tileOf = (s: { x: number; y: number }): Point => [Math.round(s.x), Math.round(s.y)];

/** Out of every shut tile round (s.x, s.y). The tile `under`, which one stands in already, holds nobody. */
function pushOut(s: Stroll, shut: Shut, under: Point): void {
  const [cx, cy] = tileOf(s);
  for (let ty = cy - 1; ty <= cy + 1; ty++)
    for (let tx = cx - 1; tx <= cx + 1; tx++) {
      if ((tx === under[0] && ty === under[1]) || !shut(tx, ty)) continue;
      const nx = Math.max(tx - 0.5, Math.min(tx + 0.5, s.x));
      const ny = Math.max(ty - 0.5, Math.min(ty + 0.5, s.y));
      const d = Math.hypot(s.x - nx, s.y - ny);
      if (d >= BODY) continue;
      if (d > 1e-6) {
        s.x = nx + ((s.x - nx) / d) * BODY;
        s.y = ny + ((s.y - ny) / d) * BODY;
      } else {
        // Right inside it: back out the shortest way.
        const dx = s.x - tx;
        const dy = s.y - ty;
        if (Math.abs(dx) > Math.abs(dy)) s.x = tx + Math.sign(dx) * (0.5 + BODY);
        else s.y = ty + (Math.sign(dy) || 1) * (0.5 + BODY);
      }
    }
}

/**
 * A frame of walking: the pace eases to `want` (tiles a second), and the figure slides along whatever `shut` says is
 * closed. `under` is the tile the server has me on, and `clear` what keeps them out of things that keep to no tile.
 */
export function advance(
  s: Stroll,
  want: Point,
  dtMs: number,
  shut: Shut,
  under: Point,
  clear: Clear = (x, y) => [x, y],
): void {
  if (s.pull) {
    const k = 1 - Math.exp(-dtMs / PULL_MS);
    s.x += (s.pull[0] - s.x) * k;
    s.y += (s.pull[1] - s.y) * k;
    s.vx = s.vy = 0;
    if (Math.hypot(s.pull[0] - s.x, s.pull[1] - s.y) < THERE) s.pull = null;
    return;
  }
  const k = 1 - Math.exp(-dtMs / PACE_MS);
  s.vx += (want[0] - s.vx) * k;
  s.vy += (want[1] - s.vy) * k;
  if (!want[0] && !want[1] && Math.hypot(s.vx, s.vy) < 0.2) s.vx = s.vy = 0;
  if (want[0] || want[1]) s.a = Math.atan2(want[1], want[0]);
  // In short hops, so a slow frame walks through nothing.
  const far = Math.hypot(s.vx, s.vy) * (dtMs / 1000);
  const hops = Math.max(1, Math.ceil(far / 0.1));
  for (let i = 0; i < hops; i++) {
    const was: Point = [s.x, s.y];
    s.x += (s.vx * dtMs) / 1000 / hops;
    s.y += (s.vy * dtMs) / 1000 / hops;
    [s.x, s.y] = clear(s.x, s.y, BODY);
    pushOut(s, shut, under);
    // Too narrow between the two: the wall has pushed them back in. They don't get through.
    if (!isAt(clear(s.x, s.y, BODY), [s.x, s.y]) && isAt(clear(...was, BODY), was)) [s.x, s.y] = was;
  }
}

const isAt = (a: Point, b: Point): boolean => Math.hypot(a[0] - b[0], a[1] - b[1]) < 0.01;

const wayOf = (dx: number, dy: number): Way =>
  (Object.keys(WAYS) as Way[]).find((w) => WAYS[w][0] === dx && WAYS[w][1] === dy)!;

/**
 * The next step to send, when the figure has left the tile the server has me on (`sent`). Crossings of both axes go
 * as one diagonal step where `open` allows it; a straight one waits `LINGER` into the new tile for the other, unless
 * one is standing still or it is a door.
 */
export function nextStep(
  sent: Point,
  s: { x: number; y: number },
  moving: boolean,
  open: (way: Way) => "move" | "portal" | null,
): Way | null {
  const [tx, ty] = tileOf(s);
  const dx = Math.sign(tx - sent[0]);
  const dy = Math.sign(ty - sent[1]);
  if (!dx && !dy) return null;
  if (dx && dy) {
    const both = wayOf(dx, dy);
    if (open(both)) return both;
    const halves = [wayOf(dx, 0), wayOf(0, dy)];
    // A door last: it takes its own straight step, once beside it.
    return halves.find((w) => open(w) === "move") ?? halves.find((w) => open(w)) ?? null;
  }
  const way = wayOf(dx, dy);
  const kind = open(way);
  if (!kind) return null;
  const past = Math.abs(dx ? s.x - sent[0] : s.y - sent[1]) - 0.5;
  return kind === "portal" || !moving || past >= LINGER ? way : null;
}

/** The tiles a route (`route`'s ways) passes through from `from`. */
export function pointsAlong(from: Point, ways: readonly Way[]): Point[] {
  let [x, y] = from;
  return ways.map((w) => {
    x += WAYS[w][0];
    y += WAYS[w][1];
    return [x, y];
  });
}

/** The pace that follows the clicked walk at `speed`, its corners cut round; no pace once it is done. */
export function headFor(s: Stroll, speed: number): Point {
  while (s.points.length > 0) {
    const [x, y] = s.points[0]!;
    const far = Math.hypot(x - s.x, y - s.y);
    const last = s.points.length === 1;
    if (far < (last ? THERE : ROUNDED)) {
      s.points.shift();
      continue;
    }
    const pace = last ? Math.min(speed, far * 14) : speed;
    return [((x - s.x) / far) * pace, ((y - s.y) / far) * pace];
  }
  return [0, 0];
}

/** The server has me on `tile` though I did not send that: go there, gently when it is near. */
export function correct(s: Stroll, tile: Point): void {
  s.points = [];
  s.vx = s.vy = 0;
  if (Math.hypot(tile[0] - s.x, tile[1] - s.y) < GENTLE) s.pull = [...tile];
  else Object.assign(s, { x: tile[0], y: tile[1], pull: null });
}

const FACINGS: readonly Facing[] = ["right", "down", "left", "up"];
/** The one of the four nearest to angle `a`. */
export const cardinalOf = (a: number): Facing => FACINGS[((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4]!;

/** How far off the way one faces a thing may be and still be reached for. */
const REACH_ANGLE = (Math.PI * 60) / 180;

/**
 * The sides of my tile there is something to reach for: those within about 120 degrees ahead of the body, the
 * nearest first. `sent` is the tile the server has me on, which is what a thing is used from.
 */
export function ahead(s: Stroll, sent: Point): Facing[] {
  return FACINGS.map((facing) => {
    const [dx, dy] = WAYS[facing];
    const x = sent[0] + dx - s.x;
    const y = sent[1] + dy - s.y;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(y, x) - s.a), Math.cos(Math.atan2(y, x) - s.a)));
    return { facing, off, far: Math.hypot(x, y) };
  })
    .filter((f) => f.off <= REACH_ANGLE)
    .sort((p, q) => p.far + p.off - (q.far + q.off))
    .map((f) => f.facing);
}
