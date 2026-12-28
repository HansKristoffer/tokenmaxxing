/**
 * A race course somebody draws: a few points on the map of the town, and between them the way a car can really go. The
 * page works it out as one draws, and the server again from the points when it is raced on (`actors/world.ts`), from the
 * same walls: what comes over the line is only where somebody pointed.
 */

import { carModel } from "./cars.ts";
import type { DriveGround } from "./drive.ts";
import { COAST } from "./old-town.ts";
import { tryOut } from "./race-driver.ts";
import { gatesAlong, Ways } from "./race-ways.ts";
import {
  type Course,
  courseOf,
  DRAWN,
  LOANER,
  lengthOf,
  type Route,
  type Spot,
  tuned,
  turnsOf,
} from "./races.ts";

/** What somebody drew. */
export interface Drawing {
  /** Where they pointed: x, y, x, y, in half tiles. */
  points: readonly number[];
  /** Times round it, back to the first point each time; null for one way, from the first to the last. */
  laps: number | null;
}

export const DRAWN_LAPS = [null, 1, 2, 3, 5] as const;
export const MAX_POINTS = 40;
/** From flag to flag, tiles, at least and at most; and once round, or straight from point to point, at most. */
const SHORTEST = 30;
const LONGEST = 1_600;
const LONGEST_ONCE = 800;
/** A car goes this near where they pointed, tiles. */
export const SNAP = 4;
/** One leg goes no more than so many times as far as straight, and a bit: else it is another course than was drawn. */
const DETOUR = 5;
const DETOUR_MORE = 60;
/** Dearer than any ground (`race-ways.ts`), a tile. */
const DEAR = 40;
/** Room round a spot to turn a car about in one go, tiles; and as near as this two ways go the same way. */
const TURNABOUT = 1.6;
const SAME = 1.1;
/** A point this near the line between its neighbours is no corner, tiles. */
const STRAIGHT = 0.9;
/** From gate to gate, about: near enough that nobody leaves out a loop. */
const GATE_EVERY = 11;
const GATE_SHIFT = 3;
/** How much of one that goes one way is for the grid, before its start; and how far on a good place for a start is looked for. */
const LEAD = 16;
const START_SHIFT = 14;
/** Room beside the grid for two abreast, tiles. */
const ABREAST = 1.5;

/** The town as one may draw on it: wherever a car gets to, but for the beach. */
export const drawWays = (ground: DriveGround): Ways => new Ways(ground, { goes: (_, y) => y <= COAST + 1 });

/** `raw` as the page sent it, or what is wrong with it. */
export function checkDrawing(raw: unknown): Drawing | { refused: string } {
  const { points, laps } = (typeof raw === "object" && raw !== null ? raw : {}) as Partial<Drawing>;
  if (!Array.isArray(points) || points.length % 2 !== 0 || !points.every(Number.isSafeInteger))
    return { refused: "That is no course." };
  if (points.length < 4) return { refused: "Two points at least: from, and to." };
  if (points.length > MAX_POINTS * 2) return { refused: `${MAX_POINTS} points at most.` };
  if (!DRAWN_LAPS.includes(laps as null)) return { refused: "How many laps?" };
  return { points, laps: laps! };
}

const far = ([ax, ay]: Spot, [bx, by]: Spot): number => Math.hypot(bx - ax, by - ay);

/** Whether a car turns about at spot `i`. */
function turnsAbout(ways: Ways, i: number): boolean {
  const [x, y] = ways.at(i);
  return Array.from({ length: 8 }, (_, k) => (k * Math.PI) / 4).every(
    (a) => ways.price(x + Math.cos(a) * TURNABOUT, y + Math.sin(a) * TURNABOUT) > 0,
  );
}

/**
 * `legs` one after the other. Where one goes out by the way the last came in, somebody pointed up a dead end: it goes
 * only as far up it as there is room to turn about, or past it.
 */
function joined(legs: readonly (readonly number[])[], ways: Ways, isRound: boolean): number[][] {
  const out = legs.map((leg) => [...leg]);
  for (let i = isRound ? 0 : 1; i < out.length; i++) {
    const [before, after] = [out.at(i - 1)!, out[i]!];
    if (before === after) break;
    const most = Math.min(before.length, after.length) - 2;
    let up = 0;
    while (up < most && far(ways.at(before.at(-2 - up)!), ways.at(after[up + 1]!)) <= SAME) up++;
    if (up < 2) continue;
    let back = 0;
    while (back < up && !turnsAbout(ways, before.at(-1 - back)!)) back++;
    before.length -= back;
    after.splice(0, back);
  }
  return out;
}

/** `line` without the points that are on their way anyway. */
function tidy(line: readonly Spot[], ways: Ways): Spot[] {
  const out = [...line];
  for (let i = 1; i < out.length - 1;) {
    const [a, b, c] = [out[i - 1]!, out[i]!, out[i + 1]!];
    const long = far(a, c) || 1e-9;
    const off = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / long;
    const isBetween = far(a, b) < long && far(b, c) < long;
    if (far(a, b) < 0.5 || (off < STRAIGHT && isBetween && Number.isFinite(ways.straight(a, c))))
      out.splice(i, 1);
    else i++;
  }
  return out;
}

/** The point `d` tiles along `line`, the way it goes there, and how far that is from a corner. */
function along(line: readonly Spot[], d: number): { at: Spot; a: number; clear: number; leg: number } {
  let left = d;
  for (let i = 0; i + 1 < line.length; i++) {
    const [a, b] = [line[i]!, line[i + 1]!];
    const long = far(a, b);
    if (left > long && i + 2 < line.length) {
      left -= long;
      continue;
    }
    const turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const at: Spot = [a[0] + Math.cos(turn) * left, a[1] + Math.sin(turn) * left];
    return { at, a: turn, clear: Math.min(left, long - left), leg: i };
  }
  throw new Error("a line of one point");
}

/** Where from `from` on a start has the most road behind it, tiles along `line`. */
function startOn(line: readonly Spot[], ways: Ways, from: number, whole: number): number {
  let [best, bestAt] = [from, Number.NEGATIVE_INFINITY];
  for (let d = from; d <= Math.min(from + START_SHIFT, whole - 4); d++) {
    const { at, a, clear } = along(line, d);
    const score = ways.beside(at, a) + Math.min(3, clear) - (d - from) * 0.02;
    if (score > bestAt) [best, bestAt] = [d, score];
  }
  return best;
}

const quarters = (line: readonly Spot[]): number[] =>
  line.flatMap(([x, y]) => [Math.round(x * 4), Math.round(y * 4)]);

/** The course of a drawing, called `name`, or why there is none. */
export function drawnRoute(ways: Ways, { points, laps }: Drawing, name: string): Route | { refused: string } {
  const spots: number[] = [];
  let pointed = 0;
  let last: Spot | null = null;
  for (let i = 0; i < points.length; i += 2) {
    const at: Spot = [points[i]! / 2, points[i + 1]! / 2];
    const spot = ways.near(at, SNAP);
    if (spot === null) return { refused: "No car gets to all of that. Draw it where one does." };
    if (last) pointed += far(last, at);
    last = at;
    if (spot !== spots.at(-1)) spots.push(spot);
  }
  if (laps !== null && spots.length > 1 && spots[0] !== spots.at(-1)) spots.push(spots[0]!);
  if (spots.length < 2) return { refused: "Two points at least: from, and to." };
  if (pointed > LONGEST_ONCE) return { refused: "That is too long for one race." };

  const legs: number[][] = [];
  for (let i = 1; i < spots.length; i++) {
    const [from, to] = [spots[i - 1]!, spots[i]!];
    const most = (far(ways.at(from), ways.at(to)) * DETOUR + DETOUR_MORE) * DEAR;
    const leg = ways.way(from, to, { most });
    if (!leg) return { refused: "There is no way through between two of those points." };
    legs.push(leg);
  }
  let line: Spot[] = joined(legs, ways, laps !== null).flatMap((leg) => ways.corners(leg));
  // Where a dead end was cut off its first point, a circuit closes where it now begins.
  if (laps !== null) line.push(line[0]!);
  line = tidy(line, ways);
  const whole = line.slice(1).reduce((sum, p, i) => sum + far(line[i]!, p), 0);
  if (whole > LONGEST_ONCE || whole * (laps ?? 1) > LONGEST)
    return { refused: "That is too long for one race." };
  if (whole < SHORTEST + (laps === null ? LEAD + START_SHIFT : 0))
    return { refused: "A little longer: that is over before it starts." };

  let start = startOn(line, ways, laps === null ? LEAD : 0, whole);
  if (laps !== null) {
    // Round from the start and back to it, wherever in the drawing that is.
    const { at, leg } = along(line, start);
    line = tidy([at, ...line.slice(leg + 1, -1), ...line.slice(0, leg + 1), at], ways);
    start = 0;
  }
  const long = line.slice(1).reduce((sum, p, i) => sum + far(line[i]!, p), 0);
  // One way there is a flag at the end of it too.
  const gates = gatesAlong(line, ways, GATE_EVERY, GATE_SHIFT).filter((d) => d > start + 4 && d < long - 4);
  const behind = Array.from({ length: LEAD - 3 }, (_, i) =>
    along(line, laps === null ? start - 2 - i : long - 2 - i),
  );
  return {
    name,
    points,
    laps,
    line: quarters(line),
    gates: [start, ...gates, ...(laps === null ? [Math.floor(long) - 1] : [])],
    abreast: behind.every(({ at, a }) => ways.beside(at, a) >= ABREAST),
  };
}

/** How many are thought up for a surprise; and how sharp a turn is a nuisance, and one right about, radians. */
const IDEAS = 26;
const NUISANCE = 2.2;
const ABOUT = 2.6;
/** Going back along the same street, from this far on along it, and what all of a course being that would cost it. */
const AGAIN = 9;
const RETRACED = 14;
/** Once round, tiles. */
const SHORT_ROUND = 70;
const LONG_ROUND = 330;

/** How much of a line goes where it has been already, 0 to 1. */
function retraced(line: readonly Spot[]): number {
  const whole = line.slice(1).reduce((sum, p, i) => sum + far(line[i]!, p), 0);
  const spots = Array.from({ length: Math.floor(whole / 2) }, (_, i) => along(line, i * 2).at);
  const again = spots.filter((at, i) =>
    spots.some((o, j) => {
      const apart = Math.abs(i - j) * 2;
      return Math.min(apart, whole - apart) > AGAIN && far(at, o) < 2;
    }),
  );
  return again.length / Math.max(1, spots.length);
}

/**
 * A round of town nobody has thought of, with as many turns to it as there are to be had: points about some place in town,
 * now nearer and now further, the most winding of a few that somebody has got round (`tryOut`). `near` is where to look.
 */
export function surprise(ways: Ways, ground: DriveGround, rnd: () => number, near: Spot): Drawing | null {
  const ideas: { drawing: Drawing; course: Course; score: number }[] = [];
  for (let i = 0; i < IDEAS; i++) {
    const [cx, cy] = [near[0] + (rnd() - 0.5) * 90, near[1] + (rnd() - 0.5) * 60];
    const wide = 16 + rnd() * 20;
    const n = 6 + Math.floor(rnd() * 4);
    const [turn, way] = [rnd() * Math.PI * 2, rnd() < 0.5 ? 1 : -1];
    const points: number[] = [];
    for (let k = 0; k < n; k++) {
      const a = turn + way * ((k + (rnd() - 0.5) * 0.6) / n) * Math.PI * 2;
      const r = wide * (0.4 + rnd() * 0.7);
      const spot = ways.near([cx + Math.cos(a) * r, cy + Math.sin(a) * r], SNAP);
      if (spot !== null) points.push(...ways.at(spot).map((v) => Math.round(v * 2)));
    }
    if (points.length < 8) continue;
    const route = drawnRoute(ways, { points, laps: 1 }, "");
    if ("refused" in route) continue;
    const course = courseOf(DRAWN.id, route)!;
    const long = lengthOf(course);
    if (long < SHORT_ROUND || long > LONG_ROUND) continue;
    const { turns, sharpest } = turnsOf(course);
    const sharper = (than: number) => sharpest.filter((s) => s > than).length;
    // One that turns right about is for when there is no other.
    const score =
      (turns / long) * 100 - sharper(NUISANCE) * 3 - sharper(ABOUT) * 20 - retraced(course.line) * RETRACED;
    ideas.push({ drawing: { points, laps: long < 170 ? 3 : 2 }, course, score });
  }
  const car = carModel(LOANER)!;
  const best = ideas
    .sort((a, b) => b.score - a.score)
    .find(({ course }) => tryOut(course, tuned(car, "level", course), ground) !== null);
  return best?.drawing ?? null;
}
